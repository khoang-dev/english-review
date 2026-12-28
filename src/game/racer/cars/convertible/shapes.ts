import { CatmullRomCurve3, Group, LatheGeometry, Mesh, Quaternion, Vector2, Vector3 } from 'three'
import type { BufferGeometry, Material } from 'three'
import { mirror, skin } from '../../kit/geometry'
import type { Point } from '../../kit/geometry'
import { oval, sweep } from './surface'
import type { Station } from './surface'

/** Small helpers all parts of the roadster are made with. */

/** Collects the parts of the car by material. */
export class Parts {
  readonly group = new Group()

  add(material: Material, ...geometries: BufferGeometry[]) {
    for (const geometry of geometries) this.group.add(new Mesh(geometry, material))
  }

  /** The same part on both sides of the car. */
  both(material: Material, ...geometries: BufferGeometry[]) {
    for (const geometry of geometries) this.add(material, geometry, mirror(geometry))
  }
}

const UP = new Vector3(0, 1, 0)

/**
 * Something round standing at `at` along `axis`: its profile goes from the middle of the top
 * outwards and down, as [distance from the axis, height].
 */
export function round(
  profile: readonly (readonly [radius: number, height: number])[],
  at: Vector3,
  axis: Vector3,
  segments = 20,
): BufferGeometry {
  return new LatheGeometry(
    // three.js wants its outlines from the bottom up
    profile.map(([radius, height]) => new Vector2(radius, height)).reverse(),
    segments,
  )
    .applyQuaternion(new Quaternion().setFromUnitVectors(UP, axis.clone().normalize()))
    .translate(at.x, at.y, at.z)
}

/** Stations along a free curve through `points`; `up` stays as close to `reference` as it can. */
export function along(points: Point[], steps: number, reference = UP, closed = false): Station[] {
  const curve = new CatmullRomCurve3(
    points.map((point) => new Vector3(...point)),
    closed,
  )
  return Array.from({ length: steps + (closed ? 0 : 1) }, (_, i) => {
    const t = i / steps
    const side = curve.getTangent(t).cross(reference).normalize()
    const up = new Vector3().crossVectors(side, curve.getTangent(t)).normalize()
    return { at: curve.getPoint(t), side, up }
  })
}

interface BarOptions {
  steps?: number
  sides?: number
  /** Thickness at `t` (0 to 1) along the way. */
  size?: (t: number) => number
  reference?: Vector3
}

/** A bar or limb through `points`, `width` and `height` thick. */
export function bar(
  points: Point[],
  width: number,
  height = width,
  { steps = points.length * 4, sides = 8, size, reference = UP }: BarOptions = {},
): BufferGeometry {
  return sweep(along(points, steps, reference), oval(width, height, sides), { closed: true, size })
}

/** A surface through rows of points that looks towards `target`. */
export function panel(rows: Vector3[][], target: Vector3): BufferGeometry {
  const geometry = skin(rows)
  const [position, normal] = [geometry.getAttribute('position'), geometry.getAttribute('normal')]
  const [at, facing] = [new Vector3(), new Vector3()]
  let sum = 0
  for (let i = 0; i < normal.count; i++)
    sum += at
      .fromBufferAttribute(position, i)
      .sub(target)
      .dot(facing.fromBufferAttribute(normal, i))
  return sum > 0 ? skin(rows, true) : geometry
}

export const vec = (x: number, y: number, z: number) => new Vector3(x, y, z)
