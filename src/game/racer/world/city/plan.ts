import { GATES } from '../../track'
import { Dice } from './dice'
import type { Shop } from './interiors'
import type { Drawing, Tall, Wide } from './neon'
import { SIDES, STREET } from './place'
import type { Side } from './place'
import type { Colors } from './signs'

/** The town plan: quarters with their own mood, side streets, and the houses between them. */

export type HouseKind =
  'brick' | 'office' | 'deco' | 'flats' | 'pencil' | 'mall' | 'cinema' | 'tower'

export interface Quarter {
  to: number
  houses: readonly HouseKind[]
  floors: readonly [number, number]
  /** Neon in pairs of tubes, and the lit board they go with. */
  neon: readonly Colors[]
  shops: readonly Shop[]
  tall: readonly Tall[]
  wide: readonly Wide[]
  drawings: readonly Drawing[]
}

const PINK = '#ff2f8e'
const ROSE = '#ff6fb0'
const CYAN = '#1fd6ff'
const BLUE = '#2f6bff'
const VIOLET = '#8c4bff'
const AMBER = '#ffa524'
const ORANGE = '#ff6a1f'
const RED = '#ff2a35'
const MINT = '#2dffb0'
const GOLD = '#ffd25a'
const CREAM = '#ffe9c4'
const NAVY = '#10206b'
const WINE = '#6a0f33'

/** From the harbour with its old hotels to the wide boulevard at the finish. */
export const QUARTERS: readonly Quarter[] = [
  {
    to: 3480,
    houses: ['deco', 'deco', 'flats', 'deco', 'office'],
    floors: [4, 7],
    neon: [
      [ROSE, CYAN, NAVY],
      [CYAN, PINK, NAVY],
      [AMBER, PINK, WINE],
      [MINT, ROSE, NAVY],
    ],
    shops: ['coffee', 'fashion', 'bakery', 'music'],
    tall: ['hotel', 'open', 'smile', 'hotel', 'coffee', 'music'],
    wide: ['hotel', 'open', 'coffee', 'music'],
    drawings: ['flamingo', 'palm', 'cocktail', 'heart'],
  },
  {
    to: 3900,
    houses: ['pencil', 'mall', 'pencil', 'office', 'pencil', 'cinema', 'tower', 'flats'],
    floors: [7, 11],
    neon: [
      [PINK, CYAN, VIOLET],
      [CYAN, VIOLET, BLUE],
      [VIOLET, PINK, NAVY],
      [CREAM, CYAN, PINK],
      [CREAM, PINK, BLUE],
      [GOLD, PINK, VIOLET],
    ],
    shops: ['arcade', 'music', 'market', 'arcade', 'fashion'],
    tall: ['arcade', 'music', 'hours', 'dance', 'cinema', 'smile', 'open', 'learn', 'park'],
    wide: ['arcade', 'music', 'hours', 'cinema', 'market'],
    drawings: ['cat', 'record', 'bolt', 'note', 'star', 'arrow'],
  },
  {
    to: 4330,
    houses: ['brick', 'flats', 'brick', 'pencil', 'brick', 'deco', 'brick'],
    floors: [4, 7],
    neon: [
      [AMBER, RED, WINE],
      [CREAM, AMBER, RED],
      [RED, AMBER, CREAM],
      [ORANGE, PINK, WINE],
      [CREAM, RED, ORANGE],
      [CYAN, AMBER, NAVY],
    ],
    shops: ['ramen', 'coffee', 'books', 'bakery', 'ramen', 'market'],
    tall: ['ramen', 'sushi', 'pizza', 'coffee', 'books', 'bakery', 'learn', 'open'],
    wide: ['ramen', 'coffee', 'books', 'bakery', 'learn'],
    drawings: ['bowl', 'cup', 'fish', 'cone', 'cocktail', 'moon'],
  },
  {
    to: 5040,
    houses: ['tower', 'office', 'mall', 'tower', 'cinema', 'office', 'pencil'],
    floors: [8, 13],
    neon: [
      [CREAM, CYAN, BLUE],
      [GOLD, PINK, VIOLET],
      [CYAN, GOLD, NAVY],
      [PINK, CREAM, VIOLET],
      [CREAM, GOLD, PINK],
    ],
    shops: ['fashion', 'books', 'market', 'coffee', 'music'],
    tall: ['learn', 'cinema', 'hotel', 'books', 'music', 'hours', 'dance'],
    wide: ['learn', 'cinema', 'books', 'hotel'],
    drawings: ['crown', 'star', 'heart', 'moon', 'cocktail'],
  },
  {
    to: STREET.to,
    houses: ['office', 'flats', 'brick', 'office', 'tower', 'pencil'],
    floors: [6, 12],
    neon: [
      [CYAN, VIOLET, NAVY],
      [VIOLET, CYAN, NAVY],
      [AMBER, PINK, WINE],
    ],
    shops: ['market', 'coffee', 'books', 'arcade'],
    tall: ['hotel', 'park', 'music', 'open', 'hours'],
    wide: ['hotel', 'market', 'hours'],
    drawings: ['moon', 'cat', 'palm'],
  },
]

export const quarterAt = (s: number) => QUARTERS.find(({ to }) => s < to) ?? QUARTERS.at(-1)!

/** Where the elevated railway crosses the street. */
export const RAILWAY = 3680
/** Stands for the crowd around the finish. */
export const STANDS = { from: 4556, to: 4724 }
/** Ropes with lamps over the street. */
export const GARLANDS = { from: 3936, to: 4282 }

/** Side streets; those at the zebra crossings of the road are open to both sides. */
const GAPS: Record<Side, readonly number[]> = {
  [-1]: [
    3336,
    3430,
    3520,
    3588,
    RAILWAY,
    3736,
    3842,
    3950,
    4040,
    4176,
    4262,
    4386,
    4486,
    4860,
    4980,
    5120,
    5290,
    5470,
  ],
  1: [
    3336,
    3400,
    3588,
    RAILWAY,
    3736,
    3800,
    3896,
    4040,
    4110,
    4176,
    4310,
    4420,
    4486,
    4788,
    4860,
    5050,
    5200,
    5380,
    5560,
  ],
}
/** Half the width of a side street. */
export const GAP = 7

export interface House {
  side: Side
  /** Distances along the road between its side walls. */
  from: number
  to: number
  /** Metres from the middle of the road to its front. */
  out: number
  kind: HouseKind
  floors: number
  quarter: Quarter
  /** Its side wall towards the traffic stands free. */
  corner: boolean
  dice: Dice
}

/** The first houses stand behind the promenade of the harbour. */
const FIRST = 3290

function row(side: Side): House[] {
  const dice = new Dice(side + 77)
  const houses: House[] = []
  let start = FIRST
  let last: HouseKind | undefined
  for (const gap of [...GAPS[side], STREET.to + GAP]) {
    const end = gap - GAP
    let corner = true
    while (start < end - 1) {
      const quarter = quarterAt(start)
      let kind = dice.pick(quarter.houses)
      if (kind === last) kind = dice.pick(quarter.houses)
      last = kind
      const wanted = kind === 'pencil' ? dice.range(9, 13) : dice.range(16, 26)
      const rest = end - start
      const width = rest < wanted * 1.55 ? (rest > 34 ? rest / 2 : rest) : wanted
      houses.push({
        side,
        from: start,
        to: start + width,
        out: corner ? dice.range(14.2, 15) : dice.range(14.4, 17.4),
        kind,
        floors: dice.whole(...quarter.floors) + (kind === 'pencil' ? 2 : 0),
        quarter,
        corner,
        dice: new Dice(dice.next() * 1e6),
      })
      start += width
      corner = false
    }
    start = gap + GAP
  }
  return houses
}

export const planHouses = () => SIDES.flatMap(row)

export const gapsOf = (side: Side) => GAPS[side].filter((s) => s < STREET.to)

/** Weaker signs shortly before a gate, so that its words are read first. */
export const quiet = (s: number) => (GATES.some((gate) => s > gate - 60 && s < gate + 40) ? 0.5 : 1)
