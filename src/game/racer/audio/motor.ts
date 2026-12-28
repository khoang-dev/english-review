import type { EngineSound } from '../types'
import { Dial } from './desk'
import type { Desk } from './desk'
import { engineLoop } from './engineLoops'
import type { EngineLoop } from './engineLoops'
import { Gearbox } from './gearbox'
import { kindOf } from './kinds'
import type { EngineKind } from './kinds'

/** The engine of the player's car. */

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const smooth = (value: number, from: number, to: number) => {
  const t = clamp((value - from) / (to - from))
  return t * t * (3 - 2 * t)
}

/** Strength of the overtones of the singing part. */
const SONG = [0, 1, 0.62, 0.4, 0.22, 0.16, 0.1, 0.06, 0.04]

export class Motor {
  private voice?: Voice
  private gearbox?: Gearbox
  private sound?: EngineSound
  private readonly loops = new Map<EngineKind, [low: EngineLoop, high: EngineLoop]>()
  private readonly random = Math.random
  private time = 0
  /** Seconds that the driver still plays with the throttle, and how much. */
  private revving = 0
  private throttle = 0
  /** Seconds until a car that shows off in the garage is silent again. */
  private audible = 0

  constructor(private readonly desk: Desk) {}

  /** True when this is another engine than before. */
  setSound(sound: EngineSound): boolean {
    const { idle, top, growl, gears } = sound
    const now = this.sound
    if (now?.idle === idle && now.top === top && now.growl === growl && now.gears === gears)
      return false
    this.sound = sound
    const kind = kindOf(sound)
    let loops = this.loops.get(kind)
    if (!loops) {
      loops = [
        engineLoop(this.desk.context, kind, idle * 1.5, growl),
        engineLoop(this.desk.context, kind, top * 0.62, growl * 0.7),
      ]
      this.loops.set(kind, loops)
    }
    this.voice?.stop()
    this.voice = new Voice(this.desk, sound, kind, loops)
    this.gearbox = new Gearbox(idle / top, gears)
    return true
  }

  /** The loop of a car that is overtaken. */
  get rival(): AudioBuffer | undefined {
    return this.loops.values().next().value?.[1].buffer
  }

  /** Step on the gas of the standing car; `strength` 0 to 1. */
  rev(strength: number, seconds: number) {
    this.throttle = strength
    this.revving = seconds
    this.audible = seconds + 1.1
  }

  /** `level` 0 to 1 fades the engine; it is heard while it revs anyway. */
  update(dt: number, speed: number, boost: number, level: number) {
    const { gearbox, voice, sound } = this
    if (!gearbox || !voice || !sound) return
    this.time += dt
    this.revving -= dt
    this.audible -= dt
    const event = gearbox.step(dt, speed, boost, this.revving > 0 ? this.throttle : 0)

    // An idling engine never turns quite evenly
    const calm = 1 - smooth(gearbox.revs, 0.25, 0.4)
    const hunting = Math.sin(this.time * 7.1) * 0.012 + Math.sin(this.time * 17.3) * 0.008
    const revs = gearbox.revs * (1 + hunting * calm)
    const heard = Math.max(level, this.audible > 0 ? 0.8 * Math.min(1, this.audible) : 0)
    voice.set(revs, gearbox.load, heard)
    if (heard < 0.2) return
    if (event === 'up') this.shift(heard, sound.gears)
    else if (event === 'lift') this.crackle(heard * (0.4 + sound.growl * 0.6), sound.growl)
  }

  private shift(level: number, gears: number) {
    const { desk } = this
    desk.hit('thump', desk.world, { at: desk.now + 0.05, level: 0.16 * level })
    // Fast gearboxes let some petrol burn in the exhaust
    if (gears < 6) return
    desk.hit('pop', desk.world, { at: desk.now + 0.03, level: 0.07 * level, rate: 1.15 })
  }

  private crackle(level: number, growl: number) {
    const { desk, random } = this
    let at = desk.now + 0.05
    const count = 4 + Math.round(growl * 5)
    for (let i = 0; i < count; i++) {
      desk.hit('pop', desk.world, {
        at,
        level: level * (0.07 + random() * 0.12) * (1 - (i / count) * 0.6),
        rate: 0.75 + random() * 0.7,
        pan: random() * 0.5 - 0.25,
      })
      at += 0.035 + random() ** 2 * 0.16
    }
  }
}

/** The nodes of one engine; they keep running and are only turned up and down. */
class Voice {
  private readonly sources: (AudioBufferSourceNode | OscillatorNode)[]
  private readonly out: GainNode
  private readonly pitches: { dial: Dial; factor: number }[]
  private readonly dials: Record<
    'low' | 'high' | 'howl' | 'sub' | 'push' | 'bright' | 'level' | 'flutter',
    Dial
  >

  constructor(
    private readonly desk: Desk,
    private readonly sound: EngineSound,
    private readonly kind: EngineKind,
    [low, high]: [EngineLoop, EngineLoop],
  ) {
    const { context } = desk
    const gain = (value = 0) => new GainNode(context, { gain: value })
    const loop = ({ buffer }: EngineLoop) =>
      new AudioBufferSourceNode(context, { buffer, loop: true })
    const song = context.createPeriodicWave(new Float32Array(SONG.length), new Float32Array(SONG))
    const singer = (detune: number) => new OscillatorNode(context, { periodicWave: song, detune })

    const [slow, fast, one, two, deep] = [
      loop(low),
      loop(high),
      singer(-5),
      singer(6),
      new OscillatorNode(context),
    ]
    const [lowMix, highMix, howl, sub, push] = [gain(), gain(), gain(), gain(), gain()]
    slow.connect(lowMix).connect(push)
    fast.connect(highMix).connect(push)
    one.connect(howl).connect(push)
    two.connect(howl)

    // Pushed into a curve that isn't the same up and down, the way hot gas behaves
    const rough = new WaveShaperNode(context, { curve: bend(0.22), oversample: '2x' })
    const bright = new BiquadFilterNode(context, { frequency: kind.dark, Q: 0.5 })
    const clean = new BiquadFilterNode(context, { type: 'highpass', frequency: 38, Q: 0.6 })
    const level = gain()
    this.out = gain(1)
    let last: AudioNode = push.connect(rough)
    for (const [frequency, decibel, Q] of kind.tones)
      last = last.connect(
        new BiquadFilterNode(context, { type: 'peaking', frequency, gain: decibel, Q }),
      )
    last.connect(bright).connect(clean).connect(level).connect(this.out).connect(desk.world)
    deep.connect(sub).connect(clean)

    // The limiter cuts the ignition many times a second
    const flutter = new OscillatorNode(context, { type: 'triangle', frequency: 15 })
    const flutterDepth = gain()
    flutter.connect(flutterDepth).connect(this.out.gain)

    this.pitches = [
      { dial: new Dial(slow.playbackRate, 0.02), factor: 1 / low.pitch },
      { dial: new Dial(fast.playbackRate, 0.02), factor: 1 / high.pitch },
      { dial: new Dial(one.frequency, 0.02), factor: 1 },
      { dial: new Dial(two.frequency, 0.02), factor: 1 },
      { dial: new Dial(deep.frequency, 0.02), factor: 0.5 },
    ]
    this.dials = {
      low: new Dial(lowMix.gain),
      high: new Dial(highMix.gain),
      howl: new Dial(howl.gain),
      sub: new Dial(sub.gain),
      push: new Dial(push.gain),
      bright: new Dial(bright.frequency),
      level: new Dial(level.gain, 0.05),
      flutter: new Dial(flutterDepth.gain, 0.06),
    }
    this.sources = [slow, fast, one, two, deep, flutter]
    this.set(sound.idle / sound.top, 0, 0)
    for (const source of this.sources) source.start()
  }

  set(revs: number, load: number, heard: number) {
    const { dials, kind, sound } = this
    const { now } = this.desk
    for (const { dial, factor } of this.pitches) dial.set(revs * sound.top * factor, now)
    const many = smooth(revs, 0.28, 0.62)
    const work = 0.35 + 0.65 * load
    dials.low.set(1 - many, now)
    dials.high.set(many, now)
    dials.howl.set(kind.howl * work * revs, now)
    dials.sub.set(kind.sub * 0.3 * (1 - many * 0.6), now)
    dials.push.set(0.7 + kind.drive * load, now)
    dials.bright.set(kind.dark + (kind.bright - kind.dark) * load * (0.3 + 0.7 * revs), now)
    dials.level.set(heard * kind.level * LEVEL * (0.3 + 0.3 * revs + 0.4 * load * revs), now)
    dials.flutter.set(0.4 * smooth(revs, 0.965, 0.985) * load, now)
  }

  stop() {
    const { now } = this.desk
    this.out.gain.setTargetAtTime(0, now, 0.04)
    for (const source of this.sources) source.stop(now + 0.35)
    this.sources[0]!.onended = () => this.out.disconnect()
  }
}

/** Modest: someone is learning words. */
const LEVEL = 0.12

/** Soft clipping; `lean` pushes one side harder, which adds even overtones. */
function bend(lean: number): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(1025)
  const rest = Math.tanh(lean)
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 512 - 1) * 1.6 + lean) - rest
  return curve
}
