import { CatmullRomCurve3, Group, Mesh, Vector3 } from 'three'
import type { BufferGeometry, Material } from 'three'
import { mirror } from '../../kit/geometry'
import type { Point } from '../../kit/geometry'
import { mesh } from './hull'
import type { Hull, Place } from './hull'

/** Edges, bars and plates for the details of the supercar. */

/** Collects parts; `weld` joins them later. */
export class Parts {
  readonly group = new Group()

  add(material: Material, ...geometries: BufferGeometry[]) {
    for (const geometry of geometries) this.group.add(new Mesh(geometry, material))
  }

  /** The part and its mirror image on the left side. */
  both(material: Material, ...geometries: BufferGeometry[]) {
    for (const geometry of geometries) this.add(material, geometry, mirror(geometry))
  }
}

/** `count` + 1 even steps from `from` to `to`. */
export const steps = (from: number, to: number, count: number) =>
  Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count)

/**
 * Rolls the edge of a sheet of steel over: a small round that catches the light, then `depth`
 * metres inwards. `towards` gives a point on the open side of the edge.
 */
export function fold(
  edge: Vector3[],
  normals: Vector3[],
  towards: (point: Vector3) => Vector3,
  radius: number,
  depth: number,
): BufferGeometry {
  const points: Vector3[][] = [[], [], [], []]
  const facing: Vector3[][] = [[], [], [], []]
  edge.forEach((point, i) => {
    const normal = normals[i]!
    const along = edge[Math.min(i + 1, edge.length - 1)]!.clone().sub(edge[Math.max(i - 1, 0)]!)
    const out = along.cross(normal).normalize()
    if (out.dot(towards(point).sub(point)) < 0) out.negate()
    ;[0, 0.5, 1].forEach((turn, k) => {
      const angle = (turn * Math.PI) / 2
      points[k]!.push(
        point
          .clone()
          .addScaledVector(out, Math.sin(angle) * radius)
          .addScaledVector(normal, (Math.cos(angle) - 1) * radius),
      )
      facing[k]!.push(
        normal.clone().multiplyScalar(Math.cos(angle)).addScaledVector(out, Math.sin(angle)),
      )
    })
    points[3]!.push(points[2]![i]!.clone().addScaledVector(normal, -depth))
    facing[3]!.push(out)
  })
  return mesh(points, facing)
}

/** The inner end of a `fold`, where the dark inside begins. */
export function folded(
  edge: Vector3[],
  normals: Vector3[],
  towards: (point: Vector3) => Vector3,
  radius: number,
  depth: number,
): Vector3[] {
  return edge.map((point, i) => {
    const along = edge[Math.min(i + 1, edge.length - 1)]!.clone().sub(edge[Math.max(i - 1, 0)]!)
    const out = along.cross(normals[i]!).normalize()
    if (out.dot(towards(point).sub(point)) < 0) out.negate()
    return point
      .clone()
      .addScaledVector(out, radius)
      .addScaledVector(normals[i]!, -radius - depth)
  })
}

/** Starts a line that ends in the air with a point below its first one, at height `y`. */
export const dropped = (line: Vector3[], y: number) => [line[0]!.clone().setY(y), ...line]

/** A direction, or a way to find it for every point. */
type Facing = Point | ((point: Vector3) => Vector3)

/** A plain surface through rows of points that looks towards `facing`. */
export function plain(rows: Vector3[][], facing: Facing): BufferGeometry {
  const fixed = typeof facing === 'function' ? undefined : new Vector3(...facing)
  const last = rows[0]!.length - 1
  const normals = rows.map((row, i) =>
    row.map((point, j) => {
      const towards = fixed ?? (facing as (point: Vector3) => Vector3)(point)
      const down = rows[Math.min(i + 1, rows.length - 1)]![j]!.clone().sub(
        rows[Math.max(i - 1, 0)]![j]!,
      )
      const across = row[Math.min(j + 1, last)]!.clone().sub(row[Math.max(j - 1, 0)]!)
      const normal = down.cross(across).normalize()
      return normal.dot(towards) < 0 ? normal.negate() : normal
    }),
  )
  return mesh(rows, normals)
}

/**
 * A bar with bevelled edges along a curve: blades, lips, light strips, wings. `size` is
 * [width, height] at 0 to 1 of the way; its height points towards `up`.
 */
export function beam(
  path: Point[],
  size: readonly [number, number] | ((at: number) => readonly [number, number]),
  { up = [0, 1, 0], count = path.length > 2 ? 12 : 1 }: { up?: Point; count?: number } = {},
): BufferGeometry[] {
  const curve = new CatmullRomCurve3(path.map((point) => new Vector3(...point)))
  const ends: Vector3[][] = []
  const points: Vector3[][] = []
  const normals: Vector3[][] = []
  const tangents: Vector3[] = []
  for (const at of steps(0, 1, count)) {
    const [width, height] = typeof size === 'function' ? size(at) : size
    const middle = curve.getPoint(at)
    const along = curve.getTangent(at)
    const side = along
      .clone()
      .cross(new Vector3(...up))
      .normalize()
    const top = side.clone().cross(along)
    const bevel = Math.min(width, height) * 0.32
    const [w, h] = [width / 2, height / 2]
    const corner = (x: number, y: number) =>
      middle.clone().addScaledVector(side, x).addScaledVector(top, y)
    const [left, down] = [side.clone().negate(), top.clone().negate()]
    const ring = [
      corner(bevel - w, h),
      corner(w - bevel, h),
      corner(w, h - bevel),
      corner(w, bevel - h),
      corner(w - bevel, -h),
      corner(bevel - w, -h),
      corner(-w, bevel - h),
      corner(-w, h - bevel),
    ]
    points.push([...ring, ring[0]!])
    normals.push([top, top, side, side, down, down, left, left, top])
    ends.push(ring)
    tangents.push(along)
  }
  const cap = (ring: Vector3[], normal: Vector3) => {
    const rows = [
      [ring[7]!, ring[0]!, ring[1]!, ring[2]!],
      [ring[6]!, ring[5]!, ring[4]!, ring[3]!],
    ]
    return mesh(
      rows,
      rows.map((row) => row.map(() => normal)),
    )
  }
  return [
    mesh(points, normals),
    cap(ends[0]!, tangents[0]!.clone().negate()),
    cap(ends.at(-1)!, tangents.at(-1)!),
  ]
}

/** An upright plate at `x`: between an upper and a lower edge of points [z, y]. */
export function plate(
  x: number,
  upper: [z: number, y: number][],
  lower: [z: number, y: number][],
  thickness: number,
): BufferGeometry[] {
  const face = (side: number) =>
    [upper, lower].map((edge) => edge.map(([z, y]) => new Vector3(x + side * thickness, y, z)))
  const [right, left] = [face(0.5), face(-0.5)]
  const outline = (rows: Vector3[][]) => [...rows[0]!, ...[...rows[1]!].reverse(), rows[0]![0]!]
  const rim: BufferGeometry[] = []
  const [a, b] = [outline(right), outline(left)]
  const middle = a.reduce((sum, point) => sum.add(point), new Vector3()).divideScalar(a.length)
  for (let i = 0; i + 1 < a.length; i++) {
    const away = a[i]!.clone()
      .add(a[i + 1]!)
      .multiplyScalar(0.5)
      .sub(middle)
    rim.push(
      plain(
        [
          [a[i]!, a[i + 1]!],
          [b[i]!, b[i + 1]!],
        ],
        [0, away.y, away.z],
      ),
    )
  }
  return [plain(right, [1, 0, 0]), plain(left, [-1, 0, 0]), ...rim]
}

/** A thin band on a skin along some places: gaps between panels, strips of light. */
export function band(
  hull: Hull,
  places: Place[],
  width: number | ((at: number) => number),
  lift = 0.0035,
): BufferGeometry {
  const points = places.map((place) => hull.on(place, lift))
  const normals = places.map(({ t, v }) => hull.normal(t, v))
  const last = places.length - 1
  const rows = points.map((point, i) => {
    const along = points[Math.min(i + 1, last)]!.clone().sub(points[Math.max(i - 1, 0)]!)
    const wide = typeof width === 'function' ? width(i / last) : width
    const aside = along
      .cross(normals[i]!)
      .normalize()
      .multiplyScalar(wide / 2)
    return [point.clone().sub(aside), point.clone().add(aside)]
  })
  return mesh(
    rows,
    normals.map((normal) => [normal, normal]),
  )
}

/** Points along a path of corners, `count` per stretch, for smooth bands. */
export function along(corners: readonly (readonly [number, number])[], count: number) {
  const curve = new CatmullRomCurve3(corners.map(([a, b]) => new Vector3(a, b, 0)))
  return curve.getPoints(count).map(({ x, y }) => [x, y] as const)
}
