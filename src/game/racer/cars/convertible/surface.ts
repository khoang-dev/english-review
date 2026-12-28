import { BufferAttribute, BufferGeometry, MathUtils, Vector3 } from 'three'
import { along } from '../../kit/geometry'
import type { Curve } from '../../kit/geometry'

/** Smooth surfaces with exact normals and clean holes: what the bodywork of the roadster needs. */

/** A point on a surface and the direction the surface looks there. */
export interface Spot {
  at: Vector3
  normal: Vector3
}

/** Weights of a cubic B-spline, which bends without kinks: reflections run over it cleanly. */
export function weights(t: number): [number, number, number, number] {
  const s = 1 - t
  return [
    (s * s * s) / 6,
    (3 * t * t * t - 6 * t * t + 4) / 6,
    (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6,
    (t * t * t) / 6,
  ]
}

/** A curve of the kit with its corners sanded down over `blur` metres. */
export function fair(points: Curve, blur = 0.16): (z: number) => number {
  const from = points[0]![0]
  const to = points.at(-1)![0]
  const count = 200
  let table = Array.from({ length: count + 1 }, (_, i) =>
    along(points, MathUtils.lerp(from, to, i / count)),
  )
  const reach = Math.max(1, Math.round((blur / (to - from)) * count * 0.5))
  // Beyond the ends the curve goes on as its own point reflection, so they stay where they are
  const at = (list: number[], i: number) => {
    if (i < 0) return 2 * list[0]! - list[-i]!
    return i > count ? 2 * list[count]! - list[2 * count - i]! : list[i]!
  }
  for (let pass = 0; pass < 3; pass++) {
    const source = table
    table = source.map((_, i) => {
      let sum = 0
      for (let k = -reach; k <= reach; k++) sum += at(source, i + k)
      return sum / (2 * reach + 1)
    })
  }
  return (z) => {
    const place = MathUtils.clamp(((z - from) / (to - from)) * count, 0, count)
    const i = Math.min(Math.floor(place), count - 1)
    const [a, b, c, d] = weights(place - i)
    return a * at(table, i - 1) + b * table[i]! + c * table[i + 1]! + d * at(table, i + 2)
  }
}

interface Corner extends Spot {
  u: number
  v: number
  /** Distance to the nearest hole; below 0 the point is inside of it. */
  free: number
  id: number
}

/**
 * A mesh over a smooth surface, with holes: `keep` tells how far a point is from the nearest one
 * (negative inside). Triangles on the edge are cut exactly there.
 */
export function trimmed(
  surface: (u: number, v: number) => Spot,
  us: number[],
  vs: number[],
  keep: (at: Vector3) => number = () => 1,
): BufferGeometry {
  const position: number[] = []
  const normal: number[] = []
  const index: number[] = []
  const corner = (u: number, v: number): Corner => {
    const spot = surface(u, v)
    return { ...spot, u, v, free: keep(spot.at), id: -1 }
  }
  const grid = vs.map((v) => us.map((u) => corner(u, v)))
  const use = (point: Corner) => {
    if (point.id < 0) {
      point.id = position.length / 3
      position.push(point.at.x, point.at.y, point.at.z)
      normal.push(point.normal.x, point.normal.y, point.normal.z)
    }
    return point.id
  }
  const crossings = new Map<Corner, Map<Corner, Corner>>()
  const crossing = (inside: Corner, outside: Corner): Corner => {
    const known = crossings.get(inside)?.get(outside)
    if (known) return known
    let low = 0
    let high = 1
    let [a, b] = [inside.free, outside.free]
    let found = inside
    for (let step = 0; step < 4; step++) {
      const t = low + ((high - low) * a) / (a - b)
      found = corner(MathUtils.lerp(inside.u, outside.u, t), MathUtils.lerp(inside.v, outside.v, t))
      if (Math.abs(found.free) < 1e-5) break
      if (found.free > 0) [low, a] = [t, found.free]
      else [high, b] = [t, found.free]
    }
    if (!crossings.has(inside)) crossings.set(inside, new Map())
    crossings.get(inside)!.set(outside, found)
    return found
  }
  const one = new Vector3()
  const two = new Vector3()
  const triangle = (a: Corner, b: Corner, c: Corner) => {
    one.subVectors(b.at, a.at)
    two.subVectors(c.at, a.at)
    one.cross(two)
    if (one.lengthSq() < 1e-14) return
    const outwards = two.copy(a.normal).add(b.normal).add(c.normal).dot(one) > 0
    index.push(use(a), use(outwards ? b : c), use(outwards ? c : b))
  }
  const clipped = (points: [Corner, Corner, Corner]) => {
    if (points.every((point) => point.free < 0)) return
    const kept: Corner[] = []
    points.forEach((point, i) => {
      const next = points[(i + 1) % 3]!
      if (point.free >= 0) kept.push(point)
      if (point.free >= 0 !== next.free >= 0)
        kept.push(point.free >= 0 ? crossing(point, next) : crossing(next, point))
    })
    for (let i = 1; i + 1 < kept.length; i++) triangle(kept[0]!, kept[i]!, kept[i + 1]!)
  }
  for (let i = 0; i + 1 < vs.length; i++) {
    for (let j = 0; j + 1 < us.length; j++) {
      const [a, b] = [grid[i]![j]!, grid[i]![j + 1]!]
      const [c, d] = [grid[i + 1]![j]!, grid[i + 1]![j + 1]!]
      // The shorter diagonal follows the shape better
      if (a.at.distanceToSquared(d.at) < b.at.distanceToSquared(c.at)) {
        clipped([a, b, d])
        clipped([a, d, c])
      } else {
        clipped([a, b, c])
        clipped([b, d, c])
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  geometry.setIndex(index)
  return geometry
}

/** Where a profile sits on a path: its middle and its two directions. */
export interface Station {
  at: Vector3
  side: Vector3
  up: Vector3
}

/** Stations along spots on a surface: `side` is to the right of the path, `up` off the surface. */
export function stations(spots: Spot[], loop = false): Station[] {
  const n = spots.length
  return spots.map(({ at, normal }, i) => {
    const before = spots[loop ? (i + n - 1) % n : Math.max(0, i - 1)]!.at
    const after = spots[loop ? (i + 1) % n : Math.min(n - 1, i + 1)]!.at
    const side = new Vector3().subVectors(after, before).cross(normal).normalize()
    return { at, side, up: normal }
  })
}

export type Profile = readonly (readonly [side: number, up: number])[]

export interface SweepOptions {
  /** The path ends where it starts. */
  loop?: boolean
  /** The profile is a closed outline; its ends are then covered. */
  closed?: boolean
  /** Size of the profile at `t` (0 to 1) along the path: for tapered ends. */
  size?: (t: number) => number
}

/** Pulls a profile along a path: trims, lips, frames, bumpers. */
export function sweep(path: Station[], profile: Profile, options: SweepOptions = {}) {
  const { loop = false, closed = false, size = () => 1 } = options
  const rows = path.length
  const columns = profile.length
  const position = new Float32Array(rows * columns * 3)
  const point = new Vector3()
  path.forEach(({ at, side, up }, i) => {
    const scale = size(i / (rows - (loop ? 0 : 1)))
    profile.forEach(([a, b], j) => {
      point
        .copy(at)
        .addScaledVector(side, a * scale)
        .addScaledVector(up, b * scale)
        .toArray(position, (i * columns + j) * 3)
    })
  })
  // Faces look away from the middle of the profile
  const middle = profile.reduce<[number, number]>(
    ([x, y], [a, b]) => [x + a / columns, y + b / columns],
    [0, 0],
  )
  let turn = 0
  for (let j = 0; j + 1 < columns; j++) {
    const [a, b] = [profile[j]!, profile[j + 1]!]
    turn += (a[0] - middle[0]) * (b[1] - middle[1]) - (a[1] - middle[1]) * (b[0] - middle[0])
  }
  const along = new Vector3().subVectors(path[1]!.at, path[0]!.at)
  const handed = new Vector3().crossVectors(path[0]!.side, path[0]!.up).dot(along) > 0
  const flip = turn > 0 !== handed
  const index: number[] = []
  const quad = (a: number, b: number, c: number, d: number) => {
    if (flip) index.push(a, c, b, b, c, d)
    else index.push(a, b, c, b, d, c)
  }
  for (let i = 0; i < rows - (loop ? 0 : 1); i++) {
    const next = (i + 1) % rows
    for (let j = 0; j < columns - (closed ? 0 : 1); j++) {
      const k = (j + 1) % columns
      quad(i * columns + j, i * columns + k, next * columns + j, next * columns + k)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** Half a circle or an ellipse, `width` wide and `height` high: the section of a chrome trim. */
export function moulding(width: number, height: number, steps = 6): Profile {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = Math.PI * (i / steps)
    return [(Math.cos(angle) * width) / 2, Math.sin(angle) * height] as const
  })
}

/** An oval outline around the path. */
export function oval(width: number, height: number, steps = 10): Profile {
  return Array.from({ length: steps }, (_, i) => {
    const angle = Math.PI * 2 * (i / steps)
    return [(Math.cos(angle) * width) / 2, (Math.sin(angle) * height) / 2] as const
  })
}
