import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  RepeatWrapping,
  ShaderMaterial,
} from 'three'
import { shared } from '../shared'
import type { Detail } from '../types'
import { SKY } from './sky'
import type { Air } from './sky'

/** The surface is a disc around the camera; its rings get wider the further out they are. */
const RINGS = [0, 6, 15, 40, 110, 320, 950, 2800, 9000, 60000]
const SPOKES = 40

const VERTEX = /* glsl */ `
varying vec3 vPlace;
void main() {
  vPlace = vec3(position.x + cameraPosition.x, 0.0, position.z + cameraPosition.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPlace, 1.0);
  // The last ring lies behind what the camera can see: keep it, or the horizon would sink
  gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999);
}
`

const FRAGMENT = /* glsl */ `
varying vec3 vPlace;
uniform sampler2D uNoise, uWaves;
uniform float uTime, uNight, uTownFar;
uniform vec3 uSunDirection, uGlint, uDeep, uTint, uLit;
${SKY}

vec2 slope = vec2(0.0);
/** How much the waves too small to be seen here tilt the surface: far away it is all of them. */
float rough = 0.0022;
float height = 0.0;

/** Add waves that repeat every size metres and move along drift. */
void waves(vec2 at, mat2 turn, float size, vec2 drift, float steep) {
  vec4 wave = texture(uWaves, turn * at / size + drift * uTime);
  vec2 tilt = wave.rg * 2.0 - 1.0;
  slope += tilt * turn * steep;
  rough += max(wave.a - dot(tilt, tilt), 0.0) * steep * steep * 0.5;
  height += (wave.b - 0.5) * steep;
}

void main() {
  vec3 from = vPlace - cameraPosition;
  float away = length(from);
  vec3 view = -from / away;
  waves(vPlace.xz, mat2(0.94, 0.34, -0.34, 0.94), 290.0, vec2(0.004, 0.011), 0.20);
  waves(vPlace.xz, mat2(0.80, -0.60, 0.60, 0.80), 83.0, vec2(-0.009, 0.019), 0.26);
  waves(vPlace.xz, mat2(0.36, 0.93, -0.93, 0.36), 21.0, vec2(0.021, 0.034), 0.22);
  if (away < 260.0) waves(vPlace.xz, mat2(-0.6, 0.8, -0.8, -0.6), 5.3, vec2(0.05, 0.06), 0.2);
  // Seen flat, slopes that face away hide behind those that face the camera
  slope *= mix(1.0, 0.55, smoothstep(200.0, 2500.0, away));
  vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));

  float facing = clamp(dot(view, normal), 0.02, 1.0);
  float spread = sqrt(rough);
  float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0 * exp(-2.7 * spread)) / (1.0 + 22.0 * pow(spread, 1.5));
  vec3 ray = reflect(-view, normal);
  ray.y = abs(ray.y) + spread * 0.9 + 0.02;
  vec3 sky = clearSky(normalize(ray));

  vec3 body = mix(uDeep, uTint, 0.7 * exp(-away / 170.0) + clamp(height * 2.2, -0.12, 0.35));
  vec3 color = mix(body, sky, fresnel);

  // Glitter: how many of the small waves here mirror the sun (or the moon) into the eye
  vec3 halfway = normalize(uSunDirection + view);
  vec2 need = -halfway.xz / halfway.y - slope;
  float glitter = exp(-dot(need, need) / (2.0 * rough)) / (6.283 * rough);
  glitter *= fresnel / (4.0 * max(view.y, 0.03));
  float spark = texture(uWaves, vPlace.xz / 13.0 + uTime * vec2(0.11, -0.07)).b;
  spark *= texture(uWaves, vPlace.zx / 9.0 - uTime * vec2(0.06, 0.09)).b;
  glitter *= mix(0.35 + 5.0 * smoothstep(0.3, 0.5, spark), 1.0, smoothstep(150.0, 900.0, away));
  color += uGlint * 5.0 * glitter / (glitter + 5.0);

  // A few crests break
  if (away < 700.0) {
    float lace = texture(uNoise, vPlace.xz / 11.0 + slope).b * texture(uNoise, vPlace.xz / 3.1).g;
    float crest = smoothstep(0.125, 0.21, height) * smoothstep(0.3, 0.5, lace);
    color = mix(color, uLit * 0.8, crest * 0.7 * smoothstep(700.0, 150.0, away));
  }

  // The lights of the city stand on the water as long streaks
  float along = dot(from.xz, uTownWay);
  if (uNight > 0.0 && along > 0.0) {
    float x = (from.z * uTownWay.x - from.x * uTownWay.y) / along * uTownFar + slope.x * 160.0;
    vec4 broad = textureLod(uNoise, vec2(x / 2300.0, 0.13), 0.0);
    vec4 narrow = textureLod(uNoise, vec2(x / 640.0, 0.57), 0.0);
    vec3 neon = mix(vec3(1.0, 0.16, 0.5), vec3(0.12, 0.62, 1.0), smoothstep(0.42, 0.58, broad.r));
    neon = mix(neon, vec3(1.0, 0.55, 0.2), smoothstep(0.5, 0.66, broad.g));
    float light = pow(narrow.a, 5.0) * 3.2 + pow(narrow.g, 5.0);
    light *= exp(-view.y * 6.5) * (0.35 + smoothstep(-0.1, 0.12, height) * 1.1);
    light *= smoothstep(1150.0, 350.0, abs(x)) * smoothstep(160.0, 700.0, uTownFar);
    color += neon * light * uNight * 0.75;
  }

  vec3 haze = clearSky(normalize(vec3(from.x, away * 0.012, from.z)));
  color = mix(color, haze, 0.72 * (1.0 - exp(-away * away / 2.2e7)));
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

/**
 * Waves that repeat without a seam: the tilt in red and green, the height in blue. Alpha is the
 * square of the tilt, so that smaller pictures of it still know how rough the water was.
 */
function createWaves(size: number): DataTexture {
  const tiltX = new Float32Array(size * size)
  const tiltZ = new Float32Array(size * size)
  const height = new Float32Array(size * size)
  const random = MathUtils.seededRandom
  random(5)
  const table = (turns: number, phase: number) =>
    Float32Array.from({ length: size * 2 }, (_, i) => {
      const angle = ((i % size) / size) * turns * Math.PI * 2 + phase
      return i < size ? Math.sin(angle) : Math.cos(angle)
    })
  for (let wave = 0; wave < 56; wave++) {
    // Whole numbers of waves, most of them rolling about the same way
    const count = 2 + 26 * (wave / 55) ** 1.7
    const way = (random() - 0.5) * 2.2
    const nx = Math.round(Math.sin(way) * count)
    const nz = Math.round(Math.cos(way) * count) || 1
    const length = Math.hypot(nx, nz)
    const amount = 1 / length ** 1.35
    const across = table(nx, random() * Math.PI * 2)
    const down = table(nz, 0)
    for (let z = 0, i = 0; z < size; z++) {
      const sin = down[z]!
      const cos = down[z + size]!
      for (let x = 0; x < size; x++, i++) {
        const rise = across[x]! * cos + across[x + size]! * sin
        const run = across[x + size]! * cos - across[x]! * sin
        height[i]! += rise * amount
        tiltX[i]! += run * nx * amount
        tiltZ[i]! += run * nz * amount
      }
    }
  }
  const most = (values: Float32Array) => values.reduce((a, b) => Math.max(a, Math.abs(b)), 0)
  const steepest = Math.max(most(tiltX), most(tiltZ))
  const highest = most(height)
  const data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = tiltX[i]! / steepest
    const z = tiltZ[i]! / steepest
    data[i * 4] = (x * 0.5 + 0.5) * 255
    data[i * 4 + 1] = (z * 0.5 + 0.5) * 255
    data[i * 4 + 2] = ((height[i]! / highest) * 0.5 + 0.5) * 255
    data[i * 4 + 3] = Math.min(1, x * x + z * z) * 255
  }
  const texture = new DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

/** The sea at y = 0, all around the camera and up to the horizon. */
export function createSea(air: Air, { phone }: Detail) {
  const position = new Float32Array(RINGS.length * SPOKES * 3)
  const index: number[] = []
  RINGS.forEach((radius, ring) => {
    for (let spoke = 0; spoke < SPOKES; spoke++) {
      const angle = (spoke / SPOKES) * Math.PI * 2
      const at = ring * SPOKES + spoke
      position.set([Math.cos(angle) * radius, 0, Math.sin(angle) * radius], at * 3)
      const next = ring * SPOKES + ((spoke + 1) % SPOKES)
      if (ring) index.push(at - SPOKES, next - SPOKES, at, at, next - SPOKES, next)
    }
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setIndex(index)

  const waves = createWaves(256)
  waves.anisotropy = phone ? 4 : 8
  const sea = new Mesh(
    geometry,
    new ShaderMaterial({
      name: 'Sea',
      uniforms: {
        ...air.uniforms,
        uWaves: { value: waves },
        uSunDirection: shared.uSunDirection,
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    }),
  )
  sea.frustumCulled = false
  sea.renderOrder = 90
  return { sea, dispose: () => waves.dispose() }
}
