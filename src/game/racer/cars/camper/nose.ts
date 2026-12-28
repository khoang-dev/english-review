import { ExtrudeGeometry, PlaneGeometry, Shape, Vector3 } from 'three'
import { mirror, pipe, softBox } from '../../kit/geometry'
import { facing, print } from './art'
import { mount, sweep, turned } from './forms'
import type { Parts } from './forms'
import type { Looks } from './looks'
import { noseS, sideS, skinAt } from './skin'
import type { Spot } from './skin'

/** The friendly face: lamps, indicators, the sun badge, wipers and bumper. */

/** Turns a spot towards a direction: lamps look ahead more than the round body does. */
export function aim({ point, normal }: Spot, towards: Vector3, share: number): Spot {
  return { point, normal: normal.lerp(towards, share).normalize() }
}

const BLADE = [
  [-0.056, -0.03],
  [-0.066, 0.002],
  [-0.046, 0.019],
  [0, 0.025],
  [0.046, 0.019],
  [0.066, 0.002],
  [0.056, -0.03],
] as const

/** A chrome blade around one end of the van; its ends taper and tuck in. */
export function bumper(from: number, to: number, y: number): Spot[] {
  const steps = 32
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const end = Math.min(1, Math.min(t, 1 - t) * 9)
    const { point, normal } = skinAt(from + (to - from) * t, y)
    normal.setY(0).normalize()
    return { point: point.addScaledVector(normal, 0.03 + 0.045 * end), normal }
  })
}
export const blade = (path: Spot[]) =>
  sweep(path, BLADE, {
    scale: (t) => 0.5 + 0.5 * Math.sin(Math.min(1, Math.min(t, 1 - t) * 11) * 1.57),
  })

/** An upright on the bumper, at both sides of the middle. */
export const overrider = ({ point, normal }: Spot) =>
  mount(softBox(0.052, 0.2, 0.06, 0.026, 1), {
    point: point.clone().addScaledVector(normal, 0.022),
    normal: normal.clone(),
  })

/** A sun with long and short rays. */
function sun(radius: number): ExtrudeGeometry {
  const shape = new Shape()
  const rays = 24
  for (let i = 0; i <= rays * 2; i++) {
    const angle = (i / (rays * 2)) * Math.PI * 2
    const long = i % 4 === 0
    const r = radius * (i % 2 ? 0.52 : long ? 1 : 0.76)
    if (i) shape.lineTo(Math.sin(angle) * r, Math.cos(angle) * r)
    else shape.moveTo(0, r)
  }
  return new ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: false })
}

export function buildNose(parts: Parts, looks: Looks) {
  const { coat, chrome, headlight, indicator, dark, rubber, print: printed } = looks
  const ahead = new Vector3(0, 0, -1)
  const lamp = () => aim(skinAt(noseS(0.585, 0.785), 0.785, 0.022), ahead, 0.62)
  parts.both(
    coat,
    mount(
      turned([
        [0.15, -0.14],
        [0.138, -0.03],
        [0.128, 0.004],
      ]),
      lamp(),
    ),
  )
  parts.both(
    chrome,
    mount(
      turned([
        [0.133, -0.004],
        [0.133, 0.012],
        [0.124, 0.026],
        [0.112, 0.026],
        [0.106, 0.008],
      ]),
      lamp(),
    ),
  )
  const lens = turned([
    [0.108, 0.01],
    [0.092, 0.03],
    [0.062, 0.043],
    [0.03, 0.05],
    [0, 0.052],
  ])
  parts.both(headlight, mount(print(facing(lens, 0.11), 'lens'), lamp()))

  // Indicators like small torpedoes
  const blink = () => aim(skinAt(noseS(0.655, 0.99), 0.99, 0.002), ahead, 0.45)
  parts.both(
    chrome,
    mount(
      turned(
        [
          [0.036, -0.012],
          [0.035, 0.012],
          [0.028, 0.018],
        ],
        20,
      ).scale(1.25, 1, 1),
      blink(),
    ),
  )
  parts.both(
    indicator,
    mount(
      turned(
        [
          [0.029, 0.016],
          [0.024, 0.036],
          [0.012, 0.046],
          [0, 0.048],
        ],
        20,
      ).scale(1.25, 1, 1),
      blink(),
    ),
  )

  // The badge: a sun on enamel in the colour of the van
  const badge = (lift: number) => skinAt(0, 0.905, lift)
  parts.add(
    coat,
    mount(
      turned([
        [0.122, 0],
        [0, 0.004],
      ]),
      badge(0.006),
    ),
  )
  parts.add(
    chrome,
    mount(
      turned(
        [
          [0.136, -0.004],
          [0.135, 0.01],
          [0.128, 0.015],
          [0.12, 0.011],
          [0.118, 0.002],
        ],
        32,
      ),
      badge(0.002),
    ),
    mount(sun(0.104), badge(0.008)),
    mount(
      turned(
        [
          [0.046, 0.004],
          [0.04, 0.014],
          [0.022, 0.02],
          [0, 0.022],
        ],
        24,
      ),
      badge(0.008),
    ),
  )

  // Wipers, resting along the lower edge of the windscreen
  const wiper = (x: number, y: number, lift: number) => skinAt(noseS(x, y), y, lift).point.toArray()
  parts.both(chrome, pipe([wiper(0.13, 1.15, 0.012), wiper(0.36, 1.262, 0.02)], 0.0055, 5, 2))
  parts.both(
    rubber,
    pipe(
      [wiper(0.16, 1.268, 0.006), wiper(0.36, 1.258, 0.006), wiper(0.56, 1.25, 0.006)],
      0.007,
      5,
      6,
    ),
  )

  const end = sideS(-1.7, 0.45)
  const path = bumper(-end, end, 0.45)
  parts.add(chrome, blade(path))
  parts.both(chrome, overrider(skinAt(noseS(0.4, 0.45), 0.45, 0.075)))
  parts.add(dark, mount(softBox(0.42, 0.122, 0.012, 0.004, 1), skinAt(0, 0.47, 0.114)))
  const words = print(new PlaneGeometry(0.41, 0.112), 'plate')
  parts.add(printed, mount(words, skinAt(0, 0.47, 0.1225)))

  buildMirrors(parts, looks)
}

function buildMirrors(parts: Parts, { chrome }: Looks) {
  const foot = skinAt(sideS(-1.66, 1.13), 1.13).point
  const head = new Vector3(1.03, 1.36, -1.64)
  const stalk = pipe(
    [foot.toArray(), [foot.x + 0.1, 1.17, -1.67], [head.x - 0.02, 1.27, -1.655], head.toArray()],
    0.008,
    6,
    10,
  )
  const back = turned(
    [
      [0.074, 0],
      [0.07, 0.022],
      [0.045, 0.04],
      [0, 0.046],
    ],
    20,
  )
  const glass = turned(
    [
      [0.074, 0],
      [0.066, 0.008],
      [0.062, 0.002],
      [0, 0.002],
    ],
    24,
  )
  const housing = mount(back, { point: head, normal: new Vector3(0.1, 0, -1).normalize() })
  const face = mount(glass, { point: head, normal: new Vector3(-0.22, 0.02, 1).normalize() })
  for (const piece of [stalk, housing, face]) parts.add(chrome, piece, mirror(piece))
}
