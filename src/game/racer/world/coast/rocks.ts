import { IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { between, noise, noise3, random } from './kit'
import { edgeRoom, footAt, groundAt, lipAt, shoreAt, spotAt } from './land'
import { isTaken } from './plan'
import type { Pool } from './terrain'

/** Rocks in the sea: `x` from the road, half their width, and height. */
export const STACKS = [
  { s: 318, x: -104, wide: 8, high: 19 },
  { s: 336, x: -128, wide: 5, high: 11 },
  { s: 455, x: -96, wide: 5.5, high: 9 },
  { s: 668, x: -132, wide: 6, high: 14 },
  { s: 792, x: -98, wide: 7.5, high: 16 },
  { s: 812, x: -76, wide: 4, high: 7 },
  { s: 1022, x: -150, wide: 6, high: 12 },
  { s: 1306, x: -92, wide: 8.5, high: 21 },
  { s: 1332, x: -118, wide: 6.5, high: 14 },
  { s: 1352, x: -84, wide: 3.6, high: 6 },
  { s: 1478, x: -106, wide: 6, high: 13 },
] as const
/** A natural arch stands in the sea before the village. */
export const ARCH = { s: 640, x: -104, wide: 13, high: 17 }

interface Shape {
  position: Vector3[]
  faces: number[]
}

/** A boulder about 2 m wide: a ball with lumps, cut off by a few flat planes. */
function boulder(seed: number, detail: 1 | 2): Shape {
  const chance = random(seed)
  const ball = new IcosahedronGeometry(1, detail)
  ball.deleteAttribute('uv')
  ball.deleteAttribute('normal')
  const source = mergeVertices(ball)
  const planes = Array.from({ length: 6 }, () => ({
    normal: new Vector3(chance() - 0.5, chance() - 0.35, chance() - 0.5).normalize(),
    at: between(chance, 0.55, 0.85),
  }))
  const attribute = source.getAttribute('position')
  const position = Array.from({ length: attribute.count }, (_, i) => {
    const point = new Vector3().fromBufferAttribute(attribute, i)
    point.multiplyScalar(1 + 0.26 * noise3(point.x * 1.6 + seed, point.y * 1.6, point.z * 1.6))
    for (const { normal, at } of planes) {
      const over = point.dot(normal) - at
      if (over > 0) point.addScaledVector(normal, -over * 0.9)
    }
    return point
  })
  const faces = Array.from(source.index!.array)
  ball.dispose()
  source.dispose()
  return { position, faces }
}

/** A pillar of rock with ledges, a bit undercut by the waves. */
function stack(pool: Pool, spot: (typeof STACKS)[number], seed: number) {
  const { s, x, wide, high } = spot
  const SIDES = 14
  const RINGS = 13
  const points: Vector3[] = []
  const faces: number[] = []
  for (let ring = 0; ring <= RINGS; ring++) {
    const t = ring / RINGS
    const y = -1.5 + (high + 1.5) * Math.min(1, t * 1.09)
    const layer = noise(y * 0.5 + seed, 21.3)
    const profile = t > 0.97 ? 0 : 1.08 - 0.42 * t ** 1.5 + (layer > 0 ? 0.09 : -0.05)
    const waist = 1 - 0.16 * Math.exp(-((y - 1.4) ** 2) / 2)
    for (let i = 0; i < SIDES; i++) {
      const angle = (i / SIDES) * Math.PI * 2
      const lump =
        1 +
        0.3 * noise3(Math.cos(angle) * 1.4 + seed * 3, y * 0.11, Math.sin(angle) * 1.4) +
        0.14 * noise3(Math.cos(angle) * 3.4, y * 0.42 + seed, Math.sin(angle) * 3.4)
      const radius = wide * profile * waist * lump
      const lean = t * t * wide * 0.22
      points.push(
        spotAt(s, x, y + (t > 0.9 ? noise(i * 0.7, seed) * 0.8 : 0)).add(
          new Vector3(Math.cos(angle) * radius + lean, 0, Math.sin(angle) * radius * 1.25),
        ),
      )
      if (ring) {
        const a = (ring - 1) * SIDES + i
        const b = (ring - 1) * SIDES + ((i + 1) % SIDES)
        faces.push(a, a + SIDES, b, b, a + SIDES, b + SIDES)
      }
    }
  }
  pool.addRock(points, faces, s, x, 1, true)
}

function arch(pool: Pool) {
  const { s, x, wide, high } = ARCH
  const SIDES = 12
  const RINGS = 22
  const points: Vector3[] = []
  const faces: number[] = []
  const middle = spotAt(s, x, 0)
  for (let ring = 0; ring <= RINGS; ring++) {
    const t = ring / RINGS
    const angle = Math.PI * (1.12 * t - 0.06)
    // From one foot over the top to the other; the seaward foot is slimmer
    const centre = new Vector3(0, Math.sin(angle) * (high - 4) - 0.5, -Math.cos(angle) * wide)
    const out = new Vector3(0, Math.sin(angle), -Math.cos(angle))
    const thick = 3.1 + 4.6 * Math.abs(Math.cos(angle)) ** 2.2 * (1.15 - 0.4 * t)
    for (let i = 0; i < SIDES; i++) {
      const turn = (i / SIDES) * Math.PI * 2
      const lump =
        1 + 0.34 * noise(turn * 1.1 + ring * 0.33, 7) + 0.14 * noise(turn * 3, ring * 0.9 + 40)
      const point = centre
        .clone()
        .addScaledVector(out, Math.cos(turn) * thick * lump)
        .add(new Vector3(Math.sin(turn) * thick * 1.15 * lump, 0, 0))
      // A flat top where grass grows
      point.y = Math.min(point.y, high + noise(ring * 0.6, i) * 0.7)
      points.push(point.applyAxisAngle(new Vector3(0, 1, 0), 0.55).add(middle))
      if (ring) {
        const a = (ring - 1) * SIDES + i
        const b = (ring - 1) * SIDES + ((i + 1) % SIDES)
        faces.push(a, b, a + SIDES, b, b + SIDES, a + SIDES)
      }
    }
  }
  pool.addRock(points, faces, s, x, 1, true)
}

/** Boulders on the beach and in the hills, stones beside the road and rocks in the sea. */
export function addRocks(pool: Pool, density: number) {
  const chance = random(61)
  const large = [1, 2, 3, 4].map((seed) => boulder(seed, 2))
  const small = [5, 6, 7, 8].map((seed) => boulder(seed, 1))
  const matrix = new Matrix4()
  const turn = new Quaternion()
  const size = new Vector3()
  const axis = new Vector3()
  const put = (s: number, x: number, radius: number, sink = 0.3, bare = 1.6) => {
    const shape = (radius > 2 ? large : small)[Math.floor(chance() * 4)]!
    axis.set(chance() - 0.5, 2, chance() - 0.5).normalize()
    turn.setFromAxisAngle(axis, chance() * 6.28)
    size.set(between(chance, 0.8, 1.3), between(chance, 0.6, 1), between(chance, 0.8, 1.3))
    const at = spotAt(s, x, groundAt(s, x) + radius * (0.5 - sink))
    matrix.compose(at, turn, size.multiplyScalar(radius))
    const points = shape.position.map((point) => point.clone().applyMatrix4(matrix))
    pool.addRock(points, shape.faces, s, x, bare)
  }
  STACKS.forEach((spot, i) => stack(pool, spot, i * 1.7 + 2))
  arch(pool)

  // Fallen from the cliff
  for (let s = -300; s < 1590; s += between(chance, 2, 9) / density) {
    const foot = footAt(s)
    const shore = shoreAt(s)
    const x = chance() < 0.55 ? foot - chance() * 3 : shore + between(chance, -7, 3)
    put(s, x, between(chance, 0.5, 1) * (chance() < 0.25 ? 2.8 : 1.2))
  }
  // Out of the hillside
  for (let i = 0; i < 90 * density; i++) {
    const s = between(chance, -300, 1590)
    const x = between(chance, 13, 58)
    if ((s > 85 && s < 335) || (s > 555 && s < 900) || isTaken(s, x, 2)) continue
    put(s, x, between(chance, 0.4, 1) * (chance() < 0.3 ? 2.6 : 1), 0.45, 1)
  }
  // Beside the road, and at the foot of the rock cuts
  for (let s = -230; s < 1588; s += between(chance, 2, 9) / density) {
    const side = chance() < 0.5 ? -1 : 1
    const x = side * between(chance, 9.6, 12.6)
    if (side < 0 && (x < lipAt(s) || isTaken(s, x, 0))) continue
    put(s, x, between(chance, 0.12, 0.5), 0.2)
  }
  // On the edge of the cliff
  for (let s = -300; s < 1590; s += between(chance, 5, 16)) {
    if (edgeRoom(s) < 1 || isTaken(s, lipAt(s), 1)) continue
    put(s, lipAt(s) + between(chance, -0.5, 1.8), between(chance, 0.4, 1.3), 0.4, 1)
  }
}
