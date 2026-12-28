import { LatheGeometry, Vector2, Vector3 } from 'three'
import type { Material } from 'three'
import { pipe, softBox } from '../../kit/geometry'
import type { Trims } from '../../kit/materials'
import { STRIPE } from './body'
import {
  TAIL,
  WHEELS,
  baseX,
  crease,
  place,
  roof,
  round,
  roundFrom,
  roundTo,
  side,
  sill,
  top,
  topY,
  windowFoot,
} from './form'
import { fill, outline } from './shapes'
import type { Flat, Parts } from './shapes'
import { band, bead, ease, net, sheet, steps } from './surface'
import type { Spot } from './surface'

/** Scoops, gaps between the panels, handles, mirrors, wipers and side markers. */

const MOUTH = -1.58
const SCOOP_END = -0.84
const FLAT = STRIPE[1]

/** The scoop on the bonnet; both stripes run over it. */
function bonnetScoop(parts: Parts, coat: Material, stripes: Material, trims: Trims) {
  const height = (z: number) => 0.088 * (1 - ease((z - MOUTH - 0.12) / (SCOOP_END - MOUTH - 0.12)))
  const lean = (z: number, h: number) => 0.32 * h * ease((MOUTH + 0.3 - z) / 0.3)
  // `v` up to 0 is the flat top, then the wall down to the bonnet at 1
  const at = (z: number, x: number, v: number, inset = 0) => {
    const angle = (Math.max(0, v) * Math.PI) / 2
    const out = x + (0.056 - inset) * Math.sin(angle) ** 0.8
    const h = Math.max(0, height(z) - inset * 1.2) * Math.max(0, Math.cos(angle)) ** 0.75
    return place(out, topY(z, out) + h - (v >= 1 ? 0.002 : 0), z - lean(z, h))
  }
  const zs = [MOUTH, MOUTH + 0.05, ...steps(MOUTH + 0.12, SCOOP_END, 9)]
  const flat = net(
    zs.map((z) =>
      [0, STRIPE[0], 0.17, FLAT].map((x) => {
        const e = 1e-3
        const dz = at(z + e, x, 0).sub(at(z - e, x, 0))
        const dx = at(z, x + e, 0).sub(at(z, Math.max(0, x - e), 0))
        return { at: at(z, x, 0), up: dz.cross(dx).normalize() }
      }),
    ),
    (_, column) => column > 0,
  )
  const strip = net(
    zs.map((z) => [0, STRIPE[0]].map((x) => ({ at: at(z, x, 0), up: new Vector3(0, 1, 0) }))),
  )
  const walls = sheet((z, v) => at(z, FLAT, v), zs, [0, 0.15, 0.3, 0.5, 0.7, 0.88, 1])
  parts.both(stripes, flat)
  parts.both(coat, strip, walls)

  // Rolled edge of the mouth and the dark throat behind it
  const ring = [
    ...[0, STRIPE[0], 0.17].map((x) => [x, 0] as const),
    ...steps(0, 1, 6).map((v) => [FLAT, v] as const),
  ]
  const edge = ring.map(([x, v]) => at(MOUTH, x, v))
  const inner = ring.map(([x, v]) => at(MOUTH, x, v, 0.012))
  const deep = ring.map(([x, v]) => at(MOUTH + 0.26, x, v, 0.016))
  const front = new Vector3(0, 0, -1)
  const down = (points: Vector3[]) =>
    points.map((point) => ({ at: point, up: new Vector3(-point.x, -0.4, 0).normalize() }))
  parts.both(
    coat,
    net([edge.map((p) => ({ at: p, up: front })), inner.map((p) => ({ at: p, up: front }))]),
  )
  parts.both(trims.dark, net([down(inner), down(deep)]))
  const bottom = ring.map(([x], j) => {
    const { x: across, z } = inner[j]!
    return { at: new Vector3(Math.max(x, across), topY(z, across) + 0.003, z), up: front }
  })
  parts.both(
    trims.dark,
    net([
      deep.map((p) => ({ at: p, up: front })),
      deep.map((p) => ({ at: new Vector3(p.x, topY(p.z, p.x), p.z), up: front })),
    ]),
    net([
      bottom.map((spot) => ({ at: spot.at, up: new Vector3(0, 1, 0) })),
      deep.map((p) => ({
        at: new Vector3(p.x, topY(p.z, p.x) + 0.003, p.z),
        up: new Vector3(0, 1, 0),
      })),
    ]),
  )
  for (const y of [0.026, 0.05])
    parts.both(
      trims.gloss,
      sheet(
        (x, v) => place(x, topY(MOUTH, x) + y + v * 0.006, MOUTH + 0.03),
        steps(0, 0.315, 3),
        [0, 1],
        true,
      ),
    )
}

/** An air intake in front of the rear wheel, grown out of the hip. */
function sideScoop(parts: Parts, coat: Material, trims: Trims) {
  const from = 0.735
  const length = 0.36
  const half = (a: number) => 0.088 - 0.036 * a
  const centre = (a: number) => 0.672 + 0.115 * a
  const at = (a: number, angle: number, inset = 0) => {
    const across = Math.sign(Math.cos(angle)) * Math.abs(Math.cos(angle)) ** 0.62
    const lift = 0.05 * (1 - ease(a * 0.97)) * Math.max(0, Math.sin(angle)) ** 0.62
    const y = centre(a) - across * (half(a) - inset)
    const z = from + a * length - 0.6 * lift * (1 - a)
    return side(z, y, Math.max(-0.002, lift - inset - 0.0025 * a)).at
  }
  const angles = [0, 0.14, 0.35, 0.7, 1.15, Math.PI / 2]
  const around = [
    ...angles,
    ...angles
      .slice(0, -1)
      .map((v) => Math.PI - v)
      .reverse(),
  ]
  const skin = sheet(at, steps(0, 1, 9), around, true)
  parts.both(coat, skin)
  const looks = new Vector3(0.25, 0, -1).normalize()
  parts.both(
    coat,
    net([
      around.map((v) => ({ at: at(0, v), up: looks })),
      around.map((v) => ({ at: at(0, v, 0.008), up: looks })),
    ]),
  )
  parts.both(
    trims.dark,
    net([
      around.map((v) => ({ at: at(0, v, 0.008), up: looks })),
      around.map((v) => ({ at: side(from + 0.03, centre(0) - Math.cos(v) * 0.076).at, up: looks })),
    ]),
  )
  // The hollow that leads into it
  const hollow = outline([
    [from + 0.02, centre(0) - 0.077, 0.004],
    [from + 0.02, centre(0) + 0.077, 0.004],
    [from - 0.05, centre(0) + 0.06, 0.025],
    [from - 0.05, centre(0) - 0.06, 0.025],
  ])
  parts.both(
    trims.gloss,
    fill(hollow, (z, y) => side(z, y, 0.0016), 1),
  )
}

/** Over the shoulder at `z`, from the cabin outwards and down to where the side begins. */
const across = (z: number, inner: number): Spot[] => [
  ...steps(inner, roundTo(z), 2).map((x) => top(z, x)),
  ...[0.75, 0.5, 0.25].map((t) => round(z, t)),
  side(z, roundFrom(z)),
]

function gaps(parts: Parts, trims: Trims) {
  const width = 0.0055
  const line = (path: Spot[]) => band(path, width)
  const low = (z: number) => sill(z) + 0.085
  const front = -0.475
  const back = 0.655
  const onSide = (points: Flat[]) => points.map(([z, y]) => side(z, y))
  const arc = (z: number, turn: 1 | -1): Flat[] =>
    steps(0, Math.PI / 2, 4).map((angle) => [
      z + turn * 0.05 * (1 - Math.cos(angle)),
      low(z) + 0.05 * (1 - Math.sin(angle)),
    ])
  // With points close to the crease, where the skin bends
  const edge = (z: number, lean: number) =>
    [
      roundFrom(z),
      ...steps(crease(z) + 0.01, crease(z) - 0.01, 2),
      ...steps(crease(z) - 0.08, low(z) + 0.05, 5),
    ].map((y): Flat => [z + lean * ((roundFrom(z) - y) / 0.6), y])
  const door = [
    ...across(front, baseX(front)),
    ...onSide([
      ...edge(front, 0.02).slice(1),
      ...arc(front + 0.02, 1).slice(1),
      ...steps(front + 0.12, back - 0.12, 8).map((z): Flat => [z, low(z)]),
      ...arc(back - 0.02, -1)
        .slice(0, -1)
        .reverse(),
      ...edge(back, -0.02).reverse().slice(1),
    ]),
    ...across(back, baseX(back)).reverse().slice(1),
  ]
  parts.both(trims.dark, line(door))
  // Between fender and apron at the front, quarter and apron at the rear
  for (const z of [-2.0, 2.04])
    parts.both(
      trims.dark,
      line(steps(0.53 + (z > 0 ? 0.03 : 0), sill(z) + 0.004, 4).map((y) => side(z, y))),
    )

  // Bonnet
  const cowl = (x: number) => windowFoot(x, -1) - 0.075
  const wide = 0.7
  const bonnet = [
    ...steps(-2.27, cowl(wide) - 0.05, 12).map((z) => top(z, wide - 0.03 * ease((-1.9 - z) / 0.4))),
    ...steps(0.05, 0, 3)
      .slice(1)
      .map((t) => top(cowl(wide) - t * 0.6, wide - 0.05 + t * 0.6)),
    ...steps(wide - 0.08, 0, 8).map((x) => top(cowl(x), x)),
  ]
  parts.both(trims.dark, line(bonnet))
  // Air slots in front of the windscreen
  for (const x of steps(0.16, 0.58, 5)) {
    const z = cowl(x) + 0.035
    parts.both(
      trims.dark,
      fill(
        outline([
          [z - 0.007, x - 0.032, 0.006],
          [z + 0.007, x - 0.032 + 0.002, 0.006],
          [z + 0.013, x + 0.032, 0.006],
          [z - 0.001, x + 0.032, 0.006],
        ]),
        (a, b) => top(a, b, 0.0016),
        1,
      ),
    )
  }
  // Boot lid
  const lid = [
    ...steps(0, 0.6, 5).map((x) => top(1.9, x)),
    top(1.905, 0.632),
    top(1.93, 0.655),
    ...steps(1.98, TAIL, 6).map((z) => top(z, 0.66)),
  ]
  parts.both(trims.dark, line(lid))
}

function handlesAndMirrors(parts: Parts, coat: Material, trims: Trims) {
  // Handle: a bar over a small bowl
  const high = (z: number) => (crease(z) + roundFrom(z)) / 2 + 0.002
  const bowl = outline([
    [0.44, high(0.44) - 0.017, 0.015],
    [0.575, high(0.575) - 0.017, 0.015],
    [0.575, high(0.575) + 0.017, 0.015],
    [0.44, high(0.44) + 0.017, 0.015],
  ])
  parts.both(
    trims.gloss,
    fill(bowl, (z, y) => side(z, y, 0.0018), 1),
  )
  parts.both(
    trims.chrome,
    bead(
      steps(0.428, 0.587, 8).map((z) => side(z, high(z), 0.006)),
      0.017,
      0.013,
      { sides: 5 },
    ),
  )

  const at = new Vector3(0.934, 0.978, -0.29)
  const shell = [
    [0, -0.092],
    [0.022, -0.086],
    [0.042, -0.066],
    [0.056, -0.034],
    [0.061, 0],
    [0.058, 0.01],
    [0.053, 0.008],
  ].map(([radius, out]) => new Vector2(radius, out))
  const pose = (geometry: LatheGeometry) =>
    geometry
      .rotateX(Math.PI / 2)
      .scale(1, 0.72, 1)
      .rotateY(-0.12)
      .translate(at.x, at.y, at.z)
  parts.both(coat, pose(new LatheGeometry(shell, 20)))
  parts.both(
    trims.chrome,
    pose(new LatheGeometry([new Vector2(0.054, 0.007), new Vector2(0, 0.004)], 20)),
    pipe(
      [
        [0.846, 0.895, -0.3],
        [0.87, 0.93, -0.302],
        [0.915, 0.962, -0.305],
      ],
      0.011,
      6,
      6,
    ),
  )
}

/** A lamp lying on the side of the body, `[z, y]` of its middle. */
function marker(parts: Parts, z: number, y: number, material: Material, trims: Trims) {
  const loop = outline([
    [z - 0.055, y - 0.018, 0.012],
    [z + 0.055, y - 0.018, 0.012],
    [z + 0.055, y + 0.018, 0.012],
    [z - 0.055, y + 0.018, 0.012],
  ])
  parts.both(
    material,
    fill(loop, (a, b) => side(a, b, 0.005), 1),
  )
  parts.both(
    trims.chrome,
    bead(
      loop.map(([a, b]) => side(a, b)),
      0.009,
      0.008,
      { closed: true, sides: 3 },
    ),
  )
}

export function buildDetails(parts: Parts, coat: Material, stripes: Material, trims: Trims) {
  bonnetScoop(parts, coat, stripes, trims)
  sideScoop(parts, coat, trims)
  gaps(parts, trims)
  handlesAndMirrors(parts, coat, trims)
  marker(parts, -2.02, 0.625, trims.indicator, trims)
  marker(parts, 2.0, 0.735, trims.taillight, trims)

  // Bright strip along the sill
  const from = WHEELS.front.z + WHEELS.front.opening + 0.06
  const to = WHEELS.rear.z - WHEELS.rear.opening - 0.06
  parts.both(
    trims.chrome,
    bead(
      steps(from, to, 14).map((z) => side(z, sill(z) + 0.035)),
      0.026,
      0.008,
    ),
  )
  // Bonnet pins
  parts.both(
    trims.chrome,
    new LatheGeometry(
      [
        [0.026, -0.003],
        [0.024, 0.003],
        [0.009, 0.004],
        [0.007, 0.011],
        [0, 0.012],
      ].map(([radius, up]) => new Vector2(radius, up)),
      16,
    ).translate(0.47, topY(-2.08, 0.47), -2.08),
  )
  // Wipers
  for (const [x, reach] of [
    [-0.12, 0.42],
    [0.42, 0.4],
  ] as const) {
    const path = steps(0, 1, 8).map((t) => {
      const across = x - reach * t
      return roof(windowFoot(across, -1) + 0.035 + 0.05 * t, across, 0.012)
    })
    parts.add(trims.plastic, bead(path, 0.013, 0.01, { sides: 3 }))
  }
  parts.add(trims.plastic, softBox(1.1, 0.1, 1.9, 0.04, 1).translate(0, 0.2, -0.05))
}
