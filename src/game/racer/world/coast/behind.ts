import { Color, Mesh, Vector3 } from 'three'
import type { Material } from 'three'
import { matrixAt, pointAt, RAIL_X, ROAD_HALF } from '../../track'
import { between, random, Sketch } from './kit'
import { MOUTH } from './land'
import type { Lights } from './props'
import { box, paint } from './shapes'

const at = (x: number, y: number, z: number) => new Vector3(x, y, z)

/** The mouth of a tunnel in the hill behind the start: a stone front, painted darkness and lamps. */
export function sketchMouth(sketch: Sketch, lights: Lights) {
  const chance = random(29)
  // Its +z looks at the start line
  matrixAt(MOUTH, 0, 0, Math.PI, sketch.matrix)
  const [half, spring, high] = [8.9, 3.4, 7.8]
  const ring = (t: number, wider: number, z: number) =>
    at(
      Math.cos(t * Math.PI) * (half + wider),
      spring + Math.sin(t * Math.PI) * (high - spring + wider),
      z,
    )
  const shade = (color: string) => new Color(color).multiplyScalar(between(chance, 0.78, 1.1))
  const [dusk, dark] = [paint('#4d3b2c'), paint('#0c0908')]
  const middle = at(0, spring, 0)
  const STONES = 26
  for (let i = 0; i < STONES; i++) {
    const [t, u] = [i / STONES, (i + 1) / STONES]
    sketch.quad([middle, ring(t, 0, 0), ring(u, 0, 0), ring(u, 0, 0)], [dark, dusk, dusk, dusk])
    const stones = [ring(t, 0, 0.35), ring(t, 1.1, 0.35), ring(u, 1.1, 0.35), ring(u, 0, 0.35)]
    sketch.quad(stones, shade('#d9c4a3'))
    // From the arch to the top of the wall
    const [a, b] = [ring(t, 1.1, 0), ring(u, 1.1, 0)]
    sketch.quad([a, a.clone().setY(10.6), b.clone().setY(10.6), b], shade('#b89f82'))
  }
  sketch.quad(
    [at(-half, -0.3, 0), at(half, -0.3, 0), at(half, spring, 0), at(-half, spring, 0)],
    [dusk, dusk, dark, dark],
  )
  for (const side of [-1, 1]) {
    box(sketch, [side * (half + 0.55), -1, 0.1], [1.1, spring + 1, 0.5], paint('#cbb593'))
    box(sketch, [side * 12.4, -1, -0.4], [5, 11.6, 0.8], paint('#b89f82'))
    lights.add(at(side * (half + 0.6), 5.4, 0.8).applyMatrix4(sketch.matrix), 0.22)
  }
  box(sketch, [0, 10.5, 0], [30, 0.7, 1.3], paint('#d9c4a3'))
  // Lamps that lead into the hill, smaller and smaller
  for (const [y, size] of [
    [6.7, 0.24],
    [5.4, 0.14],
    [4.7, 0.09],
    [4.3, 0.06],
  ] as const)
    lights.add(at(0, y, 0.4).applyMatrix4(sketch.matrix), size)
}

/** How far from the middle each colour of the road begins, from left to right. */
const STRIPES = [
  [-9.2, '#a08c70'],
  [-ROAD_HALF, '#403e3c'],
  [-5.94, '#cfccc4'],
  [-5.76, '#403e3c'],
  [5.76, '#cfccc4'],
  [5.94, '#403e3c'],
  [ROAD_HALF, '#a08c70'],
  [9.2, ''],
] as const

/**
 * The road between the tunnel and the start, for the garage only: the real one is hidden once the
 * player is 45 m past it (`Stretches`), but there the camera looks back.
 */
export function createRoadBehind(material: Material): Mesh {
  const sketch = new Sketch()
  const [from, to, step] = [MOUTH - 1, -7, 5]
  // Just below the real road, which covers it wherever both are drawn
  const strip = (
    s: number,
    end: number,
    [a, b]: readonly [number, number],
    y: number,
    hue: string,
  ) =>
    sketch.quad(
      [pointAt(s, a, y), pointAt(s, b, y), pointAt(end, b, y), pointAt(end, a, y)],
      paint(hue),
    )
  for (let s = from; s < to; s += step) {
    const end = Math.min(to, s + step)
    for (let i = 0; i < STRIPES.length - 1; i++)
      strip(s, end, [STRIPES[i]![0], STRIPES[i + 1]![0]], -0.05, STRIPES[i]![1])
    // The rail on the side of the sea, seen from the road
    const [low, high] = [0.5, 0.82]
    sketch.quad(
      [
        pointAt(s, -RAIL_X, low),
        pointAt(end, -RAIL_X, low),
        pointAt(end, -RAIL_X, high),
        pointAt(s, -RAIL_X, high),
      ],
      paint('#9a9ba0'),
    )
  }
  for (let s = from; s < to - 4; s += 12)
    for (const x of [-1.95, 1.95]) strip(s, s + 4, [x - 0.08, x + 0.08], -0.03, '#cfccc4')
  const mesh = new Mesh(sketch.geometry(), material)
  mesh.receiveShadow = true
  return mesh
}
