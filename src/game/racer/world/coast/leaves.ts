import { Color, IcosahedronGeometry, Vector3 } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { between, noise3 } from './kit'
import type { Random, Sketch } from './kit'

/** A round, leafy part of a tree or bush. */
export interface Tuft {
  x: number
  y: number
  z: number
  /** Half its width and half its height. */
  wide: number
  high: number
  /** Half its length along z, when it isn't round. */
  long?: number
}

export interface Leaves {
  /** Number of leaves on each tuft, and their length and width in metres. */
  count: number
  length: number
  width: number
  dark: string
  light: string
  /** Now and then a leaf has this colour. */
  spice?: string
  /** How far the wind moves the top, in metres. */
  sway: number
  /** 0 is a rough ball of leaves, 1 has them all pointing up. */
  upright?: number
  /** Fineness of the dark ball inside: 0 or 1. */
  core?: 0 | 1
}

const centre = new Vector3()
const out = new Vector3()
const across = new Vector3()
const root = new Vector3()
const tip = new Vector3()
const color = new Color()

/**
 * Round clouds of leaves: a dark lumpy ball inside and many leaves around it that break up its
 * outline. Their normals follow the ball, so light falls softly over the whole tuft.
 */
export function addLeaves(sketch: Sketch, tufts: Tuft[], look: Leaves, chance: Random) {
  const dark = new Color(look.dark)
  const light = new Color(look.light)
  const spice = new Color(look.spice ?? look.light)
  const top = Math.max(...tufts.map((tuft) => tuft.y + tuft.high))
  const bottom = Math.min(...tufts.map((tuft) => tuft.y - tuft.high))
  const heightOf = (y: number) => Math.max(0, (y - bottom) / (top - bottom))
  for (const tuft of tufts) {
    centre.set(tuft.x, tuft.y, tuft.z)
    const ball = new IcosahedronGeometry(1, look.core ?? 1)
    ball.deleteAttribute('uv')
    ball.deleteAttribute('normal')
    const core = mergeVertices(ball)
    ball.dispose()
    const position = core.getAttribute('position')
    for (let i = 0; i < position.count; i++) {
      out.fromBufferAttribute(position, i)
      const lump = 0.84 + 0.2 * noise3(out.x * 1.7 + tuft.x, out.y * 1.7 + tuft.y, out.z * 1.7)
      position.setXYZ(i, ...out.multiplyScalar(lump).toArray())
    }
    const long = tuft.long ?? tuft.wide
    core.scale(tuft.wide, tuft.high, long).translate(tuft.x, tuft.y, tuft.z)
    core.computeVertexNormals()
    sketch.add(
      core,
      (at, normal, shade) =>
        shade
          .copy(dark)
          .multiplyScalar(0.8)
          .lerp(light, 0.5 * heightOf(at.y) * (0.5 + 0.5 * normal.y)),
      look.sway * 0.6,
      0.25,
    )
    for (let i = 0; i < look.count; i++) {
      // Evenly around the ball, fewer below
      const y = 1 - ((i + chance()) / look.count) * 1.72
      const ring = Math.sqrt(Math.max(0, 1 - y * y))
      const turn = i * 2.39996 + chance()
      out.set(Math.cos(turn) * ring, y, Math.sin(turn) * ring)
      const deep = between(chance, 0.8, 1.04)
      root
        .set(out.x * tuft.wide, y * tuft.high, out.z * long)
        .multiplyScalar(deep)
        .add(centre)
      across
        .set(chance() - 0.5, chance() - 0.5, chance() - 0.5)
        .cross(out)
        .normalize()
      tip
        .copy(out)
        .multiplyScalar(0.75)
        .add(across)
        .setY(out.y * 0.75 + across.y + (look.upright ?? 0.2) * 1.6)
        .normalize()
        .multiplyScalar(look.length * between(chance, 0.7, 1.3))
        .add(root)
      across.crossVectors(tip.clone().sub(root), out).normalize()
      const half = look.width * 0.5
      const high = heightOf(root.y)
      const lit = (0.25 + 0.75 * high) * between(chance, 0.55, 1.1)
      color.copy(dark).lerp(chance() < 0.14 ? spice : light, Math.min(1, lit))
      const sway = look.sway * (0.4 + 0.6 * high)
      const middle = root.clone().lerp(tip, 0.45)
      const a = sketch.point(root, out, color.multiplyScalar(0.82), sway, 0.8)
      color.multiplyScalar(1.22)
      const b = sketch.point(middle.clone().addScaledVector(across, half), out, color, sway, 1)
      const c = sketch.point(middle.addScaledVector(across, -half), out, color, sway, 1)
      const d = sketch.point(tip, out, color.multiplyScalar(1.12), sway * 1.1, 1)
      sketch.face(a, b, c)
      sketch.face(b, d, c)
    }
  }
}

/** A branch or trunk between two points. */
export function addBranch(
  sketch: Sketch,
  from: Vector3,
  to: Vector3,
  girth: readonly [low: number, high: number],
  bark: Color,
  sides = 5,
  sway: readonly [low: number, high: number] = [0, 0],
) {
  const axis = to.clone().sub(from).normalize()
  const u = new Vector3(axis.y, -axis.x, 0.01).cross(axis).normalize()
  const v = new Vector3().crossVectors(axis, u)
  const shade = bark.clone()
  const ring = (at: Vector3, radius: number, amount: number, light: number) =>
    Array.from({ length: sides + 1 }, (_, i) => {
      const angle = (i / sides) * Math.PI * 2
      const normal = u.clone().multiplyScalar(Math.cos(angle)).addScaledVector(v, Math.sin(angle))
      shade.copy(bark).multiplyScalar(light * (i % 2 ? 1.12 : 0.9))
      return sketch.point(normal.clone().multiplyScalar(radius).add(at), normal, shade, amount, 0)
    })
  const low = ring(from, girth[0], sway[0], 0.85)
  const high = ring(to, girth[1], sway[1], 1.05)
  for (let i = 0; i < sides; i++) {
    sketch.face(low[i]!, low[i + 1]!, high[i]!)
    sketch.face(low[i + 1]!, high[i + 1]!, high[i]!)
  }
}
