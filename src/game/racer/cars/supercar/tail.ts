import { Vector3 } from 'three'
import type { MeshPhysicalMaterial, MeshStandardMaterial } from 'three'
import type { Trims } from '../../kit/materials'
import { COLUMNS, fender } from './body'
import { TAIL } from './lines'
import { meshed } from './grille'
import { beam, dropped, fold, folded, plain, plate, steps } from './shapes'
import type { Parts } from './shapes'

/** The rear: light bar, lamps, mesh, exhausts, bumper, diffuser and the wing. */

/** The tail is a bow: how far back its edge is at `x`. */
const edgeZ = (x: number) => TAIL - 0.15 * (Math.abs(x) / 0.95) ** 2.4

/** Ends of the exhaust pipes: two, well apart. */
export const PIPES = [-1, 1].map((side) => new Vector3(side * 0.2, 0.592, 2.215))
/** The outer end of the tail lights. */
export const LAMP = new Vector3(0.84, 0.74, edgeZ(0.84))

/** Adds the rear: mesh, lights, bumper, pipes, diffuser and wing. */
export function buildTail(
  parts: Parts,
  coat: MeshPhysicalMaterial,
  mesh: MeshStandardMaterial,
  trims: Trims,
) {
  const places = COLUMNS.map((v) => ({ t: TAIL, v }))
  const edge = places.map((place) => fender.on(place))
  const normals = places.map(({ t, v }) => fender.normal(t, v))
  const behind = (point: Vector3) => point.clone().setZ(point.z + 1)
  parts.both(coat, fold(edge, normals, behind, 0.006, 0.014))
  // Behind the edge the rear lies in the dark
  const mouth = dropped(folded(edge, normals, behind, 0.006, 0.014), 0.24)
  const back = mouth.map(({ x, y, z }) => new Vector3(x * 0.99, y - 0.004, z - 0.07))
  parts.both(
    trims.dark,
    plain([mouth, back], (point) => new Vector3(0, 0.55, point.z).sub(point)),
  )
  parts.both(mesh, meshed(plain([back, back.map(({ x, z }) => new Vector3(x, 0.3, z))], [0, 0, 1])))
  buildLights(parts, trims)
  buildBumper(parts, coat, trims)
  buildPipes(parts, trims)
  buildDiffuser(parts, trims)
  buildWing(parts, trims)
}

function buildLights(parts: Parts, trims: Trims) {
  const top = (x: number) => 0.89 - 0.05 * (x / 0.85) ** 2.4
  const at = (x: number, down: number, inside: number) =>
    [x, top(x) - down, edgeZ(x) - inside] as const
  // Black panel behind the lamps
  const xs = steps(0, 0.865, 12)
  parts.both(
    trims.gloss,
    plain(
      [0.02, 0.06, 0.15].map((down) =>
        xs.map((x) => new Vector3(...at(x, down * (1 + 0.25 * x), 0.034))),
      ),
      [0, 0, 1],
    ),
  )
  // One thin line over the whole width that turns back in at the ends
  parts.both(
    trims.taillight,
    ...beam(
      steps(0, 0.835, 10).map((x) => at(x, 0.052, 0.022)),
      [0.03, 0.013],
      { count: 13 },
    ),
    ...beam(
      [
        at(0.835, 0.052, 0.022),
        at(0.862, 0.08, 0.026),
        at(0.855, 0.115, 0.026),
        at(0.82, 0.13, 0.022),
      ],
      [0.03, 0.013],
      { count: 7, up: [-1, 0, 0] },
    ),
    ...beam(
      steps(0.82, 0.55, 4).map((x) => at(x, 0.13, 0.022)),
      (k) => [0.03, 0.014 - 0.006 * k],
      { count: 4 },
    ),
    // Third brake light under the middle of the wing
    ...beam([at(0, 0.1, 0.026), at(0.07, 0.1, 0.026)], [0.02, 0.006]),
  )
}

function buildBumper(parts: Parts, coat: MeshPhysicalMaterial, trims: Trims) {
  // A painted bar from corner to corner, slim under the pipes and tall at the ends
  const profile = [
    [1, -0.06],
    [0.97, -0.014],
    [0.9, -0.004],
    [0.06, 0.02],
    [-0.04, 0.021],
    [-0.86, -0.008],
    [-0.95, -0.016],
    [-1.03, -0.06],
  ] as const
  const xs = steps(0, 0.925, 16)
  parts.both(
    coat,
    plain(
      profile.map(([up, back]) =>
        xs.map((x) => {
          const end = Math.max(0, (x - 0.22) / 0.7) ** 1.5
          const y = 0.468 + 0.02 * end + up * (0.036 + 0.062 * end)
          return new Vector3(x, y, edgeZ(x) + back - 0.006)
        }),
      ),
      [0, 0, 1],
    ),
  )
  // Slim reflectors
  parts.both(
    trims.taillight,
    ...beam(
      [0.6, 0.7, 0.8].map((x) => [x, 0.372, edgeZ(x) - 0.006] as const),
      [0.012, 0.016],
      { count: 3 },
    ),
  )
}

/** Two wide six-sided tips, each in a collar of its own. */
function buildPipes(parts: Parts, trims: Trims) {
  const end = PIPES[1]!
  const corner = (k: number, size: number, back: number) => {
    const angle = (k * Math.PI) / 3
    // Slanting: the upper edge ends further forward
    const [x, y] = [Math.cos(angle) * 0.088 * size, Math.sin(angle) * 0.064 * size]
    return new Vector3(end.x + x, end.y + y, end.z + back - y * 0.3)
  }
  /** Six flat faces between two sizes, looking away from the middle or (`inside`) into the pipe. */
  const faces = (from: [size: number, back: number], to: [number, number], inside = false) =>
    steps(0, 5, 5).map((k) => {
      const angle = ((k + 0.5) * Math.PI) / 3
      const side = inside ? -1 : 1
      return plain(
        [from, to].map(([size, back]) => [corner(k, size, back), corner(k + 1, size, back)]),
        [Math.cos(angle) * side, Math.sin(angle) * side, 3],
      )
    })
  parts.both(
    trims.chrome,
    ...faces([1, -0.1], [1, -0.006]),
    ...faces([1, -0.006], [0.96, 0]),
    ...faces([0.96, 0], [0.91, -0.003]),
    ...faces([0.91, -0.003], [0.88, -0.03], true),
  )
  parts.both(
    trims.dark,
    ...faces([0.88, -0.03], [0.82, -0.09], true),
    ...faces([0.82, -0.09], [0, -0.09], true),
  )
  parts.both(
    trims.gloss,
    ...faces([1.34, -0.1], [1.32, -0.052]),
    ...faces([1.32, -0.052], [1.02, -0.066]),
  )
}

function buildDiffuser(parts: Parts, trims: Trims) {
  const slope = (z: number) => 0.13 + 0.24 * Math.max(0, (z - 1.78) / 0.42) ** 1.35
  const zs = [1.76, 1.88, 2, 2.1, 2.19]
  const wide = [0, 0.4, 0.74, 0.9]
  parts.both(
    trims.plastic,
    plain(
      zs.map((z) =>
        wide.map(
          (x) =>
            new Vector3(x, x > 0.8 ? 0.2 + (z - 1.76) * 0.33 : slope(z), z - (TAIL - edgeZ(x))),
        ),
      ),
      [0, -1, 0.3],
    ),
    // From the edge of the diffuser up to the bumper
    plain(
      [slope(2.19), 0.43].map((y) =>
        steps(0, 0.9, 8).map(
          (x) => new Vector3(x, x > 0.8 && y < 0.4 ? 0.34 : y, edgeZ(x) - 0.012),
        ),
      ),
      [0, 0, 1],
    ),
  )
  // Strakes that grow towards the back
  for (const x of [0.13, 0.38, 0.62]) {
    const back = edgeZ(x) - TAIL
    parts.both(
      trims.plastic,
      ...plate(
        x,
        zs.map((z) => [z + back, slope(z) + 0.005]),
        zs.map((z) => [z + back, slope(z) - 0.005 - 0.13 * ((z - 1.76) / 0.43) ** 0.8]),
        0.014,
      ),
    )
  }
}

/** A slim blade that floats over the edge of the tail and bends down to the fenders. */
function buildWing(parts: Parts, trims: Trims) {
  const line = steps(0, 0.8, 8).map((x) => {
    const end = Math.max(0, (x - 0.5) / 0.3)
    return [x, 0.957 - 0.02 * (x / 0.5) ** 2 - 0.035 * end ** 2, edgeZ(x) - 0.03] as const
  })
  parts.both(
    trims.gloss,
    ...beam(line, (at) => [0.14 - 0.03 * at, 0.012], { count: 14, up: [0, 1, 0.2] }),
    ...plate(
      0.3,
      [
        [2.1, 0.965],
        [2.19, 0.945],
      ],
      [
        [2.06, 0.872],
        [2.13, 0.876],
      ],
      0.01,
    ),
  )
}
