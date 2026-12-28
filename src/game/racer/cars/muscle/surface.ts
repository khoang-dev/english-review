import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import type { Curve } from '../../kit/geometry'

/**
 * Tools for the skin of the muscle car. Every vertex carries the normal of the smooth surface it
 * lies on instead of an average of the triangles around it, so few triangles give calm reflections.
 */

/** A place on a surface and the direction it looks to. */
export interface Spot {
  at: Vector3
  up: Vector3
}

/**
 * A smooth line through points `[z, value]`, straight on beyond its ends (a natural cubic spline).
 * Its bends flow into each other, which the kit's `along` doesn't promise: reflections show it.
 */
export function curve(points: Curve): (z: number) => number {
  const n = points.length
  const x = points.map((point) => point[0])
  const y = points.map((point) => point[1])
  const bend = new Array<number>(n).fill(0)
  const carry = new Array<number>(n).fill(0)
  const slope = (i: number) => (y[i + 1]! - y[i]!) / (x[i + 1]! - x[i]!)
  for (let i = 1; i < n - 1; i++) {
    const share = (x[i]! - x[i - 1]!) / (x[i + 1]! - x[i - 1]!)
    const p = share * bend[i - 1]! + 2
    bend[i] = (share - 1) / p
    carry[i] =
      ((6 * (slope(i) - slope(i - 1))) / (x[i + 1]! - x[i - 1]!) - share * carry[i - 1]!) / p
  }
  bend[n - 1] = 0
  for (let i = n - 2; i >= 0; i--) bend[i] = bend[i]! * bend[i + 1]! + carry[i]!

  const first = slope(0) - ((x[1]! - x[0]!) * bend[1]!) / 6
  const last = slope(n - 2) + ((x[n - 1]! - x[n - 2]!) * bend[n - 2]!) / 6
  return (z) => {
    if (z <= x[0]!) return y[0]! + (z - x[0]!) * first
    if (z >= x[n - 1]!) return y[n - 1]! + (z - x[n - 1]!) * last
    let i = 0
    while (x[i + 1]! < z) i++
    const h = x[i + 1]! - x[i]!
    const a = (x[i + 1]! - z) / h
    const b = 1 - a
    return (
      a * y[i]! +
      b * y[i + 1]! +
      ((a * a * a - a) * bend[i]! + (b * b * b - b) * bend[i + 1]!) * ((h * h) / 6)
    )
  }
}

/** The larger of two values, with a round transition where they are less than `k` apart. */
export const larger = (a: number, b: number, k: number) =>
  Math.max(a, b) + Math.max(k - Math.abs(a - b), 0) ** 3 / (6 * k * k)

/** The smaller of two values, with a round transition. */
export const smaller = (a: number, b: number, k: number) => -larger(-a, -b, k)

/** 0 below zero, `t` above, with a round knee about `k` wide. */
export const knee = (t: number, k: number) => (t + Math.sqrt(t * t + k * k)) / 2

/** 0 to 1 without kinks at either end. */
export function ease(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  return x * x * x * (x * (6 * x - 15) + 10)
}

/** `count` + 1 even steps from `a` to `b`. */
export const steps = (a: number, b: number, count: number) =>
  Array.from({ length: count + 1 }, (_, i) => a + ((b - a) * i) / count)

/**
 * A mesh through a net of spots, rows × columns. `wanted` leaves cells out. The faces turn to where
 * the spots look, whatever the order of rows and columns.
 */
export function net(
  rows: Spot[][],
  wanted: (row: number, column: number) => boolean = () => true,
): BufferGeometry {
  const columns = rows[0]!.length
  const place = new Int32Array(rows.length * columns).fill(-1)
  const position: number[] = []
  const normal: number[] = []
  const index: number[] = []
  const vertex = (at: number) => {
    if (place[at]! < 0) {
      place[at] = position.length / 3
      const spot = rows[Math.floor(at / columns)]![at % columns]!
      position.push(spot.at.x, spot.at.y, spot.at.z)
      normal.push(spot.up.x, spot.up.y, spot.up.z)
    }
    return place[at]!
  }
  const ab = new Vector3()
  const ac = new Vector3()
  const triangle = (i: number, a: Spot, j: number, b: Spot, k: number, c: Spot) => {
    ab.subVectors(b.at, a.at)
    ac.subVectors(c.at, a.at)
    ab.cross(ac)
    if (ab.lengthSq() < 1e-14) return
    const facing = ab.dot(a.up) + ab.dot(b.up) + ab.dot(c.up)
    if (facing > 0) index.push(vertex(i), vertex(j), vertex(k))
    else index.push(vertex(i), vertex(k), vertex(j))
  }
  for (let row = 0; row + 1 < rows.length; row++) {
    for (let column = 0; column + 1 < columns; column++) {
      if (!wanted(row, column)) continue
      const i = row * columns + column
      const a = rows[row]![column]!
      const d = rows[row + 1]![column + 1]!
      triangle(i, a, i + 1, rows[row]![column + 1]!, i + columns + 1, d)
      triangle(i, a, i + columns + 1, d, i + columns, rows[row + 1]![column]!)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  geometry.setIndex(index)
  return geometry
}

/** A spot of any surface given by two parameters; `flip` when it looks to the wrong side. */
export function spotOf(
  surface: (u: number, v: number) => Vector3,
  u: number,
  v: number,
  flip = false,
  e = 1e-3,
): Spot {
  const du = surface(u + e, v).sub(surface(u - e, v))
  const dv = surface(u, v + e).sub(surface(u, v - e))
  const up = du.cross(dv).normalize()
  return { at: surface(u, v), up: flip ? up.negate() : up }
}

/** A mesh of a surface given by two parameters. */
export const sheet = (
  surface: (u: number, v: number) => Vector3,
  us: number[],
  vs: number[],
  flip = false,
) => net(us.map((u) => vs.map((v) => spotOf(surface, u, v, flip))))

const between = new Vector3()

/** The direction of a path of spots at `i`. */
function heading(path: Spot[], i: number, closed: boolean, target = new Vector3()): Vector3 {
  const n = path.length
  const before = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)]!
  const after = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!
  return target.subVectors(after.at, before.at).normalize()
}

/** The spot `across` to the side of a path and `lift` above the surface. */
function beside(path: Spot[], i: number, closed: boolean, across: number, lift: number): Vector3 {
  const { at, up } = path[i]!
  const side = heading(path, i, closed, between).cross(up).normalize()
  return at.clone().addScaledVector(side, across).addScaledVector(up, lift)
}

/** A flat band lying on a surface along a path: gaps between panels, painted lines. */
export function band(path: Spot[], width: number, lift = 0.0014, closed = false): BufferGeometry {
  const rows = path.map((spot, i) =>
    [-width / 2, width / 2].map((across) => ({
      at: beside(path, i, closed, across, lift),
      up: spot.up,
    })),
  )
  if (closed) rows.push(rows[0]!)
  return net(rows)
}

/**
 * A moulding with a round back along a path on a surface: chrome strips and window surrounds. It
 * stands `height` proud and gets thinner towards open ends.
 */
export function bead(
  path: Spot[],
  width: number,
  height: number,
  { closed = false, sides = 3 }: { closed?: boolean; sides?: number } = {},
): BufferGeometry {
  const rows = path.map((spot, i) => {
    const end = closed ? 1 : i === 0 || i === path.length - 1 ? 0.35 : 1
    const side = heading(path, i, closed).cross(spot.up).normalize()
    return steps(0, Math.PI, sides).map((angle) => {
      const across = -Math.cos(angle)
      const lift = Math.sin(angle)
      return {
        at: beside(path, i, closed, (across * width * end) / 2, lift * height * end - 0.001),
        up: spot.up
          .clone()
          .multiplyScalar(lift / height)
          .addScaledVector(side, (across * 2) / width)
          .normalize(),
      }
    })
  })
  if (closed) rows.push(rows[0]!)
  return net(rows)
}
