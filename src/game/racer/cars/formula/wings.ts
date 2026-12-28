import { CatmullRomCurve3, TubeGeometry, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { softBox } from '../../kit/geometry'
import { cell } from './hull'
import type { Add, Looks } from './looks'
import { transfer } from './looks'
import { Blade, both, field, steps } from './surface'
import type { Rib } from './surface'

const SECOND = [1, -1] as const

/** A row of lights along some points. */
const strip = (points: Vector3[], radius: number) =>
  new TubeGeometry(new CatmullRomCurve3(points), points.length * 2, radius, 6)

export function addFrontWing(add: Add, looks: Looks) {
  const main = new Blade([
    { a: [0, 0.112, -2.63], b: [0, 0.122, -2.35], thick: 0.026 },
    { a: [0.14, 0.112, -2.63], b: [0.14, 0.122, -2.35], thick: 0.026 },
    { a: [0.32, 0.085, -2.62], b: [0.32, 0.112, -2.35], thick: 0.026, bend: -0.012 },
    { a: [0.6, 0.068, -2.59], b: [0.6, 0.108, -2.32], thick: 0.024, bend: -0.014 },
    { a: [0.85, 0.07, -2.545], b: [0.85, 0.105, -2.28], thick: 0.02, bend: -0.01 },
    { a: [0.972, 0.085, -2.5], b: [0.985, 0.115, -2.24], thick: 0.016 },
  ])
  add(looks.carbon, both(main.mesh(14, 8)))

  // Three flaps, each higher and steeper; towards the nose they bow down to the main plane
  const flap = (y: number, z: number, rise: number, chord: number): Rib[] => [
    {
      a: [0.2, y - rise * 0.75, z + 0.03],
      b: [0.2, y - rise * 0.35, z + chord * 0.62],
      thick: 0.01,
    },
    {
      a: [0.27, y - rise * 0.35, z + 0.01],
      b: [0.27, y + rise * 0.45, z + chord * 0.85],
      thick: 0.013,
    },
    { a: [0.4, y, z], b: [0.4, y + rise, z + chord], thick: 0.014, bend: -0.01 },
    {
      a: [0.68, y + 0.004, z + 0.022],
      b: [0.68, y + rise, z + chord + 0.022],
      thick: 0.014,
      bend: -0.01,
    },
    {
      a: [0.97, y + 0.006, z + 0.075],
      b: [0.985, y + rise * 0.8, z + chord + 0.07],
      thick: 0.012,
      bend: -0.006,
    },
  ]
  const flaps = [
    flap(0.122, -2.36, 0.042, 0.13),
    flap(0.172, -2.262, 0.055, 0.115),
    flap(0.236, -2.18, 0.058, 0.095),
  ].map((ribs) => new Blade(ribs).mesh(14, 6))
  add(
    looks.coat,
    ...flaps.map((geometry, i) =>
      both(field(geometry, (x) => (i === 2 ? SECOND : [Math.abs(x) - 0.86, -1]))),
    ),
  )

  // End plates: a curled foot below, bowed outwards round the tyre
  const plate = new Blade(
    [
      { a: [0.915, 0.05, -2.52], b: [0.93, 0.056, -2.08], thick: 0.008 },
      { a: [0.965, 0.045, -2.54], b: [0.985, 0.05, -2.06], thick: 0.009, bend: 0.01 },
      { a: [0.975, 0.09, -2.55], b: [0.994, 0.1, -2.05], thick: 0.01, bend: 0.014 },
      { a: [0.972, 0.2, -2.53], b: [0.994, 0.22, -2.045], thick: 0.01, bend: 0.014 },
      { a: [0.962, 0.31, -2.46], b: [0.992, 0.335, -2.04], thick: 0.009, bend: 0.01 },
      { a: [0.955, 0.322, -2.38], b: [0.985, 0.345, -2.06], thick: 0.007 },
    ],
    true,
  )
  add(
    looks.coat,
    both(field(plate.mesh(9, 5), (_x, y, z) => [(z + 2.2 + 0.5 * (y - 0.2)) * 1.6, 0.085 - y])),
  )
  add(
    looks.carbon,
    both(
      new Blade([
        { a: [0.97, 0.17, -2.42], b: [0.98, 0.2, -2.18], thick: 0.01 },
        { a: [0.999, 0.165, -2.36], b: [0.999, 0.19, -2.16], thick: 0.008 },
      ]).mesh(1, 5),
    ),
    // Pylons that carry the wing under the nose
    both(
      new Blade(
        [
          { a: [0.085, 0.11, -2.56], b: [0.085, 0.115, -2.3], thick: 0.014 },
          { a: [0.08, 0.18, -2.5], b: [0.08, 0.19, -2.2], thick: 0.012 },
          { a: [0.062, 0.275, -2.42], b: [0.066, 0.275, -2.08], thick: 0.014 },
        ],
        true,
      ).mesh(4, 3),
    ),
  )

  // Slim lamps on the front edges of the end plates and on both sides of the nose
  const edge = steps(8, 0.3, 0.86).map((t) => plate.at(t, 0, 1).add(new Vector3(0, 0, -0.002)))
  const nose = steps(8, -2.45, -2.16).map((z) => {
    const u = cell.row(z)
    return cell.at(u, 0.36 - 0.05 * ((z + 2.45) / 0.3), 0.0005)
  })
  add(looks.headlight, both(strip(edge, 0.0052)), both(strip(nose, 0.0052)))
}

/** The whole span from the left end plate to the right one, lower in the middle by `sag`. */
function span(half: number, sag: number, rib: Rib): Rib[] {
  const shifted = (x: number, down: number): Rib => ({
    ...rib,
    a: [x, rib.a[1] - down, rib.a[2]],
    b: [x, rib.b[1] - down, rib.b[2]],
  })
  return [
    shifted(-half, 0),
    shifted(-half * 0.72, 0),
    shifted(-half * 0.3, sag),
    shifted(half * 0.3, sag),
    shifted(half * 0.72, 0),
    shifted(half, 0),
  ]
}

/** Returns the middle of the right light bar. */
export function addRearWing(add: Add, looks: Looks): Vector3 {
  const half = 0.535
  const wing = (rib: Rib, sag = 0.02, chordSteps = 7) =>
    new Blade(span(half, sag, rib)).mesh(12, chordSteps)
  add(
    looks.carbon,
    wing({ a: [0, 0.778, 2.15], b: [0, 0.82, 2.45], thick: 0.036, bend: -0.024 }),
    wing({ a: [0, 0.4, 2.2], b: [0, 0.452, 2.36], thick: 0.02, bend: -0.014 }, 0.03, 6),
    wing({ a: [0, 0.462, 2.345], b: [0, 0.525, 2.45], thick: 0.014, bend: -0.008 }, 0.03, 6),
  )
  const flap = new Blade(
    span(half, 0.012, { a: [0, 0.822, 2.44], b: [0, 0.94, 2.6], thick: 0.02, bend: -0.014 }),
  )
  add(
    looks.coat,
    field(flap.mesh(12, 7), () => SECOND),
  )
  add(looks.inkOnAccent, transfer(flap.label(-1, [0.24, 0.76], [0.28, 0.97]), 'sunset'))
  // The motor that opens the flap
  add(looks.gloss, softBox(0.04, 0.05, 0.16, 0.018, 2).rotateX(-0.2).translate(0, 0.845, 2.36))

  const plate = new Blade(
    [
      { a: [half, 0.26, 2.1], b: [half, 0.26, 2.36], thick: 0.01 },
      { a: [half, 0.4, 2.12], b: [half, 0.4, 2.42], thick: 0.011 },
      { a: [half, 0.52, 2.17], b: [half, 0.52, 2.45], thick: 0.012 },
      { a: [half, 0.58, 2.2], b: [half, 0.58, 2.6], thick: 0.012 },
      { a: [half, 0.65, 2.18], b: [half, 0.65, 2.645], thick: 0.012 },
      { a: [half, 0.86, 2.12], b: [half, 0.86, 2.645], thick: 0.012 },
      { a: [half, 0.95, 2.11], b: [half, 0.95, 2.65], thick: 0.01 },
    ],
    true,
  )
  add(
    looks.coat,
    both(
      field(plate.mesh(14, 4), (_x, y, z) => [
        Math.min((0.74 - y - 0.35 * (z - 2.4)) * 1.4, (y - 0.5) * 3),
        0.42 - y,
      ]),
    ),
  )
  const swan = new Blade(
    [
      { a: [0.055, 0.5, 1.96], b: [0.055, 0.5, 2.1], thick: 0.012 },
      { a: [0.055, 0.66, 1.98], b: [0.055, 0.64, 2.1], thick: 0.012 },
      { a: [0.055, 0.86, 2.02], b: [0.055, 0.74, 2.13], thick: 0.012 },
      { a: [0.055, 0.88, 2.2], b: [0.055, 0.8, 2.17], thick: 0.012 },
      { a: [0.055, 0.83, 2.34], b: [0.055, 0.785, 2.3], thick: 0.012 },
    ],
    true,
  )
  add(looks.carbon, both(swan.mesh(12, 2)))

  const bar = steps(6, 0.62, 0.95).map((t) => plate.at(t, 1, 1).add(new Vector3(0, 0, 0.001)))
  const lamp: BufferGeometry = strip(bar, 0.0085)
  add(looks.taillight, both(lamp))
  return bar[3]!
}
