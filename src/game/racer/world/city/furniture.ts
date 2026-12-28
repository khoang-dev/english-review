import { Color, Vector3 } from 'three'
import { LAMPS } from '../../track'
import { CROSSINGS } from '../road/markingShader'
import { Dice } from './dice'
import { KERB, openAt } from './ground'
import type { Kit } from './houses'
import { SIDES, standing, within } from './place'
import type { Place, Side } from './place'
import { GARLANDS, quarterAt, STANDS } from './plan'
import type { Shapes } from './shapes'

/** Everything that stands on the pavements: lamps, trees, parked cars, people, kiosks. */

const STEEL = '#1d2130'
const LAMPLIGHT = '#ffd9a6'

const inStands = (s: number) => s > STANDS.from - 6 && s < STANDS.to + 6

/** Fill the pavements between two distances; `density` thins out what is small. */
export function furnish(from: number, to: number, density: number, kit: Kit) {
  const dice = new Dice(from + 5)
  const { spacing } = LAMPS.street
  for (let s = Math.ceil(from / spacing) * spacing; s < to; s += spacing)
    for (const side of SIDES) lamp(s, side, kit)
  // Every sign colours the damp air around it
  for (let s = from + 14; s < to; s += 46)
    for (const side of SIDES) {
      const [first, second] = dice.pick(quarterAt(s).neon)
      const point = standing(s + dice.range(-9, 9), side * 14, dice.range(6, 11)).origin
      kit.glows.add(point, dice.chance(0.6) ? first : second, 36, 0.055, { soft: 1 })
    }
  // Every sign colours the damp air around it
  for (let s = from + 14; s < to; s += 46)
    for (const side of SIDES) {
      const [first, second] = dice.pick(quarterAt(s).neon)
      const point = standing(s + dice.range(-9, 9), side * 14, dice.range(6, 11)).origin
      kit.glows.add(point, dice.chance(0.6) ? first : second, 36, 0.055, { soft: 1 })
    }
  for (const side of SIDES) {
    const free = (s: number, margin = 0) =>
      s > 3282 && !inStands(s) && !openAt(s, side, margin) && s > from && s < to
    // Trees stand halfway between the lamps, cars park on both sides of them
    for (let s = Math.ceil(from / spacing) * spacing + spacing / 2; s < to; s += spacing) {
      if (free(s, 2)) tree(s, side, dice, kit)
      for (const ds of [-10.5, -4.8, 4.8, 10.5])
        if (free(s + ds, 1) && dice.chance(0.5)) parkedCar(s + ds, side, dice, kit.shapes)
    }
    for (let s = from + dice.range(1, 4); s < to; s += dice.range(3, 9) / density)
      if (free(s)) person(s + dice.range(-1, 1), side * dice.range(12.2, 13.9), dice, kit)
    for (let s = from + dice.range(0, 60); s < to; s += dice.range(45, 90)) {
      if (!free(s, 3)) continue
      if (dice.chance(0.6)) vending(s, side, dice, kit)
      else busStop(s, side, dice, kit)
    }
  }
  for (let s = from + dice.range(20, 60); s < to; s += dice.range(70, 130))
    steam(standing(s, dice.pick(SIDES) * 8.35, 0.1).origin, dice, kit)
  for (const s of CROSSINGS)
    if (s > from && s < to) for (const side of SIDES) trafficLight(s - 5.6, side, kit)
  for (let s = GARLANDS.from; s < GARLANDS.to; s += 13)
    if (s >= from && s < to) garland(s, dice, kit)
}

function lamp(s: number, side: Side, { shapes, glows }: Kit) {
  const { height, x } = LAMPS.street
  const at = standing(s, side * 8.9)
  // Local x runs to the right of the road, so the arm reaches towards its middle
  const arm = -side * (8.9 - x)
  shapes.at(at).color(STEEL)
  shapes.post(0, 0, 0, 0.9, 0.2, 0.15, 8)
  shapes.post(0, 0, 0.9, height - 0.5, 0.11, 0.07, 6)
  shapes.rod([0, height - 0.55, 0], [arm * 0.45, height + 0.05, 0], 0.055)
  shapes.rod([arm * 0.45, height + 0.05, 0], [arm, height + 0.1, 0], 0.05)
  shapes.box(arm - 0.42, arm + 0.42, height, height + 0.16, -0.16, 0.16)
  shapes.color(LAMPLIGHT, 9).box(arm - 0.36, arm + 0.36, height - 0.05, height, -0.12, 0.12)
  // A violet ring, the colour of the town
  shapes.color('#ff4fb0', 4).post(0, 0, height * 0.62, height * 0.62 + 0.35, 0.13, 0.13, 6, false)
  const head = within(at, arm, height - 0.1, 0).origin
  glows.add(head, LAMPLIGHT, 5, 0.42, { soft: 1 })
}

function tree(s: number, side: Side, dice: Dice, { shapes, glows, light }: Kit) {
  const at = standing(s, side * dice.range(9.6, 9.9), KERB, dice.range(0, 6))
  const palms = s < 3480
  shapes.at(at)
  if (palms) {
    const lean = dice.range(-0.5, 0.5)
    const high = dice.range(6.4, 8)
    shapes.color('#5b4640')
    for (let i = 0; i < 4; i++)
      shapes.rod(
        [lean * (i / 4) ** 2, (high * i) / 4, 0],
        [lean * ((i + 1) / 4) ** 2, (high * (i + 1)) / 4, 0],
        0.17 - i * 0.02,
        6,
      )
    for (let i = 0; i < 15; i++) {
      const angle = (i / 15) * Math.PI * 2 + dice.range(-0.2, 0.2)
      palmLeaf(shapes, [lean, high], angle, dice.range(2.3, 3), dice.range(0.2, 1.1))
    }
    for (let y = 0.6; y < high; y += 0.42) {
      const angle = y * 5
      const r = 0.22
      const point = within(
        at,
        lean * (y / high) ** 2 + Math.sin(angle) * r,
        y,
        Math.cos(angle) * r,
      ).origin
      glows.add(point, '#ffc977', 0.3, 1.4, { blink: 'twinkle', phase: y })
    }
    return
  }
  shapes.color('#3b2f38').post(0, 0, 0, 2.8, 0.17, 0.1, 6, false)
  for (const [x, z] of [
    [0.9, 0.2],
    [-0.6, 0.8],
    [-0.4, -0.9],
  ] as const)
    shapes.rod([0, 2.3, 0], [x, 3.9, z], 0.07)
  const leaf = dice.pick(['#2f6b50', '#3a7050', '#2d5f62', '#8a4a72'])
  const balls = [
    [0, 4.6, 0, 1.55],
    [0.95, 3.8, 0.35, 1.05],
    [-0.8, 3.7, 0.7, 1.1],
    [-0.3, 3.8, -0.95, 1.1],
  ] as const
  for (const [x, y, z, r] of balls) shapes.crown(x, y, z, r, leaf, dice.range(0, 6))
  const warm = quarterAt(s).to === 3900 ? ['#ff8ad0', '#8fe6ff'] : ['#ffcf80', '#ffe2b0']
  for (let i = 0; i < 48; i++) {
    const [x, y, z, r] = dice.pick(balls)
    const angle = dice.range(0, 6.3)
    const up = dice.range(-0.7, 0.9)
    const flat = Math.sqrt(1 - up * up) * r * 1.04
    const point = within(
      at,
      x + Math.sin(angle) * flat,
      y + up * r * 0.9,
      z + Math.cos(angle) * flat,
    ).origin
    glows.add(point, dice.pick(warm), 0.42, 1.9, { blink: 'twinkle', phase: dice.next() })
  }
  light.add(side, s, 4, new Color(warm[0]), 0.35, 4)
}

/** A long leaf that bends down, seen from above and below. */
function palmLeaf(
  shapes: Shapes,
  [x, y]: readonly [number, number],
  angle: number,
  reach: number,
  rise: number,
) {
  const [dx, dz] = [Math.sin(angle), Math.cos(angle)]
  const at = (t: number) =>
    [x + dx * reach * t, y + rise * Math.sin(t * 2.4) - t * t * 1.9, dz * reach * t] as const
  const widths = [0.1, 0.27, 0.26, 0.16, 0]
  for (let k = 0; k < 4; k++) {
    const [a, b] = [at(k / 4), at((k + 1) / 4)]
    shapes.color('#3f8f66', 0, 0.45 + 0.14 * k)
    const edge = (point: typeof a, w: number) =>
      [point[0] + dz * w, point[1], point[2] - dx * w] as const
    const corners = [
      edge(a, widths[k]!),
      edge(a, -widths[k]!),
      edge(b, -widths[k + 1]!),
      edge(b, widths[k + 1]!),
    ] as const
    shapes.patch(...corners)
    shapes.patch(corners[1], corners[0], corners[3], corners[2])
  }
}

const CAR_COLORS = [
  '#c9ccd6',
  '#1c2030',
  '#7d1f2e',
  '#2a4d8f',
  '#e8e4da',
  '#3c4250',
  '#c98a2a',
  '#2f6f66',
]

function parkedCar(s: number, side: Side, dice: Dice, shapes: Shapes) {
  const at = standing(s, side * 11.2, KERB, dice.range(-0.04, 0.04))
  const tall = dice.chance(0.3) ? 0.3 : 0
  const l = dice.range(2, 2.25)
  shapes.at(at).color(dice.pick(CAR_COLORS))
  const waist = 0.86 + tall * 0.5
  shapes.hood([-0.84, 0.84, 0.28, 0.62, -l, l], [-0.05, -0.05, -0.03, -0.03])
  shapes.hood([-0.89, 0.89, 0.62, waist, -l - 0.03, l + 0.03], [0.1, 0.1, 0.2, 0.45])
  shapes.color('#0b0e18')
  shapes.hood([-0.78, 0.78, waist, 1.36 + tall, -1.1, l - 0.3], [0.2, 0.2, 0.62, 0.95])
  shapes.color('#0a0a10')
  for (const z of [-l + 0.75, l - 0.75])
    shapes.rod([-0.91, 0.32, z], [0.91, 0.32, z], 0.33, 10, true)
  shapes.color('#ff2030', 1.3)
  for (const x of [-0.72, 0.42]) shapes.box(x, x + 0.3, 0.68, 0.78, l - 0.05, l + 0.02)
}

const CLOTHES = [
  '#3a4468',
  '#6b3a52',
  '#8b8296',
  '#2c3a4a',
  '#a3553f',
  '#d8cfc0',
  '#4f3a6b',
  '#1f2333',
]
const UMBRELLAS = ['#ff4f9c', '#7fe0ff', '#f7f3ff', '#ffb545', '#8f6bff', '#ff4a4a']

function person(s: number, x: number, dice: Dice, { shapes }: Kit) {
  const at = standing(s, x, KERB, dice.range(0, 6.3))
  const tall = dice.range(0.92, 1.08)
  const stride = dice.range(0.08, 0.24)
  shapes.at(at).color('#1b1d2b')
  shapes.rod([-0.09, 0, stride], [-0.07, 0.86 * tall, 0], 0.075)
  shapes.rod([0.09, 0, -stride], [0.07, 0.86 * tall, 0], 0.075)
  shapes.color(dice.pick(CLOTHES)).post(0, 0, 0.72 * tall, 1.46 * tall, 0.22, 0.15, 6, true)
  shapes
    .color(dice.pick(['#e8b796', '#b87d5a', '#f0c9a8', '#8a5a40']))
    .ball(0, 1.62 * tall, 0, 0.125, 1.15, 6, 4)
  if (!dice.chance(0.45)) return
  shapes.color('#b9bcc8').rod([0.18, 1.1, 0.05], [0.12, 2.15, 0], 0.015, 3)
  shapes.color(dice.pick(UMBRELLAS), 0.25).post(0.12, 0, 1.92, 2.2, 0.62, 0.03, 8, false)
}

function vending(s: number, side: Side, dice: Dice, { shapes, light }: Kit) {
  const count = dice.whole(1, 3)
  const colors = ['#e8f4ff', '#ff5a68', '#5ab8ff', '#fff2d8']
  for (let i = 0; i < count; i++) {
    const at = standing(s + i * 1.25, side * 13.75, KERB, (-side * Math.PI) / 2)
    const color = dice.pick(colors)
    shapes.at(at).color(color, 0, 0.7).box(-0.52, 0.52, 0, 1.9, -0.4, 0.36)
    shapes.color(color, 1.2).box(-0.46, 0.46, 0.85, 1.8, 0.36, 0.39, { back: false })
    for (let row = 0; row < 3; row++)
      for (let k = 0; k < 6; k++) {
        const x = -0.4 + k * 0.14
        shapes.color(dice.pick(['#ff3b4e', '#2f8bff', '#ffb524', '#2fbf7a', '#7a3fd0']), 1)
        shapes.quad([x, 0.95 + row * 0.28, 0.4], [0.09, 0, 0], [0, 0.19, 0])
      }
    light.add(side, s + i * 1.25, 1.2, new Color(color), 0.45, 2.6)
  }
}

function busStop(s: number, side: Side, dice: Dice, { shapes, signs, light }: Kit) {
  const at = standing(s, side * 10.7, KERB)
  const [near, far] = side < 0 ? [1, -1] : [-1, 1]
  shapes.at(at).color(STEEL)
  for (const z of [-2.2, 2.2])
    for (const x of [near * 0.6, far * 0.7])
      shapes.box(x - 0.04, x + 0.04, 0, 2.5, z - 0.04, z + 0.04)
  shapes.box(-1.05, 1.05, 2.5, 2.62, -2.5, 2.6)
  shapes.color('#dff2ff', 3).box(-0.8, 0.8, 2.47, 2.5, -2.2, 2.2)
  shapes.color('#6b5a50').box(Math.min(0, far * 0.6), Math.max(0, far * 0.6), 0.42, 0.5, -1.6, 1.4)
  // The end wall shows a poster to the traffic
  shapes.color('#10131c').box(-0.72, 0.72, 0.25, 2.3, 2.22, 2.36)
  const quarter = quarterAt(s)
  signs.screen(
    at,
    [-0.62, 0.35, 2.38, 1.24, 1.85],
    'picture',
    { sheet: 'drawings', name: dice.pick(quarter.drawings) },
    dice.pick(quarter.neon),
    {
      power: 0.85,
      phase: dice.next(),
    },
  )
  light.add(side, s, 1.6, new Color('#cfe6ff'), 0.6, 4)
}

function trafficLight(s: number, side: Side, { shapes, glows }: Kit) {
  const at = standing(s, side * 9.9, KERB)
  shapes.at(at).color(STEEL).post(0, 0, 0, 6.4, 0.12, 0.09, 6)
  const out = side
  const box = (x: number, y: number, w: number, h: number) =>
    shapes.box(x - w / 2, x + w / 2, y - h / 2, y + h / 2, -0.12, 0.12)
  shapes.color('#0c0e14')
  box(out * 0.5, 5.2, 0.5, 1.45)
  const lens = within(at, out * 0.5, 4.75, 0.2)
  shapes.at(lens).color('#22ff9a', 7).ball(0, 0, 0, 0.17, 1, 8, 4)
  glows.add(lens.origin, '#22ff9a', 1.6, 0.6, { soft: 0.6 })
  shapes.at(at).color('#5a1018')
  shapes.ball(out * 0.5, 5.65, 0.1, 0.16, 1, 8, 4)
  shapes.color('#5a3a10').ball(out * 0.5, 5.2, 0.1, 0.16, 1, 8, 4)
  // Blue boards point into the side street
  shapes
    .color('#1b4fc4', 0.35)
    .box(Math.min(0, out * 3.4), Math.max(0, out * 3.4), 5.95, 6.75, -0.05, 0.05)
  shapes.color('#f4f8ff', 0.8)
  const [a, b] = [out * 0.8, out * 2.7]
  shapes.box(Math.min(a, b), Math.max(a, b), 6.3, 6.4, 0.05, 0.07)
  shapes.quad([b, 6.12, 0.08], [out > 0 ? 0.35 : -0.35, 0.23, 0], [out > 0 ? -0.35 : 0.35, 0.23, 0])
}

/** White clouds from a grating beside the road. */
function steam(point: Vector3, dice: Dice, { glows }: Kit) {
  for (let i = 0; i < 9; i++)
    glows.add(point, '#cfc4ff', 2.6 + i * 0.12, 0.17, {
      blink: 'steam',
      phase: i / 9 + dice.next() * 0.08,
      soft: 1,
    })
}

const RED = new Color('#ff5a30')

/** A rope of warm bulbs from house to house, with paper lanterns at both ends. */
function garland(s: number, dice: Dice, { shapes, glows, light }: Kit) {
  const left = standing(s, -14.6, 10.8)
  const right = standing(s + dice.range(-3, 3), 14.6, 10.8)
  const point = new Vector3()
  const count = 20
  for (let i = 0; i <= count; i++) {
    const t = i / count
    point.lerpVectors(left.origin, right.origin, t)
    point.y -= 4 * t * (1 - t) * 1.6
    if (i) glows.add(point, '#ffc56e', 0.34, 2.1, { blink: 'twinkle', phase: i * 0.37 + s })
  }
  const rope: Place = { ...left, height: 10 }
  shapes.at(rope).color('#0d0d14')
  const across = right.origin.clone().sub(left.origin)
  const local = (t: number) => {
    const p = across.clone().multiplyScalar(t)
    p.y -= 4 * t * (1 - t) * 1.6
    return [p.dot(left.x), p.y + 0.1, p.dot(left.z)] as const
  }
  for (let i = 0; i < 8; i++) shapes.rod(local(i / 8), local((i + 1) / 8), 0.02, 3)
  for (const side of SIDES) {
    for (const x of [10.4, 12.6]) {
      const at = standing(s + 4, side * x, 6.2)
      shapes.at(at).color('#ff3416', 0.9).ball(0, 0, 0, 0.42, 1.15, 10, 6)
      shapes.color('#ff8a3a', 1.6).post(0, 0, -0.12, 0.12, 0.43, 0.43, 10, false)
      shapes.color('#2a0d08').box(-0.2, 0.2, 0.44, 0.54, -0.2, 0.2)
      shapes.box(-0.16, 0.16, -0.55, -0.45, -0.16, 0.16)
      shapes.rod([0, 0.5, 0], [0, 4, 0], 0.015, 3)
      glows.add(at.origin, '#ff4a20', 2.6, 0.5, { soft: 1 })
    }
    light.add(side, s + 4, 5, RED, 0.3, 6)
  }
}
