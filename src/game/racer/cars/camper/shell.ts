import { MathUtils, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import type { Parts, Flat, Profile } from './forms'
import { Mold, bead, gap, inwards, lay, mix, rounded, sheet, sweep, trace } from './forms'
import { AROUND, BELT, GUTTER, noseS, roofAt, sideS, skinAt, swage, tailS } from './skin'
import type { Spot } from './skin'
import type { Looks } from './looks'
import { tint } from './art'
import { RADIUS } from './wheels'

/** The body: two panels with a trim strip in between, windows, roof, gaps and wheel openings. */

export const HALF = AROUND / 2
export const AXLES = [-1.25, 1.18] as const
const ARCH = 0.392
const SILL = 0.285
/** The windows sit between here and the rain gutter. */
const BAND = 1.12

// ——— Below the line ———

/** A line on the skin from the lower edge to the swage line. */
type Column = [low: Flat, high: Flat]

function lowerColumns(): Column[] {
  const upright = (z: number, y = SILL): Column => [
    [sideS(z, y), y],
    [sideS(z, BELT), BELT],
  ]
  const [first, last] = [upright(-1.67), upright(1.6)]
  const columns: Column[] = []
  for (let i = 0; i < 16; i++) {
    const t = (i / 16) ** 1.2
    const s = first[1][0] * t
    columns.push([
      [first[0][0] * t, SILL],
      [s, swage(s)],
    ])
  }
  const arch = (z: number) => {
    columns.push(upright(z - ARCH - 0.004))
    for (let i = 0; i <= 16; i++) {
      const angle = (i / 16) * Math.PI
      columns.push(upright(z - Math.cos(angle) * ARCH, RADIUS + Math.sin(angle) * ARCH))
    }
    columns.push(upright(z + ARCH + 0.004))
  }
  arch(AXLES[0])
  for (let i = 1; i < 6; i++)
    columns.push(upright(MathUtils.lerp(AXLES[0] + ARCH, AXLES[1] - ARCH, i / 6)))
  arch(AXLES[1])
  for (let i = 0; i <= 17; i++)
    columns.push([
      [MathUtils.lerp(last[0][0], HALF, i / 17), SILL],
      [MathUtils.lerp(last[1][0], HALF, i / 17), BELT],
    ])
  return columns
}

/** Heights of the rows: even, then close together where the edge rolls in. */
const LOWER_ROWS = [0, 0.2, 0.4, 0.6, 0.8, 1]
const ROLL_ROWS = [0.02, 0.013, 0.006, 0]

function lowerPanel(columns: Column[]): BufferGeometry {
  return sheet(
    columns.map(([low, high]) => {
      const heights = [
        ...LOWER_ROWS.map((t) => MathUtils.lerp(low[1], high[1] - 0.028, t)),
        ...ROLL_ROWS.map((down) => high[1] - down),
      ]
      return heights.map((y) => {
        const [s] = mix(low, high, (y - low[1]) / (high[1] - low[1]))
        return skinAt(s, Math.min(y, swage(s)))
      })
    }),
  )
}

const inArch = (point: Vector3, more = 0) =>
  AXLES.some((z) => Math.hypot(point.z - z, point.y - RADIUS) < ARCH + more)

/** The dark underside, with room for the wheels. */
function underside(columns: Column[]): BufferGeometry[] {
  const deep = 0.46
  const down = new Vector3(0, -1, 0)
  const floor = sheet(
    columns.map(([low]) => {
      const { point } = skinAt(...low, -0.004)
      const x = low[1] > SILL ? deep : point.x
      return [x, 0].map((at) => ({
        point: new Vector3(at, SILL + 0.012, point.z),
        normal: down.clone(),
      }))
    }),
  )
  // A bit wider than the opening, so that the rolled edge stays in front of it
  const wide = ARCH + 0.014
  const wells = AXLES.flatMap((z) => {
    const arc = Array.from({ length: 13 }, (_, i) => (i / 12) * Math.PI)
    const at = (angle: number, x: number | null): Spot => {
      const [dz, dy] = [-Math.cos(angle), Math.sin(angle)]
      const y = RADIUS + dy * wide
      const edge = x ?? skinAt(sideS(z + dz * wide, y), y, -0.012).point.x
      return {
        point: new Vector3(edge, y, z + dz * wide),
        normal: new Vector3(0, -dy, -dz),
      }
    }
    const wall = arc.map((angle) => at(angle, deep).point)
    const face = (point: Vector3): Spot => ({ point, normal: new Vector3(1, 0, 0) })
    return [
      sheet(arc.map((angle) => [at(angle, null), at(angle, deep)])),
      sheet(wall.map((point) => [face(point), face(point.clone().setY(SILL))])),
    ]
  })
  return [floor, ...wells]
}

/** A rolled edge around the wheel openings. */
function archLips(): BufferGeometry[] {
  return AXLES.map((z) => {
    const path: Flat[] = [[z - ARCH, SILL]]
    for (let i = 0; i <= 18; i++) {
      const angle = (i / 18) * Math.PI
      path.push([z - Math.cos(angle) * ARCH, RADIUS + Math.sin(angle) * ARCH])
    }
    path.push([z + ARCH, SILL])
    return sweep(
      path.map(([at, y]) => skinAt(sideS(at, y), y)),
      [
        [-0.005, -0.05],
        [-0.005, 0.006],
        [0.003, 0.012],
        [0.016, 0.01],
        [0.025, -0.001],
      ],
    )
  })
}

// ——— Windows ———

interface Window {
  /** Lower left, upper left, upper right, lower right on the unrolled skin. */
  corners: [Flat, Flat, Flat, Flat]
  radius: number
  /** Steps along the upper and lower edge. */
  across: number
  /** Rings of the pane from the edge to the middle. */
  rings: number
}

const LOW = 1.195
const HIGH = 1.605

const side = (z0: number, top0: number, z1: number, across = 3): Window => ({
  corners: [
    [sideS(z0, LOW), LOW],
    [sideS(top0, HIGH), HIGH],
    [sideS(z1, HIGH), HIGH],
    [sideS(z1, LOW), LOW],
  ],
  radius: 0.07,
  across,
  rings: 1,
})

/** Windscreen, front door, three along the side, and the one around the rear corner. */
export const PANES: Window[] = [
  {
    corners: [
      [noseS(0.026, 1.18), 1.18],
      [noseS(0.026, 1.61), 1.61],
      [noseS(0.66, 1.6), 1.6],
      [noseS(0.735, 1.18), 1.18],
    ],
    radius: 0.06,
    across: 8,
    rings: 2,
  },
  side(-1.67, -1.535, -0.945, 4),
  side(-0.785, -0.785, -0.24),
  side(-0.12, -0.12, 0.425),
  side(0.545, 0.545, 1.09),
  {
    corners: [
      [sideS(1.225, LOW), LOW],
      [sideS(1.225, HIGH), HIGH],
      [tailS(0.63, HIGH), HIGH],
      [tailS(0.655, LOW), LOW],
    ],
    radius: 0.07,
    across: 9,
    rings: 3,
  },
]
export const REAR_PANE: Window = {
  corners: [
    [tailS(0.52, LOW), LOW],
    [tailS(0.495, HIGH), HIGH],
    [tailS(-0.495, HIGH), HIGH],
    [tailS(-0.52, LOW), LOW],
  ],
  radius: 0.09,
  across: 10,
  rings: 2,
}

const ARC = 4
const UPRIGHT = 3

const opening = ({ corners, radius, across }: Window): Flat[] =>
  rounded(corners, radius, ARC, [UPRIGHT, across, UPRIGHT, across])

/** The line in the middle of the pillar between two windows, at height `y`. */
function pillar(left: Window, right: Window, y: number): Flat {
  const low = mix(left.corners[3], right.corners[0], 0.5)
  const high = mix(left.corners[2], right.corners[1], 0.5)
  return [mix(low, high, (y - low[1]) / (high[1] - low[1]))[0], y]
}

/** A piece of wall from the belt to the gutter with a hole for one window. */
interface Cell {
  window: Window
  walls: [Flat, Flat, Flat, Flat]
}

const flip = ([s, y]: Flat): Flat => [AROUND - s, y]

function cells(): Cell[] {
  const all = [...PANES, REAR_PANE]
  const lines = PANES.map((window, i): [Flat, Flat] => [
    pillar(window, all[i + 1]!, BAND),
    pillar(window, all[i + 1]!, GUTTER),
  ])
  const middle: [Flat, Flat] = [
    [0, BAND],
    [0, GUTTER],
  ]
  const back = lines.at(-1)!
  return [
    ...PANES.map((window, i): Cell => {
      const left = lines[i - 1] ?? middle
      const right = lines[i]!
      return { window, walls: [left[0], left[1], right[1], right[0]] }
    }),
    { window: REAR_PANE, walls: [back[0], back[1], flip(back[1]), flip(back[0])] },
  ]
}

/** Places along the lower edge of a cell, shared by the wall below it. */
const feet = ({ window, walls }: Cell): Flat[] => {
  const steps = ARC + window.across
  return Array.from({ length: steps + 1 }, (_, i) => mix(walls[0], walls[3], i / steps))
}

function wall({ window, walls }: Cell, rings: number[], lift = 0, inside = false) {
  const inner = opening(window)
  const n = inner.length
  const edges = [UPRIGHT, window.across, UPRIGHT, window.across].map((edge) => edge + ARC)
  const outer = edges.flatMap((steps, k) =>
    Array.from({ length: steps }, (_, i) => mix(walls[k]!, walls[(k + 1) % 4]!, i / steps)),
  )
  const mold = new Mold()
  mold.weave(
    rings.map((t) =>
      outer.map((far, i) => {
        const spot = skinAt(...mix(inner[(i + ARC / 2) % n]!, far, t), lift)
        return mold.add(inside ? inwards(spot) : spot)
      }),
    ),
    true,
  )
  return mold.build()
}

/** A pane that follows the skin, a little below it. */
function pane(window: Window): BufferGeometry {
  const edge = opening(window)
  const { corners, rings } = window
  const middle = mix(mix(corners[0], corners[2], 0.5), mix(corners[1], corners[3], 0.5), 0.5)
  return sheet(
    Array.from({ length: rings + 1 }, (_, k) =>
      edge.map((at) => skinAt(...mix(at, middle, k / rings), -0.011)),
    ),
    true,
  )
}

const SEAL: Profile = [
  [-0.013, -0.036],
  [-0.013, -0.004],
  [-0.003, 0.008],
  [0.01, 0.007],
  [0.02, -0.001],
]

/** Below the windows down to the line, and inside down to the floor. */
const skirt = (cell: Cell, rows: number, to: (s: number) => number, lift = 0, inside = false) =>
  sheet(
    feet(cell).map(([s, top]) =>
      Array.from({ length: rows + 1 }, (_, i) => {
        const spot = skinAt(s, MathUtils.lerp(top, to(s), i / rows), lift)
        return inside ? inwards(spot) : spot
      }),
    ),
  )

// ——— Roof ———

function roof(rings: number[], steps: number, lift = 0, inside = false): BufferGeometry {
  return sheet(
    rings.map((t) =>
      Array.from({ length: steps }, (_, i) => {
        // The skin steps back here; the roof starts where it would be without that
        const { point } = skinAt((i / steps) * AROUND, GUTTER, 0.013)
        const spot = roofAt(point.x * t, point.z * t, lift)
        return inside ? inwards(spot) : spot
      }),
    ),
    true,
  )
}

// ——— Gaps ———

/** Adds steps where a path crosses the rolled edge at the belt, so that it stays on the skin. */
const overTheBelt = (path: Flat[]): Flat[] =>
  path.flatMap((at, i) => {
    const next = path[i + 1]
    const near = next && Math.max(at[1], next[1]) > 1.04 && Math.min(at[1], next[1]) < 1.1
    return near ? trace([at, next], 0.012).slice(0, -1) : [at]
  })

/** A gap along rounded corners; left out where it would run through a wheel opening. */
function lid(corners: Flat[], radius: number, width?: number): BufferGeometry[] {
  const path = rounded(corners, radius, 6, [1])
  const runs: Flat[][] = [[]]
  for (const at of overTheBelt(trace([...path, path[0]!], 0.09))) {
    if (inArch(skinAt(...at).point, 0.02)) {
      if (runs.at(-1)!.length) runs.push([])
    } else runs.at(-1)!.push(at)
  }
  return runs.filter((run) => run.length > 1).map((run) => gap(run, width))
}

const door = (z0: number, top0: number, z1: number): Flat[] => [
  [sideS(z0, 0.36), 0.36],
  [sideS(top0, 1.655), 1.655],
  [sideS(z1, 1.655), 1.655],
  [sideS(z1, 0.36), 0.36],
]

export function buildShell(parts: Parts, looks: Looks) {
  const { coat, top, glass, seal, chrome, dark, cabin } = looks
  const columns = lowerColumns()
  parts.both(coat, lowerPanel(columns), ...archLips())
  parts.both(dark, ...underside(columns))

  const all = cells()
  all.forEach((cell, i) => {
    const add = i < PANES.length ? parts.both.bind(parts) : parts.add.bind(parts)
    const front = i < 2
    add(top, wall(cell, [0, 0.4, 1]), skirt(cell, front ? 7 : 1, swage))
    add(
      cabin,
      wall(cell, [0, 1], -0.034, true),
      skirt(cell, 1, () => 0.74, -0.034, true),
    )
    add(glass, pane(cell.window))
    add(i === 0 ? chrome : seal, sweep(lay(opening(cell.window)), SEAL, { closed: true }))
  })

  parts.add(top, roof([1, 0.985, 0.95, 0.88, 0.74, 0.45, 0], 60))
  parts.add(cabin, tint(roof([1, 0.92, 0.6, 0], 32, -0.03, true), 'lining'))
  const ring = Array.from({ length: 68 }, (_, i) => skinAt((i / 68) * AROUND, GUTTER))
  parts.add(
    top,
    sweep(
      ring,
      [
        [-0.016, -0.004],
        [-0.014, 0.024],
        [-0.002, 0.032],
        [0.009, 0.028],
        [0.008, 0.008],
      ],
      { closed: true },
    ),
  )

  // The strip on the line between the colours
  const line: Flat[] = []
  for (let s = 0; s < HALF; s += s < 1.05 ? 0.045 : s < 3.2 ? 0.2 : 0.07)
    line.push([s, swage(s) + 0.009])
  line.push([HALF, BELT + 0.009])
  parts.both(chrome, sweep(lay(line, 0.002), bead(0.022, 0.012, 4)))

  parts.both(dark, ...lid(door(-1.71, -1.6, -0.86), 0.08), ...lid(door(-0.86, -0.86, 0.485), 0.08))
  parts.add(
    dark,
    ...lid(
      [
        [HALF - 0.44, 0.55],
        [HALF - 0.41, 0.965],
        [HALF + 0.41, 0.965],
        [HALF + 0.44, 0.55],
      ],
      0.1,
    ),
    ...lid(
      [
        [HALF - 0.595, 1.015],
        [HALF - 0.565, 1.655],
        [HALF + 0.565, 1.655],
        [HALF + 0.595, 1.015],
      ],
      0.1,
    ),
  )
}
