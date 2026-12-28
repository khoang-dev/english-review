import { MathUtils, Vector3 } from 'three'
import type { Curve } from '../../kit/geometry'
import { fair, weights } from './surface'
import type { Spot } from './surface'

/** A spot on the skin of the car and its place in the net of the hull. */
export interface SkinSpot extends Spot {
  u: number
  v: number
}

/** Catmull-Rom. */
const spline = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 *
  (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)

/**
 * The body as one smooth fuselage from the mouth to the tail. Rings around it are B-splines
 * through 15 points that slide along fair curves; both ends close like an egg. Everything that
 * lies on the body asks here where it is. Looks towards -z like all cars; only the right half
 * is described.
 */

/** Ends of the bodywork, without the bumpers. */
export const NOSE = -1.985
export const TAIL = 1.985
/** Heights of the points where the two ends close. */
const NOSE_Y = 0.415
const TAIL_Y = 0.535

const LINES = {
  /** Half the width at the widest line, and its height. */
  half: [
    [NOSE, 0.74],
    [-1.6, 0.782],
    [-1.2, 0.804],
    [-0.7, 0.797],
    [-0.1, 0.778],
    [0.45, 0.792],
    [1.0, 0.838],
    [1.3, 0.842],
    [1.7, 0.805],
    [TAIL, 0.745],
  ],
  waist: [
    [NOSE, 0.43],
    [-1.2, 0.5],
    [0, 0.47],
    [1.1, 0.52],
    [1.6, 0.53],
    [TAIL, 0.52],
  ],
  /** The lower edge and how far it is pulled in. */
  sill: [
    [NOSE, 0.27],
    [-1.6, 0.21],
    [-1.0, 0.178],
    [0.9, 0.178],
    [1.3, 0.19],
    [1.7, 0.25],
    [TAIL, 0.32],
  ],
  tuck: [
    [NOSE, 0.1],
    [-1.2, 0.06],
    [0, 0.085],
    [1.1, 0.065],
    [1.7, 0.09],
    [TAIL, 0.12],
  ],
  /** The crown of the fenders and the door tops: height and distance from the middle. */
  crown: [
    [NOSE, 0.645],
    [-1.75, 0.715],
    [-1.5, 0.768],
    [-1.2, 0.808],
    [-0.9, 0.81],
    [-0.4, 0.79],
    [0.1, 0.77],
    [0.5, 0.783],
    [0.9, 0.84],
    [1.15, 0.864],
    [1.4, 0.852],
    [1.7, 0.785],
    [TAIL, 0.7],
  ],
  crownX: [
    [NOSE, 0.52],
    [-1.6, 0.59],
    [-1.2, 0.61],
    [-0.6, 0.65],
    [0, 0.695],
    [0.5, 0.7],
    [1.0, 0.67],
    [1.3, 0.65],
    [1.7, 0.59],
    [TAIL, 0.5],
  ],
  /** The hollow between fender and bonnet. */
  valley: [
    [NOSE, 0.6],
    [-1.6, 0.675],
    [-1.2, 0.735],
    [-0.7, 0.785],
    [-0.4, 0.812],
    [0, 0.81],
    [0.5, 0.805],
    [0.9, 0.822],
    [1.2, 0.826],
    [1.5, 0.793],
    [1.8, 0.737],
    [TAIL, 0.69],
  ],
  valleyX: [
    [NOSE, 0.3],
    [-1.6, 0.36],
    [-1.2, 0.38],
    [-0.7, 0.42],
    [-0.4, 0.48],
    [0.4, 0.5],
    [0.9, 0.44],
    [1.2, 0.42],
    [1.5, 0.38],
    [TAIL, 0.32],
  ],
  /** The middle of the bonnet and the boot. */
  top: [
    [NOSE, 0.62],
    [-1.6, 0.695],
    [-1.2, 0.76],
    [-0.8, 0.808],
    [-0.45, 0.85],
    [-0.1, 0.86],
    [0.4, 0.845],
    [0.8, 0.845],
    [1.2, 0.838],
    [1.5, 0.803],
    [1.8, 0.745],
    [TAIL, 0.7],
  ],
  /** The bulge over the engine. */
  bulge: [
    [NOSE, 0],
    [-1.75, 0.002],
    [-1.4, 0.022],
    [-0.9, 0.026],
    [-0.5, 0.012],
    [-0.35, 0],
    [TAIL, 0],
  ],
} as const satisfies Record<string, Curve>

type Line = keyof typeof LINES

/** Points around half a ring, from the middle of the floor to the middle of the top. */
export const RING = 14
const SILL = 3
const WIDEST = 6

interface Ring {
  x: number[]
  y: number[]
  z: number
  /** Where the crown of the fender is. */
  crown?: number
}

/** How far an egg-shaped end has opened, `s` (0 to 1) from its tip. */
const opened = (s: number, power: number) =>
  s >= 1 ? 1 : Math.sqrt(Math.max(0, 1 - (1 - Math.max(0, s)) ** power))

/** Part of the ring numbers over which rings get denser towards an end. */
const RAMP = 0.2

export class Hull {
  private readonly curves = Object.fromEntries(
    Object.entries(LINES).map(([name, points]) => [
      name,
      fair(points, name === 'half' ? 0.3 : 0.2),
    ]),
  ) as Record<Line, (z: number) => number>
  private readonly rings = new Map<number, Ring>()

  /** z of ring `v`, 0 at the nose to 1 at the tail; rings are dense where the ends close. */
  z(v: number): number {
    const near = Math.min(v, 1 - v)
    const run = near < RAMP ? (near * near) / (2 * RAMP) : near - RAMP / 2
    const share = run / (1 - RAMP)
    return MathUtils.lerp(NOSE, TAIL, v < 0.5 ? share : 1 - share)
  }

  /** The ring at `z`. */
  v(z: number): number {
    const share = MathUtils.clamp((z - NOSE) / (TAIL - NOSE), 0, 1)
    const run = Math.min(share, 1 - share) * (1 - RAMP)
    const near = run < RAMP / 2 ? Math.sqrt(run * 2 * RAMP) : run + RAMP / 2
    return share < 0.5 ? near : 1 - near
  }

  private ring(v: number): Ring {
    const known = this.rings.get(v)
    if (known) return known
    const z = this.z(v)
    const at = (name: Line) => this.curves[name](z)
    const half = at('half')
    const waist = at('waist')
    const sill = at('sill')
    const low = half - at('tuck')
    const crown = at('crown')
    const crownX = at('crownX')
    const valley = at('valley')
    const valleyX = at('valleyX')
    const bulge = at('bulge')
    const top = at('top')
    const mix = MathUtils.lerp
    const points: [number, number][] = [
      [0, sill],
      [low * 0.38, sill],
      [low * 0.72, sill],
      [low - 0.035, sill],
      [low + 0.008, sill + 0.05],
      [half - (half - low) * 0.32, mix(sill, waist, 0.5)],
      [half, waist],
      [half - 0.01, mix(waist, crown, 0.5)],
      [half - 0.04, crown - 0.055],
      [mix(half - 0.04, crownX, 0.45), crown - 0.008],
      [crownX - 0.03, crown],
      [mix(crownX, valleyX, 0.6), mix(crown, valley, 0.55)],
      [valleyX, valley],
      [valleyX * 0.5, mix(valley, top, 0.65) + bulge * 0.7],
      [0, top + bulge],
    ]
    // The ends close over different lengths seen from above and from the side
    const front = z - NOSE
    const back = TAIL - z
    const across = opened(front / 0.62, 2.7) * opened(back / 0.6, 3)
    const upright = opened(front / 0.62, 3) * opened(back / 0.5, 3)
    const middle = mix(NOSE_Y, TAIL_Y, MathUtils.smoothstep(z, -1.2, 1.2))
    // One step towards a curve that goes through the points instead of near them
    const pull = (axis: 0 | 1, i: number) => {
      const mirrored = (k: number) =>
        k < 0 || k > RING
          ? points[k < 0 ? -k : 2 * RING - k]![axis] * (axis === 0 ? -1 : 1)
          : points[k]![axis]
      return points[i]![axis] - (mirrored(i - 1) - 2 * points[i]![axis] + mirrored(i + 1)) / 6
    }
    // Towards the tips the rings turn into ellipses, or the skin would have corners there
    const tall = (top + bulge - sill) / 2
    const round = 1 - MathUtils.smoothstep(across, 0.15, 0.95)
    const ring: Ring = { x: [], y: [], z }
    for (let i = 0; i <= RING; i++) {
      const x = pull(0, i)
      const y = pull(1, i) - middle
      const size = mix(1, 1 / Math.max(0.2, Math.hypot(x / half, y / tall)), round)
      ring.x.push(x * size * across)
      ring.y.push(middle + y * size * upright)
    }
    this.rings.set(v, ring)
    return ring
  }

  /** A point of the skin: `u` runs from 0 (floor) to RING (top), `v` from nose to tail. */
  point(u: number, v: number, out = new Vector3()): Vector3 {
    const { x, y, z } = this.ring(v)
    const i = MathUtils.clamp(Math.floor(u), 0, RING - 1)
    const [a, b, c, d] = weights(u - i)
    const left = i === 0 ? 1 : i - 1
    const right = i === RING - 1 ? RING - 1 : i + 2
    const [atLeft, atRight] = [i === 0 ? -1 : 1, i === RING - 1 ? -1 : 1]
    return out.set(
      a * x[left]! * atLeft + b * x[i]! + c * x[i + 1]! + d * x[right]! * atRight,
      a * y[left]! + b * y[i]! + c * y[i + 1]! + d * y[right]!,
      z,
    )
  }

  /** A point of the skin and where it looks. */
  spot = (u: number, v: number): SkinSpot => {
    const at = this.point(u, v)
    const h = 0.004
    const place = MathUtils.clamp(v, 0.004, 0.996)
    const around = this.point(u + h, place).sub(this.point(u - h, place))
    const onwards = this.point(u, place + 0.002).sub(this.point(u, place - 0.002))
    return { at, normal: around.cross(onwards).normalize(), u, v }
  }

  private search(v: number, from: number, to: number, value: (point: Vector3) => number) {
    const point = new Vector3()
    let [low, high] = [from, to]
    for (let step = 0; step < 24; step++) {
      const u = (low + high) / 2
      if (value(this.point(u, v, point)) < 0) low = u
      else high = u
    }
    return (low + high) / 2
  }

  private crown(v: number): number {
    const ring = this.ring(v)
    if (ring.crown !== undefined) return ring.crown
    let [best, top] = [WIDEST, 0]
    const point = new Vector3()
    for (let u = WIDEST + 1; u <= RING - 2; u += 0.05) {
      const { y } = this.point(u, v, point)
      if (y > top) [best, top] = [u, y]
    }
    return (ring.crown = best)
  }

  /** The right side at height `y`. */
  side(z: number, y: number): SkinSpot {
    const v = this.v(z)
    const u = this.search(v, SILL, this.crown(v), (point) => point.y - y)
    return this.spot(u, v)
  }

  /** The right half of the top at `x`, from the shoulder over the fender to the middle. */
  top(z: number, x: number): SkinSpot {
    const v = this.v(z)
    return this.spot(
      this.search(v, WIDEST, RING, (point) => x - point.x),
      v,
    )
  }

  /** Where the line from `from` along `direction` meets the skin, looking near (u, v) first. */
  hit(from: Vector3, direction: Vector3, u: number, v: number): SkinSpot {
    const point = new Vector3()
    const [du, dv, rest] = [new Vector3(), new Vector3(), new Vector3()]
    let t = 0
    for (let step = 0; step < 10; step++) {
      this.point(u, v, point)
      const h = 0.003
      this.point(u + h, v, du)
        .sub(point)
        .divideScalar(h)
      this.point(u, v + h, dv)
        .sub(point)
        .divideScalar(h)
      rest.copy(from).addScaledVector(direction, t).sub(point)
      if (rest.lengthSq() < 1e-12) break
      // Solve du·a + dv·b - direction·c = rest
      const base = new Vector3().crossVectors(dv, direction)
      const det = -du.dot(base)
      if (Math.abs(det) < 1e-12) break
      const a = -rest.dot(base) / det
      const b = -du.dot(new Vector3().crossVectors(rest, direction)) / det
      const c = du.dot(new Vector3().crossVectors(dv, rest)) / det
      u = MathUtils.clamp(u + MathUtils.clamp(a, -1, 1), 0, RING)
      v = MathUtils.clamp(v + MathUtils.clamp(b, -0.05, 0.05), 0.002, 0.998)
      t += c
    }
    return this.spot(u, v)
  }

  /** A smooth line on the skin through some of its spots, `steps` pieces between each two. */
  line(through: SkinSpot[], steps = 8): SkinSpot[] {
    const at = (i: number) => through[MathUtils.clamp(i, 0, through.length - 1)]!
    const count = (through.length - 1) * steps
    return Array.from({ length: count + 1 }, (_, k) => {
      const i = Math.min(Math.floor(k / steps), through.length - 2)
      const t = k / steps - i
      const value = (key: 'u' | 'v') =>
        spline(at(i - 1)[key], at(i)[key], at(i + 1)[key], at(i + 2)[key], t)
      return this.spot(value('u'), value('v'))
    })
  }

  /** The outline around a place on the skin seen along `direction`; it goes round once. */
  outline(centre: SkinSpot, direction: Vector3, place: (angle: number) => Vector3, steps: number) {
    let { u, v } = centre
    return Array.from({ length: steps }, (_, i) => {
      const spot = this.hit(place((i / steps) * Math.PI * 2), direction, u, v)
      ;({ u, v } = spot)
      return spot
    })
  }
}
