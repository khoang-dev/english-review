import { Line, moulding } from './shapes'
import type { Corner } from './shapes'

/** Where everything on the off-roader is, in metres; its right side is described. */

export const FRONT = -1.36
export const REAR = 1.22
export const WHEEL = { radius: 0.43, width: 0.29, rim: 0.25, x: 0.815 }
export const NOSE = -1.96
export const TAIL = 1.8

/** The side leans in below a soft crease and above it, and ends in a bevel under the windows. */
const profile = new Line([
  [-0.037, 0.5, 0],
  [0, 0.93, 0, 0.2],
  [-0.01, 1.082, 0, 0.012],
  [-0.042, 1.118, 0, 0.012],
  [-0.3, 1.122, 0],
])
const level = profile.where('y', 0.93) - 0.93

const plan = new Line([
  [0, 0, NOSE],
  [0.845, 0, NOSE, 0.06],
  [0.87, 0, -0.7, 1],
  [0.87, 0, TAIL, 0.06],
  [0, 0, TAIL],
])
/**
 * The lower body from the nose round to the tail. On the side `u` is z and `v` the height; past
 * the corners `u` goes on along the nose and the tail.
 */
export const flank = moulding(plan, profile, { u: plan.where('z', 0), v: level })
/** Where the flank meets the nose panel and the tailgate. */
export const FLANK = { front: -2.014, rear: 1.909, top: 1.145 }

const across = (z: number, half: number) =>
  new Line([
    [half, 0, z],
    [-half, 0, z],
  ])
/** The same shape on the nose and the tail, where `u` is x (the other way round at the tail). */
export const nose = moulding(
  new Line([
    [-1, 0, NOSE],
    [1, 0, NOSE],
  ]),
  profile,
  { u: 1, v: level },
)
export const tail = moulding(across(TAIL, 1), profile, { u: 1, v: level })

/** The windows lean in towards the roof. */
export const BELT = 1.1
export const EAVES = 1.64
const lean = new Line([
  [0, BELT - 0.05, 0],
  [-0.077, EAVES + 0.02, 0],
])
const upright = { v: lean.where('y', BELT) - BELT }
const cabPlan = new Line([
  [0.825, 0, -0.9],
  [0.825, 0, TAIL - 0.015, 0.05],
  [0, 0, TAIL - 0.015],
])
export const cab = moulding(cabPlan, lean, { u: cabPlan.where('z', 0), ...upright })
export const cabTail = moulding(across(TAIL - 0.015, 1), lean, { u: 1, ...upright })

const FOOT = 0.515
const TOP = 0.34
const ARCH = { low: 0.53, high: 0.955, round: 0.17 }

/** Half the width of a wheel opening at height `y`. */
export const archHalf = (y: number) =>
  FOOT - ((FOOT - TOP) * (y - ARCH.low)) / (ARCH.high - ARCH.low)

/** The opening over a wheel from front to back, starting and ending at the given heights. */
export const arch = (z: number, front: number, back: number): Corner[] => [
  [z - archHalf(front), front],
  [z - TOP, ARCH.high, ARCH.round],
  [z + TOP, ARCH.high, ARCH.round],
  [z + archHalf(back), back],
]
