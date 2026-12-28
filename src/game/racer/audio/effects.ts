import { coarse } from './desk'
import type { Desk } from './desk'
import { BELL } from './samples'
import { BEAT, hertz } from './song'

/** Everything that sounds once: start lights, answers, nitro, rivals and the finish. */

/** Bells climb through these notes (C major without half steps), so they fit every chord. */
const LADDER = [67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96]

/** Notes of the fanfares: [beat, MIDI number, length in beats]. */
type Tune = readonly (readonly [beat: number, note: number, beats: number])[]
const WINNER: Tune = [
  [0, 72, 0.45],
  [0.5, 72, 0.45],
  [1, 77, 0.9],
  [2, 74, 0.45],
  [2.5, 74, 0.45],
  [3, 79, 0.9],
  [4, 76, 0.33],
  [4.33, 79, 0.33],
  [4.67, 84, 3],
]
const WINNER_BELOW: Tune = [
  [0, 69, 0.45],
  [0.5, 69, 0.45],
  [1, 72, 0.9],
  [2, 71, 0.45],
  [2.5, 71, 0.45],
  [3, 74, 0.9],
  [4, 72, 0.33],
  [4.33, 76, 0.33],
  [4.67, 79, 3],
]
const PODIUM: Tune = [
  [0, 72, 0.45],
  [0.5, 76, 0.45],
  [1, 79, 0.9],
  [2, 74, 0.9],
  [3, 79, 0.9],
  [4, 84, 2],
  [4, 76, 2],
]
const FRIENDLY: Tune = [
  [0, 67, 0.9],
  [1, 72, 0.9],
  [2, 71, 0.9],
  [3, 74, 0.9],
  [4, 76, 2],
  [4, 72, 2],
]

export class Effects {
  constructor(private readonly desk: Desk) {}

  private bell(note: number, at: number, level: number, pan = 0) {
    const { desk } = this
    const rate = (hertz(note) * desk.tune) / BELL
    desk.hit('bell', desk.effects, { at, level, rate, pan })
    desk.hit('bell', desk.echo, { at, level: level * 0.8, rate })
  }

  private note(note: number, at: number, seconds: number, level: number, cutoff: number) {
    const { desk } = this
    for (const detune of [-6, 6])
      desk.tone(hertz(note) * desk.tune, desk.effects, {
        at,
        seconds,
        level,
        cutoff,
        detune,
        type: 'sawtooth',
        attack: 0.014,
        pan: detune / 20,
      })
  }

  /** Air that rushes by: its colour goes `from` … `peak` … `to`. */
  private whoosh(
    tone: [from: number, peak: number, to: number],
    peakAt: number,
    options: {
      at?: number
      seconds: number
      level: number
      pan?: [from: number, to: number]
    },
  ) {
    const { desk } = this
    const { context } = desk
    const { at = desk.now, seconds, level, pan = [0, 0] } = options
    const source = new AudioBufferSourceNode(context, { buffer: desk.samples.get('noise') })
    const filter = new BiquadFilterNode(context, { type: 'bandpass', frequency: tone[0], Q: 0.7 })
    coarse(filter.frequency).setValueAtTime(tone[0], at)
    filter.frequency.exponentialRampToValueAtTime(tone[1], at + peakAt)
    filter.frequency.exponentialRampToValueAtTime(tone[2], at + seconds)
    const gain = new GainNode(context, { gain: 0 })
    gain.gain.setTargetAtTime(level, at, peakAt / 3)
    gain.gain.setTargetAtTime(0, at + peakAt, (seconds - peakAt) / 5)
    const side = new StereoPannerNode(context, { pan: pan[0] })
    side.pan.setValueAtTime(pan[0], at)
    side.pan.linearRampToValueAtTime(pan[1], at + peakAt * 1.5)
    source.connect(filter).connect(gain).connect(side).connect(desk.effects)
    source.onended = () => side.disconnect()
    source.start(at, Math.random())
    source.stop(at + seconds)
  }

  /** Red light `n`, 1 to 3. */
  countdown(n: number) {
    const { desk } = this
    const pitch = hertz(67) * desk.tune
    desk.tone(pitch, desk.effects, { seconds: 0.34, level: 0.2 + n * 0.015, type: 'triangle' })
    desk.tone(pitch * 2, desk.effects, { seconds: 0.2, level: 0.05 })
    desk.hit('thump', desk.effects, { level: 0.3, rate: 1.1 })
    this.bell(79, desk.now, 0.05)
  }

  go() {
    const { desk } = this
    const at = desk.now
    for (const note of [67, 72, 76, 79, 84]) this.note(note, at, 0.95, 0.045, 1500)
    this.bell(84, at, 0.13)
    this.bell(91, at + 0.07, 0.09)
    desk.hit('kick', desk.effects, { at, level: 0.42 })
    this.whoosh([300, 2400, 500], 0.22, { seconds: 1.1, level: 0.3 })
  }

  /** `combo` right answers in a row: every one is higher, and later ones sparkle. */
  right(combo: number) {
    const at = this.desk.now
    const step = Math.min(Math.max(1, combo), LADDER.length - 4) - 1
    const notes = [LADDER[step]!, LADDER[step + 2]!, LADDER[step + 4]!]
    for (const [i, note] of notes.entries())
      this.bell(note, at + i * 0.065, 0.2 + i * 0.045, (i - 1) * 0.25)
    if (combo > 2) this.bell(LADDER[step + 4]! + 12, at + 0.21, 0.09)
    this.desk.hit('thump', this.desk.effects, { at, level: 0.2, rate: 1.7 })
  }

  /** A friendly "oh": nobody should be afraid of mistakes. */
  wrong() {
    const { desk } = this
    const at = desk.now
    const base = hertz(64) * desk.tune
    desk.tone(base, desk.effects, { at, seconds: 0.26, level: 0.17, type: 'triangle', cutoff: 700 })
    desk.tone(base * 0.75, desk.effects, {
      at: at + 0.17,
      seconds: 0.5,
      level: 0.17,
      type: 'triangle',
      cutoff: 500,
      slideTo: base * 0.7,
    })
    desk.hit('squeal', desk.effects, { at, level: 0.075, pan: -0.25 })
    desk.hit('squeal', desk.effects, { at: at + 0.06, level: 0.05, rate: 0.86, pan: 0.3 })
    desk.hit('thump', desk.effects, { at, level: 0.3 })
  }

  /** Ignition; the jet itself is in air.ts. */
  nitro() {
    const { desk } = this
    const at = desk.now
    desk.hit('kick', desk.effects, { at, level: 0.22, rate: 0.72 })
    desk.hit('pop', desk.effects, { at: at + 0.02, level: 0.08, rate: 0.7 })
    this.whoosh([240, 2600, 700], 0.3, { seconds: 1.15, level: 0.85 })
  }

  /** A rival falls behind; `loop` is the sound of its engine. */
  pass(side: number, loop?: AudioBuffer) {
    const { desk } = this
    const { context } = desk
    const at = desk.now
    const pan: [number, number] = [side * 0.35, side * 0.95]
    this.whoosh([420, 1500, 300], 0.13, { at, seconds: 0.75, level: 0.6, pan })
    if (!loop) return
    const source = new AudioBufferSourceNode(context, { buffer: loop, loop: true })
    const rate = 0.65 + Math.random() * 0.25
    source.playbackRate.setValueAtTime(rate * 1.16, at)
    source.playbackRate.linearRampToValueAtTime(rate * 0.82, at + 0.32)
    const filter = new BiquadFilterNode(context, { frequency: 1600, Q: 0.5 })
    coarse(filter.frequency).setTargetAtTime(420, at + 0.12, 0.18)
    const gain = new GainNode(context, { gain: 0 })
    gain.gain.setTargetAtTime(0.2, at, 0.045)
    gain.gain.setTargetAtTime(0, at + 0.14, 0.14)
    const place = new StereoPannerNode(context, { pan: pan[1] * 0.9 })
    source.connect(filter).connect(gain).connect(place).connect(desk.effects)
    source.onended = () => place.disconnect()
    source.start(at)
    source.stop(at + 1.1)
  }

  /** Fits the last chords of the music, which begin at the same moment. */
  finish(place: number) {
    const { desk } = this
    const at = desk.now + 0.03
    const play = (tune: Tune, level: number, cutoff: number) => {
      for (const [beat, note, beats] of tune)
        this.note(note, at + beat * BEAT, beats * BEAT * 1.1, level, cutoff)
    }
    const drum = (beat: number, level: number, rate = 0.85) =>
      desk.hit('tom', desk.effects, { at: at + beat * BEAT, level, rate })

    if (place === 1) {
      play(WINNER, 0.14, 2600)
      play(WINNER_BELOW, 0.09, 1900)
      for (const beat of [0, 0.5, 1, 2, 2.5, 3, 4, 4.67]) drum(beat, beat === 4.67 ? 0.3 : 0.16)
      desk.hit('crash', desk.effects, { at: at + 4.67 * BEAT, level: 0.2 })
      for (const [i, note] of [84, 88, 91, 96, 100].entries())
        this.bell(note, at + 5 * BEAT + i * 0.09, 0.1, (i - 2) * 0.3)
    } else if (place <= 3) {
      play(PODIUM, 0.11, 2100)
      for (const beat of [0, 1, 2, 3, 4]) drum(beat, beat === 4 ? 0.22 : 0.12)
      for (const [i, note] of [84, 88, 91].entries())
        this.bell(note, at + 4 * BEAT + i * 0.09, 0.09, (i - 1) * 0.3)
    } else
      for (const [beat, note, beats] of FRIENDLY) {
        this.bell(note + 12, at + beat * BEAT, 0.18)
        this.note(note, at + beat * BEAT, beats * BEAT, 0.05, 1000)
      }
    // Fireworks far away
    if (place > 3) return
    for (let i = 0; i < 5; i++) {
      const when = at + 1.2 + i * 0.75 + Math.random() * 0.5
      const pan = Math.random() * 1.4 - 0.7
      desk.hit('thump', desk.effects, { at: when, level: 0.16, rate: 0.7, pan })
      for (let k = 0; k < 5; k++)
        desk.hit('pop', desk.effects, {
          at: when + 0.3 + Math.random() * 0.4,
          level: 0.03,
          rate: 1.6 + Math.random(),
          pan,
        })
    }
  }
}
