import {
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
  Vector3,
} from 'three'
import type { BufferGeometry, Matrix4, Texture } from 'three'
import { shared } from '../../shared'
import { LAMPS, ZONES } from '../../track'

/**
 * The material of everything built at the tunnel and the bridge. It knows where on the road each
 * point is, so it works out the light of the lamps by itself: pools of light, their mirror images
 * in smooth surfaces, and the floodlights of the towers. That takes no real lamps.
 */

type Lamps = keyof typeof LAMPS

const KINDS = {
  tunnel: {
    color: '#ff9b45',
    power: 17,
    /** Half the width and length of a lamp. */
    half: [0.3, 1.6],
    first: Math.ceil(ZONES.tunnel[0] / LAMPS.tunnel.spacing),
    last: Math.floor(ZONES.tunnel[1] / LAMPS.tunnel.spacing),
  },
  street: {
    color: '#ffd9a6',
    power: 95,
    half: [0.3, 0.45],
    // The first pair stands between tunnel and bridge; behind the bridge the city goes on
    first: Math.ceil((ZONES.tunnel[1] + 20) / LAMPS.street.spacing),
    last: 9999,
  },
} as const

/** First and last lamp that belongs here, as distances. */
export const lampRange = (lamps: Lamps, to: number) => {
  const { spacing } = LAMPS[lamps]
  const list: number[] = []
  for (let i = KINDS[lamps].first; i * spacing <= to; i++) list.push(i * spacing)
  return list
}

const float = (value: number) => value.toFixed(3)
const glColor = (color: string) => `vec3(${new Color(color).toArray().map(float).join(', ')})`

/** GLSL: light of the rows of lamps in road space (x, y, distance). */
export function lampLight(lamps: Lamps): string {
  const { spacing, height, x } = LAMPS[lamps]
  const { color, power, half, first, last } = KINDS[lamps]
  return /* glsl */ `
    #define LAMP_COLOR ${glColor(color)}
    #define LAMP_GAP ${float(spacing)}
    /** Light that falls on place p with normal n from the nearest lamps. */
    float lampsOn(vec3 p, vec3 n, float wrap) {
      float middle = floor(p.z / LAMP_GAP + 0.5);
      float sum = 0.0;
      for (int i = -1; i <= 1; i++) {
        float number = middle + float(i);
        if (number < ${float(first)} || number > ${float(last)}) continue;
        float along = number * LAMP_GAP - p.z;
        along -= clamp(along, -${float(half[1])}, ${float(half[1])});
        for (int side = -1; side <= 1; side += 2) {
          vec3 to = vec3(float(side) * ${float(x)} - p.x, ${float(height)} - p.y, along);
          float away = length(to);
          to /= max(away, 0.01);
          float facing = max((dot(n, to) + wrap) / (1.0 + wrap), 0.0);
          // Lamps shine down; a little gets out at their sides
          sum += facing * mix(0.16, 1.0, smoothstep(-0.1, 0.45, to.y)) / (away * away + 0.5);
        }
      }
      return sum * ${float(power)};
    }
    /** How much of one row of lamps ray r meets from place p, on a surface that blurs it. */
    float lampRow(vec3 p, vec3 r, float x, float blur) {
      vec2 to = vec2(x, ${float(height)}) - p.xy;
      float t = dot(to, r.xy) / max(dot(r.xy, r.xy), 1e-4);
      if (t <= 0.0) return 0.0;
      float s = p.z + r.z * t;
      float number = s / LAMP_GAP;
      if (number < ${float(first - 0.5)} || number > ${float(last + 0.5)}) return 0.0;
      float soft = 0.08 + t * blur;
      float across = length(to - r.xy * t);
      float along = abs(fract(number + 0.5) - 0.5) * LAMP_GAP;
      float light = smoothstep(${float(half[0])} + soft, ${float(half[0])}, across)
        * smoothstep(${float(half[1])} + soft, ${float(half[1])}, along);
      // The same light on a larger spot is weaker
      light *= ${float(half[0])} / (${float(half[0])} + soft * 0.5);
      light *= ${float(half[1])} / (${float(half[1])} + soft * 0.5);
      return light * exp(-t * 0.008);
    }
    float lampMirror(vec3 p, vec3 r, float blur) {
      return lampRow(p, r, -${float(x)}, blur) + lampRow(p, r, ${float(x)}, blur);
    }
  `
}

const VERTEX_PARS = /* glsl */ `
  #include <common>
  attribute vec4 finish;
  #ifdef USE_INSTANCING
    attribute vec3 station;
  #else
    attribute vec3 track, ahead;
  #endif
  #ifdef THIN
    attribute vec3 core;
    uniform vec2 uResolution;
  #endif
  varying vec3 vTrack, vAhead;
  varying vec4 vFinish;
`

const VERTEX = /* glsl */ `
  #include <begin_vertex>
  vFinish = finish;
  #ifdef USE_INSTANCING
    vTrack = station + vec3(position.x, position.y, -position.z);
    vAhead = -normalize(instanceMatrix[2].xyz);
  #else
    vTrack = track;
    vAhead = ahead;
  #endif
  #ifdef THIN
    {
      // Never thinner than a pixel, or it would sparkle far away
      vec4 axis = vec4(core, 1.0);
      #ifdef USE_INSTANCING
        axis = instanceMatrix * axis;
      #endif
      float pixel = -(modelViewMatrix * axis).z * 2.0 / (projectionMatrix[1][1] * uResolution.y);
      vec3 off = transformed - core;
      transformed = core + off * max(1.0, pixel * 0.55 / max(length(off), 0.001));
    }
  #endif
`

const FRAGMENT_PARS = /* glsl */ `
  uniform float uNight;
  uniform sampler2D uGrain;
  varying vec3 vTrack, vAhead;
  varying vec4 vFinish;
  vec3 onRoad(vec3 v, mat3 road) { return transformDirectionByInverseViewMatrix(v, viewMatrix) * road; }
`

/** Patterns: stains and joints of concrete, blocks of stone. */
const SURFACE = /* glsl */ `
  #include <emissivemap_fragment>
  vec3 roadRight = normalize(cross(normalize(vAhead), vec3(0.0, 1.0, 0.0)));
  mat3 road = mat3(roadRight, cross(roadRight, normalize(vAhead)), normalize(vAhead));
  vec3 roadNormal = onRoad(normal, road);
  roughnessFactor = vFinish.x;
  #ifdef FLOODLIT
    if (abs(vFinish.w) < 0.5) {
      // Plates of steel, each painted at another time
      vec2 plate = vec2((vTrack.x + vTrack.z) / 1.7, vTrack.y / 3.1);
      vec2 joint = abs(fract(plate) - 0.5);
      vec2 thinner = fwidth(plate);
      float seam = max(smoothstep(0.485 - thinner.x, 0.49, joint.x), smoothstep(0.485 - thinner.y, 0.49, joint.y));
      float pick = fract(sin(dot(floor(plate), vec2(12.7, 78.2))) * 4375.85);
      diffuseColor.rgb *= (0.86 + 0.2 * pick) * (1.0 - 0.4 * seam * (1.0 - smoothstep(0.1, 0.4, thinner.x)));
    }
  #endif
  metalnessFactor = vFinish.w < -0.5 ? 1.0 : 0.0;
  if (vFinish.w > 0.5) {
    vec3 side = abs(roadNormal);
    vec2 at = side.y > 0.7 ? vTrack.xz : side.x > side.z ? vTrack.zy : vTrack.xy;
    float stain = texture2D(uGrain, at * 0.045).r;
    float fine = texture2D(uGrain, at * 0.37).r;
    float tone = 0.62 + 0.5 * stain + 0.26 * fine;
    if (side.y < 0.7) {
      // Rain has run down the walls
      float run = texture2D(uGrain, vec2(at.x * 0.21, at.y * 0.011)).r;
      tone *= 0.72 + 0.5 * smoothstep(0.3, 0.62, run);
    }
    if (vFinish.w > 1.5) {
      vec2 block = at / vec2(1.5, 0.62);
      block.x += 0.5 * mod(floor(block.y), 2.0);
      vec2 cell = floor(block);
      vec2 edge = abs(fract(block) - 0.5) * vec2(1.5, 0.62);
      vec2 blurred = fwidth(at) * 0.75;
      vec2 gap = smoothstep(vec2(0.75, 0.31) - 0.03 - blurred, vec2(0.75, 0.31) - 0.012 + blurred, edge);
      float pick = fract(sin(dot(cell, vec2(12.7, 78.2))) * 4375.85);
      float close = 1.0 - smoothstep(0.1, 0.4, max(blurred.x, blurred.y));
      tone *= mix(1.0, 0.82 + 0.36 * pick, 0.4 + 0.6 * close);
      tone *= 1.0 - 0.62 * max(gap.x, gap.y) * (0.35 + 0.65 * close);
      // Hewn faces
      vec2 hewn = (texture2D(uGrain, at * 0.31 + pick).ba - 0.5) * 0.5 * close;
      normal = normalize(normal + (viewMatrix * vec4(roadRight * hewn.x + vec3(0.0, hewn.y, 0.0), 0.0)).xyz);
    }
    diffuseColor.rgb *= tone;
    roughnessFactor = clamp(roughnessFactor + (0.5 - fine) * 0.3, 0.2, 1.0);
  }
  #ifdef TUNNEL
    totalEmissiveRadiance += diffuseColor.rgb * vFinish.y;
  #else
    totalEmissiveRadiance += diffuseColor.rgb * vFinish.y * uNight;
  #endif
`

const LIGHT = /* glsl */ `
  #include <lights_fragment_end>
  {
    vec3 n = onRoad(normal, road);
    vec3 v = onRoad(normalize(vViewPosition), road);
    #ifdef TUNNEL
      float lit = 1.0;
    #else
      float lit = uNight;
    #endif
    reflectedLight.directDiffuse +=
      material.diffuseContribution * LAMP_COLOR * lampsOn(vTrack, n, 0.0) * lit;
    vec3 mirror = F_Schlick(material.specularColorBlended, 1.0, saturate(dot(n, v)));
    float blur = 0.015 + roughnessFactor * roughnessFactor * 0.6;
    reflectedLight.directSpecular += mirror * LAMP_COLOR * LAMP_SHINE * lit
      * lampMirror(vTrack, reflect(-v, n), blur);
    #ifdef FLOODLIT
      if (vFinish.z > -0.5) {
        // Brightest just above the floodlights, and on edges that look down at them
        float wash = exp(-vFinish.z / 12.0) * smoothstep(-0.5, 2.5, vFinish.z);
        float facing = 0.24 + 0.76 * abs(n.z) + 1.3 * max(-n.y, 0.0) - 0.24 * max(n.y, 0.0);
        // Pale stone needs far less of it than the red paint
        wash *= vFinish.w > 0.5 ? 0.34 : 1.0;
        reflectedLight.directDiffuse +=
          material.diffuseContribution * FLOOD_COLOR * wash * facing * lit;
        // Gloss of the paint, or strong light would turn it into one flat red
        reflectedLight.directSpecular += FLOOD_COLOR * wash * facing * lit * 0.045;
      }
    #endif
  }
`

interface MatterOptions {
  lamps: Lamps
  grain: Texture
  /** Light from below, for shapes whose finish has `flood`. */
  floodlit?: boolean
  /** Keep rails and posts (with an attribute `core` on their axis) at least a pixel wide. */
  thin?: boolean
}

export function createMatter({ lamps, grain, floodlit, thin }: MatterOptions) {
  const material = new MeshStandardMaterial({ vertexColors: true })
  material.defines = {
    ...material.defines,
    ...(lamps === 'tunnel' && { TUNNEL: '' }),
    ...(floodlit && { FLOODLIT: '' }),
    ...(thin && { THIN: '' }),
    LAMP_SHINE: lamps === 'tunnel' ? '7.0' : '26.0',
    FLOOD_COLOR: 'vec3(2.0, 1.45, 0.9)',
  }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = shared.uNight
    shader.uniforms.uResolution = shared.uResolution
    shader.uniforms.uGrain = { value: grain }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_PARS)
      .replace('#include <begin_vertex>', VERTEX)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}\n${lampLight(lamps)}`)
      .replace('#include <emissivemap_fragment>', SURFACE)
      .replace('#include <lights_fragment_end>', LIGHT)
  }
  material.customProgramCacheKey = () => `matter-${lamps}`
  return material
}

/** Many of the same: `places` are matrices with their place on the road (x, y, distance). */
export function repeated(
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  places: { matrix: Matrix4; station: Vector3 }[],
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, places.length)
  const station = new Float32Array(places.length * 3)
  places.forEach((place, i) => {
    mesh.setMatrixAt(i, place.matrix)
    place.station.toArray(station, i * 3)
  })
  geometry.setAttribute('station', new InstancedBufferAttribute(station, 3))
  return mesh
}
