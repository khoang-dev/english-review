import {
  Matrix4,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from 'three'
import type { MeshStandardMaterial, Texture } from 'three'
import { shared } from '../../shared'
import { landAt } from '../../track'
import { box, dressed, joined, pillar } from './build'
import { repeated } from './matter'
import { TOWERS, VERMILION } from './plan'

/** Down at the water: foam around the piers, and a ferry on its way. */

const VERTEX = /* glsl */ `
  varying vec2 vAt;
  #include <fog_pars_vertex>
  void main() {
    vAt = (uv - 0.5) * vec2(74.0, 52.0);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAGMENT = /* glsl */ `
  uniform sampler2D uGrain;
  uniform float uTime, uNight;
  uniform vec3 uHorizon, uZenith;
  varying vec2 vAt;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    vec2 out_ = max(abs(vAt) - vec2(20.0, 9.0), 0.0);
    float away = length(out_) - 3.0;
    float wave = texture2D(uGrain, vAt * 0.05 + vec2(uTime * 0.012, uTime * 0.02)).g;
    float small = texture2D(uGrain, vAt * 0.17 - vec2(uTime * 0.02, 0.0)).g;
    float swell = sin(away * 1.3 - uTime * 0.9 + wave * 5.0) * 0.5 + 0.5;
    float foam = smoothstep(3.4, 0.0, away + (wave - 0.5) * 4.0) * (0.45 + 0.55 * small);
    foam += smoothstep(0.75, 1.0, swell) * smoothstep(0.35, 0.7, small) * smoothstep(9.0, 2.0, away) * 0.5;
    // Light of the towers on the water
    float glow = exp(-max(away, 0.0) * 0.16) * uNight * (0.35 + 0.9 * small);
    vec3 light = mix(uHorizon, uZenith, 0.4) * 0.9 + vec3(1.0, 0.55, 0.25) * uNight * 0.5;
    float cover = saturate(foam * 0.85 + glow * 0.3) * smoothstep(12.0, 8.0, away);
    vec3 color = mix(vec3(1.0, 0.42, 0.14) * glow * 1.2, light, saturate(foam));
    gl_FragColor = vec4(color, cover);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

export function createFoam(grain: Texture): Mesh {
  const mesh = new Mesh(
    joined(
      TOWERS.map((s) =>
        new PlaneGeometry(74, 52)
          .rotateX(-Math.PI / 2)
          .translate(landAt(s, 0, 0).x, 0.75, landAt(s, 0, 0).z),
      ),
    ),
    new ShaderMaterial({
      uniforms: {
        ...UniformsUtils.clone(UniformsLib.fog),
        uGrain: { value: grain },
        uTime: shared.uTime,
        uNight: shared.uNight,
        uHorizon: shared.uHorizon,
        uZenith: shared.uZenith,
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      fog: true,
    }),
  )
  return mesh
}

/** A white ferry with lit decks, 92 m long; its bow looks along -z. */
export function createFerry(matter: MeshStandardMaterial): Mesh {
  const white = { color: '#d8d9de', rough: 0.45 }
  const hull = [
    [-7, 46],
    [7, 46],
    [8, 20],
    [8, -22],
    [5, -38],
    [0, -47],
    [-5, -38],
    [-8, -22],
    [-8, 20],
  ] as const
  const decks = [
    { wide: 14.6, long: 70, y: 7.4, z: 5 },
    { wide: 13.4, long: 60, y: 10.4, z: 6 },
    { wide: 12, long: 46, y: 13.4, z: 5 },
    { wide: 9, long: 12, y: 16.4, z: -11 },
  ]
  const parts = [
    dressed(pillar(hull, -2, 5.4, 1.04), { color: '#1c2f55', rough: 0.4 }),
    dressed(pillar(hull, 5.4, 7.4, 1.06), white),
    ...decks.map(({ wide, long, y, z }) => dressed(box(wide, 2.8, long, 0, y, z), white)),
    ...decks.map(({ wide, long, y, z }) =>
      dressed(box(wide + 1.4, 0.25, long + 2, 0, y + 2.8, z), white),
    ),
    dressed(box(4.4, 6, 7, 0, 16.4, 16), { color: VERMILION, rough: 0.5, glow: 0.25 }),
    dressed(box(0.3, 9, 0.3, 0, 19, -12), white),
  ]
  const lit = ['#ffd696', '#ffc878', '#ffe6bc']
  decks.forEach(({ wide, long, y, z }, deck) => {
    for (let at = -long / 2 + 2, i = 0; at < long / 2 - 1; at += 2.6, i++) {
      if ((i * 7 + deck * 5) % 9 === 0) continue
      const color = lit[(i * 5 + deck) % 3]!
      parts.push(dressed(box(wide + 0.1, 1.2, 1.7, 0, y + 0.9, z + at), { color, glow: 1.7 }))
    }
  })
  // Far from every lamp of the road
  const station = new Vector3(-9999, 0, 0)
  return repeated(joined(parts), matter, [{ matrix: new Matrix4(), station }])
}
