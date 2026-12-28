import type { Material } from 'three'
import type { Trims } from '../../kit/materials'
import { STRIPE, UNDER_CABIN } from './body'
import { baseX, cabin, cantX, cantY, flank, flankX, footX, roof, topY, windowFoot } from './form'
import { fill, inside, outline } from './shapes'
import type { Flat, Parts } from './shapes'
import { band, bead, net, sheet, steps } from './surface'
import type { Spot } from './surface'

/** Roof, pillars and glass. The painted skin is left out where a window covers it. */

const waist = (z: number) => topY(z, baseX(z))

/** Mirrors half an outline that starts and ends in the middle of the car. */
const whole = (half: Flat[]): Flat[] => [
  ...half,
  ...half
    .slice(1, -1)
    .reverse()
    .map(([z, x]) => [z, -x] as const),
]

function windscreen(): Flat[] {
  const low = steps(0, 0.64, 7).map((x) => [windowFoot(x, -1) + 0.028, x] as const)
  const pillar = steps(-0.39, -0.1, 4).map((z) => [z, cantX(z) - 0.026] as const)
  const header = steps(0.5, 0, 5).map((x) => [-0.075 + 0.05 * (x / 0.55) ** 2, x] as const)
  const corner = [windowFoot(0.69, -1) + 0.03, cantX(windowFoot(0.69, -1) + 0.03) - 0.03, 0.06]
  return whole(
    outline(
      [
        ...low,
        corner as [number, number, number],
        ...pillar,
        [-0.032, cantX(-0.032) - 0.03, 0.05],
        ...header,
      ],
      0.12,
      false,
    ),
  )
}

function rearWindow(): Flat[] {
  const header = steps(0, 0.42, 4).map((x) => [0.87 + 0.03 * (x / 0.5) ** 2, x] as const)
  const sides = steps(0.98, 1.5, 5).map((z) => [z, cantX(z) - 0.05] as const)
  const low = steps(0.42, 0, 4).map((x) => [1.665 - 0.05 * (x / 0.5) ** 2, x] as const)
  return whole(
    outline(
      [
        ...header,
        [0.9, cantX(0.9) - 0.045, 0.06],
        ...sides,
        [1.625, cantX(1.625) - 0.055, 0.07],
        ...low,
      ],
      0.12,
      false,
    ),
  )
}

/** Side glass in the side view, `[z, y]`, from the windscreen pillar to the quarter window. */
const glassTop = (z: number) => cantY(z) - 0.034 - 0.018 * Math.max(0, -z / 0.4)
const glassLow = (z: number) => waist(z) + 0.02
const doorWindow = (): Flat[] =>
  outline([
    [-0.4, glassLow(-0.4), 0.02],
    ...steps(-0.32, 0.5, 8).map((z) => [z, glassLow(z)] as const),
    [0.585, glassLow(0.585), 0.012],
    [0.565, glassTop(0.565), 0.02],
    ...steps(0.5, -0.32, 9).map((z) => [z, glassTop(z)] as const),
  ])
const quarterWindow = (): Flat[] =>
  outline([
    [0.63, glassLow(0.63), 0.012],
    ...steps(0.7, 0.98, 3).map((z) => [z, glassLow(z)] as const),
    [1.07, glassLow(1.07), 0.03],
    [0.93, glassTop(0.93), 0.05],
    ...steps(0.86, 0.68, 3).map((z) => [z, glassTop(z)] as const),
    [0.61, glassTop(0.61), 0.012],
  ])

const along = (loop: Flat[], on: (a: number, b: number) => Spot) => loop.map(([a, b]) => on(a, b))

export function buildCabin(parts: Parts, coat: Material, stripes: Material, trims: Trims) {
  const front = windscreen()
  const rear = rearWindow()
  const door = doorWindow()
  const quarter = quarterWindow()

  const zs = [
    ...steps(-0.88, UNDER_CABIN[0], 7),
    ...steps(UNDER_CABIN[0], UNDER_CABIN[1], 27).slice(1),
    // One row more lies on the boot lid, so that no gap shows between the two
    UNDER_CABIN[1] + 0.012,
  ]
  const xs = (z: number) => {
    const foot = footX(z)
    const cant = cantX(z)
    const base = baseX(z)
    const wide = Math.max(0.03, Math.min(0.05, (base - cant) * 0.45))
    const low = Math.max(cant + wide, base - (foot - base) * 0.9)
    // Just above the lower edge of the side windows, so that no painted cell reaches behind them
    const sash = Math.max(cant + wide, Math.min(low, flankX(z, waist(z) + 0.036)))
    return [
      foot + 0.008,
      base + (foot - base) * 0.45,
      base,
      (base + low) / 2,
      low,
      sash,
      (sash + cant + wide) / 2,
      ...steps(cant + wide, cant - 0.045, 5),
      (cant - 0.045 + STRIPE[1]) / 2,
      STRIPE[1],
      0.17,
      STRIPE[0],
      0,
    ]
  }
  const rows = zs.map((z) => xs(z).map((x) => cabin(z, x, z >= UNDER_CABIN[0])))
  const last = rows[0]!.length - 1
  const covered = (row: number, column: number) => {
    const spots = [
      rows[row]![column]!,
      rows[row]![column + 1]!,
      rows[row + 1]![column]!,
      rows[row + 1]![column + 1]!,
    ]
    return (
      spots.every(({ at }) => inside(front, at.z, at.x) || inside(rear, at.z, at.x)) ||
      spots.every(({ at }) => inside(door, at.z, at.y)) ||
      spots.every(({ at }) => inside(quarter, at.z, at.y))
    )
  }
  const striped = (column: number) => column === last - 3 || column === last - 2
  parts.both(
    coat,
    net(rows, (row, column) => !striped(column) && !covered(row, column)),
  )
  parts.both(
    stripes,
    net(rows, (row, column) => striped(column) && !covered(row, column)),
  )

  // Glass in a black rubber, with a bright moulding around it
  const behind = (z: number, x: number, lift = 0) => {
    const spot = cabin(z, x)
    spot.at.addScaledVector(spot.up, lift)
    return spot
  }
  for (const [loop, on] of [
    [front, roof],
    [rear, behind],
  ] as const) {
    parts.add(
      trims.glass,
      fill(loop, (z, x) => on(z, x, 0.002), 4),
    )
    const spots = along(loop, on)
    parts.add(trims.gloss, band(spots, 0.044, 0.0032, true))
    parts.add(trims.chrome, bead(spots, 0.017, 0.007, { closed: true }))
  }
  for (const loop of [door, quarter]) {
    parts.both(
      trims.glass,
      fill(loop, (z, y) => flank(z, y, 0.002)),
    )
    const spots = along(loop, (z, y) => flank(z, y))
    parts.both(trims.gloss, band(spots, 0.03, 0.003, true))
    parts.both(trims.chrome, bead(spots, 0.013, 0.006, { closed: true, sides: 3 }))
  }
  // Post between the side windows, and the strip on which they stand
  parts.both(
    trims.gloss,
    sheet(
      (t, u) => {
        const z = 0.585 + u * 0.045 - 0.02 * t
        return flank(z, glassLow(z) + (glassTop(z) - glassLow(z)) * t, 0.0022).at
      },
      steps(0, 1, 5),
      [0, 1],
    ),
  )
  parts.both(
    trims.chrome,
    bead(
      steps(-0.47, 1.1, 20).map((z) => flank(z, waist(z) + 0.004)),
      0.016,
      0.009,
    ),
  )

  // Louvres over the quarter window: blades that stand out at their lower edge
  for (const share of steps(0.1, 0.86, 5)) {
    const height = (z: number) => glassLow(z) + (glassTop(z) - glassLow(z)) * share
    const from = 0.632
    const to = 1.052 - 0.145 * share
    const blade = (u: number, v: number) => {
      const z = from + (to - from) * u
      const end = Math.min(1, Math.min(u, 1 - u) * 14)
      return flank(z, height(z) + 0.03 - v * 0.034, 0.004 + 0.017 * v * end).at
    }
    const under = (u: number, v: number) => {
      const z = from + (to - from) * u
      const end = Math.min(1, Math.min(u, 1 - u) * 14)
      return flank(z, height(z) - 0.004 + v * 0.004, 0.004 + 0.017 * (1 - v) * end).at
    }
    const us = [0, 0.07, 0.35, 0.65, 0.93, 1]
    parts.both(coat, sheet(blade, us, [0, 0.5, 1], false), sheet(under, us, [0, 1], false))
  }
}
