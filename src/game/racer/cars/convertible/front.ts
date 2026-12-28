import { BoxGeometry, MathUtils, Vector3 } from 'three'
import type { BufferAttribute, BufferGeometry } from 'three'
import type { Body } from './body'
import { MOUTH } from './body'
import type { Hull } from './hull'
import { tint } from './materials'
import type { Materials } from './materials'
import { panel, round, vec } from './shapes'
import type { Parts } from './shapes'
import { moulding, stations, sweep } from './surface'
import type { Profile, Station } from './surface'

/** Bumpers at both ends, and the face of the car: headlamps, grille and indicators. */

/** A slim chrome blade, round outside and flat inside. */
const BLADE: Profile = [
  [0.027, -0.004],
  [0.022, 0.008],
  [0.009, 0.015],
  [-0.009, 0.015],
  [-0.022, 0.008],
  [-0.027, -0.004],
  [-0.014, -0.009],
  [0.014, -0.009],
]

/** A bumper around the widest line of one end, from side to side. */
export function bumper(hull: Hull, end: 'front' | 'rear', y: number, z: number, gap: number) {
  const tip = end === 'front' ? 0 : 1
  const reach = hull.v(z)
  const half = Array.from({ length: 17 }, (_, i) =>
    hull.point(6, MathUtils.lerp(reach, tip, i / 16)).setY(y),
  )
  half[16]!.x = 0
  const other = half
    .slice(0, 16)
    .reverse()
    .map((at) => at.clone().setX(-at.x))
  const line = [...half, ...other]
  const path = line.map((at, i): Station => {
    const onwards = new Vector3().subVectors(line[Math.min(32, i + 1)]!, line[Math.max(0, i - 1)]!)
    const up = vec(-onwards.z, 0, onwards.x).normalize()
    if (up.dot(at) < 0) up.negate()
    // The ends turn in towards the body
    const near = Math.min(i, 32 - i) / 16
    const away = gap * MathUtils.smoothstep(near, -0.1, 0.35)
    return { at: at.clone().addScaledVector(up, away), side: vec(0, 1, 0), up }
  })
  const size = (t: number) => 0.35 + 0.65 * Math.min(1, Math.min(t, 1 - t) * 14) ** 0.5
  const place = (x: number) =>
    path.slice(0, 17).reduce((a, b) => (Math.abs(b.at.x - x) < Math.abs(a.at.x - x) ? b : a)).at
  return { blade: sweep(path, BLADE, { closed: true, size }), place }
}

/** The upright horns on a bumper, with the brackets behind them. */
export function overrider(parts: Parts, { chrome, dark }: Materials, at: Vector3, height: number) {
  const way = Math.sign(at.z)
  const horn = round(
    [
      [0, 1],
      [0.42, 0.93],
      [0.78, 0.7],
      [0.96, 0.35],
      [1, 0],
      [0.94, -0.4],
      [0.74, -0.75],
      [0.4, -0.95],
      [0, -1],
    ],
    vec(0, 0, 0),
    vec(0, 1, 0),
    10,
  )
  horn.scale(0.019, height / 2, 0.03).translate(at.x, at.y + 0.012, at.z + way * 0.008)
  horn.computeVertexNormals()
  parts.both(chrome, horn)
  parts.both(dark, new BoxGeometry(0.025, 0.025, 0.14).translate(at.x, at.y, at.z - way * 0.08))
}

/** Fine upright flutes in the glass of a lamp. */
function fluted(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal') as BufferAttribute
  const facing = new Vector3()
  for (let i = 0; i < normal.count; i++) {
    facing.fromBufferAttribute(normal, i)
    facing.x += 0.35 * Math.sin(position.getX(i) * 260)
    facing.normalize().toArray(normal.array, i * 3)
  }
  return geometry
}

function headlamp(parts: Parts, { lamp }: Body, materials: Materials) {
  const { centre, edge } = lamp
  parts.both(
    materials.chrome,
    sweep(stations(edge, true), moulding(0.017, 0.009, 4), { loop: true }),
  )
  const closed = [...edge, edge[0]!]
  // The cover goes on where the fender has its opening, a little rounder
  const glass = [0, 0.4, 0.75, 1].map((r) =>
    closed.map(({ at }) => {
      const out = new Vector3().subVectors(at, centre.at)
      const deep = out.dot(centre.normal)
      return centre.at
        .clone()
        .addScaledVector(out.addScaledVector(centre.normal, -deep), r)
        .addScaledVector(centre.normal, deep * r * r + 0.012 * (1 - r * r))
    }),
  )
  parts.both(materials.cover, panel(glass, centre.at.clone().addScaledVector(centre.normal, 2)))

  // The lamp sits upright and deep under it, at the end of a painted scoop
  const axis = vec(0.05, 0.3, -1).normalize()
  const seat = centre.at.clone().add(vec(-0.004, -0.012, 0.085))
  const sideways = new Vector3().crossVectors(vec(0, 1, 0), axis).normalize()
  const upwards = new Vector3().crossVectors(axis, sideways)
  const scoop = [0, 0.5, 1].map((t) =>
    closed.map(({ at }) => {
      const out = new Vector3().subVectors(at, seat)
      const [x, y] = [out.dot(sideways), out.dot(upwards)]
      const size = 0.086 / Math.hypot(x, y)
      const rim = seat
        .clone()
        .addScaledVector(sideways, x * size)
        .addScaledVector(upwards, y * size)
      return at.clone().addScaledVector(centre.normal, -0.004).lerp(rim, t)
    }),
  )
  parts.both(
    materials.lacquer,
    tint(panel(scoop, centre.at.clone().addScaledVector(centre.normal, 1)), '#8d939c', 0.55),
  )
  parts.both(
    materials.chrome,
    round(
      [
        [0.07, 0.016],
        [0.076, 0.022],
        [0.084, 0.018],
        [0.09, 0],
        [0.092, -0.02],
      ],
      seat,
      axis,
      24,
    ),
  )
  const lens = Array.from({ length: 6 }, (_, i): [number, number] => {
    const r = (i / 5) * 0.074
    return [r, 0.034 - r * r * 3.2]
  })
  parts.both(materials.headlight, fluted(round(lens, seat, axis, 24)))
}

function grille(parts: Parts, { hull, mouth }: Body, { chrome, dark, lacquer }: Materials) {
  parts.add(chrome, sweep(stations(mouth, true), moulding(0.024, 0.014, 5), { loop: true }))
  const closed = [...mouth, mouth[0]!]
  const back = closed.map(({ at }) => vec(at.x * 0.94, MOUTH.at + (at.y - MOUTH.at) * 0.94, -1.7))
  const wall = closed.map(() => vec(0, MOUTH.at, -1.7))
  parts.add(dark, panel([closed.map(({ at }) => at), back, wall], vec(0, MOUTH.at, -3)))

  const depth = (x: number) => {
    const spot = mouth.reduce((a, b) =>
      Math.hypot(b.at.x - x, (b.at.y - 1) * 0.1) < Math.hypot(a.at.x - x, (a.at.y - 1) * 0.1)
        ? b
        : a,
    )
    return spot.at.z + 0.045
  }
  const tall = (x: number) => MOUTH.y * (1 - (Math.abs(x) / MOUTH.x) ** 2.4) ** (1 / 2.4)
  for (let i = -8; i <= 8; i++) {
    const x = i * 0.0385
    const height = tall(x) * 2 - 0.004
    parts.add(chrome, new BoxGeometry(0.0045, height, 0.022).translate(x, MOUTH.at, depth(x)))
  }
  for (const y of [-0.045, 0, 0.045]) {
    const wide = MOUTH.x * (1 - (Math.abs(y) / MOUTH.y) ** 2.4) ** (1 / 2.4) - 0.004
    const rows = [0.011, -0.011].flatMap((z) =>
      [0.0025, -0.0025].map((dy) =>
        Array.from({ length: 9 }, (_, i) => {
          const x = MathUtils.lerp(-wide, wide, i / 8)
          return vec(x, MOUTH.at + y + dy, depth(x) + z)
        }),
      ),
    )
    const [a, b, c, d] = rows as [Vector3[], Vector3[], Vector3[], Vector3[]]
    parts.add(chrome, panel([b, d, c, a, b], vec(0, MOUTH.at + y, -9)))
  }

  // An enamel sun on the nose
  const { at, normal } = hull.top(-1.86, 0)
  parts.add(
    chrome,
    round(
      [
        [0.021, 0.003],
        [0.024, 0.005],
        [0.027, 0.002],
        [0.028, -0.006],
      ],
      at,
      normal,
      24,
    ),
  )
  parts.add(
    lacquer,
    tint(
      round(
        [
          [0, 0.004],
          [0.022, 0.0025],
        ],
        at,
        normal,
        24,
      ),
      '#f2a01e',
    ),
  )
}

export function buildFront(parts: Parts, body: Body, materials: Materials) {
  headlamp(parts, body, materials)
  grille(parts, body, materials)
  const { blade, place } = bumper(body.hull, 'front', 0.285, -1.63, 0.034)
  parts.add(materials.chrome, blade)
  overrider(parts, materials, place(0.255), 0.13)

  const spot = body.hull.hit(vec(0.57, 0.415, -2.1), vec(0, 0, 1), 5.5, 0.08)
  smallLamp(
    parts,
    materials,
    spot.at,
    spot.normal.clone().lerp(vec(0, 0, -1), 0.5),
    0.026,
    'indicator',
  )
}

/** A round lamp in a chrome ring that stands a little off the body. */
export function smallLamp(
  parts: Parts,
  materials: Materials,
  at: Vector3,
  axis: Vector3,
  radius: number,
  kind: 'indicator' | 'taillight',
) {
  const r = radius
  const segments = kind === 'taillight' ? 20 : 14
  parts.both(
    materials.chrome,
    round(
      [
        [r * 0.84, 0.012],
        [r * 0.9, 0.017],
        [r * 1.02, 0.015],
        [r * 1.12, 0.004],
        [r * 1.16, -0.03],
      ],
      at,
      axis,
      segments,
    ),
  )
  parts.both(
    materials[kind],
    round(
      [
        [0, r * 0.42 + 0.008],
        [r * 0.2, r * 0.4 + 0.008],
        [r * 0.24, r * 0.3 + 0.008],
        [r * 0.55, r * 0.24 + 0.008],
        [r * 0.78, r * 0.08 + 0.008],
        [r * 0.88, 0.004],
      ],
      at,
      axis,
      segments,
    ),
  )
}
