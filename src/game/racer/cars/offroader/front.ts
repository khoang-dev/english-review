import type { BufferGeometry, Material } from 'three'
import { rectangle } from './body'
import type { Looks } from './looks'
import { NOSE } from './lines'
import { bar, block, box, plane, plate, sheet, tint, tube, turned } from './shapes'
import type { Corner, Parts } from './shapes'

/** The face: grille, headlamps with light rings, and a steel bumper with a winch. */

export const RED = '#c8281c'

/** Turns a shape that stands on the ground so that it looks forwards. */
const ahead = (geometry: BufferGeometry) => geometry.rotateX(-Math.PI / 2)

/** Adds everything before the wheels. */
export function buildFront(parts: Parts, looks: Looks) {
  const { gloss, plastic, dark, indicator } = looks
  const back = NOSE + 0.04
  parts.add(dark, box(1.46, 0.36, 0.02).translate(0, 0.9, back + 0.01))

  // Slats between the lamps, lying back like a blind
  for (let i = 0; i < 5; i++)
    parts.add(
      plastic,
      block(0.86, 0.034, 0.02, 0.006)
        .rotateX(0.5)
        .translate(0, 0.785 + i * 0.053, back - 0.018),
    )
  for (const x of [-0.435, -0.145, 0.145, 0.435])
    parts.add(plastic, block(0.024, 0.33, 0.03, 0.006).translate(x, 0.9, back - 0.012))
  parts.add(gloss, block(0.88, 0.03, 0.028, 0.006).translate(0, 1.048, back - 0.022))
  for (const x of [-0.17, 0, 0.17])
    parts.add(indicator, block(0.07, 0.014, 0.012, 0.004).translate(x, 1.048, back - 0.038))

  buildHeadlamps(parts, looks, back)
  buildBumper(parts, looks)
}

function buildHeadlamps(parts: Parts, { gloss, chrome, headlight }: Looks, z: number) {
  const add = (material: Material, profile: Corner[]) =>
    parts.both(material, ahead(turned(profile, 22)).translate(0.578, 0.9, z))
  add(gloss, [
    [0.13, -0.005],
    [0.13, 0.046, 0.014],
    [0.1, 0.014],
  ])
  add(headlight, [
    [0.103, 0.012],
    [0.092, 0.038, 0.014],
    [0.08, 0.012],
  ])
  add(chrome, [
    [0.084, 0.026],
    [0.044, 0.002],
  ])
  add(headlight, [
    [0.047, 0.006],
    [0.04, 0.03, 0.02],
    [0, 0.037],
  ])
}

/** Steel, with the winch on top, its rope and hook, two shackles and a plate underneath. */
function buildBumper(parts: Parts, { steel, alloy, plastic, headlight, gear, dark }: Looks) {
  parts.add(
    steel,
    bar(
      [
        [-0.07, -0.05, 0.012],
        [0.06, -0.09, 0.01],
        [0.06, 0.08, 0.01],
        [-0.045, 0.08, 0.018],
      ],
      [
        [-0.93, 0.62, -1.87],
        [-0.76, 0.6, -2.1, 0.05],
        [0.76, 0.6, -2.1, 0.05],
        [0.93, 0.62, -1.87],
      ],
    ),
    // The hoop before the grille, on feet
    tube(
      [
        [-0.42, 0.67, -2.1],
        [-0.35, 1.0, -2.05, 0.09],
        [0.35, 1.0, -2.05, 0.09],
        [0.42, 0.67, -2.1],
      ],
      0.024,
      7,
    ),
    tube(
      [
        [-0.38, 0.86, -2.07],
        [0.38, 0.86, -2.07],
      ],
      0.015,
      6,
    ),
    block(1.2, 0.1, 0.16, 0.012).translate(0, 0.6, -1.99),
  )
  parts.both(headlight, block(0.1, 0.05, 0.02, 0.008).rotateY(0.05).translate(0.63, 0.615, -2.166))
  parts.both(plastic, block(0.13, 0.08, 0.02, 0.008).translate(0.63, 0.615, -2.158))

  // Winch: a drum full of rope between motor and gears
  const lying = (geometry: BufferGeometry) =>
    geometry.rotateZ(Math.PI / 2).translate(0, 0.745, -2.04)
  parts.add(
    gear,
    tint(
      lying(
        turned(
          Array.from(
            { length: 9 },
            (_, i) => [i % 2 ? 0.05 : 0.04, -0.12 + i * 0.03, 0.02] as const,
          ),
          10,
        ),
      ),
      '#b98f4a',
    ),
  )
  for (const side of [-1, 1])
    parts.add(
      side < 0 ? steel : plastic,
      lying(
        turned(
          [
            [0, 0.12],
            [0.062, 0.12, 0.008],
            [0.062, 0.25, 0.014],
            [0, 0.25],
          ].map(([r, y, c]) => [r!, side * y!, c]) as never,
          14,
        ),
      ),
    )
  parts.add(
    alloy,
    plate(rectangle([-0.15, 0.15], [0.56, 0.645], 0.02), 0.03).translate(0, 0, -2.18),
  )
  parts.add(dark, box(0.2, 0.03, 0.01).translate(0, 0.603, -2.195))
  parts.add(
    gear,
    tint(
      tube(
        [
          [0.02, 0.6, -2.2],
          [0.02, 0.56, -2.215, 0.02],
          [-0.03, 0.54, -2.21, 0.02],
          [-0.04, 0.58, -2.205],
        ],
        0.011,
        6,
      ),
      RED,
    ),
  )
  for (const x of [-0.42, 0.42]) parts.add(gear, tint(shackle().translate(x, 0.565, -2.17), RED))

  // The skid plate protects the engine from stones
  const ramp = plane([0, 0.535, -2.08], [1, 0, 0], [0, -0.35, 0.94])
  parts.add(
    alloy,
    sheet(ramp, rectangle([-0.36, 0.36], [0, 0.56], 0.05), {
      holes: [-0.17, 0.17].map((x) => rectangle([x - 0.045, x + 0.045], [0.2, 0.235], 0.017)),
      depth: 0.012,
    }),
  )
  parts.add(
    steel,
    ...[-0.29, 0.29].map((x) =>
      block(0.03, 0.02, 0.5, 0.006).rotateX(0.356).translate(x, 0.425, -1.835),
    ),
  )
}

/** A bow with a pin, to pull the car out of the mud. */
export const shackle = () =>
  tube(
    [
      [-0.032, 0, 0],
      [-0.032, -0.012, -0.055, 0.03],
      [0.032, -0.012, -0.055, 0.03],
      [0.032, 0, 0],
    ],
    0.011,
    6,
  )
