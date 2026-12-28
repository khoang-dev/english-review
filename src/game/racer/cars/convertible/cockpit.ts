import { CircleGeometry, MathUtils, TorusGeometry, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import type { Body } from './body'
import { print, tint } from './materials'
import type { Materials } from './materials'
import { along, bar, panel, round, vec } from './shapes'
import type { Parts } from './shapes'
import { moulding, oval, stations, sweep, trimmed } from './surface'

/** The open cabin: leather tub and seats, wooden dashboard and wheel, and the folded hood. */

export const FLOOR = 0.215
/** Where the driver sits, on the left. */
export const DRIVER = -0.335
export const STEERING = {
  at: vec(DRIVER, 0.775, -0.035),
  axis: vec(0, 0.42, 0.9).normalize(),
  r: 0.18,
}

/** The cabin gets darker towards its floor. */
export const cabinLight = (at: Vector3) => 0.38 + 0.62 * MathUtils.smoothstep(at.y, 0.25, 0.82)

export function buildCockpit(parts: Parts, body: Body, materials: Materials) {
  const { hide, cloth, lacquer, chrome } = materials
  const { cockpit } = body
  const inside = vec(0, 0.7, 0.2)

  // A padded roll around the opening; the walls hang from it
  parts.both(hide, tint(sweep(stations(cockpit), ROLL), '#ffffff'))
  const levels = [
    [0.012, 0],
    [0.09, 0.006],
    [0.32, 0.03],
    [0.56, 0.05],
  ] as const
  const walls = levels.map(([drop, inset]) =>
    cockpit.map(({ at }) => {
      const pull = 1 - inset / Math.max(0.3, Math.hypot(at.x, at.z - 0.18))
      return vec(at.x * pull, Math.max(FLOOR, at.y - drop), 0.18 + (at.z - 0.18) * pull)
    }),
  )
  parts.both(hide, tint(panel(walls, inside), '#ffffff', cabinLight))
  const floor = [walls.at(-1)!, cockpit.map(({ at }) => vec(0, FLOOR, at.z))]
  parts.both(cloth, tint(panel(floor, vec(0, 3, 0.2)), '#7a5f4a', 0.45))

  // Doors: an arm rest, a chrome strip and the window winder
  parts.both(
    hide,
    tint(
      bar(
        [
          [0.632, 0.575, -0.14],
          [0.612, 0.58, 0.05],
          [0.612, 0.58, 0.34],
          [0.632, 0.575, 0.54],
        ],
        0.05,
        0.05,
        { steps: 9 },
      ),
      '#ffffff',
      0.75,
    ),
  )
  parts.both(
    chrome,
    bar(
      [
        [0.652, 0.69, -0.14],
        [0.655, 0.69, 0.2],
        [0.654, 0.69, 0.56],
      ],
      0.01,
      0.008,
      { steps: 10, sides: 6 },
    ),
    bar(
      [
        [0.63, 0.64, 0.36],
        [0.6, 0.655, 0.37],
        [0.6, 0.66, 0.44],
      ],
      0.01,
      0.012,
      { steps: 6, sides: 6 },
    ),
  )

  // Tunnel with the gear stick
  const tunnel = [-0.4, -0.1, 0.2, 0.5, 0.74].map((z) =>
    Array.from({ length: 9 }, (_, i) => {
      const angle = Math.PI * (i / 8)
      const high = 0.17 - 0.03 * MathUtils.smoothstep(z, 0.1, 0.5)
      return vec(Math.cos(angle) * 0.095, FLOOR + Math.sin(angle) ** 0.6 * high, z)
    }),
  )
  parts.add(cloth, tint(panel(tunnel, vec(0, 3, 0)), '#7d6450', 0.6))
  parts.add(
    hide,
    tint(
      round(
        [
          [0.012, 0.075],
          [0.022, 0.05],
          [0.03, 0.045],
          [0.045, 0.012],
          [0.06, 0],
        ],
        vec(0, 0.375, 0.02),
        vec(0, 1, 0),
        14,
      ),
      '#8a8078',
      0.6,
    ),
  )
  parts.add(
    chrome,
    bar(
      [
        [0, 0.42, 0.02],
        [0, 0.52, 0.035],
        [-0.01, 0.6, 0.075],
      ],
      0.011,
      0.011,
      { steps: 6, sides: 6, reference: vec(1, 0, 0) },
    ),
    bar(
      [
        [0.07, 0.4, 0.3],
        [0.07, 0.43, 0.2],
        [0.07, 0.47, 0.12],
      ],
      0.014,
      0.014,
      { steps: 5, sides: 6 },
    ),
  )
  parts.add(lacquer, tint(ball(vec(-0.011, 0.612, 0.079), 0.024), '#6b2d12'))

  dashboard(parts, body, materials)
  steeringWheel(parts, materials)
  const chair = seat()
  parts.add(hide, chair.clone().translate(DRIVER, 0, 0), chair.translate(-DRIVER, 0, 0))
  hood(parts, body, materials)
}

const ROLL = moulding(0.036, 0.017, 5)

/** A small ball. */
export function ball(at: Vector3, radius: number, segments = 12): BufferGeometry {
  const profile = Array.from({ length: 9 }, (_, i): [number, number] => {
    const angle = Math.PI * (i / 8)
    return [Math.sin(angle) * radius, Math.cos(angle) * radius]
  })
  return round(profile, at, vec(0, 1, 0), segments)
}

function dashboard(parts: Parts, { cockpit }: Body, { hide, lacquer, chrome, prints }: Materials) {
  const face = (x: number) => -0.3 + 0.13 * (x / 0.6) ** 2
  const tops = cockpit.filter(({ at }) => at.z < -0.14 && at.x < 0.61)
  const shelf = [
    tops.map(({ at }) => vec(at.x, at.y - 0.004, at.z)),
    tops.map(({ at }) => vec(at.x, at.y - 0.008, Math.max(at.z, face(at.x)) + 0.004)),
    tops.map(({ at }) => vec(at.x, at.y - 0.022, Math.max(at.z, face(at.x)) + 0.012)),
  ]
  parts.both(hide, tint(panel(shelf, vec(0, 3, 0.6)), '#8d857c', 0.8))
  const wood = [0.02, 0.1, 0.185, 0.2].map((drop, i) =>
    tops.map(({ at }) =>
      vec(
        at.x,
        at.y - drop,
        Math.max(at.z, face(at.x)) - (i === 3 ? 0.05 : 0.02 * (drop / 0.2) ** 2),
      ),
    ),
  )
  parts.both(lacquer, tint(panel(wood, vec(0, 0.7, 3)), '#7c3a16', 0.75))

  const dial = (x: number, radius: number, drop = 0.1) => {
    const near = tops.reduce((a, b) =>
      Math.abs(b.at.x - Math.abs(x)) < Math.abs(a.at.x - Math.abs(x)) ? b : a,
    )
    const at = vec(x, near.at.y - drop, face(x) + 0.004)
    const axis = vec((-0.26 * x) / 0.36, 0.1, 1).normalize()
    parts.add(
      chrome,
      round(
        [
          [radius * 0.9, 0.004],
          [radius * 0.97, 0.011],
          [radius * 1.07, 0.008],
          [radius * 1.12, -0.012],
        ],
        at,
        axis,
        radius > 0.04 ? 22 : 14,
      ),
    )
    const disc = print(new CircleGeometry(radius * 0.94, 20), 'dial')
    disc.rotateX(-Math.asin(axis.y)).rotateY(Math.atan2(axis.x, axis.z))
    parts.add(
      prints,
      disc.translate(at.x + axis.x * 0.004, at.y + axis.y * 0.004, at.z + axis.z * 0.004),
    )
  }
  dial(DRIVER - 0.078, 0.053)
  dial(DRIVER + 0.078, 0.053)
  for (const x of [-0.115, 0, 0.115]) dial(x, 0.031, 0.075)
  for (const x of [-0.09, -0.03, 0.03, 0.09])
    parts.add(
      chrome,
      round(
        [
          [0, 0.02],
          [0.007, 0.018],
          [0.008, 0],
        ],
        vec(x, 0.69, face(x) + 0.002),
        vec(0, 0, 1),
        8,
      ),
    )
  parts.add(
    chrome,
    round(
      [
        [0, 0.018],
        [0.01, 0.014],
        [0.012, 0],
      ],
      vec(0.36, 0.73, face(0.36) + 0.004),
      vec(-0.2, 0, 1),
      12,
    ),
  )
}

function steeringWheel(parts: Parts, { lacquer, chrome, alloy, dark }: Materials) {
  const { at, axis, r } = STEERING
  // Drawn flat, looking up, then turned towards the driver
  const lean = Math.acos(axis.y)
  const put = (geometry: BufferGeometry) => geometry.rotateX(lean).translate(at.x, at.y, at.z)
  parts.add(lacquer, tint(put(new TorusGeometry(r, 0.0125, 6, 32).rotateX(Math.PI / 2)), '#8f4718'))
  for (const angle of [Math.PI / 2, Math.PI * 1.08, Math.PI * 1.92]) {
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    const spoke = bar(
      [
        [c * 0.02, -0.03, s * 0.02],
        [c * 0.1, -0.022, s * 0.1],
        [c * r, 0, s * r],
      ],
      0.026,
      0.005,
      {
        steps: 5,
        sides: 6,
        size: (t) => 1.1 - 0.45 * t,
      },
    )
    parts.add(alloy, put(spoke))
  }
  parts.add(
    chrome,
    put(
      round(
        [
          [0, -0.004],
          [0.022, -0.007],
          [0.034, -0.016],
          [0.037, -0.034],
        ],
        vec(0, 0, 0),
        vec(0, 1, 0),
        18,
      ),
    ),
  )
  parts.add(
    dark,
    put(
      bar(
        [
          [0, -0.03, 0],
          [0, -0.34, 0],
        ],
        0.04,
        0.04,
        { steps: 1, reference: vec(0, 0, 1) },
      ),
    ),
  )
}

/** Side view of a bucket seat, from under the knees over the cushion and the back to behind it. */
const SEAT = along(
  [
    [0, 0.27, 0.075],
    [0, 0.375, 0.05],
    [0, 0.405, 0.12],
    [0, 0.375, 0.32],
    [0, 0.385, 0.45],
    [0, 0.5, 0.525],
    [0, 0.7, 0.57],
    [0, 0.87, 0.605],
    [0, 0.905, 0.635],
    [0, 0.86, 0.665],
    [0, 0.6, 0.64],
    [0, 0.3, 0.58],
  ],
  20,
  vec(1, 0, 0),
)

function seat(): BufferGeometry {
  const pleats = 7
  const across = [-1, -0.96, -0.88, -0.78, -0.7]
  const inner = Array.from({ length: pleats * 2 + 1 }, (_, i) => -0.63 + (1.26 * i) / (pleats * 2))
  const us = [...across, ...inner, ...across.map((u) => -u).reverse()]
  const vs = SEAT.map((_, i) => i)
  const wide = (v: number) =>
    0.232 - 0.03 * MathUtils.smoothstep(v, 9.5, 14.5) - 0.03 * MathUtils.smoothstep(v, 18.5, 20)
  const front = (v: number) => 1 - MathUtils.smoothstep(v, 9.5, 14)
  const height = (u: number, v: number) => {
    const edge = Math.abs(u)
    const bolster = 0.042 * MathUtils.smoothstep(edge, 0.6, 0.82) * front(v)
    const rib =
      edge < 0.63 ? 0.009 * Math.abs(Math.sin(((u + 0.63) / 1.26) * pleats * Math.PI)) ** 0.6 : 0
    const closed = -0.05 * Math.max(0, (edge - 0.8) / 0.2) ** 2.4
    return bolster + rib * front(v) + closed
  }
  const point = (u: number, v: number) => {
    const i = MathUtils.clamp(Math.floor(v), 0, SEAT.length - 2)
    const [a, b] = [SEAT[i]!, SEAT[i + 1]!]
    const t = v - i
    // Round shoulders at the top of the back
    const drop = 0.05 * MathUtils.smoothstep(v, 10, 14) * (1 - MathUtils.smoothstep(v, 14.7, 18))
    const at = a.at.clone().lerp(b.at, t)
    const out = a.side.clone().lerp(b.side, t).normalize()
    at.addScaledVector(out, height(u, v))
    return at.add(vec(u * wide(v), -drop * Math.abs(u) ** 3, 0))
  }
  const geometry = trimmed(
    (u, v) => {
      const du = point(u + 0.004, v).sub(point(u - 0.004, v))
      const dv = point(u, Math.min(20, v + 0.05)).sub(point(u, Math.max(0, v - 0.05)))
      return { at: point(u, v), normal: dv.cross(du).normalize() }
    },
    us,
    vs,
  )
  // The seams between the pleats lie in shade
  return tint(geometry, '#ffffff', (at) => {
    const u = at.x / 0.21
    const rib =
      Math.abs(u) < 0.64 && at.z < 0.625
        ? Math.abs(Math.sin(((u + 0.63) / 1.26) * pleats * Math.PI))
        : 1
    return cabinLight(at) * (0.5 + 0.5 * Math.min(1, rib * 2.2))
  })
}

/** The hood, folded under a buttoned cover on the deck behind the seats. */
function hood(parts: Parts, { hull }: Body, { hide, chrome }: Materials) {
  const path = Array.from({ length: 27 }, (_, i) => {
    const t = MathUtils.lerp(-1, 1, i / 26)
    const [x, z] = [t * 0.575, 0.885 - 0.13 * t ** 4]
    const { at, normal } = hull.top(z, Math.max(1e-4, Math.abs(x)))
    if (x < 0) normal.x *= -1
    return { at: vec(x, at.y - 0.006, z), normal }
  })
  const line = stations(path)
  const steps = 12
  const rows = line.map(({ at, up }, i) => {
    const t = Math.abs(i / 13 - 1)
    const full = Math.sqrt(Math.max(0, 1 - t ** 7))
    return Array.from({ length: steps }, (_, k) => {
      const angle = Math.PI * (k / (steps - 1))
      // Folds of cloth press through the cover
      const fold =
        1 + 0.07 * Math.sin(angle * 5 + Math.sin(i * 0.8) * 0.8) + 0.025 * Math.sin(i * 1.9 + k)
      const out = Math.cos(angle) * 0.108 * (0.7 + 0.3 * full) * (0.6 + 0.4 * fold)
      const high = Math.sin(angle) ** 0.8 * 0.083 * full * fold
      return at
        .clone()
        .addScaledVector(up, high)
        .add(vec(0, 0, out))
    })
  })
  parts.add(
    hide,
    tint(
      panel(rows, vec(0, 5, 0.9)),
      '#cfc6ba',
      (at) => 0.45 + 0.55 * MathUtils.smoothstep(at.y, 0.8, 0.89),
    ),
  )
  for (let i = 3; i <= 23; i += 5) {
    const row = rows[i]!
    parts.add(
      chrome,
      round(
        [
          [0, 0.005],
          [0.006, 0.004],
          [0.008, -0.002],
        ],
        row[2]!,
        vec(0, 0.35, 1),
        8,
      ),
    )
  }
  // Chrome strip along the edge of the opening
  parts.add(
    chrome,
    sweep(
      line.map((station) => ({ ...station, at: station.at.clone().add(vec(0, 0.009, 0.118)) })),
      oval(0.009, 0.008, 6),
      { closed: true },
    ),
  )
}
