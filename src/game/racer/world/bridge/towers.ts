import { Mesh } from 'three'
import type { BufferGeometry, MeshStandardMaterial } from 'three'
import { landAt, roadHeight } from '../../track'
import { both, box, dressed, joined, lay, pillar, stepped } from './build'
import type { Glows } from './glow'
import { ANCHORS, CABLE_X, PALE, TOWER_TOP, TOWERS, VERMILION } from './plan'

/**
 * Two towers in the style of the 1930s: legs that step back on their way up, beams with ribs in
 * between, all lit from below. Heights in here count from the road at the tower.
 */

/** Bottom and top of the beams over the road. */
const BEAMS = [
  [17, 24.5],
  [41.5, 47.5],
  [62.5, 67.5],
  [80.5, 85],
] as const
/** Tiers of the legs: height where each begins, width across the road and along it. */
const TIERS = [
  [-2, 5.2, 9],
  [21, 4.7, 8],
  [44.5, 4.2, 7],
  [65, 3.7, 6],
  [83, 3.2, 5],
] as const
const TOP = 91

/** Metres above the floodlights: they stand on the ground and on every beam. */
function flood(y: number): number {
  const lamp = [...BEAMS].reverse().find(([, top]) => y > top - 0.4)
  return lamp ? y - lamp[1] + 0.4 : Math.max(0, y + 1)
}

const steel = { color: VERMILION, rough: 0.5, flood }
const inner = CABLE_X - 2.35

function leg(low: number): BufferGeometry[] {
  const parts: BufferGeometry[] = []
  TIERS.forEach(([from, wide, deep], i) => {
    const to = TIERS[i + 1]?.[0] ?? TOP
    parts.push(pillar(stepped(wide, deep, 0.45, 2), from, to))
    // Broad ribs run up the front and back, a collar sits where the leg steps back
    for (const z of [-1, 1]) {
      parts.push(box(wide * 0.42, to - from - 1.6, 0.5, 0, from, (z * deep) / 2))
      parts.push(box(wide * 0.16, to - from - 0.6, 0.9, 0, from, (z * deep) / 2))
    }
    if (i) parts.push(pillar(stepped(wide + 0.9, deep + 0.9, 0.5, 2), from - 0.9, from + 0.35))
  })
  parts.push(
    pillar(stepped(4, 6, 0.4, 2), TOP - 0.6, TOP + 0.7),
    pillar(stepped(2.6, 4, 0.4, 1), TOP + 0.7, TOP + 2.4),
    pillar(stepped(1.6, 2.6, 0.3, 1), TOP + 2.4, TOP + 3.6),
    pillar(stepped(5.6, 9.6, 0.5, 2), low, -2),
  )
  return parts.map((part) => part.translate(CABLE_X, 0, 0))
}

function beam(low: number, high: number, index: number): BufferGeometry[] {
  const deep = 5 - index * 0.75
  const tall = high - low
  const width = inner * 2 + 1.4
  const parts: BufferGeometry[] = [
    box(width, tall, deep, 0, low),
    box(width, 0.8, deep + 0.9, 0, low + 0.3),
    box(width, 1, deep + 1.1, 0, high - 0.5),
    // The middle rises a little
    box(7, 0.8, deep + 0.4, 0, high + 0.5),
  ]
  const ribs = 9
  for (let i = 0; i < ribs; i++) {
    const x = (i / (ribs - 1) - 0.5) * (width - 3.4)
    parts.push(box(0.55, tall - 1.7, deep + 0.7, x, low + 1.1))
  }
  // Corners step down towards the legs
  for (const [wide, down] of [
    [1.1, 4.4],
    [2.3, 2.9],
    [3.7, 1.5],
  ] as const)
    parts.push(...both(box(wide, down, deep - 0.5, inner + 0.3 - wide / 2, low - down)))
  return parts
}

function tower(s: number): BufferGeometry {
  const road = roadHeight(s)
  const pier = 9 - road
  const steels = [
    ...leg(pier).flatMap(both),
    ...BEAMS.flatMap(([low, high], i) => beam(low, high, i)),
    // One more beam carries the deck
    box(inner * 2 + 1.4, 4, 5, 0, -13),
  ].map((part) => dressed(part, steel))
  const stone = { color: PALE, rough: 0.8, grain: 'concrete', flood: () => 9 } as const
  const piers = [
    pillar(stepped(46, 24, 3, 2), -road - 6, 3.4 - road),
    pillar(stepped(42, 19, 2.4, 2), 3.4 - road, 6 - road),
    ...both(pillar(stepped(10, 15, 1, 2), 6 - road, 9 - road).translate(CABLE_X, 0, 0)),
  ].map((part) => dressed(part, stone))
  return joined([...steels, ...piers].map((part) => lay(part, s, true)))
}

/** The block that holds the cables, and the pillar they run over, on one side of the road. */
function anchor(back: 1 | -1, road: number): BufferGeometry[] {
  const stone = {
    color: PALE,
    rough: 0.8,
    grain: 'concrete',
    flood: (y: number) => Math.max(0, y) * 1.9,
  } as const
  const slab = (wide: number, deep: number, low: number, high: number, z = 0) =>
    dressed(pillar(stepped(wide, deep, 0.5, 2), low, high).translate(14.4, 0, z), stone)
  return [
    slab(9.2, 13, -road - 4, 2.2),
    slab(8, 11, 2.2, 7.5),
    slab(6.8, 9, 7.5, 11.2),
    slab(5.4, 7, 11.2, 13.6),
    slab(3.6, 4.6, 13.6, 15.4),
    slab(10, 22, -road - 4, 1.95, back * 15),
    slab(7, 14, 1.95, 4.6, back * 12),
    // Slots of light, towards the player and towards the road
    ...[-1.1, 0, 1.1].map((x) =>
      dressed(box(0.26, 7.4 - Math.abs(x) * 1.6, 0.12, 14.4 + x, 1.6, 6.55), {
        color: '#ffb468',
        glow: 3,
      }),
    ),
    dressed(box(0.12, 6.2, 0.3, 10.36, 1.4), { color: '#ffb468', glow: 3 }),
  ]
}

export function createTowers(matter: MeshStandardMaterial, glows: Glows): Mesh[] {
  const towers = TOWERS.map((s) => new Mesh(tower(s), matter))
  const blocks = ANCHORS.map((s, i) => {
    const parts = anchor(i ? -1 : 1, roadHeight(s)).flatMap(both)
    return new Mesh(joined(parts.map((part) => lay(part, s, true))), matter)
  })
  const red = { color: '#ff2412', least: 4, blink: 2.4 }
  for (const s of TOWERS)
    for (const side of [-1, 1]) {
      const x = side * CABLE_X
      glows.add(landAt(s, x, TOWER_TOP + 1.4), { ...red, strength: 3.2, size: 4 })
      glows.add(landAt(s, side * (CABLE_X + 2.4), roadHeight(s) + 46), {
        ...red,
        strength: 1.8,
        size: 1.8,
        blink: 0,
      })
      // Floodlights at the feet and on the beams
      glows.add(landAt(s - 5.4, x, roadHeight(s) + 0.6), {
        color: '#ffc27a',
        strength: 0.8,
        size: 3.4,
      })
      for (const [, top] of BEAMS)
        glows.add(landAt(s - 3.4, side * (inner - 1.2), roadHeight(s) + top + 0.7), {
          color: '#ffb765',
          strength: 0.75,
          size: 3,
          least: 2,
        })
    }
  return [...towers, ...blocks]
}
