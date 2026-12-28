import { MathUtils, Vector3 } from 'three'
import type { MeshPhysicalMaterial, MeshStandardMaterial } from 'three'
import type { Trims } from '../../kit/materials'
import { COLUMNS, door } from './body'
import { meshed } from './grille'
import type { Place } from './hull'
import { NOSE } from './lines'
import { along as path, band, beam, dropped, fold, folded, plain, steps } from './shapes'
import type { Parts } from './shapes'

/** Front bumper, splitter, headlamps and the vents in the bonnet. */

const GROUND = 0.118

/** How far back the front edge of the splitter is at `x`. */
const lipZ = (x: number) => -2.25 + 0.33 * (Math.abs(x) / 0.93) ** 2.7

/** Adds the front: mouth and mesh, splitter, lamps and vents. */
export function buildNose(
  parts: Parts,
  coat: MeshPhysicalMaterial,
  mesh: MeshStandardMaterial,
  trims: Trims,
) {
  const places = COLUMNS.map((v) => ({ t: NOSE, v }))
  const edge = places.map((place) => door.on(place))
  const normals = places.map(({ t, v }) => door.normal(t, v))
  // The skin would run on downwards from here
  const on = places.map(({ v }) => door.on({ t: NOSE - 0.01, v }))
  const next = (point: Vector3) => on[edge.indexOf(point)]!
  parts.both(coat, fold(edge, normals, next, 0.008, 0.03))
  const mouth = dropped(folded(edge, normals, next, 0.008, 0.03), 0.11)
  // The mouth runs back to a mesh
  const back = mouth.map(({ x, y, z }) => new Vector3(x * 0.97, y - 0.01, z + 0.13))
  parts.both(
    trims.dark,
    plain([mouth, back], (point) => new Vector3(0, 0.2, point.z).sub(point)),
    plain(
      [mouth, back].map((row, i) =>
        row.map(({ x, z }) => new Vector3(x, 0.122, z - 0.05 + i * 0.21)),
      ),
      [0, 1, 0],
    ),
  )
  parts.both(
    mesh,
    meshed(plain([back, back.map(({ x, z }) => new Vector3(x, 0.11, z + 0.02))], [0, 0, -1])),
  )
  buildBumper(parts, trims)
  buildLamps(parts, trims)
  buildVents(parts, trims)
}

function buildBumper(parts: Parts, trims: Trims) {
  // Splitter: a thin plate that follows the nose and ends before the wheels
  const width = 0.1
  const outline = steps(0, 1, 14).map((at) => {
    const x = 0.945 * Math.sin((at * Math.PI) / 2) ** 0.9
    return new Vector3(x, GROUND, lipZ(x) + Math.max(0, at - 0.85) * 1.3)
  })
  const plate = outline.map((point, i) => {
    const ahead = outline[Math.max(0, i - 1)]!.clone().sub(outline[Math.min(14, i + 1)]!)
    const inwards = new Vector3(ahead.z, 0, -ahead.x).normalize()
    const { x, y, z } = point.clone().addScaledVector(inwards, width / 2)
    return [Math.max(0, x), y, z] as const
  })
  parts.both(trims.gloss, ...beam(plate, [width, 0.02], { count: 14 }))
  // Black blades from the nose down to the splitter part the mouth in three
  const root = door.on({ t: NOSE, v: 7.85 })
  const foot = [0.41, 0.128, lipZ(0.41) + 0.085] as const
  parts.both(
    trims.gloss,
    ...beam(
      [[root.x, root.y + 0.01, root.z + 0.05], [0.5, 0.25, (root.z + foot[2]) / 2 + 0.03], foot],
      (at) => [0.1 - 0.05 * at, 0.035],
      { up: [0, 0, -1], count: 7 },
    ),
  )
  // Two fins in each outer intake, one bar through the middle
  const fin = (y: number, from: number, to: number) =>
    beam(
      steps(from, to, 3).map((x) => [x, y + (x - from) * 0.12, lipZ(x) + 0.125] as const),
      [0.09, 0.012],
      { count: 5 },
    )
  parts.both(trims.gloss, ...fin(0.2, 0.47, 0.81), ...fin(0.275, 0.52, 0.81), ...fin(0.24, 0, 0.5))
}

function buildLamps(parts: Parts, trims: Trims) {
  // Corners as [v, t]: a slanting eye from beside the bonnet up onto the fender
  const front = path(
    [
      [8.15, -2.13],
      [7.3, -2.125],
      [6.3, -2.085],
      [5.55, -1.97],
      [5.1, -1.8],
      [4.95, -1.66],
    ],
    16,
  )
  const rear = path(
    [
      [8.15, -2.105],
      [7.45, -2.035],
      [6.65, -1.94],
      [6, -1.83],
      [5.45, -1.72],
      [5, -1.645],
    ],
    16,
  )
  const inside = (along: number, down: number): Place => {
    const at = MathUtils.clamp(along, 0, 1) * 16
    const i = Math.min(15, Math.floor(at))
    const mix = (line: readonly (readonly [number, number])[], axis: 0 | 1) =>
      MathUtils.lerp(line[i]![axis], line[i + 1]![axis], at - i)
    return {
      v: MathUtils.lerp(mix(rear, 0), mix(front, 0), down),
      t: MathUtils.lerp(mix(rear, 1), mix(front, 1), down),
    }
  }
  const area = (from: number, to: number, high: number, low: number, count: number) =>
    steps(from, to, count).map((at) => steps(high, low, 4).map((down) => inside(at, down)))
  parts.both(trims.gloss, door.sheet(area(0, 1, 0, 1, 16), 0.0025))
  // Light signature: a line along the upper edge with a hook at the inner end
  const line = steps(0.93, 0.07, 14).map((at) => inside(at, 0.16))
  const hook = [
    [0.045, 0.3],
    [0.05, 0.55],
    [0.1, 0.8],
    [0.2, 0.86],
    [0.32, 0.86],
  ].map(([at, down]) => inside(at!, down!))
  parts.both(
    trims.headlight,
    band(door, [...line, ...hook], (at) => 0.005 + 0.007 * Math.min(1, at * 3), 0.005),
    ...[0.3, 0.45, 0.6].map((at) => door.sheet(area(at, at + 0.075, 0.4, 0.68, 2), 0.005)),
  )
}

/** Two slots with slats where the air from the brakes leaves the bonnet. */
function buildVents(parts: Parts, trims: Trims) {
  const rows = (from: number, to: number, left: number, right: number, count: number) =>
    steps(from, to, count).map((t) => {
      const at = (t - from) / (to - from)
      // Slanting, wider towards the back
      return steps(left - 0.25 * at, right + 0.1 * at, 4).map((v) => ({
        v,
        t: t + (v - 8.2) * 0.07,
      }))
    })
  parts.both(trims.dark, door.sheet(rows(-1.62, -1.34, 7.95, 8.75, 6), 0.002))
  for (const i of [0, 1, 2]) {
    const t = -1.56 + i * 0.075
    const slat = [7.9 - i * 0.05, 8.35, 8.75].map((v) =>
      door.on({ v, t: t + (v - 8.2) * 0.07 }, 0.006),
    )
    parts.both(
      trims.gloss,
      ...beam(
        slat.map(({ x, y, z }) => [x, y, z] as const),
        [0.04, 0.007],
        { count: 3, up: [0, 1, 0.25] },
      ),
    )
  }
}
