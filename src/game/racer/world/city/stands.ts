import { Color, InstancedBufferAttribute, InstancedMesh, Matrix4 } from 'three'
import { FINISH } from '../../track'
import type { Detail } from '../../types'
import { Dice } from './dice'
import { KERB } from './ground'
import type { Kit } from './houses'
import { lightU, lightV } from './light'
import { createPaintMaterial } from './paint'
import type { CityUniforms } from './paint'
import { SIDES, standing, within } from './place'
import type { Side } from './place'
import { STANDS } from './plan'
import { Shapes } from './shapes'

/** Stands full of people on both sides of the finish, with flags and the flashes of cameras. */

const ROWS = 5
const STEP = { deep: 0.85, high: 0.52 } as const
const FIRST = 9.9
const CLOTHES = [
  '#ff4f7a',
  '#ffd23f',
  '#38c6ff',
  '#f4f2ff',
  '#7d5bff',
  '#2fd39a',
  '#ff8a3c',
  '#3d4468',
]

/** The legs of the finish arch stand between the stands. */
const PARTS = [
  [STANDS.from, FINISH - 7],
  [FINISH + 7, STANDS.to],
] as const

/** Local x points away from the road on the right side and towards it on the left. */
const out = (side: Side, metres: number) => side * metres

export function buildStands({ shapes, glows, light, signs }: Kit) {
  const dice = new Dice(41)
  for (const side of SIDES) {
    for (const [from, to] of PARTS) {
      // Slices of 8 m follow the road
      for (let s = from; s < to - 1; s += 8) {
        const long = Math.min(8, to - s)
        const at = standing(s, side * FIRST, KERB)
        const box = (a: number, b: number, y0: number, y1: number, z0 = -long, z1 = 0) =>
          shapes.box(
            Math.min(out(side, a), out(side, b)),
            Math.max(out(side, a), out(side, b)),
            y0,
            y1,
            z0,
            z1,
          )
        shapes.at(at)
        for (let row = 0; row < ROWS; row++) {
          shapes.color(row % 2 ? '#4a4a66' : '#3c3c56')
          box(row * STEP.deep, (row + 1) * STEP.deep, 0, 0.55 + row * STEP.high)
        }
        shapes.color('#e9e6f5').box(...edge(side, -0.62, -0.54), 0, 1, -long, 0)
        shapes
          .color(s % 16 < 8 ? '#ff3f94' : '#2f8bff', 0.9)
          .box(...edge(side, -0.66, -0.62), 0.15, 0.85, -long + 0.2, -0.2)
        shapes.color('#23263a')
        box(4.35, 4.5, 0, 6.6, -0.2, 0)
        box(-0.2, 4.6, 6.6, 6.8)
        shapes.color('#ffe9cf', 5)
        box(0, 0.14, 6.52, 6.6)
        // A flag on every post, blown to the back
        const color = dice.pick(CLOTHES)
        shapes.color('#d8d4e8').post(out(side, 4.4), -0.1, 6.8, 9.6, 0.04, 0.03, 4)
        shapes.color(color, 0.35)
        for (const turn of [0, 1])
          for (let k = 0; k < 3; k++) {
            const wave = [0, 0.22, 0.05, 0.3]
            const x = out(side, 4.4)
            const [a, b] = turn ? [k + 1, k] : [k, k + 1]
            shapes.quad(
              [x + wave[a]!, 8.4 - a * 0.05, a * 0.62],
              [wave[b]! - wave[a]!, (a - b) * 0.05, (b - a) * 0.62],
              [0, 1.05, 0],
            )
          }
        light.add(side, s + 4, 3, new Color('#ffdcb8'), 0.9, 7)
      }
    }
    for (let i = 0; i < 90; i++) {
      const [from, to] = dice.pick(PARTS)
      const row = dice.whole(0, ROWS - 1)
      const at = standing(
        dice.range(from, to),
        side * (FIRST + (row + 0.4) * STEP.deep),
        2 + row * STEP.high,
      )
      glows.add(at.origin, '#e8f2ff', dice.range(0.9, 1.7), 3.2, {
        blink: 'flash',
        phase: dice.next(),
      })
    }
    const board = within(standing(STANDS.from - 0.5, side * (FIRST + 2.1), KERB), 0, 3.6, 0)
    shapes.at(board).color('#0e0f1a').box(-2.1, 2.1, -0.1, 1.15, -0.2, 0)
    signs.add(
      board,
      [-2, 0, 0.05, 4, 1],
      { sheet: 'wide', name: side < 0 ? 'dream' : 'never' },
      ['#ffe2a8', '#ff4fa8', '#000'],
      { power: 0.8 },
    )
  }
}

const edge = (side: Side, a: number, b: number) =>
  [Math.min(side * a, side * b), Math.max(side * a, side * b)] as const

/** Somebody who cheers; the shader makes them jump and wave. */
function fan() {
  const origin = standing(FINISH, 0)
  origin.origin.set(0, 0, 0)
  origin.x.set(1, 0, 0)
  origin.z.set(0, 0, 1)
  const shapes = new Shapes().at({ ...origin, y: origin.y.clone() })
  shapes.color('#ffffff').post(0, 0, 0, 1.05, 0.24, 0.17, 5, true)
  shapes.color('#d9a27c', 0.12).ball(0, 1.24, 0, 0.13, 1.15, 5, 3)
  shapes.color('#ffffff').rod([-0.2, 0.95, 0], [-0.34, 1.5, 0.05], 0.055, 3)
  shapes.rod([0.2, 0.95, 0], [0.32, 1.52, 0.05], 0.055, 3)
  return shapes.build()
}

const CHEER = /* glsl */ `
  float beat = uTime * (4.0 + 3.0 * fract(spot.z * 7.0)) + spot.z * 40.0;
  corner.y += max(0.0, sin(beat)) * 0.16 * spot.w;
  corner.x += sin(beat * 0.7) * 0.12 * smoothstep(0.9, 1.5, corner.y) * spot.w;
`

export function createCrowd(uniforms: CityUniforms, { density, calm }: Detail): InstancedMesh {
  const dice = new Dice(12)
  const places: Matrix4[] = []
  const spots: number[] = []
  const colors: Color[] = []
  for (const side of SIDES)
    for (const [from, to] of PARTS)
      for (let row = 0; row < ROWS; row++)
        for (let s = from + 0.6; s < to - 0.4; s += 0.8 / density) {
          if (dice.chance(0.1)) continue
          const at = standing(
            s + dice.range(-0.12, 0.12),
            side * (FIRST + (row + 0.45) * STEP.deep),
            KERB + 0.55 + row * STEP.high,
            (side * Math.PI) / 2 + dice.range(-0.4, 0.9) * side * -1,
          )
          const tall = dice.range(0.9, 1.12)
          places.push(
            new Matrix4()
              .makeBasis(at.x, at.y, at.z)
              .scale(at.x.clone().setScalar(tall))
              .setPosition(at.origin),
          )
          spots.push(lightU(s), lightV(side, 2 + row), dice.next(), calm ? 0.25 : 1)
          colors.push(new Color(dice.pick(CLOTHES)).multiplyScalar(dice.range(0.3, 0.75)))
        }
  const geometry = fan()
  geometry.deleteAttribute('street')
  geometry.setAttribute('spot', new InstancedBufferAttribute(new Float32Array(spots), 4))
  const crowd = new InstancedMesh(
    geometry,
    createPaintMaterial(uniforms, { move: CHEER }),
    places.length,
  )
  places.forEach((place, i) => {
    crowd.setMatrixAt(i, place)
    crowd.setColorAt(i, colors[i]!)
  })
  crowd.computeBoundingSphere()
  return crowd
}
