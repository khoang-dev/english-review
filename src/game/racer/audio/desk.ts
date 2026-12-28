import { Samples } from './samples'
import type { SampleName } from './samples'

/**
 * The mixing desk: every sound goes to the music, the world (engine, wind) or the effects. All of
 * them go through one limiter. It also runs on an `OfflineAudioContext`, for measuring.
 */

/** Loudness while a word is spoken: effects ring on a little, the rest makes room. */
const DUCKED = { music: 0.16, world: 0.13, effects: 0.4 }

type Bus = keyof typeof DUCKED

/**
 * Work a moving pitch or filter out once per block of samples instead of for every sample: nobody
 * hears the difference, but phones feel it.
 */
export function coarse(param: AudioParam): AudioParam {
  param.automationRate = 'k-rate'
  return param
}

/** A setting that glides to its next value; the audio thread only hears of real changes. */
export class Dial {
  private value: number

  constructor(
    private readonly param: AudioParam,
    /** Seconds for about two thirds of the way. */
    private readonly glide = 0.04,
  ) {
    this.value = param.value
  }

  set(value: number, now: number) {
    if (Math.abs(value - this.value) <= Math.abs(this.value) * 0.004) return
    this.value = value
    this.param.setTargetAtTime(value, now, this.glide)
  }
}

export interface Hit {
  at?: number
  level?: number
  /** Faster is higher. */
  rate?: number
  /** -1 left to 1 right. */
  pan?: number
}

export interface Tone {
  at?: number
  seconds: number
  level: number
  type?: OscillatorType
  slideTo?: number
  attack?: number
  /** Where a low-pass filter closes to from three times as high; none without it. */
  cutoff?: number
  detune?: number
  pan?: number
}

export class Desk {
  readonly samples: Samples
  readonly music: GainNode
  readonly world: GainNode
  readonly effects: GainNode
  /** Repeats what is sent here, for bells and notes. */
  readonly echo: AudioNode
  /** Factor for all notes: every race is in another key, and effects fit the music. */
  tune = 1
  private readonly master: GainNode
  private readonly ducks: Record<Bus, GainNode>
  private readonly tunnel: Dial
  private quietUntil = 0

  constructor(readonly context: BaseAudioContext) {
    this.samples = new Samples(context)
    this.master = new GainNode(context, { gain: 0 })
    const limiter = new DynamicsCompressorNode(context, {
      threshold: -9,
      knee: 6,
      ratio: 14,
      attack: 0.002,
      release: 0.16,
    })
    // What the limiter is too slow for is rounded off
    const ceiling = new WaveShaperNode(context, { curve: roundedOff(0.72, 0.95, 2) })
    this.master
      .connect(limiter)
      .connect(new GainNode(context, { gain: 0.5 }))
      .connect(ceiling)
      .connect(context.destination)

    const hall = new ConvolverNode(context, { buffer: this.samples.get('tunnel') })
    const send = new GainNode(context, { gain: 0 })
    this.tunnel = new Dial(send.gain, 0.12)
    send.connect(hall).connect(this.master)

    const duck = () => new GainNode(context)
    this.ducks = { music: duck(), world: duck(), effects: duck() }
    for (const bus of Object.values(this.ducks)) bus.connect(this.master)
    this.ducks.world.connect(send)
    this.ducks.effects.connect(send)
    this.music = new GainNode(context)
    this.music.connect(this.ducks.music)
    this.world = new GainNode(context)
    this.world.connect(this.ducks.world)
    this.effects = new GainNode(context)
    this.effects.connect(this.ducks.effects)
    this.echo = createEcho(context, 0.21, 0.32, 3600, this.effects)
  }

  get now() {
    return this.context.currentTime
  }

  /** How much everything echoes, 0 to 1. */
  setTunnel(amount: number) {
    this.tunnel.set(amount * 0.75, this.now)
  }

  setMaster(level: number, glide: number) {
    this.master.gain.cancelScheduledValues(this.now)
    this.master.gain.setTargetAtTime(level, this.now, glide)
  }

  duck(seconds: number) {
    const { now } = this
    this.quietUntil = Math.max(this.quietUntil, now + seconds)
    for (const bus of Object.keys(DUCKED) as Bus[]) {
      const { gain } = this.ducks[bus]
      gain.cancelScheduledValues(now)
      // Effects start together with the word: their first moment stays
      gain.setTargetAtTime(DUCKED[bus], now + (bus === 'effects' ? 0.25 : 0), 0.045)
      gain.setTargetAtTime(1, this.quietUntil, 0.3)
    }
  }

  /** Play a prepared sound once. */
  hit(name: SampleName, to: AudioNode, { at = this.now, level = 1, rate = 1, pan = 0 }: Hit = {}) {
    const { context } = this
    const source = new AudioBufferSourceNode(context, {
      buffer: this.samples.get(name),
      playbackRate: rate,
    })
    const gain = new GainNode(context, { gain: level })
    const end = pan ? new StereoPannerNode(context, { pan }) : gain
    source.connect(gain)
    if (end !== gain) gain.connect(end)
    end.connect(to)
    source.onended = () => end.disconnect()
    source.start(at)
  }

  /** Play one synthesiser note. */
  tone(frequency: number, to: AudioNode, note: Tone) {
    const { context } = this
    const { at = this.now, seconds, level, slideTo = frequency, attack = 0.006, cutoff } = note
    const oscillator = new OscillatorNode(context, {
      type: note.type ?? 'sine',
      frequency,
      detune: note.detune ?? 0,
    })
    if (slideTo !== frequency) {
      oscillator.frequency.setValueAtTime(frequency, at)
      oscillator.frequency.exponentialRampToValueAtTime(slideTo, at + seconds)
    }
    const gain = new GainNode(context, { gain: 0 })
    gain.gain.setTargetAtTime(level, at, attack / 2)
    gain.gain.setTargetAtTime(0, at + seconds * 0.55, seconds * 0.12)
    const end = note.pan ? new StereoPannerNode(context, { pan: note.pan }) : gain
    if (cutoff) {
      const filter = new BiquadFilterNode(context, { frequency: cutoff * 3, Q: 0.8 })
      coarse(filter.frequency).setTargetAtTime(cutoff, at, seconds * 0.3)
      oscillator.connect(filter).connect(gain)
    } else oscillator.connect(gain)
    if (end !== gain) gain.connect(end)
    end.connect(to)
    oscillator.onended = () => end.disconnect()
    oscillator.start(at)
    oscillator.stop(at + seconds * 1.4)
  }
}

/** Repeats that wander from side to side and get darker. */
export function createEcho(
  context: BaseAudioContext,
  seconds: number,
  feedback: number,
  cutoff: number,
  to: AudioNode,
): AudioNode {
  const left = new DelayNode(context, { delayTime: seconds })
  const right = new DelayNode(context, { delayTime: seconds })
  const dark = new BiquadFilterNode(context, { frequency: cutoff, Q: 0.3 })
  left.connect(new StereoPannerNode(context, { pan: -0.6 })).connect(to)
  left
    .connect(right)
    .connect(new StereoPannerNode(context, { pan: 0.6 }))
    .connect(to)
  right
    .connect(dark)
    .connect(new GainNode(context, { gain: feedback }))
    .connect(left)
  const input = new GainNode(context, { gain: feedback })
  input.connect(left)
  return input
}

/** Straight up to `from`, then bent so that nothing gets above `top`; `scale` widens the input. */
function roundedOff(from: number, top: number, scale: number): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(2049)
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 1024 - 1) * scale
    const over = Math.max(0, Math.abs(x) - from)
    const bent = Math.min(Math.abs(x), from) + (top - from) * Math.tanh(over / (top - from))
    curve[i] = Math.sign(x) * bent
  }
  return curve
}
