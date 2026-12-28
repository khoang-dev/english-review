import { Color, Matrix4, Vector3 } from 'three'
import type { Material } from 'three'
import type { Detail } from '../../types'
import { Crowd } from './crowd'
import { between, random, Sketch } from './kit'
import { standAt } from './land'

/** Tall fan of a palm: how it is built near and far away. */
interface Build {
  fronds: number
  /** Leaflets on each side of a frond. */
  leaflets: number
  width: number
  sides: number
  rings: number
}

const HEIGHT = 11.5
const BARK = new Color('#8a6f56')
const BARK_DARK = new Color('#54402f')
const YOUNG = new Color('#8fa43c')
const RIPE = new Color('#4c7a2c')
const OLD = new Color('#a8803f')
const DEEP = new Color('#2c4a1f')

/** How far the trunk leans at height `t` (0 to 1), and how wide it is. */
const leanAt = (t: number) => 1.9 * t * t - 0.35 * Math.sin(t * Math.PI)
const girthAt = (t: number) =>
  0.17 + 0.05 * (1 - t) + 0.17 * Math.exp(-t * 16) + (t > 0.94 ? 0.05 : 0)

function trunk(sketch: Sketch, { sides, rings }: Build) {
  const at = new Vector3()
  const normal = new Vector3()
  const color = new Color()
  let before = -1
  for (let ring = 0; ring <= rings; ring++) {
    const t = ring / rings
    let first = -1
    for (let i = 0; i <= sides; i++) {
      const angle = (i / sides) * Math.PI * 2
      normal.set(Math.cos(angle), 0, Math.sin(angle))
      // Scars of old leaves: every other ring is a little wider and lighter
      const girth = girthAt(t) * (ring % 2 ? 1.07 : 0.95)
      at.set(leanAt(t), t * HEIGHT, 0).addScaledVector(normal, girth)
      color.copy(ring % 2 ? BARK : BARK_DARK).lerp(BARK, 0.35)
      const point = sketch.point(at, normal, color, t * t * 0.3, 0)
      if (i === 0) first = point
    }
    if (before >= 0) {
      for (let i = 0; i < sides; i++) {
        sketch.face(before + i, first + i, before + i + 1)
        sketch.face(before + i + 1, first + i, first + i + 1)
      }
    }
    before = first
  }
}

function frond(
  sketch: Sketch,
  build: Build,
  look: { turn: number; rise: number; droop: number; length: number; tip: Color; base: Color },
) {
  const { leaflets, width } = build
  const top = new Vector3(leanAt(1), HEIGHT + 0.1, 0)
  const out = new Vector3(Math.cos(look.turn), 0, Math.sin(look.turn))
  const side = new Vector3(-out.z, 0, out.x)
  const at = top.clone()
  const along = new Vector3()
  const above = new Vector3()
  const normal = new Vector3()
  const color = new Color()
  const [a, b, c, d] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
  const steps = leaflets
  for (let i = 0; i < steps; i++) {
    const u = i / steps
    const angle = look.rise - look.droop * u ** 1.25
    along.copy(out).multiplyScalar(Math.cos(angle)).setY(Math.sin(angle))
    above.crossVectors(along, side).normalize()
    if (above.y < 0) above.negate()
    const next = at.clone().addScaledVector(along, look.length / steps)
    const sway = 0.3 + 0.55 * u * u
    // The rib in the middle
    const rib = 0.045 * (1 - u) + 0.012
    color.copy(OLD).lerp(look.base, 0.45)
    const p = sketch.point(a.copy(at).addScaledVector(side, rib), above, color, sway, 0.3)
    const q = sketch.point(a.copy(at).addScaledVector(side, -rib), above, color, sway, 0.3)
    const r = sketch.point(a.copy(next).addScaledVector(side, rib * 0.8), above, color, sway, 0.3)
    const t = sketch.point(a.copy(next).addScaledVector(side, -rib * 0.8), above, color, sway, 0.3)
    sketch.face(p, r, q)
    sketch.face(q, r, t)
    if (u > 0.07) {
      const reach = 0.98 * Math.sin(Math.PI * (0.16 + 0.8 * u)) ** 0.65 * (look.length / 4)
      const forward = 0.42 + 0.75 * u
      for (const way of [1, -1]) {
        // Leaflets rise from the rib a little and hang down at their tips
        a.copy(at)
        d.copy(side)
          .multiplyScalar(way)
          .addScaledVector(along, forward)
          .addScaledVector(above, 0.22)
          .normalize()
        const middle = b.copy(at).addScaledVector(d, reach * 0.42)
        const tip = c.copy(at).addScaledVector(d, reach)
        tip.y -= reach * (0.34 + 0.25 * Math.sin(i * 2.4 + way + look.turn * 5))
        normal
          .copy(above)
          .addScaledVector(side, way * 0.45)
          .normalize()
        color.copy(look.base).multiplyScalar(0.8)
        const root = sketch.point(a, normal, color, sway, 0.75)
        color.copy(look.base).lerp(look.tip, 0.45)
        d.copy(along).multiplyScalar(width)
        const left = sketch.point(a.copy(middle).add(d), normal, color, sway + 0.05, 1)
        const right = sketch.point(a.copy(middle).sub(d), normal, color, sway + 0.05, 1)
        const end = sketch.point(tip, normal, color.copy(look.tip), sway + 0.16, 1)
        sketch.face(root, left, right)
        sketch.face(left, end, right)
      }
    }
    at.copy(next)
  }
}

function createPalm(build: Build, seed: number) {
  const chance = random(seed)
  const sketch = new Sketch()
  trunk(sketch, build)
  for (let i = 0; i < build.fronds; i++) {
    // Young fronds stand up in the middle, old ones hang around the trunk
    const age = (i + chance() * 0.7) / build.fronds
    const dead = age > 0.9
    const base = new Color().copy(RIPE).lerp(DEEP, age * 0.7)
    const tip = new Color().copy(YOUNG).lerp(RIPE, age)
    if (dead) {
      base.copy(OLD).multiplyScalar(0.5)
      tip.copy(OLD).multiplyScalar(0.8)
    }
    frond(sketch, build, {
      turn: i * 2.39996 + between(chance, -0.2, 0.2),
      rise: 1.32 - age * 1.75,
      droop: between(chance, 1.15, 1.75) - age * 0.25,
      length: between(chance, 3.5, 4.3) * (dead ? 0.6 : 1) * (1 - 0.18 * Math.abs(age - 0.4)),
      base,
      tip,
    })
  }
  return sketch.geometry()
}

/** Rows of palms on both sides, at the start and before the lighthouse. */
export function createPalms(material: Material, detail: Detail) {
  const chance = random(21)
  const crowd = new Crowd()
  const tint = new Color()
  const matrix = new Matrix4()
  const stretch = new Matrix4()
  const row = (from: number, to: number, gap: number, x: number) => {
    for (let s = from; s < to; s += gap * between(chance, 0.82, 1.2)) {
      const at = x + between(chance, -0.45, 0.45)
      standAt(s, at, between(chance, -Math.PI, Math.PI), between(chance, 0.8, 1.08), 0.15, matrix)
      matrix.multiply(stretch.makeScale(1, between(chance, 0.86, 1.14), 1))
      const light = between(chance, 0.86, 1.12)
      tint.setRGB(light * between(chance, 0.92, 1.16), light, light * 0.95)
      crowd.add(s, matrix, tint)
    }
  }
  row(-160, 338, 17, 10.9)
  row(-120, 330, 25, -10.7)
  row(34, 104, 27, -15.2)
  row(945, 1165, 15, 10.9)
  row(935, 1155, 21, -10.6)
  const near = detail.phone
    ? { fronds: 15, leaflets: 13, width: 0.1, sides: 5, rings: 8 }
    : { fronds: 23, leaflets: 20, width: 0.07, sides: 7, rings: 16 }
  const far = { fronds: 14, leaflets: 8, width: 0.17, sides: 4, rings: 5 }
  return crowd.draw(
    { geometry: createPalm(near, 5), material, reach: detail.phone ? 32 : 82, shadow: true },
    { geometry: createPalm(far, 5), material, reach: detail.phone ? 520 : 850 },
  )
}
