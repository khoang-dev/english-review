import { roadHeight, ZONES } from '../../track'

/** Measures that all parts of the bridge share; heights are above the sea. */

export const [BRIDGE_FROM, BRIDGE_TO] = ZONES.bridge
/** The towers stand in the middle between two pairs of lamps. */
export const TOWERS = [2384, 2960] as const
export const MIDDLE = (TOWERS[0] + TOWERS[1]) / 2
/** Where the cables go over the blocks at both ends and down into the ground. */
export const ANCHORS = [2100, 3244] as const
/** The cables hang above the edges of the deck. */
export const CABLE_X = 12
export const HANGER_GAP = 8
/** Edge of the deck. */
export const DECK_X = 11.4

export const VERMILION = '#bd4629'
export const PALE = '#c9bdb0'

const [LEFT, RIGHT] = TOWERS
const SPAN = (RIGHT - LEFT) / 2
export const TOWER_TOP = roadHeight(LEFT) + 94
const SADDLE = TOWER_TOP - 1.2
const LOWEST = roadHeight(MIDDLE) + 4.6
const BLOCK_TOP = 13.5

/** Height of the main cables: parabolas from tower to tower and down to the blocks. */
export function cableAt(s: number): number {
  if (s >= LEFT && s <= RIGHT) return LOWEST + (SADDLE - LOWEST) * ((s - MIDDLE) / SPAN) ** 2
  const [tower, block] = s < LEFT ? [LEFT, ANCHORS[0]] : [RIGHT, ANCHORS[1]]
  const t = (s - block) / (tower - block)
  const low = roadHeight(block) + BLOCK_TOP
  // The same pull as in the middle makes a flatter curve over the shorter side
  const sag = (SADDLE - LOWEST) * ((tower - block) / (SPAN * 2)) ** 2 * 4
  return low + (SADDLE - low) * t - sag * t * (1 - t)
}

/** All hangers: every 8 m where the cable is above the deck and no tower is in the way. */
export function hangerStations(): number[] {
  const list: number[] = []
  for (let s = ANCHORS[0] + 12; s < ANCHORS[1] - 8; s += HANGER_GAP)
    if (TOWERS.every((tower) => Math.abs(s - tower) > 6)) list.push(s)
  return list
}
