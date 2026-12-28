import { MathUtils, Vector3 } from 'three'
import type { BufferGeometry, Material } from 'three'
import { Hull, NOSE, RING } from './hull'
import type { SkinSpot } from './hull'
import type { Materials } from './materials'
import { panel, vec } from './shapes'
import type { Parts } from './shapes'
import { stations, sweep, trimmed } from './surface'
import type { Profile, Spot } from './surface'

/** The painted bodywork with its openings: wheels, mouth, headlamps and cockpit. */

export const AXLES = [-1.25, 1.17] as const
export const WHEEL = 0.32
/** Radius of the wheel openings. */
export const ARCH = 0.357

export const MOUTH = { x: 0.33, y: 0.086, at: 0.408 }

/** The rolled lip around a wheel opening, and the dark line of a gap. */
const LIP: Profile = [
  [0.017, 0.0004],
  [0.011, 0.004],
  [0.005, 0.0062],
  [0, 0.005],
  [-0.003, 0],
  [-0.003, -0.03],
]
const SEAM: Profile = [
  [0.0035, 0.001],
  [0, 0.0022],
  [-0.0035, 0.001],
]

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
      edge: hull.outline(centre, centre.normal, place, 32),
    }

    this.cockpit = Array.from({ length: 39 }, (_, i) => {
      // Rays from the middle of the cockpit
      const angle = Math.PI * (i / 38)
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

  /** The painted skin, right half. */
  private skin(): BufferGeometry {
    const cells = [1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4, 3, 2, 2]
    const us = cells.flatMap((n, i) => Array.from({ length: n }, (_, k) => i + k / n))
    const vs = Array.from({ length: 77 }, (_, i) => i / 76)
    return trimmed(this.hull.spot, [...us, RING], vs, this.free)
  }

  /** The edge of a wheel opening, from front to back over the wheel. */
  private arch(axle: number, steps = 26): SkinSpot[] {
    const down = 0.19
    return Array.from({ length: steps + 1 }, (_, i) => {
      const angle = MathUtils.lerp(-down, Math.PI + down, i / steps)
      return this.hull.side(axle - Math.cos(angle) * ARCH, WHEEL + Math.sin(angle) * ARCH)
    })
  }

  /** Skin, rolled edges and the dark insides of the wheel openings. */
  build(parts: Parts, { coat, dark }: Materials) {
    parts.both(coat, this.skin())
    for (const axle of AXLES) {
      const edge = this.arch(axle)
      parts.both(coat, sweep(stations(edge), LIP))
      const rows = [0.004, 0.36].map((x) =>
        edge.map(({ at }) => vec(x === 0.36 ? x : at.x - x, at.y, at.z)),
      )
      const hub = edge.map(() => vec(0.36, WHEEL, axle))
      parts.both(dark, panel([rows[0]!, rows[1]!, hub], vec(1, WHEEL, axle)))
    }
    this.seams(parts, dark)
  }

  /** The gaps around doors, bonnet and boot lid. */
  private seams(parts: Parts, dark: Material) {
    const { hull } = this
    const top = (z: number, x: number) => hull.top(z, x)
    const side = (z: number, y: number) => hull.side(z, y)
    const door = [
      top(-0.2, 0.67),
      top(-0.205, 0.72),
      side(-0.215, 0.69),
      side(-0.23, 0.5),
      side(-0.225, 0.31),
      side(-0.18, 0.256),
      side(0.05, 0.25),
      side(0.4, 0.253),
      side(0.52, 0.3),
      side(0.578, 0.42),
      side(0.6, 0.56),
      side(0.605, 0.7),
      top(0.605, 0.725),
      top(0.6, 0.68),
    ]
    const bonnet = [
      top(-0.6, 0),
      top(-0.585, 0.22),
      top(-0.52, 0.42),
      top(-0.62, 0.46),
      top(-1.0, 0.425),
      top(-1.4, 0.37),
      top(-1.62, 0.31),
      top(-1.72, 0.2),
      top(-1.745, 0),
    ]
    const boot = [
      top(1.08, 0),
      top(1.08, 0.33),
      top(1.11, 0.4),
      top(1.2, 0.42),
      top(1.5, 0.4),
      top(1.68, 0.36),
      top(1.76, 0.26),
      top(1.785, 0),
    ]
    for (const path of [door, bonnet, boot])
      parts.both(dark, sweep(stations(hull.line(path, 4)), SEAM))
  }
}
