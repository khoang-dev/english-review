import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three'
import { shared } from '../../shared'
import { LANE_WIDTH, pointAt, TRACK_TO, ZONES } from '../../track'
import { STUDS } from './markingShader'

const VERTEX = /* glsl */ `
  attribute vec3 tint;
  uniform vec3 uPlayer, uForward, uRight;
  uniform vec2 uResolution;
  uniform float uHeadlights;
  varying vec3 vLight;
  void main() {
    vec4 at = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * at;
    vec3 way = position - uPlayer;
    float ahead = dot(way, uForward);
    float aside = dot(way, uRight) / max(ahead, 1.0);
    // They throw the beams straight back, and stay visible long after the asphalt has gone dark
    float beam = smoothstep(1.0, 8.0, ahead) * exp(-ahead / 95.0) * exp(-aside * aside * 3.5);
    float far = max(-at.z, 0.5);
    float size = 0.13 * projectionMatrix[1][1] * uResolution.y * 0.5 / far;
    // Smaller than two pixels they would flicker, so they get weaker instead
    gl_PointSize = max(size, 2.6) * 1.8;
    vLight = tint * uHeadlights * (0.05 + beam * 6.0) * mix(1.0, min(1.0, size / 2.6), 0.45);
    if (ahead > 420.0 || ahead < -30.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
`

const FRAGMENT = /* glsl */ `
  varying vec3 vLight;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = dot(p, p);
    if (r > 1.0) discard;
    gl_FragColor = vec4(vLight * (exp(-r * 9.0) + 0.12 * (1.0 - r)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Cat's eyes along the lines from the tunnel on: they answer the player's headlights. */
export function createStuds(): Points<BufferGeometry, ShaderMaterial> {
  const position: number[] = []
  const tint: number[] = []
  const point = new Vector3()
  const first = Math.ceil(ZONES.tunnel[0] / STUDS.spacing) * STUDS.spacing + STUDS.offset
  for (let s = first; s < TRACK_TO; s += STUDS.spacing)
    for (const x of [-STUDS.edge, -LANE_WIDTH / 2, LANE_WIDTH / 2, STUDS.edge]) {
      position.push(...pointAt(s, x, 0.03, point).toArray())
      tint.push(...(Math.abs(x) > LANE_WIDTH ? [1, 0.5, 0.1] : [0.85, 0.93, 1]))
    }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('tint', new BufferAttribute(new Float32Array(tint), 3))
  const { uPlayer, uForward, uRight, uResolution, uHeadlights } = shared
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uPlayer, uForward, uRight, uResolution, uHeadlights },
    blending: AdditiveBlending,
    depthWrite: false,
    transparent: true,
  })
  const points = new Points(geometry, material)
  points.frustumCulled = false
  return points
}
