import { Color, Matrix4, Vector3 } from 'three'
import type { Material } from 'three'
import type { Detail } from '../../types'
import { Crowd } from './crowd'
import { between, fbm, noise, random, Sketch } from './kit'
import { edgeRoom, groundAt, lipAt, standAt, TERRACES } from './land'
import { addBranch, addLeaves } from './leaves'
import type { Leaves } from './leaves'
import { isTaken } from './plan'

const BARK = new Color('#6b5140')
const RED_BARK = new Color('#8a5f45')
const GREY_BARK = new Color('#7d7264')

/** `fine` is how many of the leaves are drawn: 1 near, about 0.2 far away. */
function cypress(fine: number) {
  const sketch = new Sketch()
  const chance = random(3)
  addBranch(sketch, new Vector3(0, -0.3, 0), new Vector3(0, 1.4, 0), [0.2, 0.16], BARK)
  const look: Leaves = {
    count: Math.round(56 * fine),
    length: 0.95 / fine ** 0.35,
    width: 0.3 / fine ** 0.5,
    dark: '#26402a',
    light: '#6f8c40',
    spice: '#94a04c',
    sway: 0.16,
    upright: 1,
    core: 0,
  }
  const tufts = [
    { x: 0, y: 1.9, z: 0, wide: 0.85, high: 1.5 },
    { x: 0.08, y: 3.7, z: 0.05, wide: 1, high: 2.1 },
    { x: -0.06, y: 6, z: 0, wide: 0.82, high: 2.3 },
    { x: 0, y: 8.2, z: 0.03, wide: 0.5, high: 2.1 },
  ]
  addLeaves(sketch, tufts, look, chance)
  return sketch.geometry()
}

/** The umbrella pine of the Mediterranean: a bare trunk with a wide flat roof. */
function pine(fine: number) {
  const sketch = new Sketch()
  const chance = random(8)
  const fork = new Vector3(0.45, 5.4, 0.2)
  const sides = fine > 0.5 ? 7 : 4
  addBranch(
    sketch,
    new Vector3(0, -0.4, 0),
    new Vector3(0.1, 2.8, 0),
    [0.34, 0.27],
    RED_BARK,
    sides,
  )
  addBranch(sketch, new Vector3(0.1, 2.8, 0), fork, [0.27, 0.22], RED_BARK, sides, [0, 0.05])
  const tufts = [
    { x: 0.4, y: 8.4, z: 0.1, wide: 2.7, high: 1.15 },
    { x: 2.6, y: 7.7, z: 0.8, wide: 1.9, high: 0.9 },
    { x: -1.7, y: 7.8, z: 1.3, wide: 2, high: 0.95 },
    { x: -0.9, y: 7.6, z: -1.9, wide: 2, high: 0.9 },
    { x: 1.4, y: 7.7, z: -1.8, wide: 1.8, high: 0.85 },
  ]
  if (fine > 0.5)
    for (const { x, y, z } of tufts)
      addBranch(sketch, fork, new Vector3(x, y - 0.4, z), [0.15, 0.06], RED_BARK, 4, [0.05, 0.15])
  const look: Leaves = {
    count: Math.round(74 * fine),
    length: 0.66 / fine ** 0.4,
    width: 0.27 / fine ** 0.5,
    dark: '#1f3a22',
    light: '#6f8f3d',
    spice: '#93a04a',
    sway: 0.2,
    upright: 0.5,
    core: 0,
  }
  addLeaves(sketch, tufts, look, chance)
  return sketch.geometry()
}

function olive(fine: number) {
  const sketch = new Sketch()
  const chance = random(14)
  const fork = new Vector3(0.2, 1.3, 0.1)
  addBranch(sketch, new Vector3(0, -0.3, 0), fork, [0.26, 0.17], GREY_BARK, fine > 0.5 ? 6 : 4)
  const tufts = [
    { x: 0.2, y: 3.1, z: 0, wide: 1.35, high: 1.05 },
    { x: 1.15, y: 2.45, z: 0.45, wide: 0.95, high: 0.75 },
    { x: -0.85, y: 2.5, z: 0.6, wide: 1, high: 0.8 },
    { x: 0, y: 2.4, z: -1, wide: 1, high: 0.75 },
  ]
  if (fine > 0.5)
    for (const { x, y, z } of tufts)
      addBranch(sketch, fork, new Vector3(x, y, z), [0.11, 0.05], GREY_BARK, 4)
  const look: Leaves = {
    count: Math.round(38 * fine),
    length: 0.42 / fine ** 0.5,
    width: 0.13 / fine ** 0.6,
    dark: '#4a5b3c',
    light: '#a3ad74',
    spice: '#c3c795',
    sway: 0.13,
    core: 0,
  }
  addLeaves(sketch, tufts, look, chance)
  return sketch.geometry()
}

/** Low, round bushes of the coast. */
function shrub(fine: number) {
  const sketch = new Sketch()
  const look: Leaves = {
    count: Math.round(32 * fine),
    length: 0.34 / fine ** 0.5,
    width: 0.15 / fine ** 0.6,
    dark: '#33431f',
    light: '#8a9645',
    spice: '#c0a24f',
    sway: 0.09,
    upright: 0.4,
    core: 0,
  }
  const tufts = [
    { x: 0, y: 0.45, z: 0, wide: 0.85, high: 0.68 },
    { x: 0.75, y: 0.28, z: 0.3, wide: 0.6, high: 0.45 },
    { x: -0.55, y: 0.25, z: 0.5, wide: 0.58, high: 0.42 },
  ]
  addLeaves(sketch, fine > 0.5 ? tufts : tufts.slice(0, 2), look, random(31))
  return sketch.geometry()
}

/** A piece of a row of vines, 3.5 m long, with its stake. */
function vine(fine: number) {
  const sketch = new Sketch()
  addBranch(sketch, new Vector3(0, 0, 0), new Vector3(0, 1.75, 0), [0.04, 0.04], BARK, 3)
  const look: Leaves = {
    count: fine > 0.4 ? Math.round(26 * fine) : 9,
    length: 0.36 / fine ** 0.5,
    width: 0.26 / fine ** 0.5,
    dark: '#3b5220',
    light: '#8fa63c',
    spice: '#c98a35',
    sway: 0.07,
    core: 0,
  }
  const tufts = [
    { x: 0, y: 1.1, z: -1.15, wide: 0.6, high: 0.5 },
    { x: 0, y: 1.15, z: 0.05, wide: 0.58, high: 0.55 },
    { x: 0, y: 1.05, z: 1.15, wide: 0.6, high: 0.5 },
  ]
  const row = [{ x: 0, y: 1.05, z: 0, wide: 0.46, high: 0.55, long: 1.6 }]
  addLeaves(sketch, fine > 0.4 ? tufts : row, look, random(77))
  return sketch.geometry()
}

/** All trees and bushes of the coast. */
export function createTrees(material: Material, detail: Detail) {
  const chance = random(1234)
  const matrix = new Matrix4()
  const tint = new Color()
  const wide = new Matrix4()
  const plant = (crowd: Crowd, s: number, x: number, size: number, sink = 0.1, turn = 6.28) => {
    standAt(s, x, chance() * turn, size, sink, matrix)
    matrix.multiply(wide.makeScale(1, between(chance, 0.86, 1.18), 1))
    const light = between(chance, 0.78, 1.18)
    tint.setRGB(light * between(chance, 0.9, 1.2), light, light * between(chance, 0.8, 1.05))
    crowd.add(s, matrix, tint)
  }
  const cypresses = new Crowd()
  const pines = new Crowd()
  const olives = new Crowd()
  const shrubs = new Crowd()
  const vines = new Crowd()

  // Cypresses: in rows up to the villas, in groups on the hills
  for (const [s, from, to] of [
    [137, 14, 44],
    [246, 26, 62],
    [604, 14, 40],
    [842, 14, 50],
  ] as const)
    for (let x = from; x < to; x += 4.6)
      plant(cypresses, s + noise(x, s) * 0.5, x, between(chance, 0.75, 0.95))
  for (let i = 0; i < 34; i++) {
    const s = between(chance, -330, 1560)
    const x = between(chance, 66, 200)
    for (let k = 0; k < 3; k++)
      plant(
        cypresses,
        s + between(chance, -8, 8),
        x + between(chance, -7, 7),
        between(chance, 0.8, 1.35),
      )
  }
  for (const [s, x] of [
    [700, 58],
    [712, 27],
    [668, 40],
    [640, 19],
    [762, 47],
    [798, 22],
    [575, 27],
  ] as const)
    if (!isTaken(s, x, 1.2)) plant(cypresses, s, x, between(chance, 0.8, 1.05))

  // Umbrella pines on the headlands, above the rock cuts and along the ridge
  for (const [s, x, size] of [
    [-262, -24, 1.1],
    [-236, -40, 1.2],
    [-205, -30, 1],
    [-282, -46, 1.1],
    [-268, 5, 0.9],
    [-180, -37, 0.9],
    [396, -16.5, 0.95],
    [409, -21, 1.1],
    [383, -15, 0.8],
    [448, 19, 0.85],
    [420, 26, 1.1],
    [471, 28, 1],
    [1106, -52, 0.95],
    [1120, -66, 1.1],
    [1134, -47, 0.85],
    [1198, -44, 1],
    [1212, -33, 0.8],
    [1236, 25, 1],
    [1262, 21, 0.85],
    [1291, 24, 1.1],
    [1395, 17, 0.95],
    [1418, 24, 1.15],
    [1446, 18, 0.9],
    [1500, -24, 0.9],
    [1522, -31, 1],
    [1476, 21, 1.05],
    [1506, 29, 1.2],
    [1380, 34, 1],
    [1348, 29, 1.2],
    [905, 28, 1.05],
    [928, 36, 1.2],
    [1003, 40, 1.1],
    [1088, 33, 1],
    [-60, 27, 1.05],
    [-190, 5, 0.9],
    [-196, -9, 1.05],
    [-204, 14, 1.15],
    [-214, -2, 1.2],
    [-188, 21, 0.85],
    [-193, -22, 0.9],
    [-88, 38, 1.2],
    [20, 33, 1],
  ] as const)
    plant(pines, s, x, size, 0.3)
  for (let i = 0; i < 46; i++)
    plant(
      pines,
      between(chance, -380, 1590),
      between(chance, 80, 212),
      between(chance, 0.9, 1.5),
      0.3,
    )

  // Olive groves in rows
  const grove = (from: number, to: number, near: number, far: number) => {
    for (let x = near; x < far; x += 7.5)
      for (let s = from; s < to; s += 7.5) {
        const at = s + between(chance, -1.2, 1.2)
        const side = x + between(chance, -1, 1)
        if (chance() < 0.88 && !isTaken(at, side, 3))
          plant(olives, at, side, between(chance, 0.8, 1.15))
      }
  }
  grove(-190, 40, 45, 95)
  grove(590, 860, 64, 88)
  grove(960, 1130, 30, 72)
  for (let k = 0; k < 8; k++) {
    const x = (TERRACES[k]! + TERRACES[k + 1]!) / 2 + 0.6
    for (let s = 562 + (k % 3) * 4; s < 886; s += between(chance, 9, 17))
      if (!isTaken(s, x, 3.4)) plant(olives, s, x, between(chance, 0.7, 0.95))
  }

  // Vines on the terraces above the start
  for (let k = 1; k < 8; k++)
    for (const x of [TERRACES[k]! + 1.9, TERRACES[k]! + 4.4].slice(0, k < 5 ? 2 : 1))
      for (let s = 112; s < 322; s += 3.5)
        if (!isTaken(s, x, 2)) plant(vines, s, x, between(chance, 0.92, 1.08), 0.05, 0.12)

  // Bushes: dense in hollows, low ones along the edge of the cliff
  const bushes = Math.round(1150 * (0.5 + 0.5 * detail.density))
  for (let i = 0; i < bushes; i++) {
    const s = between(chance, LAND.from, LAND.to)
    const x = 13 + 190 * chance() ** 1.7
    if (fbm(s / 34, x / 27 + 60, 3) < between(chance, -0.18, 0.3) || isTaken(s, x, 1.6)) continue
    if (x < NO_BUSHES.x && s > NO_BUSHES.from && s < NO_BUSHES.to) continue
    plant(shrubs, s, x, between(chance, 0.75, 1.5) * (1 + x / 130), 0.15)
  }
  for (let s = LAND.from; s < LAND.to; s += between(chance, 2.2, 8)) {
    const room = edgeRoom(s)
    if (room < 1.5 || (s > 22 && s < 108)) continue
    const x = lipAt(s) + between(chance, 0.2, Math.min(room, 20)) * chance()
    plant(shrubs, s, x, between(chance, 0.5, 0.95), 0.12)
  }
  // Scattered over the headlands
  for (let i = 0; i < 420 * detail.density; i++) {
    const s =
      i % 3
        ? between(chance, 1070, 1250)
        : between(chance, i % 2 ? -400 : 1490, i % 2 ? -140 : 1596)
    const x = -between(chance, 12.5, 12 + Math.max(1, edgeRoom(s)))
    if (edgeRoom(s) < 6 || isTaken(s, x, 1) || noise(s / 13, x / 13) < -0.05) continue
    plant(shrubs, s, x, between(chance, 0.45, 1.15), 0.12)
  }
  // Some hold on to the cliff itself
  for (let i = 0; i < 260; i++) {
    const s = between(chance, LAND.from, LAND.to)
    const x = lipAt(s) - between(chance, 1, 8)
    if (groundAt(s, x) > 3.5) plant(shrubs, s, x, between(chance, 0.4, 1), 0.2)
  }

  const near = detail.phone ? 0.5 : 1
  const both = (
    crowd: Crowd,
    make: (fine: number) => ReturnType<typeof pine>,
    reach: number,
    far: number,
  ) =>
    crowd.draw(
      { geometry: make(near), material, reach: detail.phone ? reach * 0.45 : reach, shadow: true },
      { geometry: make(0.18), material, reach: detail.phone ? far * 0.55 : far },
    )
  return [
    both(cypresses, cypress, 85, 800),
    both(pines, pine, 100, 850),
    both(olives, olive, 46, 480),
    both(shrubs, shrub, 45, 340),
    both(vines, vine, 36, 260),
  ]
}

const LAND = { from: -400, to: 1590 }
/** The vineyard has no bushes. */
const NO_BUSHES = { from: 108, to: 326, x: 64 }
