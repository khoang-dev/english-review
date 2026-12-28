import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Group,
  MathUtils,
  Matrix3,
  Mesh,
  TubeGeometry,
  Vector3,
} from 'three'
import type { Material, Object3D } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Shapes the cars are built from. A car looks towards -z, its right side is at +x. */

export type Point = readonly [x: number, y: number, z: number]

/** A smooth value along the car: `[z, value]` from front (-z) to back, without overshoot. */
export type Curve = readonly (readonly [z: number, value: number])[]

/** Reads a curve at `z` (monotone cubic, so it never bulges past its points). */
export function along(curve: Curve, z: number): number {
  const n = curve.length
  if (z <= curve[0]![0]) return curve[0]![1]
  if (z >= curve[n - 1]![0]) return curve[n - 1]![1]
  let i = 0
  while (curve[i + 1]![0] < z) i++
  const slope = (k: number) =>
    (curve[k + 1]![1] - curve[k]![1]) / Math.max(1e-6, curve[k + 1]![0] - curve[k]![0])
  const tangent = (k: number) => {
    if (k === 0) return slope(0)
    if (k === n - 1) return slope(n - 2)
    const a = slope(k - 1)
    const b = slope(k)
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  }
  const [z0, v0] = curve[i]!
  const [z1, v1] = curve[i + 1]!
  const h = z1 - z0
  const t = (z - z0) / h
  const t2 = t * t
  const t3 = t2 * t
  return (
    (2 * t3 - 3 * t2 + 1) * v0 +
    (t3 - 2 * t2 + t) * h * tangent(i) +
    (-2 * t3 + 3 * t2) * v1 +
    (t3 - t2) * h * tangent(i + 1)
  )
}

/** A surface through rows of points, all rows the same length. Winding: rows × columns. */
export function skin(rows: Vector3[][], flip = false): BufferGeometry {
  const columns = rows[0]!.length
  const position = new Float32Array(rows.length * columns * 3)
  const uv = new Float32Array(rows.length * columns * 2)
  rows.forEach((row, i) =>
    row.forEach((point, j) => {
      point.toArray(position, (i * columns + j) * 3)
      uv[(i * columns + j) * 2] = i / (rows.length - 1)
      uv[(i * columns + j) * 2 + 1] = j / (columns - 1)
    }),
  )
  const index: number[] = []
  for (let i = 0; i + 1 < rows.length; i++) {
    for (let j = 0; j + 1 < columns; j++) {
      const a = i * columns + j
      const b = a + 1
      const c = a + columns
      const d = c + 1
      if (flip) index.push(a, c, b, b, c, d)
      else index.push(a, b, c, b, d, c)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('uv', new BufferAttribute(uv, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

const spline = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 *
  (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)

/**
 * A smooth surface through a small net of points: the easiest way to a bonnet, a fender or a
 * nose. `net[i][j]`: rows from front to back, points from left to right (seen from above that
 * faces up). It passes through every point; put two points close together for a sharper edge.
 */
export function patch(net: Point[][], rowSteps = 8, columnSteps = 8, flip = false): BufferGeometry {
  const pick = <T>(list: readonly T[], i: number) => list[MathUtils.clamp(i, 0, list.length - 1)]!
  const cells = (count: number) => count - 1
  const rowCount = cells(net.length) * rowSteps
  const columnCount = cells(net[0]!.length) * columnSteps
  const rows: Vector3[][] = []
  for (let r = 0; r <= rowCount; r++) {
    const i = Math.min(Math.floor(r / rowSteps), cells(net.length) - 1)
    const u = r / rowSteps - i
    const row: Vector3[] = []
    for (let c = 0; c <= columnCount; c++) {
      const j = Math.min(Math.floor(c / columnSteps), cells(net[0]!.length) - 1)
      const v = c / columnSteps - j
      const point = [0, 1, 2].map((axis) => {
        const across = [-1, 0, 1, 2].map((di) => {
          const line = pick(net, i + di)
          const at = (dj: number) => pick(line, j + dj)[axis as 0 | 1 | 2]
          return spline(at(-1), at(0), at(1), at(2), v)
        })
        return spline(across[0]!, across[1]!, across[2]!, across[3]!, u)
      })
      row.push(new Vector3(...(point as [number, number, number])))
    }
    rows.push(row)
  }
  return skin(rows, !flip)
}

/** Mirror a geometry to the other side of the car (x becomes -x). */
export function mirror(source: BufferGeometry): BufferGeometry {
  const geometry = source.clone()
  for (const name of ['position', 'normal']) {
    const attribute = geometry.getAttribute(name) as BufferAttribute | undefined
    if (!attribute) continue
    for (let i = 0; i < attribute.count; i++) attribute.setX(i, -attribute.getX(i))
  }
  if (!geometry.index)
    geometry.setIndex(Array.from({ length: geometry.getAttribute('position').count }, (_, i) => i))
  const index = geometry.index!
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i)
    index.setX(i, index.getX(i + 1))
    index.setX(i + 1, a)
  }
  return geometry
}

export interface Arch {
  /** Centre of the wheel. */
  z: number
  y: number
  /** Radius of the opening in the body. */
  radius: number
  /** How far the body bulges out over the wheel, in metres. */
  flare?: number
}

export interface ShellShape {
  /** Half the width at the widest line of the side. */
  half: Curve
  /** Height of the lower edge, of the widest line, and of the edge where the side meets the top. */
  sill: Curve
  waist: Curve
  shoulder: Curve
  /** Height in the middle of the top (bonnet, boot or roof). */
  top: Curve
  /** How much narrower than `half` the body is at the lower edge and at the shoulder. */
  tuck?: Curve
  lean?: Curve
  /** Roundness of the shoulder in metres. */
  fillet?: number
  /** 1 is a flat top that falls off at the sides, larger is rounder. */
  crown?: number
  arches?: Arch[]
  /** Steps along the car, up the side and across the top. */
  steps?: [length: number, side: number, top: number]
}

/**
 * The skin of a car body (or of its cabin) described by curves from front to back, with round
 * openings for the wheels. Besides the mesh it answers where its surface is, so that stripes,
 * door gaps, lamps and handles can be laid exactly onto it (`ribbon`, `decal`).
 */
export class Shell {
  readonly geometry: BufferGeometry
  readonly from: number
  readonly to: number

  constructor(readonly shape: ShellShape) {
    this.from = shape.half[0]![0]
    this.to = shape.half.at(-1)![0]
    this.geometry = this.build()
  }

  /** Half the width at `z`, bulging over the wheels. */
  half(z: number): number {
    let half = along(this.shape.half, z)
    for (const { z: at, radius, flare = 0 } of this.shape.arches ?? []) {
      const away = Math.abs(z - at) / (radius * 1.55)
      if (away < 1) half += flare * (0.5 + 0.5 * Math.cos(away * Math.PI))
    }
    return half
  }

  /** The lower edge at `z`: the sill, or the round opening over a wheel. */
  edge(z: number): number {
    let edge = along(this.shape.sill, z)
    for (const { z: at, y, radius } of this.shape.arches ?? []) {
      const dz = Math.abs(z - at)
      if (dz < radius) edge = Math.max(edge, y + Math.sqrt(radius * radius - dz * dz))
    }
    return edge
  }

  private corner(z: number) {
    const { shoulder, lean, fillet = 0.06 } = this.shape
    let height = along(shoulder, z)
    // Fenders rise over wheels that are taller than the body
    for (const { z: at, y, radius } of this.shape.arches ?? []) {
      const missing = y + radius + fillet + 0.03 - along(shoulder, at)
      const away = Math.abs(z - at) / (radius * 2)
      if (missing > 0 && away < 1) height += missing * (0.5 + 0.5 * Math.cos(away * Math.PI)) ** 0.7
    }
    const x = this.half(z) - (lean ? along(lean, z) : 0)
    return { height, x, fillet: Math.min(fillet, x * 0.4) }
  }

  /** x of the right side at height `y`. */
  sideX(z: number, y: number): number {
    const { sill, waist, tuck } = this.shape
    const half = this.half(z)
    const low = along(sill, z)
    const middle = along(waist, z)
    const { height, x } = this.corner(z)
    if (y <= middle) {
      const t = MathUtils.clamp((middle - y) / Math.max(1e-4, middle - low), 0, 1)
      return half - (tuck ? along(tuck, z) : 0) * t * t
    }
    const t = MathUtils.clamp((y - middle) / Math.max(1e-4, height - middle), 0, 1)
    return half - (half - x) * t * t
  }

  /** Height of the top at `x`. */
  topY(z: number, x: number): number {
    const { height, x: edge } = this.corner(z)
    const middle = along(this.shape.top, z)
    const t = MathUtils.clamp(1 - Math.abs(x) / Math.max(1e-4, edge), 0, 1)
    return height + (middle - height) * (1 - (1 - t) ** (1 + (this.shape.crown ?? 1.4)))
  }

  /** A point on the right side (`side` 1) or the left (-1), lifted off the surface by `lift`. */
  onSide(z: number, y: number, side: 1 | -1 = 1, lift = 0): Vector3 {
    const e = 0.004
    const x = this.sideX(z, y)
    const dy = (this.sideX(z, y + e) - this.sideX(z, y - e)) / (2 * e)
    const dz = (this.sideX(z + e, y) - this.sideX(z - e, y)) / (2 * e)
    const normal = new Vector3(1, -dy, -dz).normalize()
    return new Vector3(side * (x + normal.x * lift), y + normal.y * lift, z + normal.z * lift)
  }

  /** A point on the top. */
  onTop(z: number, x: number, lift = 0): Vector3 {
    const e = 0.004
    const y = this.topY(z, x)
    const dx = (this.topY(z, x + e) - this.topY(z, x - e)) / (2 * e)
    const dz = (this.topY(z + e, x) - this.topY(z - e, x)) / (2 * e)
    const normal = new Vector3(-dx, 1, -dz).normalize()
    return new Vector3(x + normal.x * lift, y + normal.y * lift, z + normal.z * lift)
  }

  /** The outline of the right half at `z`, from the lower edge over the shoulder to the middle. */
  ring(z: number): Vector3[] {
    const [, sideSteps, topSteps] = this.shape.steps ?? [150, 14, 12]
    const points: Vector3[] = []
    const low = this.edge(z)
    const { height, x, fillet } = this.corner(z)
    const high = Math.max(low + 0.001, height - fillet)
    for (let i = 0; i <= sideSteps; i++) {
      const y = low + ((high - low) * i) / sideSteps
      points.push(new Vector3(this.sideX(z, y), y, z))
    }
    const start = points.at(-1)!.clone()
    const inner = x - fillet
    const end = new Vector3(inner, this.topY(z, inner), z)
    const edge = new Vector3(Math.max(start.x, x), Math.max(end.y, start.y), z)
    for (let i = 1; i <= 5; i++) {
      const t = i / 5
      points.push(
        start
          .clone()
          .multiplyScalar((1 - t) ** 2)
          .addScaledVector(edge, 2 * t * (1 - t))
          .addScaledVector(end, t * t),
      )
    }
    for (let i = 1; i <= topSteps; i++) {
      const at = inner * (1 - i / topSteps)
      points.push(new Vector3(at, this.topY(z, at), z))
    }
    return points
  }

  private build(): BufferGeometry {
    const [length] = this.shape.steps ?? [150, 14, 12]
    const stations = new Set<number>()
    for (let i = 0; i <= length; i++) stations.add(MathUtils.lerp(this.from, this.to, i / length))
    // Even steps around each opening, so that it comes out round
    for (const { z, radius } of this.shape.arches ?? []) {
      for (const station of stations)
        if (Math.abs(station - z) < radius + 0.012) stations.delete(station)
      for (let i = 0; i <= 28; i++) stations.add(z - Math.cos((i / 28) * Math.PI) * radius)
      stations.add(z - radius - 0.006).add(z + radius + 0.006)
    }
    const rows = [...stations]
      .filter((z) => z >= this.from && z <= this.to)
      .sort((a, b) => a - b)
      .map((z) => {
        const right = this.ring(z)
        const left = right.slice(0, -1).map((p) => new Vector3(-p.x, p.y, p.z))
        return [...left, ...right.reverse()]
      })
    return skin(rows, true)
  }

  /** Closes the front (`from`) or back (`to`) with a flat face. */
  cap(end: 'front' | 'back'): BufferGeometry {
    const right = this.ring(end === 'front' ? this.from : this.to)
    const rows = [right.map((p) => new Vector3(-p.x, p.y, p.z)), right]
    return skin(rows, end === 'back')
  }

  /** The underside, `lift` above the lower edge; leaves room for the wheels. */
  floor(lift = 0.02, depth = 0.34): BufferGeometry {
    const rows = Array.from({ length: 81 }, (_, i) => {
      const z = MathUtils.lerp(this.from, this.to, i / 80)
      const y = along(this.shape.sill, z)
      const wheel = (this.shape.arches ?? []).some((arch) => Math.abs(z - arch.z) < arch.radius)
      const x = this.sideX(z, y) - (wheel ? depth : 0.01)
      return [new Vector3(-x, y + lift, z), new Vector3(x, y + lift, z)]
    })
    return skin(rows)
  }

  /** The dark inside of the wheel openings, `depth` metres deep. */
  liners(depth = 0.34): BufferGeometry[] {
    return (this.shape.arches ?? []).flatMap(({ z, y, radius }) => {
      const rows = [0, 1].map((inside) =>
        Array.from({ length: 25 }, (_, i) => {
          const angle = Math.PI * (1.12 * (i / 24) - 0.06)
          const at = z - Math.cos(angle) * radius
          const height = y + Math.sin(angle) * radius
          return new Vector3(this.sideX(at, height) - 0.012 - inside * depth, height, at)
        }),
      )
      const right = skin(rows)
      return [right, mirror(right)]
    })
  }

  /** A raised lip around the wheel openings, `width` wide. */
  lips(width = 0.035, lift = 0.012): BufferGeometry[] {
    return (this.shape.arches ?? []).flatMap(({ z, y, radius }) => {
      const right = this.ribbon(
        Array.from({ length: 33 }, (_, i) => {
          const angle = Math.PI * (i / 32)
          return { z: z - Math.cos(angle) * radius, y: y + Math.sin(angle) * radius }
        }),
        width,
        lift,
      )
      return [right, mirror(right)]
    })
  }

  /**
   * A band of `width` lying on the body along a path: door gaps, stripes, trim. Points with `y`
   * are on the right side, points with `x` on the top. Mirror it for the other side.
   */
  ribbon(
    path: ({ z: number; y: number } | { z: number; x: number })[],
    width: number,
    lift = 0.003,
  ) {
    const on = (point: (typeof path)[number], dz: number, other: number) =>
      'y' in point
        ? this.onSide(point.z + dz, point.y + other, 1, lift)
        : this.onTop(point.z + dz, point.x + other, lift)
    const value = (point: (typeof path)[number]) => ('y' in point ? point.y : point.x)
    const rows = path.map((point, i) => {
      const before = path[Math.max(0, i - 1)]!
      const after = path[Math.min(path.length - 1, i + 1)]!
      const dz = after.z - before.z
      const dv = value(after) - value(before)
      const size = Math.hypot(dz, dv) || 1
      const sideways = [(-dv / size) * (width / 2), (dz / size) * (width / 2)] as const
      return [on(point, -sideways[0], -sideways[1]), on(point, sideways[0], sideways[1])]
    })
    const geometry = skin(rows)
    // Whatever the direction of the path, the band looks away from the car
    const normal = new Vector3().fromBufferAttribute(geometry.getAttribute('normal'), 0)
    const outwards = 'y' in path[0]! ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)
    return normal.dot(outwards) < 0 ? skin(rows, true) : geometry
  }

  /**
   * A smooth area on the right side or the top between two lines, for lamps, windows and panels:
   * `a[i]` and `b[i]` are joined.
   */
  decal(
    a: ({ z: number; y: number } | { z: number; x: number })[],
    b: ({ z: number; y: number } | { z: number; x: number })[],
    lift = 0.004,
    steps = 8,
  ): BufferGeometry {
    const rows = a.map((start, i) => {
      const end = b[i]!
      return Array.from({ length: steps + 1 }, (_, k) => {
        const t = k / steps
        const z = MathUtils.lerp(start.z, end.z, t)
        return 'y' in start && 'y' in end
          ? this.onSide(z, MathUtils.lerp(start.y, end.y, t), 1, lift)
          : this.onTop(
              z,
              MathUtils.lerp((start as { x: number }).x, (end as { x: number }).x, t),
              lift,
            )
      })
    })
    const geometry = skin(rows)
    const normal = new Vector3().fromBufferAttribute(geometry.getAttribute('normal'), 0)
    const outwards = 'y' in a[0]! ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)
    return normal.dot(outwards) < 0 ? skin(rows, true) : geometry
  }
}

// ——— Small parts ———

export function part(geometry: BufferGeometry, material: Material, at: Point = [0, 0, 0]): Mesh {
  const mesh = new Mesh(geometry, material)
  mesh.position.set(...at)
  return mesh
}

/** The same part on both sides. */
export function pair(geometry: BufferGeometry, material: Material): [Mesh, Mesh] {
  return [new Mesh(geometry, material), new Mesh(mirror(geometry), material)]
}

/** A box with soft edges, which catch the light. */
export function softBox(width: number, height: number, depth: number, radius = 0.02, steps = 3) {
  return new RoundedBoxGeometry(
    width,
    height,
    depth,
    steps,
    Math.min(radius, width / 2.01, height / 2.01, depth / 2.01),
  )
}

/** A pipe through some points: exhausts, roll bars, bumpers, racks. */
export function pipe(points: Point[], radius: number, sides = 10, steps = points.length * 8) {
  const curve = new CatmullRomCurve3(points.map((point) => new Vector3(...point)))
  return new TubeGeometry(curve, steps, radius, sides)
}

/**
 * Joins all meshes of a group that share a material into one, moved to where they are: a car of
 * 80 parts is then drawn in 8 steps. Only for things that don't move against each other.
 */
export function weld(source: Object3D): Group {
  source.updateMatrixWorld(true)
  const inverse = source.matrixWorld.clone().invert()
  const byMaterial = new Map<Material, BufferGeometry[]>()
  source.traverse((object) => {
    if (!(object instanceof Mesh)) return
    let geometry = object.geometry as BufferGeometry
    const matrix = inverse.clone().multiply(object.matrixWorld)
    geometry = geometry.clone().applyMatrix4(matrix)
    if (new Matrix3().setFromMatrix4(matrix).determinant() < 0) flipFaces(geometry)
    for (const name of Object.keys(geometry.attributes))
      if (!['position', 'normal', 'uv', 'color'].includes(name)) geometry.deleteAttribute(name)
    const count = geometry.getAttribute('position').count
    if (!geometry.getAttribute('uv'))
      geometry.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2), 2))
    if (!geometry.index) geometry.setIndex(Array.from({ length: count }, (_, i) => i))
    const material = object.material as Material
    byMaterial.set(material, [...(byMaterial.get(material) ?? []), geometry])
    ;(object.geometry as BufferGeometry).dispose()
  })
  const group = new Group()
  for (const [material, geometries] of byMaterial) {
    // Vertex colours only survive when every part of the material has them
    if (!geometries.every((geometry) => geometry.getAttribute('color')))
      for (const geometry of geometries) geometry.deleteAttribute('color')
    const joined = mergeGeometries(geometries)
    if (!joined) throw new Error(`Could not join the parts of ${material.name || material.type}`)
    mendNormals(joined)
    group.add(new Mesh(joined, material))
  }
  return group
}

/**
 * Points where a surface has shrunk to nothing have no direction. Shaders turn that into broken
 * pixels, which the glow then spreads over half the screen.
 */
function mendNormals(geometry: BufferGeometry) {
  const normal = geometry.getAttribute('normal') as BufferAttribute
  for (let i = 0; i < normal.count; i++) {
    const length = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))
    if (!(length > 1e-4)) normal.setXYZ(i, 0, 1, 0)
  }
}

function flipFaces(geometry: BufferGeometry) {
  const index = geometry.index
  if (!index) return
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i)
    index.setX(i, index.getX(i + 1))
    index.setX(i + 1, a)
  }
}
