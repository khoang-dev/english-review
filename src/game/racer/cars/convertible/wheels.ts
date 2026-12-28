import { CylinderGeometry, Group, Mesh } from 'three'
import type { BufferGeometry } from 'three'
import { softBox, weld } from '../../kit/geometry'
import type { CarWheel } from '../../types'
import { tint } from './materials'
import type { Materials } from './materials'
import { bar, round, vec } from './shapes'

/** Chrome wire wheels with a slim white band on the tyre. */

const RADIUS = 0.32
const HALF = 0.095
const RIM = 0.212
const OUT = vec(1, 0, 0)

function spokes(): BufferGeometry[] {
  const count = 32
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2
    const outer = i % 2 === 0
    // They leave the hub sideways and cross their neighbours
    const lean = (i % 4 < 2 ? 1 : -1) * 0.42
    const [hub, rim] = [outer ? 0.036 : 0.05, RIM - 0.018]
    const from = [outer ? 0.062 : -0.01, Math.cos(angle + lean) * hub, Math.sin(angle + lean) * hub]
    const to = [outer ? 0.022 : 0.05, Math.cos(angle) * rim, Math.sin(angle) * rim]
    return bar([from, to] as [[number, number, number], [number, number, number]], 0.0076, 0.0076, {
      steps: 1,
      sides: 4,
      reference: OUT,
    })
  })
}

function rolling({ chrome, cloth }: Materials): Group {
  const group = new Group()
  const add = (geometry: BufferGeometry, material = chrome) =>
    group.add(new Mesh(geometry, material))
  const middle = vec(0, 0, 0)
  const wall = RADIUS - RIM
  const tyre = round(
    [
      [RIM - 0.004, HALF * 0.74],
      [RIM + wall * 0.14, HALF * 0.93],
      [RIM + wall * 0.26, HALF * 0.985],
      [RIM + wall * 0.262, HALF * 0.995],
      [RIM + wall * 0.42, HALF * 1.01],
      [RIM + wall * 0.422, HALF],
      [RIM + wall * 0.62, HALF * 0.98],
      [RIM + wall * 0.86, HALF * 0.85],
      [RADIUS - 0.003, HALF * 0.66],
      [RADIUS, HALF * 0.5],
      [RADIUS, HALF * 0.24],
      [RADIUS - 0.009, HALF * 0.2],
      [RADIUS, HALF * 0.16],
      [RADIUS, -HALF * 0.16],
      [RADIUS - 0.009, -HALF * 0.2],
      [RADIUS, -HALF * 0.24],
      [RADIUS, -HALF * 0.5],
      [RIM + wall * 0.86, -HALF * 0.85],
      [RIM + wall * 0.5, -HALF],
      [RIM - 0.004, -HALF * 0.74],
    ],
    middle,
    OUT,
    28,
  )
  tint(tyre, '#17181b')
  // The white band
  const [position, color] = [tyre.getAttribute('position'), tyre.getAttribute('color')]
  for (let i = 0; i < position.count; i++) {
    const away = Math.hypot(position.getY(i), position.getZ(i)) - RIM
    const white = position.getX(i) > 0 && away > wall * 0.2615 && away < wall * 0.4205
    if (white) color.setXYZ(i, 0.78, 0.75, 0.68)
  }
  add(tyre, cloth)
  add(
    round(
      [
        [RIM - 0.012, HALF * 0.64],
        [RIM - 0.002, HALF * 0.83],
        [RIM + 0.004, HALF * 0.86],
        [RIM + 0.006, HALF * 0.8],
      ],
      middle,
      OUT,
      28,
    ),
  )
  add(
    round(
      [
        [RIM - 0.02, -HALF * 0.75],
        [RIM - 0.024, -HALF * 0.1],
        [RIM - 0.03, HALF * 0.15],
        [RIM - 0.024, HALF * 0.4],
        [RIM - 0.012, HALF * 0.64],
      ],
      middle,
      OUT,
      28,
    ),
  )
  for (const spoke of spokes()) add(spoke)
  // Hub and the two-eared nut that holds the wheel
  add(
    round(
      [
        [0, 0.112],
        [0.014, 0.109],
        [0.02, 0.1],
        [0.031, 0.093],
        [0.034, 0.08],
        [0.04, 0.07],
        [0.042, 0.055],
        [0.036, 0.03],
        [0.052, 0],
        [0.054, -0.03],
      ],
      middle,
      OUT,
      12,
    ),
  )
  add(softBox(0.014, 0.128, 0.026, 0.006, 1).translate(0.099, 0, 0))
  return group
}

function standing({ alloy, dark }: Materials): Group {
  const group = new Group()
  group.add(
    new Mesh(
      new CylinderGeometry(0.105, 0.105, 0.022, 20).rotateZ(Math.PI / 2).translate(-0.035, 0, 0),
      alloy,
    ),
    // Dark behind the spokes, so that they stand out
    new Mesh(
      new CylinderGeometry(0.19, 0.19, 0.01, 20).rotateZ(Math.PI / 2).translate(-0.06, 0, 0),
      dark,
    ),
  )
  return group
}

/** Four wheels that share their shapes; those on the left are turned around. */
export function createWheels(
  materials: Materials,
  axles: readonly number[],
  x: number,
): CarWheel[] {
  const [turning, still] = [weld(rolling(materials)), weld(standing(materials))]
  return axles.flatMap((z) =>
    [1, -1].map((side): CarWheel => {
      const [steer, spin] = [new Group(), new Group()]
      const facing = (source: Group) => {
        const copy = source.clone()
        if (side < 0) copy.rotation.y = Math.PI
        return copy
      }
      spin.add(facing(turning))
      steer.add(facing(still), spin)
      steer.position.set(side * x, RADIUS, z)
      return { steer, spin, front: z < 0, radius: RADIUS }
    }),
  )
}
