import { Color, ShaderMaterial, UniformsLib, UniformsUtils, Vector3 } from 'three'
import type { IUniform, Side } from 'three'
import { shared } from '../../shared'

/** What the lanes glow in. They differ in brightness as well as in hue, for the colour-blind. */
export const LANE_COLORS = ['#18cfff', '#ffb020', '#ff48c8'] as const
export const RIGHT = '#34d399'
export const WRONG = '#ff2c46'

/** The same random numbers every time. */
export function dice(seed: number) {
  let value = seed * 7919 + 1
  return () => (value = (value * 16807) % 2147483647) / 2147483647
}

/** What the shaders of one gate read; the vectors hold one number per lane. */
export function createGateState() {
  return {
    /** 0 folded away, 1 open. */
    uOpen: { value: new Vector3() },
    /** 1 for the lane the car is in. */
    uFocus: { value: new Vector3() },
    /** 0 not answered yet, 1 right, 2 chosen but wrong, 3 left over. */
    uMark: { value: new Vector3() },
    /** Seconds since the answer. */
    uSince: { value: 0 },
    /** How many times larger than life the panels are while the car is far away. */
    uGrow: { value: 1 },
    /** Metres they float above their place under the gantry. */
    uLift: { value: 0 },
  }
}
export type GateState = ReturnType<typeof createGateState>

/** The colour of a lane and how bright it is, before and after the answer. */
export const LANE_LIGHT = /* glsl */ `
  uniform vec3 uLanes[3];
  uniform vec3 uRight, uWrong, uMark, uFocus;
  uniform float uSince;
  vec3 laneTint(int i) {
    float turned = smoothstep(0.0, 0.06, uSince);
    if (uMark[i] > 0.5 && uMark[i] < 1.5) return mix(uLanes[i], uRight, turned);
    if (uMark[i] > 1.5 && uMark[i] < 2.5) return mix(uLanes[i], uWrong, turned);
    return uLanes[i];
  }
  float laneLevel(int i) {
    if (uMark[i] > 2.5) return mix(1.0, 0.22, smoothstep(0.0, 0.2, uSince));
    return uMark[i] > 0.5 ? 1.25 : 0.86 + 0.34 * uFocus[i];
  }
`

/** Random numbers and lines that stay smooth from any distance. */
export const TOOLS = /* glsl */ `
  float hash(float n) {
    n = fract(n * 0.1031);
    n *= n + 33.33;
    n *= n + n;
    return fract(n);
  }
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f *= f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  /** A bar of half width w at distance d from its middle; px is the size of a pixel. Bars that
      are thinner than a pixel get weaker instead of flickering. */
  float bar(float d, float w, float px) {
    float wide = max(w, px * 0.6);
    return clamp((wide - abs(d)) / px + 0.5, 0.0, 1.0) * w / wide;
  }
`

const FINISH = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #ifdef USE_FOG
    float haze = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * gl_FragColor.a, haze * HAZE);
  #endif
`

const moveToFront = (metres: string) => `
  float depth = min(mvPosition.z + ${metres}, mvPosition.z * 0.3);
  vec4 front = projectionMatrix * vec4(mvPosition.xy, depth, 1.0);
  gl_Position.z = front.z / front.w * gl_Position.w;
`

interface LightOptions {
  uniforms?: Record<string, IUniform>
  /** GLSL that declares attributes and has `vec3 place()`: where a vertex is. */
  vertex: string
  /** GLSL that has `vec4 glow()`: the light, and in alpha how much it covers what is behind. */
  fragment: string
  /** Lamps and strips are solid, everything else hangs in the air. */
  solid?: boolean
  side?: Side
  /** How much of the mist it sinks into: lights are seen from further away than things. */
  haze?: number
  /** GLSL: metres it moves to the front when it is worked out what hides what. */
  nearer?: string
  defines?: Record<string, string>
}

/**
 * A material made of light. The colour is added to what is behind, which is dimmed by alpha: 0 is
 * pure light, 1 a solid thing. So one drawing step can hold dark glass and beams of light.
 */
export function lightMaterial(options: LightOptions): ShaderMaterial {
  const { uniforms, vertex, fragment, solid = false, side, haze = 0.7, nearer, defines } = options
  return new ShaderMaterial({
    uniforms: {
      ...UniformsUtils.clone(UniformsLib.fog),
      uTime: shared.uTime,
      uNight: shared.uNight,
      ...uniforms,
    },
    vertexShader: `
      #include <fog_pars_vertex>
      uniform float uTime, uNight;
      ${vertex}
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(place(), 1.0);
        gl_Position = projectionMatrix * mvPosition;
        ${nearer ? moveToFront(nearer) : ''}
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform float uTime, uNight;
      ${fragment}
      void main() {
        gl_FragColor = glow();
        ${FINISH}
      }`,
    defines: { HAZE: haze.toFixed(2), ...defines },
    transparent: !solid,
    depthWrite: solid,
    premultipliedAlpha: true,
    fog: true,
    ...(side === undefined ? {} : { side }),
  })
}

/** Uniforms for `LANE_LIGHT`. */
export const laneUniforms = (state: GateState) => ({
  ...state,
  uLanes: { value: LANE_COLORS.map((color) => new Color(color)) },
  uRight: { value: new Color(RIGHT) },
  uWrong: { value: new Color(WRONG) },
})
