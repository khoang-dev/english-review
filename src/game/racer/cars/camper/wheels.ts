import { CircleGeometry, Group } from 'three'
import type { BufferGeometry } from 'three'
import { weld } from '../../kit/geometry'
import type { CarWheel } from '../../types'
import { Parts, turned } from './forms'
import type { Looks } from './looks'

/**
 * Steel wheels with a hub cap and whitewall tyres. The kit's wheels show spokes and brakes; these
 * are closed discs, so they come with a third of the triangles.
 */

export const RADIUS = 0.33
const RIM = 0.2

export function createWheel({ rubber, seal, top, chrome }: Looks, side: 1 | -1, front: boolean) {
  const parts = new Parts()
  // Made to look along +z, then turned to the side of the van
  const add = (material: Looks[keyof Looks], geometry: BufferGeometry) =>
    parts.add(material, geometry.rotateY((side * Math.PI) / 2))
  add(
    rubber,
    turned(
      [
        [0, -0.05],
        [RIM, -0.075],
        [0.222, -0.091],
        [0.285, -0.095],
        [0.32, -0.08],
        [RADIUS, -0.06],
        [RADIUS, -0.032],
        [RADIUS - 0.009, -0.026],
        [RADIUS, -0.02],
        [RADIUS, 0.02],
        [RADIUS - 0.009, 0.026],
        [RADIUS, 0.032],
        [RADIUS, 0.06],
        [0.32, 0.08],
        [0.285, 0.095],
        [0.222, 0.091],
        [RIM, 0.072],
      ],
      40,
    ),
  )
  add(
    seal,
    turned(
      [
        [0.284, 0.0965],
        [0.252, 0.0965],
        [0.217, 0.0905],
      ],
      40,
    ),
  )
  add(
    chrome,
    turned(
      [
        [0.205, 0.076],
        [0.2, 0.089],
        [0.186, 0.084],
        [0.18, 0.066],
      ],
      32,
    ),
  )
  add(
    top,
    turned(
      [
        [0.184, 0.074],
        [0.166, 0.054],
        [0.126, 0.048],
        [0.098, 0.062],
        [0.07, 0.066],
      ],
      28,
    ),
  )
  add(
    chrome,
    turned(
      [
        [0.09, 0.061],
        [0.086, 0.078],
        [0.06, 0.096],
        [0.028, 0.105],
        [0, 0.107],
      ],
      24,
    ),
  )
  // Holes around the disc: without them nobody would see the wheel turn
  for (let i = 0; i < 8; i++)
    add(
      rubber,
      new CircleGeometry(0.0135, 10)
        .scale(1.5, 1, 1)
        .translate(0, 0.146, 0.0535)
        .rotateZ((i / 8) * Math.PI * 2),
    )
  const spin = weld(parts.group)
  const steer = new Group().add(spin)
  return { steer, spin, front, radius: RADIUS } satisfies CarWheel
}
