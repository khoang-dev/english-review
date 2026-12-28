import { Color, MathUtils, Vector3 } from 'three'
import { landAt, pointAt, RAIL_X, roadHeight } from '../track'
import type { Lights } from './lights'
import { KIND, TINT } from './lights'
import { CANNONS } from './paper'
import { Piece } from './pool'

type Shell = 'ball' | 'two' | 'willow' | 'ring' | 'palm'

interface Shot {
  /** Seconds after the start; less than 0 is already on its way up. */
  at: number
  kind: Shell
  color: string
  second: string
  /** Metres ahead, to the right, and above the road. */
  place: [ahead: number, side: number, height: number]
  size: number
}

const GOLD = '#ffb648'

/**
 * The first ones burst low between the houses, right in front of the car, then come big ones over
 * the roofs, and low ones again at the end of the street, where the car stops.
 */
const SHOW: Shot[] = [
  { at: -0.75, kind: 'ball', color: '#ff3f8e', second: GOLD, place: [125, -5, 52], size: 30 },
  { at: -0.35, kind: 'two', color: '#37c8ff', second: '#ff4fa3', place: [165, 6, 62], size: 34 },
  { at: 0.2, kind: 'willow', color: GOLD, second: GOLD, place: [195, 0, 70], size: 36 },
  { at: 0.9, kind: 'ball', color: '#43f0b4', second: '#ffffff', place: [235, -7, 60], size: 32 },
  { at: 1.5, kind: 'two', color: '#9d7bff', second: '#4fe3ff', place: [380, 60, 150], size: 72 },
  { at: 2.3, kind: 'palm', color: '#ff8b3d', second: GOLD, place: [350, 6, 50], size: 30 },
  { at: 3.3, kind: 'ring', color: '#ff5f9e', second: GOLD, place: [300, -6, 46], size: 20 },
  { at: 3.9, kind: 'ball', color: '#4fd2ff', second: '#ffffff', place: [410, 4, 48], size: 27 },
  { at: 4.4, kind: 'willow', color: GOLD, second: '#ffe2a8', place: [360, -80, 150], size: 76 },
  { at: 5, kind: 'two', color: '#b18cff', second: '#ff4fa3', place: [400, -4, 46], size: 28 },
  { at: 5.8, kind: 'ball', color: '#ff3f8e', second: '#8f7bff', place: [430, 8, 52], size: 30 },
  { at: 6.5, kind: 'willow', color: '#ffc766', second: GOLD, place: [410, 0, 58], size: 32 },
  { at: 7.1, kind: 'two', color: '#43f0b4', second: '#ffffff', place: [420, -9, 46], size: 27 },
  { at: 7.6, kind: 'willow', color: GOLD, second: '#fff0c8', place: [400, 6, 60], size: 36 },
]

const pack = (color: Color) =>
  Math.floor(color.r * 255) + Math.floor(color.g * 255) * 256 + Math.floor(color.b * 255) * 65536

/** Shells one after another above the city. */
export class Fireworks {
  private readonly piece = new Piece()
  private readonly color = new Color()
  private readonly second = new Color()
  private readonly burst = new Vector3()

  constructor(
    private readonly lights: Lights,
    private readonly amount: number,
    private readonly calm: boolean,
  ) {}

  celebrate(s: number) {
    SHOW.forEach((shot, i) => {
      if (this.calm && i % 2) return
      const [ahead, side, height] = shot.place
      landAt(s + ahead, side, roadHeight(s + ahead) + height, this.burst)
      this.fire(shot)
    })
    for (const { ahead, at } of CANNONS)
      for (const side of [-1, 1]) this.fountain(s + ahead, side * (RAIL_X + 0.6), at)
  }

  /** Golden sparks shoot up next to a confetti cannon. */
  private fountain(s: number, x: number, at: number) {
    const { piece, lights, burst } = this
    const gold = this.color.set(GOLD)
    pointAt(s, x, 0.4, burst)
    piece.drag = 0.7
    piece.gravity = 9
    const count = Math.round((this.calm ? 30 : 130) * this.amount)
    for (let i = 0; i < count; i++) {
      piece.place.copy(burst)
      piece.speed.set(
        MathUtils.randFloatSpread(4),
        MathUtils.randFloat(11, 23),
        MathUtils.randFloatSpread(4),
      )
      piece.delay = at + (i / count) ** 1.5 * 2.2
      piece.life = MathUtils.randFloat(0.8, 1.9)
      lights.add(piece, KIND.streak, gold, 8, 0.05, 0.15, TINT.glitter)
    }
    if (this.calm) return
    // The cannon next to it flashes and throws streaks of light over the road
    piece.delay = at
    piece.gravity = 5
    for (let i = 0; i < 16 * this.amount; i++) {
      piece.place.copy(burst)
      piece.speed.set(
        MathUtils.randFloatSpread(9) - Math.sign(x) * 9,
        MathUtils.randFloat(14, 34),
        MathUtils.randFloatSpread(9),
      )
      piece.life = MathUtils.randFloat(0.4, 0.8)
      this.second.set(i % 2 ? '#ff4fa3' : '#4fe3ff')
      lights.add(piece, KIND.streak, this.second, 7, 0.05, 0.12)
    }
    piece.speed.set(0, 0, 0)
    piece.gravity = 0
    piece.life = 0.8
    lights.add(piece, KIND.glow, gold, 2.6, 2.5, 8)
    piece.life = 0.3
    lights.add(piece, KIND.glow, gold.set('#fff1d0'), 6, 0.6, 2.4)
  }

  private fire({ at, kind, color, second, size }: Shot) {
    const { piece, lights, burst } = this
    const RISE = 1.15
    const CLIMB = 70
    const main = this.color.set(color)
    this.second.set(second)
    piece.carry = 0
    // The shell climbs with a golden tail and slows down on its way
    piece.delay = at
    piece.life = RISE
    piece.drag = 1.1
    piece.gravity = 0
    const reach = (1 - Math.exp(-piece.drag * RISE)) / piece.drag
    piece.place.copy(burst)
    piece.place.y -= CLIMB
    piece.speed.set(0, CLIMB / reach, 0)
    lights.add(piece, KIND.streak, main.set(GOLD), 2.2, size * 0.005, 0.4, TINT.glitter)
    main.set(color)

    piece.delay = at + RISE
    piece.speed.set(0, 0, 0)
    piece.place.copy(burst)
    if (!this.calm) {
      piece.life = 0.5
      lights.add(piece, KIND.glow, main, 0.5, size * 0.7, size * 1.9)
      piece.life = 0.22
      lights.add(piece, KIND.glow, main.set('#ffffff'), 3, size * 0.06, size * 0.2)
      main.set(color)
    }

    const heavy = kind === 'willow' || kind === 'palm'
    const count = Math.round(
      { ball: 150, two: 170, willow: 120, ring: 76, palm: 26 }[kind] * this.amount,
    )
    const drag = heavy ? 1.15 : 1.9
    const tilt = MathUtils.randFloat(0.5, 1.2)
    for (let i = 0; i < count; i++) {
      // Even all round; a ring lies on a tilted circle
      const lift = 1 - (2 * (i + 0.5)) / count
      const flat = Math.sqrt(1 - lift * lift)
      const angle = i * 2.39996
      const inner = kind === 'two' && i % 3 === 0
      if (kind === 'ring') {
        const turn = (i / count) * Math.PI * 2
        piece.speed.set(
          Math.cos(turn),
          Math.sin(turn) * Math.cos(tilt),
          Math.sin(turn) * Math.sin(tilt),
        )
      } else piece.speed.set(Math.cos(angle) * flat, lift, Math.sin(angle) * flat)
      const even = heavy ? MathUtils.randFloat(0.55, 1) : MathUtils.randFloat(0.92, 1.03)
      piece.speed.multiplyScalar(size * drag * even * (inner ? 0.5 : 1))
      if (kind === 'palm') piece.speed.y = Math.abs(piece.speed.y) * 0.8 + size * 0.25
      piece.place.copy(burst)
      piece.drag = drag
      piece.gravity = heavy ? 13 : 9
      piece.life = heavy ? MathUtils.randFloat(2.4, 3.8) : MathUtils.randFloat(1.5, 2.3)
      const tail = heavy ? 0.95 : 0.3
      const tint = heavy ? TINT.glitter : TINT.change
      lights.add(
        piece,
        KIND.streak,
        inner ? this.second : main,
        heavy ? 2 : 2.8,
        size * (kind === 'palm' ? 0.009 : 0.0055),
        tail,
        tint,
        pack(this.second),
      )
    }
  }
}
