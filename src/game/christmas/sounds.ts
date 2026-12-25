/** Music-box sounds for Light the Tree, made with Web Audio (no files to download). */

const C = 523.25
const D = 587.33
const E = 659.25
const F = 698.46
const G = 783.99

/** Chorus of "Jingle Bells" (James Pierpont, 1857): note and length in beats. */
const CHORUS: readonly (readonly [number, number])[] = [
  ...([
    [E, 1],
    [E, 1],
    [E, 2],
    [E, 1],
    [E, 1],
    [E, 2],
  ] as const),
  ...([
    [E, 1],
    [G, 1],
    [C, 1.5],
    [D, 0.5],
    [E, 4],
  ] as const),
  ...([
    [F, 1],
    [F, 1],
    [F, 1.5],
    [F, 0.5],
    [F, 1],
    [E, 1],
    [E, 1],
    [E, 0.5],
    [E, 0.5],
  ] as const),
  ...([
    [G, 1],
    [G, 1],
    [F, 1],
    [D, 1],
    [C, 4],
  ] as const),
]
const BEAT = 0.215

export class JingleSounds {
  private context: AudioContext | undefined
  private output: GainNode | undefined
  private noise: AudioBuffer | undefined
  private on = true
  private note = 0

  /** Also silences what is already playing. */
  set enabled(on: boolean) {
    this.on = on
    this.output?.gain.setTargetAtTime(on ? 1 : 0, this.context?.currentTime ?? 0, 0.02)
  }

  /** Call from a tap: phones keep audio locked until then. */
  unlock() {
    if (typeof AudioContext === 'undefined') return
    if (!this.context) {
      this.context = new AudioContext()
      this.output = this.context.createGain()
      this.output.gain.value = this.on ? 1 : 0
      this.output.connect(this.context.destination)
      const { sampleRate } = this.context
      this.noise = this.context.createBuffer(1, sampleRate * 0.12, sampleRate)
      const samples = this.noise.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    }
    if (this.context.state === 'suspended') void this.context.resume()
    this.note = 0
  }

  private tone(
    frequency: number,
    seconds: number,
    volume: number,
    delay = 0,
    type: OscillatorType = 'sine',
  ) {
    if (!this.context || !this.output) return
    const start = this.context.currentTime + delay
    const oscillator = this.context.createOscillator()
    const gain = this.context.createGain()
    oscillator.type = type
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.006)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
    oscillator.connect(gain).connect(this.output)
    oscillator.start(start)
    oscillator.stop(start + seconds)
  }

  private bell(frequency: number, delay = 0, volume = 0.11) {
    this.tone(frequency, 1.1, volume, delay)
    this.tone(frequency * 2, 0.7, volume * 0.4, delay)
    this.tone(frequency * 4.2, 0.22, volume * 0.22, delay)
  }

  /** One shake of sleigh bells. */
  private shake(delay: number, volume = 0.05) {
    if (!this.context || !this.output || !this.noise) return
    const start = this.context.currentTime + delay
    const source = this.context.createBufferSource()
    const filter = this.context.createBiquadFilter()
    const gain = this.context.createGain()
    source.buffer = this.noise
    filter.type = 'highpass'
    filter.frequency.value = 7000
    gain.gain.setValueAtTime(volume, start)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.11)
    source.connect(filter).connect(gain).connect(this.output)
    source.start(start)
  }

  /** The next note of the song: every right letter plays one. */
  letter() {
    this.bell(CHORUS[this.note++ % CHORUS.length]![0])
  }

  wrong() {
    this.tone(196, 0.22, 0.09, 0, 'triangle')
    this.tone(165, 0.3, 0.09, 0.1, 'triangle')
  }

  word() {
    for (const [i, note] of [C, E, G, C * 2].entries()) {
      this.bell(note * 2, 0.15 + i * 0.08, 0.05)
      this.shake(0.15 + i * 0.08, 0.04)
    }
  }

  /** The whole chorus, with sleigh bells on every beat. */
  finale() {
    let beat = 0
    for (const [note, length] of CHORUS) {
      this.bell(note, 0.3 + beat * BEAT, 0.1)
      this.tone(note / 2, length * BEAT + 0.25, 0.04, 0.3 + beat * BEAT, 'triangle')
      beat += length
    }
    for (let i = 0; i < beat; i++) this.shake(0.3 + i * BEAT, i % 2 ? 0.025 : 0.05)
  }

  dispose() {
    void this.context?.close()
  }
}
