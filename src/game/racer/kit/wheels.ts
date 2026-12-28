import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  RingGeometry,
  Vector2,
} from 'three'
import type { BufferAttribute, BufferGeometry, Material } from 'three'
import type { CarWheel } from '../types'
import { softBox, weld } from './geometry'
import type { Trims } from './materials'

/** Wheels with rubber, rim, brake disc and caliper. The outer face looks towards +x. */

export type RimStyle = 'sport' | 'twin' | 'mesh' | 'classic' | 'offroad' | 'slick' | 'retro'

export interface WheelOptions {
  /** Outer radius of the tyre and its width. */
  radius: number
  width: number
  /** Radius of the rim; the rest is rubber. */
  rim: number
  style: RimStyle
  trims: Trims
  /** Colour of the spokes; aluminium when left out. */
  spokes?: Material
  /** Brake caliper. */
  caliper?: Material
  /** The left wheels look the other way. */
  side: 1 | -1
  front: boolean
}

/** A closed ring turned around the x axis; profile points are [distance from the middle, x]. */
function turned(profile: [radius: number, x: number][], segments = 40): BufferGeometry {
  const geometry = new LatheGeometry(
    profile.map(([radius, x]) => new Vector2(radius, x)),
    segments,
  )
  return geometry.rotateZ(-Math.PI / 2)
}

function tyre(radius: number, width: number, rim: number, style: RimStyle): BufferGeometry {
  const half = width / 2
  const wall = radius - rim
  const groove = style === 'slick' ? 0 : style === 'offroad' ? 0.022 : 0.009
  const tread: [number, number][] = []
  const bands = style === 'slick' ? 1 : 3
  for (let i = 0; i < bands; i++) {
    const from = -half * 0.78 + (i / bands) * half * 1.56
    const to = -half * 0.78 + ((i + 1) / bands) * half * 1.56
    const gap = bands > 1 ? half * 0.05 : 0
    tread.push(
      [radius - groove, from + 0.0001],
      [radius, from + gap],
      [radius, to - gap],
      [radius - groove, to - 0.0001],
    )
  }
  return turned(
    [
      [rim * 0.97, -half * 0.8],
      [rim + wall * 0.12, -half * 0.94],
      [rim + wall * 0.5, -half],
      [rim + wall * 0.82, -half * 0.95],
      [radius - wall * 0.05, -half * 0.84],
      ...tread,
      [radius - wall * 0.05, half * 0.84],
      [rim + wall * 0.82, half * 0.95],
      [rim + wall * 0.5, half],
      [rim + wall * 0.12, half * 0.94],
      [rim * 0.97, half * 0.8],
    ],
    44,
  )
}

/** A spoke from the hub to the rim along +y, narrower and deeper towards the hub. */
function spoke(rim: number, from: number, base: number, end: number, depth: number, dish: number) {
  const length = rim - from
  const geometry = softBox(depth, length, 1, 0.012, 1)
  const position = geometry.getAttribute('position') as BufferAttribute
  for (let i = 0; i < position.count; i++) {
    const t = position.getY(i) / length + 0.5
    position.setXYZ(
      i,
      position.getX(i) - dish * (1 - t) ** 1.6,
      from + t * length,
      position.getZ(i) * (base + (end - base) * t),
    )
  }
  geometry.computeVertexNormals()
  return geometry
}

export function createWheel(options: WheelOptions): CarWheel {
  const { radius, width, rim, style, trims, side, front } = options
  const spokes = options.spokes ?? trims.alloy
  const half = width / 2
  const steer = new Group()
  const turning = new Group()
  const add = (geometry: BufferGeometry, material: Material) => {
    const mesh = new Mesh(geometry, material)
    turning.add(mesh)
    return mesh
  }

  add(tyre(radius, width, rim, style), trims.rubber)
  // Inside of the rim, seen from within, and its polished lip
  add(
    turned([
      [rim * 0.95, half * 0.78],
      [rim * 0.9, half * 0.55],
      [rim * 0.9, -half * 0.3],
      [rim * 0.93, -half * 0.82],
    ]),
    trims.plastic,
  )
  add(
    turned([
      [rim * 0.915, half * 0.62],
      [rim * 0.94, half * 0.86],
      [rim * 0.985, half * 0.9],
      [rim * 1.005, half * 0.8],
    ]),
    style === 'offroad' || style === 'slick' ? spokes : trims.alloy,
  )

  const face = half * 0.74
  const wheelSpokes = (count: number, make: (i: number) => BufferGeometry[]) => {
    for (let i = 0; i < count; i++)
      for (const geometry of make(i))
        add(geometry.rotateX((i / count) * Math.PI * 2).translate(face, 0, 0), spokes)
  }
  const outer = rim * 0.95
  if (style === 'sport')
    wheelSpokes(5, () => [spoke(outer, rim * 0.12, rim * 0.34, rim * 0.2, 0.034, half * 0.42)])
  if (style === 'twin')
    wheelSpokes(5, () =>
      [-0.13, 0.13].map((angle) =>
        spoke(outer, rim * 0.14, rim * 0.15, rim * 0.1, 0.03, half * 0.45).rotateX(angle),
      ),
    )
  if (style === 'mesh')
    wheelSpokes(10, (i) => [
      spoke(outer, rim * 0.16, rim * 0.1, rim * 0.07, 0.026, half * 0.35).rotateX(
        i % 2 ? 0.1 : -0.1,
      ),
    ])
  if (style === 'slick')
    wheelSpokes(9, () => [spoke(outer, rim * 0.18, rim * 0.09, rim * 0.12, 0.02, half * 0.55)])
  if (style === 'classic') {
    wheelSpokes(5, () => [spoke(outer, rim * 0.18, rim * 0.42, rim * 0.3, 0.05, half * 0.28)])
    add(
      turned(
        [
          [0, face + 0.028],
          [rim * 0.16, face + 0.022],
          [rim * 0.2, face - 0.02],
        ],
        24,
      ),
      trims.chrome,
    )
  }
  if (style === 'offroad') {
    wheelSpokes(6, () => [spoke(outer, rim * 0.2, rim * 0.4, rim * 0.34, 0.045, half * 0.3)])
    // Chunky blocks around the tread
    for (let i = 0; i < 26; i++) {
      const block = new BoxGeometry(half * 0.62, 0.028, radius * 0.13)
      add(
        block
          .translate(i % 2 ? half * 0.56 : -half * 0.56, radius + 0.004, 0)
          .rotateX((i / 26) * Math.PI * 2),
        trims.rubber,
      )
    }
  }
  if (style === 'retro') {
    add(
      turned(
        [
          [0, face + 0.03],
          [rim * 0.32, face + 0.022],
          [rim * 0.42, face - 0.012],
          [rim * 0.62, face - 0.03],
          [rim * 0.93, face + 0.004],
        ],
        40,
      ),
      spokes,
    )
    add(
      turned(
        [
          [0, face + 0.062],
          [rim * 0.22, face + 0.05],
          [rim * 0.34, face + 0.02],
        ],
        32,
      ),
      trims.chrome,
    )
  }
  // Hub and bolts
  add(
    new CylinderGeometry(rim * 0.15, rim * 0.17, 0.04, 16)
      .rotateZ(-Math.PI / 2)
      .translate(face - 0.004, 0, 0),
    spokes,
  )
  if (style !== 'retro' && style !== 'slick')
    for (let i = 0; i < 5; i++)
      add(
        new CylinderGeometry(0.011, 0.011, 0.02, 6)
          .rotateZ(-Math.PI / 2)
          .translate(face + 0.02, rim * 0.095, 0)
          .rotateX((i / 5) * Math.PI * 2),
        trims.chrome,
      )

  // Brakes stand still while the wheel turns
  const still = new Group()
  still.add(
    new Mesh(
      new CylinderGeometry(rim * 0.74, rim * 0.74, 0.026, 28).rotateZ(Math.PI / 2),
      trims.alloy,
    ),
    new Mesh(
      new RingGeometry(0, rim * 0.9, 32).rotateY(Math.PI / 2).translate(-0.03, 0, 0),
      trims.dark,
    ),
  )
  const caliper = new Mesh(
    softBox(0.075, rim * 0.62, rim * 0.3, 0.02, 2),
    options.caliper ?? trims.gloss,
  )
  caliper.position.set(0.012, 0, side * (front ? 1 : -1) * rim * 0.6)
  still.add(caliper)

  // The left wheel is the right one turned round
  const facing = (source: Group) => {
    const holder = new Group()
    if (side < 0) source.rotation.y = Math.PI
    holder.add(source)
    return weld(holder)
  }
  const spin = facing(turning)
  steer.add(facing(still), spin)
  return { steer, spin, front, radius }
}
