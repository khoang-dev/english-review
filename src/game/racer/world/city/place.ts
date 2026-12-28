import { Vector3 } from 'three'
import { landAt, pointAt, TRACK_TO, ZONES } from '../../track'

/** Left or right of the road. */
export type Side = -1 | 1
export const SIDES: readonly Side[] = [-1, 1]

/** The part of the road that is a street, and the first house behind the harbour front. */
export const STREET = { from: ZONES.city[0], to: TRACK_TO }

/**
 * Where something stands and how it is turned: local `x` runs to its right, `y` up and `z` towards
 * whoever looks at its front.
 */
export interface Place {
  origin: Vector3
  x: Vector3
  y: Vector3
  z: Vector3
  /** Distance along the road at the origin, and how it changes per metre of local x and z. */
  s: number
  sx: number
  sz: number
  side: Side
  /** Height of the origin above the pavement. */
  height: number
}

const UP = new Vector3(0, 1, 0)

/** Height of the pavement above the sea; it leans with the road. */
export const pavementAt = (s: number, x: number) => pointAt(s, x, 0, scratch).y
const scratch = new Vector3()

/**
 * The front of a house between two distances along the road, `out` metres from the middle.
 * Its origin is the lower left corner as seen from the street.
 */
export function frontage(side: Side, from: number, to: number, out: number) {
  const level = Math.max(pavementAt(from, side * 15), pavementAt(to, side * 15))
  const near = landAt(from, side * out, level)
  const far = landAt(to, side * out, level)
  const [left, right] = side < 0 ? [near, far] : [far, near]
  const x = right.clone().sub(left)
  const width = x.length()
  x.normalize()
  const place: Place = {
    origin: left,
    x,
    y: UP,
    z: new Vector3().crossVectors(x, UP),
    s: side < 0 ? from : to,
    sx: (side < 0 ? to - from : from - to) / width,
    sz: 0,
    side,
    height: 0,
  }
  return { place, width, level }
}

/** A thing on the pavement, upright, its front towards the traffic; `yaw` turns it to the left. */
export function standing(s: number, x: number, y = 0, yaw = 0): Place {
  const origin = pointAt(s, x, 0)
  origin.y += y
  const ahead = landAt(s + 1, x, 0)
    .sub(landAt(s, x, 0))
    .normalize()
  const back = ahead.negate().applyAxisAngle(UP, yaw)
  return {
    origin,
    x: new Vector3().crossVectors(UP, back),
    y: UP,
    z: back,
    s,
    sx: Math.sin(yaw),
    sz: -Math.cos(yaw),
    side: x < 0 ? -1 : 1,
    height: y,
  }
}

/** Another place, moved within `place` by local metres and turned by `yaw` to the left. */
export function within(place: Place, x: number, y: number, z: number, yaw = 0): Place {
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  return {
    ...place,
    origin: place.origin
      .clone()
      .addScaledVector(place.x, x)
      .addScaledVector(place.y, y)
      .addScaledVector(place.z, z),
    x: place.x.clone().multiplyScalar(cos).addScaledVector(place.z, -sin),
    z: place.z.clone().multiplyScalar(cos).addScaledVector(place.x, sin),
    s: place.s + place.sx * x + place.sz * z,
    sx: place.sx * cos - place.sz * sin,
    sz: place.sz * cos + place.sx * sin,
    height: place.height + y,
  }
}
