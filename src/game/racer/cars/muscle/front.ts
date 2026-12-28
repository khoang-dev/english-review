import { BoxGeometry, CatmullRomCurve3, MeshStandardMaterial, Vector3 } from 'three'
import type { Material } from 'three'
import { softBox } from '../../kit/geometry'
import type { Trims } from '../../kit/materials'
import { shift } from './form'
import { frame, rimLoop } from './frame'
import type { Opening } from './frame'
import { bend, bent, fill, oval, round, sweep } from './shapes'
import type { Flat, Parts } from './shapes'
import { bead, steps } from './surface'
import type { Spot } from './surface'

/** The nose: a wide mouth with the grille and four round lamps deep inside, bumper and apron. */

const MOUTH: Opening = {
  half: 0.77,
  low: 0.48,
  high: (x) => 0.727 - 0.016 * (Math.abs(x) / 0.7) ** 2,
  radius: 0.075,
}

/** A bumper seen from above, from the middle to its end at the side: `[x, z]`. */
export function blade(points: Flat[], y: number): Vector3[] {
  const right = points.map(([x, z]) => new Vector3(x, y, z))
  const left = points.slice(1).map(([x, z]) => new Vector3(-x, y, z))
  return new CatmullRomCurve3([...left.reverse(), ...right], false, 'centripetal').getPoints(38)
}

/** Thinner towards both ends of a bumper. */
export const tapered = (t: number) => {
  const end = Math.min(t, 1 - t) / 0.03
  return end >= 1 ? 1 : 0.45 + 0.55 * Math.sqrt(1 - (1 - end) ** 2)
}

export function buildFront(parts: Parts, coat: Material, stripes: Material, trims: Trims) {
  const glass = new MeshStandardMaterial({
    color: '#dce8f6',
    roughness: 0.04,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  })
  const {
    coat: skin,
    stripes: lines,
    inner,
    face,
  } = frame(-1, MOUTH, {
    roll: [0.03, 0.018],
    lip: 0.01,
    depth: 0.17,
  })
  parts.both(coat, skin)
  parts.both(stripes, lines)
  parts.both(trims.dark, inner)
  const facing = (x: number, y: number, back: number): Spot =>
    bend({ at: new Vector3(x, y, face + back), up: new Vector3(0, 0, -1) })

  const loop = rimLoop(MOUTH, -0.006)
  parts.add(
    trims.chrome,
    bead(
      loop.map(([x, y]) => facing(x, y, 0.001)),
      0.017,
      0.008,
      { closed: true },
    ),
  )

  // Grille: thin bars across, thinner ones upright, all in the dark
  parts.add(
    trims.dark,
    fill(rimLoop(MOUTH, -0.012), (x, y) => facing(x, y, 0.165), 1),
  )
  const middle = (MOUTH.low + MOUTH.high(0)) / 2
  const tall = MOUTH.high(0) - MOUTH.low
  for (const y of steps(MOUTH.low + 0.02, MOUTH.high(0) - 0.026, 8))
    parts.add(
      trims.gloss,
      bent(new BoxGeometry(1.5, 0.0065, 0.022, 10).translate(0, y, face + 0.143)),
    )
  for (const x of steps(-0.7, 0.7, 24))
    parts.add(
      trims.gloss,
      bent(new BoxGeometry(0.004, tall - 0.03, 0.012).translate(x, middle, face + 0.15)),
    )

  // Two lamps each side; they look straight ahead whatever the bend of the nose
  for (const x of [0.655, 0.475]) {
    const y = middle - 0.004
    const z = face + shift(x, y, face) + 0.048
    parts.both(
      trims.chrome,
      round(
        [
          [0.0655, -0.004],
          [0.0675, 0.006],
          [0.073, 0.0125],
          [0.081, 0.012],
          [0.0865, 0.004],
          [0.088, -0.012],
          [0.088, -0.05],
        ],
        -1,
        22,
      ).translate(x, y, z),
    )
    // A stepped reflector with the bulb behind a cap, under a dome of glass
    parts.both(
      trims.headlight,
      round(
        [
          [0.066, -0.002],
          [0.058, -0.012],
          [0.056, -0.011],
          [0.046, -0.021],
          [0.044, -0.02],
          [0.03, -0.029],
          [0, -0.032],
        ],
        -1,
      ).translate(x, y, z),
    )
    parts.both(
      trims.chrome,
      round(
        [
          [0.019, -0.034],
          [0.018, -0.012],
          [0.011, -0.005],
          [0, -0.003],
        ],
        -1,
        14,
      ).translate(x, y, z),
    )
    parts.both(
      glass,
      round(
        [
          [0.067, 0.001],
          [0.056, 0.0085],
          [0.036, 0.0145],
          [0.016, 0.0175],
          [0, 0.018],
        ],
        -1,
      ).translate(x, y, z),
    )
  }

  // The sun goes down in the badge
  const badge = face + shift(0, middle, face) + 0.088
  parts.add(
    trims.chrome,
    round(
      [
        [0.036, 0],
        [0.038, 0.007],
        [0.043, 0.007],
        [0.046, 0],
        [0.046, -0.02],
      ],
      -1,
    ).translate(0, middle, badge),
    new BoxGeometry(0.074, 0.005, 0.01).translate(0, middle - 0.008, badge),
    new BoxGeometry(0.06, 0.004, 0.01).translate(0, middle - 0.018, badge),
  )
  parts.add(
    trims.indicator,
    fill(
      steps(0, Math.PI, 10).map((angle) => [
        Math.cos(angle) * 0.03,
        middle - 0.004 + Math.sin(angle) * 0.03,
      ]),
      (x, y) => ({ at: new Vector3(x, y, badge), up: new Vector3(0, 0, -1) }),
      1,
    ),
  )
  parts.add(
    trims.gloss,
    round(
      [
        [0, -0.004],
        [0.04, -0.004],
      ],
      -1,
    ).translate(0, middle, badge),
  )

  // Bumper that wraps around the corners, with two uprights
  const path = blade(
    [
      [0, -2.366],
      [0.34, -2.358],
      [0.62, -2.33],
      [0.79, -2.282],
      [0.873, -2.2],
      [0.903, -2.08],
      [0.916, -1.97],
    ],
    0.45,
  )
  parts.add(trims.chrome, sweep(path, oval(0.04, 0.094, 3), tapered))
  for (const x of [-0.36, 0.36])
    parts.add(trims.chrome, softBox(0.05, 0.14, 0.05, 0.022, 2).translate(x, 0.45, -2.362))

  // Small round lamps under the bumper, and a dark lip that keeps the nose down
  const lampY = 0.362
  const lampX = 0.6
  parts.both(
    trims.indicator,
    round(
      [
        [0, 0.01],
        [0.02, 0.007],
        [0.032, 0],
      ],
      -1,
      18,
    ).translate(lampX, lampY, face + shift(lampX, lampY, face) - 0.007),
  )
  parts.both(
    trims.chrome,
    round(
      [
        [0.031, 0],
        [0.034, 0.008],
        [0.04, 0.007],
        [0.042, -0.02],
      ],
      -1,
      18,
    ).translate(lampX, lampY, face + shift(lampX, lampY, face) - 0.007),
  )
  const lip = blade(
    [
      [0, -2.272],
      [0.36, -2.266],
      [0.62, -2.244],
      [0.775, -2.18],
      [0.83, -2.06],
      [0.856, -1.9],
    ],
    0.278,
  )
  parts.add(
    trims.plastic,
    sweep(lip, [
      [-0.012, 0.03],
      [0.004, 0.03],
      [0.012, 0],
      [0.026, -0.036],
      [0.02, -0.042],
      [-0.012, -0.03],
    ]),
  )
}
