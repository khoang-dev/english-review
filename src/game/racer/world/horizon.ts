import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  MathUtils,
  Mesh,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three'
import { shared } from '../shared'
import type { Detail } from '../types'
import { SKY } from './sky'
import type { Air } from './sky'

const { clamp, lerp, smoothstep } = MathUtils

const lattice = new Float32Array(256 * 256)

/** Soft noise from -1 to 1 without a pattern in it. */
function noise(x: number, y: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const u = x - i
  const v = y - j
  const a = u * u * u * (u * (u * 6 - 15) + 10)
  const b = v * v * v * (v * (v * 6 - 15) + 10)
  const at = (k: number, l: number) => lattice[((l & 255) << 8) | (k & 255)]!
  return lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b)
}

/** Mountain shapes, 0 to about 1: sharp ridges, with rougher ones upon the high parts. */
function ridges(x: number, y: number, octaves: number): number {
  let sum = 0
  let size = 0.55
  let rest = 1
  for (let i = 0; i < octaves; i++) {
    const ridge = (1 - Math.abs(noise(x, y))) ** 1.7
    sum += ridge * size * rest
    rest = clamp(ridge * 1.4, 0, 1)
    size *= 0.5
    const turned = x * 1.6 + y * 1.2 + 31.7
    y = y * 1.6 - x * 1.2 + 11.3
    x = turned
  }
  return sum
}

/** A piece of land as a grid: `at` gives the place, from its near edge to behind its ridge. */
interface Land {
  rows: number
  columns: number
  /** `along` and `across` go from 0 to 1. */
  at: (along: number, across: number, out: Vector3) => void
}

/** Mountains inland; ahead of the city the ranges bend to the left and close the view. */
function range(
  {
    edge,
    deep,
    height,
    scale,
    seed,
  }: Record<'edge' | 'deep' | 'height' | 'scale' | 'seed', number>,
  columns: number,
  rows: number,
): Land {
  return {
    rows,
    columns,
    at(along, across, out) {
      const z = lerp(3600, -11500, along)
      // The near hills leave room for the bay under the bridge
      const bay = edge < 1000 ? 900 * smoothstep(-z, 1900, 2700) : 0
      const bend = 5200 * smoothstep(-z, 6600, 12500) ** 1.2 * (edge < 1000 ? 0.4 : 1)
      const x = edge + bay - bend + across * deep
      const profile = Math.sin(Math.min(1, across * 1.25) * Math.PI * 0.62) ** 1.3
      const shape = ridges(x / scale + seed, z / scale, 6)
      const mass = 0.55 + 0.45 * noise(z / (scale * 2.7) + seed, seed)
      const rim = smoothstep(along, 0, 0.05) * smoothstep(1 - along, 0, 0.05)
      const rough = ridges(x / 210 + seed, z / 210, 3) * Math.min(1, 160 / height + 0.05)
      const top = height * profile * mass * (0.1 + shape * 1.3 + rough * 0.28) * rim
      out.set(x, top - height * 0.05 * (1 - across), z)
    },
  }
}

/** An island or a headland in the sea. */
function island(
  {
    x,
    z,
    wide,
    deep,
    height,
    turn,
  }: Record<'x' | 'z' | 'wide' | 'deep' | 'height' | 'turn', number>,
  columns: number,
  rows: number,
): Land {
  return {
    rows,
    columns,
    at(along, across, out) {
      const u = along * 2 - 1
      const v = across * 2 - 1
      const dx = u * wide * Math.cos(turn) - v * deep * Math.sin(turn)
      const dz = u * wide * Math.sin(turn) + v * deep * Math.cos(turn)
      const round = Math.max(0, 1 - u * u - v * v)
      const shape = ridges((x + dx) / 620, (z + dz) / 620, 5)
      const lean = 0.7 + 0.5 * noise((x + dx) / 900 + 5, (z + dz) / 900)
      out.set(x + dx, height * (round ** 0.7 * lean * (0.3 + shape) - 0.07), z + dz)
    },
  }
}

const VERTEX = /* glsl */ `
varying vec3 vPlace;
varying vec3 vNormal;
void main() {
  vPlace = position;
  vNormal = normal;
  // Bring what lies too far away closer; it looks the same from here
  vec3 from = position - cameraPosition;
  float away = length(from);
  float near = away < 4000.0 ? away : 4000.0 + 4200.0 * (1.0 - exp((4000.0 - away) / 4200.0));
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * from * near / away, 1.0);
}
`

const FRAGMENT = /* glsl */ `
varying vec3 vPlace;
varying vec3 vNormal;
uniform sampler2D uNoise;
uniform vec3 uLit, uShade, uSunDirection, uGlint;
${SKY}
void main() {
  if (vPlace.y < 0.0) discard;
  vec3 from = vPlace - cameraPosition;
  float away = length(from);
  vec3 normal = normalize(vNormal + vec3(0.0, 1e-3, 0.0));

  // Gullies run down the slopes, woods lie in the hollows
  vec2 across = abs(normal.x) > abs(normal.z) ? vPlace.zy : vPlace.xy;
  float gully = texture(uNoise, across * vec2(1.0, 0.35) / 900.0).a;
  float wood = texture(uNoise, vPlace.xz / 1500.0).r * 0.6 + texture(uNoise, vPlace.xz / 260.0).g * 0.4;
  normal = normalize(normal + vec3(gully - 0.5, 0.0, 0.5 - gully) * 1.1);

  float steep = 1.0 - normal.y;
  vec3 ground = mix(vec3(0.09, 0.14, 0.06), vec3(0.42, 0.31, 0.22), smoothstep(0.18, 0.5, steep + (wood - 0.5) * 0.5));
  ground = mix(ground, vec3(0.85), smoothstep(620.0, 900.0, vPlace.y + (wood - 0.5) * 420.0) * smoothstep(0.75, 0.35, steep));

  float light = max(dot(normal, uSunDirection) * 0.85 + 0.15, 0.0);
  // The last light of the day only reaches the tops
  light *= smoothstep(-40.0, 260.0, vPlace.y - (0.12 - uSunDirection.y) * 2200.0) * 0.7 + 0.3;
  vec3 color = ground * (uShade * (0.55 + 0.45 * normal.y) * 1.1 + uGlint * light * 0.75);

  vec3 air = clearSky(normalize(vec3(from.x, max(from.y, 0.0) * 0.6 + away * 0.012, from.z)));
  float haze = 1.0 - exp(-away / 6200.0 * (0.75 + 1.5 * exp(-vPlace.y / 90.0)));
  gl_FragColor = vec4(mix(color, air, haze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

/** Mountains, headlands and islands far away. They stand still in the world. */
export function createHorizon(air: Air, { phone }: Detail) {
  const random = MathUtils.seededRandom
  random(3)
  for (let i = 0; i < lattice.length; i++) lattice[i] = random() * 2 - 1

  const fine = phone ? 0.6 : 1
  const count = (n: number) => Math.round(n * fine)
  const lands: Land[] = [
    range({ edge: 430, deep: 1000, height: 250, scale: 560, seed: 3 }, count(480), count(26)),
    range({ edge: 1750, deep: 1700, height: 680, scale: 1500, seed: 9 }, count(300), count(18)),
    range({ edge: 3900, deep: 2600, height: 1300, scale: 2600, seed: 17 }, count(260), count(20)),
    island(
      { x: -2500, z: -2300, wide: 620, deep: 300, height: 260, turn: 0.5 },
      count(70),
      count(26),
    ),
    island(
      { x: -4300, z: -1500, wide: 1100, deep: 480, height: 420, turn: 1.1 },
      count(80),
      count(26),
    ),
    island(
      { x: -250, z: -7600, wide: 1300, deep: 520, height: 420, turn: -0.12 },
      count(110),
      count(26),
    ),
    island(
      { x: -4700, z: -6900, wide: 900, deep: 420, height: 330, turn: 0.2 },
      count(80),
      count(24),
    ),
    island(
      { x: -1500, z: 1900, wide: 900, deep: 420, height: 260, turn: -0.4 },
      count(70),
      count(22),
    ),
  ]

  const total = lands.reduce((sum, { rows, columns }) => sum + (rows + 1) * (columns + 1), 0)
  const position = new Float32Array(total * 3)
  const index: number[] = []
  const at = new Vector3()
  let first = 0
  for (const { rows, columns, at: put } of lands) {
    for (let row = 0; row <= rows; row++)
      for (let column = 0; column <= columns; column++) {
        const i = first + row * (columns + 1) + column
        put(column / columns, row / rows, at)
        at.toArray(position, i * 3)
        if (row && column) {
          const back = i - columns - 1
          index.push(back - 1, back, i - 1, i - 1, back, i)
        }
      }
    first += (rows + 1) * (columns + 1)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const normals = geometry.getAttribute('normal')
  for (let i = 0; i < normals.count; i++)
    if (normals.getY(i) < 0) normals.setXYZ(i, -normals.getX(i), -normals.getY(i), -normals.getZ(i))

  const uniforms = { ...air.uniforms, uSunDirection: shared.uSunDirection }
  const land = new Mesh(
    geometry,
    new ShaderMaterial({
      name: 'Horizon',
      side: DoubleSide,
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    }),
  )
  land.frustumCulled = false
  land.renderOrder = 80

  const group = new Group()
  group.add(land, createVillages(air, position))
  return group
}

/** Small warm lights on the far shores at night, in clusters. */
function createVillages(air: Air, land: Float32Array) {
  const random = MathUtils.seededRandom
  random(21)
  const places: number[] = []
  const count = land.length / 3
  for (let village = 0; village < 400 && places.length < 260 * 3; village++) {
    const i = Math.floor(random() * count) * 3
    const [x, y, z] = [land[i]!, land[i + 1]!, land[i + 2]!]
    if (y < 4 || y > 110) continue
    const houses = 3 + Math.floor(random() * 9)
    for (let house = 0; house < houses; house++) {
      const spread = 60 + random() * 90
      places.push(
        x + (random() - 0.5) * spread,
        y + 6 + random() * 10,
        z + (random() - 0.5) * spread * 3,
      )
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3))
  const lights = new Points(
    geometry,
    new ShaderMaterial({
      name: 'Villages',
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: air.uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vColor;
        uniform float uNight;
        void main() {
          vec3 from = position - cameraPosition;
          float away = length(from);
          float near = away < 4000.0 ? away : 4000.0 + 4200.0 * (1.0 - exp((4000.0 - away) / 4200.0));
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * from * (near - 60.0) / away, 1.0);
          float kind = fract(position.x * 0.37 + position.z * 0.11);
          vColor = mix(vec3(1.0, 0.55, 0.2), vec3(1.0, 0.85, 0.6), kind) * (0.5 + kind) * uNight;
          gl_PointSize = clamp(5200.0 / away, 1.5, 4.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vColor * smoothstep(1.0, 0.1, r), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  )
  lights.frustumCulled = false
  lights.renderOrder = -90
  return lights
}
