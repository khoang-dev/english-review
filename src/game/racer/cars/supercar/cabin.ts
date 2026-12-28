import { CircleGeometry, SphereGeometry, Vector3 } from 'three'
import type { BufferAttribute, BufferGeometry, Material, MeshPhysicalMaterial } from 'three'
import type { Trims } from '../../kit/materials'
import { door, fender } from './body'
import { Flow, Hull } from './hull'
import type { Place } from './hull'
import { cabinLines } from './lines'
import { band, beam, fold, folded, plain, steps } from './shapes'
import type { Parts } from './shapes'

/** Glass, pillars, roof, the louvred engine cover and the mirrors. */

const cabin = new Hull(cabinLines)

const COLUMNS = [0, 1, 1.8, 2.4, 2.7, 2.95, 3.2, 3.45, 3.7, 3.95, 4.4, 4.9, 5.4, 6]
/** Edge between the pillars and what lies between them: windscreen, engine cover. */
const RAIL = 3.95
const RAIL_AT = COLUMNS.indexOf(RAIL)
/** Where the windscreen meets the roof, the roof the louvres, and the louvres the rear deck. */
const HEADER = -0.21
const ROOF_END = 0.6
const DECK = 1.72

/** Rows of the mesh along the front pillar. */
const PILLAR = [-0.92, -0.79, -0.7, -0.6, -0.5, -0.4, -0.3, HEADER] as const

const rows = (ts: number[], columns: number[]) => ts.map((t) => columns.map((v) => ({ t, v })))

/** Adds everything above the belt, and the mirrors in the second colour. */
export function buildCabin(
  parts: Parts,
  coat: MeshPhysicalMaterial,
  accent: MeshPhysicalMaterial,
  trims: Trims,
) {
  const sides = COLUMNS.slice(0, RAIL_AT + 1)
  parts.both(
    coat,
    cabin.sheet(rows([...PILLAR], sides)),
    cabin.sheet(rows(steps(HEADER, ROOF_END, 9), COLUMNS)),
    cabin.sheet(rows(steps(ROOF_END, DECK, 9), sides)),
    cabin.sheet(rows(steps(DECK, 2.04, 4), COLUMNS)),
  )
  buildGlass(parts, trims)
  buildEngineCover(parts, coat, trims)
  buildSeams(parts, trims)
  buildMirrors(parts, accent, trims)
}

function buildGlass(parts: Parts, trims: Trims) {
  const across = (from: number, count: number) => steps(from, 2 * cabin.middle - from, count)
  parts.add(
    trims.gloss,
    cabin.sheet(rows([...PILLAR.slice(0, -1), HEADER + 0.012], across(3.7, 16)), 0.0016),
  )
  parts.add(trims.glass, cabin.sheet(rows(steps(-0.92, HEADER - 0.01, 9), across(3.92, 16)), 0.003))

  // The side windows: a drop that ends in a point behind the door
  const low = new Flow([
    [-0.84, 0.768],
    [-0.5, 0.788],
    [0, 0.8],
    [0.35, 0.825],
    [0.62, 0.875],
    [0.8, 0.938],
  ])
  const high = new Flow([
    [-0.84, 0.776],
    [-0.5, 0.945],
    [-0.2, 1.046],
    [0.1, 1.064],
    [0.4, 1.043],
    [0.62, 1.005],
    [0.8, 0.95],
  ])
  const window = (from: number, to: number, margin: number, lift: number) =>
    cabin.sheet(
      steps(from, to, Math.round((to - from) * 14)).map((t) => {
        const bottom = cabin.level(t, low.at(t) - margin, 0, 3.4)
        const top = cabin.level(t, high.at(t) + margin, 0, 3.4)
        // Closer together near the roof, where the glass bends most
        return steps(0, 1, 5).map((at) => ({ t, v: top - (top - bottom) * (1 - at) ** 1.4 }))
      }),
      lift,
    )
  parts.both(trims.gloss, window(-0.85, 0.825, 0.013, 0.004))
  // Door window and quarter window, a black pillar between them
  parts.both(trims.glass, window(-0.79, 0.27, -0.002, 0.0065), window(0.315, 0.775, -0.002, 0.0065))
}

/** Slats over the engine between the two painted buttresses, and the dark below them. */
function buildEngineCover(parts: Parts, coat: Material, trims: Trims) {
  const across = COLUMNS.slice(RAIL_AT)
  const edges: { places: Place[]; towards: Vector3 }[] = [
    { places: across.map((v) => ({ t: ROOF_END, v })), towards: new Vector3(0, 0, 1) },
    {
      places: steps(ROOF_END, DECK, 9).map((t) => ({ t, v: RAIL })),
      towards: new Vector3(-1, 0, 0),
    },
    { places: across.map((v) => ({ t: DECK, v })), towards: new Vector3(0, 0, -1) },
  ]
  for (const { places, towards } of edges) {
    const edge = places.map((place) => cabin.on(place))
    const normals = places.map(({ t, v }) => cabin.normal(t, v))
    const open = (point: Vector3) => point.clone().add(towards)
    parts.both(towards.x ? trims.gloss : coat, fold(edge, normals, open, 0.006, 0.012))
    const inside = folded(edge, normals, open, 0.006, 0.012)
    const below = places.map((place) => cabin.on(place, -0.09))
    parts.both(trims.dark, plain([inside, below], [towards.x, 0, towards.z]))
  }
  const all = steps(RAIL, 2 * cabin.middle - RAIL, 8)
  parts.add(trims.dark, cabin.sheet(rows(steps(ROOF_END, DECK, 4), all), -0.085))

  const count = 6
  const pitch = (DECK - ROOF_END) / count
  const wide = steps(RAIL + 0.06, 2 * cabin.middle - RAIL - 0.06, 10)
  for (let i = 0; i < count; i++) {
    // Each slat rises to the surface at its rear edge, so the slots look backwards
    const from = ROOF_END + pitch * i + 0.02
    const to = from + pitch * 0.83
    const line = (t: number, lift: number) => wide.map((v) => cabin.on({ t, v }, lift))
    const slat = [line(from, -0.05), line((from + to) / 2, -0.021), line(to - 0.01, -0.003)]
    parts.add(
      trims.gloss,
      plain([...slat, line(to, -0.0055)], [0, 1, 0]),
      plain([line(to, -0.0055), line(to, -0.017)], [0, 0, 1]),
    )
    parts.add(trims.dark, plain([line(to, -0.017), line(from, -0.062)], [0, -1, 0]))
  }
}

/** Dark lines where cabin and body meet. */
function buildSeams(parts: Parts, trims: Trims) {
  let near: Place = { t: -0.8, v: 8 }
  const above = ({ t, v }: Place) => {
    const { x, y, z } = cabin.point(t, v)
    const hull = z < 0.5 ? door : fender
    near = hull.find('top', x, z, near)
    return y - hull.point(near.t, near.v).y
  }
  const meet = (place: (at: number) => Place, from: number, to: number) => {
    let [a, b] = [from, to]
    for (let i = 0; i < 9; i++) {
      const middle = (a + b) / 2
      if (above(place(middle)) < 0) a = middle
      else b = middle
    }
    return place((a + b) / 2)
  }
  parts.both(
    trims.dark,
    band(
      cabin,
      steps(-0.8, 1.78, 26).map((t) => {
        const { v } = meet((at) => ({ t, v: at }), 0, 2.4)
        return { t, v: v + 0.05 }
      }),
      0.01,
      0.005,
    ),
    band(
      cabin,
      steps(3.3, 6, 16).map((v) => {
        const { t } = meet((at) => ({ t: at, v }), -0.95, -0.7)
        return { t: t + 0.016, v }
      }),
      0.05,
      0.006,
    ),
  )
}

/** A drop-shaped shell, flat behind where the glass sits. */
function mirrorShell(): BufferGeometry {
  const shell = new SphereGeometry(1, 16, 10)
  const position = shell.getAttribute('position') as BufferAttribute
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    // Squarer than an egg, thinner towards the car
    const square = (value: number) => Math.sign(value) * Math.abs(value) ** 0.72
    const height = 0.042 * (1 + 0.22 * x)
    position.setXYZ(i, square(x) * 0.095, square(y) * height, Math.min(z, 0.3) * 0.1 - x * 0.014)
  }
  shell.computeVertexNormals()
  return shell
}

function buildMirrors(parts: Parts, accent: MeshPhysicalMaterial, trims: Trims) {
  const at = new Vector3(0.957, 0.893, -0.6)
  const shell = mirrorShell().translate(at.x, at.y, at.z)
  parts.both(accent, shell)
  const glass = new CircleGeometry(1, 14).scale(0.078, 0.031, 1).translate(at.x, at.y, at.z + 0.033)
  parts.both(trims.chrome, glass)
  parts.both(
    trims.gloss,
    ...beam(
      [
        [0.825, 0.795, -0.63],
        [0.862, 0.838, -0.618],
        [0.91, 0.866, -0.6],
      ],
      [0.075, 0.018],
      { count: 4, up: [-0.6, 1, 0] },
    ),
  )
}
