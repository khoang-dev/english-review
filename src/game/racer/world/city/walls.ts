import { BufferAttribute, BufferGeometry, Color } from 'three'
import type { Vector3 } from 'three'
import { ROOMS } from './interiors'
import type { Rooms } from './interiors'
import { lightU, lightV } from './light'
import type { Side } from './place'

/** What a wall is made of; the numbers are those in facade.ts. */
export const KINDS = { rooms: 0, shops: 1, plain: 2, glass: 3 } as const
/** Lines and patches of light on a wall, see facade.ts. */
export const ACCENTS = { none: 0, edges: 1, crown: 2, floors: 3, stripes: 4 } as const

/** How a wall looks. Lengths are metres, the window's place is given in parts of its bay. */
export interface Look {
  kind: keyof typeof KINDS
  /** Wanted width of a bay and height of a floor; stretched a little until they fit the wall. */
  bay: number
  floor: number
  /** Margin at both sides, sill and head of a window, and how deep it lies in the wall. */
  pane: readonly [margin: number, sill: number, head: number, depth: number]
  /** Share of lit windows; of shops the numbers of two pictures, `a + b / 8`. */
  lit: number
  rooms: Rooms
  tint: string
  accent?: { kind: keyof typeof ACCENTS; color: string; power: number }
}

/** Where a wall stands beside the road, for the light map. */
export interface Beside {
  side: Side
  /** Distance along the road at its left and right end. */
  from: number
  to: number
  /** Height of the pavement above the sea. */
  level: number
}

const SIZES = {
  position: 3,
  normal: 3,
  cell: 2,
  grid: 4,
  pane: 4,
  mood: 4,
  tint: 3,
  accent: 4,
  street: 2,
}
type Name = keyof typeof SIZES

/** Collects walls: flat rectangles on which facade.ts draws windows and shops. */
export class Walls {
  private readonly values = Object.fromEntries(
    Object.keys(SIZES).map((name) => [name, [] as number[]]),
  ) as Record<Name, number[]>
  private readonly index: number[] = []
  private readonly tint = new Color()

  /**
   * A wall between two points on the ground, `a` on the left as seen from outside, from height
   * `low` to `high` above the sea. `skirt` metres more go down into the ground.
   */
  add(
    a: Vector3,
    b: Vector3,
    low: number,
    high: number,
    look: Look,
    seed: number,
    { beside, skirt = 0 }: { beside?: Beside; skirt?: number } = {},
  ) {
    const width = Math.hypot(b.x - a.x, b.z - a.z)
    const height = high - low
    const bays = Math.max(1, Math.round(width / look.bay))
    const floors = Math.max(1, Math.round(height / look.floor))
    const nx = -(b.z - a.z) / width
    const nz = (b.x - a.x) / width
    const v = this.values
    const first = v.position.length / 3
    const bottom = -(skirt / height) * floors
    const { color = '#000', power = 0, kind: accent = 'none' } = look.accent ?? {}
    for (const [point, x, y] of [
      [a, 0, bottom],
      [b, bays, bottom],
      [b, bays, floors],
      [a, 0, floors],
    ] as const) {
      const up = y === bottom ? low - skirt : high
      v.position.push(point.x, up, point.z)
      v.normal.push(nx, 0, nz)
      v.cell.push(x, y)
      v.grid.push(bays, floors, width / bays, height / floors)
      v.pane.push(...look.pane)
      v.mood.push(seed, look.lit, ROOMS[look.rooms], KINDS[look.kind])
      this.tint.set(look.tint).toArray(v.tint, v.tint.length)
      this.tint.set(color).multiplyScalar(power).toArray(v.accent, v.accent.length)
      v.accent.push(ACCENTS[accent])
      if (beside)
        v.street.push(
          lightU(point === a ? beside.from : beside.to),
          lightV(beside.side, up - beside.level),
        )
      else v.street.push(0, 0)
    }
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry()
    for (const name of Object.keys(SIZES) as Name[])
      geometry.setAttribute(
        name,
        new BufferAttribute(new Float32Array(this.values[name]), SIZES[name]),
      )
    geometry.setIndex(this.index)
    return geometry
  }
}
