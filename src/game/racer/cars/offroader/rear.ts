import { PlaneGeometry, Vector3 } from 'three'
import type { BufferGeometry, Group } from 'three'
import { rectangle } from './body'
import { RED, shackle } from './front'
import type { Looks } from './looks'
import { TAIL } from './lines'
import { block, box, plate, tint, tube, turned } from './shapes'
import type { Corner, Parts, Stop } from './shapes'

/** What the player sees most: spare wheel, ladder, square lamps, bumper and exhausts. */

/** Outer tail lights. */
export const LAMP = new Vector3(0.79, 0.965, TAIL + 0.035)
/** Ends of the exhausts: one before the left rear wheel, one under the bumper. */
export const PIPES = [new Vector3(-1.0, 0.44, 0.72), new Vector3(0.6, 0.42, 2.0)] as const

/** Turns a shape that stands on the ground so that it looks backwards. */
const behind = (geometry: BufferGeometry) => geometry.rotateX(Math.PI / 2)

/** Adds everything behind the tailgate; `spare` is a wheel that looks to the right. */
export function buildRear(parts: Parts, looks: Looks, spare: Group) {
  const { gloss, taillight, indicator, gear, plastic, steel } = looks
  parts.both(
    gloss,
    plate(rectangle([0.733, 0.847], [0.775, 1.03], 0.018), 0.05, {
      edge: 0.008,
      back: false,
    }).translate(0, 0, TAIL + 0.005),
  )
  // Square lamps: a frame of light round a dimmer middle
  parts.both(
    taillight,
    plate(rectangle([0.744, 0.836], [0.919, 1.011], 0.012), 0.02, {
      holes: [rectangle([0.766, 0.814], [0.941, 0.989], 0.008)],
      back: false,
    }).translate(0, 0, TAIL + 0.035),
    block(0.036, 0.036, 0.014, 0.005).translate(0.79, 0.965, TAIL + 0.032),
    block(0.05, 0.03, 0.012, 0.004).translate(0.72, 0.6, 1.972),
  )
  parts.both(indicator, block(0.092, 0.05, 0.02, 0.006).translate(0.79, 0.879, TAIL + 0.034))
  // Reversing lamps stay dark: the car only drives forwards
  parts.both(
    gear,
    tint(block(0.092, 0.038, 0.018, 0.006).translate(0.79, 0.813, TAIL + 0.032), '#e9e6dc'),
  )
  // The third brake light sits under the edge of the roof
  parts.add(taillight, block(0.34, 0.018, 0.02, 0.005).translate(0, 1.632, 1.742))

  // Handle and hinges of the tailgate
  parts.add(
    plastic,
    plate(rectangle([0.53, 0.69], [0.98, 1.045], 0.014), 0.014).translate(0, 0, TAIL + 0.003),
  )
  parts.add(gloss, block(0.12, 0.024, 0.02, 0.007).translate(0.61, 1.016, TAIL + 0.03))
  for (const y of [0.74, 1.05])
    parts.add(steel, block(0.05, 0.05, 0.016, 0.005).translate(-0.7, y, TAIL + 0.006))

  parts.add(gloss, block(0.265, 0.14, 0.014, 0.005).translate(0.585, 0.765, TAIL + 0.004))
  parts.add(looks.plate, new PlaneGeometry(0.25, 0.125).translate(0.585, 0.765, TAIL + 0.0125))

  buildSpare(parts, looks, spare)
  buildLadder(parts, looks)
  buildBumper(parts, looks)
}

function buildSpare(parts: Parts, { steel, chrome }: Looks, spare: Group) {
  spare.rotation.set(0, -Math.PI / 2, 0)
  spare.position.set(0, 0.965, TAIL + 0.245)
  spare.rotateX(0.26)
  parts.group.add(spare)
  // It hangs on an arm that swings out with the tailgate
  parts.add(
    steel,
    block(0.3, 0.3, 0.05, 0.012).translate(0, 0.965, TAIL + 0.03),
    block(0.72, 0.06, 0.04, 0.01).translate(0.34, 0.9, TAIL + 0.03),
    turned(
      [
        [0.02, 0],
        [0.02, 0.11, 0.006],
        [0, 0.11],
      ],
      8,
    ).translate(0.7, 0.845, TAIL + 0.03),
    behind(
      turned(
        [
          [0, 0],
          [0.13, 0, 0.004],
          [0.13, 0.12, 0.02],
          [0, 0.12],
        ],
        16,
      ),
    ).translate(0, 0.965, TAIL + 0.03),
  )
  parts.add(
    chrome,
    behind(
      turned(
        [
          [0.036, 0],
          [0.036, 0.035, 0.01],
          [0.022, 0.045, 0.008],
          [0, 0.045],
        ],
        6,
      ),
    ).translate(0, 0.965, TAIL + 0.36),
  )
}

/** Up to the luggage on the roof. */
function buildLadder(parts: Parts, { steel, alloy }: Looks) {
  const [left, right] = [-0.722, -0.482]
  const z = TAIL + 0.075
  const rail = (x: number): Stop[] => [
    [x, 0.665, z - 0.02],
    [x, 1.7, z - 0.025, 0.06],
    [x, 1.815, 1.64],
  ]
  parts.add(steel, tube(rail(left), 0.0135, 6), tube(rail(right), 0.0135, 6))
  for (const y of [0.79, 0.97, 1.15, 1.33, 1.51, 1.67])
    parts.add(
      steel,
      tube(
        [
          [left, y, z - 0.02],
          [right, y, z - 0.02],
        ],
        0.0125,
        6,
      ),
    )
  for (const x of [left, right])
    for (const y of [0.72, 1.12])
      parts.add(alloy, block(0.03, 0.03, 0.06, 0.006).translate(x, y, z - 0.045))
}

/** Two steel corners to step on, with the wheel hanging low between them. */
function buildBumper(parts: Parts, { steel, plastic, chrome, dark, rubber, gear, alloy }: Looks) {
  // Seen from above
  const corner: Corner[] = [
    [0.465, TAIL - 0.02, 0.01],
    [0.465, 1.965, 0.015],
    [0.8, 1.965, 0.03],
    [0.91, 1.86, 0.03],
    [0.91, 1.78, 0.01],
  ]
  parts.both(steel, behind(plate(corner, 0.15, { edge: 0.012 })).translate(0, 0.585, 0))
  parts.add(steel, block(0.98, 0.1, 0.07, 0.01).translate(0, 0.585, 1.835))
  for (let i = 0; i < 4; i++)
    parts.both(plastic, box(0.31, 0.008, 0.014).translate(0.645, 0.663, 1.835 + i * 0.034))
  for (const x of [-0.56, 0.56])
    parts.add(gear, tint(shackle().rotateY(Math.PI).translate(x, 0.555, 1.955), RED))

  // Exhausts: hollow ends, dark inside
  const [side, back] = PIPES
  const hollow = (end: Vector3, from: Stop[], radius: number) => {
    const way = new Vector3(...from.at(-1)!.slice(0, 3)).sub(end).normalize()
    const inside = end.clone().addScaledVector(way, 0.012)
    const deep = end.clone().addScaledVector(way, 0.03)
    parts.add(chrome, tube([...from, [end.x, end.y, end.z]], radius, 10, { caps: false }))
    parts.add(
      dark,
      tube(
        [
          [deep.x, deep.y, deep.z],
          [inside.x, inside.y, inside.z],
        ],
        radius * 0.97,
        10,
      ),
    )
  }
  hollow(
    side,
    [
      [-0.72, 0.42, 0.1],
      [-0.86, 0.42, 0.52, 0.12],
    ],
    0.036,
  )
  hollow(
    back,
    [
      [0.46, 0.44, 1.5],
      [0.6, 0.42, 1.78, 0.1],
    ],
    0.034,
  )

  // Mud flaps behind all wheels, with a weight along the lower edge
  for (const [z, low] of [
    [1.79, 0.23],
    [-0.79, 0.25],
  ] as const) {
    parts.both(rubber, block(0.285, 0.3, 0.014, 0.004).translate(0.825, low + 0.15, z))
    parts.both(alloy, block(0.25, 0.022, 0.02, 0.004).translate(0.825, low + 0.04, z))
  }
}
