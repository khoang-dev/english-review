import type { EngineSound } from '../types'

/** What makes engines sound different, besides their pitch. */
export interface EngineKind {
  /** A car gets the kind whose numbers are closest to its own. */
  like: { top: number; growl: number; gears: number }
  /** Strength of the cylinders in the order they fire: uneven ones rumble. */
  beat: readonly number[]
  /** How far each cylinder is off the beat, as part of the time between two. */
  swing: readonly number[]
  /** Length of a pulse as part of the time between two: short ones putter, long ones hum. */
  pulse: number
  /** Hiss of the gas in every pulse. */
  hiss: number
  /** What exhaust and body ring along with: frequency, how much in dB, and how sharply. */
  tones: readonly (readonly [hertz: number, decibel: number, q: number])[]
  /** Upper end of the sound with the foot off, and at full throttle. */
  dark: number
  bright: number
  /** The singing part of the sound, louder with the revs. */
  howl: number
  /** An octave below, for weight. */
  sub: number
  /** How hard the sound is pushed at full throttle. */
  drive: number
  level: number
}

export const KINDS = {
  /** V8 with a cross-plane crankshaft: a big, uneven rumble. */
  muscle: {
    like: { top: 330, growl: 1, gears: 5 },
    beat: [1, 0.36, 0.42, 0.95, 0.34, 1, 0.9, 0.4],
    swing: [0, 0.07, -0.05, 0.03, 0, -0.06, 0.05, 0],
    pulse: 0.5,
    hiss: 0.5,
    tones: [
      [115, 6, 1.2],
      [430, 5, 1.6],
    ],
    dark: 480,
    bright: 2300,
    howl: 0.1,
    sub: 0.25,
    drive: 2.2,
    level: 1,
  },
  /** V8 with a flat crankshaft: raspy, revs high. */
  supercar: {
    like: { top: 520, growl: 0.45, gears: 7 },
    beat: [1, 0.72, 0.95, 0.7, 1, 0.76, 0.92, 0.7],
    swing: [0, 0.03, 0, -0.03, 0, 0.02, 0, -0.02],
    pulse: 0.42,
    hiss: 0.45,
    tones: [
      [320, 4, 1],
      [1150, 6, 1.2],
    ],
    dark: 700,
    bright: 4200,
    howl: 0.3,
    sub: 0.15,
    drive: 2,
    level: 1,
  },
  /** Straight six: silky. */
  convertible: {
    like: { top: 450, growl: 0.35, gears: 6 },
    beat: [1, 0.86, 0.93, 0.98, 0.84, 0.92],
    swing: [0, 0, 0.01, 0, 0, -0.01],
    pulse: 0.55,
    hiss: 0.3,
    tones: [
      [210, 5, 0.9],
      [680, 4, 1.4],
    ],
    dark: 560,
    bright: 2600,
    howl: 0.34,
    sub: 0.2,
    drive: 1.4,
    level: 1,
  },
  /** Big diesel: heavy, with a knock in every stroke. */
  offroader: {
    like: { top: 290, growl: 0.7, gears: 5 },
    beat: [1, 0.66, 0.88, 0.72, 1, 0.6],
    swing: [0, 0.04, -0.02, 0.05, 0, -0.04],
    pulse: 0.4,
    hiss: 0.6,
    tones: [
      [92, 7, 1.4],
      [1700, 6, 1.8],
    ],
    dark: 620,
    bright: 2400,
    howl: 0.06,
    sub: 0.4,
    drive: 1.6,
    level: 1,
  },
  /** V10 of a racing car: screams. */
  formula: {
    like: { top: 780, growl: 0.55, gears: 8 },
    beat: [1, 0.88, 0.96, 0.82, 1, 0.9, 0.97, 0.84, 1, 0.86],
    swing: [0, 0.02, 0, -0.03, 0.01, 0, 0.02, 0, -0.02, 0],
    pulse: 0.36,
    hiss: 0.5,
    tones: [
      [760, 5, 0.9],
      [2500, 7, 1.1],
    ],
    dark: 1300,
    bright: 7000,
    howl: 0.42,
    sub: 0.22,
    drive: 2.4,
    level: 1,
  },
  /** Small air-cooled boxer engine in the back: putters. */
  camper: {
    like: { top: 240, growl: 0.6, gears: 4 },
    beat: [1, 0.46, 0.82, 0.4],
    swing: [0, 0.12, 0.02, -0.08],
    pulse: 0.2,
    hiss: 0.35,
    tones: [
      [330, 8, 2.2],
      [1050, 7, 3],
    ],
    dark: 900,
    bright: 2000,
    howl: 0.03,
    sub: 0.08,
    drive: 1.1,
    level: 1,
  },
} satisfies Record<string, EngineKind>

/** The kind of engine that fits the numbers of a car best. */
export function kindOf({ top, growl, gears }: EngineSound): EngineKind {
  const distance = ({ like }: EngineKind) =>
    Math.abs(Math.log2(top / like.top)) +
    Math.abs(growl - like.growl) +
    Math.abs(gears - like.gears) / 6
  return Object.values<EngineKind>(KINDS).reduce((best, kind) =>
    distance(kind) < distance(best) ? kind : best,
  )
}
