import {
  BufferAttribute,
  BufferGeometry,
  Group,
  LatheGeometry,
  MathUtils,
  Matrix4,
  Mesh,
  Vector2,
  Vector3,
} from 'three'
import type { Material } from 'three'
import { mirror } from '../../kit/geometry'
import { skinAt } from './skin'
import type { Spot } from './skin'

/** Ways to make panels, trim and small parts that lie exactly on the skin of the camper. */

/** A place on the unrolled skin: metres around the van, and height. */
export type Flat = readonly [s: number, y: number]

const e1 = new Vector3()
const e2 = new Vector3()

/** Collects points with their exact normals; the faces turn to the side the normals look at. */
export class Mold {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly uvs: number[] = []
  private readonly faces: number[] = []

  add({ point, normal }: Spot, u = 0, v = 0): number {
    this.positions.push(point.x, point.y, point.z)
    this.normals.push(normal.x, normal.y, normal.z)
    this.uvs.push(u, v)
    return this.positions.length / 3 - 1
  }

  private corner(i: number, out: Vector3) {
    return out.fromArray(this.positions, i * 3)
  }

  triangle(a: number, b: number, c: number) {
    const { x, y, z } = this.corner(a, e1)
    this.corner(b, e1)
    this.corner(c, e2)
    const nx = (e1.y - y) * (e2.z - z) - (e1.z - z) * (e2.y - y)
    const ny = (e1.z - z) * (e2.x - x) - (e1.x - x) * (e2.z - z)
    const nz = (e1.x - x) * (e2.y - y) - (e1.y - y) * (e2.x - x)
    if (nx * nx + ny * ny + nz * nz < 1e-16) return
    let facing = 0
    for (const i of [a, b, c])
      facing +=
        nx * this.normals[i * 3]! + ny * this.normals[i * 3 + 1]! + nz * this.normals[i * 3 + 2]!
    if (facing < 0) this.faces.push(a, c, b)
    else this.faces.push(a, b, c)
  }

  /** Fills the space between rows of points of the same length. */
  weave(rows: number[][], closed = false) {
    for (let i = 0; i + 1 < rows.length; i++) {
      const row = rows[i]!
      const next = rows[i + 1]!
      for (let j = 0; j < row.length - (closed ? 0 : 1); j++) {
        const k = (j + 1) % row.length
        this.triangle(row[j]!, row[k]!, next[j]!)
        this.triangle(row[k]!, next[k]!, next[j]!)
      }
    }
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry()
    const set = (name: string, values: number[], size: number) =>
      geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size))
    set('position', this.positions, 3)
    set('normal', this.normals, 3)
    set('uv', this.uvs, 2)
    geometry.setIndex(this.faces)
    return geometry
  }
}

/** A surface through rows of spots; `u` runs along the rows, `v` across them. */
export function sheet(rows: Spot[][], closed = false): BufferGeometry {
  const mold = new Mold()
  const last = Math.max(1, rows.length - 1)
  mold.weave(
    rows.map((row, i) =>
      row.map((spot, j) => mold.add(spot, j / Math.max(1, row.length - 1), i / last)),
    ),
    closed,
  )
  return mold.build()
}

/** The other side of a spot, for what is seen from inside. */
export const inwards = ({ point, normal }: Spot): Spot => ({ point, normal: normal.negate() })

/**
 * A closed path around some corners, each rounded with `radius`. Give the corners clockwise,
 * beginning at the lower left. Every corner gets `arc` steps, the edges after it `edges[i]` steps.
 */
export function rounded(corners: Flat[], radius: number | number[], arc = 6, edges = [6]): Flat[] {
  const n = corners.length
  const path: Flat[] = []
  const ends = corners.map((corner, i) => {
    const size = typeof radius === 'number' ? radius : radius[i]!
    const to = (other: Flat) => new Vector2(other[0] - corner[0], other[1] - corner[1]).normalize()
    const u = to(corners[(i + n - 1) % n]!)
    const v = to(corners[(i + 1) % n]!)
    const half = Math.acos(MathUtils.clamp(u.dot(v), -1, 1)) / 2
    const reach = size / Math.tan(half)
    const middle = u
      .clone()
      .add(v)
      .normalize()
      .multiplyScalar(size / Math.sin(half))
    const from = u.multiplyScalar(reach).sub(middle)
    const to2 = v.multiplyScalar(reach).sub(middle)
    return { corner, middle, from, to: to2, sweep: Math.PI - 2 * half }
  })
  ends.forEach(({ corner, middle, from, to, sweep }, i) => {
    const at = (k: number): Flat => {
      const a = Math.sin((1 - k) * sweep) / Math.sin(sweep)
      const b = Math.sin(k * sweep) / Math.sin(sweep)
      return [
        corner[0] + middle.x + from.x * a + to.x * b,
        corner[1] + middle.y + from.y * a + to.y * b,
      ]
    }
    for (let k = 0; k <= arc; k++) path.push(at(k / arc))
    const next = ends[(i + 1) % n]!
    const start = at(1)
    const end: Flat = [
      next.corner[0] + next.middle.x + next.from.x,
      next.corner[1] + next.middle.y + next.from.y,
    ]
    const steps = edges[i % edges.length]!
    for (let k = 1; k < steps; k++) path.push(mix(start, end, k / steps))
  })
  return path
}

/** A place between two others. */
export const mix = (a: Flat, b: Flat, t: number): Flat => [
  MathUtils.lerp(a[0], b[0], t),
  MathUtils.lerp(a[1], b[1], t),
]

/** Even steps from the first place over the others to the last. */
export function trace(points: Flat[], step = 0.05): Flat[] {
  const path: Flat[] = [points[0]!]
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!]
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let k = 1; k <= steps; k++) path.push(mix(a, b, k / steps))
  }
  return path
}

/** Puts a path on the skin. */
export const lay = (path: Flat[], lift = 0): Spot[] => path.map(([s, y]) => skinAt(s, y, lift))

/** `[across, out]`: outwards from a clockwise path, or upwards from one that goes to the right. */
export type Profile = readonly (readonly [across: number, out: number])[]

/** Pulls a profile along a path of spots: seals, trim, bumpers, gaps. */
export function sweep(
  path: Spot[],
  profile: Profile,
  { closed = false, scale }: { closed?: boolean; scale?: (t: number) => number } = {},
): BufferGeometry {
  const n = path.length
  const columns = profile.length
  const positions = new Float32Array(n * columns * 3)
  const tangent = new Vector3()
  const across = new Vector3()
  path.forEach(({ point, normal }, i) => {
    const before = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)]!.point
    const after = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!.point
    tangent.subVectors(after, before)
    across.crossVectors(tangent, normal).normalize()
    const size = scale ? scale(i / (n - 1)) : 1
    profile.forEach(([a, out], j) => {
      const at = (i * columns + j) * 3
      positions[at] = point.x + across.x * a * size + normal.x * out * size
      positions[at + 1] = point.y + across.y * a * size + normal.y * out * size
      positions[at + 2] = point.z + across.z * a * size + normal.z * out * size
    })
  })
  const faces: number[] = []
  for (let i = 0; i < n - (closed ? 0 : 1); i++) {
    for (let j = 0; j + 1 < columns; j++) {
      const a = i * columns + j
      const c = ((i + 1) % n) * columns + j
      faces.push(a, a + 1, c, a + 1, c + 1, c)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}

/** A round bead `width` wide and `height` high. */
export const bead = (width: number, height: number, steps = 6): Profile =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const angle = Math.PI * (1 - i / steps)
    return [(Math.cos(angle) * width) / 2, Math.sin(angle) * height] as const
  })

/** The dark line between two panels. */
export const gap = (path: Flat[], width = 0.007, closed = false) =>
  sweep(
    lay(path, 0.0014),
    [
      [-width / 2, 0],
      [width / 2, 0],
    ],
    { closed },
  )

/** A part turned around +z; the profile goes from outside to the middle: `[radius, z]`. */
export function turned(profile: readonly (readonly [number, number])[], segments = 28) {
  return new LatheGeometry(
    profile.map(([radius, z]) => new Vector2(radius, z)),
    segments,
  ).rotateX(Math.PI / 2)
}

/**
 * Moves a part made around the origin to a spot: its x goes to the right for someone looking at
 * the van there, its y up, its z out of the skin.
 */
export function mount(geometry: BufferGeometry, { point, normal }: Spot, roll = 0) {
  const right = new Vector3(0, 1, 0).cross(normal).normalize()
  const up = new Vector3().crossVectors(normal, right)
  const matrix = new Matrix4().makeBasis(right, up, normal)
  if (roll) matrix.multiply(new Matrix4().makeRotationZ(roll))
  return geometry.applyMatrix4(matrix.setPosition(point))
}

/** A sticker around a place on the skin, bent like the skin; upright for who reads it. */
export function sticker(
  [s, y]: Flat,
  width: number,
  height: number,
  { roll = 0, lift = 0.003, columns = 10, rows = 4 } = {},
): BufferGeometry {
  const cos = Math.cos(roll)
  const sin = Math.sin(roll)
  return sheet(
    Array.from({ length: rows + 1 }, (_, i) =>
      Array.from({ length: columns + 1 }, (_, j) => {
        const right = (j / columns - 0.5) * width
        const up = (i / rows - 0.5) * height
        return skinAt(s - right * cos + up * sin, y + right * sin + up * cos, lift)
      }),
    ),
  )
}

/** Gathers the pieces of the car by material; `weld` joins them at the end. */
export class Parts {
  readonly group = new Group()

  add(material: Material, ...geometries: BufferGeometry[]) {
    for (const geometry of geometries) this.group.add(new Mesh(geometry, material))
  }

  /** The same on the right and on the left. */
  both(material: Material, ...geometries: BufferGeometry[]) {
    for (const geometry of geometries) this.add(material, geometry, mirror(geometry))
  }
}
