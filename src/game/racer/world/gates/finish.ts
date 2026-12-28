import { BufferAttribute, DoubleSide, Group, Mesh, PlaneGeometry, Sphere, Vector3 } from 'three'
import type { BufferGeometry, Material } from 'three'
import { skin, softBox } from '../../kit/geometry'
import { FINISH, matrixAt, pointAt, put } from '../../track'
import { clothOf, createClothMaterial, poleOf } from './cloth'
import type { Flag } from './cloth'
import { TOOLS, lightMaterial } from './light'
import { along, arch, join, mark, rod, tint } from './shapes'

/** The finish: a grand arch of light in the city, with its name in bulbs and beams in the sky. */

const HALF = 11.4
const TOP = 17.5
const POWER = 2.5
const DEPTH = 1.5
/** Width of the chequered band around the arch. */
const BAND = 1.55
const WORD = { y: 8.3, height: 3.5, z: 0.55 } as const
const BAR = 0.86

const white = '#d5dae4'
const graphite = '#1d2028'

type Line = readonly (readonly [x: number, y: number])[]

/** Block letters as lines through the middle of their strokes, 1 high. */
const LETTERS: Record<string, { width: number; lines: Line[] }> = {
  F: {
    width: 0.58,
    lines: [
      [
        [0, 0],
        [0, 1],
        [0.58, 1],
      ],
      [
        [0, 0.52],
        [0.46, 0.52],
      ],
    ],
  },
  I: {
    width: 0,
    lines: [
      [
        [0, 0],
        [0, 1],
      ],
    ],
  },
  N: {
    width: 0.68,
    lines: [
      [
        [0, 0],
        [0, 1],
        [0.68, 0],
        [0.68, 1],
      ],
    ],
  },
  S: {
    width: 0.6,
    lines: [
      [
        [0.6, 0.86],
        [0.46, 0.98],
        [0.3, 1],
        [0.12, 0.95],
        [0, 0.78],
        [0.07, 0.61],
        [0.3, 0.51],
        [0.53, 0.4],
        [0.6, 0.22],
        [0.48, 0.05],
        [0.3, 0],
        [0.13, 0.02],
        [0, 0.14],
      ],
    ],
  },
  H: {
    width: 0.66,
    lines: [
      [
        [0, 0],
        [0, 1],
      ],
      [
        [0.66, 0],
        [0.66, 1],
      ],
      [
        [0, 0.52],
        [0.66, 0.52],
      ],
    ],
  },
}

/** A flat band along a line; `uv.x` counts metres along it, `uv.y` goes from edge to edge. */
function band(line: Vector3[], width: number, from: number): BufferGeometry {
  let length = from
  const lengths: number[] = []
  const rows = line.map((point, i) => {
    const before = line[Math.max(0, i - 1)]!
    const after = line[Math.min(line.length - 1, i + 1)]!
    const a = point.clone().sub(before).normalize()
    const b = after.clone().sub(point).normalize()
    const way = a.clone().add(b).normalize()
    // Mitred corners, but not longer than the band is wide
    const straight = Math.max(0.5, way.dot(i ? a : b))
    const across = new Vector3(-way.y, way.x, 0).multiplyScalar(width / 2 / straight)
    if (i) length += point.distanceTo(before)
    lengths.push(length)
    return [point.clone().sub(across), point.clone().add(across)]
  })
  const geometry = skin(rows, true)
  const uv = geometry.getAttribute('uv')
  lengths.forEach((at, i) => {
    uv.setX(i * 2, at)
    uv.setX(i * 2 + 1, at)
  })
  return geometry
}

function letters(): BufferGeometry[] {
  const gap = 0.46
  const text = [...'FINISH'].map((letter) => LETTERS[letter]!)
  const total = text.reduce((sum, { width }) => sum + width + gap, -gap)
  let x = -total / 2
  return text.flatMap(({ width, lines }) => {
    const parts = lines.map((line) =>
      band(
        line.map(
          ([px, py]) =>
            new Vector3(
              (x + px) * WORD.height,
              WORD.y + BAR / 2 + py * (WORD.height - BAR),
              WORD.z,
            ),
        ),
        BAR,
        x * 3,
      ),
    )
    x += width + gap
    return parts
  })
}

function structure(poles: BufferGeometry[]): BufferGeometry {
  const stations = arch(HALF, TOP, POWER, 120)
  const shell = (color: string, points: [number, number][]) =>
    tint(
      along(stations, () => points),
      color,
    )
  const parts = [
    shell(white, [
      [BAND, -DEPTH],
      [BAND + 0.16, -DEPTH / 2],
      [BAND + 0.16, DEPTH / 2],
      [BAND, DEPTH],
    ]),
    shell(graphite, [
      [0, DEPTH],
      [-0.12, 0.6],
      [-0.12, -0.6],
      [0, -DEPTH],
    ]),
    shell(graphite, [
      [0, -DEPTH],
      [BAND, -DEPTH],
    ]),
  ]
  for (const side of [-1, 1])
    parts.push(
      tint(softBox(2.9, 1.5, 4, 0.25, 3).translate(side * (HALF + BAND / 2), 0.2, 0), graphite),
      tint(softBox(2.4, 0.8, 3.5, 0.2, 3).translate(side * (HALF + BAND / 2), 1.2, 0), white),
    )
  // The word hangs between two pipes
  const reach = (y: number) => HALF * (1 - (y / TOP) ** POWER) ** (1 / POWER)
  for (const y of [WORD.y - 0.08, WORD.y + WORD.height + 0.08])
    for (const z of [0.25, -0.35])
      parts.push(
        tint(rod(new Vector3(-reach(y), y, z), new Vector3(reach(y), y, z), 0.09, 8), graphite),
      )
  for (let i = -7; i <= 7; i++)
    parts.push(
      tint(
        rod(
          new Vector3(i * 1.15, WORD.y, 0.25),
          new Vector3(i * 1.15, WORD.y + WORD.height, -0.35),
          0.03,
          4,
        ),
        graphite,
      ),
    )
  return join([...parts, ...poles])
}

/** What shines: 0 the chequered band, 1 its bright edges, 2 the letters. */
function lights(): BufferGeometry {
  const stations = arch(HALF, TOP, POWER, 160)
  const edge = (out: number) =>
    along(stations, () => [
      [out + 0.09, DEPTH + 0.02],
      [out - 0.09, DEPTH + 0.02],
    ])
  return join([
    mark(
      along(stations, () => [
        [BAND, DEPTH],
        [0, DEPTH],
      ]),
      'kind',
      0,
    ),
    mark(edge(BAND), 'kind', 1),
    mark(edge(0), 'kind', 1),
    mark(
      along(stations, () => [
        [-0.13, 0.5],
        [-0.13, -0.5],
      ]),
      'kind',
      1,
    ),
    ...letters().map((letter) => mark(letter, 'kind', 2)),
  ])
}

const lightsMaterial = (calm: boolean) =>
  lightMaterial({
    solid: true,
    side: DoubleSide,
    haze: 0.35,
    vertex: /* glsl */ `
      attribute float kind;
      varying float vKind;
      varying vec2 vUv;
      vec3 place() {
        vKind = kind;
        vUv = uv;
        return position;
      }`,
    fragment: /* glsl */ `
      ${TOOLS}
      varying float vKind;
      varying vec2 vUv;
      vec4 glow() {
        float time = uTime * ${calm ? '0.25' : '1.0'};
        float from = abs(vUv.x - 0.5) * 2.0;
        vec3 pink = vec3(1.0, 0.06, 0.5), cyan = vec3(0.03, 0.6, 1.0), gold = vec3(1.0, 0.5, 0.12);
        vec3 hue = mix(pink, cyan, smoothstep(0.1, 0.9, from));
        if (vKind < 0.5) {
          // Two rows of luminous squares; waves run up from both feet
          vec2 at = vec2(vUv.x * 56.0, vUv.y * 2.0);
          vec2 cell = floor(at), q = abs(fract(at) - 0.5);
          float px = max(fwidth(at.x), fwidth(at.y));
          float square = clamp((0.45 - max(q.x, q.y)) / px + 0.5, 0.0, 1.0);
          float lit = mod(cell.x + cell.y, 2.0);
          float up = 1.0 - abs(cell.x + 0.5 - 28.0) / 28.0;
          float wave = pow(0.5 + 0.5 * cos(6.2832 * (up * 1.5 - time * 0.6)), 4.0);
          vec3 light = mix(hue * 0.05, vec3(0.95, 0.97, 1.0) * (0.75 + 1.0 * wave), lit) * square;
          return vec4(light + hue * 0.02, 1.0);
        }
        if (vKind < 1.5) {
          float wave = pow(0.5 + 0.5 * cos(6.2832 * (from * 2.0 + time * 0.8)), 5.0);
          return vec4(hue * (1.5 + 2.2 * wave) + 0.35 * wave, 1.0);
        }
        // Letters: a red case with a neon rim and a row of bulbs that light up in turn
        float px = fwidth(vUv.y) * ${BAR.toFixed(2)};
        float side = (vUv.y - 0.5) * ${BAR.toFixed(2)};
        float n = floor(vUv.x / 0.34);
        vec2 q = vec2((fract(vUv.x / 0.34) - 0.5) * 0.34, side);
        float bulb = clamp((0.115 - length(q)) / px + 0.5, 0.0, 1.0);
        float shine = exp(-length(q) * 9.0);
        float turn = 0.62 + 0.38 * step(mod(n - floor(time * 9.0), 4.0), 1.5);
        vec3 light = vec3(0.5, 0.02, 0.08);
        light += gold * (shine * 0.9 + 0.12) * turn;
        light = mix(light, vec3(1.0, 0.83, 0.55) * 2.6 * turn, bulb);
        light += pink * 2.6 * bar(abs(side) - ${(BAR / 2 - 0.045).toFixed(3)}, 0.035, px);
        return vec4(light, 1.0);
      }`,
  })

/** Light in the air: 0 a veil of squares under the word, 1 squares on the road, 2 beams. */
function air(inverse: ReturnType<typeof matrixAt>): BufferGeometry {
  const plain = (geometry: BufferGeometry, kind: number) =>
    mark(mark(mark(geometry, 'kind', kind), 'base', 0), 'phase', 0)
  const top = WORD.y - 0.2
  const veil = new PlaneGeometry(16, top - 4.4).translate(0, (top + 4.4) / 2, 0)
  const road: Vector3[][] = Array.from({ length: 5 }, (_, i) =>
    [-7.2, 7.2].map((x) => pointAt(FINISH - 4 + i * 2, x, 0.05).applyMatrix4(inverse)),
  )
  const beams = [
    [-12.6, 2, 0],
    [12.6, 2, 1.7],
    [-9.4, 12.4, 3.1],
    [9.4, 12.4, 4.6],
    [-3, 18, 0.9],
    [3, 18, 5.2],
  ].map(([x, y, phase]) => {
    // Built around its foot: the shader swings it and opens it upwards
    const beam = new PlaneGeometry(2, 1, 1, 6).translate(0, 0.5, 0)
    const position = beam.getAttribute('position')
    const base = new Float32Array(position.count).fill(x!)
    beam.setAttribute('kind', new BufferAttribute(new Float32Array(position.count).fill(2), 1))
    beam.setAttribute('base', new BufferAttribute(base, 1))
    mark(beam, 'phase', phase!)
    for (let i = 0; i < position.count; i++) position.setZ(i, y!)
    return beam
  })
  return join([plain(veil, 0), plain(skin(road), 1), ...beams])
}

const airMaterial = (calm: boolean) =>
  lightMaterial({
    side: DoubleSide,
    haze: 0.3,
    vertex: /* glsl */ `
      attribute float kind, base, phase;
      varying float vKind, vPhase;
      varying vec2 vUv;
      vec3 place() {
        vKind = kind;
        vPhase = phase;
        vUv = uv;
        if (kind < 1.5) return position;
        float swing = sin(uTime * ${calm ? '0.12' : '0.45'} + phase) * 0.34 + sign(base) * 0.16;
        float along = position.y * 150.0;
        float across = position.x * (0.45 + along * 0.032);
        vec2 up = vec2(sin(swing), cos(swing));
        vec2 at = vec2(base, position.z) + up * along + vec2(up.y, -up.x) * across;
        return vec3(at, -0.6 - along * 0.12);
      }`,
    fragment: /* glsl */ `
      ${TOOLS}
      varying float vKind, vPhase;
      varying vec2 vUv;
      vec4 glow() {
        if (vKind > 1.5) {
          float across = abs(vUv.x - 0.5) * 2.0;
          float light = pow(1.0 - across, 1.6) * pow(1.0 - vUv.y, 1.7) * smoothstep(0.0, 0.015, vUv.y);
          vec3 hue = mix(vec3(0.5, 0.75, 1.0), vec3(1.0, 0.5, 0.85), step(2.0, vPhase));
          return vec4(hue * light * 0.5 * (0.35 + 0.65 * uNight), 0.0);
        }
        vec2 count = vKind < 0.5 ? vec2(28.0, 6.0) : vec2(4.0, 14.0);
        vec2 at = vUv * count;
        vec2 cell = floor(at), q = abs(fract(at) - 0.5);
        vec2 px = fwidth(at);
        vec2 sharp = clamp((0.44 - q) / px + 0.5, 0.0, 1.0);
        float lit = mod(cell.x + cell.y, 2.0) * sharp.x * sharp.y;
        if (vKind < 0.5) {
          float up = vUv.y;
          float twinkle = 0.55 + 0.45 * sin(uTime * ${calm ? '0.5' : '2.4'} + hash(cell) * 6.2832);
          float light = lit * pow(up, 1.3) * twinkle * smoothstep(0.0, 0.08, 0.5 - abs(vUv.x - 0.5));
          vec3 hue = mix(vec3(1.0, 0.3, 0.75), vec3(0.3, 0.8, 1.0), abs(vUv.x - 0.5) * 2.0);
          return vec4(hue * light * 0.8, light * 0.2);
        }
        float grain = 0.6 + 0.6 * noise(vUv * vec2(70.0, 160.0));
        return vec4(vec3(0.85, 0.92, 1.0) * lit * 0.6 * grain, lit * 0.3);
      }`,
  })

export function createFinish(steel: Material, calm: boolean) {
  const group = new Group()
  const inverse = matrixAt(FINISH).invert()
  const flags: Flag[] = [-70, -54, -38, -22].flatMap((ahead, i) =>
    [-1, 1].map((side) => ({
      s: FINISH + ahead,
      x: side * 9.2,
      width: 1.7,
      height: 7,
      y: 1.4,
      style: i % 2 ? 1 : 0,
    })),
  )
  const frame = new Mesh(structure(flags.map((flag) => poleOf(flag, inverse))), steel)
  const beams = air(inverse)
  // The shader moves the beams about
  beams.boundingSphere = new Sphere(new Vector3(0, 60, 0), 130)
  group.add(
    frame,
    new Mesh(lights(), lightsMaterial(calm)),
    new Mesh(join(flags.map((flag) => clothOf(flag, inverse))), createClothMaterial(calm)),
    new Mesh(beams, airMaterial(calm)),
  )
  put(group, FINISH)
  return group
}
