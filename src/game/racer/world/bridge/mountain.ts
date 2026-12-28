import { MathUtils, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { along } from '../../kit/geometry'
import type { Curve } from '../../kit/geometry'
import { landAt, roadHeight, ZONES } from '../../track'
import { joined } from './build'
import { cloud, crests, dice, noise } from './noise'
import { Net } from './rock'

/**
 * The headland that the tunnel goes through, and the cutting on its far side. The front is a net
 * of columns that climb from its foot to the summit, so steep cliffs have as many points as flat
 * slopes. Places are in the world: the road runs towards -z here, the sea is at -x.
 */

const ENTRANCE = landAt(ZONES.tunnel[0], 0, 0)
/** The rock starts above the portal over this width to both sides. */
const PORTAL_HALF = 13
const PORTAL_TOP = roadHeight(ZONES.tunnel[0]) + 10.5

/** Foot of the front (z), and the height of the ridge, for every x from the sea to the hills. */
const FOOT: Curve = [
  [-218, -1968],
  [-200, -1905],
  [-160, -1866],
  [-105, -1840],
  [-52, -1821],
  [-34, -1816],
  [-14, -1811.5],
  [30, -1800],
  [105, -1768],
  [210, -1716],
  [390, -1660],
]
const RIDGE: Curve = [
  [-218, 9],
  [-204, 38],
  [-184, 72],
  [-150, 101],
  [-118, 92],
  [-84, 108],
  [-40, 97],
  [-4, 116],
  [44, 131],
  [92, 112],
  [170, 121],
  [280, 136],
  [390, 128],
]
/** From the foot to behind the summit: metres inwards, share of the ridge's height. */
const PROFILE: readonly (readonly [inwards: number, height: number])[] = [
  [0, -0.05],
  [13, 0.36],
  [27, 0.43],
  [40, 0.72],
  [66, 0.85],
  [118, 0.99],
  [170, 1],
  [235, 0.9],
]
/** Rows of points between two steps of the profile. */
const ROWS = [15, 5, 12, 6, 6, 3, 2]

/** How far a cliff stands out at a place: buttresses, gullies between them, and rough blocks. */
function relief(x: number, y: number) {
  const lean = x + y * 0.22
  const big = crests(lean / 52 + 3.3, y / 190, 2)
  const small = crests(lean / 17, y / 70 + 8, 2)
  return {
    out: (big - 0.66) * 38 + (small - 0.62) * 11 + cloud(x / 7, y / 6, 2) * 1.9,
    open: 0.42 + 0.58 * MathUtils.smoothstep(big * 0.7 + small * 0.3, 0.42, 0.8),
  }
}

/** Layers of hard rock stick out as steps, dipping towards the sea. */
function ledges(x: number, y: number) {
  const t = (y + x * 0.1 + noise(x / 40, 2) * 5) / 12
  return (t - Math.floor(t) - MathUtils.smoothstep(t - Math.floor(t), 0.62, 1)) * 5
}

export interface Spot {
  place: Vector3
  size: number
}

interface Headland {
  geometry: BufferGeometry
  /** Where bushes and pines stand. */
  bushes: Spot[]
  pines: Spot[]
}

export function createHeadland(density: number): Headland {
  const xs: number[] = []
  // Finer near the road
  for (let x = -218; x < 390;) {
    xs.push(x)
    x += MathUtils.lerp(2.3, 6, MathUtils.smoothstep(Math.abs(x + 34), 40, 170))
  }
  const net = new Net(xs.length)
  const inwards = new Vector3()
  const random = dice(5)
  const bushes: Spot[] = []
  const pines: Spot[] = []
  const rows = PROFILE.slice(1).flatMap((to, i) => {
    const from = PROFILE[i]!
    return Array.from({ length: ROWS[i]! }, (_, k) => {
      const t = k / ROWS[i]!
      return [MathUtils.lerp(from[0], to[0], t), MathUtils.lerp(from[1], to[1], t)] as const
    })
  })
  rows.push(PROFILE.at(-1)!)
  rows.forEach(([into, share], row) => {
    for (const x of xs) {
      const foot = along(FOOT, x)
      const ridge = along(RIDGE, x) + cloud(x / 34, 7, 3) * 13
      const beside = Math.abs(x - ENTRANCE.x)
      inwards.set(along(FOOT, x - 9) - along(FOOT, x + 9), 0, -18).normalize()
      if (inwards.x < 0) inwards.x *= 0.4
      inwards.x *= -1
      const steep = 1 - MathUtils.smoothstep(share, 0.72, 0.95)
      let y = share * ridge
      const { out, open } = relief(x, y)
      let push = out * (0.25 + 0.75 * steep) + ledges(x, y) * steep
      // Nothing stands out over the portal and the road in front of it
      const free = MathUtils.smoothstep(beside, PORTAL_HALF + 2, 60)
      push = push > 0 ? push * free : push * (0.35 + 0.65 * free)
      if (beside < PORTAL_HALF) y = Math.max(y, PORTAL_TOP + share * 12)
      y += (1 - steep) * cloud(x / 21, into / 21, 3) * 9
      // The tip in the sea is narrow
      const deep = Math.min(into, 8 + (x + 218) * 1.1)
      const near = Math.min(deep, 45)
      const place = new Vector3(x, y, foot)
        .addScaledVector(inwards, near - push)
        .add({ x: 0, y: 0, z: near - deep })
      net.add(place, open, 1)
      if (row < 2 || into > 175 || beside < 7) continue
      const flat = share > 0.35 && share < 0.45 ? 1 : 1 - steep
      // In thickets on the ledges and the summit, hardly any on the cliffs
      const thick = MathUtils.smoothstep(cloud(x / 19, into / 13 + 4, 2), -0.15, 0.35)
      if (random() < density * (0.004 + flat * thick * 0.42))
        bushes.push({ place, size: random(0.35, 1) ** 1.5 * (into > 60 ? 6 : 4) })
      else if (flat > 0.3 && random() < 0.022) pines.push({ place, size: random(0.8, 1.35) })
    }
  })
  return { geometry: joined([net.build(), ...stacks()]), bushes, pines }
}

/** Needles of rock standing in the sea in front of the tip. */
function stacks(): BufferGeometry[] {
  return [
    { x: -243, z: -1950, wide: 15, high: 31 },
    { x: -262, z: -1975, wide: 9, high: 15 },
    { x: -228, z: -1902, wide: 8, high: 9 },
  ].map(({ x, z, wide, high }, i) => {
    const net = new Net(19)
    for (let row = 0; row <= 12; row++) {
      const up = row / 12
      const round = wide * (1 - up ** 2.2 * 0.82) * (row === 12 ? 0.02 : 1)
      for (let k = 0; k <= 18; k++) {
        const angle = ((k % 18) / 18) * Math.PI * 2
        const [dx, dz] = [Math.cos(angle), -Math.sin(angle)]
        const rough =
          1 + noise(dx * 2 + i * 9, dz * 2 + up * 3) * 0.35 + noise(dx * 5, up * 9) * 0.12
        net.add(
          new Vector3(x + dx * round * rough + up * 3, up * high - 2, z + dz * round * rough),
          0.65 + 0.35 * up,
          0.5,
        )
      }
    }
    return net.build()
  })
}

// ——— The way out ———

const CUT_FROM = ZONES.tunnel[1] - 12
export const SHORE = ZONES.bridge[0] + 14
/** Steps outwards from the foot of the rock. */
const OUTWARDS = [0, 0.5, 1.1, 1.9, 2.8, 4, 5.6, 8, 12, 18, 27, 40, 58, 80, 100, 116]

/** Distance from the middle of the road to the foot of the rock: the cutting opens up. */
const cutFoot = (s: number) =>
  10.3 + 11 * MathUtils.smoothstep(s, ZONES.tunnel[1] + 6, ZONES.bridge[0])

/** The rock on both sides between the tunnel and the shore, open to the bridge. */
export function createCutting(): { geometry: BufferGeometry; bushes: Spot[]; pines: Spot[] } {
  const random = dice(23)
  const bushes: Spot[] = []
  const pines: Spot[] = []
  const nets = ([-1, 1] as const).map((side) => {
    const net = new Net(OUTWARDS.length + 2)
    for (let s = CUT_FROM; s <= SHORE + 22; s += 2.4) {
      const road = roadHeight(s)
      const open = MathUtils.smoothstep(s, ZONES.tunnel[1] - 4, ZONES.bridge[0] + 6)
      const high = MathUtils.lerp(19, 2.2, open) + noise(s / 9, side * 7) * 2.6
      const slope = MathUtils.lerp(0.95, 0.03, open ** 0.6)
      net.add(landAt(s, side * 8, road - 0.25))
      for (const step of [-0.3, ...OUTWARDS]) {
        const face = MathUtils.clamp(step / 4, 0, 1)
        const rough = noise(s / 5 + side * 40, step) * 1.1 + noise(s / 2.3, step * 2 + 9) * 0.45
        const x = cutFoot(s) + step * (0.62 + 0.38 * face) + rough * (step > 0 ? 1 : 0)
        let y = road - 0.2 + high * (1 - (1 - face) ** 1.7)
        if (step > 4) y += (step - 4) * slope + cloud(s / 14, step / 9 + side * 5, 3) * 2.4
        // The land ends at the shore and falls into the sea
        const edge = noise(s / 11, step / 13 + side * 3) * 6 - step * 0.12
        const land =
          (1 - MathUtils.smoothstep(s, SHORE - 2 + edge, SHORE + 15 + edge)) *
          (1 - MathUtils.smoothstep(step, 78, 112))
        y = MathUtils.lerp(-3, y, land)
        const place = landAt(s, side * x, y)
        net.add(place, 0.6 + 0.4 * Math.max(face, open), step > 3 || step < 0 ? 1 : 0.25)
        if (land < 0.95 || step < 4) continue
        if (random() < 0.24) bushes.push({ place, size: random(0.8, 2.3) })
        else if (random() < 0.035) pines.push({ place, size: random(0.7, 1.1) })
      }
    }
    return net.build(side < 0)
  })
  return { geometry: joined(nets), bushes, pines }
}
