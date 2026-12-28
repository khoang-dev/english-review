import { Vector3 } from 'three'
import { rectangle } from './body'
import type { Looks } from './looks'
import { BELT, EAVES, TAIL, cab, cabTail } from './lines'
import { bar, block, plane, plate, sheet, tube } from './shapes'
import type { Corner, Parts, Surface } from './shapes'

/** Windows, pillars and roof, with mirrors, wipers and the snorkel. */

const GLASS = { edge: 0.002, depth: 0.004, lift: -0.016 }
/** Black frames are deep enough to see their thickness. */
const FRAME = { edge: 0.007, frame: 0.026 }

const roof: Surface = {
  at: (x, z) =>
    new Vector3(x, 1.717 - 0.022 * (x / 0.775) ** 2 - 0.014 * ((z - 0.65) / 1.15) ** 2, z),
  us: [-0.4, 0, 0.4],
  vs: [0.1, 1.2],
  flip: true,
}

/** The plane of the windscreen; v runs up along the glass. */
const screen = plane([0, 1.13, -0.66], [1, 0, 0], [0, 0.932, 0.362], true)

/** Adds everything between the belt and the roof rack. */
export function buildCabin(parts: Parts, looks: Looks) {
  const { roof: paint, gloss, glass, plastic, dark } = looks

  // A black core, so that no gap lets the light through
  const core: Corner[] = rectangle([-0.79, 0.79], [-1.17, 1.17], 0.05)
  parts.add(
    dark,
    bar(
      core,
      [
        [0, 1.06, 0.58],
        [0, 1.66, 0.635],
      ],
      { up: [0, 0, 1], size: (t) => 1 - 0.115 * t },
    ),
  )

  const doorWindow: Corner[] = [
    [-0.5, 1.168, 0.04],
    [0.35, 1.168, 0.04],
    [0.35, 1.597, 0.04],
    [-0.345, 1.597, 0.05],
  ]
  const rearWindow = rectangle([0.462, 1.31], [1.168, 1.597], 0.045)
  const frontFrame: Corner[] = [
    [-0.605, BELT],
    [0.396, BELT],
    [0.396, EAVES],
    [-0.405, EAVES],
  ]
  parts.both(
    gloss,
    sheet(cab, frontFrame, { holes: [doorWindow], ...FRAME }),
    sheet(cab, rectangle([0.406, 1.365], [BELT, EAVES], 0.01), { holes: [rearWindow], ...FRAME }),
    // The pillar beside the windscreen
    bar(
      [
        [-0.032, -0.03, 0.014],
        [0.032, -0.03, 0.014],
        [0.032, 0.03, 0.014],
        [-0.032, 0.03, 0.014],
      ],
      [
        [0.803, 1.1, -0.655],
        [0.727, 1.665, -0.445],
      ],
    ),
  )
  parts.both(glass, sheet(cab, doorWindow, GLASS), sheet(cab, rearWindow, GLASS))

  const corner = rectangle([1.376, 1.884], [BELT, EAVES + 0.01], 0.015)
  parts.both(paint, sheet(cab, corner, { edge: 0.007 }))
  const tailWindow = rectangle([-0.595, 0.595], [1.18, 1.585], 0.05)
  parts.add(
    paint,
    sheet(cabTail, rectangle([-0.694, 0.694], [BELT, EAVES + 0.01], 0.015), {
      holes: [tailWindow],
      ...FRAME,
    }),
    sheet(roof, rectangle([-0.782, 0.782], [-0.5, TAIL - 0.025], 0.075), {
      edge: 0.026,
      depth: 0.07,
    }),
  )
  parts.add(glass, sheet(cabTail, tailWindow, GLASS))
  // Pressed ribs keep the roof stiff
  for (const x of [-0.54, -0.18, 0.18, 0.54])
    parts.add(paint, block(0.06, 0.024, 1.9, 0.01).translate(x, roof.at(x, 0.65).y - 0.006, 0.68))

  const pane: Corner[] = [
    [-0.735, 0.045, 0.045],
    [0.735, 0.045, 0.045],
    [0.67, 0.5, 0.045],
    [-0.67, 0.5, 0.045],
  ]
  const screenFrame: Corner[] = [
    [-0.8, -0.03],
    [0.8, -0.03],
    [0.72, 0.565],
    [-0.72, 0.565],
  ]
  parts.add(gloss, sheet(screen, screenFrame, { holes: [pane], ...FRAME }))
  parts.add(glass, sheet(screen, pane, GLASS))

  // Rain gutters, and louvres in the wide rear pillar
  parts.both(
    gloss,
    block(0.02, 0.014, 2.1, 0.005).translate(0.785, 1.652, 0.62),
    ...[1.25, 1.31, 1.37].map((y) =>
      block(0.014, 0.024, 0.17, 0.005)
        .rotateZ(0.5)
        .translate(cab.at(1.55, y).x + 0.002, y, 1.55),
    ),
  )
  // Wipers rest on the glass
  for (const x of [-0.42, 0.24])
    parts.add(
      plastic,
      tube(
        [
          [x, 1.14, -0.68],
          [x + 0.03, 1.2, -0.655],
          [x + 0.36, 1.215, -0.644],
        ],
        0.007,
        4,
      ),
    )
  parts.add(
    plastic,
    tube(
      [
        [0.5, 1.2, 1.795],
        [0.42, 1.24, 1.8],
        [0.16, 1.5, 1.762],
      ],
      0.007,
      4,
    ),
  )
  buildMirrors(parts, looks)
  buildSnorkel(parts, looks)
}

function buildMirrors(parts: Parts, { gloss, chrome, plastic }: Looks) {
  parts.both(
    plastic,
    tube(
      [
        [0.8, 1.17, -0.5],
        [0.93, 1.19, -0.52],
        [0.99, 1.22, -0.52],
      ],
      0.016,
      6,
    ),
    tube(
      [
        [0.78, 1.36, -0.45],
        [0.93, 1.35, -0.52],
        [0.99, 1.33, -0.52],
      ],
      0.012,
      6,
    ),
  )
  const housing = rectangle([0.925, 1.075], [1.175, 1.4], 0.03)
  parts.both(gloss, plate(housing, 0.075, { edge: 0.02 }).translate(0, 0, -0.52))
  const mirror = rectangle([0.94, 1.06], [1.19, 1.385], 0.022)
  parts.both(chrome, plate(mirror, 0.008).translate(0, 0, -0.482))
}

/** The engine breathes through a pipe up the right pillar, dry even in deep water. */
function buildSnorkel(parts: Parts, { plastic, dark, steel }: Looks) {
  const section = rectangle([-0.036, 0.036], [-0.027, 0.027], 0.014)
  parts.add(
    plastic,
    plate(
      [
        [-1.17, 1.0, 0.03],
        [-0.72, 1.0, 0.03],
        [-0.72, 1.085, 0.03],
        [-1.06, 1.085, 0.05],
      ],
      0.05,
      { edge: 0.014 },
    )
      .rotateY(-Math.PI / 2)
      .translate(0.868, 0, 0),
    bar(
      section,
      [
        [0.872, 1.045, -1.0],
        [0.872, 1.06, -0.76, 0.07],
        [0.788, 1.67, -0.522, 0.05],
        [0.788, 1.82, -0.5],
      ],
      { up: [1, 0, 0] },
    ),
    plate(rectangle([-0.055, 0.055], [-0.07, 0.07], 0.03), 0.13, { edge: 0.02 }).translate(
      0.788,
      1.87,
      -0.505,
    ),
  )
  parts.add(
    dark,
    plate(rectangle([-0.04, 0.04], [-0.053, 0.053], 0.02), 0.01).translate(0.788, 1.87, -0.571),
  )
  for (const y of [1.835, 1.87, 1.905])
    parts.add(plastic, block(0.084, 0.008, 0.012, 0.002).translate(0.788, y, -0.576))
  for (const [x, y, z] of [
    [0.825, 1.33, -0.655],
    [0.795, 1.56, -0.565],
  ] as const)
    parts.add(steel, block(0.088, 0.022, 0.07, 0.004).rotateX(0.37).translate(x, y, z))
}
