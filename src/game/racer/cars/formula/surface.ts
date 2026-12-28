import { BufferAttribute, BufferGeometry, MathUtils, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mirror, skin } from '../../kit/geometry'
import type { Point } from '../../kit/geometry'

/**
 * Surfaces for bodywork and wings. They follow their control points as cubic B-splines: they stay
 * inside the net and bend evenly, so reflections run over them without dents or kinks.
 */

/** Which control points count at a place on a spline, how much, and how fast that changes. */
interface Weights {
  first: number
  value: number[]
  slope: number[]
}

interface Place {
  point: Vector3
  along: Vector3
  across: Vector3
  normal: Vector3
}

/** `t` runs from 0 at the first point to 1 at the last; the spline touches only those two. */
function weigh(count: number, t: number): Weights {
  const degree = Math.min(3, count - 1)
  const spans = count - degree
  const at = MathUtils.clamp(t, 0, 1) * spans
  const first = Math.min(Math.floor(at), spans - 1)
  const knot = (i: number) => MathUtils.clamp(i - degree, 0, spans)
  const k = first + degree
  let value = [1]
  let lower = value
  for (let j = 1; j <= degree; j++) {
    const next: number[] = []
    let saved = 0
    for (let r = 0; r < j; r++) {
      const right = knot(k + r + 1) - at
      const left = at - knot(k + 1 - j + r)
      const share = value[r]! / (right + left)
      next.push(saved + right * share)
      saved = left * share
    }
    next.push(saved)
    lower = value
    value = next
  }
  const slope = value.map((_, r) => {
    const i = first + r
    const rise = r > 0 ? lower[r - 1]! / (knot(i + degree) - knot(i)) : 0
    const fall = r < degree ? lower[r]! / (knot(i + degree + 1) - knot(i + 1)) : 0
    return degree * spans * (rise - fall)
  })
  return { first, value, slope }
}

/** `count` + 1 even steps from `from` to `to`. */
export const steps = (count: number, from = 0, to = 1) =>
  Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count)

/**
 * A piece of bodywork over a net of control points: `net[i][j]` has rows from front to back and
 * points across, from the middle of the top over the right side to the bottom.
 */
export class Sheet {
  private readonly flat: Float64Array
  private readonly rows: number
  private readonly columns: number

  constructor(net: Point[][]) {
    this.rows = net.length
    this.columns = net[0]!.length
    this.flat = new Float64Array(net.flat(2))
  }

  private solve(u: Weights, v: Weights): Place {
    const sum = [0, 0, 0, 0, 0, 0, 0, 0, 0]
    for (let i = 0; i < u.value.length; i++) {
      const start = ((u.first + i) * this.columns + v.first) * 3
      for (let j = 0; j < v.value.length; j++) {
        const share = u.value[i]! * v.value[j]!
        const along = u.slope[i]! * v.value[j]!
        const across = u.value[i]! * v.slope[j]!
        for (let axis = 0; axis < 3; axis++) {
          const corner = this.flat[start + j * 3 + axis]!
          sum[axis]! += corner * share
          sum[axis + 3]! += corner * along
          sum[axis + 6]! += corner * across
        }
      }
    }
    const along = new Vector3().fromArray(sum, 3)
    const across = new Vector3().fromArray(sum, 6)
    const normal = new Vector3().crossVectors(along, across)
    return { point: new Vector3().fromArray(sum), along, across, normal }
  }

  /** The surface at `u` (front to back) and `v` (across), both 0 to 1. */
  private look(
    u: number,
    v: number,
    row = weigh(this.rows, u),
    column = weigh(this.columns, v),
  ): Place {
    const found = this.solve(row, column)
    // At a tip all points of a row fall together: take the direction from right beside it
    if (found.normal.lengthSq() < 1e-12)
      found.normal = this.solve(
        weigh(this.rows, MathUtils.clamp(u, 0.004, 0.996)),
        weigh(this.columns, MathUtils.clamp(v, 0.004, 0.996)),
      ).normal
    found.normal.normalize()
    return found
  }

  /** A point `lift` metres above the surface. */
  at(u: number, v: number, lift = 0): Vector3 {
    const { point, normal } = this.look(u, v)
    return point.addScaledVector(normal, lift)
  }

  /** `u` where the line at `v` reaches `z`. */
  row(z: number, v = 0): number {
    const column = weigh(this.columns, v)
    let from = 0
    let to = 1
    for (let i = 0; i < 18; i++) {
      const middle = (from + to) / 2
      if (this.solve(weigh(this.rows, middle), column).point.z < z) from = middle
      else to = middle
    }
    return (from + to) / 2
  }

  /** `v` where the row at `u` gets as far out as `x` or, on the way down, as low as `y`. */
  column(u: number, goal: { x: number } | { y: number }, from = 0, to = 1): number {
    const row = weigh(this.rows, u)
    for (let i = 0; i < 18; i++) {
      const middle = (from + to) / 2
      const { point } = this.solve(row, weigh(this.columns, middle))
      if ('x' in goal ? point.x < goal.x : point.y > goal.y) from = middle
      else to = middle
    }
    return (from + to) / 2
  }

  /**
   * Finds the place with the given height (seen from the side) or offset (seen from above) at `z`,
   * starting to look at `near`.
   */
  find(z: number, goal: { x: number } | { y: number }, near: [u: number, v: number]) {
    let [u, v] = near
    const axis = 'x' in goal ? 'x' : 'y'
    const wanted = 'x' in goal ? goal.x : goal.y
    for (let i = 0; i < 12; i++) {
      const { point, along, across } = this.look(u, v)
      const a = wanted - point[axis]
      const b = z - point.z
      const size = along[axis] * across.z - across[axis] * along.z
      if (Math.abs(size) < 1e-9 || Math.abs(a) + Math.abs(b) < 1e-6) break
      u = MathUtils.clamp(u + (a * across.z - across[axis] * b) / size, 0, 1)
      v = MathUtils.clamp(v + (along[axis] * b - a * along.z) / size, 0, 1)
    }
    return [u, v] as [u: number, v: number]
  }

  /** The skin through rows at `us`, with points at `across(u)` or the same ones in every row. */
  mesh(us: number[], across: number[] | ((u: number) => number[]), lift = 0): BufferGeometry {
    const same = typeof across === 'function' ? undefined : across
    const weights = same?.map((v) => weigh(this.columns, v))
    const position: number[] = []
    const normal: number[] = []
    const uv: number[] = []
    const index: number[] = []
    us.forEach((u, i) => {
      const vs = typeof across === 'function' ? across(u) : across
      const row = weigh(this.rows, u)
      vs.forEach((v, j) => {
        const { point, normal: n } = this.look(u, v, row, weights?.[j])
        position.push(point.x + n.x * lift, point.y + n.y * lift, point.z + n.z * lift)
        normal.push(n.x, n.y, n.z)
        uv.push(u, v)
        if (!i || !j) return
        const d = i * vs.length + j
        const c = d - 1
        const b = d - vs.length
        const a = b - 1
        index.push(a, c, b, b, c, d)
      })
    })
    return compose(position, normal, uv, index)
  }
}

function compose(position: number[], normal: number[], uv: number[], index: number[]) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  geometry.setIndex(index)
  return geometry
}

/** One cut through a wing, fin or arm: its front and rear edge and its thickness, in metres. */
export interface Rib {
  a: Point
  b: Point
  thick: number
  /** How far the middle bends up, for a wing drawn from left to right. */
  bend?: number
}

/** Half the thickness of a wing section at `s` of its chord: round in front, sharp behind. */
const wingShape = (s: number) =>
  5 * (0.2969 * Math.sqrt(s) - 0.126 * s - 0.3516 * s ** 2 + 0.2843 * s ** 3 - 0.1036 * s ** 4)

/** Wings, fins, plates and suspension arms: a thin section carried from rib to rib. */
export class Blade {
  private readonly ribs: number[][]

  /** `plate` keeps the thickness even and rounds both edges, instead of a wing section. */
  constructor(
    ribs: Rib[],
    private readonly plate = false,
  ) {
    this.ribs = ribs.map(({ a, b, thick, bend = 0 }) => [...a, ...b, thick, bend])
  }

  private cut(t: number) {
    const { first, value, slope } = weigh(this.ribs.length, t)
    const at = new Array<number>(8).fill(0)
    const way = new Vector3()
    value.forEach((share, i) => {
      const rib = this.ribs[first + i]!
      rib.forEach((number, k) => (at[k] = at[k]! + number * share))
      way.x += (rib[0]! + rib[3]!) * slope[i]!
      way.y += (rib[1]! + rib[4]!) * slope[i]!
      way.z += (rib[2]! + rib[5]!) * slope[i]!
    })
    const front = new Vector3().fromArray(at)
    const chord = new Vector3().fromArray(at, 3).sub(front)
    const up = chord.clone().cross(way).normalize()
    return { front, chord, up, thick: at[6]!, bend: at[7]! }
  }

  /** `t` along the blade, `s` from front to rear edge, on the upper side (1) or the lower (-1). */
  at(t: number, s: number, side: number, lift = 0, cut = this.cut(t)): Vector3 {
    const { front, chord, up, thick, bend } = cut
    return front
      .clone()
      .addScaledVector(chord, s)
      .addScaledVector(up, bend * 4 * s * (1 - s) + side * (this.half(s, chord, thick) + lift))
  }

  private half(s: number, chord: Vector3, thick: number): number {
    if (!this.plate) return thick * wingShape(s)
    const edge = (Math.min(s, 1 - s) * chord.length()) / (thick / 2)
    return (thick / 2) * (edge < 1 ? Math.sqrt(1 - (1 - edge) ** 2) : 1)
  }

  /** `closed` puts lids on both ends; leave them out where the ends are hidden. */
  mesh(along = 8, across = 7, closed = true): BufferGeometry {
    const loops = steps(along).map((t) => {
      const cut = this.cut(t)
      const { chord, thick } = cut
      const round = Math.min(0.49, thick / 2 / chord.length())
      const places = this.plate
        ? [0, round * 0.3, ...steps(across, round, 1 - round), 1 - round * 0.3, 1]
        : steps(across).map((s) => (1 - Math.cos(s * Math.PI)) / 2)
      const upper = places.map((s) => this.at(t, s, 1, 0, cut))
      const lower = places.map((s) => this.at(t, s, -1, 0, cut))
      return { upper, lower, loop: [...[...upper].reverse(), ...lower.slice(1)] }
    })
    const body = skin(
      loops.map(({ loop }) => loop),
      true,
    )
    if (this.plate) closeSeam(body, loops.length)
    if (!closed) return body
    const [start, end] = [loops[0]!, loops.at(-1)!]
    return mergeGeometries([
      body,
      skin([start.upper, start.lower], true),
      skin([end.upper, end.lower]),
    ])
  }

  /** A smooth piece just above one side, for lettering: its uv runs over it from 0 to 1. */
  label(
    side: 1 | -1,
    [t0, t1]: [number, number],
    [s0, s1]: [number, number],
    lift = 0.0015,
  ): BufferGeometry {
    return skin(
      steps(12, t0, t1).map((t) => steps(6, s0, s1).map((s) => this.at(t, s, side, lift))),
      side < 0,
    )
  }
}

/** The rounded rear edge starts and ends at the same points: give both the same normals. */
function closeSeam(geometry: BufferGeometry, rows: number) {
  const normal = geometry.getAttribute('normal') as BufferAttribute
  const columns = normal.count / rows
  const a = new Vector3()
  const b = new Vector3()
  for (let i = 0; i < rows; i++) {
    const first = i * columns
    const last = first + columns - 1
    a.fromBufferAttribute(normal, first).add(b.fromBufferAttribute(normal, last)).normalize()
    normal.setXYZ(first, a.x, a.y, a.z)
    normal.setXYZ(last, a.x, a.y, a.z)
  }
}

/** A slim arm from `a` to `b` with a wing section, `chord` deep in the wind. */
export function arm(a: Point, b: Point, chord: number, thick: number): BufferGeometry {
  const rib = ([x, y, z]: Point): Rib => ({
    a: [x, y, z - chord * 0.4],
    b: [x, y, z + chord * 0.6],
    thick,
  })
  return new Blade([rib(a), rib(b)]).mesh(1, 6, false)
}

/** The geometry and its reflection on the other side of the car, in one. */
export function both(geometry: BufferGeometry): BufferGeometry {
  const { count } = geometry.getAttribute('position')
  if (!geometry.index) geometry.setIndex(Array.from({ length: count }, (_, i) => i))
  return mergeGeometries([geometry, mirror(geometry)])
}

/** Fill `uv` with two values that depend on the place. */
export function field(
  geometry: BufferGeometry,
  value: (x: number, y: number, z: number) => readonly [number, number],
): BufferGeometry {
  const position = geometry.getAttribute('position')
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++)
    uv.set(value(position.getX(i), position.getY(i), position.getZ(i)), i * 2)
  geometry.setAttribute('uv', new BufferAttribute(uv, 2))
  return geometry
}
