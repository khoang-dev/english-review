import { Group, MathUtils } from 'three'
import { tunnelAt, ZONES } from '../track'
import type { Frame } from '../types'
import { createBand, effectMaterial, effectMesh, HAZE, LIGHT, ORDER, scatter } from './pool'
import { LINE, ROAD_SPACE, SOFT_LINE, SURROUNDINGS } from './space'
import type { Space } from './space'

/**
 * What hangs in the air stands still in the world; at speed the eye sees it as short lines. The
 * same specks are pollen on the coast, dust under the lamps of the tunnel and drizzle in the city.
 */
const speckVertex = /* glsl */ `
  ${ROAD_SPACE}
  ${SURROUNDINGS}
  ${LINE}
  ${HAZE}
  attribute vec4 aSeed;
  uniform vec3 uZones;
  varying vec3 vColor;
  void main() {
    gl_Position = NOWHERE;
    vShape = vec3(0.0);
    vColor = vec3(0.0);
    vec3 p, blown;
    float size, amount, seen;
    float hang = uNow * 0.5 + aSeed.w * 40.0;
    if (uZones.z > 0.0) {
      amount = uZones.z;
      p.x = (aSeed.x * 2.0 - 1.0) * 11.0;
      p.y = mod(aSeed.y * 10.0 - uNow * (4.5 + aSeed.w), 10.0);
      p.z = mod(aSeed.z * 42.0 - uDriven, 42.0) - 6.0;
      blown = vec3(0.6, 4.5 + aSeed.w, uPace) * 0.017;
      size = 0.006;
      seen = smoothstep(36.0, 24.0, p.z);
    } else {
      bool coast = uZones.x > 0.0;
      amount = max(uZones.x, uZones.y);
      // Fewer of them than drops
      if (aSeed.w > (coast ? 0.36 : 0.5) || amount <= 0.0) return;
      vec3 room = coast ? vec3(13.0, 7.0, 58.0) : vec3(7.0, 5.8, 46.0);
      p.x = (aSeed.x * 2.0 - 1.0) * room.x + sin(hang) * 0.5;
      p.y = 0.25 + aSeed.y * room.y + sin(hang * 1.3) * 0.25;
      p.z = mod(aSeed.z * room.z - uDriven, room.z) - 6.0;
      blown = vec3(0.0, 0.0, uPace) * 0.0065;
      size = mix(0.009, 0.024, fract(aSeed.w * 61.0));
      seen = smoothstep(room.z - 6.0, room.z - 24.0, p.z);
    }
    vec3 at = toView(p), end = toView(p + blown);
    vec3 way = at - end;
    float far = length(way);
    if (uZones.z > 0.0) {
      vColor = neonAt(p) * 0.42 + lampsAt(p) * 1.3 + uHorizon * 0.22;
    } else if (uZones.x > 0.0) {
      // Pollen glows when it is between us and the sun
      float toSun = max(dot(normalize(toWorld(p) - cameraPosition), uSunDirection), 0.0);
      vColor = uSunColor * (0.07 + 1.25 * pow(toSun, 6.0)) + uHorizon * 0.08;
    } else {
      vColor = lampsAt(p) * 2.6;
    }
    float width = max(size, dotAt(-at.z) * 0.95);
    float thin = size / width;
    vec3 place = lineAt(mix(at, end, position.y), way / max(far, 1e-5), far, width);
    // The faster, the thinner the light is spread
    float spread = mix(1.0, width * 2.0 / (width * 2.0 + far), 0.55);
    vColor *= amount * seen * (0.3 + 0.7 * thin) * spread * 2.4
      * smoothstep(2.0, 6.0, -at.z) * through(-at.z);
    gl_Position = projectionMatrix * vec4(place, 1.0);
  }
`

const speckFragment = /* glsl */ `
  ${SOFT_LINE}
  varying vec3 vColor;
  void main() {
    gl_FragColor = vec4(vColor * softLine(), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Long fine lines of air beside and above the car, bent with the road. */
const windVertex = /* glsl */ `
  ${ROAD_SPACE}
  ${SURROUNDINGS}
  attribute vec4 aSeed;
  uniform float uWind, uTunnel, uPlayerX;
  varying vec3 vColor;
  varying vec2 vAt;
  vec3 airAt(float z, float x, float y, float seed) {
    // It parts in front of the car and closes behind it
    float near = exp(-z * z * 0.02);
    return vec3(x * (1.0 + 0.12 * near) + sin(z * 0.16 + seed * 20.0) * 0.12,
      y + near * 0.2 + sin(z * 0.21 + seed * 31.0) * 0.08, z);
  }
  void main() {
    const float ROOM = 74.0;
    float run = aSeed.z * ROOM - uDriven * (0.92 + 0.2 * aSeed.w);
    // Another line every time one comes round, and only some of them are there
    float turn = floor(run / ROOM);
    float seed = hash(aSeed.x * 91.0 + turn * 0.37);
    gl_Position = NOWHERE;
    vAt = vec2(0.0);
    vColor = vec3(0.0);
    if (hash(seed * 7.0) > uWind) return;
    float z = run - turn * ROOM - 12.0;
    // On a ring around the car, never in front of it
    float angle = (hash(seed * 3.0) * 1.3 - 0.15) * 3.14159;
    float away = mix(3.4, 6.4, hash(seed * 5.0));
    float x = uPlayerX * 0.8 + cos(angle) * away * 1.15;
    float y = max(0.35, 1.7 + sin(angle) * away * 0.72);
    float size = mix(4.0, 11.0, hash(seed * 11.0));
    vec3 at = airAt(z + position.y * size, x, y, seed);
    vec3 view = toView(at);
    vec3 way = view - toView(airAt(z + position.y * size + 0.3, x, y, seed));
    vec3 side = normalize(cross(way, view));
    float fine = dotAt(-view.z);
    float width = max(0.011, fine * 1.1);
    view += side * position.x * width;
    vAt = vec2(position.x, position.y);
    vColor = mix(uHorizon * 0.3 + uSunColor * 0.12, uLampColor * 0.75, uTunnel);
    vColor = mix(vColor, vec3(0.42, 0.55, 0.9) * 0.42 + neonAt(at) * 0.3, uNight * (1.0 - uTunnel));
    vColor *= (0.35 + 0.65 * uWind) * smoothstep(60.0, 30.0, z) * smoothstep(0.8, 3.0, -view.z)
      * (0.4 + 0.6 * 0.011 / width);
    gl_Position = projectionMatrix * vec4(view, 1.0);
  }
`

const windFragment = /* glsl */ `
  varying vec3 vColor;
  varying vec2 vAt;
  void main() {
    float along = sin(3.14159 * pow(vAt.y, 0.7));
    float light = (1.0 - vAt.x * vAt.x) * along * along;
    gl_FragColor = vec4(vColor * light, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const zones = { coast: 0, tunnel: 0, city: 0 }

/** How much of each place is around the player, 0 to 1. Always the same object. */
export function zonesAt(s: number) {
  zones.coast = 1 - MathUtils.smoothstep(s, ZONES.tunnel[0] - 40, ZONES.tunnel[0] + 5)
  zones.tunnel = tunnelAt(s)
  zones.city = MathUtils.smoothstep(s, ZONES.city[0] - 60, ZONES.city[0] + 120)
  return zones
}

/** Pollen, dust, drizzle and wind around the player. */
export class Air {
  readonly group = new Group()
  private readonly specks
  private readonly wind
  private readonly uniforms

  constructor(
    space: Space,
    amount: number,
    private readonly calm: boolean,
    playerX: { value: number },
  ) {
    this.uniforms = {
      ...space.uniforms,
      uZones: { value: [0, 0, 0] },
      uTunnel: { value: 0 },
      uWind: { value: 0 },
      uPlayerX: playerX,
    }
    const material = { ...LIGHT, uniforms: this.uniforms }
    this.specks = effectMesh(
      scatter(createBand(1), Math.round(340 * amount * (calm ? 0.5 : 1))),
      effectMaterial({
        ...material,
        name: 'Specks',
        vertexShader: speckVertex,
        fragmentShader: speckFragment,
      }),
      ORDER.air,
    )
    this.wind = effectMesh(
      scatter(createBand(8), Math.round(40 * amount)),
      effectMaterial({
        ...material,
        name: 'Wind',
        vertexShader: windVertex,
        fragmentShader: windFragment,
      }),
      ORDER.air,
    )
    this.group.add(this.specks, this.wind)
  }

  update(
    { speed, boost }: Frame,
    { coast, tunnel, city }: ReturnType<typeof zonesAt>,
    show: boolean,
  ) {
    const { uniforms, specks, wind } = this
    const around = uniforms.uZones.value
    around[0] = coast
    around[1] = tunnel
    around[2] = city
    uniforms.uTunnel.value = tunnel
    uniforms.uWind.value = this.calm
      ? 0
      : Math.min(1, MathUtils.smoothstep(speed, 42, 75) * 0.4 + boost * 0.6)
    specks.visible = coast + tunnel + city > 0 || show
    wind.visible = uniforms.uWind.value > 0 || (show && !this.calm)
  }
}
