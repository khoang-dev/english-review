import { CanvasTexture, MeshStandardMaterial, SRGBColorSpace, Vector3 } from 'three'
import type { Material } from 'three'
import { softBox } from '../../kit/geometry'
import type { Trims } from '../../kit/materials'
import { place, shift } from './form'
import { frame, rimLoop } from './frame'
import type { Opening } from './frame'
import { blade, tapered } from './front'
import { bend, fill, outline, oval, round, sweep } from './shapes'
import type { Parts } from './shapes'
import { bead, sheet, steps } from './surface'
import type { Spot } from './surface'

/** The tail: a black panel with six upright lamps under the spoiler, bumper, pipes. */

const PANEL: Opening = {
  half: 0.805,
  low: 0.665,
  high: (x) => 0.925 - 0.022 * (Math.abs(x) / 0.75) ** 2,
  radius: 0.035,
}
const LAMPS = [0.695, 0.57, 0.445]
const LAMP = { width: 0.092, low: 0.7, high: 0.878 }

/** Ends of the exhaust pipes, two at each side. */
export const PIPES = [-0.625, -0.53, 0.53, 0.625].map((x) => new Vector3(x, 0.302, 2.352))
/** The outer lamp on the right. */
export const OUTER = place(LAMPS[0]!, (LAMP.low + LAMP.high) / 2, 2.335)

/** A number plate for this game. */
function createPlate(): MeshStandardMaterial {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const pen = canvas.getContext('2d')!
  const sky = pen.createLinearGradient(0, 0, 0, 128)
  sky.addColorStop(0, '#fdf3dc')
  sky.addColorStop(1, '#ffc48a')
  pen.fillStyle = sky
  pen.fillRect(0, 0, 256, 128)
  pen.fillStyle = '#ef6a3a'
  pen.beginPath()
  pen.arc(128, 34, 20, Math.PI, 0)
  pen.fill()
  pen.fillStyle = '#1c2c5c'
  pen.textAlign = 'center'
  pen.font = '900 62px "Nunito Variable", sans-serif'
  pen.fillText('SUN 69', 128, 98)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return new MeshStandardMaterial({ map, roughness: 0.45 })
}

export function buildRear(parts: Parts, coat: Material, stripes: Material, trims: Trims) {
  const {
    coat: skin,
    stripes: lines,
    face,
  } = frame(1, PANEL, {
    roll: [0.022, 0.012],
    lip: 0.008,
    depth: 0.05,
  })
  parts.both(coat, skin)
  parts.both(stripes, lines)
  const facing = (x: number, y: number, out: number): Spot =>
    bend({ at: new Vector3(x, y, face + out), up: new Vector3(0, 0, 1) })

  parts.add(
    trims.gloss,
    fill(rimLoop(PANEL, -0.012), (x, y) => facing(x, y, -0.032), 3),
  )
  parts.add(
    trims.chrome,
    bead(
      rimLoop(PANEL, 0.006).map(([x, y]) => facing(x, y, -0.03)),
      0.012,
      0.007,
      { closed: true, sides: 3 },
    ),
  )
  for (const x of LAMPS) {
    const { width, low, high } = LAMP
    const w = width / 2
    const y = (low + high) / 2
    const h = (high - low) / 2
    const loop = outline(
      [
        [x - w, low, 0.02],
        [x + w, low, 0.02],
        [x + w, high, 0.02],
        [x - w, high, 0.02],
      ],
      0.05,
    )
    parts.both(
      trims.chrome,
      bead(
        loop.map(([a, b]) => facing(a, b, -0.031)),
        0.013,
        0.016,
        { closed: true },
      ),
    )
    // Three lenses above each other, each a little domed
    const third = (2 * h - 0.02) / 3
    for (const i of [-1, 0, 1]) {
      const centre = y + i * (third + 0.002)
      const lens = (u: number, v: number) => {
        const out = 0.013 * (1 - (0.8 * u) ** 4) * (1 - (0.85 * v) ** 2)
        return facing(x + u * (w - 0.004), centre + (v * third) / 2, -0.03 + out).at
      }
      parts.both(trims.taillight, sheet(lens, steps(-1, 1, 4), steps(-1, 1, 4)))
    }
  }

  // Fuel cap in the middle
  const capY = 0.79
  const cap = face + shift(0, capY, face) - 0.032
  parts.add(
    trims.chrome,
    round(
      [
        [0, 0.03],
        [0.024, 0.029],
        [0.03, 0.024],
        [0.044, 0.022],
        [0.05, 0.027],
        [0.06, 0.026],
        [0.066, 0.018],
        [0.068, 0],
      ],
      1,
      32,
    ).translate(0, capY, cap),
    softBox(0.062, 0.012, 0.014, 0.005, 1).translate(0, capY, cap + 0.032),
  )

  // Bumper, number plate and small reversing lamps
  const path = blade(
    [
      [0, 2.364],
      [0.36, 2.358],
      [0.64, 2.337],
      [0.82, 2.294],
      [0.908, 2.21],
      [0.94, 2.09],
      [0.952, 1.98],
    ],
    0.602,
  )
  parts.add(trims.chrome, sweep(path, oval(0.042, 0.098, 3), tapered))
  const plate = createPlate()
  const plateAt = (u: number, v: number) => {
    const y = 0.455 + v * 0.068
    return new Vector3(u * 0.136, y, face + shift(0, y, face) + 0.012)
  }
  const board = sheet(plateAt, [-1, 1], [-1, 1])
  const uv = [0, 0, 0, 1, 1, 1, 1, 0]
  board.setAttribute('uv', board.getAttribute('position').clone())
  parts.add(plate, plated(board, uv))
  parts.add(
    trims.chrome,
    bead(
      outline([
        [-0.142, 0.381, 0.012],
        [0.142, 0.381, 0.012],
        [0.142, 0.529, 0.012],
        [-0.142, 0.529, 0.012],
      ]).map(([x, y]) => ({
        at: new Vector3(x, y, face + shift(0, y, face) + 0.008),
        up: new Vector3(0, 0, 1),
      })),
      0.012,
      0.009,
      { closed: true, sides: 3 },
    ),
  )

  // Pipes, and the dark things they come from
  for (const end of PIPES) {
    parts.add(
      trims.chrome,
      round(
        [
          [0.034, -0.42],
          [0.036, -0.004],
          [0.034, 0],
          [0.031, -0.002],
          [0.03, -0.09],
        ],
        1,
        20,
      ).translate(end.x, end.y, end.z),
    )
    parts.add(
      trims.dark,
      round(
        [
          [0, -0.088],
          [0.031, -0.088],
        ],
        1,
        12,
      ).translate(end.x, end.y, end.z),
    )
  }
  parts.add(
    trims.plastic,
    softBox(0.8, 0.15, 0.5, 0.04, 1).translate(0, 0.33, 2),
    softBox(1.2, 0.09, 0.09, 0.04, 1).translate(0, 0.36, 1.335),
  )
}

/** Gives the four corners of a flat board their place in the picture. */
function plated(board: ReturnType<typeof sheet>, uv: number[]) {
  const position = board.getAttribute('position')
  const map = board.getAttribute('uv').clone()
  const values = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    values[i * 2] = position.getX(i) > 0 ? 1 : 0
    values[i * 2 + 1] = position.getY(i) > 0.455 ? 1 : 0
  }
  void uv
  void map
  return board
}
