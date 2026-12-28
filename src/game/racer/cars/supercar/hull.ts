import { BufferAttribute, BufferGeometry, MathUtils, Vector3 } from 'three'

/**
 * Smooth skins made of lines that run from nose to tail. Glass, lamps and gaps ask the skin where
 * it is (`find`), so they lie on it and never float. Everything here is the right half of the car.
 */

/** A value along the car, `[t, value]` from front to back. */
export type Keys = readonly (readonly [t: number, value: number])[]

/** A cubic spline whose curvature never jumps: a jump would show as a kink in the reflections. */
export class Flow {
  private readonly t: number[]
  private readonly value: number[]
  /** Second derivative at every key, zero at both ends. */
  private readonly bend: number[]

  constructor(keys: Keys) {
    const t = keys.map((key) => key[0])
    const value = keys.map((key) => key[1])
    const bend = keys.map(() => 0)
    const upper = keys.map(() => 0)
    for (let i = 1; i + 1 < keys.length; i++) {
      const before = t[i]! - t[i - 1]!
      const after = t[i + 1]! - t[i]!
      const turn = (value[i + 1]! - value[i]!) / after - (value[i]! - value[i - 1]!) / before
      const pivot = 2 * (before + after) - before * upper[i - 1]!
      upper[i] = after / pivot
      bend[i] = (6 * turn - before * bend[i - 1]!) / pivot
    }
    for (let i = keys.length - 2; i > 0; i--) bend[i]! -= upper[i]! * bend[i + 1]!
    this.t = t
    this.value = value
    this.bend = bend
  }

  /** The stretch between two keys that `t` lies in. */
  stretch(t: number): number {
    let i = 0
    while (i < this.t.length - 2 && this.t[i + 1]! < t) i++
    return i
  }

  at(t: number, i = this.stretch(t)): number {
    const from = this.t[i]!
    const to = this.t[i + 1]!
    const span = to - from
    // Straight on past both ends
    const inside = t < from ? from : t > to ? to : t
    const b = (inside - from) / span
    const a = 1 - b
    const v0 = this.value[i]!
    const v1 = this.value[i + 1]!
    const d0 = this.bend[i]!
    const d1 = this.bend[i + 1]!
    const value =
      a * v0 + b * v1 + (((a * a * a - a) * d0 + (b * b * b - b) * d1) * span * span) / 6
    if (inside === t) return value
    const slope = (v1 - v0) / span + (((3 * b * b - 1) * d1 - (3 * a * a - 1) * d0) * span) / 6
    return value + slope * (t - inside)
  }
}

/** One line of a skin: `[t, x, y, back]`; its points are at z = t + back. */
export type Line = readonly (readonly [t: number, x: number, y: number, back?: number])[]

/** A place on a skin: `t` along the car, `v` across it (0 the first line, 1 the next…). */
export interface Place {
  t: number
  v: number
}

/** From where a place is looked up: the side (z, y), above (x, z) or the front and back (x, y). */
export type View = 'side' | 'top' | 'face'

const AXES = { side: ['z', 'y'], top: ['x', 'z'], face: ['x', 'y'] } as const

export class Hull {
  /** `v` of the middle of the car. Higher values are its left half. */
  readonly middle: number
  private readonly lines: { x: Flow; y: Flow; back: Flow }[]

  /**
   * The skin runs near its lines like a sheet of steel over ribs: lines close to each other make
   * an edge, lines far apart a round. The last line is the middle of the car (x = 0).
   */
  constructor(lines: readonly Line[]) {
    this.middle = lines.length - 1
    this.lines = lines.map((line) => ({
      x: new Flow(line.map(([t, x]) => [t, x])),
      y: new Flow(line.map(([t, , y]) => [t, y])),
      back: new Flow(line.map(([t, , , back = 0]) => [t, back])),
    }))
  }

  point(t: number, v: number, out = new Vector3()): Vector3 {
    const { middle } = this
    if (v > middle) {
      this.point(t, 2 * middle - v, out)
      out.x *= -1
      return out
    }
    const k = MathUtils.clamp(Math.floor(v), 0, middle - 1)
    const f = v - k
    const g = 1 - f
    const before = (g * g * g) / 6
    const after = (f * f * f) / 6
    out.set(0, 0, t)
    // Beyond the first line it goes straight on, beyond the middle comes the other half
    if (k) this.add(out, k - 1, t, before)
    this.add(out, k, t, (3 * f * f * f - 6 * f * f + 4) / 6 + (k ? 0 : 2 * before))
    this.add(out, k + 1, t, (3 * g * g * g - 6 * g * g + 4) / 6 - (k ? 0 : before))
    if (k + 2 > middle) this.add(out, middle - 1, t, after, -1)
    else this.add(out, k + 2, t, after)
    return out
  }

  private add(out: Vector3, index: number, t: number, weight: number, side = 1) {
    const { x, y, back } = this.lines[index]!
    const i = x.stretch(t)
    out.x += side * weight * x.at(t, i)
    out.y += weight * y.at(t, i)
    out.z += weight * back.at(t, i)
  }

  normal(t: number, v: number, out = new Vector3()): Vector3 {
    const across = this.point(t, v + 0.02, out).sub(this.point(t, Math.max(0, v - 0.02), scratch))
    const along = this.point(t + 0.004, v, scratch).sub(this.point(t - 0.004, v, scratch2))
    return across.cross(along).normalize()
  }

  /** The point at a place, raised off the skin by `lift`. */
  on({ t, v }: Place, lift = 0): Vector3 {
    const point = this.point(t, v)
    return lift ? point.addScaledVector(this.normal(t, v), lift) : point
  }

  /** The place that is seen at (a, b); `near` is a rough guess, best on the same side. */
  find(view: View, a: number, b: number, near: Place): Place {
    const [p, q] = AXES[view]
    let { t, v } = near
    for (let i = 0; i < 24; i++) {
      this.point(t, v, probe)
      const da = a - probe[p]
      const db = b - probe[q]
      if (Math.abs(da) + Math.abs(db) < 2e-5) break
      const e = 1e-3
      this.point(t + e, v, probeT)
      this.point(t, v + e, probeV)
      const at = (probeT[p] - probe[p]) / e
      const av = (probeV[p] - probe[p]) / e
      const bt = (probeT[q] - probe[q]) / e
      const bv = (probeV[q] - probe[q]) / e
      const area = at * bv - av * bt || 1e-9
      t += MathUtils.clamp((da * bv - av * db) / area, -0.12, 0.12)
      v += MathUtils.clamp((at * db - da * bt) / area, -0.4, 0.4)
    }
    return { t, v }
  }

  /** The height across the skin where it reaches `y` at `t`, looked for between two lines. */
  level(t: number, y: number, from = 0, to = this.middle): number {
    let [low, high] = [from, to]
    for (let i = 0; i < 22; i++) {
      const v = (low + high) / 2
      if (this.point(t, v, probe).y < y) low = v
      else high = v
    }
    return (low + high) / 2
  }

  /** A piece of the skin through rows of places, facing outwards. */
  sheet(rows: readonly (readonly Place[])[], lift = 0): BufferGeometry {
    const points = rows.map((row) => row.map((place) => this.on(place, lift)))
    const normals = rows.map((row) => row.map(({ t, v }) => this.normal(t, v)))
    return mesh(points, normals)
  }
}

const scratch = new Vector3()
const scratch2 = new Vector3()
const probe = new Vector3()
const probeT = new Vector3()
const probeV = new Vector3()

/** A net of points with known normals; the faces look where the normals point. */
export function mesh(points: Vector3[][], normals: Vector3[][]): BufferGeometry {
  const columns = points[0]!.length
  const position = new Float32Array(points.length * columns * 3)
  const normal = new Float32Array(points.length * columns * 3)
  const index: number[] = []
  let facing = 0
  const [ab, ac] = [new Vector3(), new Vector3()]
  points.forEach((row, i) =>
    row.forEach((point, j) => {
      const at = i * columns + j
      point.toArray(position, at * 3)
      normals[i]![j]!.toArray(normal, at * 3)
      if (!i || !j) return
      index.push(at - columns - 1, at - columns, at - 1, at - columns, at, at - 1)
      const corner = points[i - 1]![j - 1]!
      ab.subVectors(points[i - 1]![j]!, corner)
      ac.subVectors(points[i]![j - 1]!, corner)
      facing += ab.cross(ac).dot(normals[i]![j]!)
    }),
  )
  if (facing < 0) index.reverse()
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('normal', new BufferAttribute(normal, 3))
  geometry.setIndex(index)
  return geometry
}
