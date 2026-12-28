import { between, random } from './kit'

/** Where things stand on the coast, so that no tree grows through a house. */

export interface House {
  s: number
  x: number
  /** Along the road, away from the road, and up to the roof, in metres. */
  width: number
  depth: number
  height: number
  roof: 'gable' | 'hip' | 'flat'
  /** Turned away from facing the sea. */
  yaw: number
  /** Villas have a loggia and a terrace. */
  villa: boolean
}

export const CHURCH = { s: 728, x: 45 }
export const LIGHTHOUSE = { s: 1152, x: -104 }
/** The lookout by the sea at the start. */
export const LOOKOUT = { from: 26, to: 104 }
export const PIER = { s: 226, length: 74 }

const VILLAS = [
  [131, 51, 15, 9],
  [252, 68, 14, 9],
  [208, 38, 11, 8],
  [312, 53, 12, 8],
  [-52, 60, 14, 9],
  [902, 60, 13, 9],
  [1018, 74, 15, 9],
  [1068, 47, 12, 8],
  [1392, 62, 13, 9],
] as const

function village(): House[] {
  const chance = random(404)
  const houses: House[] = []
  const rows = [22, 31.5, 41.5, 52, 63, 75, 88]
  rows.forEach((x, row) => {
    const reach = 118 - row * 9
    let s = 726 - reach + chance() * 14
    while (s < 726 + reach) {
      const width = between(chance, 6.5, 11)
      const empty = Math.abs(s - CHURCH.s) < 17 && x > 33 && x < 60
      if (!empty && chance() < 0.84)
        houses.push({
          s: s + width / 2,
          x: x + between(chance, -1, 1),
          width,
          depth: between(chance, 6.5, 8.5),
          height: between(chance, 4.4, 8.6),
          roof: chance() < 0.55 ? 'gable' : chance() < 0.6 ? 'hip' : 'flat',
          yaw: between(chance, -0.16, 0.16),
          villa: false,
        })
      s += width + (chance() < 0.35 ? between(chance, 5, 12) : between(chance, 0.6, 3))
    }
  })
  return houses
}

export const HOUSES: readonly House[] = [
  ...VILLAS.map(([s, x, width, depth], i) => ({
    s,
    x,
    width,
    depth,
    height: 6.4,
    roof: i % 3 === 1 ? ('gable' as const) : ('hip' as const),
    yaw: 0.12 * ((i % 3) - 1),
    villa: true,
  })),
  ...village(),
]

const AREAS: readonly (readonly [s: number, x: number, along: number, across: number])[] = [
  ...HOUSES.map(({ s, x, width, depth, villa }) => {
    // Room for the terrace in front of a villa
    const extra = villa ? 4 : 0
    return [s, x - extra, width / 2 + 0.8 + extra / 2, depth / 2 + 1 + extra] as const
  }),
  [CHURCH.s, CHURCH.x, 13, 11],
  [LIGHTHOUSE.s, LIGHTHOUSE.x, 16, 14],
  [(LOOKOUT.from + LOOKOUT.to) / 2, -20, (LOOKOUT.to - LOOKOUT.from) / 2, 12],
]

/** Whether something stands within `radius` metres of a place. */
export const isTaken = (s: number, x: number, radius: number) =>
  AREAS.some(
    ([middle, side, along, across]) =>
      Math.abs(s - middle) < along + radius && Math.abs(x - side) < across + radius,
  )
