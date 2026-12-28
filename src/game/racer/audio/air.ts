import { coarse, Dial } from './desk'
import type { Desk } from './desk'

/** Wind, tyres and the jet of the nitro: one noise in three colours. */
export class Air {
  private readonly dials: Record<'wind' | 'windTone' | 'road' | 'jet' | 'jetTone', Dial>
  private time = 0
  /** How long the nitro has been burning: the jet gets higher with it. */
  private heat = 0

  constructor(private readonly desk: Desk) {
    const { context } = desk
    const noise = new AudioBufferSourceNode(context, {
      buffer: desk.samples.get('noise'),
      loop: true,
    })
    const colour = (type: BiquadFilterType, frequency: number, Q: number) => {
      const filter = new BiquadFilterNode(context, { type, frequency, Q })
      const gain = new GainNode(context, { gain: 0 })
      noise.connect(filter).connect(gain).connect(desk.world)
      return { level: gain.gain, tone: coarse(filter.frequency) }
    }
    const wind = colour('bandpass', 400, 0.45)
    const road = colour('lowpass', 190, 0.7)
    const jet = colour('bandpass', 600, 0.8)
    this.dials = {
      wind: new Dial(wind.level, 0.08),
      windTone: new Dial(wind.tone, 0.08),
      road: new Dial(road.level, 0.08),
      jet: new Dial(jet.level, 0.07),
      jetTone: new Dial(jet.tone, 0.07),
    }
    noise.start()
  }

  update(dt: number, speed: number, boost: number, tunnel: number, level: number) {
    const { now } = this.desk
    this.time += dt
    this.heat = Math.max(0, Math.min(1, this.heat + (boost > 0.25 ? dt / 1.6 : -dt / 0.7)))
    const gusts = 1 + Math.sin(this.time * 0.9) * 0.14 + Math.sin(this.time * 2.3) * 0.1
    // Between walls the wind is lower and the tyres are louder
    this.dials.wind.set(level * speed ** 1.7 * gusts * (1 - tunnel * 0.4) * 0.2, now)
    this.dials.windTone.set((350 + 1100 * speed) * (1 - tunnel * 0.35), now)
    this.dials.road.set(level * speed * (1 + tunnel * 0.8) * 0.1, now)
    this.dials.jet.set(level * boost * (0.12 + 0.1 * this.heat), now)
    this.dials.jetTone.set(500 * 5 ** this.heat, now)
  }
}
