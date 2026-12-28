import { Color, Matrix4, SphereGeometry, Vector3 } from 'three'
import { between, random, Sketch } from './kit'
import type { Random } from './kit'
import { standAt } from './land'
import { CHURCH, HOUSES } from './plan'
import type { House } from './plan'
import { archway, box, paint, post } from './shapes'

const WALLS = [
  '#f6ecd8',
  '#e9c892',
  '#e5a27c',
  '#f3dcb8',
  '#d98a6a',
  '#efc27a',
  '#f4e4cc',
  '#e3b0a0',
  '#cf9a5c',
]
const TILES = ['#b5583a', '#a84e34', '#c26a45', '#b9603f']
const SHUTTERS = ['#3f6f6a', '#4d7c9a', '#5d7a4a', '#8a4a35', '#36566e']
const LIT = '#ffa347'

const at = (x: number, y: number, z: number) => new Vector3(x, y, z)

/** Rows of tiles running down a roof between its ridge and its lower edge. */
function slope(sketch: Sketch, chance: Random, corners: Vector3[], tile: Color, rows: number) {
  const [a, b, c, d] = corners as [Vector3, Vector3, Vector3, Vector3]
  const light = new Color()
  const dark = new Color()
  for (let i = 0; i < rows; i++) {
    const [t, u] = [i / rows, (i + 1) / rows]
    light.copy(tile).multiplyScalar(between(chance, 0.72, 1.2) * (i % 2 ? 0.86 : 1.08))
    dark.copy(light).multiplyScalar(0.72)
    sketch.quad(
      [a.clone().lerp(b, t), a.clone().lerp(b, u), d.clone().lerp(c, u), d.clone().lerp(c, t)],
      [dark, dark, light, light],
    )
  }
}

function roof(
  sketch: Sketch,
  chance: Random,
  house: Pick<House, 'width' | 'depth' | 'height' | 'roof'>,
  tile: Color,
) {
  const { width, depth, height } = house
  const over = 0.45
  const [w, d] = [width / 2 + over, depth / 2 + over]
  const rise = depth * 0.24
  const inset = house.roof === 'hip' ? Math.min(w * 0.75, d) : 0
  const base = height - 0.12
  const [left, right] = [at(-w + inset, base + rise, 0), at(w - inset, base + rise, 0)]
  const rows = Math.max(6, Math.round(width * 1.3))
  slope(sketch, chance, [at(-w, base, d), at(w, base, d), right, left], tile, rows)
  slope(sketch, chance, [at(w, base, -d), at(-w, base, -d), left, right], tile, rows)
  if (inset) {
    slope(sketch, chance, [at(w, base, d), at(w, base, -d), right, right], tile, 5)
    slope(sketch, chance, [at(-w, base, -d), at(-w, base, d), left, left], tile, 5)
  }
  // Eaves
  const eave = paint('#8d6a50')
  sketch.quad([at(-w, base, -d), at(w, base, -d), at(w, base, d), at(-w, base, d)], eave)
  box(sketch, [0, base + rise - 0.06, 0], [2 * (w - inset), 0.16, 0.3], tile)
}

/** A window with its frame, shutters and sill, looking towards +z. */
function opening(sketch: Sketch, x: number, y: number, z: number, lit: boolean, shutter: Color) {
  const pane = lit ? paint(LIT) : paint('#33475c')
  sketch.quad(
    [at(x - 0.42, y, z), at(x + 0.42, y, z), at(x + 0.42, y + 1.3, z), at(x - 0.42, y + 1.3, z)],
    pane,
    lit ? 1.6 : 0,
    lit ? 0.2 : 1,
  )
  const dark = shutter.clone().multiplyScalar(0.7)
  for (const side of [-1, 1]) {
    // Folded back, not quite against the wall
    const [near, far] = side > 0 ? [x + 0.45, x + 0.95] : [x - 0.95, x - 0.45]
    const [lift, rest] = side > 0 ? [z + 0.02, z + 0.1] : [z + 0.1, z + 0.02]
    const corners = [
      at(near, y, lift),
      at(far, y, rest),
      at(far, y + 1.3, rest),
      at(near, y + 1.3, lift),
    ]
    sketch.quad(corners, side > 0 ? [dark, shutter, shutter, dark] : [shutter, dark, dark, shutter])
  }
  const sill = paint('#efe3cf')
  const [l, r, front] = [x - 0.62, x + 0.62, z + 0.16]
  sketch.quad([at(l, y, front), at(r, y, front), at(r, y, z), at(l, y, z)], sill)
  sketch.quad(
    [at(l, y - 0.13, front), at(r, y - 0.13, front), at(r, y, front), at(l, y, front)],
    sill,
  )
}

function build(sketch: Sketch, house: House, chance: Random) {
  const { s, x, width, depth, height, villa } = house
  const pick = (names: string[]) => paint(names[Math.floor(chance() * names.length)]!)
  const wall = pick(villa ? ['#f7f0e4', '#f5ead6', '#f3dfc6'] : WALLS)
  const shutter = pick(SHUTTERS)
  const tile = pick(TILES)
  // The front looks at the sea; the hill falls towards it, so the walls go on below
  standAt(s, x, -Math.PI / 2 + house.yaw, 1, 0, sketch.matrix)
  const base = -3.4
  box(sketch, [0, base, 0], [width, height - base, depth], wall)
  box(sketch, [0, base, 0], [width + 0.16, 3.7, depth + 0.16], paint('#b9a68c'))
  if (house.roof === 'flat') {
    box(sketch, [0, height, 0], [width + 0.3, 0.28, depth + 0.3], paint('#e6d6bc'))
    box(sketch, [0, height + 0.02, 0], [width - 0.4, 0.3, depth - 0.4], paint('#b08a6a'))
    if (chance() < 0.6) {
      const small = between(chance, 2.4, 3.6)
      box(sketch, [width * 0.2, height, -depth * 0.12], [small, 2.4, small], wall)
      box(sketch, [width * 0.2, height + 2.4, -depth * 0.12], [small + 0.4, 0.2, small + 0.4], tile)
    }
  } else {
    const rise = depth * 0.24
    if (house.roof === 'gable')
      for (const side of [-1, 1]) {
        const w = (side * width) / 2
        const z = (side * depth) / 2
        const top = at(w, height + rise - 0.1, 0)
        sketch.quad([at(w, height - 0.1, z), at(w, height - 0.1, -z), top, top], wall)
      }
    roof(sketch, chance, house, tile)
  }
  if (height > 5.6) box(sketch, [0, 3.35, 0], [width + 0.14, 0.2, depth + 0.14], paint('#f3e6cf'))
  const cx = width * between(chance, -0.32, 0.32)
  box(sketch, [cx, height, -depth * 0.2], [0.7, 2.1, 0.6], wall)
  box(sketch, [cx, height + 2.1, -depth * 0.2], [0.9, 0.18, 0.8], tile)

  const floors = height > 5.6 ? 2 : 1
  const columns = Math.max(2, Math.floor(width / 2.7))
  const front = depth / 2 + 0.03
  const door = Math.floor(chance() * columns)
  for (let floor = 0; floor < floors; floor++) {
    for (let i = 0; i < columns; i++) {
      const wx = ((i + 0.5) / columns - 0.5) * width * 0.92
      const y = 1 + floor * 2.9
      const lit = chance() < 0.58
      if (floor === 0 && villa) {
        archway(
          sketch,
          [wx, 0.32, front],
          width / columns - 0.75,
          2.6,
          paint(lit ? LIT : '#4a3a30'),
          lit ? 1.3 : 0,
        )
      } else if (floor === 0 && i === door) {
        archway(sketch, [wx, 0.3, front], 1.15, 2.35, shutter)
      } else opening(sketch, wx, y, front, lit, shutter)
    }
  }
  // The side that a driver sees first looks back down the road
  sketch.matrix.multiply(TURN)
  for (let floor = 0; floor < floors; floor++)
    for (const wz of [-depth * 0.22, depth * 0.22])
      opening(sketch, wz, 1 + floor * 2.9, width / 2 + 0.03, chance() < 0.5, shutter)
  sketch.matrix.multiply(BACK)

  if (floors > 1 && chance() < 0.7) {
    // A balcony with flowers
    const bx = ((door + 0.5) / columns - 0.5) * width * 0.92
    box(sketch, [bx, 3.25, front + 0.5], [2.4, 0.16, 1.1], paint('#d8c7ad'))
    box(sketch, [bx, 4.2, front + 1], [2.4, 0.07, 0.07], paint('#3a3430'))
    for (let i = 0; i < 7; i++)
      box(sketch, [bx - 1.15 + i * 0.383, 3.4, front + 1], [0.045, 0.82, 0.045], paint('#3a3430'))
    box(
      sketch,
      [bx, 3.42, front + 1.12],
      [1.9, 0.34, 0.24],
      paint(chance() < 0.5 ? '#d43a72' : '#d8502c'),
    )
  }
  if (villa) terrace(sketch, house, chance)
}

/** Paved terrace of a villa: balustrade, pergola with vines, pool. */
function terrace(sketch: Sketch, { width, depth }: House, chance: Random) {
  const front = depth / 2
  const deep = 6.5
  box(sketch, [0, -3.6, front + deep / 2], [width + 3, 3.9, deep], paint('#cdb594'))
  box(sketch, [0, 0.3, front + deep / 2], [width + 3.2, 0.12, deep + 0.2], paint('#e0cbab'))
  for (let i = 0; i <= 14; i++)
    post(
      sketch,
      [(i / 14 - 0.5) * (width + 2.8), 0.4, front + deep - 0.15],
      0.09,
      0.7,
      paint('#efe4d0'),
      0.07,
      5,
    )
  box(sketch, [0, 1.08, front + deep - 0.15], [width + 3, 0.12, 0.26], paint('#f2e8d6'))
  const px = width * 0.22 * (chance() < 0.5 ? -1 : 1)
  for (const [dx, dz] of [
    [-2.2, 0.8],
    [2.2, 0.8],
    [-2.2, 3.6],
    [2.2, 3.6],
  ] as const)
    post(sketch, [px + dx, 0.4, front + dz], 0.14, 2.5, paint('#f1e6d2'), 0.12, 6)
  for (let i = 0; i < 6; i++)
    box(sketch, [px - 2.4 + i * 0.96, 2.9, front + 2.2], [0.13, 0.14, 3.6], paint('#7a583c'))
  box(sketch, [px, 3.04, front + 2.2], [5, 0.22, 3.3], paint('#4d6b2c'))
  box(sketch, [-px, 0.42, front + 3.3], [4.6, 0.05, 2.5], paint('#3fc4c8'), 0.55, 1)
}

function church(sketch: Sketch, chance: Random) {
  standAt(CHURCH.s, CHURCH.x, -Math.PI / 2, 1, 0, sketch.matrix)
  const wall = paint('#f6eddc')
  const trim = paint('#d9b98f')
  const tile = paint('#b5583a')
  // The square in front
  box(sketch, [0, -4, 10], [24, 4.3, 9], paint('#c9b18f'))
  box(sketch, [0, 0.3, 14.3], [24, 0.8, 0.4], paint('#dcc7a6'))
  const nave = { width: 15.4, depth: 10, height: 9, roof: 'gable' } as const
  box(sketch, [0, -4, -1.5], [10, 13, 15], wall)
  // Its ridge runs away from the sea: build the roof turned by a quarter
  const straight = sketch.matrix.clone()
  sketch.matrix.multiply(new Matrix4().makeTranslation(0, 0, -1.5)).multiply(TURN)
  roof(sketch, chance, nave, tile)
  sketch.matrix.copy(straight)
  // Curved front with a round window and a tall door
  const front = 6.05
  box(sketch, [0, 0, front - 0.2], [10.6, 9.6, 0.5], wall)
  archway(sketch, [0, 8.6, front + 0.08], 6.4, 4.2, wall)
  archway(sketch, [0, 8.6, front - 0.44], 6.4, 4.2, wall)
  for (const x of [-4.9, 4.9]) box(sketch, [x, 0, front], [0.6, 9.8, 0.3], trim)
  box(sketch, [0, 6.3, front], [10.8, 0.28, 0.4], trim)
  archway(sketch, [0, 0.3, front + 0.1], 2.4, 4.4, paint('#5a3a26'))
  archway(sketch, [0, 7.3, front + 0.12], 1.7, 1.8, paint(LIT), 1.8, 0.2)
  // Dome of glazed tiles
  post(sketch, [0, 8.6, -5], 3.7, 2.6, wall, 3.7, 12)
  const dome = new SphereGeometry(3.7, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2)
  const [green, gold] = [paint('#2f7f78'), paint('#d9a93a')]
  sketch.add(
    dome.scale(1, 0.95, 1).translate(0, 11.2, -5),
    (point, _, out) =>
      out.copy(
        Math.round((point.y - 11.2) * 2.2 + Math.atan2(point.z + 5, point.x) * 2.55) % 3
          ? green
          : gold,
      ),
    0,
    0.6,
  )
  post(sketch, [0, 14.6, -5], 0.5, 1.3, wall, 0.4, 8)
  // Bell tower
  const [tx, tz] = [8.2, 1.4]
  box(sketch, [tx, -4, tz], [4.4, 21.5, 4.4], wall)
  for (const y of [6.4, 11.8, 17.4]) box(sketch, [tx, y, tz], [4.9, 0.35, 4.9], trim)
  box(sketch, [tx, 17.7, tz], [3.7, 3.3, 3.7], wall)
  post(sketch, [tx, 21, tz], 2.9, 3.4, paint('#2f7f78'), 0.05, 4)
  post(sketch, [tx, 24.2, tz], 0.06, 1.8, paint('#d9a93a'), 0.06, 4)
  box(sketch, [tx, 25.2, tz], [0.9, 0.12, 0.12], paint('#d9a93a'))
  for (const back of [false, true]) {
    const [dx, dz] = back ? [-tz, tx] : [tx, tz]
    if (back) sketch.matrix.multiply(TURN)
    archway(sketch, [dx, 13, dz + 2.24], 1.8, 3.4, paint('#6b4a34'), 0.12)
    archway(sketch, [dx, 18, dz + 1.9], 1.5, 2.7, paint(LIT), 1.5)
    archway(sketch, [dx, 7.6, dz + 2.24], 0.9, 2, paint('#6b4a34'))
  }
  sketch.matrix.multiply(BACK)
}

/** Turns the next shapes so that +z looks back down the road, and back again. */
const TURN = new Matrix4().makeRotationY(Math.PI / 2)
const BACK = new Matrix4().makeRotationY(-Math.PI / 2)

/** The villas, the village and its church, as far as they stand on this part of the road. */
export function sketchHouses(sketch: Sketch, from: number, to: number) {
  const chance = random(7 + from)
  for (const house of HOUSES) if (house.s >= from && house.s < to) build(sketch, house, chance)
  if (CHURCH.s >= from && CHURCH.s < to) church(sketch, chance)
}
