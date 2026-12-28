import { CatmullRomCurve3, SphereGeometry, TubeGeometry, Vector3 } from 'three'
import { pipe, skin, softBox } from '../../kit/geometry'
import type { Point } from '../../kit/geometry'
import { cover, openingEdge } from './hull'
import type { Add, Looks } from './looks'
import { Blade, Sheet, arm, both, field, steps } from './surface'

/** Rings of the helmet from the top down: height, half width, reach to the front and the back. */
const HELMET: [y: number, half: number, front: number, back: number][] = [
  [0.866, 0.07, 0.07, 0.08],
  [0.85, 0.118, 0.12, 0.135],
  [0.79, 0.138, 0.146, 0.165],
  [0.73, 0.14, 0.158, 0.165],
  [0.67, 0.134, 0.17, 0.145],
  [0.628, 0.118, 0.158, 0.11],
  [0.615, 0.09, 0.12, 0.085],
]
const HEAD_Z = -0.02

const helmet = new Sheet([
  Array.from({ length: 7 }, (): Point => [0, 0.866, HEAD_Z]),
  ...HELMET.map(([y, half, front, back]): Point[] => [
    [0, y, HEAD_Z + back],
    [half * 0.6, y, HEAD_Z + back],
    [half * 1.06, y, HEAD_Z + back * 0.62],
    [half * 1.1, y, HEAD_Z],
    [half * 1.04, y, HEAD_Z - front * 0.62],
    [half * 0.55, y, HEAD_Z - front],
    [0, y, HEAD_Z - front],
  ]),
])

function addDriver(add: Add, looks: Looks) {
  add(
    looks.coat,
    both(
      field(helmet.mesh(steps(18), steps(16)), (x, y, z) => [
        Math.min((0.02 - Math.abs(x)) * 2.2, 0.6),
        Math.max(0.645 - y, (0.64 - y - 0.4 * (z - HEAD_Z)) * 0.8),
      ]),
    ),
  )
  // The visor and its dark seal follow the shell a few millimetres above it
  const from = helmet.column(0.5, { x: 9 }, 0, 0.56)
  const band = (top: number, low: number, side: number, lift: number) =>
    both(helmet.mesh(steps(6, top, low), steps(12, side, 1), lift))
  add(looks.gloss, band(0.37, 0.67, from - 0.03, 0.0015))
  add(looks.visor, band(0.395, 0.635, from, 0.004))

  add(
    looks.suit,
    softBox(0.4, 0.2, 0.26, 0.09, 3).translate(0, 0.49, 0.05),
    both(
      pipe(
        [
          [0.17, 0.55, 0.03],
          [0.205, 0.52, -0.12],
          [0.17, 0.545, -0.24],
          [0.128, 0.592, -0.315],
        ],
        0.04,
        8,
        12,
      ),
    ),
  )
  add(
    looks.plastic,
    both(new SphereGeometry(1, 12, 8).scale(0.034, 0.045, 0.042).translate(0.122, 0.598, -0.325)),
    // Collar, and belts over the shoulders
    pipe(
      [
        [0.13, 0.605, -0.06],
        [0.12, 0.61, 0.08],
        [0, 0.612, 0.13],
        [-0.12, 0.61, 0.08],
        [-0.13, 0.605, -0.06],
      ],
      0.028,
      8,
      20,
    ),
    both(arm([0.075, 0.585, 0.12], [0.07, 0.592, -0.1], 0.05, 0.02)),
  )
}

function addSteeringWheel(add: Add, looks: Looks) {
  const tilt = (y: number) => -0.335 - (y - 0.6) * 0.4
  const grip = (x: number, y: number): Point => [x, y, tilt(y) + 0.008]
  add(
    looks.carbon,
    softBox(0.21, 0.115, 0.022, 0.01, 2).rotateX(-0.38).translate(0, 0.603, -0.338),
    both(
      pipe(
        [grip(0.1, 0.655), grip(0.133, 0.64), grip(0.138, 0.6), grip(0.112, 0.553)],
        0.014,
        7,
        12,
      ),
    ),
    pipe(
      [
        [0, 0.595, -0.34],
        [0, 0.55, -0.55],
      ],
      0.022,
      8,
      2,
    ),
  )
  add(
    looks.indicator,
    softBox(0.09, 0.042, 0.006, 0.003, 1).rotateX(-0.38).translate(0, 0.619, -0.331),
  )
  add(
    looks.ink,
    ...[-0.08, -0.064, 0.064, 0.08].flatMap((x) =>
      [0.58, 0.602].map((y) => new SphereGeometry(0.0055, 6, 4).translate(x, y, tilt(y) + 0.013)),
    ),
  )
}

function addHalo(add: Add, looks: Looks) {
  const right: Point[] = [
    [0.2, 0.6, 0.37],
    [0.262, 0.725, 0.28],
    [0.29, 0.815, 0.13],
    [0.29, 0.865, -0.08],
    [0.25, 0.89, -0.27],
    [0.14, 0.893, -0.4],
  ]
  const hoop: Point[] = [
    ...right,
    [0, 0.892, -0.445],
    ...right.map(([x, y, z]): Point => [-x, y, z]).reverse(),
  ]
  add(
    looks.carbon,
    pipe(hoop, 0.0225, 10, 52),
    new Blade(
      [
        { a: [0, 0.6, -0.76], b: [0, 0.6, -0.6], thick: 0.026 },
        { a: [0, 0.7, -0.66], b: [0, 0.7, -0.545], thick: 0.021 },
        { a: [0, 0.83, -0.53], b: [0, 0.82, -0.44], thick: 0.022 },
        { a: [0, 0.9, -0.465], b: [0, 0.885, -0.42], thick: 0.03 },
      ],
      true,
    ).mesh(8, 3),
  )
  // A stripe of the second colour along the front of the hoop
  const curve = new CatmullRomCurve3(hoop.map((point) => new Vector3(...point)))
  const stripe = steps(32, 0.24, 0.76).map((t) => {
    const point = curve.getPointAt(t)
    const outwards = new Vector3(point.x, 0, point.z + 0.05).normalize()
    return [0.75, 0.25, -0.25].map((angle) =>
      point
        .clone()
        .addScaledVector(outwards, Math.cos(angle) * 0.0252)
        .add(new Vector3(0, Math.sin(angle) * 0.0252, 0)),
    )
  })
  add(
    looks.coat,
    field(skin(stripe), () => [1, -1]),
  )
}

function addTub(add: Add, looks: Looks) {
  const edge = openingEdge()
  const flip = (point: Vector3) => new Vector3(-point.x, point.y, point.z)
  const rim = [...edge.slice(1).reverse(), ...edge.map(flip)]
  add(looks.gloss, new TubeGeometry(new CatmullRomCurve3(rim), 60, 0.0095, 7))
  const wall = rim.map((point) =>
    [
      [1, 0],
      [0.95, 0.03],
      [0.9, 0.3],
      [0, 0.31],
    ].map(
      ([scale, down]) =>
        new Vector3(
          point.x * scale!,
          point.y - down!,
          (point.z + 0.15) * (0.5 + scale! / 2) - 0.15,
        ),
    ),
  )
  add(looks.dark, skin(wall))
  // The headrest wraps round the helmet from behind
  add(
    looks.plastic,
    new TubeGeometry(
      new CatmullRomCurve3(
        [
          [0.198, 0.648, -0.2],
          [0.196, 0.672, -0.08],
          [0.188, 0.684, 0.06],
          [0.12, 0.69, 0.16],
          [0, 0.692, 0.182],
          [-0.12, 0.69, 0.16],
          [-0.188, 0.684, 0.06],
          [-0.196, 0.672, -0.08],
          [-0.198, 0.648, -0.2],
        ].map((point) => new Vector3().fromArray(point)),
      ),
      40,
      0.034,
      9,
    ),
  )
}

function addMirrors(add: Add, looks: Looks) {
  const housing = softBox(0.155, 0.056, 0.07, 0.026, 3)
  const place = ([x, y, z]: Point) => housing.clone().rotateY(-0.1).translate(x, y, z)
  add(looks.coat, both(field(place([0.51, 0.722, -0.42]), () => [1, -1])))
  add(
    looks.chrome,
    both(softBox(0.128, 0.036, 0.008, 0.004, 2).rotateY(-0.1).translate(0.514, 0.722, -0.385)),
  )
  add(
    looks.carbon,
    both(arm([0.27, 0.62, -0.46], [0.45, 0.712, -0.42], 0.03, 0.008)),
    both(arm([0.52, 0.57, -0.28], [0.52, 0.71, -0.41], 0.026, 0.008)),
  )
}

/** Camera on the air box, the highest point of the car, and an aerial on the nose. */
function addCamera(add: Add, looks: Looks) {
  const top = cover.at(cover.row(0.42), 0).y
  add(
    looks.carbon,
    new Blade([
      { a: [0, top - 0.01, 0.385], b: [0, top - 0.02, 0.475], thick: 0.02 },
      { a: [0, 0.985, 0.39], b: [0, 0.985, 0.46], thick: 0.016 },
    ]).mesh(1, 5),
  )
  const bar = new Blade([
    { a: [-0.085, 0.986, 0.375], b: [-0.085, 0.986, 0.465], thick: 0.02 },
    { a: [-0.075, 0.986, 0.37], b: [-0.075, 0.986, 0.47], thick: 0.026 },
    { a: [0.075, 0.986, 0.37], b: [0.075, 0.986, 0.47], thick: 0.026 },
    { a: [0.085, 0.986, 0.375], b: [0.085, 0.986, 0.465], thick: 0.02 },
  ])
  add(
    looks.coat,
    field(bar.mesh(6, 7), () => [1, -1]),
  )
}

/** The driver and everything around the opening. */
export function addCockpit(add: Add, looks: Looks) {
  addTub(add, looks)
  addDriver(add, looks)
  addSteeringWheel(add, looks)
  addHalo(add, looks)
  addMirrors(add, looks)
  addCamera(add, looks)
}
