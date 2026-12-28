import { IcosahedronGeometry, MathUtils, TorusGeometry } from 'three'
import type { BufferGeometry } from 'three'
import { softBox } from '../../kit/geometry'
import { print, tint } from './art'
import type { Tint } from './art'
import { sheet } from './forms'
import type { Flat, Parts } from './forms'
import type { Looks } from './looks'
import { PANES, REAR_PANE } from './shell'
import { skinAt, tailS } from './skin'

/** Behind the glass: curtains, seats, a bed and a string of little lamps. */

/** A curtain that hangs from the upper edge of a window at one side of it, tied back below. */
function curtain(from: Flat, inwardsBy: number): BufferGeometry {
  const [columns, rows] = [10, 3]
  const [top, bottom] = [1.625, 1.17]
  const cloth = sheet(
    Array.from({ length: rows + 1 }, (_, i) => {
      const down = i / rows
      const width = inwardsBy * (1 - 0.5 * Math.sin(Math.min(1, down * 1.25) * Math.PI) ** 2 * down)
      return Array.from({ length: columns + 1 }, (_, j) => {
        const fold = -0.052 + 0.011 * Math.sin((j / columns) * Math.PI * 6)
        const s = from[0] + (j / columns) * width
        return skinAt(s, MathUtils.lerp(top, bottom, down), fold)
      })
    }),
  )
  const uv = cloth.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.75, 1 - uv.getY(i))
  return print(cloth, 'curtain')
}

const boxed = (
  color: Tint,
  size: [number, number, number],
  at: [number, number, number],
  lean = 0,
  radius = 0.05,
) =>
  tint(
    softBox(...size, radius, 1)
      .rotateX(lean)
      .translate(...at),
    color,
  )

export function buildCabin(parts: Parts, { cabin, indicator }: Looks) {
  for (const { corners } of PANES.slice(2)) {
    const width = corners[3][0] - corners[0][0]
    parts.both(cabin, curtain(corners[0], width * 0.26), curtain(corners[3], -width * 0.26))
  }
  const [left, , , right] = REAR_PANE.corners
  parts.add(cabin, curtain([left[0] - 0.01, 0], 0.27), curtain([right[0] + 0.01, 0], -0.27))

  parts.add(
    cabin,
    boxed('carpet', [1.54, 0.04, 3.4], [0, 0.76, 0.02], 0, 0.01),
    boxed('leather', [1.4, 0.1, 0.24], [0, 1.09, -1.74], 0.2),
    boxed('seat', [1.34, 0.5, 0.13], [0, 1.09, -0.84], 0.14),
    boxed('piping', [1.36, 0.05, 0.15], [0, 1.335, -0.805], 0.14, 0.02),
    boxed('seat', [1.34, 0.44, 0.13], [0, 1.06, 0.3], 0.1),
    boxed('piping', [1.36, 0.05, 0.15], [0, 1.275, 0.322], 0.1, 0.02),
    boxed('white', [1.46, 0.16, 1.2], [0, 1.0, 1.25], 0, 0.04),
    boxed('sea', [0.46, 0.13, 0.3], [-0.36, 1.13, 1.66], 0.35, 0.06),
    boxed('coral', [0.42, 0.13, 0.28], [0.3, 1.13, 1.66], 0.4, 0.06),
    tint(new TorusGeometry(0.2, 0.013, 5, 22).rotateX(-0.95).translate(-0.38, 1.2, -1.42), 'white'),
  )
  const spread = softBox(1.48, 0.03, 0.62, 0.014, 1).rotateY(Math.PI / 2)
  parts.add(
    cabin,
    print(spread.scale(1.48 / 0.62, 1, 0.62 / 1.48).translate(0, 1.075, 1.0), 'blanket'),
  )

  // A string of lamps along the top of the rear window
  for (let i = 0; i < 9; i++) {
    const x = -0.4 + i * 0.1
    const y = 1.575 - 0.03 * Math.abs(Math.sin(i * 1.4))
    const { point } = skinAt(tailS(x || 0.001, y), y, -0.036)
    parts.add(indicator, new IcosahedronGeometry(0.014, 0).translate(point.x, point.y, point.z))
  }
}
