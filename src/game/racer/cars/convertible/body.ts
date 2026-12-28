import { MathUtils, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { mirror } from '../../kit/geometry'
import { Hull, NOSE, RING } from './hull'
import type { SkinSpot } from './hull'
import { sweep, stations, trimmed } from './surface'
import type { Profile, Spot } from './surface'

/** The painted bodywork with its openings: wheels, mouth, headlamps and cockpit. */

export const AXLES = [-1.25, 1.17] as const
export const WHEEL = 0.32
/** Radius of the wheel openings. */
export const ARCH = 0.357

const MOUTH = { x: 0.33, y: 0.086, at: 0.408 }

/** Distance to the edge of the cockpit seen from above; below 0 inside of it. */
function cockpitEdge(x: number, z: number): number {
  const across = (x / 0.66) ** 2
  const ends = Math.max(-0.41 + 0.25 * across - z, z - 0.77 + 0.05 * across) + 0.12
  const sides = Math.abs(x) - 0.664 - 0.01 * z + 0.12
  return (
    Math.hypot(Math.max(ends, 0), Math.max(sides, 0)) + Math.min(Math.max(ends, sides), 0) - 0.12
  )
}

const mouthEdge = (x: number, y: number) =>
  (((Math.abs(x) / MOUTH.x) ** 2.4 + (Math.abs(y - MOUTH.at) / MOUTH.y) ** 2.4) ** (1 / 2.4) - 1) *
  MOUTH.y

export class Body {
  readonly hull = new Hull()
  /** Edge of the mouth, once around, and of the cockpit, from the front middle to the rear. */
  readonly mouth: Spot[]
  readonly cockpit: SkinSpot[]
  /** The right headlamp: middle, directions along its long and short axis, and its edge. */
  readonly lamp: { centre: SkinSpot; long: Vector3; wide: Vector3; edge: SkinSpot[] }

  constructor() {
    const { hull } = this
    const ahead = new Vector3(0, 0, 1)
    const nose = hull.spot(RING * 0.75, 0.06)
    let last: { u: number; v: number } = nose
    const right = Array.from({ length: 25 }, (_, i) => {
      const angle = Math.PI * (0.5 - i / 24)
      const [c, s] = [Math.cos(angle), Math.sin(angle)]
      const reach = (Math.abs(c) ** 2.4 + Math.abs(s) ** 2.4) ** (-1 / 2.4)
      const from = new Vector3(
        Math.max(0, c) * reach * MOUTH.x,
        MOUTH.at + s * reach * MOUTH.y,
        NOSE,
      )
      last = hull.hit(from, ahead, last.u, last.v)
      return last as SkinSpot
    })
    const other = right
      .slice(1, -1)
      .reverse()
      .map(({ at, normal }) => ({
        at: at.clone().setX(-at.x),
        normal: normal.clone().setX(-normal.x),
      }))
    this.mouth = [...right, ...other]

    const centre = hull.top(-1.73, 0.56)
    const long = ahead.clone().addScaledVector(centre.normal, -centre.normal.z).normalize()
    const wide = new Vector3().crossVectors(long, centre.normal).normalize()
    const place = (angle: number) =>
      centre.at
        .clone()
        .addScaledVector(long, Math.cos(angle) * 0.15)
        .addScaledVector(wide, Math.sin(angle) * (0.101 - 0.008 * Math.cos(angle)))
    this.lamp = {
      centre,
      long,
      wide,
      edge: hull.outline(centre, centre.normal, place, 40),
    }

    this.cockpit = Array.from({ length: 49 }, (_, i) => {
      // Rays from the middle of the cockpit
      const angle = Math.PI * (i / 48)
      let [low, high] = [0.1, 1.2]
      const x = (r: number) => Math.sin(angle) * r
      const z = (r: number) => 0.18 - Math.cos(angle) * r
      for (let step = 0; step < 20; step++) {
        const r = (low + high) / 2
        if (cockpitEdge(x(r), z(r)) < 0) low = r
        else high = r
      }
      return hull.top(z(low), Math.max(1e-4, x(low)))
    })
  }

  /** How far a point of the skin is from the nearest opening. */
  private free = (at: Vector3): number => {
    let free = 1
    for (const z of AXLES)
      if (at.x > 0.4) free = Math.min(free, Math.hypot(at.z - z, at.y - WHEEL) - ARCH)
    if (at.z < -1.7) free = Math.min(free, mouthEdge(at.x, at.y))
    if (at.y > 0.6 && at.z > -0.6 && at.z < 0.9) free = Math.min(free, cockpitEdge(at.x, at.z))
    const { centre, long, wide } = this.lamp
    const away = new Vector3().subVectors(at, centre.at)
    if (away.lengthSq() < 0.09) {
      const a = away.dot(long) / 0.15
      const b = away.dot(wide) / (0.101 - 0.008 * a)
      free = Math.min(free, (Math.hypot(a, b) - 1) * 0.1)
    }
    return free
  }

  /** The painted skin, both halves. */
  skin(): BufferGeometry[] {
    const cells = [1, 1, 1, 3, 3, 4, 4, 4, 5, 5, 5, 4, 3, 3]
    const us = cells.flatMap((n, i) => Array.from({ length: n }, (_, k) => i + k / n))
    const vs = Array.from({ length: 121 }, (_, i) => i / 120)
    const right = trimmed(this.hull.spot, [...us, RING], vs, this.free)
    return [right, mirror(right)]
  }

  /** The edge of a wheel opening, from front to back over the wheel. */
  arch(axle: number, radius = ARCH, steps = 40): SkinSpot[] {
    const down = 0.19
    return Array.from({ length: steps + 1 }, (_, i) => {
      const angle = MathUtils.lerp(-down, Math.PI + down, i / steps)
      return this.hull.side(axle - Math.cos(angle) * radius, WHEEL + Math.sin(angle) * radius)
    })
  }

  /** A profile along a line on the right side, and the same on the left. */
  both(path: Spot[], profile: Profile, size?: (t: number) => number): BufferGeometry[] {
    const right = sweep(stations(path), profile, { size })
    return [right, mirror(right)]
  }
}
