import { MathUtils, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { skin } from '../../kit/geometry'
import type { Point } from '../../kit/geometry'
import { DRIVER, STEERING, ball, cabinLight } from './cockpit'
import { tint } from './materials'
import type { Materials } from './materials'
import { bar, round, vec } from './shapes'
import type { Parts } from './shapes'
import { moulding, oval, stations, sweep, trimmed } from './surface'
import type { Spot, Station } from './surface'

/** The driver: open helmet and goggles, flying jacket, gloves, and a scarf in the wind. */

const JACKET = '#5a3420'
const HEAD = vec(DRIVER, 1.05, 0.415)
const HELMET = 0.121

/** Ovals of given width and depth from the seat up to the neck. */
function torso(): BufferGeometry {
  const rings = [
    [0.4, 0.45, 0.33, 0.24],
    [0.5, 0.45, 0.32, 0.23],
    [0.62, 0.445, 0.34, 0.235],
    [0.74, 0.44, 0.385, 0.24],
    [0.82, 0.44, 0.41, 0.225],
    [0.87, 0.44, 0.38, 0.195],
    [0.905, 0.437, 0.27, 0.165],
    [0.93, 0.432, 0.16, 0.135],
  ] as const
  const path = rings.map(([y, z]): Station => ({
    at: vec(DRIVER, y, z),
    side: vec(1, 0, 0),
    up: vec(0, 0, 1),
  }))
  const geometry = sweep(path, oval(1, 1, 18), { closed: true })
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const [, z, wide, deep] = rings[Math.floor(i / 18)]!
    position.setX(i, DRIVER + (position.getX(i) - DRIVER) * wide)
    position.setZ(i, z + (position.getZ(i) - z) * deep)
  }
  geometry.computeVertexNormals()
  return geometry
}

export function buildDriver(
  parts: Parts,
  { cloth, lacquer, coat, gloss, chrome, scarf }: Materials,
) {
  const light = (at: Vector3) => 0.3 + 0.7 * cabinLight(at)
  parts.add(cloth, tint(torso(), JACKET, light))
  const { at: hub, axis, r } = STEERING
  const upwards = vec(0, axis.z, -axis.y)
  for (const side of [-1, 1]) {
    const angle = 0.32
    const hand = hub
      .clone()
      .add(vec(side * Math.cos(angle) * r, 0, 0))
      .addScaledVector(upwards, Math.sin(angle) * r)
      .addScaledVector(axis, 0.012)
    const from = (x: number, y: number, z: number): Point => [DRIVER + side * x, y, z]
    const wrist: Point = [hand.x + side * 0.008, hand.y - 0.012, hand.z + 0.055]
    const arm = bar(
      [
        from(0.15, 0.845, 0.44),
        from(0.205, 0.79, 0.42),
        from(0.25, 0.655, 0.27),
        from(0.225, 0.69, 0.15),
        wrist,
      ],
      0.1,
      0.1,
      { steps: 10, sides: 8, size: (t) => 1.12 - 0.5 * t },
    )
    parts.add(cloth, tint(arm, JACKET, light))
    // A glove around the rim
    const glove = ball(vec(0, 0, 0), 1, 10).scale(0.036, 0.04, 0.045)
    parts.add(cloth, tint(glove.translate(hand.x, hand.y, hand.z + 0.008), '#c08a4e'))
    const cuff = bar([wrist, [hand.x, hand.y, hand.z + 0.03]], 0.064, 0.064, {
      steps: 1,
      sides: 10,
    })
    parts.add(cloth, tint(cuff, '#a87440'))
    const leg = bar(
      [from(0.08, 0.44, 0.42), from(0.1, 0.5, 0.16), from(0.1, 0.5, -0.04), from(0.1, 0.36, -0.3)],
      0.15,
      0.14,
      {
        steps: 7,
        sides: 8,
        size: (t) => 1.05 - 0.35 * t,
      },
    )
    parts.add(
      cloth,
      tint(leg, '#2f3646', (at) => 0.7 * cabinLight(at)),
    )
  }

  // Sheepskin collar, neck and face
  const collar = Array.from({ length: 16 }, (_, i): Station => {
    const angle = (i / 16) * Math.PI * 2
    const out = vec(Math.sin(angle), 0.25, Math.cos(angle)).normalize()
    return {
      at: vec(
        DRIVER + Math.sin(angle) * 0.083,
        0.915 + 0.014 * Math.cos(angle),
        0.436 + Math.cos(angle) * 0.073,
      ),
      side: vec(0, 1, 0),
      up: out,
    }
  })
  parts.add(
    cloth,
    tint(sweep(collar, oval(0.066, 0.045, 8), { closed: true, loop: true }), '#e6d8bd'),
  )
  const face = ball(vec(0, 0, 0), 1, 16).scale(0.088, 0.115, 0.102)
  parts.add(cloth, tint(face.translate(HEAD.x, HEAD.y - 0.022, HEAD.z - 0.006), '#d29a75'))
  parts.add(cloth, tint(ball(vec(HEAD.x, HEAD.y - 0.035, HEAD.z - 0.112), 0.015, 8), '#cf9470'))

  // An open helmet: a ball with the face cut out
  const shell = (u: number, v: number, lift = 0): Spot => {
    const [a, b] = [u * Math.PI * 2, v * Math.PI]
    const normal = vec(Math.sin(b) * Math.sin(a), Math.cos(b), Math.sin(b) * Math.cos(a))
    const size = HELMET + lift
    return {
      at: HEAD.clone().add(vec(normal.x * size * 0.95, normal.y * size, normal.z * size * 1.06)),
      normal,
    }
  }
  const steps = (count: number, to = 1) =>
    Array.from({ length: count + 1 }, (_, i) => (i / count) * to)
  const keep = ({ x, y, z }: Vector3) => {
    const brow = HEAD.y + 0.028 - 0.3 * Math.max(0, z - HEAD.z + 0.05)
    const front = Math.max(y - brow, z - HEAD.z + 0.02 + Math.abs(x - HEAD.x) * 0.1)
    return Math.min(front, y - HEAD.y + 0.078)
  }
  parts.add(
    lacquer,
    tint(
      trimmed((u, v) => shell(u, v), steps(24), steps(12, 0.8), keep),
      '#f1ead9',
    ),
  )
  // Its stripe has the colour of the car
  const arc = (from: number, to: number, lift: number) =>
    Array.from({ length: 17 }, (_, i) => {
      const angle = MathUtils.lerp(from, to, i / 16)
      const normal = vec(0, Math.cos(angle), Math.sin(angle))
      const size = HELMET + lift
      return { at: HEAD.clone().add(vec(0, normal.y * size, normal.z * size * 1.06)), normal }
    })
  parts.add(coat, sweep(stations(arc(-1.3, 2.15, 0)), moulding(0.036, 0.0022, 4)))

  // Goggles, pushed over the eyes, and their strap
  const strap = Array.from({ length: 28 }, (_, i) => {
    const angle = (i / 28) * Math.PI * 2
    const tilt = 0.012 - 0.014 * Math.cos(angle)
    const ring = Math.sqrt(HELMET ** 2 - tilt ** 2) + 0.0015
    return {
      at: HEAD.clone().add(vec(Math.sin(angle) * ring * 0.95, tilt, Math.cos(angle) * ring * 1.06)),
      normal: vec(Math.sin(angle), 0, Math.cos(angle)),
    }
  })
  parts.add(
    cloth,
    tint(sweep(stations(strap, true), moulding(0.022, 0.003, 3), { loop: true }), '#2b1a10'),
  )
  for (const side of [-1, 1]) {
    const eye = vec(HEAD.x + side * 0.036, HEAD.y - 0.002, HEAD.z - 0.118)
    const look = vec(side * 0.25, 0, -1)
    parts.add(
      chrome,
      round(
        [
          [0.027, 0.006],
          [0.031, 0.01],
          [0.034, 0.004],
          [0.034, -0.02],
        ],
        eye,
        look,
        14,
      ),
    )
    parts.add(
      gloss,
      round(
        [
          [0, 0.01],
          [0.016, 0.0085],
          [0.028, 0.004],
        ],
        eye,
        look,
        14,
      ),
    )
  }

  // The scarf: a loose ring and an end that flies back over the seat
  const ring = Array.from({ length: 18 }, (_, i): Station => {
    const angle = (i / 18) * Math.PI * 2
    const up = vec(Math.sin(angle), 0, Math.cos(angle))
    return {
      at: vec(
        DRIVER + up.x * 0.07,
        0.945 + 0.01 * Math.sin(angle * 3) + 0.012 * up.z,
        0.432 + up.z * 0.064,
      ),
      side: vec(0, 1, 0),
      up,
    }
  })
  const knot = sweep(ring, oval(0.05, 0.034, 8), { closed: true, loop: true })
  parts.add(scarf, knot)
  const tails = [0.03, -0.05].map((x, k) => {
    const length = k ? 0.3 : 0.4
    const rows = Array.from({ length: 15 }, (_, i) => {
      const t = i / 14
      return Array.from({ length: 5 }, (_, j) => {
        const wide = (j / 4 - 0.5) * (0.055 + 0.05 * t)
        const wave = Math.sin(t * 8 + k * 2 + j * 0.35) * 0.018 * t
        return vec(
          DRIVER + x + wide + 0.02 * t * (k ? -2 : 1) + wave * 0.4,
          0.955 + 0.028 * Math.sin(t * Math.PI) - 0.05 * t * t + wave + 0.006 * Math.cos(j * 2.4),
          0.495 + length * t,
        )
      })
    })
    return skin(rows)
  })
  parts.add(scarf, ...tails)
}
