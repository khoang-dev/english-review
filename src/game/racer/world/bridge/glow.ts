import {
  AdditiveBlending,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Sphere,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from 'three'
import { shared } from '../../shared'

/** What a glow looks like: a halo, or a beam that falls `size` metres down from a lamp. */
export interface Shine {
  color: string
  /** Brightness in the middle. */
  strength: number
  /** Radius in metres. */
  size: number
  /** Smallest radius in pixels: far lights stay visible without sparkling. */
  least?: number
  /** Seconds between two flashes; 0 shines all the time. */
  blink?: number
  /** Lit by day, too. */
  always?: boolean
  beam?: boolean
}

const VERTEX = /* glsl */ `
  attribute vec3 place, tint;
  attribute vec4 look;
  uniform float uNight, uTime;
  uniform vec2 uResolution;
  varying vec2 vAt;
  varying vec3 vTint;
  varying float vBeam;
  #include <fog_pars_vertex>
  void main() {
    vAt = position.xy;
    vBeam = step(look.z, -0.5);
    vec4 mvPosition = viewMatrix * vec4(place, 1.0);
    float pixel = max(-mvPosition.z, 0.1) * 2.0 / (projectionMatrix[1][1] * uResolution.y);
    float size = max(look.x, pixel * look.y);
    // A light that is drawn larger than it is gets weaker, but not all the way
    vTint = tint * mix(1.0, look.x / size, 0.6);
    vTint *= abs(look.z) > 1.5 ? 1.0 : uNight;
    if (look.w > 0.0) {
      float beat = fract(uTime / look.w + place.x * 0.013);
      vTint *= 0.08 + smoothstep(0.0, 0.06, beat) * smoothstep(0.5, 0.2, beat);
    }
    if (vBeam > 0.5) {
      // Upright, turned towards the camera around its axis
      vec3 low = (viewMatrix * vec4(place - vec3(0.0, look.x, 0.0), 1.0)).xyz;
      vec3 axis = low - mvPosition.xyz;
      vec3 side = normalize(cross(axis, mvPosition.xyz));
      float down = 0.5 - position.y * 0.5;
      mvPosition.xyz += axis * down + side * position.x * look.y * (0.3 + down);
    } else {
      mvPosition.xy += position.xy * size;
      // In front of the lamp it belongs to
      mvPosition.xyz *= 1.0 - min(0.4, 0.5 * look.x / max(-mvPosition.z, 1.0));
    }
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAGMENT = /* glsl */ `
  varying vec2 vAt;
  varying vec3 vTint;
  varying float vBeam;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    float light;
    if (vBeam > 0.5) {
      float down = 0.5 - vAt.y * 0.5;
      light = pow(1.0 - down, 1.5) * pow(1.0 - vAt.x * vAt.x, 2.0) * smoothstep(0.0, 0.04, down);
    } else {
      float away = length(vAt);
      float edge = 1.0 - smoothstep(0.55, 1.0, away);
      light = (exp(-away * away * 26.0) + 0.2 * exp(-away * 4.6)) * edge;
    }
    gl_FragColor = vec4(vTint * light, 1.0);
    #ifdef USE_FOG
      gl_FragColor.rgb *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #endif
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Collects lights and draws the glow around all of them in one go. */
export class Glows {
  private readonly place: number[] = []
  private readonly tint: number[] = []
  private readonly look: number[] = []
  private readonly color = new Color()

  add(point: Vector3, shine: Shine) {
    const { strength, size, least = 1.5, blink = 0, always, beam } = shine
    const { r, g, b } = this.color.set(shine.color).multiplyScalar(strength)
    this.place.push(point.x, point.y, point.z)
    this.tint.push(r, g, b)
    // A beam uses the second number for its width
    this.look.push(size, beam ? size * 0.42 : least, (beam ? -1 : 1) * (always ? 2 : 1), blink)
  }

  build(calm: boolean): Mesh {
    const geometry = new InstancedBufferGeometry()
    const corners = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]
    geometry.setAttribute('position', new Float32BufferAttribute(corners, 3))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    const look = calm ? this.look.map((value, i) => (i % 4 === 3 ? 0 : value)) : this.look
    const add = (name: string, values: number[], size: number) =>
      geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(values), size))
    add('place', this.place, 3)
    add('tint', this.tint, 3)
    add('look', look, 4)
    geometry.instanceCount = this.place.length / 3
    geometry.boundingSphere = around(this.place)
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: {
          ...UniformsUtils.clone(UniformsLib.fog),
          uNight: shared.uNight,
          uTime: shared.uTime,
          uResolution: shared.uResolution,
        },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        fog: true,
      }),
    )
    mesh.renderOrder = 5
    return mesh
  }
}

/** A ball around all points (x, y, z, x, y, z…), for hiding what is out of sight. */
export function around(points: number[]): Sphere {
  const list: Vector3[] = []
  for (let i = 0; i < points.length; i += 3) list.push(new Vector3().fromArray(points, i))
  const sphere = new Sphere().setFromPoints(list)
  sphere.radius += 10
  return sphere
}
