import { MathUtils, Matrix4, Vector3 } from 'three'
import { frameAt, headingAt, landAt, newFrame, TRACK_FROM } from '../../track'
import { curve, fbm, noise } from './kit'

/**
 * The shape of the land beside the coast road, described by lines across the road: `s` along the
 * road and `x` metres from its middle (the sea is at negative x). terrain.ts turns it into
 * triangles; everything that stands on the ground asks `groundAt`.
 */

const { clamp, lerp, smoothstep } = MathUtils

/** The land goes on behind the first metre of the road, so its end can't be seen. */
export const LAND_FROM = -420
/** Here the mountain with the tunnel begins (bridge/mountain.ts). */
export const LAND_TO = 1600
/** Where the road comes out of the hill behind the start (behind.ts). */
export const MOUTH = -176
/** Where our ground starts: under the shoulder of the road. */
const INNER = 8.3

/** Distance from the road to the edge of the cliff. */
const edge = curve(
  [LAND_FROM, 70],
  [-250, 62],
  [-150, 40],
  [-60, 15],
  [0, 20],
  [35, 30],
  [80, 31],
  [125, 17],
  [190, 12.5],
  [290, 13],
  [350, 19],
  [400, 27],
  [440, 20],
  [500, 13],
  [640, 12.5],
  [720, 15],
  [790, 27],
  [850, 16],
  [930, 12.5],
  [1020, 14],
  [1080, 48],
  [1130, 128],
  [1175, 132],
  [1225, 52],
  [1275, 14],
  [1380, 12.5],
  [1470, 17],
  [1540, 34],
  [1600, 78],
  [1640, 90],
)
/** How much higher the land beyond the road rises on headlands. */
const crown = curve(
  [LAND_FROM, 14],
  [-250, 9],
  [-140, 3],
  [-60, 0],
  [1070, 0],
  [1150, 11],
  [1240, 0],
  [1495, 0],
  [1548, 8],
  [1598, 1.5],
)
/** Width of the beach under the cliff, and how much of it is sand instead of rocks. */
const beach = curve(
  [LAND_FROM, 5],
  [-120, 5],
  [-40, 16],
  [30, 9],
  [110, 14],
  [190, 34],
  [270, 30],
  [340, 8],
  [430, 5],
  [520, 20],
  [600, 26],
  [690, 10],
  [800, 5],
  [880, 28],
  [980, 34],
  [1050, 12],
  [1100, 5],
  [1250, 6],
  [1330, 15],
  [1420, 17],
  [1500, 6],
  [1640, 5],
)
const sandy = curve(
  [-110, 0],
  [-50, 1],
  [0, 0.4],
  [90, 0.2],
  [140, 1],
  [300, 1],
  [350, 0],
  [480, 0],
  [530, 1],
  [640, 1],
  [700, 0],
  [830, 0],
  [870, 1],
  [1020, 1],
  [1070, 0],
  [1300, 0],
  [1340, 0.8],
  [1430, 0.8],
  [1480, 0],
)
/** Height of the hills 250 m to the right. */
const rise = curve(
  [LAND_FROM, 60],
  [-240, 44],
  [-100, 36],
  [60, 50],
  [210, 66],
  [420, 88],
  [560, 74],
  [740, 82],
  [900, 56],
  [1050, 44],
  [1200, 64],
  [1390, 92],
  [1600, 128],
)
/** Height of the rock face where the road is cut into a hill. */
const cut = curve(
  [-420, 0],
  [345, 0],
  [385, 8],
  [440, 13],
  [490, 11],
  [535, 0],
  [1165, 0],
  [1205, 8],
  [1265, 12.5],
  [1320, 7],
  [1360, 0],
  [1480, 0],
  [1540, 13],
  [1590, 24],
  [1640, 30],
)
/** Where the hill is built up in terraces with walls. */
const terraced = curve(
  [85, 0],
  [112, 1],
  [300, 1],
  [335, 0],
  [555, 0],
  [588, 1],
  [862, 1],
  [900, 0],
)

const frame = newFrame()
/** Height of the road and its lean at the place asked for last: lines ask many times. */
const road = { s: NaN, height: 0, lean: 0 }

function roadAt(s: number) {
  if (s !== road.s) {
    const { position, right } = frameAt(s, frame)
    road.s = s
    road.height = position.y
    road.lean = right.y / Math.hypot(right.x, right.z)
  }
  return road
}

/** Height of the road's surface `x` metres from its middle: it leans into bends. */
function surface(s: number, x: number): number {
  const { height, lean } = roadAt(s)
  return height + lean * x
}

/** Behind the start the road comes out of a hill, which hides its end. */
const behind = (s: number) =>
  s > MOUTH
    ? 0
    : smoothstep(MOUTH - s, 1, 9) * 13 + smoothstep(MOUTH - s, 12, 70) * 9 + noise(s / 13, 77) * 2

/** The natural hill on the right. */
export function hill(s: number, x: number): number {
  const d = Math.max(0, x - 9)
  let height = roadAt(s).height + rise(s) * (d / 250) ** 1.35
  height += fbm(s / 175 + 3.1, x / 140) * 27 * smoothstep(d, 25, 180)
  height += fbm(s / 46, x / 39 + 9.7, 3) * 4.6 * smoothstep(d, 6, 50)
  height += noise(s / 9, x / 8) * 0.4 * smoothstep(d, 2, 10)
  // Beyond the ridge it falls, which hides the end
  return height - smoothstep(d, 205, 262) * 26 + behind(s) * smoothstep(-d, -95, -4)
}

/** A point of a line across the land, and what the ground is made of there (0 to 1). */
interface Spot {
  x: number
  y: number
  rock: number
  sand: number
  wall: number
}

const spots = (count: number): Spot[] =>
  Array.from({ length: count }, () => ({ x: 0, y: 0, rock: 0, sand: 0, wall: 0 }))

const VERGE = 9
const CLIFF = 15
const BEACH = 8

/** From the road over the edge of the cliff and the beach into the water. `x` grows outwards. */
function seaSide(s: number, line: Spot[]) {
  const inner = s < MOUTH ? 0 : INNER
  const lip = Math.max(
    11,
    edge(s) + noise(s / 41, 3.7) * 4 + noise(s / 17, 9.1) * 2 + noise(s / 6.3, 1.9) * 0.8,
  )
  const rising = crown(s)
  const from = Math.max(9.4, lip - 15)
  let top = 0
  for (let i = 0; i < VERGE; i++) {
    const x = lerp(inner, lip, (i / (VERGE - 1)) ** 1.25)
    let y = surface(s, -Math.min(x, 9.5)) - (x < 8.7 ? 0.12 : 0.03)
    y += behind(s) * smoothstep(-x, -62, -14)
    y += rising * smoothstep(x, 11, lip * 0.62) * (1 - 0.35 * smoothstep(x, lip * 0.62, lip))
    y -= 2.3 * smoothstep(x, from, lip)
    y += fbm(s / 11, x / 11, 3) * 0.8 * smoothstep(x, 10, 18)
    const bare = smoothstep(noise(s / 7, x / 6 + 30) + smoothstep(x, lip - 5, lip) * 0.9, 0.5, 0.9)
    Object.assign(line[i]!, { x, y, rock: bare, sand: 0, wall: 0 })
    top = y
  }
  const sand = sandy(s)
  const foot = lerp(0.7, 2.6, sand) + noise(s / 19, 71) * 0.4
  const run = (top - foot) * (0.62 + noise(s / 37, 55.3) * 0.22)
  // Buttresses and gullies
  const gully = Math.max(0, noise(s / 23, 40.2)) * 4.5 + noise(s / 9.5, 12.8) * 1.6
  for (let i = 1; i <= CLIFF; i++) {
    const t = i / CLIFF
    const y = lerp(top, foot, t)
    const middle = Math.sin(Math.PI * Math.min(1, t * 1.08)) ** 0.7
    // Hard layers stick out as ledges, soft ones are washed out
    const layer = noise(y * 0.52 + noise(s / 70, 5.2) * 2.4, 21.3)
    const ledge = smoothstep(layer, -0.22, 0.22) * 1.7
    const lumps = noise(s / 5.2, y / 3.1 + 8) * 0.8
    const x =
      lip +
      run * (0.35 * t + 0.65 * t ** 1.6) +
      (ledge + gully + lumps) * middle * Math.min(1, run / 8)
    Object.assign(line[VERGE + i - 1]!, { x, y, rock: 1, sand: 0, wall: 0 })
  }
  const start = lip + run
  const width = beach(s) * (1 + noise(s / 27, 33.1) * 0.25) + noise(s / 8, 61) * 0.7
  for (let i = 1; i <= BEACH; i++) {
    // The last point lies under water
    const t = i / (BEACH - 1)
    const x = start + width * t
    const y = foot * Math.max(0, 1 - t) ** 1.25 - Math.max(0, t - 1) * 8 - 0.03 * t
    const rough = noise(s / 3.7, x / 3.3) * 0.5 * (1 - sand) * Math.sin(Math.PI * Math.min(1, t))
    Object.assign(line[VERGE + CLIFF + i - 1]!, { x, y: y + rough, rock: 1 - sand, sand, wall: 0 })
  }
}

const DITCH = 4
const HILL = 24
/** Where the land near the road ends and the coarser net of the far hills begins. */
export const NEAR = 62
const natural = spots(HILL)
const faced = spots(HILL)
const stepped = spots(HILL)
/** Distances of the terrace walls from the middle of the road. */
export const TERRACES = [12.4, 17, 22.5, 28.5, 35, 42, 49, 56, NEAR] as const

/** From the road up the hills, as far as NEAR. */
function landSide(s: number, line: Spot[]) {
  const inner = s < MOUTH ? 0 : INNER
  const back = behind(s)
  ;[inner, 9.4, 10.5, 11.7].forEach((x, i) => {
    const ditch = [-0.12, -0.03, -0.24, -0.08][i]!
    const y = surface(s, Math.min(x, 9.5)) + ditch + back
    Object.assign(line[i]!, { x, y, rock: 0, sand: 0, wall: 0 })
  })
  const level = line[DITCH - 1]!.y

  for (let i = 0; i < HILL; i++) {
    const x = lerp(12.6, NEAR, (i / (HILL - 1)) ** 1.4)
    Object.assign(natural[i]!, { x, y: hill(s, x), rock: 0, sand: 0, wall: 0 })
  }
  // The far net has a row every 10 m: follow its straight edges
  const last = natural[HILL - 1]!
  const row = Math.floor(s / 10) * 10
  last.y = lerp(hill(row, NEAR), hill(row + 10, NEAR), (s - row) / 10)

  const height = cut(s) * (1 + noise(s / 15, 90.1) * 0.16)
  const face = smoothstep(height, 0.4, 4)
  if (face > 0) {
    const FACE = 11
    const start = 12.6 + Math.max(0, noise(s / 21, 14.4)) * 2.6 + noise(s / 7.5, 2.2) * 0.7
    const reach = start + height * 0.3
    const rest = level + height - hill(s, reach)
    for (let i = 0; i < HILL; i++) {
      const spot = faced[i]!
      if (i < FACE) {
        const t = i / (FACE - 1)
        const y = level + height * t
        const layer = noise(y * 0.5 + noise(s / 60, 5.2) * 2.4, 21.3)
        const ledge = smoothstep(layer, -0.22, 0.22) * 1.1 * Math.sin(Math.PI * t)
        spot.x = lerp(start, reach, t) - ledge + noise(s / 4.6, y / 2.7) * 0.5
        spot.y = y
        spot.rock = t < 0.97 ? 1 : 0.4
      } else {
        const t = (i - FACE + 1) / (HILL - FACE)
        spot.x = lerp(reach, NEAR, t ** 1.3)
        spot.y = i === HILL - 1 ? last.y : hill(s, spot.x) + rest * (1 - smoothstep(t, 0, 1))
        spot.rock = 0
      }
    }
  }

  const steps = terraced(s)
  if (steps > 0) {
    let below = level
    for (let k = 0; k < 8; k++) {
      const at = TERRACES[k]!
      const next = TERRACES[k + 1]!
      const wobble = noise(s / 26, k * 7.7) * 0.9
      const tread = Math.max(below + 0.2, hill(s, (at + next) / 2) + noise(s / 60, k * 3.3) * 0.5)
      const [foot, head, middle] = [k * 3, k * 3 + 1, k * 3 + 2]
      Object.assign(stepped[foot]!, { x: at + wobble, y: below, wall: 1, rock: 0 })
      Object.assign(stepped[head]!, { x: at + wobble + 0.3, y: tread + 0.12, wall: 1, rock: 0 })
      Object.assign(stepped[middle]!, { x: (at + next) / 2, y: tread, wall: 0, rock: 0 })
      below = tread
    }
    Object.assign(stepped[HILL - 1]!, { x: NEAR, y: last.y })
  }

  for (let i = 0; i < HILL; i++) {
    const spot = line[DITCH + i]!
    const a = natural[i]!
    const b = stepped[i]!
    const c = faced[i]!
    const mixed = (key: 'x' | 'y' | 'rock' | 'wall') => {
      const base = steps > 0 ? lerp(a[key], b[key], steps) : a[key]
      return face > 0 ? lerp(base, c[key], face) : base
    }
    spot.x = mixed('x')
    spot.y = mixed('y')
    spot.rock = mixed('rock')
    spot.wall = mixed('wall')
  }
}

const FAR = 17

/** The hills from NEAR to behind their ridge. */
function hills(s: number, line: Spot[]) {
  for (let i = 0; i < FAR; i++) {
    const x = lerp(NEAR, 268, (i / (FAR - 1)) ** 1.25)
    Object.assign(line[i]!, { x, y: hill(s, x) })
  }
}

/** A net of lines across the land, kept as numbers for the mesh and for asking heights. */
export class Sheet {
  readonly rows: number
  /** Metres from the middle of the road, and height above the sea. */
  readonly x: Float32Array
  readonly y: Float32Array
  /** Rock, sand and masonry, three numbers per point. */
  readonly kind: Float32Array

  constructor(
    readonly step: number,
    readonly columns: number,
    /** -1 for the sea side, where x is counted outwards. */
    readonly side: 1 | -1,
    shape: (s: number, line: Spot[]) => void,
  ) {
    this.rows = Math.round((LAND_TO - LAND_FROM) / step) + 1
    const count = this.rows * columns
    this.x = new Float32Array(count)
    this.y = new Float32Array(count)
    this.kind = new Float32Array(count * 3)
    const line = spots(columns)
    for (let row = 0, at = 0; row < this.rows; row++) {
      shape(this.sAt(row), line)
      for (const spot of line) {
        this.x[at] = spot.x * side
        this.y[at] = spot.y
        this.kind[at * 3] = spot.rock
        this.kind[at * 3 + 1] = spot.sand
        this.kind[at * 3 + 2] = spot.wall
        at++
      }
    }
  }

  sAt(row: number) {
    return LAND_FROM + row * this.step
  }

  private rowHeight(row: number, x: number): number {
    const out = x * this.side
    let at = row * this.columns
    const end = at + this.columns - 2
    while (at < end && this.x[at + 1]! * this.side < out) at++
    const a = this.x[at]! * this.side
    const b = this.x[at + 1]! * this.side
    return lerp(this.y[at]!, this.y[at + 1]!, clamp((out - a) / Math.max(1e-3, b - a), 0, 1))
  }

  heightAt(s: number, x: number): number {
    const at = clamp((s - LAND_FROM) / this.step, 0, this.rows - 1.001)
    const row = Math.floor(at)
    return lerp(this.rowHeight(row, x), this.rowHeight(row + 1, x), at - row)
  }

  /** `x` of a column at `s`. */
  columnAt(s: number, column: number): number {
    const at = clamp((s - LAND_FROM) / this.step, 0, this.rows - 1.001)
    const row = Math.floor(at)
    const a = this.x[row * this.columns + column]!
    return lerp(a, this.x[(row + 1) * this.columns + column]!, at - row)
  }
}

export interface Land {
  sea: Sheet
  near: Sheet
  far: Sheet
}

/** All heights of the coast; worked out once when the world is made. */
export function shapeLand(): Land {
  return {
    sea: new Sheet(2.5, VERGE + CLIFF + BEACH, -1, seaSide),
    near: new Sheet(2.5, DITCH + HILL, 1, landSide),
    far: new Sheet(10, FAR, 1, hills),
  }
}

let land: Land | undefined
export const theLand = (): Land => (land ??= shapeLand())

/** Height of the ground above the sea. */
export function groundAt(s: number, x: number): number {
  const { sea, near, far } = theLand()
  if (x < 0) return sea.heightAt(s, x)
  return x < NEAR ? near.heightAt(s, x) : far.heightAt(s, x)
}

/** `x` of the edge of the cliff, its foot, and the waterline: all negative. */
export const lipAt = (s: number) => theLand().sea.columnAt(s, VERGE - 1)
export const footAt = (s: number) => theLand().sea.columnAt(s, VERGE + CLIFF - 1)
export const shoreAt = (s: number) => theLand().sea.columnAt(s, VERGE + CLIFF + BEACH - 2)

/** Like `landAt` of the track, but goes on behind the first metre of the road. */
export function spotAt(s: number, x: number, height: number, out = new Vector3()): Vector3 {
  landAt(s, x, height, out)
  if (s < TRACK_FROM) out.z += TRACK_FROM - s
  return out
}

const spin = new Matrix4()

/** Stands something upright on the ground; `yaw` turns it to the left of the road's direction. */
export function standAt(s: number, x: number, yaw = 0, size = 1, sink = 0, out = new Matrix4()) {
  const at = spotAt(s, x, groundAt(s, x) - sink)
  out.makeRotationY(headingAt(s) + yaw)
  if (size !== 1) out.multiply(spin.makeScale(size, size, size))
  return out.setPosition(at)
}

/** Metres between the strip along the road and the edge of the cliff. */
export const edgeRoom = (s: number) => -lipAt(s) - 11.5
