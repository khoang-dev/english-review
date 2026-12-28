import {
  Color,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshLambertMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
} from 'three'
import type { IUniform, Material } from 'three'
import { shared } from '../../shared'
import { random } from './kit'

/** A colour as a GLSL vector in linear space. */
export const glsl = (color: string, amount = 1) => {
  const { r, g, b } = new Color(color).multiplyScalar(amount)
  return `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`
}

/**
 * Noise as a tile of 256 dots: soft lumps in red, their slope in green and blue, and cells with
 * dark borders in alpha. Ground, rocks and water all read it at different sizes.
 */
export function createGrain(): DataTexture {
  const SIZE = 256
  const chance = random(5)
  const table = Float32Array.from({ length: SIZE * SIZE }, () => chance())
  const lumps = new Float32Array(SIZE * SIZE)
  let share = 0.5
  for (let period = 6; period <= 96; period *= 2, share *= 0.56) {
    for (let y = 0, at = 0; y < SIZE; y++) {
      const v = (y / SIZE) * period
      const j = Math.floor(v)
      const fy = (v - j) * (v - j) * (3 - 2 * (v - j))
      const low = j * SIZE + period
      const high = ((j + 1) % period) * SIZE + period
      for (let x = 0; x < SIZE; x++, at++) {
        const u = (x / SIZE) * period
        const i = Math.floor(u)
        const fx = (u - i) * (u - i) * (3 - 2 * (u - i))
        const next = (i + 1) % period
        const a = table[low + i]! + (table[low + next]! - table[low + i]!) * fx
        const b = table[high + i]! + (table[high + next]! - table[high + i]!) * fx
        lumps[at]! += (a + (b - a) * fy) * share
      }
    }
  }
  const CELLS = 14
  const data = new Uint8Array(SIZE * SIZE * 4)
  const wrap = (n: number, size: number) => (n + size) % size
  for (let y = 0, at = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++, at += 4) {
      const height = (px: number, py: number) => lumps[wrap(py, SIZE) * SIZE + wrap(px, SIZE)]!
      data[at] = Math.min(255, Math.max(0, (height(x, y) - 0.56) * 1.35 + 0.5) * 255)
      data[at + 1] = Math.min(255, Math.max(0, 128 + (height(x + 1, y) - height(x - 1, y)) * 900))
      data[at + 2] = Math.min(255, Math.max(0, 128 + (height(x, y + 1) - height(x, y - 1)) * 900))
      // Distance to the border between the two nearest of some random points
      const u = (x / SIZE) * CELLS
      const v = (y / SIZE) * CELLS
      let first = 9
      let second = 9
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const cx = Math.floor(u) + i
          const cy = Math.floor(v) + j
          const cell = wrap(cy, CELLS) * 97 + wrap(cx, CELLS)
          const dx = cx + table[cell]! - u
          const dy = cy + table[cell + 4001]! - v
          const distance = dx * dx + dy * dy
          if (distance < first) {
            second = first
            first = distance
          } else if (distance < second) second = distance
        }
      }
      data[at + 3] = Math.min(255, (Math.sqrt(second) - Math.sqrt(first)) * 330)
    }
  }
  const texture = new DataTexture(data, SIZE, SIZE)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

type Uniforms = Record<string, IUniform>

/** Adds to a material's shader: code goes behind (or instead of) the named chunks of three.js. */
export function extend<T extends Material>(
  material: T,
  key: string,
  uniforms: Uniforms,
  vertex: Record<string, string>,
  fragment: Record<string, string>,
): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    for (const [chunk, code] of Object.entries(vertex))
      shader.vertexShader = shader.vertexShader.replace(`#include <${chunk}>`, code)
    for (const [chunk, code] of Object.entries(fragment))
      shader.fragmentShader = shader.fragmentShader.replace(`#include <${chunk}>`, code)
  }
  material.customProgramCacheKey = () => key
  return material
}

/**
 * How leaves and grass take light: soft around the edges, glowing when the sun is behind them.
 * `leafy` is 0 for bark and stone, 1 for thin green leaves.
 */
const LEAF_LIGHT = /* glsl */ `
  float leafy = 0.0;
  void RE_Direct_Leaf(const in IncidentLight directLight, const in vec3 geometryPosition,
    const in vec3 geometryNormal, const in vec3 geometryViewDir,
    const in vec3 geometryClearcoatNormal, const in LambertMaterial material,
    inout ReflectedLight reflectedLight) {
    float facing = dot(geometryNormal, directLight.direction);
    float into = saturate(dot(-geometryViewDir, directLight.direction));
    float lit = saturate(mix(facing, facing * 0.72 + 0.28, leafy));
    // Light that comes through is yellower than what is reflected
    vec3 inner = material.diffuseColor * vec3(1.35, 1.12, 0.5) + vec3(0.012, 0.008, 0.0);
    float through = leafy * (0.3 * saturate(0.35 - facing) + (0.35 + 0.65 * saturate(0.5 - facing)) * pow(into, 5.0) * 2.4);
    reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI *
      (material.diffuseColor * lit + inner * through);
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Leaf
`

/** The ground, cliffs, boulders and stone walls. */
export function createGroundMaterial(grain: DataTexture): MeshLambertMaterial {
  return extend(
    new MeshLambertMaterial({ vertexColors: true }),
    'coast-ground',
    {
      uGrain: { value: grain },
      uSunDirection: shared.uSunDirection,
      uZenith: shared.uZenith,
      uHorizon: shared.uHorizon,
    },
    {
      common: /* glsl */ `
        #include <common>
        attribute vec3 kind;
        attribute vec2 road;
        varying vec3 vKind, vPlace, vFacing;
        varying vec2 vRoad;`,
      begin_vertex: /* glsl */ `
        #include <begin_vertex>
        vKind = kind;
        vRoad = road;
        vPlace = position;
        vFacing = normal;`,
    },
    {
      common: /* glsl */ `
        #include <common>
        uniform sampler2D uGrain;
        uniform vec3 uSunDirection, uZenith, uHorizon;
        varying vec3 vKind, vPlace, vFacing;
        varying vec2 vRoad;
        float dice(vec2 at) { return fract(sin(dot(at, vec2(127.1, 311.7))) * 43758.5453); }`,
      lights_lambert_pars_fragment: `#include <lights_lambert_pars_fragment>\n${LEAF_LIGHT}`,
      normal_fragment_maps: /* glsl */ `
        vec3 world = normalize(vFacing);
        vec3 facet = cross(dFdx(vPlace), dFdy(vPlace));
        facet = dot(facet, facet) > 1e-18 ? normalize(facet) : world;
        facet *= dot(facet, world) < 0.0 ? -1.0 : 1.0;
        float away = length(vViewPosition);
        float close = 1.0 - smoothstep(20.0, 130.0, away);

        vec4 broad = texture2D(uGrain, vPlace.xz * 0.0083);
        vec4 patches = texture2D(uGrain, vPlace.zx * 0.041 + broad.r * 0.4);
        vec4 fine = texture2D(uGrain, vPlace.xz * 0.33);
        float uneven = (patches.r - 0.5) * 0.9 + (fine.r - 0.5) * 0.5;

        // Rock lies in layers that bend a little; it is painted from two sides
        float height = vPlace.y + (broad.r - 0.5) * 5.0;
        float turned = smoothstep(0.3, 0.7, abs(world.z) / (abs(world.x) + abs(world.z) + 0.001));
        vec4 layerA = texture2D(uGrain, vec2(vRoad.x * 0.013, height * 0.085));
        vec4 layerB = texture2D(uGrain, vec2(vRoad.y * 0.013 + 0.4, height * 0.085));
        vec4 layers = mix(layerA, layerB, turned);
        vec4 chipsA = texture2D(uGrain, vec2(vRoad.x * 0.085, height * 0.21));
        vec4 chipsB = texture2D(uGrain, vec2(vRoad.y * 0.085 + 0.2, height * 0.21));
        vec4 chips = mix(chipsA, chipsB, turned);
        vec4 thinA = texture2D(uGrain, vec2(vRoad.x * 0.017, height * 0.24));
        vec4 thinB = texture2D(uGrain, vec2(vRoad.y * 0.017 + 0.7, height * 0.24));
        vec4 thin = mix(thinA, thinB, turned);
        float bands = smoothstep(0.34, 0.66, layers.r * 0.6 + thin.r * 0.4 + (chips.r - 0.5) * 0.45);
        vec3 stone = mix(${glsl('#7a6252')}, ${glsl('#d3b898')}, bands);
        stone = mix(stone, ${glsl('#b0805a')}, smoothstep(0.52, 0.8, layers.r * 0.5 + patches.r * 0.55) * 0.7);
        stone = mix(stone, ${glsl('#8d8780')}, smoothstep(0.55, 0.75, broad.r) * 0.5);
        stone *= 0.66 + 0.68 * chips.r;
        // Dark seams between the layers
        stone *= mix(0.7, 1.0, smoothstep(0.3, 0.44, thin.r + (chips.r - 0.5) * 0.4));
        stone *= mix(1.0, smoothstep(-0.25, 0.3, chips.a), 0.4 * smoothstep(0.45, 0.62, patches.r));

        // Grass, dry where the noise says so, with bare soil on steeper ground
        vec3 meadow = vColor.rgb * (0.6 + 0.8 * patches.r);
        meadow = mix(meadow, meadow * vec3(1.35, 1.08, 0.62), smoothstep(0.5, 0.75, broad.r + (patches.r - 0.5) * 0.5));
        meadow *= mix(1.0, 0.45 + 1.1 * fine.r, 0.35 + 0.65 * close);
        vec3 soil = mix(${glsl('#6b4a33')}, ${glsl('#a07a55')}, patches.r) * (0.7 + 0.6 * fine.r);
        float grassy = smoothstep(0.62, 0.8, world.y + uneven * 0.28);
        vec3 ground = mix(soil, meadow, grassy);

        // On ledges of the rock some grass holds on
        float rock = smoothstep(0.3, 0.62, vKind.x + uneven * 0.5);
        rock = max(rock, smoothstep(0.66, 0.5, world.y + uneven * 0.3) * (1.0 - vKind.y) * (1.0 - vKind.z));
        float ledge = smoothstep(0.7, 0.86, mix(world.y, facet.y, 0.4) + uneven * 0.3) * step(1.2, vPlace.y);
        rock *= 1.0 - ledge * 0.85 * (1.0 - smoothstep(1.1, 1.5, vKind.x));

        vec3 paint = mix(ground, stone, rock);
        float wet = smoothstep(1.0, 0.25, vPlace.y + (fine.r - 0.5) * 0.4);
        vec3 sand = mix(${glsl('#c9a375')}, ${glsl('#ecd0a2')}, patches.r) * (0.86 + 0.28 * fine.r);
        paint = mix(paint, sand, smoothstep(0.35, 0.65, vKind.y + uneven * 0.3));
        paint *= mix(1.0, 0.42, wet * step(0.01, vKind.x + vKind.y));

        // Stones of the walls: rows with joints, every stone in its own shade
        vec3 relief = vec3(0.0);
        float wall = smoothstep(0.35, 0.65, vKind.z) * smoothstep(0.72, 0.5, facet.y);
        if (wall > 0.0) {
          vec2 st = vec2(mix(vRoad.x, vRoad.y, turned) / 0.52, vPlace.y / 0.23);
          st.y += (fine.r - 0.5) * 0.5;
          st.x += dice(vec2(floor(st.y), 3.0)) * 9.0 + sin(st.x * 1.7) * 0.3;
          vec2 inside = fract(st);
          float gap = min(min(inside.x, 1.0 - inside.x) * 0.52, min(inside.y, 1.0 - inside.y) * 0.23);
          float soft = fwidth(st.y) * 0.23;
          float joint = smoothstep(0.004, 0.035 + soft, gap);
          float tone = dice(floor(st));
          vec3 stones = mix(${glsl('#8c7763')}, ${glsl('#d9c3a4')}, tone) * (0.75 + 0.5 * chips.r);
          stones *= mix(mix(0.3, 0.75, saturate(soft * 14.0)), 1.0, joint);
          paint = mix(paint, stones, wall);
        }
        diffuseColor.rgb = paint;

        // Small bumps, from the slopes of the noise
        vec2 slopeA = (mix(thinA.gb, chipsA.gb, 0.5) - 0.5) * (1.0 - turned);
        vec2 slopeB = (mix(thinB.gb, chipsB.gb, 0.5) - 0.5) * turned;
        vec3 bumps = vec3(slopeB.x, (slopeA.y + slopeB.y) * 1.5, -slopeA.x) * rock * 2.6;
        bumps += vec3(fine.g - 0.5, 0.0, fine.b - 0.5) * (1.0 - rock) * (0.35 + 0.9 * close);
        bumps += vec3(patches.b - 0.5, 0.0, patches.g - 0.5) * (1.0 - rock) * 0.5;
        world = normalize(mix(world, facet, max(rock * 0.55, wall * 0.9)));
        world = normalize(world - (bumps - world * dot(bumps, world)));
        normal = normalize((viewMatrix * vec4(world, 0.0)).xyz);
        leafy = grassy * (1.0 - rock) * (1.0 - smoothstep(0.3, 0.6, vKind.y)) * (1.0 - wall) * 0.4;

        // Wet sand and stones mirror the sky
        vec3 ray = reflect(normalize(vPlace - cameraPosition), normalize(mix(world, vec3(0.0, 1.0, 0.0), 0.7)));
        float mirror = wet * (0.04 + 0.9 * pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 4.0));
        totalEmissiveRadiance += mirror * mix(uHorizon, uZenith, saturate(ray.y * 1.6)) * 0.55;`,
    },
  )
}

/** Uniform and code for the wind; `bend` is how far it moves a point, in metres. */
const WIND = /* glsl */ `
  uniform float uTime;
  vec3 windAt(vec3 place, vec3 root, float bend) {
    float phase = root.x * 0.13 + root.z * 0.19;
    float gust = 0.55 + 0.45 * sin(uTime * 0.6 + root.x * 0.021 + root.z * 0.035);
    float lean = 0.45 + 0.55 * sin(uTime * 1.35 + phase);
    float flutter = sin(uTime * 4.3 + place.x * 2.3 + place.y * 1.7 + place.z * 2.9);
    vec2 push = vec2(0.86, 0.35) * lean * gust + vec2(-0.3, 0.8) * flutter * 0.16;
    return vec3(push.x, flutter * 0.1 - abs(lean * gust) * 0.12, push.y) * bend;
  }
`

/**
 * Trees, bushes, grass and flowers. \`extra\` of their geometry: how far the wind moves a point in
 * metres, and how leafy it is (0 bark, 1 thin leaf).
 */
export function createFoliageMaterial(): MeshLambertMaterial {
  return extend(
    new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }),
    'coast-foliage',
    { uTime: shared.uTime },
    {
      common: /* glsl */ `
        #include <common>
        attribute vec2 extra;
        varying float vLeafy;
        ${WIND}`,
      project_vertex: /* glsl */ `
        vLeafy = extra.y;
        vec4 mvPosition = vec4(transformed, 1.0);
        vec3 root = vec3(0.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          root = instanceMatrix[3].xyz;
        #endif
        mvPosition.xyz += windAt(mvPosition.xyz, root, extra.x);
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`,
    },
    {
      common: /* glsl */ `
        #include <common>
        varying float vLeafy;`,
      lights_lambert_pars_fragment: `#include <lights_lambert_pars_fragment>\n${LEAF_LIGHT}`,
      // The normals of leaves follow the shape of the tree, on both of their sides
      normal_fragment_begin: /* glsl */ `
        vec3 normal = normalize(vNormal + vec3(0.0, 1e-4, 0.0));
        vec3 nonPerturbedNormal = normal;
        leafy = vLeafy;`,
    },
  )
}

/**
 * Houses, boats, walls and everything else people made. `extra` of their geometry: how bright it
 * shines in the evening, and how glossy it is.
 */
export function createPaintedMaterial(grain: DataTexture, evening: IUniform<number>) {
  return extend(
    new MeshStandardMaterial({ vertexColors: true }),
    'coast-painted',
    { uGrain: { value: grain }, uEvening: evening, uNight: shared.uNight },
    {
      common: /* glsl */ `
        #include <common>
        attribute vec2 extra;
        varying vec2 vExtra;
        varying vec3 vPlace;`,
      begin_vertex: /* glsl */ `
        #include <begin_vertex>
        vExtra = extra;
        vPlace = position;`,
    },
    {
      common: /* glsl */ `
        #include <common>
        uniform sampler2D uGrain;
        uniform float uEvening, uNight;
        varying vec2 vExtra;
        varying vec3 vPlace;`,
      color_fragment: /* glsl */ `
        #include <color_fragment>
        // Weather leaves its marks: soft stains and streaks
        float stain = texture2D(uGrain, vec2(vPlace.x + vPlace.z, vPlace.y * 0.45) * 0.13).r;
        diffuseColor.rgb *= mix(0.82 + 0.34 * stain, 1.0, vExtra.y);`,
      roughnessmap_fragment: /* glsl */ `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(0.9, 0.12, vExtra.y);`,
      emissivemap_fragment: /* glsl */ `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += vColor.rgb * vExtra.x * (0.5 + 1.6 * uEvening + 1.8 * uNight);`,
    },
  )
}
