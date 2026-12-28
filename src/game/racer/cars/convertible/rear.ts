import { PlaneGeometry, Vector3 } from 'three'
import { softBox } from '../../kit/geometry'
import type { Body } from './body'
import { bumper, overrider, smallLamp } from './front'
import { print, tint } from './materials'
import type { Materials } from './materials'
import { bar, round, vec } from './shapes'
import type { Parts } from './shapes'
import { moulding, stations, sweep } from './surface'
import type { Spot } from './surface'

/** The tail with its lamps and pipes, and the chrome along the sides. */

/** Ends of the two exhaust pipes; the left one is the mirrored right one. */
export const PIPE = vec(0.3, 0.242, 1.955)

export function buildRear(parts: Parts, { hull }: Body, materials: Materials): Vector3 {
  const { chrome, dark, prints } = materials
  const { blade, place } = bumper(hull, 'rear', 0.385, 1.62, 0.036)
  parts.add(chrome, blade)
  overrider(parts, materials, place(0.24), 0.14)

  // Round twin lamps; the outer one shows around the corner
  const behind = vec(0, 0, -1)
  const lamps = ([0.605, 0.465] as const).map((x, i) => {
    const spot = hull.hit(vec(x, 0.585, 2.2), behind, 7, 0.92)
    const axis = spot.normal
      .clone()
      .lerp(vec(0, 0.1, 1), 0.5)
      .normalize()
    smallLamp(parts, materials, spot.at, axis, i ? 0.05 : 0.06, 'taillight')
    return spot.at.clone().addScaledVector(axis, 0.02)
  })

  // Number plate with its little lamp
  const plate = vec(0, 0.545, 2.0)
  parts.add(
    chrome,
    softBox(0.372, 0.106, 0.03, 0.008, 1).translate(plate.x, plate.y, plate.z - 0.012),
  )
  parts.add(
    prints,
    print(new PlaneGeometry(0.36, 0.094), 'plate').translate(plate.x, plate.y, plate.z + 0.0045),
  )
  parts.add(
    chrome,
    round(
      [
        [0, 0.02],
        [0.014, 0.016],
        [0.02, 0],
        [0.02, -0.03],
      ],
      vec(0, 0.625, 1.978),
      vec(0, 0.35, 1),
      14,
    ),
  )

  // Twin pipes
  const { x, y, z } = PIPE
  parts.both(
    chrome,
    round(
      [
        [0.025, -0.14],
        [0.0255, -0.002],
        [0.0285, 0.001],
        [0.031, -0.003],
        [0.031, -0.34],
      ],
      vec(x, y, z),
      vec(0, 0, 1),
      18,
    ),
  )
  parts.both(
    dark,
    round(
      [
        [0, 0],
        [0.026, 0],
      ],
      vec(x, y, z - 0.09),
      vec(0, 0, 1),
      14,
    ),
  )
  parts.both(
    dark,
    bar(
      [
        [x, y, z - 0.33],
        [x, y - 0.005, 1.4],
        [x - 0.06, 0.2, 0.95],
      ],
      0.05,
    ),
  )
  return lamps[0]!
}

/** Lifts spots off the skin. */
const lifted = (spots: Spot[], lift: (t: number) => number): Spot[] =>
  spots.map(({ at, normal }, i) => ({
    at: at.clone().addScaledVector(normal, lift(i / (spots.length - 1))),
    normal,
  }))

export function buildSides(parts: Parts, { hull }: Body, materials: Materials) {
  const { chrome, dark } = materials
  // The trim line, pointed at both ends
  const pointed = (t: number) => Math.min(1, Math.min(t, 1 - t) * 16 + 0.15) ** 0.7
  const along = [-0.615, -0.2, 0.3, 0.765].map((z) => hull.side(z, 0.468 + 0.02 * (z + 0.1) ** 2))
  parts.both(
    chrome,
    sweep(stations(hull.line(along, 7)), moulding(0.018, 0.008, 4), { size: pointed }),
  )

  // Three gills behind the front wheel
  for (let i = 0; i < 3; i++) {
    const z = -0.79 + i * 0.05
    const gill = hull.line([hull.side(z, 0.43), hull.side(z - 0.006, 0.5), hull.side(z, 0.57)], 5)
    parts.both(dark, sweep(stations(gill), moulding(0.026, 0.0022, 4), { size: pointed }))
    const lip = hull.line(
      [hull.side(z - 0.013, 0.435), hull.side(z - 0.019, 0.5), hull.side(z - 0.013, 0.565)],
      5,
    )
    parts.both(chrome, sweep(stations(lip), moulding(0.008, 0.006, 3), { size: pointed }))
  }

  // Door handle: a slim bow and its button
  const grip = hull.line([hull.side(0.4, 0.675), hull.side(0.47, 0.677), hull.side(0.55, 0.675)], 6)
  const bow = lifted(grip, (t) => 0.004 + 0.02 * Math.sin(Math.PI * t) ** 0.6)
  parts.both(chrome, sweep(stations(bow), moulding(0.017, 0.009, 5)))
  parts.both(chrome, sweep(stations(bow), [...moulding(0.017, -0.004, 5)]))
  for (const { at, normal } of [grip[0]!, grip.at(-1)!])
    parts.both(
      chrome,
      round(
        [
          [0, 0.012],
          [0.009, 0.01],
          [0.014, 0.003],
          [0.0145, -0.004],
        ],
        at,
        normal,
        14,
      ),
    )

  // Round mirrors on the doors
  const foot = hull.top(-0.1, 0.735)
  const head = foot.at.clone().add(vec(0.045, 0.085, 0.01))
  parts.both(
    chrome,
    bar(
      [
        [foot.at.x, foot.at.y - 0.01, foot.at.z],
        [foot.at.x + 0.012, foot.at.y + 0.045, foot.at.z],
        [head.x, head.y, head.z],
      ],
      0.011,
      0.016,
      { steps: 6 },
    ),
    round(
      [
        [0, 0.05],
        [0.026, 0.042],
        [0.043, 0.02],
        [0.047, 0],
        [0.045, -0.008],
        [0.04, -0.009],
      ],
      head,
      vec(0.1, 0, -1),
      16,
    ),
  )
  parts.both(
    chrome,
    round(
      [
        [0, 0],
        [0.042, 0],
      ],
      head.clone().add(vec(-0.001, 0, 0.008)),
      vec(-0.12, 0.03, 1),
      16,
    ),
  )

  // A racing filler cap on the left haunch
  const filler = hull.top(1.2, 0.6)
  filler.at.x *= -1
  filler.normal.x *= -1
  const lever = [-0.034, 0, 0.034].map((z) => {
    const at = filler.at.clone().addScaledVector(filler.normal, 0.024 - Math.abs(z) * 0.08)
    return [at.x, at.y, at.z + z] as const
  })
  parts.add(
    chrome,
    round(
      [
        [0, 0.02],
        [0.028, 0.019],
        [0.036, 0.013],
        [0.038, 0.005],
        [0.047, 0.003],
        [0.049, -0.01],
      ],
      filler.at,
      filler.normal,
      20,
    ),
    bar(lever, 0.014, 0.008, { steps: 4, sides: 6 }),
  )
}

/** A chrome rack on the boot with a small suitcase strapped to it. */
export function buildLuggage(parts: Parts, { hull }: Body, materials: Materials) {
  const { chrome, cloth } = materials
  const [front, back] = [1.18, 1.6]
  const deck = (z: number) => hull.top(z, 0).at.y
  const slope = (deck(back) - deck(front)) / (back - front)
  const y = (z: number) => deck(front) + slope * (z - front) + 0.045
  const wide = 0.3
  const rail = [
    [wide - 0.03, front],
    [wide, front + 0.03],
    [wide, back - 0.03],
    [wide - 0.03, back],
  ] as const
  parts.both(
    chrome,
    bar(
      [[0, y(front), front], ...rail.map(([x, z]) => [x, y(z), z] as const), [0, y(back), back]],
      0.014,
      0.014,
      { steps: 16, sides: 5 },
    ),
  )
  for (const x of [0.1, 0.2])
    parts.both(
      chrome,
      bar(
        [
          [x, y(front), front],
          [x, y(back), back],
        ],
        0.012,
        0.007,
        { steps: 1, sides: 6 },
      ),
    )
  for (const z of [front + 0.05, back - 0.05]) {
    const foot = hull.top(z, wide)
    parts.both(
      chrome,
      bar(
        [
          [wide, y(z), z],
          [wide, foot.at.y - 0.004, z],
        ],
        0.011,
        0.011,
        {
          steps: 1,
          sides: 6,
          reference: vec(0, 0, 1),
        },
      ),
      round(
        [
          [0, 0.006],
          [0.014, 0.005],
          [0.018, -0.003],
        ],
        foot.at,
        foot.normal,
        12,
      ),
    )
  }

  // The suitcase, sitting level with the rack
  const size = { x: 0.52, y: 0.135, z: 0.32 }
  const middle = (front + back) / 2 - 0.01
  const tilt = -Math.atan(slope)
  const lift = y(middle) + 0.008 + size.y / 2
  const put = (geometry: ReturnType<typeof softBox>, color: string, light = 1) =>
    parts.add(
      cloth,
      tint(geometry.rotateX(tilt).translate(0, lift, middle), color, (at) =>
        at.y > lift - 0.05 ? light : light * 0.6,
      ),
    )
  put(softBox(size.x, size.y, size.z, 0.022, 2), '#9a5a2b')
  put(softBox(size.x + 0.004, 0.008, size.z + 0.004, 0.004, 1).translate(0, 0.022, 0), '#4d2712')
  for (const x of [-0.15, 0.15]) {
    put(softBox(0.034, size.y + 0.008, size.z + 0.008, 0.02, 1).translate(x, 0, 0), '#3b1f10')
    parts.add(
      chrome,
      softBox(0.044, 0.03, 0.006, 0.003, 1)
        .translate(x, -0.012, size.z / 2 + 0.006)
        .rotateX(tilt)
        .translate(0, lift, middle),
    )
  }
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      put(
        softBox(0.05, size.y + 0.005, 0.05, 0.022, 1).translate(
          x * (size.x / 2 - 0.0225),
          0,
          z * (size.z / 2 - 0.0225),
        ),
        '#5c3017',
      )
  const grip = bar(
    [
      [-0.055, 0.01, size.z / 2],
      [-0.045, 0.012, size.z / 2 + 0.024],
      [0.045, 0.012, size.z / 2 + 0.024],
      [0.055, 0.01, size.z / 2],
    ],
    0.013,
    0.013,
    { steps: 10, sides: 6 },
  )
  put(grip as ReturnType<typeof softBox>, '#3b1f10')
}
