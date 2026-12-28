import type { BufferAttribute, BufferGeometry } from 'three'
import { rectangle } from './body'
import type { Looks } from './looks'
import { block, box, plate, tint, tube, turned } from './shapes'
import type { Corner, Parts, Stop } from './shapes'

/** The roof rack with its lamps, and everything a long trip needs strapped onto it. */

const FLOOR = 1.785
const HALF = 0.64
const ENDS = [-0.3, 1.68] as const

const CANVAS = '#85894a'
const LEATHER = '#b57a3e'
const STRAP = '#1d1b19'
const CAN = '#5f7048'
const BOARD = '#ff8a22'
const WOOD = '#a97a45'
const STEEL = '#7d8186'

/** Turns a shape that stands on the ground so that it lies across the car. */
const across = (geometry: BufferGeometry) => geometry.rotateZ(Math.PI / 2)

/** Adds the rack, the lamps and the luggage. */
export function buildRoof(parts: Parts, looks: Looks) {
  buildRack(parts, looks)
  buildLamps(parts, looks)
  buildLuggage(parts, looks)
}

function buildRack(parts: Parts, { steel, plastic }: Looks) {
  const loop = (y: number, grow = 0): Stop[] => [
    [-HALF - grow, y, ENDS[0], 0.08],
    [HALF + grow, y, ENDS[0], 0.08],
    [HALF + grow, y, ENDS[1], 0.08],
    [-HALF - grow, y, ENDS[1], 0.08],
  ]
  parts.add(
    steel,
    tube(loop(FLOOR - 0.012), 0.014, 5, { closed: true }),
    tube(loop(FLOOR + 0.085, 0.012), 0.014, 5, { closed: true }),
  )
  const posts = [-0.18, 0.24, 0.68, 1.12, 1.54]
  for (const z of posts) {
    parts.both(
      steel,
      tube(
        [
          [HALF, FLOOR - 0.012, z],
          [HALF + 0.012, FLOOR + 0.085, z],
        ],
        0.01,
        5,
      ),
      block(0.03, 0.1, 0.05, 0.006)
        .rotateZ(0.9)
        .translate(HALF + 0.055, FLOOR - 0.05, z),
    )
  }
  for (const x of [-0.4, 0, 0.4])
    for (const z of ENDS)
      parts.add(
        steel,
        tube(
          [
            [x, FLOOR - 0.012, z],
            [x, FLOOR + 0.085, z],
          ],
          0.01,
          5,
        ),
      )
  for (let i = 0; i < 9; i++)
    parts.add(plastic, box(2 * HALF, 0.014, 0.07).translate(0, FLOOR - 0.012, -0.18 + i * 0.215))
}

/** Four lamps over the windscreen on a bar of their own. */
function buildLamps(parts: Parts, { steel, gloss, beam, chrome }: Looks) {
  const [y, z] = [1.835, -0.41]
  parts.add(
    steel,
    tube(
      [
        [-0.6, 1.7, z + 0.03],
        [-0.6, 1.765, z + 0.03, 0.03],
        [0.6, 1.765, z + 0.03, 0.03],
        [0.6, 1.7, z + 0.03],
      ],
      0.016,
      6,
    ),
  )
  for (const x of [-0.45, -0.15, 0.15, 0.45]) {
    const place = (geometry: BufferGeometry) => geometry.rotateX(-Math.PI / 2).translate(x, y, z)
    parts.add(
      gloss,
      place(
        turned(
          [
            [0, -0.07],
            [0.036, -0.066, 0.02],
            [0.08, -0.004, 0.05],
            [0.08, 0.026],
          ],
          16,
        ),
      ),
    )
    parts.add(
      chrome,
      place(
        turned(
          [
            [0.082, 0.012],
            [0.08, 0.03, 0.006],
            [0.064, 0.022],
          ],
          16,
        ),
      ),
    )
    parts.add(
      beam,
      place(
        turned(
          [
            [0.068, 0.02],
            [0.045, 0.036, 0.05],
            [0, 0.04],
          ],
          16,
        ),
      ),
    )
  }
}

function buildLuggage(parts: Parts, { gear }: Looks) {
  const add = (color: string, ...geometries: BufferGeometry[]) =>
    parts.add(gear, ...geometries.map((geometry) => tint(geometry, color)))

  // A rolled tent lies across, tied with three straps
  const tent = { y: FLOOR + 0.125, z: 0.98 }
  const roll: Corner[] = [
    [0, -0.54],
    [0.11, -0.54, 0.03],
    [0.128, -0.3, 0.1],
    [0.118, -0.15, 0.1],
    [0.128, 0, 0.1],
    [0.118, 0.15, 0.1],
    [0.128, 0.3, 0.1],
    [0.11, 0.54, 0.03],
    [0, 0.54],
  ]
  add(CANVAS, across(turned(roll, 14)).translate(0, tent.y, tent.z))
  for (const x of [-0.42, -0.15, 0.15, 0.42]) {
    add(
      STRAP,
      across(
        turned(
          [
            [0.11, -0.017],
            [0.127, -0.015],
            [0.127, 0.015],
            [0.11, 0.017],
          ],
          14,
        ),
      ).translate(x, tent.y, tent.z),
    )
  }

  // Two jerrycans stand at the back
  for (const x of [0.2, 0.485]) add(CAN, ...jerrycan().map((g) => g.translate(x, FLOOR, 1.5)))
  add(STRAP, box(0.62, 0.02, 0.008).translate(0.34, FLOOR + 0.2, 1.564))

  // A travel bag beside them
  const bag = across(
    turned(
      [
        [0, -0.29],
        [0.1, -0.285, 0.05],
        [0.125, -0.2, 0.1],
        [0.128, 0.2, 0.1],
        [0.1, 0.285, 0.05],
        [0, 0.29],
      ],
      12,
    ),
  )
  add(LEATHER, slump(bag, 0.1).translate(-0.29, FLOOR + 0.1, 1.46))
  for (const x of [-0.42, -0.16])
    add(
      STRAP,
      slump(
        across(
          turned(
            [
              [0.124, -0.018],
              [0.131, -0.018, 0.003],
              [0.131, 0.018, 0.003],
              [0.124, 0.018],
            ],
            12,
          ),
        ),
        0.1,
      ).translate(x, FLOOR + 0.1, 1.46),
    )
  add(
    STRAP,
    tube(
      [
        [-0.37, FLOOR + 0.2, 1.46],
        [-0.36, FLOOR + 0.255, 1.48, 0.03],
        [-0.22, FLOOR + 0.255, 1.48, 0.03],
        [-0.21, FLOOR + 0.2, 1.46],
      ],
      0.009,
      5,
    ),
  )

  // A hard case and a wooden crate in front of the tent
  add(
    '#2c3036',
    plate(rectangle([-0.56, -0.02], [0, 0.17], 0.02), 0.44, { edge: 0.014 }).translate(
      0,
      FLOOR,
      0.52,
    ),
  )
  for (const z of [0.38, 0.52, 0.66])
    add('#23262b', box(0.5, 0.012, 0.04).translate(-0.29, FLOOR + 0.173, z))
  add(
    STEEL,
    ...[-0.45, -0.13].map((x) => block(0.05, 0.05, 0.014, 0.004).translate(x, FLOOR + 0.1, 0.742)),
  )
  add(WOOD, block(0.5, 0.15, 0.4, 0.008).translate(0.31, FLOOR + 0.078, 0.51))
  for (const y of [0.055, 0.105])
    add(STRAP, box(0.504, 0.007, 0.404).translate(0.31, FLOOR + y, 0.51))
  add(CANVAS, block(0.46, 0.06, 0.36, 0.024).translate(0.31, FLOOR + 0.165, 0.51))

  buildBoards(add)
  buildShovel(add)
}

/** Pressed boards for soft sand, on the right side of the rack. */
function buildBoards(add: (color: string, ...geometries: BufferGeometry[]) => void) {
  const slots = [0, 1, 2, 3].map((i) =>
    rectangle([-0.38 + i * 0.21, -0.25 + i * 0.21], [-0.042, 0.042], 0.012),
  )
  const stand = (geometry: BufferGeometry, x: number) =>
    geometry.rotateY(Math.PI / 2).translate(x, FLOOR + 0.1, 0.5)
  add(
    BOARD,
    stand(
      plate(rectangle([-0.53, 0.53], [-0.12, 0.12], 0.05), 0.024, { holes: slots, edge: 0.007 }),
      0.69,
    ),
  )
  add(
    STRAP,
    ...[0.12, 0.88].map((z) => block(0.052, 0.26, 0.03, 0.006).translate(0.69, FLOOR + 0.1, z)),
  )
}

/** On the left side; the blade points forwards. */
function buildShovel(add: (color: string, ...geometries: BufferGeometry[]) => void) {
  const [x, y] = [-0.69, FLOOR + 0.05]
  add(
    WOOD,
    tube(
      [
        [x, y, 0.26],
        [x, y, 1.1],
      ],
      0.0145,
      7,
    ),
  )
  add(
    STRAP,
    tube(
      [
        [x, y, 1.09],
        [x, y + 0.05, 1.13, 0.02],
        [x, y + 0.05, 1.2, 0.02],
        [x, y - 0.05, 1.2, 0.02],
        [x, y - 0.05, 1.13, 0.02],
        [x, y, 1.09],
      ],
      0.011,
      6,
    ),
  )
  const blade: Corner[] = [
    [0.03, 0.02],
    [0.06, 0.09, 0.03],
    [0.3, 0.085, 0.05],
    [0.36, 0, 0.06],
    [0.3, -0.085, 0.05],
    [0.06, -0.09, 0.03],
    [0.03, -0.02],
  ]
  add(
    STEEL,
    plate(blade, 0.01)
      .rotateY(Math.PI / 2)
      .translate(x, y, 0.3),
  )
  add(
    STEEL,
    tube(
      [
        [x, y, 0.36],
        [x, y, 0.16],
      ],
      0.019,
      7,
    ),
  )
  add(STRAP, ...[0.44, 0.98].map((z) => block(0.044, 0.05, 0.03, 0.006).translate(x + 0.01, y, z)))
}

/** A can with the cross pressed into its sides, two handles and a cap. */
function jerrycan(): BufferGeometry[] {
  const [width, height] = [0.25, 0.25]
  const outline: Corner[] = [
    [-width / 2, 0, 0.03],
    [width / 2, 0, 0.03],
    [width / 2, height, 0.035],
    [-width / 2 + 0.06, height, 0.03],
    [-width / 2, height - 0.045, 0.03],
  ]
  const slope = Math.atan2(height - 0.09, width - 0.08)
  return [
    plate(outline, 0.115, { edge: 0.018 }).translate(0, 0, 0),
    ...[-slope, slope].map((turn) =>
      box(0.23, 0.02, 0.128)
        .rotateZ(turn)
        .translate(0, height * 0.46, 0),
    ),
    ...[-0.026, 0.026].map((z) =>
      tube(
        [
          [-0.03, height - 0.005, z],
          [-0.03, height + 0.03, z, 0.015],
          [0.08, height + 0.03, z, 0.015],
          [0.08, height - 0.005, z],
        ],
        0.007,
        4,
        { caps: false },
      ),
    ),
    turned(
      [
        [0.022, 0],
        [0.022, 0.045, 0.006],
        [0, 0.045],
      ],
      8,
    )
      .rotateZ(0.6)
      .translate(-0.085, height - 0.03, 0),
  ]
}

/** Lets a soft roll sink flat onto the floor. */
function slump(geometry: BufferGeometry, floor: number): BufferGeometry {
  const position = geometry.getAttribute('position') as BufferAttribute
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    if (y < 0) position.setZ(i, position.getZ(i) * (1 - y * 1.4))
    position.setY(i, Math.max(y, -floor))
  }
  return geometry
}
