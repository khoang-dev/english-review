import { CatmullRomCurve3, MathUtils, TubeGeometry, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { along, mirror, skin } from '../../kit/geometry'
import type { Point } from '../../kit/geometry'
import { TRANSFERS, transfer } from './looks'
import type { Add, Looks, Transfer } from './looks'
import { Blade, Sheet, both, field, steps } from './surface'

/** Cuts through nose and survival cell: z, half width, top, bottom and half width of the belly. */
const CELL: [z: number, half: number, top: number, low: number, belly: number][] = [
  [-2.5, 0.055, 0.32, 0.25, 0.045],
  [-2.42, 0.085, 0.345, 0.238, 0.07],
  [-2.22, 0.1, 0.39, 0.245, 0.08],
  [-1.92, 0.125, 0.455, 0.262, 0.09],
  [-1.58, 0.158, 0.522, 0.268, 0.1],
  [-1.22, 0.2, 0.578, 0.245, 0.12],
  [-0.88, 0.243, 0.622, 0.18, 0.16],
  [-0.55, 0.278, 0.652, 0.1, 0.2],
  [-0.22, 0.3, 0.668, 0.065, 0.22],
  [0.08, 0.3, 0.675, 0.06, 0.22],
  [0.32, 0.24, 0.66, 0.06, 0.2],
  [0.56, 0.12, 0.6, 0.06, 0.1],
]

/** Nose and survival cell; every row lies at one z. */
export const cell = new Sheet([
  Array.from({ length: 9 }, (): Point => [0, 0.285, -2.5]),
  ...CELL.map(([z, half, top, low, belly]): Point[] => {
    const h = top - low
    return [
      [0, top, z],
      [half * 0.45, top, z],
      [half * 0.92, top - h * 0.02, z],
      [half * 1.03, top - h * 0.2, z],
      [half, top - h * 0.52, z],
      [half * 0.3 + belly * 0.7, top - h * 0.84, z],
      [belly * 0.95, low, z],
      [belly * 0.45, low, z],
      [0, low, z],
    ]
  }),
])

/**
 * Cuts through side pods, engine cover and air box, in centimetres: z, then x and y of the
 * points across. The first five of a row belong to the air box and the cover, then comes the
 * valley beside the driver, the top of the pod, its shoulder and side, and the undercut.
 */
// prettier-ignore
const COVER = [
  [-36, 0, 95, 5, 95, 10.5, 94, 12, 86, 19, 68, 27, 60, 42, 60, 60, 59.5, 69, 57.5, 71.5, 50, 69, 41.5, 52, 38.5, 18, 39],
  [-24, 0, 95, 5, 95, 10.5, 94, 12, 86, 19, 68, 27, 60, 42, 60, 61, 59, 71, 56.5, 73.5, 48.5, 70, 39, 53, 33.5, 20, 31],
  [-6, 0, 95, 5, 95, 10.5, 94, 12, 86, 19, 68, 27, 60, 42, 59.5, 62, 58.5, 72.5, 56, 75, 47, 71, 36, 55, 27, 26, 21],
  [16, 0, 95.5, 5, 95.5, 10.5, 94.5, 12, 86, 18, 69, 26, 60.5, 42, 58, 62, 57, 73, 54, 75.5, 45, 72, 31, 60, 18, 46, 9],
  [36, 0, 94, 4.8, 94, 10, 93, 12, 85, 16.5, 68, 24.5, 58.5, 41, 56, 61, 55, 72, 52, 74.5, 42, 72, 27, 63, 14, 54, 6.5],
  [66, 0, 89, 4, 89, 8.8, 87.5, 11.4, 79, 15.5, 65, 22.5, 55, 38, 52, 57.5, 50.5, 68, 47, 70.5, 37, 68.5, 23, 63, 12, 57, 6],
  [100, 0, 80, 3.2, 80, 7.4, 78.5, 10.4, 71, 14.2, 60, 20, 51, 32, 46.5, 48, 44, 57.5, 40, 60, 31, 58.5, 19.5, 55, 11, 51, 6],
  [134, 0, 70, 3, 70, 6.8, 68.5, 9.4, 62.5, 12.5, 54.5, 17, 47, 24.5, 41.5, 33.5, 38, 40.5, 33, 42.5, 25, 41.5, 16.5, 39, 10.5, 36, 6],
  [170, 0, 61.5, 3.2, 61.5, 7, 60, 9.2, 55.5, 11.4, 50, 14.2, 44, 17.5, 38.5, 20.5, 33.5, 23, 28, 23.8, 22, 23.4, 16, 22, 11, 20, 8],
  [196, 0, 59.8, 3.6, 59.8, 7.2, 58.6, 9.2, 55.4, 10.2, 51.8, 10.6, 47.6, 10.4, 43.6, 10, 39.6, 9.6, 35, 9.4, 30, 9, 25, 8.6, 20, 8, 16],
  [212, 0, 59.2, 3.8, 59.2, 7.2, 57.8, 8.8, 54.8, 9.2, 51.8, 9, 48.8, 8.4, 46, 7.4, 43.6, 6, 41.8, 4.6, 40.8, 3, 40.2, 1.5, 40, 0, 40],
]

/** The lower lip of the inlets reaches further forward than the upper one. */
const LEAN = [0, 0, 0, 0, 0, 0, 0.02, 0.03, 0.02, 0, -0.03, -0.05, -0.03]

/** Side pods, engine cover and air box in one skin. */
export const cover = new Sheet(
  COVER.map(([z, ...cut]) =>
    LEAN.map((lean, i): Point => [cut[i * 2]! / 100, cut[i * 2 + 1]! / 100, z! / 100 + lean]),
  ),
)

/** Where the air box begins, behind the head of the driver, and where its opening ends below. */
const AIR_BOX = cover.row(0.2)
const MOUTH = cover.column(AIR_BOX, { y: 0.8 })
/** Beside the cockpit the skin of the pods starts here, hidden in the survival cell. */
const VALLEY = 0.36

/** The opening of the cockpit: its front end, the length of its round part and half its width. */
const OPENING = { z: -0.6, reach: 0.36, half: 0.232 }

/** Half the width of the cockpit opening at `z`. */
export function openingHalf(z: number): number {
  const t = MathUtils.clamp((z - OPENING.z) / OPENING.reach, 0, 1)
  return OPENING.half * Math.sqrt(1 - (1 - t) ** 2)
}

/** Points along the right edge of the opening, from its front end backwards. */
export function openingEdge(lift = 0): Vector3[] {
  const round = steps(9).map((t) => OPENING.z + OPENING.reach * (1 - Math.cos((t * Math.PI) / 2)))
  return [...round, -0.12, 0, 0.1, 0.2].map((z) => {
    const u = cell.row(z)
    return cell.at(u, cell.column(u, { x: openingHalf(z) }, 0, 0.4), lift)
  })
}

/** Leaning planes give stripes that run round the pods as chevrons and up the air box. */
const slope = (x: number, y: number, z: number) => z + 0.5 * y - 0.42 * Math.abs(x)

const CELL_TOP = CELL.map(([z, , top]) => [z, top] as const)

/** A spear along the nose; its bars run down the flanks, measured along the skin. */
const cellLivery = (x: number, y: number, z: number) => {
  const away = Math.abs(x) + Math.max(0, along(CELL_TOP, z) - y)
  return [0.02 + 0.1 * MathUtils.smoothstep(z, -2.3, -0.5) - away, 0.13 - y] as const
}

const coverLivery = (x: number, y: number, z: number) => {
  const s = slope(x, y, z)
  return [Math.min(0.72 - s, (s - 0.36) * 3), 0.17 + 0.03 * z - y] as const
}

/** Rows that lead from an opening into the dark, each smaller than the one before. */
function duct(loop: Vector3[], centre: Vector3, rings: [scale: number, depth: number][]) {
  const rows = rings.map(([scale, depth]) =>
    loop.map((point) =>
      point
        .clone()
        .sub(centre)
        .multiplyScalar(scale)
        .add(centre)
        .setZ(point.z + depth),
    ),
  )
  const geometry = skin(rows)
  const normal = new Vector3().fromBufferAttribute(geometry.getAttribute('normal'), 0)
  return normal.dot(centre.clone().sub(loop[0]!).setZ(0)) > 0 ? geometry : skin(rows, true)
}

const tube = (points: Vector3[], radius: number, closed = false, sides = 6) =>
  new TubeGeometry(new CatmullRomCurve3(points, closed), points.length + 12, radius, sides, closed)

const flipX = (point: Vector3) => new Vector3(-point.x, point.y, point.z)

function addAirBox(add: Add, looks: Looks) {
  const side = steps(12, 0, MOUTH).map((v) => cover.at(AIR_BOX, v))
  const corner = side.at(-1)!
  const lip = [0.72, 0.36, 0, -0.36, -0.72].map(
    (t) => new Vector3(corner.x * t, corner.y - 0.012 * (1 - t * t), corner.z),
  )
  const loop = [...side, ...lip, ...side.slice(1).reverse().map(flipX)]
  const centre = new Vector3(0, 0.875, corner.z)
  add(looks.carbon, tube(loop, 0.0085, true))
  add(
    looks.dark,
    duct([...loop, loop[0]!], centre, [
      [0.98, 0],
      [0.9, 0.08],
      [0.7, 0.24],
      [0, 0.25],
    ]),
  )
  add(
    looks.carbon,
    new Blade(
      [
        { a: [0, 0.78, corner.z + 0.012], b: [0, 0.78, corner.z + 0.2], thick: 0.012 },
        { a: [0, 0.95, corner.z + 0.012], b: [0, 0.95, corner.z + 0.2], thick: 0.012 },
      ],
      true,
    ).mesh(1, 1),
  )
  // The wall between the mouth and the shoulders of the driver
  const wall = steps(8, MOUTH, VALLEY + 0.02).map((v) => {
    const edge = cover.at(AIR_BOX, v)
    return steps(8, -1, 1).map((t) => new Vector3(edge.x * t, edge.y, edge.z - 0.03 * (1 - t * t)))
  })
  add(
    looks.coat,
    field(skin(wall), () => [-1, 1]),
  )
}

function addInlets(add: Add, looks: Looks) {
  const edge = steps(26, VALLEY, 1).map((v) => cover.at(0, v))
  add(looks.carbon, both(tube(edge, 0.0085)))
  const inner = edge.at(-1)!
  const wall = steps(4, 0, 1).map((t) => inner.clone().lerp(edge[0]!, t))
  const centre = new Vector3(0.5, 0.49, 0)
  add(
    looks.dark,
    both(
      duct([...edge, ...wall.slice(1)], centre, [
        [0.985, 0],
        [0.9, 0.07],
        [0.78, 0.2],
        [0, 0.21],
      ]),
    ),
  )
  // Fins of the radiator, just visible in the dark
  const slats = steps(5, 0.43, 0.55).map((y) =>
    new Blade(
      [
        { a: [0.31, y, -0.24], b: [0.31, y + 0.012, -0.2], thick: 0.005 },
        { a: [0.63, y, -0.24], b: [0.63, y + 0.012, -0.2], thick: 0.005 },
      ],
      true,
    ).mesh(1, 1),
  )
  add(looks.plastic, ...slats.map(both))
}

function addFin(add: Add, looks: Looks) {
  const fin = new Blade(
    [
      { a: [0, 0.8, 0.62], b: [0, 0.5, 2.05], thick: 0.014 },
      { a: [0, 0.87, 0.54], b: [0, 0.62, 2.06], thick: 0.012 },
      { a: [0, 0.915, 0.47], b: [0, 0.745, 2.055], thick: 0.01 },
      { a: [0, 0.938, 0.42], b: [0, 0.79, 2.03], thick: 0.009 },
      { a: [0, 0.944, 0.4], b: [0, 0.806, 1.99], thick: 0.008 },
    ],
    true,
  )
  add(
    looks.coat,
    field(fin.mesh(8, 3), (x, y, z) => [1.9 - z - 0.55 * y, -1]),
  )
}

/** A transfer lying on a surface; `a` and `b` are its lower and upper edge, from left to right. */
function applied(name: Transfer, a: Vector3[], b: Vector3[], at: (point: Vector3) => Vector3) {
  const rows = a.map((low, i) => steps(4).map((t) => at(low.clone().lerp(b[i]!, t))))
  return transfer(skin(rows, true), name)
}

/** The same on the left side of the car, still readable. */
function otherSide(geometry: BufferGeometry, name: Transfer) {
  const [left, , right] = TRANSFERS[name]
  const copy = mirror(geometry)
  const uv = copy.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setX(i, left + right - uv.getX(i))
  return copy
}

function addLettering(add: Add, looks: Looks) {
  // The number in front of the cockpit is read from ahead
  const line = (z: number) => steps(6, 0.062, -0.062).map((x) => new Vector3(x, 0, z))
  add(
    looks.inkOnAccent,
    applied('seven', line(-0.98), line(-0.78), ({ x, z }) => {
      const [u, v] = cell.find(z, { x: Math.abs(x) }, [cell.row(z), 0.08])
      const point = cell.at(u, v, 0.002)
      return point.setX(Math.sign(x) * point.x)
    }),
  )
  const beside = (y: number, from: number, to: number, lean: number) =>
    steps(12, from, to).map((z) => new Vector3(0, y, z - lean))
  const sunset = applied(
    'sunset',
    beside(0.4, 0.16, -0.25, 0),
    beside(0.475, 0.16, -0.25, 0),
    ({ y, z }) => {
      const [u, v] = cover.find(z, { y }, [cover.row(z), 0.74])
      return cover.at(u, v, 0.002)
    },
  )
  const number = applied(
    'seven',
    beside(0.755, 1.3, 1.19, 0),
    beside(0.86, 1.3, 1.19, 0),
    ({ y, z }) => new Vector3(0.0068, y, z),
  )
  add(looks.ink, sunset, otherSide(sunset, 'sunset'))
  add(looks.inkOnAccent, number, otherSide(number, 'seven'))
}

/** Nose, survival cell, side pods and engine cover, painted in the livery. */
export function addHull(add: Add, looks: Looks) {
  addLettering(add, looks)
  const tip = cell.row(OPENING.z)
  const wide = cell.row(OPENING.z + OPENING.reach)
  const rows = [
    ...steps(30, 0, tip),
    ...openingEdge()
      .slice(1, 10)
      .map(({ z }) => cell.row(z)),
    ...steps(9, wide, 1).slice(1),
  ]
  const nose = cell.mesh(rows, (u) => {
    const half = openingHalf(cell.at(u, 0).z)
    return steps(18, half > 0 ? cell.column(u, { x: half }, 0, 0.4) : 0, 1)
  })
  add(looks.coat, both(field(nose, cellLivery)))

  const across = steps(31)
  const beside = across.filter((v) => v > VALLEY)
  const skins: BufferGeometry[] = [
    cover.mesh(steps(36, AIR_BOX, 1), across),
    cover.mesh(steps(14, 0, AIR_BOX), beside),
  ]
  add(looks.coat, ...skins.map((geometry) => both(field(geometry, coverLivery))))
  addAirBox(add, looks)
  addInlets(add, looks)
  addFin(add, looks)
}
