import { CatmullRomCurve3, Vector3 } from 'three'
import type { Material } from 'three'
import type { Trims } from '../../kit/materials'
import {
  NOSE,
  TAIL,
  WHEELS,
  crease,
  domeEdge,
  edge,
  footX,
  round,
  roundFrom,
  roundTo,
} from './form'
import { side, sill, sideX, top } from './form'
import type { Parts } from './shapes'
import { net, sheet, steps } from './surface'
import type { Spot } from './surface'

/** Fenders, doors, hips, bonnet and boot lid as one skin, and what closes it from below. */

/** Edges of the racing stripes, from the middle of the car. */
export const STRIPE = [0.055, 0.285] as const
/** Between these places the cabin takes the place of the body's top. */
export const UNDER_CABIN = [-0.3, 1.96] as const

const wheels = [WHEELS.front, WHEELS.rear]

/** Places along the car where the skin has a row of points. */
export function stations(from: number, to: number, step = 0.1): number[] {
  const list = steps(from, to, Math.round((to - from) / step)).filter((z) =>
    wheels.every((wheel) => Math.abs(z - wheel.z) > wheel.opening + 0.02),
  )
  for (const { z, opening } of wheels) {
    for (const angle of steps(0, Math.PI, 16)) list.push(z - Math.cos(angle) * opening * 0.9999)
    list.push(z - opening - 0.0004, z + opening + 0.0004)
  }
  list.push(from, to, ...UNDER_CABIN, TAIL - 0.035, TAIL - 0.075, TAIL - 0.12, NOSE + 0.04)
  return [...new Set(list)].filter((z) => z >= from && z <= to).sort((a, b) => a - b)
}

const SIDE = 8
/** Columns up the side, over the shoulder and across the top of the right half. */
export function section(z: number): Spot[] {
  const low = edge(z)
  const line = crease(z)
  const heights = [
    ...steps(low, line - 0.01, SIDE),
    line,
    line + 0.01,
    (line + 0.01 + roundFrom(z)) / 2,
  ]
  const dome = domeEdge(z)
  const foot = footX(z)
  const widths = [
    (roundTo(z) + foot) / 2,
    foot,
    (foot + dome + 0.07) / 2,
    ...steps(dome + 0.07, dome, 4),
    STRIPE[1],
    0.17,
    STRIPE[0],
    0,
  ]
  return [
    ...heights.map((y) => side(z, y)),
    ...[0, 0.25, 0.5, 0.75, 1].map((t) => round(z, t)),
    ...widths.map((x) => top(z, x)),
  ]
}
const FOOT = SIDE + 4 + 5 + 1
const LAST = FOOT + 10

/** The part of the skin's columns that the stripes cover. */
export const striped = (column: number) => column === LAST - 3 || column === LAST - 2

export function buildBody(parts: Parts, coat: Material, stripes: Material, trims: Trims) {
  const zs = stations(NOSE, TAIL)
  const rows = zs.map(section)
  const open = (row: number, column: number) =>
    column >= FOOT && zs[row]! >= UNDER_CABIN[0] && zs[row]! < UNDER_CABIN[1]
  parts.both(
    coat,
    net(rows, (row, column) => !striped(column) && !open(row, column)),
  )
  parts.both(
    stripes,
    net(rows, (row, column) => striped(column) && !open(row, column)),
  )

  for (const { z, y, opening } of wheels) {
    // Rolled edge of the opening, from sill to sill
    const path = (t: number, out: number): [number, number] => {
      const legs = 0.16
      const r = opening + out
      if (t < legs) return [z - r, y - (y - sill(z - opening) - 0.002) * (1 - t / legs)]
      if (t > 1 - legs) return [z + r, y - (y - sill(z + opening) - 0.002) * (1 - (1 - t) / legs)]
      const angle = ((t - legs) / (1 - 2 * legs)) * Math.PI
      return [z - Math.cos(angle) * r, y + Math.sin(angle) * r]
    }
    const profile = new CatmullRomCurve3([
      new Vector3(0.05, 0.0006),
      new Vector3(0.028, 0.0022),
      new Vector3(0.012, 0.0095),
      new Vector3(0, 0.0125),
      new Vector3(-0.007, 0.006),
      new Vector3(-0.006, -0.03),
    ])
    const lip = (t: number, v: number) => {
      const { x: out, y: lift } = profile.getPoint(Math.min(1, Math.max(0, v)))
      const [at, height] = path(Math.min(1, Math.max(0, t)), out)
      return side(at, height, lift).at
    }
    const ts = [0, 0.16, ...steps(0.19, 0.81, 22), 0.84, 1]
    parts.both(coat, sheet(lip, ts, steps(0, 0.7, 5), true))
    // Its inner side lies in the shadow of the wheel house
    parts.both(trims.dark, sheet(lip, ts, [0.7, 1], true))

    // Dark wheel house, closed towards the middle of the car
    const inner = 0.42
    const ring = steps(-0.42, Math.PI + 0.42, 18).map((angle) => {
      const at = z - Math.cos(angle) * opening
      const height = y + Math.sin(angle) * opening
      return { at, height, x: sideX(at, height) - 0.022 }
    })
    const looks = ({ at, height }: { at: number; height: number }) =>
      new Vector3(0, y - height, z - at).normalize()
    parts.both(
      trims.dark,
      net([
        ring.map((p) => ({ at: new Vector3(p.x, p.height, p.at), up: looks(p) })),
        ring.map((p) => ({ at: new Vector3(inner, p.height, p.at), up: looks(p) })),
      ]),
      net([
        ring.map((p) => ({ at: new Vector3(inner, p.height, p.at), up: new Vector3(1, 0, 0) })),
        ring.map(() => ({ at: new Vector3(inner, y - 0.1, z), up: new Vector3(1, 0, 0) })),
      ]),
    )
  }

  // Underside; between the wheels it is as wide as the car
  const flat = (z: number) => {
    const wheel = wheels.some((w) => Math.abs(z - w.z) <= w.opening)
    return wheel ? 0.42 : side(z, sill(z)).at.x - 0.004
  }
  parts.both(
    trims.dark,
    net(
      zs.map((z) =>
        [0, flat(z)].map((x) => ({
          at: new Vector3(x, sill(z) + 0.004, z),
          up: new Vector3(0, -1, 0),
        })),
      ),
    ),
  )
}
