import {
  BufferAttribute,
  BufferGeometry,
  MathUtils,
  Mesh,
  ShaderMaterial,
  Sphere,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from 'three'
import type { Texture } from 'three'
import { shared } from '../../shared'
import { groundAt, LAND_FROM, LAND_TO, shoreAt, spotAt } from './land'
import { glsl } from './materials'
import { ARCH, STACKS } from './rocks'

/** Rows of points along the shore, and how far out they are in metres. */
const STEP = 4
const OUT = [-6, -3.5, -1.5, 0.5, 2.5, 5, 8.5, 13, 19, 27, 37, 50, 66, 88]
/** The band is drawn in pieces of this many rows. */
const PIECE = 100

const VERTEX = /* glsl */ `
  #include <fog_pars_vertex>
  attribute float shore;
  varying float vShore;
  varying vec3 vPlace;
  void main() {
    vShore = shore;
    vPlace = position;
    vec4 mvPosition = viewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAGMENT = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform sampler2D uGrain;
  uniform float uTime;
  uniform vec3 uSunDirection, uSunColor, uZenith, uHorizon;
  varying float vShore;
  varying vec3 vPlace;

  void main() {
    vec2 at = vPlace.xz;
    vec4 a = texture2D(uGrain, at * 0.021 + uTime * vec2(0.004, 0.0026));
    vec4 b = texture2D(uGrain, at.yx * 0.047 - uTime * vec2(0.005, 0.0071));
    vec4 c = texture2D(uGrain, at * 0.19 + (a.rg - 0.5) * 0.3 + uTime * vec2(-0.012, 0.009));
    float away = length(cameraPosition - vPlace);
    float calm = 1.0 / (1.0 + away * 0.012);
    vec2 slope = (a.gb + b.bg - 1.0) * 0.9 + (c.gb - 0.5) * 0.5 * calm;
    vec3 normal = normalize(vec3(slope.x, 2.6, slope.y));
    vec3 view = (cameraPosition - vPlace) / away;
    float fresnel = 0.03 + 0.97 * pow(1.0 - saturate(dot(normal, view)), 5.0);
    vec3 ray = reflect(-view, normal);

    // Sunlight and sky that fall on the water and light up the sand below
    vec3 daylight = (uZenith + uHorizon) * 0.4 + uSunColor * (0.12 + 0.5 * max(uSunDirection.y, 0.0));
    float deep = vShore + (a.r - 0.5) * 9.0;
    vec3 body = mix(${glsl('#b8e0c4')}, ${glsl('#36b9ae')}, smoothstep(0.0, 13.0, deep));
    body = mix(body, ${glsl('#0c6f86')}, smoothstep(10.0, 52.0, deep));
    body *= daylight * (0.8 + 0.45 * b.r);
    vec3 sky = mix(uHorizon, uZenith, sqrt(saturate(ray.y)));
    vec3 color = mix(body, sky, fresnel * 0.85);
    color += uSunColor * pow(saturate(dot(ray, uSunDirection)), 260.0) * 2.2;

    // Waves roll in; each front is dense and leaves torn lace behind
    float lace = 1.0 - smoothstep(0.04, 0.34, c.a * (0.55 + 0.9 * b.r));
    float phase = vShore / 10.5 + uTime * 0.17 + (a.r - 0.5) * 2.2 + (b.r - 0.5) * 0.7;
    float behind = fract(phase);
    float strength = 0.35 + 0.65 * fract(floor(phase) * 0.618);
    float rolling = smoothstep(30.0, 6.0, vShore) * smoothstep(0.3, 0.6, a.r * 0.6 + strength * 0.55);
    float foam = smoothstep(0.0, 0.05, behind) * exp(-behind * 7.0) * rolling * (0.65 + 0.5 * c.r);
    foam += smoothstep(0.75, 0.05, behind) * rolling * lace * 0.75;
    // The last of it runs up the beach and back
    float tongue = -1.9 + 1.7 * sin(uTime * 0.62 + a.r * 9.0) - b.r * 1.2;
    float ahead = vShore - tongue;
    foam += smoothstep(-0.1, 0.35, ahead) * exp(-max(ahead, 0.0) * 1.5) * 1.1;
    foam += smoothstep(5.0, 0.0, ahead) * lace * 0.6 * step(0.0, ahead);
    foam = saturate(foam) * smoothstep(-0.15, 0.1, ahead);

    float cover = smoothstep(0.0, 6.0, ahead) * 0.93 * (1.0 - smoothstep(46.0, 86.0, vShore + (a.r - 0.5) * 16.0));
    cover = max(cover, smoothstep(0.0, 0.5, ahead) * 0.22 * step(vShore, 40.0));
    // Never let the deep blue of the open sea show at the water's edge
    float brink = smoothstep(-4.4, -3.0, vShore);
    color = mix(color, daylight * ${glsl('#a99a78')}, brink * (1.0 - smoothstep(0.0, 2.5, ahead)) * 0.8);
    cover = max(cover, brink * 0.9);
    vec3 white = daylight * 0.95 + uSunColor * 0.12;
    color = mix(color, white, foam);
    gl_FragColor = vec4(color, max(cover, foam * 0.95));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

/** Rings of foam around the rocks in the sea; the outermost points lie beyond all colour. */
function createRings(): BufferGeometry {
  const SIDES = 28
  const position: number[] = []
  const shore: number[] = []
  const index: number[] = []
  const turned = (way: number) => ({
    // The two feet of the arch
    s: ARCH.s + way * ARCH.wide * Math.cos(0.55),
    x: ARCH.x - way * ARCH.wide * Math.sin(0.55),
    wide: way > 0 ? 5.5 : 7.5,
  })
  for (const { s, x, wide } of [...STACKS, turned(1), turned(-1)]) {
    const middle = spotAt(s, x, 0.16)
    const first = position.length / 3
    ;[-1.6, 1, 4, 9, 17].forEach((out, ring) => {
      for (let i = 0; i <= SIDES; i++) {
        const angle = (i / SIDES) * Math.PI * 2
        const radius = wide * 0.92 + out
        position.push(middle.x + Math.cos(angle) * radius, middle.y)
        position.push(middle.z + Math.sin(angle) * (radius + wide * 0.22))
        shore.push(ring === 4 ? 100 : out + 1.6)
        if (!ring || !i) continue
        const a = first + (ring - 1) * (SIDES + 1) + i
        index.push(a, a - 1, a + SIDES + 1, a - 1, a + SIDES, a + SIDES + 1)
      }
    })
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('shore', new BufferAttribute(new Float32Array(shore), 1))
  geometry.setIndex(index)
  return geometry
}

/** Shallow, turquoise water with rolling foam along the shore, just above the open sea. */
export function createSurf(grain: Texture) {
  const rows = Math.floor((LAND_TO - LAND_FROM) / STEP) + 1
  const lines = Array.from({ length: rows }, (_, i) => shoreAt(LAND_FROM + i * STEP))
  // Further out the waves follow the rough shape of the coast only
  const soft = (row: number, reach: number) => {
    let sum = 0
    let count = 0
    for (let i = -reach; i <= reach; i++) {
      sum += lines[MathUtils.clamp(row + i, 0, rows - 1)]!
      count++
    }
    return sum / count
  }
  const shoreline = lines.map((x, i) => spotAt(LAND_FROM + i * STEP, x, 0))
  const columns = OUT.length
  const position = new Float32Array(rows * columns * 3)
  const shore = new Float32Array(rows * columns)
  const at = new Vector3()
  for (let row = 0, i = 0; row < rows; row++) {
    const s = LAND_FROM + row * STEP
    for (const out of OUT) {
      const x = soft(row, Math.min(9, Math.max(0, Math.round(out / 7)))) - out
      const height = out > 0 ? 0.12 : Math.max(0.12, groundAt(s, x) + 0.05)
      spotAt(s, x, height, at).toArray(position, i * 3)
      let nearest = Math.abs(out) ** 2
      if (out > 1) {
        const reach = Math.ceil(out / STEP) + 1
        for (let k = Math.max(0, row - reach); k <= Math.min(rows - 1, row + reach); k++) {
          const dx = shoreline[k]!.x - at.x
          const dz = shoreline[k]!.z - at.z
          nearest = Math.min(nearest, dx * dx + dz * dz)
        }
      }
      shore[i++] = Math.sqrt(nearest) * Math.sign(out)
    }
  }
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      ...UniformsUtils.clone(UniformsLib.fog),
      uGrain: { value: grain },
      uTime: shared.uTime,
      uSunDirection: shared.uSunDirection,
      uSunColor: shared.uSunColor,
      uZenith: shared.uZenith,
      uHorizon: shared.uHorizon,
    },
    fog: true,
    transparent: true,
    depthWrite: false,
    // Wins against the open sea just below, however far away
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  })
  const attributes = {
    position: new BufferAttribute(position, 3),
    shore: new BufferAttribute(shore, 1),
  }
  const pieces: { mesh: Mesh; from: number; to: number }[] = []
  for (let from = 0; from < rows - 1; from += PIECE) {
    const to = Math.min(rows - 1, from + PIECE)
    const index: number[] = []
    for (let row = from; row < to; row++) {
      for (let column = 0; column + 1 < columns; column++) {
        const a = row * columns + column
        index.push(a, a + columns, a + 1, a + 1, a + columns, a + columns + 1)
      }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', attributes.position)
    geometry.setAttribute('shore', attributes.shore)
    geometry.setIndex(index)
    const middle = LAND_FROM + ((from + to) / 2) * STEP
    geometry.boundingSphere = new Sphere(spotAt(middle, -100, 0), 300)
    const mesh = new Mesh(geometry, material)
    mesh.renderOrder = 2
    pieces.push({ mesh, from: LAND_FROM + from * STEP, to: LAND_FROM + to * STEP })
  }
  const rings = new Mesh(createRings(), material)
  rings.renderOrder = 3
  pieces.push({ mesh: rings, from: LAND_FROM, to: LAND_TO })
  return pieces
}
