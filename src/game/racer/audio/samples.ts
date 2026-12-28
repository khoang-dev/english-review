/** Sounds that are worked out once as samples and then played many times: phones like that. */

/** Random numbers from 0 to 1 that are the same every time. */
export function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

/** Fills one channel; `rate` is samples per second. */
type Recipe = (out: Float32Array, rate: number, random: () => number) => void

const TURN = Math.PI * 2

/** A sine whose pitch falls from `from` to `to`: the body of drums. */
function fallingSine(from: number, to: number, fall: number, decay: number, click: number): Recipe {
  return (out, rate, random) => {
    let phase = 0
    for (let i = 0; i < out.length; i++) {
      const t = i / rate
      phase += (to + (from - to) * Math.exp(-t / fall)) / rate
      const body = Math.sin(phase * TURN) * Math.exp(-t / decay) * (1 - Math.exp(-t / 0.0015))
      const tick = (random() * 2 - 1) * Math.exp(-t / 0.004) * click
      out[i] = Math.tanh((body + tick) * 1.5) * 0.9
    }
  }
}

/** Noise without its low end, as in cymbals. */
function cymbal(decay: number, attack = 0.0008): Recipe {
  return (out, rate, random) => {
    let [before, smooth, last] = [0, 0, 0]
    for (let i = 0; i < out.length; i++) {
      const t = i / rate
      const white = random() * 2 - 1
      // Twice the difference to the sample before takes the low end away
      const high = white - before
      before = white
      smooth += ((high - last) * 0.5 - smooth) * 0.75
      last = high
      out[i] = smooth * Math.exp(-t / decay) * (1 - Math.exp(-t / attack))
    }
  }
}

/** The big snare of the eighties: its reverb is cut off at once. */
const snare: Recipe = (out, rate, random) => {
  let low = 0
  let high = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    const white = random() * 2 - 1
    low += (white - low) * 0.55
    high += (low - high) * 0.12
    const gate = t < 0.17 ? 1 : Math.max(0, 1 - (t - 0.17) / 0.05)
    const noise = (low - high) * (Math.exp(-t / 0.035) + 0.34 * gate)
    const body = Math.sin(TURN * (178 * t - 2.2 * Math.exp(-t / 0.02))) * Math.exp(-t / 0.06)
    out[i] = Math.tanh(noise * 1.1 + body * 0.6) * 0.8
  }
}

/** A misfire in the exhaust. */
const pop: Recipe = (out, rate, random) => {
  let low = 0
  let lower = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    low += (random() * 2 - 1 - low) * 0.22
    lower += (low - lower) * 0.3
    const thud = Math.sin(TURN * 105 * t) * Math.exp(-t / 0.02)
    out[i] = Math.tanh(lower * 4 * Math.exp(-t / 0.012) + thud * 0.7)
  }
}

/** Pitch of the prepared bell: C6. */
export const BELL = 1046.5
const PARTIALS = [
  [1, 1, 0.36],
  [2, 0.42, 0.24],
  [3, 0.18, 0.15],
  [4.2, 0.16, 0.12],
  [5.4, 0.1, 0.07],
] as const

const bell: Recipe = (out, rate) => {
  for (const [ratio, strength, decay] of PARTIALS) {
    const turn = (TURN * BELL * ratio) / rate
    const fade = Math.exp(-1 / (decay * rate))
    let level = strength * 0.5
    for (let i = 0; i < out.length; i++) {
      out[i]! += Math.sin(i * turn) * level * Math.min(1, i / (rate * 0.002))
      level *= fade
    }
  }
}

/** Two tyres that slide: rough, wandering tones with some hiss. */
const squeal: Recipe = (out, rate, random) => {
  const seconds = out.length / rate
  for (const [pitch, strength] of [
    [780, 0.5],
    [925, 0.36],
  ] as const) {
    let [phase, wander, rough, hiss] = [0, 0, 0, 0]
    for (let i = 0; i < out.length; i++) {
      const t = i / rate
      wander += (random() * 2 - 1 - wander) * 0.0035
      rough += (random() * 2 - 1 - rough) * 0.02
      hiss += (random() * 2 - 1 - hiss) * 0.3
      phase += (pitch * (1.05 - 0.22 * (t / seconds)) * (1 + wander * 0.9)) / rate
      const tone = Math.sin(phase * TURN) + 0.45 * Math.sin(phase * 2 * TURN + 1)
      const swell = Math.min(1, t / 0.05) * Math.min(1, (seconds - t) / 0.55)
      out[i]! += (tone * (0.7 + rough * 2.4) * strength + hiss * 0.12) * swell
    }
  }
}

/** Noise as in nature, louder in the depths; the end runs into the beginning. */
const noise: Recipe = (out, rate, random) => {
  const overlap = Math.round(rate * 0.1)
  const memory = [0, 0, 0]
  const next = () => {
    const white = random() * 2 - 1
    memory[0] = 0.99765 * memory[0]! + white * 0.099046
    memory[1] = 0.963 * memory[1]! + white * 0.2965164
    memory[2] = 0.57 * memory[2]! + white * 1.0526913
    return (memory[0]! + memory[1]! + memory[2]! + white * 0.1848) * 0.16
  }
  for (let i = 0; i < 4000; i++) next()
  for (let i = 0; i < out.length; i++) out[i] = next()
  for (let i = 0; i < overlap; i++) {
    const t = i / overlap
    out[i] = out[i]! * Math.sqrt(t) + next() * Math.sqrt(1 - t)
  }
}

/** Echoes of a tunnel, for a convolver: first a few walls, then a dark tail. */
const tunnel: Recipe = (out, rate, random) => {
  let low = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    low += (random() * 2 - 1 - low) * (0.5 * Math.exp(-t / 0.5) + 0.06)
    out[i] = low * Math.exp(-t / 0.42) * Math.min(1, t / 0.02) * Math.min(1, (1.5 - t) / 0.2)
  }
  for (let i = 1; i < 8; i++) {
    const at = Math.round(rate * (0.008 * i + random() * 0.006))
    out[at]! += (random() < 0.5 ? -1 : 1) * 0.8 ** i
  }
}

const RECIPES = {
  kick: { seconds: 0.34, channels: 1, make: fallingSine(165, 48, 0.026, 0.11, 0.35) },
  tom: { seconds: 0.42, channels: 1, make: fallingSine(190, 104, 0.05, 0.13, 0.25) },
  thump: { seconds: 0.2, channels: 1, make: fallingSine(105, 52, 0.03, 0.05, 0.08) },
  snare: { seconds: 0.24, channels: 2, make: snare },
  hat: { seconds: 0.09, channels: 1, make: cymbal(0.016) },
  openHat: { seconds: 0.36, channels: 1, make: cymbal(0.09) },
  crash: { seconds: 2, channels: 2, make: cymbal(0.5) },
  pop: { seconds: 0.09, channels: 1, make: pop },
  bell: { seconds: 1.3, channels: 1, make: bell },
  squeal: { seconds: 1.25, channels: 1, make: squeal },
  noise: { seconds: 2.6, channels: 2, make: noise },
  tunnel: { seconds: 1.5, channels: 2, make: tunnel },
} satisfies Record<string, { seconds: number; channels: number; make: Recipe }>

export type SampleName = keyof typeof RECIPES
export const SAMPLES = Object.keys(RECIPES) as SampleName[]
/** They run in circles or fade by themselves. */
const WHOLE: readonly SampleName[] = ['noise', 'tunnel']

/** Makes every sound when it is first asked for. */
export class Samples {
  private readonly made = new Map<SampleName, AudioBuffer>()

  constructor(private readonly context: BaseAudioContext) {}

  get(name: SampleName): AudioBuffer {
    const ready = this.made.get(name)
    if (ready) return ready
    const { seconds, channels, make } = RECIPES[name]
    const { sampleRate } = this.context
    const buffer = this.context.createBuffer(channels, Math.round(seconds * sampleRate), sampleRate)
    for (let channel = 0; channel < channels; channel++) {
      const out = buffer.getChannelData(channel)
      make(out, sampleRate, seeded(name.length * 97 + name.charCodeAt(0) + channel))
      if (WHOLE.includes(name)) continue
      // A soft end instead of a click
      const tail = Math.round(sampleRate * 0.01)
      for (let i = 0; i < tail; i++) out[out.length - 1 - i]! *= i / tail
    }
    this.made.set(name, buffer)
    return buffer
  }
}
