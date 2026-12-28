import { MeshStandardMaterial } from 'three'
import type { IUniform } from 'three'
import { shared } from '../../shared'
import { tunnelAt, ZONES } from '../../track'
import type { Detail } from '../../types'
import { LIGHT } from './lightShader'
import { MARKINGS } from './markingShader'
import { SURFACE } from './surfaceShader'

const VERTEX_PARS = /* glsl */ `
  attribute vec3 ahead;
  attribute vec4 road;
  attribute vec3 place;
  uniform float uOrigin;
  uniform vec3 uPlayer, uForward, uRight;
  varying vec4 vRoad;
  varying vec3 vAhead, vPlace;
  varying vec2 vCar;
`

const VERTEX = /* glsl */ `
  vRoad = vec4(road.x - uOrigin, road.yzw);
  vAhead = (modelViewMatrix * vec4(ahead, 0.0)).xyz;
  vPlace = place;
  vec3 fromCar = (modelMatrix * vec4(position, 1.0)).xyz - uPlayer;
  vCar = vec2(dot(fromCar, uForward), dot(fromCar, uRight));
`

const FRAME = /* glsl */ `
  vec3 roadUp = normal;
  vec3 roadAhead = normalize(vAhead - normal * dot(vAhead, normal));
  vec3 roadRight = cross(roadAhead, roadUp);
  normal = normalize(normal + roadRight * road.slope.x + roadAhead * road.slope.y);
`

/** How wet the road is, how open the sky above it, and how much neon stands beside it. */
export function placeAt(s: number): [wet: number, open: number, neon: number] {
  const ramp = (from: number, to: number) => Math.min(1, Math.max(0, (s - from) / (to - from)))
  const wet = ramp(1600, 1780) * 0.34 + ramp(2000, 2240) * 0.2 + ramp(3180, 3440) * 0.46
  return [wet, 1 - tunnelAt(s), ramp(ZONES.city[0] - 40, ZONES.city[0] + 140)]
}

/**
 * Asphalt: a standard material whose colour, roughness and normal are worked out by our shader,
 * so that lights, shadows, reflections and fog of the scene fall on it as on everything else.
 * `dry` is the coast with its gravel and kerbs, the other one everything from the tunnel on.
 */
export function createSurfaceMaterial(
  dry: boolean,
  uniforms: Record<string, IUniform>,
  detail: Detail,
): MeshStandardMaterial {
  const material = new MeshStandardMaterial()
  Object.assign(material.defines!, {
    [dry ? 'ROAD_COAST' : 'ROAD_WET']: '',
    ROAD_TAPS: detail.phone ? 4 : 9,
    ROAD_LOW_TAPS: detail.phone ? 2 : 4,
    ROAD_LAMPS: detail.phone ? 1 : 3,
  })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, {
      uTime: shared.uTime,
      uNight: shared.uNight,
      uHeadlights: shared.uHeadlights,
      uBoost: shared.uBoost,
      uHistory: shared.uHistory,
      uPlayer: shared.uPlayer,
      uForward: shared.uForward,
      uRight: shared.uRight,
    })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX}`)
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <lights_physical_pars_fragment>',
        `#include <lights_physical_pars_fragment>\n${MARKINGS}\n${SURFACE}\n${LIGHT}`,
      )
      .replace(
        '#include <map_fragment>',
        `paintRoad();
        roadOpen = vPlace.y;
        diffuseColor.rgb = road.color;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = road.rough;')
      .replace('#include <normal_fragment_maps>', FRAME)
      .replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
        roadSurroundings(geometryPosition, normal, geometryViewDir, roadRight, roadUp, roadAhead, radiance, irradiance);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight += roadGlow(normal, geometryViewDir, roadRight, roadUp, roadAhead);
        #include <opaque_fragment>`,
      )
  }
  material.customProgramCacheKey = () => `road-${dry ? 'coast' : 'wet'}`
  return material
}
