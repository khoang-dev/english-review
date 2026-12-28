import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  MathUtils,
  Mesh,
  Vector3,
} from 'three'
import { landAt } from '../../track'
import { Dice } from './dice'
import type { Glows } from './glows'
import { LAND } from './ground'
import { cityMaterial } from './paint'
import { STREET } from './place'
import type { Look, Walls } from './walls'

/** Towers behind the houses: the skyline seen from the bridge, and what rises above the street. */

/** Peaks of the skyline: metres to the right of the bridge, height, and how wide they are. */
const PEAKS = [
  [190, 380, 120],
  [-265, 260, 105],
  [430, 120, 90],
  [770, 210, 130],
  [-660, 160, 130],
  [-1050, 85, 180],
  [1180, 100, 160],
] as const
const BRIDGE_X = -41

const NEON = ['#ff3d9a', '#25d5ff', '#8d55ff', '#ffb23c', '#3f7dff', '#ff6a3c', '#43ffc0'] as const
const TINTS = ['#3a4168', '#4a3f66', '#31476a', '#574a68', '#2c3558', '#5a4658'] as const

const LOOK: Look = {
  kind: 'rooms',
  bay: 3.9,
  floor: 3.7,
  pane: [0.13, 0.2, 0.82, 0.12],
  lit: 0.5,
  rooms: 'mixed',
  tint: TINTS[0],
}

/** Middle of the road by z, to keep the towers off the street. */
function roadLine() {
  const line: Vector3[] = []
  for (let s = STREET.from; s <= STREET.to; s += 10) line.push(landAt(s, 0, 0))
  return (z: number) => {
    const at = line.findIndex((point) => point.z < z)
    return (at < 0 ? line.at(-1)! : line[at]!).x
  }
}

/** Walls around a shape with `sides` corners. */
function prism(
  walls: Walls,
  x: number,
  z: number,
  [wide, deep]: readonly [number, number],
  sides: number,
  turn: number,
  low: number,
  high: number,
  look: Look,
  seed: number,
) {
  const corners = Array.from({ length: sides }, (_, i) => {
    // Seen from above the corners run against the clock, so every wall looks outwards
    const angle = ((i + 0.5) / sides) * Math.PI * 2
    const reach = 1 / Math.cos(Math.PI / sides)
    const px = Math.sin(angle) * reach * wide * 0.5
    const pz = Math.cos(angle) * reach * deep * 0.5
    const cos = Math.cos(turn)
    const sin = Math.sin(turn)
    return new Vector3(x + px * cos + pz * sin, 0, z - px * sin + pz * cos)
  })
  corners.forEach((a, i) => walls.add(a, corners[(i + 1) % sides]!, low, high, look, seed))
}

export function buildSkyline(walls: Walls, glows: Glows) {
  const dice = new Dice(2077)
  const roadAt = roadLine()
  for (let row = 0; row < 34; row++) {
    const z = -3535 - row * 70
    const road = roadAt(z)
    const reach = row < 12 ? 1450 - row * 30 : 460
    for (let x = -reach; x < reach; x += dice.range(44, 74)) {
      const px = (row < 12 ? BRIDGE_X : road) + x
      const pz = z + dice.range(-22, 22)
      const wide = dice.range(24, 42)
      const deep = dice.range(24, 40)
      if (Math.abs(px - road) < 50 + wide * 0.75) continue
      const envelope = PEAKS.reduce(
        (sum, [at, high, spread]) => sum + high * Math.exp(-(((px - at) / spread) ** 2)),
        0,
      )
      // Low houses at the water, the peaks some rows behind
      const rise = row < 12 ? MathUtils.smoothstep(row, -1, 5) : 0.55
      const height = 22 + dice.range(0, 34) + (envelope + 26) * rise * dice.range(0.3, 1.05) ** 1.3
      if (dice.chance(0.12)) continue
      tower(px, pz, wide, deep, height, dice, walls, glows)
    }
  }
  // Light of the streets on the haze between the rows
  for (const [x, z, color, size, power] of [
    [150, -3900, '#ff3f9e', 620, 0.06],
    [-240, -3900, '#7a4bff', 560, 0.07],
    [430, -4100, '#3f7dff', 700, 0.06],
    [-640, -4000, '#ff6a4a', 620, 0.05],
    [780, -3950, '#ff4fb0', 640, 0.05],
    [20, -4400, '#ffa050', 520, 0.05],
  ] as const)
    glows.add(new Vector3(x, 60, z), color, size, power, { soft: 1 })
}

function tower(
  x: number,
  z: number,
  wide: number,
  deep: number,
  height: number,
  dice: Dice,
  walls: Walls,
  glows: Glows,
) {
  const seed = dice.next()
  const color = dice.pick(NEON)
  const accents = ['edges', 'crown', 'floors', 'stripes', 'crown'] as const
  const bright = height > 95 ? 0.75 : 0.3
  const accent = dice.chance(bright)
    ? { kind: dice.pick(accents), color, power: dice.range(1.1, 2.1) }
    : undefined
  const glassy = dice.chance(0.4)
  const look: Look = {
    ...LOOK,
    tint: dice.pick(TINTS),
    rooms: dice.pick(['homes', 'homes', 'offices', 'mixed'] as const),
    lit: dice.range(0.16, 0.46),
    ...(glassy && { kind: 'glass', bay: 3.2, pane: [0.05, 0.14, 0.94, 0.05] as const }),
  }
  const shape = dice.next()
  const turn = dice.range(-0.35, 0.35)
  const low = LAND - 2
  const top = low + height
  const lit: Look = { ...look, accent }
  if (height < 60 || shape < 0.3) prism(walls, x, z, [wide, deep], 4, turn, low, top, lit, seed)
  else if (shape < 0.65) {
    // Steps get narrower towards the top
    const steps = [0, 0.58, 0.82, 1]
    for (let i = 0; i < 3; i++) {
      const size = [wide * (1 - i * 0.22), deep * (1 - i * 0.22)] as const
      const part = i === 2 || accent?.kind !== 'crown' ? lit : look
      prism(
        walls,
        x,
        z,
        size,
        4,
        turn,
        low + height * steps[i]!,
        low + height * steps[i + 1]!,
        part,
        seed,
      )
    }
  } else
    prism(
      walls,
      x,
      z,
      [wide, wide],
      shape < 0.85 ? 8 : 12,
      turn,
      low,
      top,
      { ...lit, bay: 3.4 },
      seed,
    )
  if (height < 110) return
  const mast = height * dice.range(0.12, 0.26)
  const plain: Look = {
    ...LOOK,
    kind: 'plain',
    tint: '#8a86a8',
    accent: { kind: 'edges', color, power: 0.7 },
  }
  prism(walls, x, z, [2.4, 2.4], 4, turn, top, top + mast, plain, seed)
  glows.add(new Vector3(x, top + mast, z), '#ff1c28', 13, 2.4, {
    blink: 'beacon',
    phase: dice.next(),
    soft: 0.35,
  })
}

const LANDMARK = { x: 54, z: -6090, height: 620 } as const

/** Half the width of the landmark at a height from 0 to 1: a slim waist, like a twisted net. */
const waist = (t: number) => 26 + 62 * (t - 0.66) ** 2 * (t < 0.66 ? 1.5 : 2.2)

const NET_VERTEX = /* glsl */ `
  varying vec2 vNet;
  #include <fog_pars_vertex>
  void main() {
    vNet = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const NET_FRAGMENT = /* glsl */ `
  varying vec2 vNet;
  uniform float uTime, uNight;
  #include <fog_pars_fragment>
  float line(float at, float width) {
    float w = fwidth(at);
    float away = abs(fract(at) - 0.5);
    float sharp = smoothstep(width + w, width, 0.5 - away) * min(1.0, width / max(w, 1e-4) + 0.35);
    return mix(sharp, width * 2.0, smoothstep(0.3, 0.9, w));
  }
  void main() {
    float up = vNet.y;
    float net = line(vNet.x * 24.0 + up * 7.0, 0.05) + line(vNet.x * 24.0 - up * 7.0, 0.05);
    net += line(up * 34.0, 0.035) * 0.6;
    // Colours climb the tower; every now and then a bright ring runs to the top
    vec3 hue = 0.5 + 0.5 * cos(6.2831 * (up * 0.8 - uTime * 0.05 + vec3(0.92, 0.55, 0.28)));
    vec3 color = mix(vec3(1.0, 0.16, 0.55), hue, 0.65);
    float ring = exp(-abs(up - fract(uTime * 0.11) * 1.3) * 26.0);
    color = color * net * (1.1 + 2.6 * ring) + color * 0.13;
    #ifdef USE_FOG
      color *= max(exp(-pow(fogDensity * vFogDepth * 0.32, 2.0)), 0.42) * smoothstep(0.0, 0.12, up + 0.03);
    #endif
    gl_FragColor = vec4(color * uNight * 1.5, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** The tower at the end of the finish straight: small above the bridge, huge at the finish. */
export function createLandmark(walls: Walls, glows: Glows): Mesh {
  const { x, z, height } = LANDMARK
  const columns = 48
  const rows = 40
  const position: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (let j = 0; j <= rows; j++) {
    const t = j / rows
    for (let i = 0; i <= columns; i++) {
      const angle = (i / columns) * Math.PI * 2
      position.push(
        x + Math.sin(angle) * waist(t),
        LAND + t * height * 0.8,
        z + Math.cos(angle) * waist(t) * 0.86,
      )
      uv.push(i / columns, t)
      if (i < columns && j < rows) {
        const a = j * (columns + 1) + i
        index.push(a, a + 1, a + columns + 1, a + columns + 1, a + 1, a + columns + 2)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  geometry.setIndex(index)
  const net = new Mesh(
    geometry,
    cityMaterial(
      {},
      {
        vertexShader: NET_VERTEX,
        fragmentShader: NET_FRAGMENT,
        side: DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      },
    ),
  )
  net.renderOrder = 4
  const core: Look = { ...LOOK, kind: 'plain', tint: '#2a2448' }
  prism(walls, x, z, [30, 30], 12, 0, LAND, LAND + height * 0.8, core, 0.3)
  const top = LAND + height * 0.8
  const spire: Look = {
    ...core,
    tint: '#a9a2d8',
    accent: { kind: 'edges', color: '#ff7ac0', power: 1.6 },
  }
  prism(walls, x, z, [9, 9], 4, 0.4, top, top + height * 0.11, spire, 0.3)
  prism(walls, x, z, [4, 4], 4, 0.4, top + height * 0.11, top + height * 0.2, spire, 0.3)
  glows.add(new Vector3(x, top + height * 0.2, z), '#ff2030', 42, 2.6, {
    blink: 'beacon',
    soft: 0.4,
  })
  glows.add(new Vector3(x, top * 0.55, z), '#ff5fc0', 560, 0.12, { soft: 1 })
  return net
}
