import { FINISH, START, ZONES } from '../track'

/** The notes of the music: chords, patterns and what plays where. Written for this game. */

const TEMPO = 106
/** Seconds. */
export const BEAT = 60 / TEMPO
export const BAR = BEAT * 4
export const STEP = BEAT / 4

/** Frequency of a MIDI note number: 60 is the middle C. */
export const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12)

export interface Chord {
  bass: number
  pad: readonly [number, number, number, number]
  /** Notes for the arpeggio, from low to high. */
  notes: readonly number[]
}

// The pads hardly move; the bass below them makes the harmony
const F: Chord = { bass: 41, pad: [57, 60, 64, 67], notes: [69, 72, 76, 79, 84] }
const G: Chord = { bass: 43, pad: [59, 62, 64, 67], notes: [67, 71, 74, 79, 83] }
const Em: Chord = { bass: 40, pad: [59, 62, 64, 67], notes: [67, 71, 76, 79, 83] }
const Am: Chord = { bass: 45, pad: [57, 60, 64, 67], notes: [69, 72, 76, 81, 84] }
const C: Chord = { bass: 36, pad: [60, 62, 64, 67], notes: [67, 72, 74, 79, 84] }
const Dm: Chord = { bass: 38, pad: [57, 60, 64, 65], notes: [69, 72, 74, 77, 81] }
const CoverE: Chord = { ...C, bass: 40 }
const Gsus: Chord = { bass: 43, pad: [55, 60, 62, 65], notes: [67, 72, 74, 77, 79] }

const SUNSET = [F, G, Em, Am, F, G, C, CoverE] as const
const BRIDGE = [Am, F, C, G, Am, F, Dm, Gsus] as const
/** The start lights are waiting for something. */
export const WAITING = [Gsus] as const
export const CALM = [F, C, Am, G, F, C, Dm, Gsus] as const
/** Two chords in the first bar lead home. */
export const ENDING = [F, G] as const
export const HOME = C

/** What a melody plays in one bar: [step, note, steps]. */
export type Phrase = readonly (readonly [step: number, note: number, steps: number])[]

/** The melody of the city, over the chords of the sunset. */
const NEON: readonly Phrase[] = [
  [
    [0, 76, 7],
    [8, 74, 3],
    [12, 72, 3],
  ],
  [
    [0, 74, 10],
    [12, 71, 3],
  ],
  [
    [0, 71, 6],
    [8, 67, 3],
    [12, 71, 3],
  ],
  [[0, 72, 13]],
  [
    [0, 76, 7],
    [8, 77, 3],
    [12, 76, 3],
  ],
  [
    [0, 74, 7],
    [8, 79, 7],
  ],
  [
    [0, 76, 10],
    [12, 74, 3],
  ],
  [[0, 72, 12]],
]

/** Steps of a bar (16) that a drum plays, with how hard. */
type Beats = Readonly<Record<number, number>>
const every = (steps: readonly number[], level = 1): Beats =>
  Object.fromEntries(steps.map((step) => [step, level]))

export interface Scene {
  chords: readonly Chord[]
  melody?: readonly Phrase[]
  kick: Beats
  snare: Beats
  hat: Beats
  openHat: Beats
  /** Half steps above the root for every step of the bass; it rests on the others. */
  bass: Readonly<Record<number, number>>
  /** 0 soft and dark to 1 bright. */
  energy: number
}

const EIGHTHS = [0, 2, 4, 6, 8, 10, 12, 14]
const FOUR = every([0, 4, 8, 12])

export const COAST: Scene = {
  chords: SUNSET,
  kick: FOUR,
  snare: every([4, 12], 0.4),
  hat: every([2, 6, 10, 14], 0.7),
  openHat: {},
  bass: every(EIGHTHS, 0),
  energy: 0.4,
}
/** Hardly any drums: the breath before the bridge. */
export const TUNNEL: Scene = {
  chords: BRIDGE,
  kick: every([0], 0.7),
  snare: {},
  hat: every(EIGHTHS, 0.45),
  openHat: {},
  bass: every([0, 6, 8, 14], 0),
  energy: 0.3,
}
const SPAN: Scene = {
  chords: BRIDGE,
  kick: FOUR,
  snare: every([4, 12], 0.85),
  hat: { ...every(EIGHTHS, 0.5), ...every([3, 7, 11, 15], 0.25) },
  openHat: every([2, 10], 0.5),
  bass: { ...every([0, 3, 6, 8, 11], 0), ...every([4, 12, 14], 12) },
  energy: 0.7,
}
const CITY: Scene = {
  chords: SUNSET,
  melody: NEON,
  kick: { ...FOUR, 14: 0.5 },
  snare: every([4, 12]),
  hat: { ...every(EIGHTHS, 0.6), ...every([1, 3, 5, 7, 9, 11, 13, 15], 0.3) },
  openHat: every([2, 6, 10, 14], 0.6),
  bass: { ...every([0, 2, 6, 8, 10], 0), ...every([3, 4, 11, 12, 14], 12) },
  energy: 1,
}

const at = (s: number) => (s - START) / (FINISH - START)

/** What plays where on the road; `progress` 0 to 1. */
export function sceneAt(progress: number): Scene {
  if (progress < at(ZONES.tunnel[0])) return COAST
  if (progress < at(ZONES.tunnel[1])) return TUNNEL
  return progress < at(ZONES.city[0]) ? SPAN : CITY
}

/** Orders of the arpeggio's notes, one for every step; -1 is a rest. */
export const ARPEGGIOS = [
  [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1],
  [0, 2, 1, 3, 2, 4, 3, 2, 0, 2, 1, 3, 2, 4, 3, 1],
  [0, -1, 2, 3, -1, 4, 2, -1, 1, -1, 3, 4, -1, 3, 2, 1],
  [4, 2, 3, 1, 2, 0, 1, 2, 4, 2, 3, 1, 2, 0, 1, 3],
] as const
export const CALM_ARPEGGIOS = [
  [0, -1, -1, -1, 2, -1, -1, -1, 3, -1, -1, -1, 4, -1, -1, -1],
  [0, -1, 2, -1, -1, -1, 4, -1, -1, -1, 3, -1, -1, -1, 1, -1],
  [-1, -1, 1, -1, 3, -1, -1, -1, -1, -1, 4, -1, 2, -1, -1, -1],
] as const

/** Half steps between the keys of one race and the next, so that it doesn't get boring. */
export const KEYS = [0, 2, -2, 3] as const
