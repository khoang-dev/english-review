import { coarse, createEcho, Dial } from './desk'
import type { Desk } from './desk'
import {
  ARPEGGIOS,
  BAR,
  BEAT,
  CALM,
  CALM_ARPEGGIOS,
  ENDING,
  hertz,
  HOME,
  KEYS,
  sceneAt,
  STEP,
  WAITING,
} from './song'
import type { Chord, Scene } from './song'

/**
 * Plays the notes of song.ts. Whole bars are handed to the audio clock ahead of time, so the music
 * goes on evenly while the pictures stutter.
 */

/** `wait` for the start lights, `drive`, and `end` when the race is over. */
export type Mood = 'calm' | 'wait' | 'drive' | 'end'

/** Seconds that are planned ahead at least: longer than any hiccup. */
const AHEAD = 1.3
/** A race takes about this long, where nobody says how far it is. */
const RACE_SECONDS = 90

export class Music {
  private band?: Band
  private mood?: Mood
  private races = 0
  private elapsed = 0
  private progress = 0
  /** Progress per second. */
  private pace = 1 / RACE_SECONDS

  constructor(private readonly desk: Desk) {}

  play(mood: Mood) {
    if (mood === this.mood) return
    // Another key for every race; the effects follow
    if (mood === 'wait') this.desk.tune = 2 ** (KEYS[this.races++ % KEYS.length]! / 12)
    this.mood = mood
    this.elapsed = this.progress = 0
    this.pace = 1 / RACE_SECONDS
    this.band?.stop(mood === 'drive' || mood === 'end' ? 0.03 : 0.25)
    this.band = new Band(this.desk, mood)
  }

  update(dt: number, tunnel: number, progress?: number) {
    this.elapsed += dt
    const before = this.progress
    this.progress = progress ?? Math.min(1, this.elapsed / RACE_SECONDS)
    if (dt > 0) this.pace += ((this.progress - before) / dt - this.pace) * Math.min(1, dt)
    this.band?.update(tunnel, (seconds) => this.progress + Math.max(0, this.pace) * seconds)
  }
}

/** A gain that opens for every note. */
interface Player {
  pitch: AudioParam[]
  open: AudioParam
  tone: AudioParam
}

/** The instruments of one mood. They are built once and then only told what to do. */
class Band {
  private readonly out: GainNode
  private readonly oscillators: OscillatorNode[] = []
  private readonly pads: AudioParam[][]
  private readonly padTone: Dial
  /** Goes down with every bass drum, so that everything breathes with the beat. */
  private readonly pump: AudioParam
  private readonly muffle: Dial
  private readonly drums: GainNode
  private readonly arp: Player
  private readonly bass: Player
  private readonly lead?: Player
  private bar = 0
  /** Bar of the eight-bar phrase. */
  private step = 0
  private next: number
  private scene?: Scene

  constructor(
    private readonly desk: Desk,
    private readonly mood: Mood,
  ) {
    const { context } = desk
    this.next = desk.now + 0.03
    this.out = new GainNode(context, { gain: 0 })
    this.out.gain.setTargetAtTime(MOOD_LEVEL[mood] * LEVEL, desk.now, FADE_IN[mood])
    this.out.connect(desk.music)
    const muffle = new BiquadFilterNode(context, { frequency: 15000, Q: 0.4 })
    this.muffle = new Dial(coarse(muffle.frequency), 0.25)
    muffle.connect(this.out)
    const pump = new GainNode(context)
    this.pump = pump.gain
    pump.connect(muffle)
    this.drums = new GainNode(context, { gain: 0.9 })
    this.drums.connect(muffle)

    // Every pad note comes from both sides, a little out of tune
    const padFilter = new BiquadFilterNode(context, { frequency: 500, Q: 0.7 })
    this.padTone = new Dial(coarse(padFilter.frequency), 0.8)
    padFilter.connect(pump)
    const sides = [-0.7, 0.7].map((pan) => {
      const gain = new GainNode(context, { gain: 0.06 })
      gain.connect(new StereoPannerNode(context, { pan })).connect(padFilter)
      return gain
    })
    this.pads = [0, 1, 2, 3].map((voice) =>
      sides.map((side, i) => {
        const detune = (i ? 7 : -7) + voice * 1.5
        return coarse(this.oscillator('sawtooth', side, detune).frequency)
      }),
    )

    this.bass = this.player(['sawtooth', 'square'], 0.2, pump)
    const echo = createEcho(context, STEP * 3, 0.42, 2600, pump)
    this.arp = this.player(['triangle', 'sawtooth'], 0.17, pump, echo)
    if (mood !== 'drive') return
    this.lead = this.player(['sawtooth', 'triangle'], 0.12, pump, echo)
  }

  private oscillator(type: OscillatorType, to: AudioNode, detune = 0): OscillatorNode {
    const oscillator = new OscillatorNode(this.desk.context, { type, detune })
    oscillator.connect(to)
    oscillator.start()
    this.oscillators.push(oscillator)
    return oscillator
  }

  private player(types: OscillatorType[], level: number, ...to: AudioNode[]): Player {
    const { context } = this.desk
    const filter = new BiquadFilterNode(context, { frequency: 800, Q: 1 })
    const open = new GainNode(context, { gain: 0 })
    const volume = new GainNode(context, { gain: level })
    filter.connect(open).connect(volume)
    for (const node of to) volume.connect(node)
    const pitch = types.map((type, i) => coarse(this.oscillator(type, filter, i * 5).frequency))
    return { pitch, open: open.gain, tone: coarse(filter.frequency) }
  }

  stop(fade: number) {
    const { now } = this.desk
    this.out.gain.cancelScheduledValues(now)
    this.out.gain.setTargetAtTime(0, now, fade)
    const [first] = this.oscillators
    first!.onended = () => this.out.disconnect()
    for (const oscillator of this.oscillators) oscillator.stop(now + fade * 7)
  }

  update(tunnel: number, progressIn: (seconds: number) => number) {
    const { now } = this.desk
    if (this.mood === 'drive') this.muffle.set(15000 * 0.075 ** tunnel, now)
    if (this.next - now > AHEAD) return
    if (!this.bar) this.next = Math.max(this.next, now)
    // Too late for this bar, after a long hiccup: come in again on the next one
    while (this.next < now) {
      this.next += BAR
      this.bar++
      this.step++
    }
    this.play(this.next, progressIn)
    this.next += BAR
    this.bar++
    this.step++
  }

  private play(at: number, progressIn: (seconds: number) => number) {
    if (this.mood === 'end' && this.bar < 3) return this.playEnding(at)
    if (this.mood !== 'drive') return this.playCalm(at)
    const ahead = at - this.desk.now
    const scene = sceneAt(progressIn(ahead + BAR * 0.25))
    const following = sceneAt(progressIn(ahead + BAR * 1.25))
    if (scene !== this.scene) {
      this.scene = scene
      this.step = 0
      this.hit('crash', at, scene.energy * 0.3)
    }
    const chord = scene.chords[this.step % scene.chords.length]!
    const { energy } = scene
    this.chord(chord, at)
    this.padTone.set(600 + 1700 * energy, this.desk.now)

    const fill = following !== scene || this.step % 8 === 7
    for (let step = 0; step < 16; step++) {
      const time = at + step * STEP
      const kick = scene.kick[step]
      if (kick) this.kick(time, kick)
      const filling = fill && step >= 12
      const snare = filling ? 0 : scene.snare[step]
      if (snare) this.hit('snare', time, snare * 0.34, step === 4 ? 0.03 : -0.03)
      if (filling)
        this.hit(
          'tom',
          time,
          0.24 + energy * 0.12,
          0.5 - (step - 12) * 0.33,
          1.3 - (step - 12) * 0.16,
        )
      const hat = scene.hat[step]
      if (hat) this.hit('hat', time, hat * 0.3, 0.25)
      const open = scene.openHat[step]
      if (open) this.hit('openHat', time, open * 0.24, -0.2)
      const above = scene.bass[step]
      if (above !== undefined)
        this.note(
          this.bass,
          chord.bass + above,
          time,
          STEP * 1.5,
          step % 4 ? 0.8 : 1,
          260 + 700 * energy,
        )
    }
    // The order of the notes changes every two bars
    const order = ARPEGGIOS[(this.bar >> 1) % ARPEGGIOS.length]!
    this.arpeggio(chord, order, at, 0.55 + energy * 0.3, 900 + 1900 * energy)
    for (const [step, note, steps] of scene.melody?.[this.step % 8] ?? [])
      if (this.lead) this.note(this.lead, note, at + step * STEP, steps * STEP, 1, 1500, 0.03)
  }

  private playCalm(at: number) {
    const chords = this.mood === 'wait' ? WAITING : CALM
    const chord = chords[this.step % chords.length]!
    this.chord(chord, at)
    this.padTone.set(this.mood === 'wait' ? 1300 : 750, this.desk.now)
    this.note(this.bass, chord.bass, at, BAR * 0.8, 0.5, 170, 0.1)
    if (this.mood === 'wait') return
    const order = CALM_ARPEGGIOS[this.bar % CALM_ARPEGGIOS.length]!
    this.arpeggio(chord, order, at, 0.6, 1300)
  }

  /** Two chords lead home, and the last one rings for two bars. */
  private playEnding(at: number) {
    if (this.bar === 2) return
    const home = this.bar === 1
    for (const [i, chord] of (home ? [HOME] : ENDING).entries()) {
      const time = at + i * BEAT * 2
      this.chord(chord, time)
      this.kick(time, 1)
      this.note(this.bass, chord.bass, time, home ? BAR * 1.4 : BEAT * 1.7, 1, home ? 420 : 700)
    }
    this.hit('crash', at, home ? 0.34 : 0.2)
    if (home) {
      this.arpeggio(HOME, ARPEGGIOS[0], at, 0.6, 1800)
      return this.padTone.set(1900, this.desk.now)
    }
    this.padTone.set(2100, this.desk.now)
    for (let i = 0; i < 4; i++)
      this.hit('tom', at + BAR - (4 - i) * STEP, 0.3, 0.5 - i * 0.33, 1.3 - i * 0.16)
    this.step = -3
  }

  private hit(
    name: 'crash' | 'hat' | 'openHat' | 'snare' | 'tom' | 'kick',
    at: number,
    level: number,
    pan = 0,
    rate = 1,
  ) {
    this.desk.hit(name, this.drums, { at, level, pan, rate })
  }

  private kick(at: number, level: number) {
    this.hit('kick', at, level * 0.4)
    this.pump.setTargetAtTime(1 - 0.6 * level, at, 0.008)
    this.pump.setTargetAtTime(1, at + 0.07, 0.12)
  }

  private chord({ pad }: Chord, at: number) {
    for (const [i, note] of pad.entries())
      for (const pitch of this.pads[i]!)
        // A short glide, except out of silence
        if (this.bar) pitch.setTargetAtTime(hertz(note) * this.desk.tune, at, 0.04)
        else pitch.setValueAtTime(hertz(note) * this.desk.tune, this.desk.now)
  }

  private arpeggio(
    chord: Chord,
    order: readonly number[],
    at: number,
    level: number,
    tone: number,
  ) {
    for (const [step, index] of order.entries()) {
      const note = chord.notes[index]
      if (note === undefined) continue
      const accent = step % 4 ? 0.75 : 1
      this.note(this.arp, note, at + step * STEP, STEP * 0.6, level * accent, tone)
    }
  }

  private note(
    { pitch, open, tone }: Player,
    note: number,
    at: number,
    seconds: number,
    level: number,
    cutoff: number,
    glide = 0.002,
  ) {
    for (const param of pitch) param.setTargetAtTime(hertz(note) * this.desk.tune, at, glide)
    tone.setTargetAtTime(cutoff * 1.8, at, 0.004)
    tone.setTargetAtTime(cutoff * 0.6, at + 0.03, 0.1)
    open.setTargetAtTime(level, at, Math.max(0.003, glide / 2))
    open.setTargetAtTime(0, at + seconds, Math.min(0.12, 0.02 + seconds * 0.25))
  }
}

const LEVEL = 0.085
const MOOD_LEVEL: Record<Mood, number> = { calm: 0.75, wait: 0.7, drive: 1, end: 1 }
const FADE_IN: Record<Mood, number> = { calm: 0.7, wait: 0.5, drive: 0.004, end: 0.004 }
