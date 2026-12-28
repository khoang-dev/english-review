import type { Looks } from './looks'
import { FRONT, REAR, WHEEL } from './lines'
import { block, box, coil, tint, tube, turned } from './shapes'
import type { Parts } from './shapes'

/** What shows in the wheel wells and under the car: axles, springs, frame and side steps. */
export function buildChassis(parts: Parts, { steel, plastic, alloy, gear, chrome }: Looks) {
  parts.both(steel, box(0.08, 0.1, 3.5).translate(0.42, 0.5, -0.05))
  parts.add(plastic, block(0.6, 0.12, 0.9, 0.03).translate(0, 0.48, 0.1))
  for (const z of [FRONT, REAR]) {
    const y = WHEEL.radius
    parts.add(
      steel,
      tube(
        [
          [-0.68, y, z],
          [0.68, y, z],
        ],
        0.042,
        8,
      ),
    )
    // The gears sit off the middle, in a round housing
    const x = z < 0 ? 0.14 : 0
    parts.add(
      steel,
      turned(
        [
          [0, -0.11],
          [0.07, -0.11, 0.03],
          [0.128, 0, 0.08],
          [0.07, 0.11, 0.03],
          [0, 0.11],
        ],
        12,
      )
        .rotateX(Math.PI / 2)
        .translate(x, y, z),
    )
    parts.both(gear, tint(coil(0.055, 0.45, 4, 0.013).translate(0.565, 0.5, z), '#d99a16'))
    parts.both(
      chrome,
      tube(
        [
          [0.565, 0.48, z],
          [0.565, 0.98, z],
        ],
        0.016,
        5,
        { caps: false },
      ),
    )
    parts.both(
      gear,
      tint(
        tube(
          [
            [0.565, 0.6, z + 0.12],
            [0.565, 0.98, z + 0.16],
          ],
          0.03,
          7,
        ),
        '#b3261a',
      ),
    )
    parts.both(steel, box(0.16, 0.03, 0.16).translate(0.565, 0.49, z + 0.02))
  }
  // Steps along the sills
  parts.both(
    steel,
    tube(
      [
        [0.76, 0.47, -0.7],
        [0.905, 0.445, -0.64, 0.07],
        [0.905, 0.445, 0.44, 0.07],
        [0.76, 0.47, 0.5],
      ],
      0.032,
      8,
    ),
  )
  parts.both(plastic, block(0.1, 0.012, 0.86, 0.004).translate(0.885, 0.48, -0.1))
  for (const z of [-0.42, -0.1, 0.22])
    parts.both(alloy, box(0.075, 0.006, 0.2).translate(0.887, 0.488, z))
}
