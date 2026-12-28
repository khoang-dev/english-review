import { Color, MathUtils, Vector3 } from 'three'
import { frameAt } from '../track'
import type { Lights } from './lights'
import { KIND, TINT } from './lights'
import { Piece } from './pool'

type Shell = 'ball' | 'two' | 'willow' | 'ring' | 'palm'

interface Shot {
  /** Seconds after the start. */
  at: number
  kind: Shell
  color: string
  second: string
  /** Metres ahead, to the right, and above the road. */
  place: [ahead: number, side: number, height: number]
  size: number
}

const GOLD = '#ffb648'

/** First shots right in front, wide ones as the camera goes round, a finale of willows. */
const SHOW: Shot[] = [
  { at: 0.2, kind: 'ball', color: '#ff3f8e', second: GOLD, place: [330, -34, 105], size: 46 },
  { at: 0.9, kind: 'two', color: '#37c8ff', second: '#ff4fa3', place: [380, 48, 128], size: 54 },
  { at: 1.7, kind: 'willow', color: GOLD, second: GOLD, place: [350, 4, 138], size: 46 },
  { at: 2.3, kind: 'ring', color: '#9d7bff', second: '#4fe3ff', place: [310, -72, 98], size: 40 },
  { at: 2.9, kind: 'ball', color: '#43f0b4', second: '#ffffff', place: [400, 92, 118], size: 52 },
  { at: 3.7, kind: 'palm', color: '#ff8b3d', second: GOLD, place: [340, -18, 118], size: 58 },
  { at: 4.3, kind: 'two', color: '#ff3f8e', second: '#8f7bff', place: [420, 150, 135], size: 60 },
  { at: 4.8, kind: 'ball', color: '#4fd2ff', second: '#ffffff', place: [360, -120, 125], size: 50 },
  { at: 5.6, kind: 'willow', color: GOLD, second: '#ffe2a8', place: [370, 44, 145], size: 54 },
  { at: 6.1, kind: 'ring', color: '#ff5f9e', second: GOLD, place: [320, -52, 112], size: 44 },
  { at: 6.7, kind: 'willow', color: '#ffc766', second: GOLD, place: [360, -90, 140], size: 52 },
  { at: 7.1, kind: 'two', color: '#b18cff', second: '#ff4fa3', place: [350, 8, 122], size: 64 },
  { at: 7.4, kind: 'willow', color: GOLD, second: '#fff0c8', place: [390, 100, 150], size: 60 },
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
    const { position, forward, right } = frameAt(s)
    const ahead = new Vector3(forward.x, 0, forward.z).normalize()
    const side = new Vector3(right.x, 0, right.z).normalize()
    SHOW.forEach((shot, i) => {
      if (this.calm && i % 2) return
      const [far, across, height] = shot.place
      this.burst.copy(position).addScaledVector(ahead, far).addScaledVector(side, across)
      this.burst.y += height
      this.fire(shot)
    })
  }

  private fire({ at, kind, color, second, size }: Shot) {
    const { piece, lights, burst } = this
    const RISE = 1.15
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
    piece.place.y -= 88
    piece.speed.set(0, 88 / reach, 0)
    lights.add(piece, KIND.streak, main.set(GOLD), 2.2, 0.32, 0.4, TINT.glitter)
    main.set(color)

    piece.delay = at + RISE
    piece.speed.set(0, 0, 0)
    piece.place.copy(burst)
    if (!this.calm) {
      piece.life = 0.5
      lights.add(piece, KIND.glow, main, 0.5, size * 0.7, size * 1.9)
      piece.life = 0.22
      lights.add(piece, KIND.glow, main.set('#ffffff'), 3, 4, 12)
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
        kind === 'palm' ? 0.6 : 0.34,
        tail,
        tint,
        pack(this.second),
      )
    }
  }
}
