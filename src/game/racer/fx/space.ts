import { Vector3 } from 'three'
import { shared } from '../shared'
import { frameAt, LAMPS, newFrame, tunnelAt } from '../track'
import type { Frame } from '../types'

/**
 * What flies around the car lives in road space: metres to the right of the middle, above the
 * asphalt and ahead of the player. So bends don't throw it off the road, and what the car leaves
 * behind falls back by the metres driven.
 */
export type Space = ReturnType<typeof createSpace>

export function createSpace() {
  const road = newFrame()
  const offset = new Vector3()
  const uniforms = {
    uNow: { value: 0 },
    /** Metres driven so far, and metres per second. */
    uDriven: { value: 0 },
    uPace: { value: 0 },
    uRoad: { value: road.position },
    uAhead: { value: road.forward },
    uSide: { value: road.right },
    uUp: { value: road.up },
    uCurve: { value: 0 },
    uLampX: { value: 0 },
    uResolution: shared.uResolution,
    uTravel: shared.uTravel,
    uNight: shared.uNight,
    uLamps: shared.uLamps,
    uLampSpacing: shared.uLampSpacing,
    uLampHeight: shared.uLampHeight,
    uLampColor: shared.uLampColor,
    uNeon: shared.uNeon,
    uSunColor: shared.uSunColor,
    uSunDirection: shared.uSunDirection,
    uZenith: shared.uZenith,
    uHorizon: shared.uHorizon,
  }
  return {
    uniforms,
    update({ s, time, dt, speed }: Frame) {
      frameAt(s, road)
      uniforms.uCurve.value = road.curve
      uniforms.uNow.value = time
      uniforms.uDriven.value += speed * dt
      uniforms.uPace.value = speed
      uniforms.uLampX.value = tunnelAt(s) > 0 ? LAMPS.tunnel.x : LAMPS.street.x
    },
    /** Where a point of the world is in road space. */
    enter(point: Vector3, out: Vector3): Vector3 {
      offset.copy(point).sub(road.position)
      const ahead = offset.dot(road.forward)
      const side = offset.dot(road.right) + (road.curve * ahead * ahead) / 2
      return out.set(side, offset.dot(road.up), ahead)
    },
    /** A direction of the world in road space. */
    turn(direction: Vector3, out: Vector3): Vector3 {
      offset.copy(direction)
      return out.set(offset.dot(road.right), offset.dot(road.up), offset.dot(road.forward))
    },
  }
}

/** Road space in shaders. */
export const ROAD_SPACE = /* glsl */ `
  uniform float uNow, uDriven, uPace, uCurve;
  uniform vec3 uRoad, uAhead, uSide, uUp;
  uniform vec2 uResolution;
  vec3 toWorld(vec3 p) {
    return uRoad + uSide * (p.x - 0.5 * uCurve * p.z * p.z) + uUp * p.y + uAhead * p.z;
  }
  vec3 toView(vec3 p) { return (viewMatrix * vec4(toWorld(p), 1.0)).xyz; }
  /** Size of a dot of the screen at a distance, in metres. */
  float dotAt(float depth) {
    return 2.0 * max(depth, 0.0) / (projectionMatrix[1][1] * uResolution.y);
  }
  float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  /** Not drawn at all. */
  const vec4 NOWHERE = vec4(2.0, 2.0, 2.0, 1.0);
`

/** Light that arrives at a place in road space from the lamps and signs around it. */
export const SURROUNDINGS = /* glsl */ `
  uniform float uTravel, uNight, uLamps, uLampSpacing, uLampHeight, uLampX, uNeon;
  uniform vec3 uLampColor, uSunColor, uSunDirection, uZenith, uHorizon;
  vec3 lampsAt(vec3 p) {
    float along = (fract((uTravel + p.z) / uLampSpacing + 0.5) - 0.5) * uLampSpacing;
    vec3 way = vec3(abs(p.x) - uLampX, uLampHeight - p.y, along);
    float d = dot(way, way);
    float cone = smoothstep(0.15, 0.8, way.y / sqrt(d + 0.01));
    return uLampColor * (uLamps * cone * 9.0 / (1.5 + d));
  }
  vec3 signAt(float cell) {
    vec3 hue = 0.5 + 0.5 * cos(6.2831 * (hash(cell) + vec3(0.0, 0.36, 0.62)));
    return hue * hue;
  }
  vec3 neonAt(vec3 p) {
    float s = (uTravel + p.z) / 14.0;
    float cell = floor(s), next = smoothstep(0.3, 0.7, fract(s));
    vec3 left = mix(signAt(cell + 57.0), signAt(cell + 58.0), next);
    vec3 right = mix(signAt(cell), signAt(cell + 1.0), next);
    return mix(left, right, smoothstep(-9.0, 9.0, p.x)) * uNeon;
  }
`

/**
 * A soft line from `a` to `b` (in view space) with round ends; `position` is a corner of a strip
 * with x from -1 to 1 and y from 0 to 1. `softLine` in the fragment shader turns vShape into light.
 */
export const LINE = /* glsl */ `
  varying vec3 vShape;
  vec3 lineAt(vec3 at, vec3 way, float size, float width) {
    vec3 eye = normalize(at);
    vec3 side = cross(way, eye);
    float across = length(side);
    side = across > 1e-3 ? side / across : normalize(cross(eye, vec3(0.31, 0.95, 0.0)));
    vec3 cap = cross(eye, side);
    float end = position.y < 0.001 ? 1.0 : position.y > 0.999 ? -1.0 : 0.0;
    float far = size * across / width;
    vShape = vec3(position.x, position.y * far - end, far);
    return at + (side * position.x + cap * end) * width;
  }
`

export const SOFT_LINE = /* glsl */ `
  varying vec3 vShape;
  float softLine() {
    float d = length(vec2(vShape.x, max(max(-vShape.y, vShape.y - vShape.z), 0.0)));
    float edge = max(0.0, 1.0 - d);
    return edge * edge * (0.45 + 0.55 * edge * edge) ;
  }
`
