import { BufferAttribute, BufferGeometry, MathUtils, Vector3 } from 'three'
import { shared } from '../../shared'
import { landAt, pointAt, ROAD_HALF } from '../../track'
import { lightU, lightV } from './light'
import { AIR, cityMaterial, FOG } from './paint'
import type { CityUniforms } from './paint'
import { gapsOf } from './plan'
import { SIDES, STREET } from './place'

/** Height of the town away from the road. */
export const LAND = 6.5
export const KERB = 0.14

/** Height of the ground beside the street, without holes from the pavement to the far land. */
export function groundAt(s: number, x: number): number {
  const away = Math.abs(x)
  if (away < ROAD_HALF) return pointAt(s, x, -0.4, scratch).y
  const near = pointAt(s, Math.sign(x) * Math.min(away, 24), KERB, scratch).y
  return MathUtils.lerp(near, LAND, MathUtils.smoothstep(away, 45, 210))
}
const scratch = new Vector3()

const LINES = [ROAD_HALF, ROAD_HALF + 0.02, 7.75, 11, 15, 24, 60, 130, 230]

/** Pavements with their kerbs, side streets and the ground below the houses, in one piece. */
export function createGround(from: number, to: number): BufferGeometry {
  const position: number[] = []
  const road: number[] = []
  const street: number[] = []
  const index: number[] = []
  const point = new Vector3()
  const step = 5
  const rows = Math.round((to - from) / step)
  for (const side of SIDES) {
    const first = position.length / 3
    for (let i = 0; i <= rows; i++) {
      const s = from + i * step
      for (const [j, x] of LINES.entries()) {
        if (j < 6) pointAt(s, side * x, j ? KERB : -0.02, point)
        else landAt(s, side * x, groundAt(s, side * x), point)
        point.toArray(position, position.length)
        road.push(s, side * x)
        street.push(lightU(s), lightV(side, 0))
      }
    }
    const n = LINES.length
    for (let i = 0; i < rows; i++)
      for (let j = 0; j + 1 < n; j++) {
        const a = first + i * n + j
        if (side > 0) index.push(a, a + 1, a + n, a + n, a + 1, a + n + 1)
        else index.push(a, a + n, a + 1, a + n, a + n + 1, a + 1)
      }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('road', new BufferAttribute(new Float32Array(road), 2))
  geometry.setAttribute('street', new BufferAttribute(new Float32Array(street), 2))
  geometry.setIndex(index)
  return geometry
}

/** The flat town below the skyline, up to the mountains. */
export function createLand(): BufferGeometry {
  const position: number[] = []
  const { x, z } = landAt(STREET.from + 2, 0, 0)
  for (const [px, pz] of [
    [-3600, z],
    [x, z],
    [3600, z],
    [-3600, z - 5200],
    [x, z - 5200],
    [3600, z - 5200],
  ] as const)
    position.push(px, LAND - 0.6, pz)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  const zeros = new Float32Array(12)
  geometry.setAttribute('road', new BufferAttribute(zeros.slice().fill(500), 2))
  geometry.setAttribute('street', new BufferAttribute(zeros, 2))
  geometry.setIndex([0, 1, 3, 3, 1, 4, 1, 2, 4, 4, 2, 5])
  return geometry
}

const VERTEX = /* glsl */ `
  attribute vec2 road, street;
  varying vec2 vRoad, vStreet;
  varying vec3 vPlace;
  #include <fog_pars_vertex>
  void main() {
    vRoad = road;
    vStreet = street;
    vPlace = position;
    vec4 mvPosition = viewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAGMENT = /* glsl */ `
  varying vec2 vRoad, vStreet;
  varying vec3 vPlace;
  uniform sampler2D uStreetLight, uRooms;
  uniform vec3 uForward, uRight;
  #include <fog_pars_fragment>
  ${AIR}
  void main() {
    float away = abs(vRoad.y);
    vec2 wide = fwidth(vRoad);
    float near = 1.0 - smoothstep(0.08, 0.3, max(wide.x, wide.y));
    vec3 light = nightAir(vec3(0.0, 1.0, 0.0)) + texture2D(uStreetLight, vStreet).rgb * uNight * 0.42;

    // Slabs, the kerb, and the ribbed yellow line that leads blind people
    vec2 slab = vec2(vRoad.x / 1.2, away / 0.8);
    slab.x += 0.5 * mod(floor(slab.y), 2.0);
    vec2 joint = abs(fract(slab) - 0.5);
    vec4 grain = texture2D(uRooms, vRoad / 37.0);
    float tone = 0.05 + 0.06 * texture2D(uRooms, floor(slab) / 256.0 + 0.002).a * near + 0.04 * grain.a;
    tone *= 1.0 - 0.5 * near * step(0.47, max(joint.x, joint.y));
    vec3 paint = tone * vec3(0.9, 0.92, 1.05);
    float line = smoothstep(0.17, 0.15, abs(away - 9.75));
    paint = mix(paint, vec3(0.2, 0.13, 0.03), line * (0.75 + 0.25 * step(0.3, fract(vRoad.x * 6.0)) * near));
    float kerb = step(away, 7.76);
    paint = mix(paint, vec3(0.2, 0.2, 0.24), kerb);
    vec3 color = paint * light;

    // Rain has left a film that mirrors the shops: follow the ray to the houses
    vec3 ray = normalize(vPlace - cameraPosition);
    float side = sign(vRoad.y);
    float outwards = max(dot(ray, uRight) * side, 0.12);
    float way = max(15.0 - away, 0.0) / outwards;
    float puddle = smoothstep(0.42, 0.62, texture2D(uRooms, vRoad / vec2(410.0, 230.0) + 0.3).a);
    float rise = -ray.y * way;
    vec2 spot = vStreet + vec2(dot(ray, uForward) * way / ${(STREET.to - STREET.from).toFixed(1)}, clamp(rise * 0.5, 0.0, 9.0) / 32.0);
    vec3 mirrored = texture2D(uStreetLight, spot).rgb * uNight + uHorizon * 0.15;
    float graze = 0.05 + 0.95 * pow(1.0 - clamp(-ray.y, 0.0, 1.0), 5.0);
    color += mirrored * graze * mix(0.22, 0.6, puddle) * step(away, 24.0) * (1.0 - kerb * 0.5);
    gl_FragColor = vec4(color, 1.0);
    ${FOG}
  }
`

export function createGroundMaterial({ uStreetLight, uRooms }: CityUniforms) {
  return cityMaterial(
    { uStreetLight, uRooms, uForward: shared.uForward, uRight: shared.uRight },
    { vertexShader: VERTEX, fragmentShader: FRAGMENT },
  )
}

/** Distances where side streets open, for things that must not stand there. */
export const openAt = (s: number, side: -1 | 1, margin = 0) =>
  gapsOf(side).some((gap) => Math.abs(gap - s) < 7 + margin)
