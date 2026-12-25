/** Small sounds for Red Light, Green Light, made with Web Audio (no files to download). */

// An original little counting tune, one note per beat while the light is green
const TUNE = [523, 587, 659, 523, 784, 659, 587, 698, 659, 587]

export class GameSounds {
  enabled = true
  private context: AudioContext | undefined
  private note = 0

  /** Call from a tap: phones keep audio locked until then. */
  unlock() {
    if (typeof AudioContext === 'undefined') return
    this.context ??= new AudioContext()
    if (this.context.state === 'suspended') void this.context.resume()
  }

  private tone(
    frequency: number,
    seconds: number,
    { type = 'triangle', volume = 0.12, slideTo = frequency, delay = 0 } = {} as {
      type?: OscillatorType
      volume?: number
      slideTo?: number
      delay?: number
    },
  ) {
    if (!this.enabled || !this.context) return
    const start = this.context.currentTime + delay
    const oscillator = this.context.createOscillator()
    const gain = this.context.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(frequency, start)
    oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + seconds)
    gain.gain.setValueAtTime(volume, start)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
    oscillator.connect(gain).connect(this.context.destination)
    oscillator.start(start)
    oscillator.stop(start + seconds)
  }

  /** Next note of the tune. */
  beat() {
    this.tone(TUNE[this.note++ % TUNE.length]!, 0.22, { volume: 0.07 })
  }

  /** The doll turning round. */
  turn() {
    this.note = 0
    this.tone(180, 0.35, { type: 'square', volume: 0.05, slideTo: 420 })
  }

  shot() {
    this.tone(900, 0.28, { type: 'sawtooth', volume: 0.12, slideTo: 60 })
    this.tone(120, 0.3, { type: 'square', volume: 0.1, slideTo: 40, delay: 0.02 })
  }

  win() {
    for (const [i, note] of [523, 659, 784, 1047].entries())
      this.tone(note, 0.28, { volume: 0.1, delay: i * 0.08 })
  }

  dispose() {
    void this.context?.close()
  }
}
