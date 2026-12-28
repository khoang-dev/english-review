import {
  Color,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from 'three'
import type { Vector3 } from 'three'
import { shared } from '../../shared'
import { around } from './glow'

/**
 * Ropes: bands that always face the camera. A rope thinner than a pixel is drawn one pixel wide
 * and fainter instead, so hundreds of them stay calm in the distance.
 */

const VERTEX = /* glsl */ `
  attribute vec4 from, to;
  attribute vec3 low, high;
  uniform vec2 uResolution;
  varying vec3 vColor;
  varying vec3 vEdge;
  #include <fog_pars_vertex>
  void main() {
    vec3 a = (viewMatrix * vec4(from.xyz, 1.0)).xyz;
    vec3 b = (viewMatrix * vec4(to.xyz, 1.0)).xyz;
    float t = position.y;
    vec4 mvPosition = vec4(mix(a, b, t), 1.0);
    float pixel = max(-mvPosition.z, 0.1) * 2.0 / (projectionMatrix[1][1] * uResolution.y);
    float real = mix(from.w, to.w, t) * 0.5;
    float half_ = max(real, pixel * 0.7);
    float wide = half_ + pixel * 0.6;
    vec3 side = normalize(cross(b - a, mvPosition.xyz));
    mvPosition.xyz += side * position.x * wide;
    vColor = mix(low, high, t);
    vEdge = vec3(position.x * wide / pixel, half_ / pixel, real / half_);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAGMENT = /* glsl */ `
  uniform vec3 uHorizon, uZenith;
  varying vec3 vColor;
  varying vec3 vEdge;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    float cover = saturate(vEdge.y + 0.5 - abs(vEdge.x)) * vEdge.z;
    if (cover < 0.01) discard;
    float round_ = sqrt(max(0.0, 1.0 - pow2(vEdge.x / max(vEdge.y + 0.5, 0.001))));
    vec3 sky = mix(uHorizon, uZenith, 0.6) * 0.09;
    gl_FragColor = vec4(vColor * (0.55 + 0.45 * round_) + sky * vec3(1.0, 0.55, 0.5), cover);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

export class Ropes {
  private readonly from: number[] = []
  private readonly to: number[] = []
  private readonly low: number[] = []
  private readonly high: number[] = []
  private readonly points: number[] = []
  private readonly color = new Color()

  /** A rope from `a` to `b` with the light that it has at both ends. */
  add(a: Vector3, b: Vector3, width: number, low: string, high = low, bright = 1) {
    this.from.push(a.x, a.y, a.z, width)
    this.to.push(b.x, b.y, b.z, width)
    this.points.push(a.x, a.y, a.z, b.x, b.y, b.z)
    this.low.push(...this.color.set(low).multiplyScalar(bright).toArray())
    this.high.push(...this.color.set(high).toArray())
  }

  build(): Mesh {
    const geometry = new InstancedBufferGeometry()
    const corners = [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]
    geometry.setAttribute('position', new Float32BufferAttribute(corners, 3))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    const add = (name: string, values: number[], size: number) =>
      geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(values), size))
    add('from', this.from, 4)
    add('to', this.to, 4)
    add('low', this.low, 3)
    add('high', this.high, 3)
    geometry.instanceCount = this.from.length / 4
    geometry.boundingSphere = around(this.points)
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: {
          ...UniformsUtils.clone(UniformsLib.fog),
          uResolution: shared.uResolution,
          uHorizon: shared.uHorizon,
          uZenith: shared.uZenith,
        },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: 2,
        fog: true,
      }),
    )
    mesh.renderOrder = 2
    return mesh
  }
}
