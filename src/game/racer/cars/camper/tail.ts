import { PlaneGeometry, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { softBox } from '../../kit/geometry'
import { facing, print } from './art'
import { bead, lay, mount, sheet, sticker, sweep, trace, turned } from './forms'
import type { Flat, Parts } from './forms'
import type { Looks } from './looks'
import { aim, blade, bumper, overrider } from './nose'
import { HALF } from './shell'
import { AROUND, sideS, skinAt, tailS } from './skin'

/** What the player looks at all the way: lamps, lid, plate, stickers and two very big pipes. */

export const PIPES = [new Vector3(-0.3, 0.297, 2.24), new Vector3(0.3, 0.297, 2.24)]
const lamp = (lift = 0) =>
  aim(skinAt(tailS(0.69, 0.8), 0.8, 0.006 + lift), new Vector3(0, 0, 1), 0.3)
/** Middle of the right lamp's glass. */
export const LAMP = lamp(0.04).point

function lamps(parts: Parts, { chrome, taillight }: Looks) {
  const oval = (geometry: BufferGeometry) => mount(geometry.scale(0.98, 1.5, 1.1), lamp())
  parts.both(
    chrome,
    oval(
      turned([
        [0.083, -0.03],
        [0.082, 0.012],
        [0.074, 0.022],
        [0.064, 0.012],
      ]),
    ),
  )
  const lens = turned(
    [
      [0.066, 0.012],
      [0.055, 0.03],
      [0.03, 0.041],
      [0, 0.044],
    ],
    28,
  )
  parts.both(taillight, oval(print(facing(lens, 0.067), 'redLens')))
}

/** Slits that breathe for the engine, each under a small hood. */
function louvres(parts: Parts, { coat, dark }: Looks) {
  for (let i = 0; i < 7; i++) {
    const s = sideS(1.36, 0.92) + i * 0.052
    const slit = trace(
      [
        [s, 0.835],
        [s, 1.0],
      ],
      0.042,
    )
    const hood = slit.map(([at, y]): Flat => [at - 0.014, y])
    const taper = (t: number) => Math.sin(Math.PI * Math.min(1, Math.max(0.04, t))) ** 0.5
    parts.both(
      dark,
      sweep(
        lay(slit, 0.0016),
        [
          [-0.012, 0],
          [0.012, 0],
        ],
        { scale: taper },
      ),
    )
    parts.both(coat, sweep(lay(hood), bead(0.026, 0.013, 3), { scale: taper }))
  }
}

function pipes(parts: Parts, { chrome, dark }: Looks) {
  for (const end of PIPES) {
    const at = { point: end, normal: new Vector3(0, 0.07, 1).normalize() }
    parts.add(
      chrome,
      mount(
        turned(
          [
            [0.046, -0.62],
            [0.05, -0.2],
            [0.074, -0.05],
            [0.084, -0.006],
            [0.08, 0],
            [0.072, -0.008],
            [0.055, -0.1],
          ],
          28,
        ),
        at,
      ),
    )
    parts.add(
      dark,
      mount(
        turned([
          [0.056, -0.09],
          [0, -0.09],
        ]),
        at,
      ),
    )
  }
}

/** A round or flower-shaped sticker; `petals` 0 makes it round. */
function badge([s, y]: Flat, size: number, petals: number, roll: number): BufferGeometry {
  const around = 40
  const geometry = sheet(
    [0, 0.5, 1].map((t) =>
      Array.from({ length: around }, (_, i) => {
        const angle = (i / around) * Math.PI * 2
        const r = (size / 2) * t * (petals ? 0.89 + 0.11 * Math.cos(angle * petals) : 1)
        const [right, up] = [Math.sin(angle) * r, Math.cos(angle) * r]
        return skinAt(s - right, y + up, 0.003)
      }),
    ),
    true,
  )
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) {
    const t = Math.floor(i / around) / 2
    const angle = ((i % around) / around) * Math.PI * 2 + roll
    const r = 0.5 * t * (petals ? 0.89 + 0.11 * Math.cos((angle - roll) * petals) : 1)
    uv.setXY(i, 0.5 + Math.sin(angle) * r, 0.5 + Math.cos(angle) * r)
  }
  return geometry
}

export function buildTail(parts: Parts, looks: Looks) {
  const { chrome, dark, print: printed } = looks
  lamps(parts, looks)
  louvres(parts, looks)
  pipes(parts, looks)

  const end = sideS(1.72, 0.45)
  parts.add(chrome, blade(bumper(end, AROUND - end, 0.45)))
  parts.both(chrome, overrider(skinAt(tailS(0.46, 0.45), 0.45, 0.075)))

  // Number plate in a frame, its lamp, and the handles of lid and hatch
  const plate = (lift: number) => skinAt(HALF, 0.655, lift)
  parts.add(chrome, mount(softBox(0.475, 0.137, 0.016, 0.006, 1), plate(0.012)))
  parts.add(printed, mount(print(new PlaneGeometry(0.455, 0.12), 'plate'), plate(0.0225)))
  parts.add(chrome, mount(softBox(0.16, 0.026, 0.05, 0.012, 1), skinAt(HALF, 0.739, 0.018)))
  parts.add(chrome, mount(softBox(0.12, 0.022, 0.03, 0.01, 1), skinAt(HALF, 0.94, 0.016)))
  parts.add(chrome, mount(softBox(0.16, 0.024, 0.03, 0.011, 1), skinAt(HALF, 1.145, 0.016)))
  parts.both(
    dark,
    mount(softBox(0.05, 0.012, 0.012, 0.004, 1), skinAt(tailS(0.3, 0.962), 0.962, 0.004)),
  )

  // Stickers, put on with love rather than with a ruler
  const english = sticker([HALF + 0.12, 0.84], 0.42, 0.128, { roll: 0.05, columns: 8, rows: 2 })
  parts.add(printed, print(english, 'english'))
  parts.add(printed, print(badge([HALF - 0.27, 0.845], 0.19, 8, 0), 'daisy'))
  parts.add(printed, print(badge([HALF + 0.545, 0.93], 0.15, 0, 0.1), 'wave'))
}
