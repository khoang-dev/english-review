import { Mesh, Vector3 } from 'three'
import type { BufferGeometry, MeshStandardMaterial } from 'three'
import { pointAt, ROAD_HALF, ZONES } from '../../track'
import { vault, WALL_X } from '../tunnel'
import { both, box, dressed, Faces, joined, lay, pillar, stepped, sweep } from './build'
import type { Outline } from './build'
import type { Glows } from './glow'
import { board, litSign, write } from './signs'

/** The gateways of the tunnel and the walls on the way from there to the bridge. */

const flood = (y: number) => Math.max(0, y) * 1.5
const STONE = { color: '#b7a490', rough: 0.85, grain: 'stone', flood } as const
const CONCRETE = { color: '#cbbfb0', rough: 0.75, grain: 'concrete', flood } as const
const AMBER = { color: '#ffb163', rough: 0.4, glow: 3.2 }

/** Opening of the tunnel, `wider` metres larger, from the ground on the right to the left. */
function opening(wider: number): Outline {
  const x = WALL_X + wider
  return [[x, -1.5], ...vault(-wider, 26), [-x, -1.5]]
}

/** A band between two outlines, or along one of them from `za` to `zb`. */
function ring(inner: Outline, outer: Outline, za: number, zb: number): BufferGeometry {
  const faces = new Faces()
  for (let i = 0; i + 1 < inner.length; i++) {
    const [a, b, c, d] = [outer[i]!, outer[i + 1]!, inner[i + 1]!, inner[i]!]
    faces.quad(
      new Vector3(d[0], d[1], zb),
      new Vector3(a[0], a[1], za),
      new Vector3(b[0], b[1], za),
      new Vector3(c[0], c[1], zb),
    )
  }
  return faces.build()
}

/** Wall, arch and pillars; its front looks towards +z. */
function gateway(): BufferGeometry[] {
  const wall = new Faces()
  const hole = opening(1)
  const top = 11.8
  for (let i = 0; i + 1 < hole.length; i++) {
    const [[ax, ay], [bx, by]] = [hole[i]!, hole[i + 1]!]
    if (ax - bx < 0.001) continue
    wall.quad(
      new Vector3(bx, by, 0.9),
      new Vector3(ax, ay, 0.9),
      new Vector3(ax, top, 0.9),
      new Vector3(bx, top, 0.9),
    )
  }
  const pylon = [
    dressed(pillar(stepped(3.6, 3.4, 0.3, 2), -2, 10.4), CONCRETE),
    dressed(pillar(stepped(4, 3.8, 0.3, 2), -2, 1.1), CONCRETE),
    dressed(pillar(stepped(3, 2.8, 0.25, 2), 10.4, 13.3), CONCRETE),
    dressed(pillar(stepped(2.2, 2, 0.25, 1), 13.3, 15), CONCRETE),
    dressed(box(0.24, 7.2, 0.1, 0, 2, 1.71), AMBER),
    dressed(box(0.24, 1.9, 0.1, 0, 10.9, 1.41), AMBER),
  ].map((part) => part.translate(12.4, 0, 0.9))
  return [
    dressed(wall.build(), STONE),
    ...both(box(5.6, top + 2, 1.6, 12.4, -2, 0.1)).map((part) => dressed(part, STONE)),
    dressed(ring(opening(0), opening(1), 1.5, 1.5), CONCRETE),
    dressed(ring(opening(0), opening(0), 1.5, 0), CONCRETE),
    dressed(ring(opening(1), opening(1), 0.8, 1.5), CONCRETE),
    dressed(box(21.4, 0.7, 2.2, 0, top - 0.35, 0.8), CONCRETE),
    dressed(box(13.2, 0.75, 1.7, 0, top + 0.35, 0.6), CONCRETE),
    dressed(box(8, 0.6, 1.3, 0, top + 1.1, 0.5), CONCRETE),
    ...pylon.flatMap(both),
    ...both(wing()).map((part) => dressed(part, STONE)),
    ...both(box(1.5, 0.6, 9, 8.1, -0.4, 4.5)).map((part) => dressed(part, CONCRETE)),
    // Ends of the plinth and the cornice inside
    ...both(box(0.55, 1.25, 0.12, 8.66, -0.2, 0.04)).map((part) => dressed(part, CONCRETE)),
    ...both(box(0.35, 0.25, 0.12, 8.66, 3.3, 0.04)).map((part) => dressed(part, CONCRETE)),
  ]
}

/** The wall that holds the hillside back, falling away from the gateway. */
function wing(): BufferGeometry {
  const faces = new Faces()
  const steps = 5
  for (let i = 0; i < steps; i++) {
    const at = (k: number, y: number, out = 0) =>
      new Vector3(13.6 + k * 2.1 + out, y, 0.4 + k * 5 - out * 0.4)
    // The top comes down in steps
    const high = 10.6 - i * 1.75
    faces.quad(at(i, -3), at(i + 1, -3), at(i + 1, high), at(i, high))
    faces.quad(at(i, high), at(i + 1, high), at(i + 1, high, 1.2), at(i, high, 1.2))
    faces.quad(
      at(i + 1, high - 1.75),
      at(i + 1, high - 1.75, 1.2),
      at(i + 1, high, 1.2),
      at(i + 1, high),
    )
  }
  return faces.build()
}

export function createPortals(matter: MeshStandardMaterial, glows: Glows): Mesh[] {
  const [from, to] = ZONES.tunnel
  const panel = dressed(box(11.6, 1.9, 0.3, 0, 8.95, 1.75), { color: '#1b2430', rough: 0.4 })
  const signals = both(
    joined([
      dressed(box(0.75, 1.9, 0.4, 10.1, 4.6, 1.8), { color: '#17181b', rough: 0.5 }),
      dressed(box(0.4, 0.4, 0.06, 10.1, 4.75, 2.02), { color: '#2dff9a', glow: 4 }),
      dressed(box(0.4, 0.4, 0.06, 10.1, 5.9, 2.02), { color: '#3a0d08', rough: 0.3 }),
      dressed(box(0.3, 0.3, 0.3, 6.1, 9.75, 1.9), { color: '#ffa63a', glow: 4 }),
    ]),
  )
  const front = new Mesh(
    joined([...gateway(), panel, ...signals].map((part) => lay(part, from, true))),
    matter,
  )
  front.castShadow = front.receiveShadow = true
  const back = new Mesh(
    joined(gateway().map((part) => lay(part.rotateY(Math.PI), to, true))),
    matter,
  )
  const sign = litSign(board(11.2, 1.55, 0, 9.9, from, 1.92), [1024, 142], 2.3, (ctx) => {
    ctx.fillStyle = '#0b2638'
    ctx.fillRect(0, 0, 1024, 142)
    ctx.strokeStyle = '#ffd9a0'
    ctx.lineWidth = 5
    ctx.strokeRect(9, 9, 1006, 124)
    write(ctx, 'TUNNEL', [370, 76], 104, 480, '#fff3dc')
    write(ctx, `${to - from} m`, [800, 76], 104, 320, '#ffc069')
  })
  for (const side of [-1, 1]) {
    const at = (x: number, y: number) => pointAt(from - 2.2, side * x, y)
    glows.add(at(10.1, 4.95), {
      color: '#2dff9a',
      strength: 0.7,
      size: 1.7,
      least: 3,
      always: true,
    })
    glows.add(at(6.1, 9.9), {
      color: '#ffa63a',
      strength: 0.9,
      size: 1.8,
      blink: 1.6,
      always: true,
    })
    for (const y of [3.4, 6, 8.4])
      glows.add(at(12.4, y), { color: '#ffa64d', strength: 0.3, size: 3.4, always: true })
  }
  glows.add(pointAt(from - 2.4, 0, 9.9), {
    color: '#ffb870',
    strength: 0.16,
    size: 9,
    always: true,
  })
  return [front, back, sign]
}

/** Kerbs, low walls and the sign on the open stretch before the bridge. */
export function createApproach(matter: MeshStandardMaterial): Mesh[] {
  const [from, to] = [ZONES.tunnel[1], ZONES.bridge[0]]
  const length = to - from
  const kerb: Outline = [
    [ROAD_HALF, -0.2],
    [ROAD_HALF, 0.15],
    [7.7, 0.17],
    [7.75, 0.05],
    [8.35, 0.05],
  ]
  const wall: Outline = [
    [8.3, -0.2],
    [8.3, 0.85],
    [8.2, 0.87],
    [8.2, 1],
    [8.85, 1],
    [8.85, 0.87],
    [8.75, 0.85],
    [8.75, -0.6],
  ]
  const post = { color: '#5b616b', rough: 0.45, grain: 'metal' } as const
  const parts = [
    ...both(sweep(kerb, length, 4)).map((part) => dressed(part, CONCRETE)),
    ...both(sweep(wall, length, 4)).map((part) => dressed(part, STONE)),
    ...Array.from({ length: 8 }, (_, i) =>
      dressed(pillar(stepped(0.8, 0.8, 0.12), -0.3, 1.35).translate(8.52, 0, -i * 8), CONCRETE),
    ).flatMap(both),
  ].map((part) => lay(part, from))
  const at = 2060
  parts.push(
    ...[10.6, 15].map((x) => lay(dressed(box(0.2, 5.4, 0.2, x, -0.6, -0.15), post), at, true)),
    lay(dressed(box(6.7, 2.2, 0.12, 12.8, 2.75, -0.08), { color: '#20262e' }), at, true),
  )
  const sign = litSign(board(6.5, 2, 12.8, 3.85, at), [832, 256], 0.95, (ctx) => {
    ctx.fillStyle = '#0d4a7a'
    ctx.fillRect(0, 0, 832, 256)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 9
    ctx.beginPath()
    ctx.roundRect(14, 14, 804, 228, 22)
    ctx.stroke()
    // A little suspension bridge
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.moveTo(40, 176)
    ctx.lineTo(236, 176)
    ctx.moveTo(86, 70)
    ctx.lineTo(86, 200)
    ctx.moveTo(190, 70)
    ctx.lineTo(190, 200)
    ctx.moveTo(40, 160)
    ctx.quadraticCurveTo(74, 132, 86, 74)
    ctx.quadraticCurveTo(138, 240, 190, 74)
    ctx.quadraticCurveTo(202, 132, 236, 160)
    ctx.stroke()
    write(ctx, 'HARBOUR', [530, 86], 92, 520, '#ffffff')
    write(ctx, 'BRIDGE', [530, 178], 92, 520, '#ffffff')
  })
  return [new Mesh(joined(parts), matter), sign]
}
