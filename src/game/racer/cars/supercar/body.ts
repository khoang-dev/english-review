import { MathUtils, Vector3 } from 'three'
import type { MeshPhysicalMaterial } from 'three'
import type { Trims } from '../../kit/materials'
import { Hull } from './hull'
import type { Place } from './hull'
import { FRONT, NOSE, REAR, TAIL, bodyLines } from './lines'
import type { Wheelhouse } from './lines'
import { band, beam, fold, folded, along as path, plain, steps } from './shapes'
import type { Parts } from './shapes'

/** The painted body between nose and tail, its wheel openings and the air intakes behind the doors. */

/** Up to the door and the intake… */
export const door = new Hull(bodyLines(false))
/** …and from the intake to the tail. */
export const fender = new Hull(bodyLines(true))

/** Where the mesh has its columns, close together at the edges. Rolled edges use the same. */
export const COLUMNS = [
  0, 0.6, 1.1, 1.5, 1.9, 2.35, 2.8, 3.2, 3.55, 3.85, 4.15, 4.4, 4.65, 4.95, 5.3, 5.7, 6.1, 6.5, 6.9,
  7.3, 7.7, 8.1, 8.6, 9.4, 10.2, 11,
]
/** Above this line the columns take no notice of the wheel openings. */
const FREE = 6.1

/** A row of places from `low` over the shoulder at `t` to the middle. */
const row = (low: Place, t: number): Place[] =>
  COLUMNS.map((v) => {
    if (v >= FREE) return { t, v }
    const up = v / FREE
    return {
      t: MathUtils.lerp(low.t, t, up * up * (3 - 2 * up)),
      v: MathUtils.lerp(low.v, FREE, up),
    }
  })

/** Places along the round opening over a wheel, from front to back. */
const opened = (hull: Hull, { z, radius, opening, steps: count }: Wheelhouse): Place[] =>
  steps(0, Math.PI, count).map((angle) => {
    const t = z - Math.cos(angle) * opening
    return { t, v: hull.level(t, radius + Math.sin(angle) * opening, 0, 6) }
  })

/** Rows that fan out from the opening. */
const around = (hull: Hull, wheel: Wheelhouse): Place[][] =>
  opened(hull, wheel).map((low, i) =>
    row(low, wheel.z + ((2 * i) / wheel.steps - 1) * wheel.opening),
  )

/** The front edge of the rear fender, leaning forwards; the intake opens before it. */
export const bladeAt = (v: number) => {
  const up = MathUtils.clamp(v / 5.6, 0, 1)
  return 0.8 - 0.36 * up ** 1.15
}
/** The dark throat of the intake begins this far before the blade. */
const THROAT = 0.12
/** From this column on the cabin lies over the body between the wheels. */
const HIDDEN = COLUMNS.indexOf(8.6)
/** Lines between which the intake is open. */
const OPEN = [1.1, 4.15] as const

/** The mesh steps up from the sill to a wheel opening within these few millimetres. */
const SLIVER = 0.004

/** Adds the painted skin with its wheel openings, air intakes, sills and floor. */
export function buildBody(
  parts: Parts,
  coat: MeshPhysicalMaterial,
  accent: MeshPhysicalMaterial,
  trims: Trims,
) {
  const frontEdge = FRONT.z + FRONT.opening + SLIVER
  const rearEdge = REAR.z - REAR.opening - SLIVER
  const straight = (...ts: number[]) => ts.map((t) => row({ t, v: 0 }, t))
  const noseRows = straight(
    ...[NOSE, -2.255, -2.22, -2.19, -2.16, -2.12, -2.06, -1.97, -1.87, -1.76],
    FRONT.z - FRONT.opening - SLIVER,
  )
  const between = (from: (v: number) => number, to: (v: number) => number, count: number) =>
    steps(0, 1, count).map((at) =>
      COLUMNS.map((v) => ({ v, t: MathUtils.lerp(from(v), to(v), at) })),
    )
  const throat = (v: number) => bladeAt(v) - THROAT
  const doorRows = between(() => frontEdge, throat, 11)
  const throatRows = between(throat, bladeAt, 2)
  const low = COLUMNS.indexOf(OPEN[0])
  const high = COLUMNS.indexOf(OPEN[1])
  const skin = [
    door.sheet([...noseRows, ...around(door, FRONT), doorRows[0]!]),
    door.sheet(doorRows.map((places) => places.slice(0, HIDDEN + 1))),
    door.sheet(throatRows.map((places) => places.slice(0, low + 1))),
    door.sheet(throatRows.map((places) => places.slice(high, HIDDEN + 1))),
    fender.sheet(between(bladeAt, () => rearEdge, 3).map((places) => places.slice(0, HIDDEN + 1))),
    fender.sheet([
      row({ t: rearEdge, v: 0 }, rearEdge),
      ...around(fender, REAR),
      ...straight(REAR.z + REAR.opening + SLIVER, 1.87, 1.97, 2.06, 2.13, 2.17, TAIL),
    ]),
  ]
  parts.both(coat, ...skin)
  parts.both(
    trims.dark,
    door.sheet(
      [...throatRows, ...between(bladeAt, (v) => bladeAt(v) + 0.09, 2).slice(1)].map((places) =>
        places.slice(low, high + 1),
      ),
      0,
    ),
  )
  buildBlade(parts, coat, trims)
  for (const [hull, wheel] of [
    [door, FRONT],
    [fender, REAR],
  ] as const)
    buildWheelhouse(parts, hull, wheel, coat, trims)
  buildFloor(parts, trims)
  buildSkirts(parts, trims)
  buildTrim(parts, accent, trims)
}

/** The rolled edge of the rear fender and the walls of the intake behind it. */
function buildBlade(parts: Parts, coat: MeshPhysicalMaterial, trims: Trims) {
  const places = COLUMNS.filter((v) => v <= 5.3).map((v) => ({ t: bladeAt(v), v }))
  const edge = places.map((place) => fender.on(place))
  const normals = places.map(({ t, v }) => fender.normal(t, v))
  const ahead = (point: Vector3) => point.clone().add(new Vector3(0, 0, -1))
  parts.both(coat, fold(edge, normals, ahead, 0.007, 0.02))
  const inside = folded(edge, normals, ahead, 0.007, 0.02)
  parts.both(
    trims.dark,
    plain([inside, places.map(({ t, v }) => door.on({ t: t + 0.09, v }, -0.004))], [0, 0, -1]),
  )
  // Fins across the opening
  for (const v of [1.95, 2.65, 3.3]) {
    const fin = [-0.112, -0.06, -0.012].map((back) => {
      const t = bladeAt(v) + back
      const skin = door.on({ t, v })
      const outer = fender.on({ t, v })
      return skin.lerp(outer, 0.3 + (back + 0.112) * 3)
    })
    const points = fin.map(({ x, y, z }) => [x, y, z] as const)
    parts.both(trims.gloss, ...beam(points, [0.06, 0.011], { count: 2 }))
  }
}

/** Rolled lip, dark lining and inner wall of a wheel opening. */
function buildWheelhouse(
  parts: Parts,
  hull: Hull,
  wheel: Wheelhouse,
  coat: MeshPhysicalMaterial,
  trims: Trims,
) {
  const { z, radius } = wheel
  const places = [
    { t: z - wheel.opening - SLIVER, v: 0 },
    ...opened(hull, wheel),
    { t: z + wheel.opening + SLIVER, v: 0 },
  ]
  const edge = places.map((place) => hull.on(place))
  const normals = places.map(({ t, v }) => hull.normal(t, v))
  const middle = () => new Vector3(0.9, radius, z)
  parts.both(coat, fold(edge, normals, middle, 0.007, 0.018))
  const lip = folded(edge, normals, middle, 0.007, 0.018)
  // Lower inside, so that it stays under the bonnet
  const wall = lip.map(({ y, z: at }) => new Vector3(0.58, Math.min(y, 0.64), at))
  const centre = lip.map((point) => new Vector3(0.58, Math.min(point.y, radius), z))
  const hub = (point: Vector3) => new Vector3(0, radius - point.y, z - point.z)
  parts.both(trims.dark, plain([lip, wall], hub))
  // The lining looks at the wheel from all sides
  parts.both(trims.dark, plain([wall, centre], [1, 0, 0]))
}

function buildFloor(parts: Parts, trims: Trims) {
  const xs = steps(NOSE + 0.02, TAIL - 0.02, 44).map((t) => {
    const wheel = [FRONT, REAR].some(({ z, opening }) => Math.abs(t - z) < opening + 0.01)
    const { x, y, z } = (t < 0.6 ? door : fender).on({ t, v: 0.15 })
    return new Vector3(wheel ? 0.58 : x - 0.004, y, z)
  })
  const left = xs.map(({ x, y, z }) => new Vector3(-x, y, z))
  parts.add(trims.dark, plain([left, xs], [0, -1, 0]))
}

/** Shiny black blades along the sills, wider towards the rear wheels. */
function buildSkirts(parts: Parts, trims: Trims) {
  const line = steps(-0.86, 0.94, 6).map((t) => {
    const { x, z } = door.on({ t: Math.min(t, 0.9), v: 0.3 })
    return [x - 0.012 + (t > 0.5 ? 0.02 : 0), 0.108, z] as const
  })
  parts.both(trims.gloss, ...beam(line, (at) => [0.075 + 0.03 * at, 0.024], { count: 8 }))
}

/** A slim line in the second colour above the sill, and the handle in the shadow of the door's edge. */
function buildTrim(parts: Parts, accent: MeshPhysicalMaterial, trims: Trims) {
  parts.both(
    accent,
    band(
      door,
      steps(-0.8, 0.56, 9).map((t) => ({ t, v: 0.55 })),
      (at) => 0.02 * (1 - at) + 0.008,
      0.003,
    ),
  )
  parts.both(
    trims.gloss,
    band(
      door,
      steps(0.12, 0.3, 3).map((t) => ({ t, v: 5.35 })),
      0.022,
      0.003,
    ),
  )
}

/** Gaps between door, sill, bonnet and bumpers. */
export function buildGaps(parts: Parts, trims: Trims) {
  const side = (hull: Hull, corners: [z: number, y: number][], count: number) => {
    let near: Place = { t: corners[0]![0], v: 5 }
    return path(corners, count).map(([z, y]) => (near = hull.find('side', z, y, near)))
  }
  const top = (corners: [x: number, z: number][], count: number, near: Place) =>
    path(corners, count).map(([x, z]) => (near = door.find('top', x, z, near)))
  const gap = 0.0055
  parts.both(
    trims.dark,
    // Door
    band(
      door,
      side(
        door,
        [
          [-0.66, 0.79],
          [-0.69, 0.66],
          [-0.67, 0.42],
          [-0.6, 0.27],
          [-0.42, 0.235],
          [0.1, 0.235],
          [0.44, 0.25],
          [0.53, 0.33],
        ],
        34,
      ),
      gap,
    ),
    // The door ends where the throat of the intake begins
    band(
      door,
      steps(1.1, 6.9, 18).map((v) => ({ v, t: bladeAt(v) - THROAT - 0.004 })),
      gap,
    ),
    // Bonnet, from the lamps to the windscreen
    band(
      door,
      top(
        [
          [0.572, -2.01],
          [0.582, -1.8],
          [0.622, -1.4],
          [0.69, -1.02],
          [0.72, -0.8],
        ],
        20,
        { t: -2.06, v: 8.5 },
      ),
      gap,
    ),
    // Bumpers, from the lamps to the wheels
    band(
      door,
      side(
        door,
        [
          [-1.72, 0.6],
          [-1.67, 0.55],
          [-1.62, 0.52],
        ],
        6,
      ),
      gap,
    ),
    band(
      fender,
      side(
        fender,
        [
          [1.735, 0.52],
          [1.84, 0.575],
          [1.96, 0.62],
          [2.06, 0.63],
        ],
        10,
      ),
      gap,
    ),
  )
}
