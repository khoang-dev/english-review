import { Group, LatheGeometry, Mesh, Vector2, Vector3 } from 'three'
import type { BufferAttribute, BufferGeometry, Material } from 'three'
import { mirror } from '../../kit/geometry'
import { shift } from './form'
import { net } from './surface'
import type { Spot } from './surface'

/** Building blocks for the parts that sit on the body of the muscle car. */

export type Flat = readonly [a: number, b: number]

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

/** Bends a spot of the straight car like nose and tail are bent. */
export function bend({ at, up }: Spot): Spot {
  const e = 1e-3
  const { x, y, z } = at
  const dx = (shift(x + e, y, z) - shift(x - e, y, z)) / (2 * e)
  const dy = (shift(x, y + e, z) - shift(x, y - e, z)) / (2 * e)
  const dz = (shift(x, y, z + e) - shift(x, y, z - e)) / (2 * e)
  const back = up.z / (1 + dz)
  return {
    at: new Vector3(x, y, z + shift(x, y, z)),
    up: new Vector3(up.x - dx * back, up.y - dy * back, back).normalize(),
  }
}

/** Bends a whole part that was made for the straight car. */
export function bent(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute('position') as BufferAttribute
  const normal = geometry.getAttribute('normal') as BufferAttribute
  for (let i = 0; i < position.count; i++) {
    const { at, up } = bend({
      at: new Vector3().fromBufferAttribute(position, i),
      up: new Vector3().fromBufferAttribute(normal, i),
    })
    position.setXYZ(i, at.x, at.y, at.z)
    normal.setXYZ(i, up.x, up.y, up.z)
  }
  return geometry
}

/** Spots through a net of points; `loop` when the columns run in a circle. */
export function spots(rows: Vector3[][], flip = false, loop = false): Spot[][] {
  return rows.map((row, i) =>
    row.map((at, j) => {
      const n = row.length
      const before = row[loop ? (j + n - 1) % n : Math.max(0, j - 1)]!
      const after = row[loop ? (j + 1) % n : Math.min(n - 1, j + 1)]!
      const down = rows[Math.max(0, i - 1)]![j]!
      const on = rows[Math.min(rows.length - 1, i + 1)]![j]!
      const up = on.clone().sub(down).cross(after.clone().sub(before)).normalize()
      return { at, up: flip ? up.negate() : up }
    }),
  )
}

/**
 * A closed profile drawn along a path that lies flat, like a bumper. The profile is given as
 * [outwards, up]; `scale` makes it thinner along the way (0 to 1 along the path).
 */
export function sweep(
  path: Vector3[],
  profile: Flat[],
  scale: (t: number) => number = () => 1,
): BufferGeometry {
  const rows = path.map((at, i) => {
    const heading = path[Math.min(path.length - 1, i + 1)]!.clone()
    heading
      .sub(path[Math.max(0, i - 1)]!)
      .setY(0)
      .normalize()
    const out = new Vector3(-heading.z, 0, heading.x).negate()
    const size = scale(i / (path.length - 1))
    return profile.map(([away, up]) =>
      at
        .clone()
        .addScaledVector(out, away * size)
        .add(new Vector3(0, up * size, 0)),
    )
  })
  const surface = spots(rows, false, true)
  // The normals of a closed profile look away from its middle
  const middle = profile.reduce((sum, [a, b]) => [sum[0] + a, sum[1] + b], [0, 0])
  const first = surface[Math.floor(surface.length / 2)]!
  const heart = first.reduce((sum, spot) => sum.add(spot.at), new Vector3())
  heart.divideScalar(middle.length ? first.length : 1)
  const inward = first.filter(({ at, up }) => up.dot(at.clone().sub(heart)) < 0).length
  if (inward > first.length / 2) for (const row of surface) for (const spot of row) spot.up.negate()
  for (const row of surface) row.push(row[0]!)
  return net(surface)
}

/** An oval with flattened sides, as a profile for `sweep`: `power` 2 is round, 4 almost a box. */
export const oval = (width: number, height: number, power = 2.6, count = 12): Flat[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2
    const flat = (value: number) => Math.sign(value) * Math.abs(value) ** (2 / power)
    return [(flat(Math.cos(angle)) * width) / 2, (flat(Math.sin(angle)) * height) / 2]
  })

/**
 * A closed outline with round corners. Points without a radius are taken as they are; long edges
 * get points in between, so that they follow a curved surface.
 */
export function outline(
  corners: readonly (readonly [a: number, b: number, radius?: number])[],
  longest = 0.09,
  closed = true,
): Flat[] {
  const loop: Flat[] = []
  const add = (point: Flat) => {
    const last = loop.at(-1)
    if (last) {
      const size = Math.hypot(point[0] - last[0], point[1] - last[1])
      if (size < 1e-4) return
      const count = Math.ceil(size / longest)
      for (let i = 1; i < count; i++) {
        const t = i / count
        loop.push([last[0] + (point[0] - last[0]) * t, last[1] + (point[1] - last[1]) * t])
      }
    }
    loop.push(point)
  }
  corners.forEach(([a, b, radius = 0], i) => {
    if (!radius) return add([a, b])
    const [a0, b0] = corners[(i + corners.length - 1) % corners.length]!
    const [a1, b1] = corners[(i + 1) % corners.length]!
    const before = Math.hypot(a0 - a, b0 - b)
    const after = Math.hypot(a1 - a, b1 - b)
    const reach = Math.min(radius, before * 0.49, after * 0.49)
    const from = [a + ((a0 - a) / before) * reach, b + ((b0 - b) / before) * reach] as const
    const to = [a + ((a1 - a) / after) * reach, b + ((b1 - b) / after) * reach] as const
    for (let k = 0; k <= 4; k++) {
      const t = k / 4
      const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t * t]
      add([p * from[0] + q * a + r * to[0], p * from[1] + q * b + r * to[1]])
    }
  })
  if (closed) {
    add(loop[0]!)
    loop.pop()
  }
  return loop
}

/** A piece of a surface inside an outline, for windows and lamps. */
export function fill(loop: Flat[], on: (a: number, b: number) => Spot, rings = 3) {
  const middle = loop.reduce<[number, number]>((sum, p) => [sum[0] + p[0], sum[1] + p[1]], [0, 0])
  const [a0, b0] = [middle[0] / loop.length, middle[1] / loop.length]
  const rows = Array.from({ length: rings + 1 }, (_, i) => {
    const t = i / rings
    const row = loop.map(([a, b]) => on(a + (a0 - a) * t, b + (b0 - b) * t))
    return [...row, row[0]!]
  })
  return net(rows)
}

/** Is a point inside an outline? */
export function inside(loop: Flat[], a: number, b: number): boolean {
  let odd = false
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [ai, bi] = loop[i]!
    const [aj, bj] = loop[j]!
    if (bi > b !== bj > b && a < ((aj - ai) * (b - bi)) / (bj - bi) + ai) odd = !odd
  }
  return odd
}

/** A round part that looks towards the front (-1) or the back (1): [radius, how far it stands out]. */
export function round(profile: Flat[], end: -1 | 1, segments = 20): BufferGeometry {
  const points = profile.map(([radius, out]) => new Vector2(radius, out))
  // Turned from the outside in, so that the faces look out
  if (points[0]!.x < points.at(-1)!.x) points.reverse()
  return new LatheGeometry(points, segments).rotateX((end * Math.PI) / 2)
}
