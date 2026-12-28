import { BoxGeometry, ExtrudeGeometry, Shape, TorusGeometry, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { pipe, softBox } from '../../kit/geometry'
import type { Point } from '../../kit/geometry'
import { facing, print, tint } from './art'
import type { Print, Tint } from './art'
import { sheet, turned } from './forms'
import type { Parts } from './forms'
import type { Looks } from './looks'
import type { Spot } from './skin'

/** On the roof: a rack of thin pipes with three surfboards, a rolled blanket and a suitcase. */

const FROM = -1.02
const TO = 1.42
/** The rack rises a little to the front, so that the boards show their stripes to who follows. */
const TILT = 0.045
const deck = (z: number) => 2.005 - TILT * (z - TO)

function rack(parts: Parts, { chrome }: Looks) {
  const x = 0.62
  const bar = (points: Point[], steps: number) => pipe(points, 0.011, 5, steps)
  for (const z of [FROM + 0.16, 0.05, TO - 0.16]) {
    parts.add(
      chrome,
      bar(
        [
          [-x, deck(z), z],
          [x, deck(z), z],
        ],
        1,
      ),
    )
    parts.both(
      chrome,
      bar(
        [
          [x, deck(z) + 0.075, z],
          [x + 0.02, deck(z) - 0.02, z],
          [0.775, 1.86, z],
          [0.803, 1.71, z],
        ],
        8,
      ),
    )
  }
  // A basket that is open at the back, where the boards stick out
  parts.both(
    chrome,
    bar(
      [
        [0, deck(FROM) + 0.075, FROM],
        [x - 0.12, deck(FROM) + 0.075, FROM],
        [x, deck(FROM) + 0.075, FROM + 0.12],
        [x, deck(0) + 0.075, 0],
        [x, deck(TO) + 0.07, TO - 0.1],
        [x, deck(TO) + 0.03, TO],
        [x, deck(TO), TO - 0.05],
      ],
      18,
    ),
    bar(
      [
        [x, deck(TO), TO - 0.05],
        [x, deck(FROM), FROM + 0.12],
      ],
      1,
    ),
  )
}

interface Board {
  print: Print
  length: number
  width: number
  /** Middle of the board, and how far it is turned. */
  at: [x: number, y: number, z: number]
  yaw: number
  fins: Tint
  /** Round (big) or pointed (small) ends. */
  nose: number
}

const BOARDS: Board[] = [
  {
    print: 'sunset',
    length: 2.72,
    width: 0.54,
    at: [-0.33, 0.05, 0.5],
    yaw: 0,
    fins: 'coral',
    nose: 0.62,
  },
  {
    print: 'lagoon',
    length: 2.3,
    width: 0.47,
    at: [0.18, 0.045, 0.62],
    yaw: -0.015,
    fins: 'sun',
    nose: 0.85,
  },
  {
    print: 'candy',
    length: 2.42,
    width: 0.48,
    at: [-0.1, 0.122, 0.66],
    yaw: 0.035,
    fins: 'sea',
    nose: 0.8,
  },
]

/** Lies upside down, as boards travel: fins up at the back, the nose bends down. */
function board({ length, width, nose, print: name }: Board): BufferGeometry {
  const [stations, around] = [18, 10]
  const rows = Array.from({ length: stations + 1 }, (_, i): Spot[] => {
    const t = 0.5 - 0.5 * Math.cos((i / stations) * Math.PI)
    const u = t < 0.46 ? (0.46 - t) / 0.46 : (t - 0.46) / 0.54
    const half = (width / 2) * Math.max(0.004, 1 - u ** 2.3) ** (t < 0.46 ? 0.5 : nose)
    const thick = 0.034 * Math.max(0.12, 1 - u ** 3) ** 0.6
    const bend = t < 0.46 ? -0.03 * u ** 2 : -0.085 * u ** 2.6
    return Array.from({ length: around }, (_, j) => {
      const angle = (j / around) * Math.PI * 2
      const [c, s] = [Math.cos(angle), Math.sin(angle)]
      return {
        point: new Vector3(
          half * c,
          bend + thick * Math.sign(s) * Math.abs(s) ** 0.8,
          length * (0.5 - t),
        ),
        normal: new Vector3(c * thick, s * half, 0).normalize(),
      }
    })
  })
  const geometry = sheet(rows, true)
  const position = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, 0.5 + position.getX(i) / width, 0.5 - position.getZ(i) / length)
  geometry.computeVertexNormals()
  return print(geometry, name)
}

function fin(size: number, color: Tint): BufferGeometry {
  const shape = new Shape()
  shape.moveTo(-size * 0.55, 0)
  shape.quadraticCurveTo(-size * 0.2, size * 0.75, size * 0.62, size * 1.05)
  shape.quadraticCurveTo(size * 0.2, size * 0.5, size * 0.4, 0)
  const flat = new ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false, curveSegments: 5 })
  return tint(flat.translate(0, 0, -0.006).rotateY(-Math.PI / 2), color)
}

function boards(parts: Parts, { print: printed }: Looks) {
  for (const one of BOARDS) {
    const [x, y, z] = one.at
    const place = (geometry: BufferGeometry) =>
      parts.add(
        printed,
        geometry
          .rotateY(one.yaw)
          .rotateX(TILT)
          .translate(x, deck(z) + y, z),
      )
    place(board(one))
    const back = one.length / 2
    place(fin(0.17, one.fins).translate(0, 0.02, back - 0.3))
    for (const side of [-1, 1])
      place(
        fin(0.095, one.fins)
          .rotateZ(side * -0.14)
          .translate(side * one.width * 0.27, 0.02, back - 0.46),
      )
  }
}

function luggage(parts: Parts, { cloth, chrome }: Looks) {
  // The blanket lies along the van, so its rolled end looks back
  const [bx, by, bz] = [0.505, deck(1.0) + 0.112, 1.04]
  const [radius, length] = [0.103, 0.56]
  const roll = turned(
    [
      [radius * 0.96, -length / 2],
      [radius, -length / 2 + 0.02],
      [radius, length / 2 - 0.02],
      [radius * 0.96, length / 2],
    ],
    22,
  )
  const position = roll.getAttribute('position')
  const uv = roll.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getZ(i) / length + 0.5, uv.getX(i))
  parts.add(cloth, print(roll, 'blanket').translate(bx, by, bz))
  for (const turn of [0, Math.PI]) {
    const end = turned(
      [
        [radius * 0.965, 0],
        [0, 0.008],
      ],
      22,
    )
    parts.add(
      cloth,
      print(facing(end, radius), 'roll')
        .rotateY(turn)
        .translate(bx, by, bz + (Math.cos(turn) * length) / 2),
    )
  }
  for (const z of [-0.15, 0.15])
    parts.add(
      cloth,
      tint(new TorusGeometry(radius + 0.002, 0.009, 4, 18).scale(1, 1, 2.2), 'strap').translate(
        bx,
        by,
        bz + z,
      ),
    )

  const [sx, sy, sz] = [0.5, deck(0.3) + 0.1, 0.3]
  const place = (geometry: BufferGeometry, color: Tint, x = 0, y = 0, z = 0) =>
    parts.add(cloth, tint(geometry, color).translate(sx + x, sy + y, sz + z))
  place(softBox(0.24, 0.18, 0.56, 0.03, 2), 'leather')
  for (const z of [-0.17, 0.17]) place(new BoxGeometry(0.248, 0.188, 0.035), 'strap', 0, 0, z)
  for (const x of [-0.104, 0.104])
    for (const y of [-0.074, 0.074])
      for (const z of [-0.264, 0.264]) place(new BoxGeometry(0.04, 0.04, 0.04), 'brass', x, y, z)
  parts.add(
    chrome,
    pipe(
      [
        [sx - 0.05, sy + 0.02, sz + 0.28],
        [sx - 0.04, sy + 0.03, sz + 0.315],
        [sx + 0.04, sy + 0.03, sz + 0.315],
        [sx + 0.05, sy + 0.02, sz + 0.28],
      ],
      0.008,
      5,
      8,
    ),
  )
}

export function buildLoad(parts: Parts, looks: Looks) {
  rack(parts, looks)
  boards(parts, looks)
  luggage(parts, looks)
}
