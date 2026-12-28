import { Group, LatheGeometry, Mesh, Vector2 } from 'three'
import type { BufferGeometry, Material } from 'three'
import { softBox, weld } from '../../kit/geometry'
import type { CarWheel } from '../../types'
import type { Add, Looks } from './looks'
import { Blade, arm, both, steps } from './surface'

/** Slicks on magnesium rims, and the carbon arms that hold them. */

const RADIUS = 0.35
const RIM = 0.235
export const AXLES = { front: { z: -1.58, width: 0.305 }, rear: { z: 1.82, width: 0.39 } }

/** A ring turned round the x axis; it faces outwards where `x` grows. */
function turned(profile: [radius: number, x: number][], segments = 44): BufferGeometry {
  return new LatheGeometry(
    profile.map(([radius, x]) => new Vector2(radius, x)),
    segments,
  ).rotateZ(-Math.PI / 2)
}

/** The tyre; `v` says which line of its picture belongs to each point of the outline. */
function tyre(half: number): BufferGeometry {
  const outline: [radius: number, x: number, v: number][] = [
    [RIM - 0.006, -half * 0.86, 0.99],
    [RIM + 0.012, -half * 0.96, 0.985],
    [RIM + 0.05, -half, 0.98],
    [RADIUS - 0.03, -half * 0.985, 0.975],
    [RADIUS - 0.01, -half * 0.93, 0.965],
    [RADIUS - 0.002, -half * 0.84, 0.94],
    [RADIUS - 0.0005, -half * 0.5, 0.84],
    [RADIUS, 0, 0.74],
    [RADIUS - 0.0005, half * 0.5, 0.64],
    [RADIUS - 0.002, half * 0.84, 0.54],
    [RADIUS - 0.01, half * 0.93, 0.5],
    [RADIUS - 0.03, half * 0.985, 0.4],
    [RIM + 0.05, half, 0.23],
    [RIM + 0.012, half * 0.96, 0.06],
    [RIM - 0.006, half * 0.86, 0.01],
  ]
  const geometry = turned(
    outline.map(([radius, x]) => [radius, x]),
    52,
  )
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, -2 * uv.getX(i), outline[i % outline.length]![2])
  return geometry
}

/** Colours a part like the ring on the tyre, by pointing at that spot of the picture. */
function ringColoured(geometry: BufferGeometry): BufferGeometry {
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.2, 0.285)
  return geometry
}

export function createSlick(looks: Looks, side: 1 | -1, front: boolean): CarWheel {
  const { z, width } = front ? AXLES.front : AXLES.rear
  const half = width / 2
  const face = half - 0.022
  const turning = new Group()
  const still = new Group()
  const put = (group: Group, material: Material, ...geometries: BufferGeometry[]) =>
    group.add(...geometries.map((geometry) => new Mesh(geometry, material)))

  put(turning, looks.tyre, tyre(half))
  // Nine pairs of spokes: two are made, the others are copies turned further
  const pairOf = [-0.012, 0.012].map((lean) => {
    const rib = (y: number, x: number, across: number, sideways: number) => ({
      a: [x, y, sideways - across] as const,
      b: [x, y, sideways + across] as const,
      thick: 0.02,
    })
    return new Blade(
      [
        rib(0.045, face - 0.07, 0.011, lean),
        rib(0.12, face - 0.05, 0.008, lean * 1.6),
        rib(0.19, face - 0.008, 0.007, lean * 2.2),
        rib(0.228, face - 0.004, 0.012, lean * 2.4),
      ],
      true,
    ).mesh(2, 1, false)
  })
  const spokes = steps(8, 0, (8 / 9) * Math.PI * 2).flatMap((angle) =>
    pairOf.map((spoke) => spoke.clone().rotateX(angle)),
  )
  put(
    turning,
    looks.rim,
    ...spokes,
    // The well of the rim, open to the outside, and its lip
    turned([
      [RIM - 0.004, half * 0.9],
      [RIM - 0.008, face - 0.012],
      [RIM - 0.022, face - 0.03],
      [RIM - 0.026, -half * 0.5],
    ]),
    turned(
      [
        [0.058, face - 0.085],
        [0.056, face - 0.058],
        [0.036, face - 0.05],
        [0.03, face - 0.03],
        [0, face - 0.028],
      ],
      24,
    ),
  )
  put(
    turning,
    looks.tyre,
    ringColoured(
      turned(
        [
          [0.024, face - 0.03],
          [0.022, face - 0.008],
          [0.013, face - 0.006],
          [0, face - 0.02],
        ],
        6,
      ),
    ),
  )

  // Drum, duct and disc stand still while the wheel turns
  put(
    still,
    looks.carbon,
    turned(
      [
        [0, -half - 0.014],
        [0.08, -half - 0.014],
        [0.165, -half + 0.004],
        [0.205, -half * 0.86],
        [0.207, -half * 0.3],
      ],
      36,
    ),
    turned(
      [
        [0.207, -half * 0.3],
        [0, -half * 0.3],
      ],
      36,
    ),
    softBox(0.06, 0.12, 0.12, 0.02, 2).translate(-half - 0.012, 0.02, -side * 0.1),
    softBox(0.06, 0.13, 0.07, 0.015, 2).translate(half * 0.08, 0, side * 0.145),
  )
  put(
    still,
    looks.disc,
    turned(
      [
        [0.162, half * 0.02],
        [0.162, half * 0.2],
        [0.07, half * 0.2],
      ],
      36,
    ),
  )

  // The left wheel is the right one turned round
  const facing = (source: Group) => {
    const holder = new Group()
    if (side < 0) source.rotation.y = Math.PI
    holder.add(source)
    return weld(holder)
  }
  const steer = new Group()
  const spin = facing(turning)
  steer.add(facing(still), spin)
  steer.position.set(side * (1 - half), RADIUS, z)
  return { steer, spin, front, radius: RADIUS }
}

/** Wishbones, push rods, track rods and drive shafts, from the body into the hubs. */
export function addSuspension(add: Add, looks: Looks) {
  add(
    looks.carbon,
    ...[
      // Front: upper and lower wishbone, push rod, track rod
      arm([0.1, 0.462, -1.8], [0.74, 0.478, -1.58], 0.062, 0.015),
      arm([0.14, 0.51, -1.3], [0.74, 0.478, -1.57], 0.055, 0.015),
      arm([0.09, 0.305, -1.84], [0.76, 0.22, -1.6], 0.062, 0.015),
      arm([0.13, 0.29, -1.26], [0.76, 0.22, -1.57], 0.055, 0.015),
      arm([0.1, 0.5, -1.56], [0.73, 0.245, -1.6], 0.04, 0.017),
      arm([0.1, 0.44, -1.9], [0.74, 0.44, -1.73], 0.05, 0.013),
      // Rear: the same, and a toe link
      arm([0.08, 0.47, 1.52], [0.68, 0.49, 1.8], 0.055, 0.016),
      arm([0.06, 0.455, 2.04], [0.68, 0.49, 1.85], 0.055, 0.016),
      arm([0.12, 0.27, 1.42], [0.68, 0.225, 1.8], 0.06, 0.016),
      arm([0.05, 0.3, 2.08], [0.68, 0.225, 1.85], 0.06, 0.016),
      arm([0.08, 0.27, 1.64], [0.66, 0.46, 1.8], 0.04, 0.018),
      arm([0.04, 0.365, 2.1], [0.68, 0.36, 1.98], 0.045, 0.014),
    ].map(both),
  )
  add(looks.titanium, both(arm([0.06, 0.375, 1.82], [0.68, 0.35, 1.82], 0.045, 0.038)))
}
