import { BufferAttribute, Color, CylinderGeometry, Quaternion, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { skin } from '../../kit/geometry'

/** Shapes of gantries. x is to the right, y up, z towards the approaching cars. */

/** A place on an arch with the direction that points out of it. */
export interface Station {
  x: number
  y: number
  nx: number
  ny: number
  /** 0 at the left foot, 1 at the right one. */
  t: number
}

/**
 * An arch over the road from foot to foot, in even steps. `power` 2 is an ellipse; the larger it
 * is, the straighter are the legs and the beam.
 */
export function arch(half: number, height: number, power: number, steps: number): Station[] {
  const fine = 1200
  const points = Array.from({ length: fine + 1 }, (_, i) => {
    const angle = Math.PI * (1 - i / fine)
    const x = Math.cos(angle)
    const y = Math.max(0, Math.sin(angle))
    return [
      Math.sign(x) * Math.abs(x) ** (2 / power) * half,
      i % fine ? y ** (2 / power) * height : 0,
    ] as const
  })
  const lengths = [0]
  for (let i = 1; i <= fine; i++) {
    const [ax, ay] = points[i - 1]!
    const [bx, by] = points[i]!
    lengths.push(lengths[i - 1]! + Math.hypot(bx - ax, by - ay))
  }
  const total = lengths[fine]!
  const at = (length: number) => {
    let i = 1
    while (i < fine && lengths[i]! < length) i++
    const [ax, ay] = points[i - 1]!
    const [bx, by] = points[i]!
    const step = lengths[i]! - lengths[i - 1]!
    const f = step ? (length - lengths[i - 1]!) / step : 0
    return [ax + (bx - ax) * f, ay + (by - ay) * f] as const
  }
  return Array.from({ length: steps + 1 }, (_, i) => {
    const length = (total * i) / steps
    const [x, y] = at(length)
    const [ax, ay] = at(Math.max(0, length - 0.05))
    const [bx, by] = at(Math.min(total, length + 0.05))
    const size = Math.hypot(bx - ax, by - ay) || 1
    return { x, y, nx: -(by - ay) / size, ny: (bx - ax) / size, t: i / steps }
  })
}

/** Out of the arch and towards the cars, in metres. */
type Offset = readonly [out: number, z: number]

/**
 * A surface along an arch. `section` is its outline, which may change on the way; it faces out of
 * the arch when it runs from the back (-z) to the front.
 */
export function along(stations: Station[], section: (station: Station) => Offset[]) {
  return skin(
    stations.map((station) =>
      section(station).map(
        ([out, z]) => new Vector3(station.x + station.nx * out, station.y + station.ny * out, z),
      ),
    ),
  )
}

/** One colour for a whole geometry. */
export function tint(geometry: BufferGeometry, color: string): BufferGeometry {
  const { r, g, b } = new Color(color)
  const { count } = geometry.getAttribute('position')
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3)
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  return geometry
}

/** The same number for all corners of a geometry, for a shader to tell the parts apart. */
export function mark(geometry: BufferGeometry, name: string, value: number): BufferGeometry {
  const { count } = geometry.getAttribute('position')
  geometry.setAttribute(name, new BufferAttribute(new Float32Array(count).fill(value), 1))
  return geometry
}

const UP = new Vector3(0, 1, 0)

/** A thin round bar between two points. */
export function rod(from: Vector3, to: Vector3, radius: number, sides = 6): BufferGeometry {
  const direction = to.clone().sub(from)
  const geometry = new CylinderGeometry(radius, radius, direction.length(), sides, 1, true)
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, direction.normalize()))
  return geometry.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2)
}

/** Joins geometries that carry the same attributes, and frees the pieces. */
export function join(parts: BufferGeometry[]): BufferGeometry {
  const joined = mergeGeometries(parts.map((part) => (part.index ? part : withIndex(part))))
  if (!joined) throw new Error('The pieces of a gate do not fit together')
  for (const part of parts) part.dispose()
  return joined
}

function withIndex(geometry: BufferGeometry): BufferGeometry {
  const { count } = geometry.getAttribute('position')
  geometry.setIndex(Array.from({ length: count }, (_, i) => i))
  return geometry
}
