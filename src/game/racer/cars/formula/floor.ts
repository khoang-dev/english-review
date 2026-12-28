import { CylinderGeometry, LatheGeometry, Vector2, Vector3 } from 'three'
import { softBox } from '../../kit/geometry'
import type { Point } from '../../kit/geometry'
import type { Add, Looks } from './looks'
import { Blade, Sheet, both, field, steps } from './surface'

/** The floor from its front edge to the rear wheels: z, half width, height of the front edge. */
const FLOOR: [z: number, half: number, lift: number][] = [
  [-0.74, 0.5, 0.05],
  [-0.7, 0.58, 0.045],
  [-0.56, 0.69, 0.02],
  [-0.3, 0.77, 0],
  [0.2, 0.79, 0],
  [0.8, 0.79, 0],
  [1.15, 0.77, 0],
  [1.36, 0.66, 0],
  [1.5, 0.56, 0],
  [1.62, 0.55, 0.01],
]

export const EXHAUST = new Vector3(0, 0.498, 2.24)

function addFloor(add: Add, looks: Looks) {
  const net = FLOOR.map(([z, half, lift], i): Point[] => {
    const y = 0.058 + lift
    const thick = i ? 0.01 : 0.002
    return [
      [0, y, z],
      [half * 0.5, y, z],
      [half - 0.07, y, z],
      [half - 0.02, y + 0.004, z],
      [half - 0.004, y + 0.04, z],
      [half + 0.006, y + 0.044, z],
      [half + 0.01, y + 0.01, z],
      [half - 0.03, y - thick, z],
      [half * 0.5, y - thick, z],
      [0, y - thick, z],
    ]
  })
  add(looks.carbon, both(new Sheet(net).mesh(steps(20), steps(17))))

  // A slim wing beside the edge of the floor, on little posts
  const edge = new Blade(
    [
      { a: [0.815, 0.07, 0.02], b: [0.842, 0.078, 0.02], thick: 0.006 },
      { a: [0.822, 0.075, 0.4], b: [0.85, 0.086, 0.4], thick: 0.007 },
      { a: [0.815, 0.075, 0.9], b: [0.843, 0.09, 0.9], thick: 0.007 },
      { a: [0.79, 0.075, 1.16], b: [0.818, 0.095, 1.16], thick: 0.006 },
    ],
    true,
  )
  add(looks.carbon, both(edge.mesh(8, 1)))
  for (const z of [0.12, 0.4, 0.68, 0.96])
    add(looks.carbon, both(softBox(0.06, 0.008, 0.012, 0.003, 1).translate(0.805, 0.074, z)))

  // Vanes that lead the air round the pods, standing on the front edge of the floor
  const vanes: [x: number, out: number, z: number, length: number, height: number][] = [
    [0.33, 0.06, -0.98, 0.5, 0.24],
    [0.42, 0.1, -0.94, 0.5, 0.3],
    [0.51, 0.13, -0.88, 0.48, 0.24],
    [0.6, 0.13, -0.8, 0.46, 0.17],
  ]
  vanes.forEach(([x, out, z, length, height], i) => {
    const vane = new Blade(
      [
        { a: [x, 0.05, z], b: [x + out, 0.05, z + length], thick: 0.008, bend: 0.03 },
        {
          a: [x, height * 0.6, z + 0.01],
          b: [x + out, height * 0.7, z + length],
          thick: 0.008,
          bend: 0.03,
        },
        {
          a: [x + 0.01, height, z + 0.05],
          b: [x + out + 0.012, height + 0.05, z + length + 0.02],
          thick: 0.007,
          bend: 0.024,
        },
        {
          a: [x + 0.03, height + 0.01, z + 0.12],
          b: [x + out + 0.03, height + 0.055, z + length - 0.02],
          thick: 0.006,
          bend: 0.02,
        },
      ],
      true,
    ).mesh(5, 6)
    if (i === 1)
      add(
        looks.coat,
        both(field(vane, (_x, y, at) => [(y - 0.27 - 0.1 * (at + 0.7)) * 2, 0.14 - y])),
      )
    else add(looks.carbon, both(vane))
  })
  add(
    looks.carbon,
    new Blade(
      [
        { a: [-0.24, 0.06, -1.12], b: [0.24, 0.06, -1.12], thick: 0.012 },
        { a: [-0.3, 0.06, -0.6], b: [0.3, 0.06, -0.6], thick: 0.012 },
      ],
      true,
    ).mesh(1, 1),
  )
}

function addDiffuser(add: Add, looks: Looks) {
  const roof: [half: number, y: number, z: number][] = [
    [0.545, 0.064, 1.52],
    [0.545, 0.068, 1.66],
    [0.545, 0.115, 1.88],
    [0.548, 0.215, 2.1],
    [0.55, 0.315, 2.31],
  ]
  const skin = new Blade(
    roof.map(([half, y, z]) => ({ a: [-half, y, z], b: [half, y, z], thick: 0.01 })),
    true,
  )
  const fence = (x: number, low: number, over: number) =>
    new Blade(
      [
        { a: [x, low, 1.62], b: [x, over ? 0.07 : 0.13, 2.33], thick: 0.009 },
        { a: [x, 0.09, 1.66], b: [x, 0.2, 2.34], thick: 0.009 },
        { a: [x, 0.045 + over, 1.68], b: [x, 0.315 + over, 2.335], thick: 0.009 },
      ],
      true,
    ).mesh(3, 1)
  add(
    looks.carbon,
    skin.mesh(12, 1),
    ...[0.13, 0.27, 0.405].map((x) => both(fence(x, 0.07, 0))),
    both(fence(0.552, 0.05, 0.03)),
    softBox(1.1, 0.034, 0.008, 0.003, 1).translate(0, 0.328, 2.312),
  )
  add(looks.dark, softBox(1.06, 0.03, 0.5, 0.01, 1).translate(0, 0.05, 1.62))
}

/** Gearbox, crash structure with the rain light, and the exhaust. */
function addTail(add: Add, looks: Looks) {
  const cuts: [z: number, half: number, y: number, tall: number][] = [
    [1.86, 0.1, 0.36, 0.11],
    [2.08, 0.085, 0.36, 0.075],
    [2.3, 0.062, 0.355, 0.052],
    [2.44, 0.05, 0.35, 0.046],
    [2.445, 0.05, 0.35, 0.046],
  ]
  const beam = new Sheet([
    ...cuts.map(([z, w, y, h]): Point[] => [
      [0, y + h, z],
      [w * 0.6, y + h, z],
      [w * 1.1, y + h * 0.95, z],
      [w * 1.1, y, z],
      [w * 1.1, y - h * 0.95, z],
      [w * 0.6, y - h, z],
      [0, y - h, z],
    ]),
    Array.from({ length: 7 }, (): Point => [0, 0.35, 2.445]),
  ])
  add(looks.carbon, both(beam.mesh(steps(12), steps(12))))
  // The rain light: rows of diodes in a dark frame
  add(looks.gloss, softBox(0.092, 0.088, 0.02, 0.012, 2).translate(0, 0.35, 2.448))
  add(
    looks.taillight,
    ...steps(3, -0.027, 0.027).map((y) =>
      softBox(0.074, 0.013, 0.01, 0.004, 1).translate(0, 0.35 + y, 2.456),
    ),
  )

  const { y, z } = EXHAUST
  const pipe = (profile: [radius: number, z: number][], radius = 28) =>
    new LatheGeometry(
      profile.map(([r, at]) => new Vector2(r, at)),
      radius,
    )
      .rotateX(Math.PI / 2)
      .translate(0, y, 0)
  add(
    looks.titanium,
    pipe([
      [0.06, 1.98],
      [0.06, z - 0.09],
      [0.0635, z - 0.08],
      [0.0635, z - 0.006],
      [0.061, z],
      [0.0565, z - 0.004],
      [0.0555, z - 0.05],
    ]),
  )
  add(
    looks.dark,
    pipe([
      [0.0555, z - 0.05],
      [0.05, z - 0.2],
      [0, z - 0.2],
    ]),
    new CylinderGeometry(0.086, 0.086, 0.01, 28).rotateX(Math.PI / 2).translate(0, 0.496, 2.095),
  )
}

export function addUnderside(add: Add, looks: Looks) {
  addFloor(add, looks)
  addDiffuser(add, looks)
  addTail(add, looks)
}
