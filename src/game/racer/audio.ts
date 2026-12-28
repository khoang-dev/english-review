import { Air } from './audio/air'
import { Desk } from './audio/desk'
import { Effects } from './audio/effects'
import { Motor } from './audio/motor'
import { Music } from './audio/music'
import { SAMPLES } from './audio/samples'
import type { EngineSound } from './types'

export interface AudioState {
  dt: number
  /** 0 to 1. */
  speed: number
  /** 0 to 1. */
  boost: number
  /** 0 outside to 1 deep inside. */
  tunnel: number
  /** The race isn't on: before `go` the music waits. */
  idle: boolean
  /** How far the race is, 0 to 1: the music builds up with it. By time when it isn't given. */
  progress?: number
}

type Scene = 'menu' | 'race' | 'finish' | 'silence'

/** How much of the car is heard. */
const CAR_LEVEL: Record<Scene, number> = { menu: 0, race: 1, finish: 0.6, silence: 0 }
const MASTER = 1

interface Studio {
  context: AudioContext
  desk: Desk
  motor: Motor
  air: Air
  effects: Effects
  music: Music
}

/** Engine, wind, effects and music of Sunset Racer, made with Web Audio (no files to download). */
export class RacerAudio {
  private studio?: Studio
  private on = true
  private scene: Scene = 'silence'
  private sound?: EngineSound
  private carLevel = 0
  private sleep?: ReturnType<typeof setTimeout>

  /** Tools that measure the sound hand in an offline context. */
  constructor(private readonly open = () => new AudioContext({ latencyHint: 'balanced' })) {}

  get enabled() {
    return this.on
  }
  /** Also silences what is playing. */
  set enabled(on: boolean) {
    this.on = on
    this.wake()
  }

  /** Call from a tap, as often as you like: phones keep audio locked until then. */
  unlock() {
    if (typeof AudioContext === 'undefined') return
    this.studio ??= this.build()
    this.wake()
  }

  private build(): Studio {
    const context = this.open()
    const desk = new Desk(context)
    const studio = {
      context,
      desk,
      motor: new Motor(desk),
      air: new Air(desk),
      effects: new Effects(desk),
      music: new Music(desk),
    }
    if (this.sound) studio.motor.setSound(this.sound)
    if (this.scene === 'menu') studio.music.play('calm')
    // One at a time, so that no picture has to wait for all of them
    const prepare = (index: number) => {
      const name = SAMPLES[index]
      if (!name || context.state === 'closed') return
      desk.samples.get(name)
      setTimeout(prepare, 20, index + 1)
    }
    setTimeout(prepare, 20, 0)
    return studio
  }

  /** Let the audio clock run only while there is something to hear. */
  private wake() {
    if (!this.studio) return
    const { context, desk } = this.studio
    clearTimeout(this.sleep)
    if (this.on && this.scene !== 'silence') {
      context.resume().catch(() => undefined)
      desk.setMaster(MASTER, 0.05)
    } else {
      desk.setMaster(0, 0.015)
      this.sleep = setTimeout(() => context.suspend().catch(() => undefined), 200)
    }
  }

  /** Nothing is started while the clock stands still: it would all sound at once later. */
  private get live(): Studio | undefined {
    const running = this.on && this.scene !== 'silence'
    return running && this.studio?.context.state === 'running' ? this.studio : undefined
  }

  setCar(sound: EngineSound) {
    this.sound = sound
    const changed = this.studio?.motor.setSound(sound)
    // In the garage a car introduces itself
    if (changed && this.scene === 'menu') this.live?.motor.rev(0.85, 0.42)
  }

  /** Once per picture, or in several smaller steps. */
  update({ dt, speed, boost, tunnel, idle, progress }: AudioState) {
    const studio = this.live
    if (!studio) return
    const { desk, motor, air, music } = studio
    this.carLevel += (CAR_LEVEL[this.scene] - this.carLevel) * (1 - Math.exp(-dt / 0.25))
    desk.setTunnel(tunnel)
    motor.update(dt, speed, boost, this.carLevel)
    air.update(dt, speed, boost, tunnel, this.carLevel)
    if (this.scene === 'race') music.play(idle ? 'wait' : 'drive')
    music.update(dt, tunnel, progress)
  }

  /** What is going on. In `silence` (pause, another tab) everything stops and later goes on. */
  play(what: Scene) {
    if (what === this.scene) return
    this.scene = what
    this.wake()
    if (what === 'menu') this.studio?.music.play('calm')
    if (what === 'finish') this.studio?.music.play('end')
  }

  /** Red start light `n` (1 to 3), then `go`. */
  countdown(n: number) {
    this.live?.effects.countdown(n)
    this.live?.motor.rev(0.35 + n * 0.12, 0.2)
  }
  go() {
    this.live?.effects.go()
    this.studio?.music.play('drive')
  }

  /** `combo` right answers in a row, from 1. */
  right(combo: number) {
    this.live?.effects.right(combo)
  }
  wrong() {
    this.live?.effects.wrong()
  }
  nitro() {
    this.live?.effects.nitro()
  }
  /** A rival goes by; `side` is -1 on the left to 1 on the right. */
  pass(side: number) {
    this.live?.effects.pass(side, this.live.motor.rival)
  }
  /** Fanfare and the last chords of the music. */
  finish(place: number) {
    this.live?.effects.finish(place)
    this.play('finish')
  }

  /** Turn everything down for a moment, so that a spoken word is heard. */
  duck(seconds: number) {
    this.live?.desk.duck(seconds)
  }

  dispose() {
    clearTimeout(this.sleep)
    this.studio?.context.close().catch(() => undefined)
    this.studio = undefined
  }
}
