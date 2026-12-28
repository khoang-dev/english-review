import { Color, CylinderGeometry, Vector3 } from 'three'
import type { Sketch } from './kit'

/** Simple coloured solids for houses, boats and props. Lengths are in metres. */

type At = readonly [x: number, y: number, z: number]

const shades = new Map<string, Color>()
/** The same colour object for the same name. */
export function paint(name: string): Color {
  let color = shades.get(name)
  if (!color) shades.set(name, (color = new Color(name)))
  return color
}

const low = new Color()
const high = new Color()

/** A box standing on `at`; its walls are a little darker near the ground. */
export function box(
  sketch: Sketch,
  [x, y, z]: At,
  [width, height, depth]: At,
  color: Color,
  glow = 0,
  shine = 0,
) {
  const [a, b, c] = [x - width / 2, y, z - depth / 2]
  const [d, e, f] = [x + width / 2, y + height, z + depth / 2]
  const point = (i: number) => new Vector3(i & 1 ? d : a, i & 2 ? e : b, i & 4 ? f : c)
  low.copy(color).multiplyScalar(0.8)
  high.copy(color)
  const walls = [low, low, high, high]
  sketch.quad([point(4), point(5), point(7), point(6)], walls, glow, shine)
  sketch.quad([point(1), point(0), point(2), point(3)], walls, glow, shine)
  sketch.quad([point(5), point(1), point(3), point(7)], walls, glow, shine)
  sketch.quad([point(0), point(4), point(6), point(2)], walls, glow, shine)
  sketch.quad([point(6), point(7), point(3), point(2)], color, glow, shine)
  sketch.quad([point(0), point(1), point(5), point(4)], low, glow, shine)
}

/** A round post, column or cone standing on `at`. */
export function post(
  sketch: Sketch,
  [x, y, z]: At,
  radius: number,
  height: number,
  color: Color,
  top = radius,
  sides = 8,
  glow = 0,
  shine = 0,
) {
  const shape = new CylinderGeometry(top, radius, height, sides, 1)
  sketch.add(shape.translate(x, y + height / 2, z), color, glow, shine)
}

/** A flat face with a round top, like a door or a window, looking towards +z. */
export function archway(
  sketch: Sketch,
  [x, y, z]: At,
  width: number,
  height: number,
  color: Color,
  glow = 0,
  shine = 0,
) {
  const r = width / 2
  const normal = new Vector3(0, 0, 1)
  const middle = sketch.point(new Vector3(x, y + height * 0.4, z), normal, color, glow, shine)
  const rim: number[] = []
  const add = (px: number, py: number) =>
    rim.push(sketch.point(new Vector3(px, py, z), normal, color, glow, shine))
  add(x - r, y)
  add(x + r, y)
  for (let i = 0; i <= 6; i++) {
    const angle = (i / 6) * Math.PI
    add(x + Math.cos(angle) * r, y + height - r + Math.sin(angle) * r)
  }
  add(x - r, y)
  for (let i = 0; i + 1 < rim.length; i++) sketch.face(middle, rim[i]!, rim[i + 1]!)
}
