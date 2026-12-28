import { MathUtils, Vector3 } from 'three'

/**
 * The skin of the camper: a soft box, round at all corners, whose bend never changes with a jump,
 * so that reflections flow around it. (The kit's `Shell` is made for cars with a bonnet: a steep
 * nose would come out creased.)
 *
 * Places are given on the unrolled skin: `s` metres around the van, 0 in the middle of the nose,
 * to its right side and on to the middle of the back at `AROUND / 2`; and `y` above the ground.
 */

/** A place on the skin, and where the skin looks there. */
export interface Spot {
  point: Vector3
  normal: Vector3
}

/** A curve through points that is smooth up to its bend (natural cubic spline). */
class Smooth {
  private readonly bend: number[]

  constructor(private readonly keys: readonly (readonly [at: number, value: number])[]) {
    const n = keys.length
    const step = (i: number) => keys[i + 1]![0] - keys[i]![0]
    const rise = (i: number) => (keys[i + 1]![1] - keys[i]![1]) / step(i)
    const upper = [0]
    const right = [0]
    for (let i = 1; i < n - 1; i++) {
      const pivot = 2 * (step(i - 1) + step(i)) - step(i - 1) * upper[i - 1]!
      upper.push(step(i) / pivot)
      right.push((6 * (rise(i) - rise(i - 1)) - step(i - 1) * right[i - 1]!) / pivot)
    }
    this.bend = new Array<number>(n).fill(0)
    for (let i = n - 2; i > 0; i--) this.bend[i] = right[i]! - upper[i]! * this.bend[i + 1]!
  }

  /** Value and slope at a place. */
  read(at: number): [value: number, slope: number] {
    const { keys, bend } = this
    let i = 0
    while (i < keys.length - 2 && keys[i + 1]![0] < at) i++
    const [x0, v0] = keys[i]!
    const [x1, v1] = keys[i + 1]!
    const h = x1 - x0
    const a = (x1 - at) / h
    const b = (at - x0) / h
    const m0 = bend[i]!
    const m1 = bend[i + 1]!
    return [
      a * v0 + b * v1 + (((a ** 3 - a) * m0 + (b ** 3 - b) * m1) * h * h) / 6,
      (v1 - v0) / h + (((3 * b * b - 1) * m1 - (3 * a * a - 1) * m0) * h) / 6,
    ]
  }
}

/** Half the width at height `y`: tucked in below, leaning in above the belt. */
const WIDTH = new Smooth([
  [0.26, 0.795],
  [0.5, 0.856],
  [0.85, 0.88],
  [1.1, 0.872],
  [1.4, 0.838],
  [1.7, 0.782],
])
/** How far the nose reaches to the front, and the tail to the back. */
const NOSE = new Smooth([
  [0.26, 2.0],
  [0.5, 2.075],
  [0.8, 2.11],
  [1.08, 2.076],
  [1.2, 2.036],
  [1.45, 1.93],
  [1.7, 1.795],
])
const TAIL = new Smooth([
  [0.26, 1.985],
  [0.5, 2.055],
  [0.8, 2.09],
  [1.08, 2.08],
  [1.4, 2.026],
  [1.7, 1.93],
])

/** Seen from above: `across / width` and `along / length` fall off like `a t² + (1 - a) tⁿ`. */
interface Fall {
  a: number
  n: 6 | 8
}
const ACROSS: Fall = { a: 0.4, n: 6 }
const TO_NOSE: Fall = { a: 0.05, n: 6 }
const TO_TAIL: Fall = { a: 0.05, n: 8 }

/** `tⁿ⁻²` */
const high = (n: number, t: number) => (n === 8 ? (t * t) ** 3 : t * t * t * t)
const fall = ({ a, n }: Fall, t: number) => t * t * (a + (1 - a) * high(n, t))
const steepness = ({ a, n }: Fall, t: number) => t * (2 * a + n * (1 - a) * high(n, t))
/** The `t` at which `fall` is `value` (Newton's method, always from the outside). */
function reach(shape: Fall, value: number): number {
  let t = Math.min(1, Math.sqrt(value / shape.a))
  for (let i = 0; i < 9 && t > 0; i++) {
    const step = (fall(shape, t) - value) / steepness(shape, t)
    t -= step
    if (step < 1e-9) break
  }
  return t
}

/** The skin without the swage line, by the angle around the van instead of metres. */
function smoothSkin(angle: number, y: number): Spot {
  const sin = Math.sin(angle)
  const cos = Math.cos(angle)
  const side = sin < 0 ? -1 : 1
  const end = cos < 0 ? 1 : -1
  const along = cos < 0 ? TO_TAIL : TO_NOSE
  const [width, widthSlope] = WIDTH.read(y)
  const [length, lengthSlope] = (cos < 0 ? TAIL : NOSE).read(y)
  const u = reach(ACROSS, sin * sin)
  const v = reach(along, cos * cos)
  const du = steepness(ACROSS, u)
  const dv = steepness(along, v)
  return {
    point: new Vector3(side * width * u, y, end * length * v),
    normal: new Vector3(
      (side * du) / width,
      -(du * u * widthSlope) / width - (dv * v * lengthSlope) / length,
      (end * dv) / length,
    ).normalize(),
  }
}

// Metres around the van at the height of the belt, for even angles
const ANGLES = 2048
const metres = new Float64Array(ANGLES + 1)
for (let i = 1; i <= ANGLES; i++) {
  const from = smoothSkin(((i - 1) / ANGLES) * Math.PI, 1.1).point
  metres[i] = metres[i - 1]! + from.distanceTo(smoothSkin((i / ANGLES) * Math.PI, 1.1).point)
}
/** Metres once around the van. */
export const AROUND = metres[ANGLES]! * 2

/** Brings `s` into the range from the left (negative) to the right half. */
const wrap = (s: number) => MathUtils.euclideanModulo(s + AROUND / 2, AROUND) - AROUND / 2

function angleAt(s: number): number {
  const at = Math.abs(wrap(s))
  let low = 0
  let high = ANGLES
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (metres[middle]! <= at) low = middle
    else high = middle
  }
  const part = (at - metres[low]!) / (metres[high]! - metres[low]!)
  return (Math.sign(wrap(s)) * (low + part) * Math.PI) / ANGLES
}

function metresAt(angle: number): number {
  const at = MathUtils.clamp((Math.abs(angle) / Math.PI) * ANGLES, 0, ANGLES - 1e-6)
  const low = Math.floor(at)
  return Math.sign(angle) * MathUtils.lerp(metres[low]!, metres[low + 1]!, at - low)
}

/** `s` of a place on the right side of the van. */
export function sideS(z: number, y: number): number {
  const [length] = (z > 0 ? TAIL : NOSE).read(y)
  const share = fall(z > 0 ? TO_TAIL : TO_NOSE, Math.min(1, Math.abs(z) / length))
  return metresAt(Math.acos(-Math.sign(z) * Math.sqrt(share)))
}

const acrossAngle = (x: number, y: number) =>
  Math.asin(Math.sqrt(fall(ACROSS, Math.min(1, Math.abs(x) / WIDTH.read(y)[0]))))

/** `s` of a place on the nose. */
export const noseS = (x: number, y: number) => Math.sign(x) * metresAt(acrossAngle(x, y))

/** `s` of a place on the back. */
export function tailS(x: number, y: number): number {
  const s = metresAt(Math.PI - acrossAngle(x, y))
  return x < 0 ? AROUND - s : s
}

/** Where the colours meet on the sides and at the back. */
export const BELT = 1.09
/** The lowest point of the V on the nose, and where it has become level. */
const V_TIP = 0.6
const V_END = 1.06

/** Height of the swage line, where the two colours meet: level, but a deep V on the nose. */
export function swage(s: number): number {
  const at = Math.abs(wrap(s)) / V_END
  if (at >= 1) return BELT
  const soft = 0.075
  const t = (Math.hypot(at, soft) - soft) / (Math.hypot(1, soft) - soft)
  return V_TIP + (BELT - V_TIP) * (1 - (1 - t) ** 2.5)
}

/** The skin steps back above the swage line; the edge below it is rolled this far down. */
const STEP = 0.013
const ROLL = 0.026

/**
 * A place on the skin, lifted off it by `lift`. Above the swage line it lies a little deeper: the
 * lower half of the body wraps around the upper one.
 */
export function skinAt(s: number, y: number, lift = 0): Spot {
  const angle = angleAt(s)
  const spot = smoothSkin(angle, y)
  const line = swage(s)
  const slope = line < BELT ? (swage(s + 0.002) - swage(s - 0.002)) / 0.004 : 0
  const lean = Math.hypot(1, slope)
  const t = MathUtils.clamp(((y - line) / lean + ROLL) / ROLL, 0, 1)
  const depth = STEP * t * t
  if (t > 0 && t < 1) {
    const { normal } = spot
    const up = new Vector3(0, 1, 0).addScaledVector(normal, -normal.y).normalize()
    const right = new Vector3().crossVectors(normal, up)
    const rate = (STEP * 2 * t) / ROLL / lean
    normal
      .addScaledVector(up, rate)
      .addScaledVector(right, -slope * rate)
      .normalize()
  }
  spot.point.addScaledVector(spot.normal, lift - depth)
  return spot
}

/** Where the walls end and the roof begins, behind the rain gutter. */
export const GUTTER = 1.69
const DOME = 0.3
const [roofWidth] = WIDTH.read(GUTTER)
const [roofNose] = NOSE.read(GUTTER)
const [roofTail] = TAIL.read(GUTTER)

/** Height of the roof above a place seen from above, and its slopes. */
function dome(x: number, z: number): [y: number, dx: number, dz: number] {
  const u = Math.min(1, Math.abs(x) / roofWidth)
  const length = z > 0 ? roofTail : roofNose
  const along = z > 0 ? TO_TAIL : TO_NOSE
  const v = Math.min(1, Math.abs(z) / length)
  const inner = Math.max(1e-4, 1 - fall(ACROSS, u) - fall(along, v))
  const swell = inner ** 0.72
  const crown = 1 - 0.14 * v * v - 0.1 * u * u
  const swellRate = (0.72 * swell) / inner
  return [
    GUTTER + DOME * swell * crown,
    (Math.sign(x) * DOME * (-swellRate * steepness(ACROSS, u) * crown - swell * 0.2 * u)) /
      roofWidth,
    (Math.sign(z) * DOME * (-swellRate * steepness(along, v) * crown - swell * 0.28 * v)) / length,
  ]
}

/** A place on the roof, seen from above. */
export function roofAt(x: number, z: number, lift = 0): Spot {
  const [y, dx, dz] = dome(x, z)
  const normal = new Vector3(-dx, 1, -dz).normalize()
  return { point: new Vector3(x, y, z).addScaledVector(normal, lift), normal }
}
