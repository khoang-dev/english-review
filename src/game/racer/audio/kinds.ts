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
    hiss: 0.8,
    tones: [
      [115, 6, 1.2],
      [430, 5, 1.6],
    ],
    dark: 620,
    bright: 2300,
    howl: 0.05,
    sub: 0.5,
    drive: 1.7,
    level: 1,
  },
  /** V8 with a flat crankshaft: raspy, revs high. */
  supercar: {
    like: { top: 520, growl: 0.45, gears: 7 },
    beat: [1, 0.45, 0.86, 0.36, 0.95, 0.5, 0.8, 0.4],
    swing: [0, 0.05, -0.02, -0.05, 0.02, 0.04, 0, -0.04],
    pulse: 0.5,
    hiss: 1.1,
    tones: [
      [170, 5, 0.9],
      [1150, 4, 1],
    ],
    dark: 900,
    bright: 3800,
    howl: 0.07,
    sub: 0.5,
    drive: 1.6,
    level: 0.72,
  },
  /** Straight six: silky. */
  convertible: {
    like: { top: 450, growl: 0.35, gears: 6 },
    beat: [1, 0.52, 0.8, 0.95, 0.46, 0.74],
    swing: [0, 0.03, 0.02, 0, -0.03, -0.02],
    pulse: 0.6,
    hiss: 0.8,
    tones: [
      [140, 5, 0.9],
      [560, 3, 1.2],
    ],
    dark: 700,
    bright: 2300,
    howl: 0.08,
    sub: 0.5,
    drive: 1.1,
    level: 0.86,
  },
  /** Big diesel: heavy, with a knock in every stroke. */
  offroader: {
    like: { top: 290, growl: 0.7, gears: 5 },
    beat: [1, 0.66, 0.88, 0.72, 1, 0.6],
    swing: [0, 0.04, -0.02, 0.05, 0, -0.04],
    pulse: 0.4,
    hiss: 1,
    tones: [
      [92, 7, 1.4],
      [1700, 6, 1.8],
    ],
    dark: 760,
    bright: 2400,
    howl: 0.03,
    sub: 0.6,
    drive: 1.3,
    level: 1.25,
  },
  /** V10 of a racing car: screams. */
  formula: {
    like: { top: 780, growl: 0.55, gears: 8 },
    beat: [1, 0.5, 0.9, 0.42, 1, 0.56, 0.86, 0.46, 0.96, 0.52],
    swing: [0, 0.05, -0.02, -0.05, 0.02, 0.03, 0.04, -0.03, -0.04, 0.02],
    pulse: 0.46,
    hiss: 0.95,
    tones: [
      [300, 5, 0.8],
      [1500, 5, 0.9],
    ],
    dark: 1500,
    bright: 4400,
    howl: 0.12,
    sub: 0.55,
    drive: 1.7,
    level: 0.56,
  },
  /** Small air-cooled boxer engine in the back: putters. */
  camper: {
    like: { top: 240, growl: 0.6, gears: 4 },
    beat: [1, 0.46, 0.82, 0.4],
    swing: [0, 0.12, 0.02, -0.08],
    pulse: 0.2,
    hiss: 0.8,
    tones: [
      [330, 8, 2.2],
      [1050, 7, 3],
    ],
    dark: 1000,
    bright: 2000,
    howl: 0.03,
    sub: 0.2,
    drive: 0.9,
    level: 1.15,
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
