import {
  AdditiveBlending,
  BufferAttribute,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  Sphere,
  Vector3,
} from 'three'
import { cityMaterial } from './paint'

/** How a light behaves: always on, slow beacon, twinkling bulb, camera flash, rising steam. */
export const BLINKS = { on: 0, beacon: 1, twinkle: 2, flash: 3, steam: 4 } as const

/** Collects bulbs and soft patches of light in the air; all are drawn in one step. */
export class Glows {
  private readonly places: number[] = []
  private readonly looks: number[] = []
  private readonly moods: number[] = []
  private readonly tint = new Color()

  get empty() {
    return this.places.length === 0
  }

  /**
   * A light of `size` metres across. `soft` 0 is a bulb with a small halo, 1 only a halo, which
   * fades when the camera comes close.
   */
  add(
    { x, y, z }: Vector3,
    color: string | Color,
    size: number,
    power = 1,
    { blink = 'on' as keyof typeof BLINKS, phase = 0, soft = 0 } = {},
  ) {
    this.places.push(x, y, z, size)
    this.tint.set(color).multiplyScalar(power)
    this.looks.push(this.tint.r, this.tint.g, this.tint.b)
    this.moods.push(BLINKS[blink], phase, soft)
  }

  build(material: ReturnType<typeof createGlowMaterial>): Mesh {
    const geometry = new InstancedBufferGeometry()
    const corners = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0])
    geometry.setAttribute('position', new BufferAttribute(corners, 3))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    const attribute = (values: number[], size: number) =>
      new InstancedBufferAttribute(new Float32Array(values), size)
    geometry.setAttribute('spot', attribute(this.places, 4))
    geometry.setAttribute('look', attribute(this.looks, 3))
    geometry.setAttribute('mood', attribute(this.moods, 3))
    geometry.instanceCount = this.places.length / 4
    // The corners say nothing about where the lights are
    const points: Vector3[] = []
    for (let i = 0; i < this.places.length; i += 4)
      points.push(new Vector3(this.places[i], this.places[i + 1], this.places[i + 2]))
    geometry.boundingSphere = new Sphere().setFromPoints(points)
    geometry.boundingSphere.radius += 20
    const mesh = new Mesh(geometry, material)
    mesh.renderOrder = 5
    return mesh
  }
}

const VERTEX = /* glsl */ `
  attribute vec4 spot;
  attribute vec3 look, mood;
  varying vec2 vAt;
  varying vec3 vLight;
  varying float vSoft;
  uniform float uTime, uNight, uCalm, uPixel, uAhead;
  #include <fog_pars_vertex>
  float dice(float n) { return fract(sin(n * 91.7) * 4375.85); }
  void main() {
    vec3 middle = spot.xyz;
    float puff = fract(uTime * 0.16 + mood.y);
    if (mood.x > 3.5) middle += vec3(sin(puff * 5.0 + mood.y * 9.0) * 0.4, puff * 5.0, 0.0);
    vec4 mvPosition = modelViewMatrix * vec4(middle, 1.0);
    float away = -mvPosition.z;
    // Small lights stay at least a pixel wide, but get weaker
    float least = away * uPixel;
    float size = max(spot.w * 0.5, least);
    float share = spot.w * 0.5 / size;
    vSoft = mood.z;
    vLight = look * share * uNight;
    float time = uTime * (1.0 - 0.6 * uCalm);
    if (mood.x > 3.5) vLight *= smoothstep(0.0, 0.25, puff) * (1.0 - puff);
    else if (mood.x > 2.5) vLight *= (1.0 - uCalm) * step(0.985, dice(floor(time * 11.0) + mood.y * 57.0));
    else if (mood.x > 1.5) vLight *= 0.7 + 0.3 * sin(time * 3.0 + mood.y * 40.0);
    else if (mood.x > 0.5) vLight *= smoothstep(-0.2, 0.5, sin(time * 2.4 + mood.y * 6.3));
    vLight *= mix(1.0, smoothstep(0.35 * spot.w, 1.8 * spot.w, away), vSoft);
    // They come up slowly before their stretch of the street is hidden
    vLight *= smoothstep(uAhead, uAhead * 0.75, away);
    // Stand a little in front of the wall behind
    mvPosition.xyz *= 1.0 - min(0.45 * spot.w / max(away, 1.0), 0.3);
    mvPosition.xy += position.xy * size * (1.0 - min(0.45 * spot.w / max(away, 1.0), 0.3));
    vAt = position.xy;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAGMENT = /* glsl */ `
  varying vec2 vAt;
  varying vec3 vLight;
  varying float vSoft;
  uniform float uHaze;
  #include <fog_pars_fragment>
  void main() {
    float away = length(vAt);
    if (away > 1.0) discard;
    float halo = (1.0 - away) * (1.0 - away);
    float bulb = smoothstep(0.42, 0.24, away) * 3.0 + halo * halo * 0.5;
    vec3 light = vLight * mix(bulb, halo, vSoft);
    #ifdef USE_FOG
      light *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth * uHaze);
    #endif
    gl_FragColor = vec4(light, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** `haze` is how much of the usual fog dims the lights, `ahead` from where they are seen. */
export function createGlowMaterial(calm: boolean, ahead: number, haze = 0.7) {
  return cityMaterial(
    {
      uCalm: { value: calm ? 1 : 0 },
      uHaze: { value: haze },
      uPixel: { value: 0.0026 },
      uAhead: { value: ahead },
    },
    {
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    },
  )
}
