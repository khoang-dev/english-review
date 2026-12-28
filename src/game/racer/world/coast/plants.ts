import { Color, Matrix4, Vector3 } from 'three'
import type { Material } from 'three'
import type { Detail } from '../../types'
import { Crowd } from './crowd'
import { between, fbm, noise, random, Sketch } from './kit'
import type { Random } from './kit'
import { lipAt, standAt, TERRACES } from './land'
import { addLeaves } from './leaves'
import { isTaken } from './plan'
import { meadowAt } from './terrain'

const UP = new Vector3(0, 1, 0)

/** A blade of grass, a stem or a narrow leaf: bends over towards `turn`. */
function blade(
  sketch: Sketch,
  chance: Random,
  look: {
    x: number
    z: number
    turn: number
    height: number
    bend: number
    width: number
    low: Color
    high: Color
    sway: number
    parts: 1 | 2
  },
) {
  const { x, z, turn, height, bend, width, low, high, sway } = look
  const lean = new Vector3(Math.cos(turn), 0, Math.sin(turn))
  const side = new Vector3(-lean.z, 0, lean.x).multiplyScalar(width / 2)
  const normal = UP.clone().addScaledVector(lean, 0.5).normalize()
  const at = new Vector3(x, -0.05, z)
  const color = new Color()
  const a = sketch.point(at.clone().sub(side), normal, low, 0, 0.5)
  const b = sketch.point(at.clone().add(side), normal, low, 0, 0.5)
  const tip = at.clone().addScaledVector(lean, bend).setY(height)
  if (look.parts === 1) {
    sketch.face(a, b, sketch.point(tip, normal, high, sway, 1))
    return tip
  }
  const middle = at
    .clone()
    .addScaledVector(lean, bend * 0.3)
    .setY(height * 0.6)
  color.copy(low).lerp(high, 0.45 + chance() * 0.2)
  const c = sketch.point(middle.clone().addScaledVector(side, -0.8), normal, color, sway * 0.4, 1)
  const d = sketch.point(middle.addScaledVector(side, 0.8), normal, color, sway * 0.4, 1)
  const e = sketch.point(tip, normal, high, sway, 1)
  sketch.face(a, b, c)
  sketch.face(b, d, c)
  sketch.face(c, d, e)
  return tip
}

/** Colours of grass are multiplied with the meadow's colour where it grows. */
function grass(blades: number, width: number, parts: 1 | 2) {
  const sketch = new Sketch()
  const chance = random(2)
  for (let i = 0; i < blades; i++) {
    const turn = i * 2.4 + chance()
    const away = 0.42 * Math.sqrt((i + 0.5) / blades)
    const height = between(chance, 0.34, 0.86)
    const light = between(chance, 1.25, 1.9)
    blade(sketch, chance, {
      x: Math.cos(turn) * away,
      z: Math.sin(turn) * away,
      turn: turn + between(chance, -0.8, 0.8),
      height,
      bend: height * between(chance, 0.2, 0.62),
      width,
      low: new Color(0.42, 0.44, 0.4),
      high: new Color(light, light * 0.98, light * 0.86),
      sway: height * 0.16,
      parts,
    })
  }
  return sketch.geometry()
}

/** A flat blossom with a few petals. */
function blossom(
  sketch: Sketch,
  at: Vector3,
  radius: number,
  petal: Color,
  heart: Color,
  sides: number,
) {
  const middle = sketch.point(at.clone().setY(at.y - radius * 0.2), UP, heart, 0.1, 0.6)
  const rim = Array.from({ length: sides }, (_, i) => {
    const angle = (i / sides) * Math.PI * 2
    const point = new Vector3(Math.cos(angle), 0.35, Math.sin(angle)).multiplyScalar(radius).add(at)
    return sketch.point(point, UP, petal, 0.1, 1)
  })
  rim.forEach((point, i) => sketch.face(middle, rim[(i + 1) % sides]!, point))
}

function flowers(petals: string[], count: number, fine: boolean) {
  const sketch = new Sketch()
  const chance = random(petals.length * 7 + count)
  for (let i = 0; i < count; i++) {
    const turn = i * 2.4 + chance()
    const away = 0.62 * Math.sqrt((i + 0.4) / count)
    const tip = blade(sketch, chance, {
      x: Math.cos(turn) * away,
      z: Math.sin(turn) * away,
      turn: chance() * 6.3,
      height: between(chance, 0.36, 0.72),
      bend: 0.12,
      width: 0.03,
      low: new Color('#3e5a28'),
      high: new Color('#7f9a45'),
      sway: 0.1,
      parts: 1,
    })
    const petal = new Color(petals[i % petals.length]).multiplyScalar(between(chance, 0.8, 1.15))
    const heart = petal.clone().multiplyScalar(0.45)
    blossom(sketch, tip, between(chance, 0.06, 0.1) * (fine ? 1 : 1.5), petal, heart, fine ? 6 : 4)
    if (fine)
      blade(sketch, chance, {
        x: Math.cos(turn) * away * 0.8,
        z: Math.sin(turn) * away * 0.8,
        turn: chance() * 6.3,
        height: between(chance, 0.2, 0.4),
        bend: 0.2,
        width: 0.06,
        low: new Color('#35501f'),
        high: new Color('#86a044'),
        sway: 0.06,
        parts: 1,
      })
  }
  return sketch.geometry()
}

/** A round bush of lavender: grey-green below, a crown of purple ears. */
function lavender(ears: number, fine: boolean) {
  const sketch = new Sketch()
  const chance = random(6)
  const violet = [new Color('#6a4fb8'), new Color('#8a63cf'), new Color('#5a45a0')]
  for (let i = 0; i < ears; i++) {
    const t = Math.sqrt((i + 0.5) / ears)
    const turn = i * 2.4 + chance()
    const spread = t * 0.62
    const height = 0.78 - 0.34 * t * t + between(chance, -0.08, 0.08)
    const tip = blade(sketch, chance, {
      x: Math.cos(turn) * spread * 0.4,
      z: Math.sin(turn) * spread * 0.4,
      turn,
      height: height * 0.7,
      bend: spread * 0.55,
      width: fine ? 0.035 : 0.09,
      low: new Color('#465238'),
      high: new Color('#8d9a72'),
      sway: 0.05,
      parts: 1,
    })
    const color = violet[i % 3]!
    const lean = new Vector3(Math.cos(turn) * t * 0.5, 1, Math.sin(turn) * t * 0.5).normalize()
    const top = tip.clone().addScaledVector(lean, 0.24)
    const middle = tip.clone().addScaledVector(lean, 0.08)
    const wide = fine ? 0.04 : 0.085
    const normal = lean.clone()
    const across = new Vector3(-Math.sin(turn + 0.7), 0, Math.cos(turn + 0.7)).multiplyScalar(wide)
    const dark = color.clone().multiplyScalar(0.62)
    const light = color.clone().lerp(new Color('#c9a8ff'), 0.4)
    const a = sketch.point(tip, normal, dark, 0.06, 0.8)
    const b = sketch.point(middle.clone().add(across), normal, color, 0.08, 1)
    const c = sketch.point(middle.clone().sub(across), normal, color, 0.08, 1)
    const d = sketch.point(top, normal, light, 0.1, 1)
    sketch.face(a, b, c)
    sketch.face(b, d, c)
  }
  return sketch.geometry()
}

/** A rosette of thick, pointed leaves. */
function agave() {
  const sketch = new Sketch()
  const chance = random(9)
  for (let i = 0; i < 22; i++) {
    const age = i / 22
    const rise = 1.35 - age * 1.15
    const turn = i * 2.39996
    const length = between(chance, 0.95, 1.25)
    const lean = new Vector3(
      Math.cos(turn) * Math.cos(rise),
      Math.sin(rise),
      Math.sin(turn) * Math.cos(rise),
    )
    const side = new Vector3(-Math.sin(turn), 0, Math.cos(turn))
    const normal = new Vector3().crossVectors(side, lean).normalize()
    if (normal.y < 0) normal.negate()
    const base = new Color('#4d6b5c').multiplyScalar(between(chance, 0.8, 1.1))
    const edge = new Color('#a9b886')
    const root = new Vector3(0, 0.05, 0)
    const wide = root.clone().addScaledVector(lean, length * 0.45)
    const a = sketch.point(root, normal, base.clone().multiplyScalar(0.5), 0, 0.2)
    const b = sketch.point(wide.clone().addScaledVector(side, 0.1), normal, edge, 0.01, 0.4)
    const c = sketch.point(wide.clone().addScaledVector(side, -0.1), normal, edge, 0.01, 0.4)
    const m = sketch.point(wide.clone().addScaledVector(normal, -0.05), normal, base, 0.01, 0.3)
    const tip = sketch.point(root.addScaledVector(lean, length), normal, base, 0.02, 0.4)
    for (const [p, q, r] of [
      [a, b, m],
      [a, m, c],
      [b, tip, m],
      [m, tip, c],
    ] as const)
      sketch.face(p, q, r)
  }
  return sketch.geometry()
}

/** Bougainvillea: a cascade of magenta over dark green. */
function bougainvillea(fine: number) {
  const sketch = new Sketch()
  const chance = random(19)
  const tufts = [
    { x: 0, y: 0.75, z: 0, wide: 1, high: 0.85 },
    { x: 0.35, y: 0.6, z: 1.05, wide: 0.85, high: 0.7 },
    { x: 0.1, y: 0.55, z: -1.05, wide: 0.9, high: 0.65 },
  ]
  addLeaves(
    sketch,
    tufts,
    {
      count: Math.round(46 * fine),
      length: 0.3 / fine ** 0.5,
      width: 0.22 / fine ** 0.5,
      dark: '#8c1a62',
      light: '#e23a94',
      spice: '#7d9a3a',
      sway: 0.08,
      core: 0,
    },
    chance,
  )
  return sketch.geometry()
}

/** Everything small that grows along the road. */
export function createPlants(material: Material, detail: Detail) {
  const chance = random(88)
  const matrix = new Matrix4()
  const tint = new Color()
  const plain = new Color()
  const plant = (crowd: Crowd, s: number, x: number, size: number, tinted: Color, sink = 0) =>
    crowd.add(s, standAt(s, x, chance() * 6.28, size, sink, matrix), tinted)
  const fair = (low = 0.8, high = 1.15) => plain.setScalar(between(chance, low, high))

  // Grass: thick beside the road, thinner further away
  const meadow = new Crowd()
  const perMetre = 3.4 * detail.density
  for (const side of [-1, 1] as const) {
    for (let s = -330; s < 1592; s += 1 / perMetre) {
      const lush = 0.5 + 0.5 * noise(s / 23, side * 9)
      const x = side * (8.95 + (chance() < 0.55 + lush * 0.2 ? 2.6 : 11) * chance() ** 1.25)
      if (
        side < 0 &&
        (x < lipAt(s) - 0.6 || (s > LOOKOUT_BARE[0] && s < LOOKOUT_BARE[1] && x < -9.6))
      )
        continue
      meadowAt(s, x, tint)
      const light = between(chance, 0.95, 1.55)
      tint.multiplyScalar(light)
      plant(meadow, s, x, between(chance, 0.6, 1.25) * (0.8 + 0.4 * lush), tint)
    }
  }

  // The headlands, which the road passes slowly from afar
  for (let i = 0; i < 1100 * detail.density; i++) {
    const s = between(chance, 1075, 1240)
    const x = -between(chance, 11, 11 + Math.max(0, -lipAt(s) - 11))
    meadowAt(s, x, tint).multiplyScalar(between(chance, 0.95, 1.5))
    plant(meadow, s, x, between(chance, 0.9, 1.7), tint)
  }

  // Flowers in drifts
  const poppies = new Crowd()
  const daisies = new Crowd()
  for (let s = -300; s < 1580; s += 0.62 / detail.density) {
    for (const side of [-1, 1] as const) {
      const x = side * (9.1 + 3.4 * chance() ** 1.4)
      const where = fbm(s / 31, side * 5 + 2, 2)
      if (Math.abs(where) < 0.13 || isTaken(s, x, 0) || (side < 0 && x < lipAt(s))) continue
      plant(where > 0 ? poppies : daisies, s, x, between(chance, 0.75, 1.3), fair())
    }
  }

  const violets = new Crowd()
  const rows = (from: number, to: number, places: readonly number[]) => {
    for (const x of places)
      for (let s = from; s < to; s += between(chance, 0.82, 1.05))
        if (chance() < 0.95)
          plant(violets, s, x + between(chance, -0.12, 0.12), between(chance, 0.8, 1.12), fair())
  }
  rows(128, 236, [9.8])
  rows(262, 330, [9.8, 10.9])
  rows(576, 690, [9.7, 10.8])
  rows(760, 858, [9.7])
  rows(930, 1160, [9.6, 13.2, 14.8, 16.4, 18, 19.6, 21.2])
  rows(1376, 1470, [9.8, 11])

  // Bougainvillea hangs over the lowest wall and grows beside the road
  const purple = new Crowd()
  for (let s = 110; s < 880; s += between(chance, 3, 5.6)) {
    if (s > 322 && s < 575) continue
    if (noise(s / 19, 3) < -0.12) continue
    plant(purple, s, TERRACES[0] - 0.1, between(chance, 0.75, 1.25), fair(), 0.1)
  }
  for (const [from, to, x] of [
    [-150, -70, 11.6],
    [905, 1160, 11.9],
    [1180, 1340, 11.4],
  ] as const)
    for (let s = from; s < to; s += between(chance, 9, 26))
      plant(purple, s, x, between(chance, 0.7, 1.15), fair(), 0.1)

  const spiky = new Crowd()
  for (let s = -300; s < 1580; s += between(chance, 5, 19)) {
    const side = chance() < 0.5 ? -1 : 1
    const x = side * between(chance, 10.4, 12.2)
    if (isTaken(s, x, 0.5) || (side < 0 && x < lipAt(s))) continue
    plant(spiky, s, x, between(chance, 0.6, 1.15), fair())
  }

  const near = detail.phone ? 20 : 40
  const far = detail.phone ? 0.65 : 1
  const thin = detail.phone ? 0.6 : 1
  return [
    meadow.draw(
      {
        geometry: grass(Math.round(15 * thin), 0.055 / thin, detail.phone ? 1 : 2),
        material,
        reach: near,
      },
      { geometry: grass(6, 0.13, 1), material, reach: 135 * far },
    ),
    poppies.draw(
      { geometry: flowers(['#ff4a1c', '#ff6a28', '#ffd23c'], 9, true), material, reach: near },
      { geometry: flowers(['#ff4a1c', '#ffd23c'], 6, false), material, reach: 120 * far },
    ),
    daisies.draw(
      { geometry: flowers(['#fff3dc', '#ffd84a', '#e58ad0'], 10, true), material, reach: near },
      { geometry: flowers(['#fff3dc', '#ffd84a'], 6, false), material, reach: 120 * far },
    ),
    violets.draw(
      { geometry: lavender(Math.round(26 * thin), true), material, reach: near * 0.6 },
      { geometry: lavender(7, false), material, reach: 210 * far },
    ),
    purple.draw(
      { geometry: bougainvillea(thin), material, reach: 60 * far * far, shadow: true },
      { geometry: bougainvillea(0.25), material, reach: 380 * far },
    ),
    spiky.draw({ geometry: agave(), material, reach: 100 * far, shadow: true }),
  ]
}

/** The paved lookout has no grass. */
const LOOKOUT_BARE = [27, 103] as const
