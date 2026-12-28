import { MathUtils, Matrix4, Vector3 } from 'three'
import type { Object3D } from 'three'
import { LANES } from '../rounds'

/**
 * The road of Sunset Racer: 5 km from the coast at golden hour through a tunnel and over a bridge
 * into the city at night. Everything is placed by its distance `s` along the road and its offset
 * `x` from the middle (left is negative). The sea is at y = 0, on the left of the coast road.
 */

/** Ends of the road that is built; cars only drive between the grid and a bit past the finish. */
export const TRACK_FROM = -240
export const TRACK_TO = 5700

export const START = 60
const FIRST_GATE = 460
const GATE_SPACING = 430
/** One gate per word of a race. */
export const GATES = Array.from({ length: 10 }, (_, i) => FIRST_GATE + i * GATE_SPACING)
export const FINISH = 4660

export type Zone = 'coast' | 'tunnel' | 'bridge' | 'city'

/** Where each part of the road begins and ends. */
export const ZONES: Record<Zone, readonly [from: number, to: number]> = {
  coast: [TRACK_FROM, 1600],
  tunnel: [1600, 2020],
  bridge: [2080, 3260],
  city: [3260, TRACK_TO],
}

export const LANE_WIDTH = 3.9
/** From the middle to the edge of the asphalt, and to the guard rail. */
export const ROAD_HALF = 7.4
export const RAIL_X = 8.1

export const laneX = (lane: number) => (lane - (LANES - 1) / 2) * LANE_WIDTH

/** Values at some distances, with smooth passages in between. */
type Keys = readonly (readonly [s: number, value: number])[]

/** Direction in degrees; positive is a turn to the left. */
const HEADING: Keys = [
  [TRACK_FROM, 0],
  [90, 0],
  [420, 15],
  [760, -17],
  [1110, 18],
  [1420, -8],
  [1640, -14],
  [1900, 12],
  [2100, 0],
  [3200, 0],
  [3460, -20],
  [3800, 15],
  [4110, -14],
  [4400, 0],
  [4800, 0],
  [5250, 14],
  [TRACK_TO, 0],
]

/** Height above the sea. */
const HEIGHT: Keys = [
  [TRACK_FROM, 11],
  [100, 11],
  [480, 17],
  [880, 10],
  [1300, 16],
  [1640, 14],
  [1880, 12],
  [2080, 16],
  [2670, 36],
  [3260, 14],
  [3620, 8],
  [4020, 12],
  [4400, 8],
  [TRACK_TO, 8],
]

const DAY: Keys = [
  [TRACK_FROM, 0],
  [80, 0.02],
  [1500, 0.31],
  [1600, 0.33],
  [2020, 0.56],
  [2700, 0.66],
  [3260, 0.78],
  [3900, 0.94],
  [FINISH, 1],
]

function valueAt(keys: Keys, s: number): number {
  const next = keys.findIndex(([at]) => at > s)
  if (next === 0) return keys[0]![1]
  if (next === -1) return keys.at(-1)![1]
  const [from, a] = keys[next - 1]!
  const [to, b] = keys[next]!
  return a + (b - a) * MathUtils.smoothstep(s, from, to)
}

// The road is worked out once per metre
const COUNT = TRACK_TO - TRACK_FROM + 1
const heading = new Float64Array(COUNT)
const middle = {
  x: new Float64Array(COUNT),
  y: new Float64Array(COUNT),
  z: new Float64Array(COUNT),
}
for (let i = 0; i < COUNT; i++) {
  heading[i] = MathUtils.degToRad(valueAt(HEADING, TRACK_FROM + i))
  middle.y[i] = valueAt(HEIGHT, TRACK_FROM + i)
  if (!i) continue
  const angle = (heading[i]! + heading[i - 1]!) / 2
  middle.x[i] = middle.x[i - 1]! - Math.sin(angle)
  middle.z[i] = middle.z[i - 1]! - Math.cos(angle)
}

function sample(values: Float64Array, s: number): number {
  const at = MathUtils.clamp(s - TRACK_FROM, 0, COUNT - 1.001)
  const i = Math.floor(at)
  return values[i]! + (values[i + 1]! - values[i]!) * (at - i)
}

export interface TrackFrame {
  /** The middle of the road surface. */
  position: Vector3
  forward: Vector3
  right: Vector3
  up: Vector3
  /** Angle around y in radians: `rotation.y` of something that looks down the road. */
  heading: number
  /** Turn per metre in radians; positive is to the left. */
  curve: number
}

export function newFrame(): TrackFrame {
  return {
    position: new Vector3(),
    forward: new Vector3(),
    right: new Vector3(),
    up: new Vector3(),
    heading: 0,
    curve: 0,
  }
}

/** Place and directions of the road at `s`. It leans into bends, and so do `right` and `up`. */
export function frameAt(s: number, out: TrackFrame = newFrame()): TrackFrame {
  const angle = sample(heading, s)
  const slope = (sample(middle.y, s + 1) - sample(middle.y, s - 1)) / 2
  out.heading = angle
  out.curve = (sample(heading, s + 2) - sample(heading, s - 2)) / 4
  out.position.set(sample(middle.x, s), sample(middle.y, s), sample(middle.z, s))
  out.forward.set(-Math.sin(angle), slope, -Math.cos(angle)).normalize()
  out.right.set(Math.cos(angle), 0, -Math.sin(angle))
  out.up.crossVectors(out.right, out.forward)
  const bank = MathUtils.clamp(out.curve * 26, -0.09, 0.09)
  out.right.multiplyScalar(Math.cos(bank)).addScaledVector(out.up, Math.sin(bank))
  out.up.crossVectors(out.right, out.forward).normalize()
  return out
}

const scratch = newFrame()

/** A point on the road or just above it: `x` to the right of the middle, `y` above the surface. */
export function pointAt(s: number, x = 0, y = 0, out = new Vector3()): Vector3 {
  const { position, right, up } = frameAt(s, scratch)
  return out.copy(position).addScaledVector(right, x).addScaledVector(up, y)
}

/**
 * A point of the land beside the road: `x` metres to the right on the level, `height` metres above
 * the sea. Bends are at least 350 m wide: keep `x` under 250 on their inside.
 */
export function landAt(s: number, x: number, height: number, out = new Vector3()): Vector3 {
  const angle = sample(heading, s)
  return out.set(
    sample(middle.x, s) + Math.cos(angle) * x,
    height,
    sample(middle.z, s) - Math.sin(angle) * x,
  )
}

/** Height of the road above the sea in the middle. */
export const roadHeight = (s: number) => sample(middle.y, s)
export const headingAt = (s: number) => sample(heading, s)

const back = new Vector3()

/** Place and turn of something standing on the road; `yaw` turns it to the left. */
export function matrixAt(s: number, x = 0, y = 0, yaw = 0, out = new Matrix4()): Matrix4 {
  const { position, forward, right, up } = frameAt(s, scratch)
  out.makeBasis(right, up, back.copy(forward).negate())
  if (yaw) out.multiply(turn.makeRotationY(yaw))
  return out.setPosition(
    position.x + right.x * x + up.x * y,
    position.y + right.y * x + up.y * y,
    position.z + right.z * x + up.z * y,
  )
}
const turn = new Matrix4()
const placed = new Matrix4()

/** Stand `object` on the road, looking along it. */
export function put(object: Object3D, s: number, x = 0, y = 0, yaw = 0) {
  matrixAt(s, x, y, yaw, placed)
  object.position.setFromMatrixPosition(placed)
  object.quaternion.setFromRotationMatrix(placed)
}

export const RIVALS = 7
/** In front of the first car on the grid. */
export const START_LINE = 122

/** Where a place starts: the player last, in the middle; the rivals ahead in two rows. */
export function gridPlace(place: number): { s: number; x: number } {
  if (place > RIVALS) return { s: START, x: 0 }
  return { s: START + 10 + (RIVALS - place) * 7.5, x: laneX(place % 2 ? 0 : 2) }
}

/** Time of day at `s`, 0 to 1. */
export const dayAt = (s: number) => valueAt(DAY, s)
/** How far the lights are on at a time of day. */
export const nightAt = (day: number) => MathUtils.smoothstep(day, 0.33, 0.58)

/**
 * Lamps: in pairs at -x and +x, wherever `s` is a multiple of `spacing`. They hang under the
 * ceiling of the tunnel, and on posts beside the road on the bridge and in the city.
 */
export const LAMPS = {
  tunnel: { spacing: 12, height: 6, x: 3.4 },
  street: { spacing: 32, height: 8.5, x: 6.2 },
} as const

/** 0 under the open sky, 1 inside the tunnel. */
export const tunnelAt = (s: number) =>
  MathUtils.smoothstep(s, ZONES.tunnel[0] - 8, ZONES.tunnel[0] + 40) *
  (1 - MathUtils.smoothstep(s, ZONES.tunnel[1] - 40, ZONES.tunnel[1] + 8))

export function zoneAt(s: number): Zone {
  if (s < ZONES.tunnel[0]) return 'coast'
  if (s < ZONES.tunnel[1]) return 'tunnel'
  return s < ZONES.city[0] ? 'bridge' : 'city'
}
