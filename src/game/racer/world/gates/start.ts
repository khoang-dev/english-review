import { Group, Mesh, PlaneGeometry, Vector3 } from 'three'
import type { BufferGeometry, Material } from 'three'
import { softBox } from '../../kit/geometry'
import { START_LINE, matrixAt, put } from '../../track'
import { clothOf, createClothMaterial, poleOf } from './cloth'
import type { Flag } from './cloth'
import { TOOLS, lightMaterial } from './light'
import { tubes, write } from './script'
import { join, mark, rod, tint } from './shapes'

/** The start: lamps, chequered beam and the name of the game in neon, with flags on the way. */

export const START_GANTRY = START_LINE + 12

const LAMPS = 4
const LAMP = { y: 6.55, gap: 2.95, radius: 1.24, z: 0.72 } as const
const BEAM = { low: 8.1, high: 9.1, half: 9.7 } as const
const SIGN = { y: 9.5, width: 21, height: 4.4, z: 0.42 } as const
const STEEL = '#2b2f39'
const DARK = '#0b0c10'

/** A square lattice mast from `a` to `b`; `side` is a unit vector across it. */
function lattice(a: Vector3, b: Vector3, side: Vector3, size: number, step: number) {
  const parts: BufferGeometry[] = []
  const h = size / 2
  const depth = new Vector3(0, 0, 1)
  const corner = (t: number, u: number, v: number) =>
    a
      .clone()
      .lerp(b, t)
      .addScaledVector(side, u * h)
      .addScaledVector(depth, v * h)
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const
  const count = Math.round(a.distanceTo(b) / step)
  corners.forEach(([u, v], i) => {
    const [nu, nv] = corners[(i + 1) % 4]!
    parts.push(rod(corner(0, u, v), corner(1, u, v), 0.06, 6))
    for (let k = 0; k < count; k++) {
      const [from, to] = [k / count, (k + 1) / count]
      parts.push(rod(corner(k % 2 ? to : from, u, v), corner(k % 2 ? from : to, nu, nv), 0.028, 4))
    }
  })
  return parts
}

function structure(poles: BufferGeometry[]): BufferGeometry {
  const parts: BufferGeometry[] = []
  const across = new Vector3(1, 0, 0)
  const up = new Vector3(0, 1, 0)
  for (const side of [-1, 1]) {
    const x = side * (BEAM.half - 0.4)
    parts.push(
      ...lattice(new Vector3(x, 0, 0), new Vector3(x, BEAM.high, 0), across, 0.8, 0.95),
      softBox(1.5, 1.1, 1.5, 0.12, 3).translate(x, 0.05, 0),
    )
  }
  const y = (BEAM.low + BEAM.high) / 2
  parts.push(...lattice(new Vector3(-BEAM.half, y, 0), new Vector3(BEAM.half, y, 0), up, 0.9, 1.05))
  for (let i = -3; i <= 3; i++)
    for (const z of [0.3, -0.35])
      parts.push(
        rod(new Vector3(i * 3, BEAM.high, z), new Vector3(i * 3, SIGN.y + 2.4, 0.3), 0.045, 5),
      )
  const steel = parts.map((part) => tint(part, STEEL))
  // The case of the lamps, and a hood over each
  const width = LAMPS * LAMP.gap + 0.3
  const dark = [
    softBox(width, 2.95, 0.5, 0.4, 4).translate(0, LAMP.y, LAMP.z - 0.3),
    softBox(SIGN.width, SIGN.height, 0.14, 0.06, 2).translate(
      0,
      SIGN.y + SIGN.height / 2 - 0.1,
      SIGN.z - 0.12,
    ),
  ]
  for (const x of [-4.2, 4.2])
    dark.push(softBox(0.3, 1.2, 0.3, 0.05, 2).translate(x, LAMP.y + 1.7, 0.35))
  return join([...steel, ...dark.map((part) => tint(part, DARK)), ...poles])
}

/** What shines: 0 the board, 1 dark rims of the tubes, 2 and 3 tubes, 4 lamps, 5 chequers. */
function lights(): BufferGeometry {
  const board = new PlaneGeometry(SIGN.width, SIGN.height).translate(
    0,
    SIGN.y + SIGN.height / 2 - 0.1,
    SIGN.z,
  )
  const lines = write('Sunset Racer', 1.4)
  const place = (geometry: BufferGeometry, z: number) =>
    geometry.translate(0, SIGN.y + 0.74, SIGN.z + z)
  const swash = [
    [
      [8.9, -0.12],
      [6.8, -0.46],
      [1.2, -0.4],
      [-4.8, -0.34],
      [-8.7, -0.46],
    ].map(([x, y]) => new Vector3(x, y, 0)),
  ]
  const parts = [
    mark(board, 'kind', 0),
    ...tubes(lines, 0.24, 5).map((tube) => mark(place(tube.scale(1, 1, 0.2), 0.05), 'kind', 1)),
    ...tubes(lines, 0.105).map((tube) => mark(place(tube, 0.16), 'kind', 2)),
    ...tubes(swash, 0.07).map((tube) => mark(place(tube, 0.14), 'kind', 3)),
    mark(
      new PlaneGeometry(BEAM.half * 2, BEAM.high - BEAM.low).translate(
        0,
        (BEAM.low + BEAM.high) / 2,
        0.54,
      ),
      'kind',
      5,
    ),
  ]
  for (let lamp = 0; lamp < LAMPS; lamp++) {
    const x = (lamp - (LAMPS - 1) / 2) * LAMP.gap
    const size = LAMP.radius * 2.2
    parts.push(
      mark(new PlaneGeometry(size, size).translate(x, LAMP.y, LAMP.z), 'kind', 4 + lamp * 10),
    )
  }
  return join(parts)
}

const LIT = /* glsl */ `
  uniform float uStage;
  /** Colour of lamp n: three red ones light up one by one, then all turn green. */
  vec3 lampColor(float n) {
    if (uStage > 3.5) return vec3(0.03, 1.0, 0.36);
    return n < 2.5 && n < uStage - 0.5 ? vec3(1.0, 0.012, 0.012) : vec3(0.0);
  }
`

const lightsMaterial = (stage: { value: number }, calm: boolean) =>
  lightMaterial({
    solid: true,
    haze: 0.5,
    uniforms: { uStage: stage },
    vertex: /* glsl */ `
      attribute float kind;
      varying float vKind;
      varying vec2 vUv;
      varying vec3 vSpot, vFace;
      vec3 place() {
        vKind = kind;
        vUv = uv;
        vSpot = position;
        vFace = normalize(normalMatrix * normal);
        return position;
      }`,
    fragment: /* glsl */ `
      ${TOOLS}
      ${LIT}
      varying float vKind;
      varying vec2 vUv;
      varying vec3 vSpot, vFace;
      vec4 glow() {
        float px = fwidth(vSpot.y) + fwidth(vSpot.x);
        float kind = mod(vKind + 0.5, 10.0) - 0.5;
        vec3 pink = vec3(1.0, 0.05, 0.42), gold = vec3(1.0, 0.42, 0.05), cyan = vec3(0.02, 0.62, 1.0);
        if (kind < 0.5) {
          // A setting sun in stripes on the dark board, framed in cyan
          vec2 q = vSpot.xy - vec2(0.0, ${(SIGN.y + 0.75).toFixed(2)});
          vec3 light = mix(vec3(0.05, 0.012, 0.085), vec3(0.012, 0.008, 0.035), vUv.y);
          float cut = clamp((abs(fract(q.y / 0.42) - 0.5) - 0.42 + q.y * 0.14) * 0.42 / px + 0.5, 0.0, 1.0);
          float disc = clamp((3.1 - length(q)) / px + 0.5, 0.0, 1.0) * (1.0 - cut * step(q.y, 2.1));
          light = mix(light, mix(pink * 0.75, gold * 0.95, smoothstep(0.0, 2.9, q.y)), disc);
          vec2 edge = vec2(${SIGN.width.toFixed(1)}, ${SIGN.height.toFixed(1)}) * (0.5 - abs(vUv - 0.5));
          light += cyan * 1.9 * bar(min(edge.x, edge.y) - 0.13, 0.03, px);
          return vec4(light, 1.0);
        }
        if (kind < 1.5) return vec4(0.02, 0.004, 0.02, 1.0);
        if (kind < 3.5) {
          // Glass tubes: white-hot in the middle; the r at the end has a loose contact
          float core = pow(max(0.0, vFace.z), 1.6);
          float weak = ${calm ? '1.0' : 'step(vSpot.x, 7.9) + step(0.1, hash(floor(uTime * 14.0))) * step(7.9, vSpot.x)'};
          vec3 gas = kind < 2.5 ? pink : cyan;
          return vec4(mix(gas * 2.2, vec3(1.0, 0.75, 0.9) * 2.0, core * 0.55) * mix(0.35, 1.0, weak), 1.0);
        }
        if (kind < 4.5) {
          float r = length(vUv - 0.5) * 2.2;
          float px2 = fwidth(vUv.x) * 2.2;
          float glass = clamp((1.0 - r) / px2 + 0.5, 0.0, 1.0);
          if (glass < 0.01) discard;
          vec3 lamp = lampColor(floor(vKind / 10.0));
          float on = step(0.01, dot(lamp, lamp));
          // A field of small diodes behind the glass, seen up close only
          vec2 cell = fract(vUv * 17.0) - 0.5;
          float dots = mix(1.0 - smoothstep(0.2, 0.42, length(cell)), 0.62, smoothstep(0.02, 0.05, px2));
          float round = 1.0 - 0.45 * r * r;
          vec3 light = lamp * (0.4 + 1.5 * dots) * round + vec3(0.5) * on * dots * 0.12 * round;
          light += (1.0 - on) * mix(vec3(0.022), vec3(0.05), dots);
          light += vec3(0.16) * smoothstep(0.9, 0.96, r) + vec3(0.05) * smoothstep(0.6, 0.2, length(vUv - vec2(0.36, 0.7)) * 3.0);
          return vec4(light, 1.0);
        }
        vec2 cell = floor(vec2(vSpot.x + 20.0, vSpot.y - ${BEAM.low.toFixed(2)}) / 0.5);
        float white = mod(cell.x + cell.y, 2.0);
        return vec4(vec3(mix(0.02, mix(0.62, 0.9, uNight), white)), 1.0);
      }`,
  })

/** The shine of the lamps in the air. */
const haloMaterial = (stage: { value: number }) =>
  lightMaterial({
    haze: 0.3,
    uniforms: { uStage: stage },
    vertex: /* glsl */ `
      attribute float lamp;
      varying float vLamp;
      varying vec2 vUv;
      vec3 place() {
        vLamp = lamp;
        vUv = uv;
        return position;
      }`,
    fragment: /* glsl */ `
      ${LIT}
      varying float vLamp;
      varying vec2 vUv;
      vec4 glow() {
        float r = length(vUv - 0.5) * 2.0;
        float light = pow(max(0.0, 1.0 - r), 2.6) * 0.5;
        return vec4(lampColor(vLamp) * light, light * 0.25);
      }`,
  })

export function createStart(steel: Material, calm: boolean) {
  const group = new Group()
  const stage = { value: 0 }
  const inverse = matrixAt(START_GANTRY).invert()
  const flags: Flag[] = [74, 86, 98, 110, 122].flatMap((s, i) =>
    [-1, 1].map((side) => ({
      s: s + (side > 0 ? 3 : 0),
      x: side * 8.9,
      width: 1.25,
      height: 4.3,
      y: 1.1,
      style: (i + (side > 0 ? 1 : 0)) % 3,
    })),
  )
  const frame = new Mesh(structure(flags.map((flag) => poleOf(flag, inverse))), steel)
  frame.castShadow = true
  const halos = join(
    Array.from({ length: LAMPS }, (_, lamp) =>
      mark(
        new PlaneGeometry(7, 7).translate(
          (lamp - (LAMPS - 1) / 2) * LAMP.gap,
          LAMP.y,
          LAMP.z + 0.2,
        ),
        'lamp',
        lamp,
      ),
    ),
  )
  group.add(
    frame,
    new Mesh(lights(), lightsMaterial(stage, calm)),
    new Mesh(join(flags.map((flag) => clothOf(flag, inverse))), createClothMaterial(calm)),
    new Mesh(halos, haloMaterial(stage)),
  )
  put(group, START_GANTRY)
  return { group, setStage: (next: number) => void (stage.value = next) }
}
