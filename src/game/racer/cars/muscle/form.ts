import { MathUtils, Vector3 } from 'three'
import { curve, ease, knee, larger, smaller, spotOf } from './surface'
import type { Spot } from './surface'

/**
 * The shape of the muscle car: long bonnet, short deck, waist drawn in at the doors and hips that
 * rise over the rear wheels. Curves run from the nose (-z) to the tail; everything else on the car
 * asks here where its surface is.
 */

export const WHEELS = {
  front: { z: -1.465, y: 0.35, opening: 0.395 },
  rear: { z: 1.335, y: 0.37, opening: 0.412 },
}
/** Where the sides end and the faces of nose and tail begin. */
export const NOSE = -2.3
export const TAIL = 2.312

// ——— Body ———

const half = curve([
  [-2.3, 0.846],
  [-1.95, 0.893],
  [-1.465, 0.926],
  [-0.85, 0.916],
  [-0.2, 0.9],
  [0.4, 0.899],
  [0.9, 0.932],
  [1.335, 0.962],
  [1.8, 0.946],
  [2.32, 0.89],
])
/** Lower edge, higher at the rear: the car leans on its front wheels. */
export const sill = curve([
  [-2.3, 0.3],
  [-1.9, 0.235],
  [-1, 0.2],
  [0, 0.208],
  [0.9, 0.226],
  [1.8, 0.29],
  [2.32, 0.41],
])
const tuck = curve([
  [-2.3, 0.05],
  [-1.465, 0.06],
  [-0.6, 0.085],
  [0.6, 0.09],
  [2.32, 0.08],
])
const widest = curve([
  [-2.3, 0.56],
  [-1.465, 0.6],
  [0, 0.57],
  [0.6, 0.6],
  [1.335, 0.7],
  [2.32, 0.68],
])
/** The sharp line along the side that kicks up over the rear wheel. */
export const crease = curve([
  [-2.3, 0.69],
  [-1.95, 0.748],
  [-1.465, 0.79],
  [-0.85, 0.792],
  [-0.2, 0.779],
  [0.4, 0.768],
  [0.7, 0.782],
  [1, 0.832],
  [1.335, 0.868],
  [1.8, 0.868],
  [2.32, 0.852],
])
/** How fast the side leans in above that line. */
const lean = curve([
  [-2.3, 0.3],
  [0.4, 0.3],
  [1.2, 0.42],
  [2.32, 0.38],
])
export const shoulder = curve([
  [-2.3, 0.756],
  [-1.95, 0.815],
  [-1.465, 0.864],
  [-0.85, 0.889],
  [-0.2, 0.902],
  [0.4, 0.905],
  [0.7, 0.918],
  [1, 0.955],
  [1.335, 0.985],
  [1.8, 0.982],
  [2.1, 0.967],
  [2.32, 0.99],
])
const fillet = curve([
  [-2.3, 0.045],
  [-1.465, 0.05],
  [-0.2, 0.04],
  [0.4, 0.04],
  [1, 0.065],
  [1.335, 0.08],
  [1.8, 0.075],
  [2.32, 0.04],
])
/** Middle of bonnet and boot lid. */
const middle = curve([
  [-2.3, 0.78],
  [-1.95, 0.84],
  [-1.465, 0.894],
  [-0.85, 0.928],
  [-0.3, 0.94],
  [0.5, 0.96],
  [1.3, 1],
  [1.8, 0.998],
  [2.05, 0.99],
  [2.2, 1.003],
  [2.32, 1.038],
])

interface Slice {
  half: number
  sill: number
  tuck: number
  widest: number
  crease: number
  lean: number
  shoulder: number
  middle: number
  /** The body's half width at the shoulder, before it is rounded off. */
  corner: number
  /** Where the round shoulder leaves the side (height) and reaches the top (x). */
  roundFrom: number
  roundTo: number
  dome: number
}

const slices = new Map<number, Slice>()

/** All curves at `z`; neighbours ask for the same place again and again. */
function slice(z: number): Slice {
  const known = slices.get(z)
  if (known) return known
  if (slices.size > 400) slices.clear()
  const made: Slice = {
    half: half(z),
    sill: sill(z),
    tuck: tuck(z),
    widest: widest(z),
    crease: crease(z),
    lean: lean(z),
    shoulder: shoulder(z),
    middle: middle(z),
    corner: 0,
    roundFrom: 0,
    roundTo: 0,
    dome: 0.014 * ease((z + 2.27) / 0.45) * ease((-0.72 - z) / 0.25),
  }
  made.corner = sideOf(made, made.shoulder)
  made.roundFrom = made.shoulder - fillet(z)
  made.roundTo = made.corner - fillet(z) * 1.25
  slices.set(z, made)
  return made
}

function sideOf(s: Slice, y: number): number {
  const low = Math.max(0, (s.widest - y) / (s.widest - s.sill))
  const high = Math.max(0, (y - s.widest) / 0.2)
  return s.half - s.tuck * low ** 2.3 - 0.006 * high ** 2.3 - s.lean * knee(y - s.crease, 0.008)
}

/** Half the width of the body at height `y`. */
export const sideX = (z: number, y: number) => sideOf(slice(z), y)

/** Where the raised middle of the bonnet begins. */
export const domeEdge = (z: number) => 0.352 + 0.055 * ((z + 2.3) / 1.5)

/** Height of bonnet and boot lid, also under the cabin. */
export function topY(z: number, x: number): number {
  const s = slice(z)
  const out = Math.abs(x)
  const t = Math.min(1.1, out / s.corner)
  const dome = s.dome > 0 ? s.dome * ease((domeEdge(z) + 0.07 - out) / 0.07) : 0
  return s.shoulder + (s.middle - s.shoulder) * (1 - t ** 2.3) + dome
}

/** Nose and tail are round seen from above, and lean: the upper edges reach out furthest. */
export function shift(x: number, y: number, z: number): number {
  const out = Math.abs(x)
  if (z < -1.87) {
    const w = ((-1.87 - z) / 0.43) ** 2.2
    return w * (0.09 * (out / 0.85) ** 2.4 + 0.045 * Math.max(0, (0.74 - y) / 0.44) ** 1.6)
  }
  if (z > 1.8) {
    const w = ((z - 1.8) / 0.53) ** 2.2
    return -w * (0.07 * (out / 0.88) ** 2.4 + 0.07 * Math.max(0, (0.95 - y) / 0.6) ** 1.4)
  }
  return 0
}

/** Bends a point of the straight car to where it belongs at nose and tail. */
export const place = (x: number, y: number, z: number) => new Vector3(x, y, z + shift(x, y, z))

const lifted = (spot: Spot, lift: number): Spot => {
  if (lift) spot.at.addScaledVector(spot.up, lift)
  return spot
}

/** On the right side of the body at height `y`. */
export const side = (z: number, y: number, lift = 0): Spot =>
  lifted(
    spotOf((b, a) => place(sideX(a, b), b, a), y, z),
    lift,
  )

/** On bonnet or boot lid. */
export const top = (z: number, x: number, lift = 0): Spot =>
  lifted(
    spotOf((a, b) => place(b, topY(a, b), a), z, x),
    lift,
  )

/** Over the round shoulder, `t` from 0 at the side to 1 at the top. */
export const round = (z: number, t: number, lift = 0): Spot =>
  lifted(
    spotOf((b, a) => shoulderPoint(a, b), t, z),
    lift,
  )

function shoulderPoint(z: number, t: number): Vector3 {
  const s = slice(z)
  const e = 1e-3
  const x0 = sideOf(s, s.roundFrom)
  const x1 = s.roundTo
  const y1 = topY(z, x1)
  // Leaves the side and meets the top in their own directions
  const out = (sideOf(s, s.roundFrom + e) - x0) / e
  const fall = (topY(z, x1 + e) - y1) / e
  const reach = 0.62 * (y1 - s.roundFrom)
  const wide = 0.62 * (x0 - x1)
  const a = (1 - t) ** 3
  const b = 3 * t * (1 - t) ** 2
  const c = 3 * t * t * (1 - t)
  const d = t ** 3
  const x = a * x0 + b * (x0 + out * reach) + c * (x1 + wide) + d * x1
  const y = a * s.roundFrom + b * (s.roundFrom + reach) + c * (y1 + fall * wide) + d * y1
  return place(x, y, z)
}

/** The height at which the round shoulder begins, and the x where it ends. */
export const roundFrom = (z: number) => slice(z).roundFrom
export const roundTo = (z: number) => slice(z).roundTo

/** The lower edge of the side at `z`: the sill, or the opening for a wheel. */
export function edge(z: number): number {
  let low = sill(z)
  for (const { z: at, y, opening } of [WHEELS.front, WHEELS.rear]) {
    const away = Math.abs(z - at)
    if (away < opening) low = Math.max(low, y + Math.sqrt(opening * opening - away * away))
  }
  return low
}

// ——— Cabin: side glass, roof and windscreens are three surfaces that cut each other ———

const base = curve([
  [-0.9, 0.745],
  [-0.5, 0.778],
  [-0.1, 0.795],
  [0.35, 0.795],
  [0.8, 0.77],
  [1.2, 0.716],
  [1.6, 0.648],
  [2, 0.58],
])
const steep = curve([
  [-0.9, 2.5],
  [-0.3, 2.45],
  [0.4, 2.35],
  [0.85, 2.1],
  [1.25, 1.6],
  [1.65, 1.1],
  [2, 0.9],
])
const ridge = curve([
  [-0.95, 0.755],
  [-0.7, 0.916],
  [-0.5, 1.043],
  [-0.3, 1.165],
  [-0.12, 1.257],
  [0.06, 1.305],
  [0.3, 1.32],
  [0.6, 1.305],
  [0.92, 1.246],
  [1.25, 1.153],
  [1.55, 1.06],
  [1.8, 0.985],
  [2.05, 0.91],
])
const crown = curve([
  [-0.95, 0.085],
  [-0.3, 0.085],
  [0.1, 0.07],
  [0.6, 0.062],
  [1.2, 0.06],
  [2.05, 0.05],
])

/** The cabin melts into the hips behind the doors; before that a chrome strip divides them. */
const melt = (z: number) => 0.006 + 0.09 * ease((z - 0.72) / 0.6) - 0.046 * ease((z - 1.4) / 0.4)

/** Half the width of the cabin at the waist, and there the height of the body. */
export const baseX = (z: number) => base(z)
const baseY = (z: number) => topY(z, base(z))

/** Roof and windscreens as if they had no sides. */
const roofY = (z: number, x: number) => ridge(z) - crown(z) * (Math.abs(x) / 0.6) ** 2.2

/** Height of the side glass at `x`, and the other way round. */
function flankY(z: number, x: number): number {
  const u = steep(z) * (base(z) - Math.abs(x))
  return baseY(z) + (u < 1 ? u - (u * u) / 2 : 0.5 + (u - 1) * 0.1)
}
export const flankX = (z: number, y: number) =>
  base(z) - (1 - Math.sqrt(Math.max(0, 1 - 2 * (y - baseY(z))))) / steep(z)

/** Height of the cabin; where it is lower than the body it runs into it. */
export function cabinY(z: number, x: number, joined = true): number {
  const roof = smaller(roofY(z, x), flankY(z, x), 0.05)
  return joined ? larger(roof, topY(z, x), melt(z)) : roof
}

/** Half the width at which the roof turns into the side. */
export function cantX(z: number): number {
  let inside = 0
  let outside = base(z)
  for (let i = 0; i < 24; i++) {
    const x = (inside + outside) / 2
    if (roofY(z, x) < flankY(z, x)) inside = x
    else outside = x
  }
  return (inside + outside) / 2
}
export const cantY = (z: number) => roofY(z, cantX(z))

/** The outer end of the cabin on the body. */
export const footX = (z: number) =>
  Math.min(base(z) + (1.25 * melt(z)) / steep(z) + 0.004, roundTo(z) - 0.004)

/** On the side of the cabin: door window and quarter window. */
export const flank = (z: number, y: number, lift = 0): Spot =>
  lifted(
    spotOf((b, a) => place(flankX(a, b), b, a), y, z),
    lift,
  )

/** On roof, windscreen or rear window. */
export const roof = (z: number, x: number, lift = 0): Spot =>
  lifted(
    spotOf((a, b) => place(b, roofY(a, b), a), z, x),
    lift,
  )

/** On the whole cabin, joined with the body. */
export const cabin = (z: number, x: number, joined = true): Spot =>
  spotOf((a, b) => place(b, cabinY(a, b, joined), a), z, x)

/** Where the front (-1) or rear window (1) meets the body at `x`. */
export function windowFoot(x: number, end: -1 | 1): number {
  let above = 0.3
  let below = end < 0 ? -0.95 : 2.05
  for (let i = 0; i < 24; i++) {
    const z = MathUtils.lerp(above, below, 0.5)
    if (roofY(z, x) > topY(z, x)) above = z
    else below = z
  }
  return above
}
