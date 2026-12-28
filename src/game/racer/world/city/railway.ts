import { Color, Group, MathUtils, Mesh } from 'three'
import type { Material } from 'three'
import type { Kit } from './houses'
import { SIDES, standing, within } from './place'
import { RAILWAY } from './plan'
import { Shapes } from './shapes'

/** The elevated railway over the street: a steel bridge, and a lit train that passes on it. */

const DECK = 9.6
const REACH = 130
const CAR = { length: 18, gap: 0.7, count: 6 } as const
const LONG = CAR.count * (CAR.length + CAR.gap)

export function buildRailway({ shapes, signs, glows, light }: Kit) {
  const at = standing(RAILWAY, 0)
  shapes.at(at).color('#2b3350')
  shapes.box(-REACH, REACH, DECK, DECK + 0.5, -4.4, 4.4)
  for (const z of [-4.5, 4.2]) {
    shapes.color('#3b4668').box(-REACH, REACH, DECK - 0.6, DECK + 1.5, z, z + 0.3)
    for (let x = -60; x <= 60; x += 2.4)
      shapes.box(x - 0.09, x + 0.09, DECK - 0.6, DECK + 1.5, z - 0.12, z + 0.42)
  }
  // Two lines of light under the edge that looks at the traffic
  shapes.color('#28d8ff', 5).box(-46, 46, DECK - 0.72, DECK - 0.6, 4.35, 4.55)
  shapes.color('#ff3f9e', 5).box(-46, 46, DECK + 1.5, DECK + 1.6, 4.35, 4.55)
  shapes.color('#2a3048')
  for (const x of [-60, -36, -13.2, 13.2, 36, 60]) {
    for (const z of [-3, 3]) shapes.box(x - 0.55, x + 0.55, -2, DECK, z - 0.55, z + 0.55)
    shapes.box(x - 0.9, x + 0.9, DECK - 1.3, DECK - 0.5, -4.2, 4.2)
  }
  const colors = ['#ff4fa8', '#2fdcff', '#0b0b16'] as const
  shapes.color('#0d0e18').box(-4.6, 4.6, DECK - 0.35, DECK + 1.95, 4.55, 4.7)
  signs.add(at, [-4.4, DECK - 0.3, 4.75, 8.8, 2.2], { sheet: 'wide', name: 'going' }, colors, {
    power: 1.1,
  })
  for (const x of [-6.8, 6.8]) glows.add(within(at, x, DECK - 0.9, 3).origin, '#ffd9a6', 0.9, 1.4)
  for (const side of SIDES) light.add(side, RAILWAY - 6, 9, new Color('#3fd0ff'), 0.7, 8)
}

/** The train passes whenever the player comes near. */
export class Train {
  readonly group = new Group()
  private way = -REACH - LONG
  private running = false

  constructor(material: Material) {
    const at = standing(RAILWAY, 0)
    const shapes = new Shapes().at({ ...at, origin: at.origin.clone().setScalar(0), height: 9 })
    for (let i = 0; i < CAR.count; i++) {
      const x = i * (CAR.length + CAR.gap)
      const end = x + CAR.length
      shapes.color('#c9d2e6').box(x, end, 0.9, 1.8, -1.45, 1.45)
      shapes.box(x, end, 2.95, 3.5, -1.45, 1.45)
      shapes.color('#ff3f9e', 0.6).box(x, end, 1.5, 1.7, -1.48, 1.48)
      shapes.color('#5a6075').box(x + 0.4, end - 0.4, 3.5, 3.75, -1.1, 1.1)
      shapes.color('#14161f').box(x + 0.6, end - 0.6, 0.2, 0.9, -1.1, 1.1)
      // Windows, with heads of passengers in front of the light
      for (let k = 0; k < 8; k++) {
        const w = x + 0.5 + k * 2.18
        shapes
          .color(k % 3 === 1 ? '#fff6e2' : '#ffe6bd', 2.6)
          .box(w, w + 1.75, 1.85, 2.9, -1.4, 1.4)
        shapes.color('#1a1520')
        for (const dx of [0.35 + (k % 2) * 0.2, 1.15])
          if ((k + i) % 3) {
            shapes.box(w + dx, w + dx + 0.42, 1.85, 2.2, 1.4, 1.43)
            shapes.box(w + dx + 0.1, w + dx + 0.32, 2.2, 2.45, 1.4, 1.43)
          }
      }
      shapes.color('#c9d2e6')
      for (let k = 0; k <= 8; k++)
        shapes.box(x + k * 2.18 + 0.02, x + k * 2.18 + 0.5, 1.8, 2.95, -1.45, 1.45)
    }
    this.group.add(new Mesh(shapes.build(), material))
    this.track = at
  }

  private readonly track

  update(s: number, dt: number) {
    const near = s > RAILWAY - 340 && s < RAILWAY + 60
    if (near && !this.running) this.way = MathUtils.lerp(-LONG - 70, 10, (s - RAILWAY + 340) / 340)
    this.running = near
    if (!near) return
    this.way += dt * 17
    this.group.position
      .copy(this.track.origin)
      .addScaledVector(this.track.x, this.way)
      .setY(this.track.origin.y + DECK + 0.3)
  }
}
