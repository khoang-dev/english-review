import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { frameAt, headingAt, landAt, newFrame, roadHeight } from '../../track'

/**
 * Building along the road. Shapes are made in road space: x to the right of the middle, y above
 * the surface, -z ahead. `lay` bends them onto the road and notes where every point is, so that
 * the shaders (matter.ts, tunnel.ts) can work out the lamps around it.
 */

export type Outline = readonly (readonly [number, number])[]

/** How a surface is made; becomes the vertex attributes `color` and `finish`. */
export interface Finish {
  color: string
  rough?: number
  /** Shines by itself once the lamps are lit; multiplies the colour. */
  glow?: number
  /** Surface pattern of matter.ts. */
  grain?: 'paint' | 'metal' | 'concrete' | 'stone'
  /** Height above the floodlight that washes over it. */
  flood?: (y: number) => number
  /** Darkens corners that get little light, 0 to 1. */
  shade?: (x: number, y: number, z: number) => number
}

const GRAINS = { metal: -1, paint: 0, concrete: 1, stone: 2 } as const

/** Give a shape its colours. */
export function dressed(geometry: BufferGeometry, finish: Finish): BufferGeometry {
  const { rough = 0.6, glow = 0, grain = 'paint', flood, shade } = finish
  const position = geometry.getAttribute('position')
  const base = new Color(finish.color)
  const color = new Float32Array(position.count * 3)
  const look = new Float32Array(position.count * 4)
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    const light = shade ? shade(x, y, z) : 1
    color.set([base.r * light, base.g * light, base.b * light], i * 3)
    look.set([rough, glow, flood ? flood(y) : -1, GRAINS[grain]], i * 4)
  }
  geometry.setAttribute('color', new BufferAttribute(color, 3))
  geometry.setAttribute('finish', new BufferAttribute(look, 4))
  geometry.deleteAttribute('uv')
  return geometry
}

/** A box standing on `y`; `z` is its middle along the road. */
export function box(width: number, height: number, depth: number, x = 0, y = 0, z = 0) {
  return new BoxGeometry(width, height, depth).translate(x, y + height / 2, z)
}

/** Mirrors a shape to the other side of the road. */
export function mirrored(source: BufferGeometry): BufferGeometry {
  const geometry = source.clone().scale(-1, 1, 1)
  const index = geometry.index!
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i)
    index.setX(i, index.getX(i + 1))
    index.setX(i + 1, a)
  }
  return geometry
}

/** The same shape left and right of the road. */
export const both = (geometry: BufferGeometry) => [geometry, mirrored(geometry)]

/** Collects flat faces; corners aren't shared, so every edge stays sharp. */
export class Faces {
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly index: number[] = []

  /** Four corners, counter-clockwise from outside. Normals may be given for round surfaces. */
  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, normals?: Vector3[]) {
    const start = this.position.length / 3
    const flat = new Vector3().subVectors(c, a).cross(new Vector3().subVectors(d, b)).normalize()
    ;[a, b, c, d].forEach((corner, i) => {
      this.position.push(corner.x, corner.y, corner.z)
      const { x, y, z } = normals?.[i] ?? flat
      this.normal.push(x, y, z)
    })
    this.index.push(start, start + 1, start + 2)
    if (c !== d) this.index.push(start, start + 2, start + 3)
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3))
    geometry.setIndex(this.index)
    return geometry
  }
}

/**
 * A strip along the road with the cross-section `outline` (x, y), `length` metres ahead. Walking
 * along the outline, the outside is on the left.
 */
export function sweep(outline: Outline, length: number, step = 8): BufferGeometry {
  const faces = new Faces()
  const count = Math.max(1, Math.round(length / step))
  for (let i = 0; i + 1 < outline.length; i++) {
    const [ax, ay] = outline[i]!
    const [bx, by] = outline[i + 1]!
    for (let k = 0; k < count; k++) {
      const near = (-k / count) * length
      const far = (-(k + 1) / count) * length
      faces.quad(
        new Vector3(ax, ay, near),
        new Vector3(bx, by, near),
        new Vector3(bx, by, far),
        new Vector3(ax, ay, far),
      )
    }
  }
  return faces.build()
}

/** An upright pillar over the outline (x, z), closed at the top, `taper` times as wide up there. */
export function pillar(outline: Outline, low: number, high: number, taper = 1): BufferGeometry {
  const faces = new Faces()
  const area = outline.reduce((sum, [x, z], i) => {
    const [nx, nz] = outline[(i + 1) % outline.length]!
    return sum + x * nz - nx * z
  }, 0)
  const points = area > 0 ? [...outline].reverse() : outline
  const top = new Vector3(0, high, 0)
  points.forEach(([x, z], i) => {
    const [nx, nz] = points[(i + 1) % points.length]!
    const a = new Vector3(x, low, z)
    const b = new Vector3(nx, low, nz)
    const c = new Vector3(nx * taper, high, nz * taper)
    const d = new Vector3(x * taper, high, z * taper)
    faces.quad(a, b, c, d)
    faces.quad(d, c, top, top)
  })
  return faces.build()
}

/** A rectangle whose corners step back `steps` times by `step` metres: the art-deco plan. */
export function stepped(width: number, depth: number, step: number, steps = 1): Outline {
  const corner: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    corner.push([width / 2 - (steps - i) * step, depth / 2 - i * step])
    if (i < steps) corner.push([width / 2 - (steps - i) * step, depth / 2 - (i + 1) * step])
  }
  const flip = (sx: number, sz: number) => corner.map(([x, z]) => [x * sx, z * sz] as const)
  return [...flip(1, 1), ...flip(1, -1).reverse(), ...flip(-1, -1), ...flip(-1, 1).reverse()]
}

const frame = newFrame()

/**
 * Bends a shape onto the road: its origin comes to `s`. `level` keeps it upright on a slope, for
 * things that stand on the ground; its y then counts from the road at `s`.
 */
export function lay(geometry: BufferGeometry, s: number, level = false): BufferGeometry {
  const position = geometry.getAttribute('position') as BufferAttribute
  const normal = geometry.getAttribute('normal') as BufferAttribute
  const track = new Float32Array(position.count * 3)
  const ahead = new Float32Array(position.count * 3)
  const place = new Vector3()
  const turned = new Vector3()
  const { position: middle, forward, right, up } = frame
  let last = NaN
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    const at = s - z
    if (at !== last) {
      frameAt(at, frame)
      if (level) {
        const angle = headingAt(at)
        forward.set(-Math.sin(angle), 0, -Math.cos(angle))
        right.set(Math.cos(angle), 0, -Math.sin(angle))
        up.set(0, 1, 0)
      }
      last = at
    }
    const height = level ? roadHeight(s) + y : y
    if (level) landAt(at, x, height, place)
    else place.copy(middle).addScaledVector(right, x).addScaledVector(up, y)
    position.setXYZ(i, place.x, place.y, place.z)
    turned
      .set(0, 0, 0)
      .addScaledVector(right, normal.getX(i))
      .addScaledVector(up, normal.getY(i))
      .addScaledVector(forward, -normal.getZ(i))
    normal.setXYZ(i, turned.x, turned.y, turned.z)
    track.set([x, level ? height - middle.y : y, at], i * 3)
    ahead.set([forward.x, forward.y, forward.z], i * 3)
  }
  geometry.setAttribute('track', new BufferAttribute(track, 3))
  geometry.setAttribute('ahead', new BufferAttribute(ahead, 3))
  return geometry
}

/** Joins shapes into one, so that they are drawn in one go. */
export function joined(parts: BufferGeometry[]): BufferGeometry {
  const geometry = mergeGeometries(parts)
  if (!geometry) throw new Error('Could not join the parts of the bridge')
  for (const part of parts) part.dispose()
  return geometry
}
