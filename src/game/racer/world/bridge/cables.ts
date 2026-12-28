import { BufferAttribute, Mesh, Vector3 } from 'three'
import type { BufferGeometry, MeshStandardMaterial } from 'three'
import { landAt, pointAt, roadHeight } from '../../track'
import { dressed, Faces, joined, lay } from './build'
import type { Finish } from './build'
import type { Glows } from './glow'
import { Ropes } from './lines'
import { ANCHORS, CABLE_X, cableAt, DECK_X, hangerStations, TOWERS, VERMILION } from './plan'

/** A round bar along the road that never gets thinner than a pixel (`thin` in matter.ts). */
export function bar(
  /** Middle of the bar at `s`: x and height. */
  path: (s: number) => readonly [x: number, y: number],
  [from, to, step]: readonly [from: number, to: number, step: number],
  radius: number,
  finish: Finish,
  { sides = 6, level = false } = {},
): BufferGeometry {
  const faces = new Faces()
  const middles: number[] = []
  const normals = Array.from({ length: sides + 1 }, (_, i) => {
    const angle = ((i + 0.5) / sides) * Math.PI * 2
    return new Vector3(Math.cos(angle), Math.sin(angle), 0)
  })
  const count = Math.ceil((to - from) / step)
  for (let k = 0; k < count; k++) {
    const ends = [k, k + 1].map((i) => {
      const at = Math.min(to, from + i * step)
      return new Vector3(...path(at), from - at)
    })
    const [near, far] = [ends[0]!, ends[1]!]
    for (let i = 0; i < sides; i++) {
      const [n, m] = [normals[i]!, normals[i + 1]!]
      const corner = (middle: Vector3, normal: Vector3) =>
        middle.clone().addScaledVector(normal, radius)
      faces.quad(corner(near, m), corner(near, n), corner(far, n), corner(far, m), [m, n, n, m])
      for (const middle of [near, near, far, far]) middles.push(middle.x, middle.y, middle.z)
    }
  }
  const geometry = dressed(faces.build(), finish)
  const core = geometry.clone()
  core.setAttribute('position', new BufferAttribute(new Float32Array(middles), 3))
  lay(geometry, from, level)
  geometry.setAttribute('core', lay(core, from, level).getAttribute('position'))
  return geometry
}

/** Main cables, all their hangers, and the string of lights on top of them. */
export function createCables(thin: MeshStandardMaterial, glows: Glows): Mesh[] {
  const [first, last] = ANCHORS
  const base = roadHeight(first)
  const main = [-1, 1].map((side) =>
    bar(
      (s) => [side * CABLE_X, cableAt(s) - base] as const,
      [first - 1, last + 1, 6],
      0.44,
      { color: VERMILION, rough: 0.5 },
      { sides: 8, level: true },
    ),
  )
  // Down into the ground behind the pillars at both ends
  const down = [-1, 1].flatMap((side) =>
    ANCHORS.map((s, i) => {
      const [from, to] = i ? [s, s + 16] : [s - 16, s]
      const height = (at: number) =>
        13.4 - Math.abs(at - s) * 0.72 + roadHeight(s) - roadHeight(from)
      return bar(
        (at) => [side * CABLE_X, height(at)] as const,
        [from, to, 8],
        0.44,
        { color: VERMILION, rough: 0.5 },
        { sides: 8, level: true },
      )
    }),
  )

  const ropes = new Ropes()
  for (const s of hangerStations()) {
    for (const side of [-1, 1]) {
      const x = side * CABLE_X
      const top = cableAt(s)
      const foot = pointAt(s, x, -0.5)
      // Lit by the lamps down at the deck, dark against the sky higher up
      for (const shift of [-0.24, 0.24]) {
        const low = foot.clone().add({ x: 0, y: 0, z: shift })
        const bend = new Vector3(low.x, Math.min(foot.y + 16, foot.y + (top - foot.y) * 0.5), low.z)
        ropes.add(low, bend, 0.11, '#e8603a', '#4a1c24', 0.9)
        ropes.add(bend, new Vector3(low.x, top, low.z), 0.11, '#4a1c24', '#2c1524')
      }
      glows.add(landAt(s, x, top + 0.55), {
        color: '#ffd08a',
        strength: 2.4,
        size: 0.85,
        least: 2.6,
      })
      glows.add(landAt(s + 4, x, cableAt(s + 4) + 0.55), {
        color: '#ffd08a',
        strength: 2.1,
        size: 0.75,
        least: 2.2,
      })
    }
  }
  // Hand ropes over the cables, for the people who look after them
  for (let s = first; s < last; s += 8) {
    if (TOWERS.some((tower) => Math.abs(s + 4 - tower) < 5)) continue
    for (const side of [-1, 1])
      for (const off of [-0.4, 0.4]) {
        const x = side * CABLE_X + off
        ropes.add(
          landAt(s, x, cableAt(s) + 1.15),
          landAt(s + 8, x, cableAt(s + 8) + 1.15),
          0.035,
          '#5a2a2c',
        )
      }
  }
  return [new Mesh(joined([...main, ...down]), thin), ropes.build()]
}

/** Round rails along both edges of the deck. */
export function createRails(from: number, to: number, thin: MeshStandardMaterial): Mesh {
  const steel = { color: '#d9d4cf', rough: 0.3, grain: 'metal' } as const
  const red = { color: VERMILION, rough: 0.45 }
  const rails = [
    { x: 8.12, y: 1.12, radius: 0.085, finish: steel, sides: 8 },
    { x: 8.1, y: 0.82, radius: 0.055, finish: red, sides: 6 },
    { x: 8.1, y: 0.52, radius: 0.055, finish: red, sides: 6 },
    { x: DECK_X - 0.2, y: 1.52, radius: 0.06, finish: steel, sides: 6 },
  ]
  return new Mesh(
    joined(
      rails.flatMap(({ x, y, radius, finish, sides }) =>
        [-1, 1].map((side) => bar(() => [side * x, y], [from, to, 10], radius, finish, { sides })),
      ),
    ),
    thin,
  )
}
