import { Color, Matrix4, SphereGeometry, Vector3 } from 'three'
import { headingAt } from '../../track'
import { between, random, Sketch } from './kit'
import { groundAt, shoreAt, spotAt, standAt } from './land'
import { LIGHTHOUSE, PIER } from './plan'
import { archway, box, paint, post } from './shapes'

const at = (x: number, y: number, z: number) => new Vector3(x, y, z)

/** Puts the next shapes on the water; `yaw` 0 looks along the road. */
const afloat = (sketch: Sketch, s: number, x: number, yaw: number, size = 1) => {
  sketch.matrix.makeRotationY(headingAt(s) + yaw).setPosition(spotAt(s, x, 0.1))
  sketch.matrix.multiply(new Matrix4().makeScale(size, size, size))
}

/** A hull `length` metres long with its bow towards -z, painted in two colours. */
function hull(sketch: Sketch, length: number, beam: number, side: number, colors: [Color, Color]) {
  const RINGS = 9
  const rows: number[][] = []
  const deck: Vector3[][] = []
  for (let i = 0; i <= RINGS; i++) {
    const t = i / RINGS
    const z = (t - 0.5) * length
    const half = (beam / 2) * Math.sin(Math.PI * (0.02 + 0.62 * t)) ** 0.75
    const sheer = side * (1 + 0.42 * (1 - t) ** 2)
    const row: number[] = []
    for (const way of [-1, 1]) {
      const normal = at(way, 0.15, -0.35 * (1 - t)).normalize()
      const line = [
        at(way * half * 0.35, -0.4, z),
        at(way * half * 0.86, sheer * 0.45, z),
        at(way * half, sheer, z),
      ]
      line.forEach((point, k) => row.push(sketch.point(point, normal, colors[k ? 0 : 1], 0, 0.55)))
    }
    deck.push([at(-half * 0.96, sheer - 0.1, z), at(half * 0.96, sheer - 0.1, z)])
    rows.push(row)
  }
  for (let i = 0; i < RINGS; i++) {
    const [a, b] = [rows[i]!, rows[i + 1]!]
    for (const k of [0, 1]) {
      sketch.face(a[k]!, b[k]!, a[k + 1]!)
      sketch.face(a[k + 1]!, b[k]!, b[k + 1]!)
      sketch.face(a[k + 3]!, a[k + 4]!, b[k + 3]!)
      sketch.face(a[k + 4]!, b[k + 4]!, b[k + 3]!)
    }
    const [p, q] = [deck[i]!, deck[i + 1]!]
    sketch.quad([q[0]!, q[1]!, p[1]!, p[0]!], paint('#b98a58'), 0, 0.2)
  }
  const end = deck[RINGS]!
  sketch.quad(
    [end[0]!.clone().setY(-0.4), end[1]!.clone().setY(-0.4), end[1]!, end[0]!],
    colors[0],
    0,
    0.4,
  )
}

/** A sail bulging to one side: rows of points between its mast edge and its free edge. */
function sail(sketch: Sketch, tack: Vector3, head: Vector3, clew: Vector3, belly: number) {
  const N = 6
  const white = new Color()
  const rows = Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N
    const luff = tack.clone().lerp(head, t)
    const leech = clew.clone().lerp(head, t)
    return Array.from({ length: 5 }, (_, j) => {
      const u = j / 4
      const point = luff.clone().lerp(leech, u)
      point.x += belly * Math.sin(Math.PI * u) * (1 - t * 0.7)
      white.set(j % 2 ? '#fff3df' : '#ffe9cb')
      return sketch.point(point, at(0.9, 0.1, 0.4).normalize(), white, 0.32, 0)
    })
  })
  for (let i = 0; i < N; i++)
    for (let j = 0; j < 4; j++) {
      const [a, b, c, d] = [rows[i]![j]!, rows[i]![j + 1]!, rows[i + 1]![j]!, rows[i + 1]![j + 1]!]
      // Seen from both sides
      sketch.face(a, b, c)
      sketch.face(b, d, c)
      sketch.face(a, c, b)
      sketch.face(b, c, d)
    }
}

function yacht(sketch: Sketch, color: Color) {
  hull(sketch, 11, 3.3, 1.05, [color, paint('#7a2e24')])
  box(sketch, [0, 1, 0.8], [1.7, 0.75, 3.6], paint('#fbf3e4'), 0, 0.5)
  box(sketch, [0, 1.22, 0.8], [1.76, 0.3, 3], paint('#26323c'), 0, 1)
  post(sketch, [0, 1, -0.9], 0.09, 14, paint('#e9e2d4'), 0.05, 5)
  post(sketch, [0, 2.2, -0.9], 0.05, 0.1, paint('#e9e2d4'), 0.05, 4)
  sail(sketch, at(0, 2.3, -0.8), at(0, 14.6, -0.8), at(0.9, 2.3, 4.6), 0.8)
  sail(sketch, at(0, 1.7, -5.2), at(0, 12.4, -1), at(0.8, 1.9, -0.5), 0.75)
}

function fishingBoat(sketch: Sketch, color: Color, cabin: boolean) {
  hull(sketch, cabin ? 7.5 : 4.6, cabin ? 2.6 : 1.7, cabin ? 0.95 : 0.6, [color, paint('#e9dcc4')])
  if (!cabin) {
    for (const z of [-0.6, 0.7]) box(sketch, [0, 0.5, z], [1.4, 0.08, 0.3], paint('#8a5f3c'))
    return
  }
  box(sketch, [0, 0.85, -0.4], [1.5, 1.5, 1.8], paint('#fbf1de'))
  box(sketch, [0, 1.55, -0.4], [1.56, 0.5, 1.86], paint('#2b3a46'), 0.05, 1)
  box(sketch, [0, 2.35, -0.3], [1.8, 0.12, 2.3], paint('#d8683a'))
  post(sketch, [0, 2.4, 0.5], 0.05, 2.4, paint('#6a4a34'), 0.03, 4)
}

function pier(sketch: Sketch, sketchLights: (place: Vector3, size: number) => void) {
  const { s, length } = PIER
  const start = shoreAt(s) + 12
  // Runs out to sea: its -z is away from the land
  sketch.matrix.makeRotationY(headingAt(s) + Math.PI / 2).setPosition(spotAt(s, start, 0))
  const chance = random(3)
  const wood = new Color()
  for (let z = 0; z < length; z += 0.62) {
    wood.set('#9a7452').multiplyScalar(between(chance, 0.72, 1.18))
    box(sketch, [between(chance, -0.06, 0.06), 1.75, -z], [3.2, 0.1, 0.55], wood)
  }
  for (let z = 0; z <= length; z += 6)
    for (const x of [-1.45, 1.45]) {
      post(sketch, [x, -1.5, -z], 0.17, 4.2, paint('#5f4634'), 0.14, 6)
      if (z + 6 <= length) box(sketch, [x, 2.55, -z - 3], [0.08, 0.1, 6], paint('#75563c'))
    }
  // A small house for the fishermen at the end
  box(sketch, [0, 1.6, -length - 3.5], [7.6, 0.25, 8], paint('#8d6a4b'))
  for (const x of [-3.2, 3.2])
    for (const z of [0.2, 7])
      post(sketch, [x, -1.5, -length - z], 0.2, 3.3, paint('#5f4634'), 0.2, 6)
  box(sketch, [0, 1.85, -length - 4], [4.2, 2.6, 4.4], paint('#d9e4dc'))
  const [r, eave, ridge] = [paint('#a84a32'), 4.35, 5.7]
  const z0 = -length - 6.6
  const z1 = -length - 1.4
  sketch.quad(
    [at(-2.5, eave, z1), at(0, ridge, z1), at(0, ridge, z0), at(-2.5, eave, z0)].reverse(),
    r,
  )
  sketch.quad([at(0, ridge, z1), at(2.5, eave, z1), at(2.5, eave, z0), at(0, ridge, z0)], r)
  sketch.quad(
    [
      at(-2.1, 4.4, z1 - 0.4),
      at(2.1, 4.4, z1 - 0.4),
      at(0, ridge, z1 - 0.4),
      at(0, ridge, z1 - 0.4),
    ],
    paint('#d9e4dc'),
  )
  archway(sketch, [0, 1.85, -length - 1.77], 1, 2.05, paint('#ffb45e'), 1.4)
  for (let z = 8; z < length; z += 16) {
    post(sketch, [1.45, 2.6, -z], 0.06, 1.9, paint('#3d322b'), 0.05, 5)
    sketchLights(at(1.45, 4.62, -z).applyMatrix4(sketch.matrix), 0.16)
  }
}

function lighthouse(sketch: Sketch, sketchLights: (place: Vector3, size: number) => void) {
  const { s, x } = LIGHTHOUSE
  standAt(s, x, -Math.PI / 2, 1, 0.4, sketch.matrix)
  const white = paint('#f8f1e4')
  const red = paint('#b8362a')
  post(sketch, [0, -2, 0], 5.4, 2.9, paint('#b9a68c'), 5, 16)
  const wide = (y: number) => 3.1 - 1.15 * (y / 24) ** 0.8
  for (const [from, to, color] of [
    [0.9, 8, white],
    [8, 13, red],
    [13, 18.5, white],
    [18.5, 23, red],
    [23, 24, white],
  ] as const)
    post(sketch, [0, from, 0], wide(from), to - from, color, wide(to), 18)
  for (let i = 0; i < 4; i++) {
    const y = 3.5 + i * 5
    archway(sketch, [0, y, wide(y - 0.5) + 0.04], 0.7, 1.4, paint('#ffb45e'), 0.8)
  }
  // Gallery with a railing, lantern and dome
  post(sketch, [0, 23.6, 0], 2, 0.9, white, 3, 18)
  post(sketch, [0, 24.5, 0], 3.05, 0.2, paint('#3a3532'), 3.05, 18)
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2
    const [px, pz] = [Math.cos(angle) * 2.9, Math.sin(angle) * 2.9]
    post(sketch, [px, 24.7, pz], 0.04, 1, paint('#3a3532'), 0.04, 4)
  }
  post(sketch, [0, 25.62, 0], 2.95, 0.07, paint('#3a3532'), 2.95, 18)
  post(sketch, [0, 24.7, 0], 1.45, 2.7, paint('#ffd08a'), 1.45, 10, 2.6, 0.4)
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2
    post(
      sketch,
      [Math.cos(angle) * 1.5, 24.7, Math.sin(angle) * 1.5],
      0.06,
      2.7,
      paint('#8f2a20'),
      0.06,
      4,
    )
  }
  const cap = new SphereGeometry(1.8, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2)
  sketch.add(cap.scale(1, 0.85, 1).translate(0, 27.4, 0), red, 0, 0.5)
  post(sketch, [0, 28.8, 0], 0.18, 1.6, red, 0.04, 6)
  sketchLights(at(0, 26, 0).applyMatrix4(sketch.matrix), 1.5)
  // Keeper's house and a low wall
  const [tile, front] = [paint('#b5583a'), 3.03]
  box(sketch, [9, -2, 0], [9.5, 5.6, 6], white)
  sketch.quad([at(3.9, 3.5, 3.5), at(14.1, 3.5, 3.5), at(14.1, 5.4, 0), at(3.9, 5.4, 0)], tile)
  sketch.quad([at(14.1, 3.5, -3.5), at(3.9, 3.5, -3.5), at(3.9, 5.4, 0), at(14.1, 5.4, 0)], tile)
  for (const w of [4.25, 13.75]) {
    const z = w > 9 ? 3 : -3
    sketch.quad([at(w, 3.5, z), at(w, 3.5, -z), at(w, 5.3, 0), at(w, 5.3, 0)], white)
  }
  for (const wx of [6, 8, 12]) archway(sketch, [wx, 1.2, front], 0.95, 1.5, paint('#ffb45e'), 1.2)
  archway(sketch, [10, 0.1, front], 1.1, 2.3, paint('#2f6a78'))
  for (let i = 0; i < 26; i++) {
    const angle = (i / 26) * Math.PI * 2
    if (i % 13 === 3) continue
    const [px, pz] = [4 + Math.cos(angle) * 15, Math.sin(angle) * 11]
    const down = groundAt(s - px, x - pz) - sketch.matrix.elements[13]!
    post(sketch, [px, down - 0.3, pz], 0.32, 1.25, white, 0.26, 6)
  }
}

/** Pier, boats, yachts and the lighthouse. */
export function sketchHarbour(
  sketch: Sketch,
  sketchLights: (place: Vector3, size: number) => void,
) {
  pier(sketch, sketchLights)
  lighthouse(sketch, sketchLights)
  const end = shoreAt(PIER.s) + 12
  const boats = [
    [PIER.s - 6, end - 44, 0.3, '#2f7fa6', true],
    [PIER.s + 6, end - 58, 2.9, '#c9452f', true],
    [PIER.s - 7, end - 66, -0.2, '#e0a030', false],
    [PIER.s + 7, end - 36, 0.5, '#3f8f7a', false],
    [PIER.s + 17, end - 74, 1.2, '#f3ead8', true],
    [PIER.s - 30, end - 60, 0.9, '#3c6ea8', false],
    [PIER.s + 38, end - 52, 2.2, '#d8683a', false],
    [574, -84, 0.7, '#2f7fa6', true],
    [598, -98, 1.4, '#e0a030', false],
    [960, -96, 0.4, '#c9452f', true],
    [990, -84, 2.4, '#3f8f7a', false],
  ] as const
  for (const [s, x, yaw, color, cabin] of boats) {
    afloat(sketch, s, x, yaw)
    fishingBoat(sketch, paint(color), cabin)
  }
  const yachts = [
    [330, -245, 0.7, 1.1, '#f7f2e8'],
    [420, -360, 0.2, 1.3, '#f7f2e8'],
    [560, -205, 1, 1, '#24405c'],
    [690, -430, 0.5, 1.35, '#f7f2e8'],
    [840, -230, -0.3, 1.05, '#f7f2e8'],
    [905, -330, 0.9, 1.2, '#7a2430'],
    [1030, -480, 0.4, 1.4, '#f7f2e8'],
    [1290, -230, 0.6, 1.1, '#f7f2e8'],
    [1420, -310, 1.1, 1.25, '#24405c'],
    [1560, -250, 0.2, 1.15, '#f7f2e8'],
  ] as const
  for (const [s, x, yaw, size, color] of yachts) {
    afloat(sketch, s, x, yaw, size)
    yacht(sketch, paint(color))
  }
}
