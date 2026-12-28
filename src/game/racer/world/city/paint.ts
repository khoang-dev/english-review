import { ShaderMaterial, UniformsLib, UniformsUtils } from 'three'
import type { IUniform, ShaderMaterialParameters } from 'three'
import { shared } from '../../shared'
import { GLOW } from './shapes'

/** Uniforms every material of the city reads; `uStreetLight` is the map of light.ts. */
export interface CityUniforms {
  uStreetLight: IUniform
  uRooms: IUniform
  uShops: IUniform
}

/**
 * Light of the night: the blue air above and the violet glow of the town from all sides. The
 * sky's own colours only tint it, so the streets stay readable whatever the sky does.
 */
export const AIR = /* glsl */ `
  uniform float uNight, uTime;
  uniform vec3 uZenith, uHorizon;
  vec3 nightAir(vec3 facing) {
    vec3 above = vec3(0.075, 0.085, 0.22) + uZenith * 0.25;
    vec3 around = vec3(0.12, 0.06, 0.19) + uHorizon * 0.12;
    return mix(around, above, 0.5 + 0.5 * facing.y);
  }
`

/** Replaces `#include <fog_fragment>` where a material brings its own fog. */
export const FOG = /* glsl */ `
  #ifdef USE_FOG
    float thick = fogDensity * vFogDepth;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1.0 - exp(-thick * thick));
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`

/** A shader in the city's air: with fog, time of day and the light of the street. */
export function cityMaterial(
  uniforms: Record<string, IUniform>,
  options: ShaderMaterialParameters,
) {
  const material = new ShaderMaterial({ fog: true, ...options })
  material.uniforms = {
    ...UniformsUtils.clone(UniformsLib.fog),
    uNight: shared.uNight,
    uTime: shared.uTime,
    uZenith: shared.uZenith,
    uHorizon: shared.uHorizon,
    ...uniforms,
  }
  return material
}

const VERTEX = /* glsl */ `
  attribute vec4 paint;
  varying vec3 vFacing, vPlace, vPaint;
  varying float vGlow;
  varying vec2 vStreet;
  #ifdef USE_INSTANCING
    attribute vec4 spot;
  #else
    attribute vec2 street;
  #endif
  uniform float uTime;
  #include <fog_pars_vertex>
  void main() {
    vec3 corner = position;
    vec3 facing = normal;
    vPaint = paint.rgb * paint.rgb;
    vGlow = paint.a * ${GLOW.toFixed(1)};
    #ifdef USE_INSTANCING
      vStreet = vec2(spot.x, spot.y + clamp(corner.y * 0.5, 0.0, 15.0) / 32.0);
      MOVE
      corner = (instanceMatrix * vec4(corner, 1.0)).xyz;
      facing = mat3(instanceMatrix) * facing;
      #ifdef USE_INSTANCING_COLOR
        vPaint *= mix(vec3(1.0), instanceColor, step(vGlow, 0.01));
      #endif
    #else
      vStreet = street;
    #endif
    vec4 place = modelMatrix * vec4(corner, 1.0);
    vPlace = place.xyz;
    vFacing = normalize(mat3(modelMatrix) * facing);
    vec4 mvPosition = viewMatrix * place;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAGMENT = /* glsl */ `
  varying vec3 vFacing, vPlace, vPaint;
  varying float vGlow;
  varying vec2 vStreet;
  uniform sampler2D uStreetLight;
  #include <fog_pars_fragment>
  ${AIR}
  void main() {
    vec3 facing = normalize(vFacing);
    vec3 view = normalize(cameraPosition - vPlace);
    vec3 street = texture2D(uStreetLight, vStreet).rgb * uNight;
    vec3 light = nightAir(facing) + street * (0.85 - 0.35 * facing.y);
    float edge = pow(1.0 - clamp(dot(facing, view), 0.0, 1.0), 4.0);
    vec3 color = vPaint * (light + vGlow * uNight);
    color += (street * 0.35 + uHorizon * 0.05) * edge * SHEEN;
    gl_FragColor = vec4(color, 1.0);
    ${FOG}
  }
`

/** Painted things of shapes.ts; `sheen` is how much they mirror the light at their edges. */
export function createPaintMaterial(
  uniforms: CityUniforms,
  {
    sheen = 0.5,
    move = '',
    ...options
  }: ShaderMaterialParameters & { sheen?: number; move?: string } = {},
) {
  return cityMaterial(
    { uStreetLight: uniforms.uStreetLight },
    {
      vertexShader: VERTEX.replace('MOVE', move),
      fragmentShader: FRAGMENT.replace('SHEEN', sheen.toFixed(2)),
      ...options,
    },
  )
}
