import { MathUtils, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import type { Looks } from './looks'
import { FLANK, FRONT, NOSE, REAR, TAIL, arch, archHalf, flank, nose, tail } from './lines'
import { bar, block, box, plane, sheet, turned } from './shapes'
import type { Corner, Parts, Surface } from './shapes'

/** The painted lower body: wings, doors, bonnet and tailgate, with dark gaps between them. */

const { smoothstep } = MathUtils

export const rectangle = (
  x: readonly [number, number],
  y: readonly [number, number],
  radius = 0.02,
): Corner[] => [
  [x[0], y[0], radius],
  [x[1], y[0], radius],
  [x[1], y[1], radius],
  [x[0], y[1], radius],
]

/** Height of the bonnet: it rises to the windscreen and has a raised middle. */
const bonnetY = (x: number, z: number) =>
  MathUtils.mapLinear(z, NOSE, -0.7, 1.128, 1.148) -
  0.01 * (x / 0.65) ** 2 +
  0.034 * (1 - smoothstep(Math.abs(x), 0.36, 0.43)) * smoothstep(z, -1.87, -1.74)

const BEND = [0.36, 0.38, 0.41, 0.43]
const bonnet: Surface = {
  at: (x, z) => new Vector3(x, bonnetY(x, z), z),
  us: [...BEND.map((x) => -x), ...BEND],
  vs: [-1.87, -1.83, -1.78, -1.74],
  flip: true,
}

/** Adds the panels of the lower body and the dark core that shows in the gaps. */
export function buildBody(parts: Parts, looks: Looks) {
  const { coat, dark, plastic } = looks
  const wing: Corner[] = [
    [-0.625, 0.56, 0.012],
    [-0.625, FLANK.top, 0.012],
    [FLANK.front, FLANK.top, 0.012],
    [FLANK.front, 0.66, 0.012],
    ...arch(FRONT, 0.66, 0.56),
  ]
  const quarter: Corner[] = [
    [0.407, FLANK.top, 0.012],
    [0.407, 0.56, 0.012],
    ...arch(REAR, 0.56, 0.66),
    [FLANK.rear, 0.66, 0.012],
    [FLANK.rear, FLANK.top, 0.012],
  ]
  const door = rectangle([-0.613, 0.395], [0.585, FLANK.top], 0.022)
  parts.both(coat, sheet(flank, wing), sheet(flank, door), sheet(flank, quarter))
  parts.add(
    coat,
    sheet(nose, rectangle([-0.753, 0.753], [0.66, 1.085], 0.015), {
      holes: [rectangle([-0.712, 0.712], [0.735, 1.065], 0.06)],
      frame: 0.05,
      edge: 0.008,
    }),
    sheet(tail, rectangle([-0.723, 0.723], [0.665, FLANK.top], 0.02)),
    sheet(bonnet, rectangle([-0.652, 0.652], [NOSE - 0.004, -0.705], 0.03), {
      edge: 0.014,
      depth: 0.045,
    }),
  )

  // Black tread plates on top of the wings, and the vents before the windscreen
  const top = plane([0, 1.12, 0], [1, 0, 0], [0, 0, 1], true)
  parts.both(plastic, sheet(top, rectangle([0.668, 0.813], [NOSE + 0.045, -0.66], 0.02)))
  parts.both(plastic, ...[0.71, 0.77].map((x) => box(0.018, 0.008, 1.1).translate(x, 1.122, -1.28)))
  parts.add(plastic, block(1.6, 0.03, 0.12).translate(0, 1.125, -0.655))
  for (let i = 0; i < 4; i++)
    parts.add(dark, box(0.3, 0.006, 0.03).translate(-0.54 + i * 0.36, 1.141, -0.665))

  buildCore(parts, looks)
  buildFlares(parts, looks)
  buildFittings(parts, looks)
}

/** What lies behind the panels; its faces are also the walls of the wheel wells. */
function buildCore(parts: Parts, { dark }: Looks) {
  const fill = (x: number, y: [number, number], z: [number, number]) =>
    box(2 * x, y[1] - y[0], z[1] - z[0]).translate(0, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2)
  parts.add(
    dark,
    fill(0.812, [0.5, 1.1], [-0.84, 0.7]),
    fill(0.5, [0.52, 1.1], [NOSE + 0.06, -0.8]),
    fill(0.785, [0.965, 1.1], [NOSE + 0.06, -0.8]),
    fill(0.785, [0.62, 1], [NOSE + 0.05, NOSE + 0.1]),
    fill(0.5, [0.55, 1.1], [0.66, TAIL - 0.025]),
    fill(0.81, [0.965, 1.1], [0.66, TAIL - 0.04]),
    fill(0.8, [0.62, 1], [TAIL - 0.075, TAIL - 0.03]),
  )
}

/** Black flares round the wheel openings, bolted on. */
function buildFlares(parts: Parts, { plastic, chrome }: Looks) {
  const section: Corner[] = [
    [0.09, 0.84, 0.004],
    [0.088, 0.872, 0.008],
    [0.045, 0.98, 0.012],
    [-0.012, 0.974, 0.014],
    [-0.012, 0.8, 0.004],
  ]
  for (const wheel of [FRONT, REAR]) {
    const path = arch(wheel, 0.5, 0.5).map(([z, y, radius]) => [0, y, z, radius] as const)
    parts.both(plastic, bar(section, path, { up: [1, 0, 0] }))
    const bolts = [-1, 1].flatMap((end) =>
      [0.66, 0.86].map((y) => [y, wheel + end * (archHalf(y) + 0.067)] as const),
    )
    for (const [y, z] of bolts) parts.both(chrome, stud(0.011, 0.01).translate(0.925, y, z))
  }
}

/** A small round piece that looks to the right. */
const stud = (radius: number, height: number, sides = 6): BufferGeometry =>
  turned(
    [
      [radius, 0],
      [radius, height, radius * 0.4],
      [0, height],
    ],
    sides,
  ).rotateZ(-Math.PI / 2)

/** Hinges, handles, latches, fuel cap and sills. */
function buildFittings(parts: Parts, { plastic, gloss, steel, indicator, alloy }: Looks) {
  const on = (z: number, y: number, lift = 0) => flank.at(z, y).add(new Vector3(lift, 0, 0))
  const put = (geometry: BufferGeometry, place: Vector3) =>
    geometry.translate(place.x, place.y, place.z)

  for (const y of [0.72, 0.99]) {
    parts.both(
      steel,
      put(
        turned(
          [
            [0.013, -0.045],
            [0.013, 0.045, 0.004],
            [0, 0.045],
          ],
          8,
        ),
        on(-0.619, y, 0.012),
      ),
      put(block(0.014, 0.05, 0.07, 0.004), on(-0.665, y, 0.004)),
      put(block(0.014, 0.05, 0.1, 0.004), on(-0.56, y, 0.004)),
    )
  }
  // The handle stands before a dark hollow
  parts.both(plastic, put(box(0.012, 0.075, 0.2), on(0.25, 1.0, 0.001)))
  parts.both(
    gloss,
    put(block(0.018, 0.026, 0.17, 0.007), on(0.25, 1.006, 0.03)),
    put(block(0.03, 0.03, 0.022, 0.006), on(0.18, 1.006, 0.016)),
    put(block(0.03, 0.03, 0.022, 0.006), on(0.32, 1.006, 0.016)),
  )
  // Fuel cap on the right
  parts.add(gloss, put(stud(0.078, 0.012, 18), on(0.555, 0.84)))
  parts.add(alloy, put(stud(0.058, 0.02, 18), on(0.555, 0.84)))

  // Rubber latches hold the bonnet, hinges carry it
  parts.both(
    plastic,
    block(0.075, 0.018, 0.035, 0.005).translate(0.655, 1.137, -1.62),
    block(0.07, 0.022, 0.09, 0.006).translate(0.52, 1.148, -0.725),
  )
  // Hot air leaves through slots in the raised middle
  for (const z of [-1.3, -1.235, -1.17, -1.105])
    parts.both(plastic, box(0.17, 0.014, 0.026).rotateX(0.35).translate(0.2, 1.174, z))
  parts.both(indicator, put(block(0.014, 0.035, 0.075, 0.005), on(-1.79, 1.005, 0.003)))

  // Sill and side step
  parts.both(plastic, block(0.06, 0.1, 1.5, 0.01).translate(0.822, 0.512, -0.07))
}
