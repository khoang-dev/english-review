import { Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { section, striped } from './body'
import { NOSE, TAIL, roundTo, sideX, sill } from './form'
import { bend } from './shapes'
import type { Flat } from './shapes'
import { net, steps } from './surface'
import type { Spot } from './surface'

/** The opening in nose or tail: a rectangle with round corners, `high` may bend with the car. */
export interface Opening {
  half: number
  low: number
  high: (x: number) => number
  radius: number
}

/** A point of the outline of an opening and the direction away from the opening. */
interface Rim {
  x: number
  y: number
  out: Flat
}

/** The closed loop around an opening, starting in the middle below; a half turn on the right. */
export function rimLoop({ half, low, high, radius }: Opening, inset = 0): Flat[] {
  const w = half - inset
  const top = (x: number) => high(x) - inset
  const arc = (x: number, y: number, from: number) =>
    steps(from, from + Math.PI / 2, 5).map((angle) => {
      const at = x + Math.cos(angle) * radius
      return [at, y + Math.sin(angle) * radius + (y > (low + high(0)) / 2 ? top(at) - top(0) : 0)]
    }) as Flat[]
  const right: Flat[] = [
    ...steps(0, w - radius, 6).map((x) => [x, low + inset] as const),
    ...arc(w - radius, low + inset + radius, -Math.PI / 2),
    ...arc(w - radius, top(0) - radius, 0),
    ...steps(w - radius, 0, 8)
      .slice(1)
      .map((x) => [x, top(x)] as const),
  ]
  return [
    ...right,
    ...right
      .slice(1, -1)
      .reverse()
      .map(([x, y]) => [-x, y] as const),
  ]
}

/**
 * The face of nose (-1) or tail (1): from the last ring of the body around the edge, over the face
 * and into the opening. `roll` is the roundness of the edge at the side and at the top.
 */
export function frame(
  end: -1 | 1,
  opening: Opening,
  { roll, lip, depth }: { roll: [side: number, top: number]; lip: number; depth: number },
): { coat: BufferGeometry; stripes: BufferGeometry; inner: BufferGeometry; face: number } {
  const z0 = end < 0 ? NOSE : TAIL
  const ring = section(z0)
  const { half, low, high, radius } = opening
  const face = z0 + end * roll[0]
  const floor = sill(z0)
  const foot = sideX(z0, floor)
  const start = 3
  const below: Spot[] = steps(0, foot, start).map((x) =>
    bend({ at: new Vector3(x, floor, z0), up: new Vector3(0, -1, 0) }),
  )
  const all = [...below, ...ring]
  const shoulderAt = start + 1 + 12
  const corner = (angle: number, x: number, y: number): Rim => ({
    x: x + Math.cos(angle) * radius,
    y: y + Math.sin(angle) * radius,
    out: [Math.cos(angle), Math.sin(angle)],
  })
  const bow = high(half - radius) - high(0)
  const inner = all.map((spot, j): Rim => {
    const { x, y } = spot.at
    if (j < start) return { x: (x * (half - radius)) / foot, y: low, out: [0, -1] }
    if (j < shoulderAt) {
      const from = all[start]!.at.y
      const t = (y - from) / (all[shoulderAt - 1]!.at.y - from)
      const bottom = low + radius
      if (t < 0.36) return corner(((t / 0.36 - 1) * Math.PI) / 2, half - radius, bottom)
      const up = high(0) + bow - radius
      return { x: half, y: bottom + ((up - bottom) * (t - 0.36)) / 0.64, out: [1, 0] }
    }
    if (j < shoulderAt + 5) {
      const angle = ((j - shoulderAt) / 4) * (Math.PI / 2)
      return corner(angle, half - radius, high(0) + bow - radius)
    }
    const near = 0.42
    const wide = roundTo(z0)
    const at = x < near ? x : near + ((x - near) * (half - radius - near)) / (wide - near)
    return { x: at, y: high(at), out: [0, 1] }
  })

  const rows: Spot[][] = [all]
  const layer = (make: (j: number) => { at: Vector3; up: Vector3 }) =>
    rows.push(all.map((_, j) => bend(make(j))))
  const outwards = all.map((spot, j): Flat => {
    if (j <= start) return [0, -1]
    if (j === start + 1) return [Math.SQRT1_2, -Math.SQRT1_2]
    const size = Math.hypot(spot.up.x, spot.up.y)
    return [spot.up.x / size, spot.up.y / size]
  })
  const rollOf = (j: number) => {
    const t = Math.min(1, Math.max(0, (j - shoulderAt) / 5))
    return roll[0] + (roll[1] - roll[0]) * t
  }
  for (const angle of [0.3, 0.65, 1].map((t) => (t * Math.PI) / 2)) {
    layer((j) => {
      const [nx, ny] = outwards[j]!
      const r = rollOf(j)
      const inwards = r * (1 - Math.cos(angle))
      return {
        at: new Vector3(
          Math.max(0, all[j]!.at.x - nx * inwards),
          all[j]!.at.y - ny * inwards,
          z0 + end * roll[0] * Math.sin(angle),
        ),
        up: new Vector3(nx * Math.cos(angle), ny * Math.cos(angle), end * Math.sin(angle)),
      }
    })
  }
  for (const angle of [0, 0.5, 1].map((t) => (t * Math.PI) / 2)) {
    layer((j) => {
      const { x, y, out } = inner[j]!
      const away = lip * (1 - Math.sin(angle))
      return {
        at: new Vector3(
          Math.max(0, x + out[0] * away),
          y + out[1] * away,
          face - end * lip * (1 - Math.cos(angle)),
        ),
        up: new Vector3(
          -out[0] * Math.sin(angle),
          -out[1] * Math.sin(angle),
          end * Math.cos(angle),
        ),
      }
    })
  }
  layer((j) => {
    const { x, y, out } = inner[j]!
    return { at: new Vector3(x, y, face - end * depth), up: new Vector3(-out[0], -out[1], 0) }
  })
  const isStripe = (column: number) => striped(column - start - 1)
  const wall = rows.length - 2
  return {
    coat: net(rows, (row, column) => row < wall && !isStripe(column)),
    stripes: net(rows, (row, column) => row < wall && isStripe(column)),
    inner: net(rows, (row) => row === wall),
    face,
  }
}
