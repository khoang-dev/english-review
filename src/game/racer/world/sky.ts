import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  Points,
  RepeatWrapping,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three'
import { shared } from '../shared'
import type { Detail } from '../types'

/** Times of day the colours below belong to; in between they are mixed. */
const TIMES = [0, 0.17, 0.34, 0.57, 0.78, 1] as const

/** Colours as they look on the screen, one per time of day. */
const COLORS = {
  /** Straight up. */
  zenith: ['#06458c', '#0f3c86', '#1c2676', '#0b0f42', '#070a2e', '#050822'],
  /** About a third of the way up. */
  upper: ['#1f8abd', '#3a7cc0', '#5d459c', '#232466', '#121445', '#0b0e36'],
  /** Above the horizon, on the side of the sun. */
  low: ['#d9c49a', '#dba57c', '#dc5678', '#6a3a86', '#2a2059', '#181746'],
  horizon: ['#df9d5a', '#df7f47', '#de6438', '#cf5a48', '#63305f', '#281d4e'],
  /** The same on the side turned away from the sun. */
  farLow: ['#93c3d0', '#bba9bd', '#a66a9e', '#3d3379', '#18194c', '#10123c'],
  farHorizon: ['#dabb9f', '#cb999a', '#77669e', '#292a65', '#151744', '#0f1236'],
  /** Glow around the sun, and the clouds it shines on. */
  halo: ['#ecae62', '#ec8f4a', '#ea6030', '#c9503a', '#602c42', '#281a38'],
  lit: ['#ecd2aa', '#ecb285', '#ea7a62', '#a04f78', '#40336f', '#2a2a58'],
  shade: ['#7d8fae', '#80759c', '#5f4482', '#251f58', '#0f1136', '#0b0d2a'],
  /** Lamps of the city on the haze above it. */
  town: ['#000000', '#000000', '#000000', '#74304f', '#9a3c68', '#a03e6c'],
  /** The sea: its own colour far out, and near the camera where light shines through. */
  deep: ['#0b4a5c', '#11405a', '#1a2c56', '#0b1236', '#060c26', '#040a20'],
  tint: ['#2a8f92', '#2d7788', '#3a4a7c', '#172250', '#0d1838', '#0a1430'],
} as const

type Colors = Record<keyof typeof COLORS, Color>

const curve = (value: number) => {
  const a = 1 - 0.983729 * value
  const b = 0.0245786 - 0.432951 * value
  const c = 0.000090537 + 0.238081 * value
  return (0.6 * (Math.sqrt(b * b + 4 * a * c) - b)) / (2 * a)
}

/** The light that film (the ACES curve) turns into this colour on the screen. */
function lightOf(color: string): Color {
  const light = new Color(color)
  return light.setRGB(curve(light.r), curve(light.g), curve(light.b))
}

const TABLE = Object.fromEntries(
  Object.entries(COLORS).map(([name, row]) => [name, row.map(lightOf)]),
) as Record<keyof Colors, Color[]>

/** Where `day` lies in the table: a column and how far it is on the way to the next. */
function column(day: number): [index: number, mix: number] {
  let i = 0
  while (i < TIMES.length - 2 && TIMES[i + 1]! <= day) i++
  return [i, MathUtils.clamp((day - TIMES[i]!) / (TIMES[i + 1]! - TIMES[i]!), 0, 1)]
}

/** A number that changes with the time of day; `row` has a value for each of TIMES. */
export function during(row: readonly number[], day: number): number {
  const [i, t] = column(day)
  return row[i]! + (row[i + 1]! - row[i]!) * t
}

/** What sky, sea and far land have in common, as uniforms. */
export type Air = ReturnType<typeof createAir>

export function createAir(detail: Detail) {
  const colors = Object.fromEntries(
    Object.keys(COLORS).map((name) => [name, new Color()]),
  ) as Colors
  const sun = new Vector3()
  const moon = new Vector3()
  return {
    colors,
    sun,
    moon,
    uniforms: {
      uTime: shared.uTime,
      uNight: shared.uNight,
      uNoise: { value: createNoise(detail.phone ? 256 : 384) },
      uZenith: { value: colors.zenith },
      uUpper: { value: colors.upper },
      uLow: { value: colors.low },
      uHorizon: { value: colors.horizon },
      uFarLow: { value: colors.farLow },
      uFarHorizon: { value: colors.farHorizon },
      uHalo: { value: colors.halo },
      uLit: { value: colors.lit },
      uShade: { value: colors.shade },
      uTown: { value: colors.town },
      uDeep: { value: colors.deep },
      uTint: { value: colors.tint },
      /** Light of the sun or the moon as it falls on the land and glitters on the sea. */
      uGlint: { value: new Color() },
      /** True place of the sun, also below the horizon, and of the moon. */
      uSun: { value: sun },
      uMoon: { value: moon },
      /** Sun disc and moon: how bright they are. */
      uDisc: { value: 1 },
      uMoonlight: { value: 0 },
      /** Towards the city, and how much of the horizon it lights. */
      uTownWay: { value: new Vector2(0, -1) },
      uTownWide: { value: 0 },
      /** Metres to the city. */
      uTownFar: { value: 4000 },
    },
  }
}

/** A direction, given in degrees to the left of -z and above the horizon. */
export function place(left: number, up: number, out: Vector3) {
  const around = MathUtils.degToRad(left)
  const above = MathUtils.degToRad(up)
  return out.set(
    -Math.sin(around) * Math.cos(above),
    Math.sin(above),
    -Math.cos(around) * Math.cos(above),
  )
}

/** Set colours and the places of sun and moon for a time of day. */
export function tune(air: Air, day: number) {
  const [i, t] = column(day)
  for (const name of Object.keys(TABLE) as (keyof Colors)[])
    air.colors[name].lerpColors(TABLE[name][i]!, TABLE[name][i + 1]!, t)
  place(23, during([11, 6.4, 1.3, -5, -9, -14], day), air.sun)
  place(-17, during([5, 5, 6, 10, 12, 13.5], day), air.moon)
  air.uniforms.uDisc.value = 1 - MathUtils.smoothstep(day, 0.4, 0.5)
  air.uniforms.uMoonlight.value = MathUtils.smoothstep(day, 0.42, 0.75)
}

/** What the air far away looks like in the direction `way`; the same sums as in `clearSky`. */
export function horizonColor({ colors, sun }: Air, way: Vector3, out: Color): Color {
  const flat = Math.hypot(way.x, way.z) * Math.hypot(sun.x, sun.z)
  const side = (0.5 + (0.5 * (way.x * sun.x + way.z * sun.z)) / Math.max(flat, 1e-4)) ** 2
  out.copy(colors.farLow).lerp(colors.low, side)
  haze.copy(colors.farHorizon).lerp(colors.horizon, side)
  return out.lerp(haze, 0.62)
}
const haze = new Color()

/** Colour of the clear sky: a gradient, warmer towards the sun, with a glow around it. */
export const SKY = /* glsl */ `
uniform vec3 uZenith, uUpper, uLow, uHorizon, uFarLow, uFarHorizon, uHalo, uTown;
uniform vec3 uSun;
uniform vec2 uTownWay;
uniform float uTownWide;

vec3 clearSky(vec3 d) {
  float h = max(d.y, 0.0);
  vec2 way = d.xz / max(length(d.xz), 1e-4);
  float side = 0.5 + 0.5 * dot(way, normalize(uSun.xz));
  side *= side;
  // Rounding can make this a bit less than nothing, and pow() then spoils the whole picture
  float ahead = max(0.5 + 0.5 * dot(way, uTownWay), 1e-4);
  vec3 color = mix(uZenith, uUpper, exp2(-h * 3.4));
  color = mix(color, mix(uFarLow, uLow, side), exp2(-h * 11.0));
  color = mix(color, mix(uFarHorizon, uHorizon, side), exp2(-h * 27.0));

  // The glow is wide along the horizon and low above it
  vec3 off = d - uSun;
  float near = length(off);
  float wide = length(vec3(off.x, off.y * 2.1, off.z));
  color += uHalo * (0.9 * exp(-near * 12.0) + 0.3 * exp(-wide * 4.6));

  float town = exp2(-h * 17.0) * pow(ahead, mix(10.0, 0.6, uTownWide));
  return color + uTown * town;
}
`

/** Smooth noise that repeats without a seam, added to `out`. */
function addWaves(out: Float32Array, size: number, cells: number, amount: number, seed: number) {
  const random = MathUtils.seededRandom
  random(seed)
  const lattice = new Float32Array(cells * cells * 2)
  for (let i = 0; i < cells * cells; i++) {
    const angle = random() * Math.PI * 2
    lattice[i * 2] = Math.cos(angle) * amount
    lattice[i * 2 + 1] = Math.sin(angle) * amount
  }
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
  for (let y = 0; y < size; y++) {
    const v = ((y + 0.5) / size) * cells
    const row = Math.floor(v)
    const next = (row + 1) % cells
    const b = v - row
    const down = fade(b)
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * cells
      const left = Math.floor(u)
      const right = (left + 1) % cells
      const a = u - left
      const across = fade(a)
      const corner = (i: number, j: number, dx: number, dy: number) => {
        const at = (j * cells + i) * 2
        return lattice[at]! * dx + lattice[at + 1]! * dy
      }
      const low = corner(left, row, a, b)
      const high = corner(left, next, a, b - 1)
      out[y * size + x]! +=
        (low + (corner(right, row, a - 1, b) - low) * across) * (1 - down) +
        (high + (corner(right, next, a - 1, b - 1) - high) * across) * down
    }
  }
}

/** Round billows like the tops of clouds: the nearer a cell's middle, the higher. */
function addBillows(out: Float32Array, size: number, cells: number, amount: number, seed: number) {
  const random = MathUtils.seededRandom
  random(seed)
  const points = Float32Array.from({ length: cells * cells * 2 }, () => random())
  for (let y = 0; y < size; y++) {
    const v = ((y + 0.5) / size) * cells
    const row = Math.floor(v)
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * cells
      const left = Math.floor(u)
      let nearest = 2
      for (let j = row - 1; j <= row + 1; j++)
        for (let i = left - 1; i <= left + 1; i++) {
          const at = (((j + cells) % cells) * cells + ((i + cells) % cells)) * 2
          const dx = i + points[at]! - u
          const dy = j + points[at + 1]! - v
          nearest = Math.min(nearest, dx * dx + dy * dy)
        }
      out[y * size + x]! += (1 - nearest) * amount
    }
  }
}

/** Four seamless noises: two soft ones, billows, and sharp ridges. */
function createNoise(size: number): DataTexture {
  const layers = Array.from({ length: 4 }, () => new Float32Array(size * size))
  const [soft, other, billows, ridges] = layers as [
    Float32Array,
    Float32Array,
    Float32Array,
    Float32Array,
  ]
  for (let octave = 0; octave < 6; octave++) {
    addWaves(soft, size, 4 << octave, 0.52 ** octave, 11 + octave)
    addWaves(other, size, 6 << octave, 0.55 ** octave, 31 + octave)
  }
  for (let octave = 0; octave < 4; octave++)
    addBillows(billows, size, 5 << octave, 0.5 ** octave, 51 + octave)
  const wave = new Float32Array(size * size)
  for (let octave = 0; octave < 5; octave++) {
    wave.fill(0)
    addWaves(wave, size, 5 << octave, 1, 71 + octave)
    for (let i = 0; i < wave.length; i++) ridges[i]! += (1 - Math.abs(wave[i]!) * 2) * 0.5 ** octave
  }

  const data = new Uint8Array(size * size * 4)
  layers.forEach((layer, channel) => {
    let low = Infinity
    let high = -Infinity
    for (const value of layer) {
      low = Math.min(low, value)
      high = Math.max(high, value)
    }
    for (let i = 0; i < layer.length; i++)
      data[i * 4 + channel] = ((layer[i]! - low) / (high - low)) * 255
  })
  const texture = new DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

const DOME_VERTEX = /* glsl */ `
varying vec3 vDirection;
void main() {
  // One triangle over the whole picture, behind everything; a box around the camera gets cut wrongly
  // on some devices where its corners lie behind the viewer
  vec3 ray = vec3(
    (position.x + projectionMatrix[2][0]) / projectionMatrix[0][0],
    (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1],
    -1.0
  );
  vDirection = ray * mat3(viewMatrix);
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`

const DOME_FRAGMENT = /* glsl */ `
varying vec3 vDirection;
uniform sampler2D uNoise;
uniform float uTime, uNight, uDisc, uMoonlight, uGround;
uniform vec3 uMoon, uLit, uShade;
${SKY}

float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

/** Thin clouds high above, drawn out by the wind; seen in perspective like a ceiling. */
vec2 wisps(vec3 d) {
  vec2 p = d.xz / (d.y + 0.17);
  p = vec2(p.x * 0.34 + p.y * 0.94, p.x * 0.94 - p.y * 0.34);
  p = p * vec2(0.055, 0.24) + vec2(uTime * 0.0009, 0.0);
  vec2 bend = texture(uNoise, p * vec2(1.0, 0.7) + 0.31).rg - 0.5;
  p += bend * vec2(0.09, 0.16);
  float big = texture(uNoise, p).r;
  float fine = texture(uNoise, p * vec2(2.7, 3.9) + 0.4).g;
  float n = big * 0.68 + fine * 0.32;
  float amount = smoothstep(0.5, 0.86, n);
  return vec2(amount * smoothstep(0.015, 0.16, d.y), fine);
}

/** Banks of round clouds standing on the horizon. Gives how thick they are at p. */
float bank(vec2 p) {
  float heads = texture(uNoise, vec2(p.x * 0.5, 0.37)).r;
  float round = textureLod(uNoise, p * 2.0, 2.0).b;
  float small = textureLod(uNoise, p * 5.0 + 0.3, 1.0).b;
  float fine = textureLod(uNoise, p * 14.0 + 0.1, 0.0).b;
  float tower = (heads - 0.37) * 2.2 - p.y * 4.6;
  // Puffs swell the towers but don't float beside them
  float puffs = (round - 0.55) * 0.75 + (small - 0.5) * 0.3 + (fine - 0.5) * 0.11;
  return tower + max(tower, 0.0) * 0.8 + puffs * smoothstep(-0.35, 0.2, tower);
}

void main() {
  vec3 d = normalize(vDirection);
  vec3 color = clearSky(d);
  float toSun = length(d - uSun);

  // The milky way, a band across the whole sky
  if (uNight > 0.8) {
    float off = dot(d, vec3(0.62, -0.54, -0.57));
    vec2 along = vec2(dot(d, vec3(0.74, 0.64, 0.21)), off * 1.6);
    float dust = texture(uNoise, along * 0.55).r * 0.6 + texture(uNoise, along * 1.7).g * 0.4;
    float band = exp(-off * off * 26.0) * smoothstep(0.34, 0.8, dust) * smoothstep(0.02, 0.5, d.y);
    color += vec3(0.075, 0.068, 0.11) * band * (uNight - 0.8) * 5.0 * uMoonlight;
  }

  // Moon, with darker seas and a wide halo
  float toMoon = length(d - uMoon);
  if (uMoonlight > 0.0) {
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), uMoon));
    vec2 disc = vec2(dot(d, right), dot(d, cross(uMoon, right))) / 0.034;
    float inside = smoothstep(1.03, 0.97, length(disc)) * step(0.0, dot(d, uMoon));
    float seas = texture(uNoise, disc * 0.13 + 0.42).r;
    vec3 face = mix(vec3(1.15, 1.1, 1.0), vec3(0.42, 0.44, 0.5), smoothstep(0.4, 0.66, seas));
    color = mix(color, face, inside * uMoonlight);
    float halo = 0.16 * exp(-toMoon * 14.0) + 0.05 * exp(-toMoon * 3.6);
    color += vec3(0.62, 0.74, 1.0) * halo * uMoonlight * (1.0 - inside);
  }

  float facing = max(dot(d, uSun), 0.0);
  vec2 thin = wisps(d);
  vec3 silk = mix(uShade, uLit, 0.45 + 0.55 * thin.y) + uHalo * pow(facing, 24.0) * 0.8;
  color = mix(color, silk, thin.x * 0.55);

  // The sun: a big soft disc, redder towards its edge and near the horizon
  float disc = smoothstep(0.0315, 0.0285, toSun) * uDisc * (1.0 - uGround);
  vec3 fire = mix(uHalo * 5.5, uHalo * 8.0 + 1.2, smoothstep(0.03, 0.0, toSun));
  color = mix(color, fire, disc);

  if (d.y < 0.34 && d.y > -0.02) {
    float around = atan(d.x, -d.z) / 6.2831853;
    vec2 p = vec2(around * 4.0 + uTime * 0.0004, d.y);
    float height = bank(p);
    if (height > 0.0) {
      vec2 toLight = normalize(vec2(dot(cross(d, vec3(0.0, 1.0, 0.0)), uSun), uSun.y - d.y + 0.12));
      float lit = height - bank(p + toLight * vec2(0.63, 1.0) * 0.03);
      float edge = smoothstep(0.0, 0.14, height);
      float light = smoothstep(-0.16, 0.24, lit) * (0.6 + 0.4 * smoothstep(0.0, 0.13, d.y));
      // Opposite the sun the clouds are lit from the front
      light = mix(light, 1.0, 0.25 - 0.25 * dot(d, uSun));
      vec3 cloud = mix(uShade, uLit * 1.15, light);
      cloud += uHalo * (1.0 - smoothstep(0.0, 0.22, height)) * pow(facing, 5.0) * 0.9;
      cloud = mix(cloud, color, 0.25 + 0.5 * exp2(-max(d.y, 0.0) * 22.0));
      color = mix(color, cloud, edge * smoothstep(-0.01, 0.01, d.y));
    }
  }

  color = mix(color, color * 0.4, uGround * smoothstep(0.012, -0.012, d.y));
  // A little grain in steps of the screen's own colours, against bands
  color = sqrt(max(color, 0.0)) + (grain(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(color * color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

/** Sky with sun, moon, clouds and stars. `mirrored` is what reflections see of it. */
export function createSky(air: Air, { calm, density }: Detail) {
  const group = new Group()
  const screen = new BufferGeometry().setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
  )
  const make = (ground: number) => {
    const dome = new Mesh(
      screen,
      new ShaderMaterial({
        name: 'Sky',
        side: DoubleSide,
        depthWrite: false,
        uniforms: { ...air.uniforms, uGround: { value: ground } },
        vertexShader: DOME_VERTEX,
        fragmentShader: DOME_FRAGMENT,
      }),
    )
    dome.frustumCulled = false
    // Last of all solid things, so only what stays visible is painted
    dome.renderOrder = 100
    return dome
  }
  group.add(make(0), createStars(air, Math.round(1500 * density), calm))
  return { group, mirrored: make(1) }
}

function createStars(air: Air, count: number, calm: boolean) {
  const random = MathUtils.seededRandom
  random(7)
  const position = new Float32Array(count * 3)
  const look = new Float32Array(count * 3)
  const at = new Vector3()
  for (let i = 0; i < count; i++) {
    at.setFromSphericalCoords(1, Math.acos(random()), random() * Math.PI * 2).toArray(
      position,
      i * 3,
    )
    // Few bright ones, many faint ones
    look.set([random() ** 5, random(), random()], i * 3)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('look', new BufferAttribute(look, 3))
  const stars = new Points(
    geometry,
    new ShaderMaterial({
      name: 'Stars',
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { ...air.uniforms, uTwinkle: { value: calm ? 0 : 0.45 } },
      vertexShader: /* glsl */ `
        attribute vec3 look;
        varying vec3 vColor;
        uniform float uTime, uNight, uTwinkle;
        void main() {
          gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
          float blink = 1.0 - uTwinkle * (0.5 + 0.5 * sin(uTime * (1.5 + look.y * 3.0) + look.z * 40.0));
          vec3 hue = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.86, 0.7), step(0.72, look.z));
          float up = smoothstep(0.03, 0.4, position.y);
          vColor = hue * (0.16 + look.x * 1.8) * blink * up * smoothstep(0.75, 1.0, uNight);
          gl_PointSize = 1.6 + look.x * 2.2;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vColor * smoothstep(1.0, 0.2, r), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  )
  stars.frustumCulled = false
  stars.renderOrder = -100
  return stars
}
