import type { Color } from 'three'
import { createBand, effectMaterial, effectMesh, FLIGHT, HAZE, LIGHT, ORDER, Pool } from './pool'
import type { Piece } from './pool'
import { LINE, ROAD_SPACE, SOFT_LINE } from './space'
import type { Space } from './space'

/** What a piece of light looks like. */
export const KIND = {
  /** A line along the way it came. */
  streak: 0,
  /** A soft ball. */
  glow: 1,
  /** A growing ring that stands across the road, or lies on it. */
  ring: 2,
  groundRing: 3,
  /** Light that falls on the road. */
  pool: 4,
  /** A small star with four rays. */
  star: 5,
} as const

/** How its colour changes: from white to its own, like metal that cools, or into a second one. */
export const TINT = { light: 0, metal: 1, change: 2, glitter: 3 } as const

const vertexShader = /* glsl */ `
  ${ROAD_SPACE}
  ${LINE}
  ${FLIGHT}
  ${HAZE}
  uniform float uCalm;
  varying vec4 vLight;
  varying vec3 vAt;
  varying float vFoot;
  flat varying float vKind;

  vec3 seen(vec3 p) {
    #ifdef WORLD
      return (viewMatrix * vec4(p, 1.0)).xyz;
    #else
      return toView(p);
    #endif
  }
  vec3 unpack(float n) {
    return fract(floor(n / vec3(1.0, 256.0, 65536.0)) / 256.0) * 1.004;
  }

  void main() {
    float age = uNow - aStart.w;
    float k = age / aMove.w;
    gl_Position = NOWHERE;
    vLight = vec4(0.0);
    vShape = vec3(0.0);
    vAt = vec3(position.x, position.y * 2.0 - 1.0, k);
    vKind = aMore.y;
    vFoot = 1.0;
    if (k < 0.0 || k >= 1.0) return;

    float tint = aMore.z, seed = aMore.w;
    vec3 color = aLook.rgb;
    if (tint < 0.5) color = mix(vec3(dot(color, vec3(0.45))), color, smoothstep(0.0, 0.3, k));
    else if (tint < 1.5) color *= exp(-k * vec3(0.5, 2.0, 5.0));
    else if (tint < 2.5) color = mix(color, unpack(aFly.y) * 3.0, smoothstep(0.3, 0.55, k));
    else {
      float flicker = step(0.45, hash(floor(uNow * 16.0 + seed * 91.0) + seed * 57.0)) * 2.2;
      color *= mix(1.0, flicker, smoothstep(0.35, 0.6, k) * (1.0 - uCalm));
    }

    vec3 p = placeAt(age, age);
    vec3 view;
    float fade;
    if (vKind < 0.5) {
      // Its tail shows where it was a moment ago
      float tail = min(age, aMore.x);
      float t = age - tail * position.y;
      vec3 at = placeAt(t, age), before = placeAt(t - 0.003, age);
      #ifndef WORLD
        // Sparks jump off the road once
        if (tint > 0.5) {
          float hit = 0.02;
          at.y = at.y < hit ? hit + (hit - at.y) * 0.4 : at.y;
          before.y = before.y < hit ? hit + (hit - before.y) * 0.4 : before.y;
        }
      #endif
      view = seen(at);
      vec3 way = view - seen(before);
      way /= max(length(way), 1e-6);
      vec3 head = seen(p), last = seen(placeAt(age - tail, age));
      float thin = dotAt(-view.z) * 1.3;
      float width = max(aLook.w * (1.0 - 0.5 * position.y), thin);
      fade = (1.0 - k * k) * pow(1.0 - position.y, 1.4) * min(1.0, 0.35 + aLook.w / width);
      view = lineAt(view, way, distance(head, last), width);
    } else {
      float grow = 1.0 - pow(1.0 - k, 3.0);
      float size = mix(aLook.w, aMore.x, grow);
      if (vKind > 2.5 && vKind < 4.5) {
        p.y = 0.05;
        view = seen(p + vec3(vAt.x, 0.0, vAt.y) * size);
      } else if (vKind > 1.5 && vKind < 2.5) {
        // Fades where it meets the road
        vFoot = smoothstep(0.0, 1.6, p.y + vAt.y * size);
        view = seen(p + vec3(vAt.xy, 0.0) * size);
      } else {
        view = seen(p);
        view.xy += vAt.xy * size;
      }
      fade = (1.0 - k) * (1.0 - k);
      if (vKind > 4.5) fade = smoothstep(2.0, 5.0, -view.z) * (1.0 - k) * (0.35 + 0.65 * abs(sin(uNow * 9.0 * (1.0 - uCalm) + seed * 40.0)));
    }
    #ifdef WORLD
      fade *= 0.35 + 0.65 * through(-view.z);
    #else
      fade *= through(-view.z) * smoothstep(0.5, 2.5, -view.z);
    #endif
    vLight = vec4(color * fade, 1.0);
    gl_Position = projectionMatrix * vec4(view, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  ${SOFT_LINE}
  varying vec4 vLight;
  varying vec3 vAt;
  varying float vFoot;
  flat varying float vKind;
  void main() {
    float light;
    float d = length(vAt.xy);
    if (vKind < 0.5) {
      light = softLine();
    } else if (vKind < 1.5 || (vKind > 3.5 && vKind < 4.5)) {
      float edge = max(0.0, 1.0 - d);
      light = edge * edge * (0.35 + 0.65 * edge * edge);
    } else if (vKind < 3.5) {
      // Sharp outside, a veil inside, thinner as it grows
      float thin = mix(14.0, 46.0, vAt.z);
      light = smoothstep(1.0, 0.95, d) * (pow(min(1.0, d / 0.96), thin) + 0.03 * d * d);
      // Uneven, so that it looks like a wave and not like a bubble
      float around = atan(vAt.y, vAt.x);
      light *= vFoot * (0.45 + 0.3 * sin(around * 3.0 + 1.0) + 0.25 * sin(around * 7.0 + 2.0));
    } else {
      vec2 arm = abs(vAt.xy);
      float edge = max(0.0, 1.0 - d);
      light = edge * (exp(-arm.x * 22.0) + exp(-arm.y * 22.0)) * 0.6 + exp(-d * d * 60.0);
    }
    gl_FragColor = vec4(vLight.rgb * light, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Everything that is only light and flies: sparks, embers, glows, rings, fireworks. */
export class Lights {
  readonly mesh
  private readonly pool: Pool

  /** `world`: places are in the world, far away, instead of around the player on the road. */
  constructor(space: Space, count: number, { calm = false, world = false } = {}) {
    this.pool = new Pool(createBand(world ? 7 : 3), space, count)
    this.mesh = effectMesh(
      this.pool.geometry,
      effectMaterial({
        ...LIGHT,
        name: 'Lights',
        vertexShader,
        fragmentShader,
        defines: world ? { WORLD: '' } : {},
        uniforms: { ...space.uniforms, uCalm: { value: calm ? 1 : 0 } },
      }),
      world ? ORDER.fireworks : ORDER.lights,
    )
  }

  /** `size` is half the width of a line, or a radius; a line is as long as it flies in `tail`
   * seconds, everything else grows to `tail` metres. */
  add(
    piece: Piece,
    kind: number,
    color: Color,
    power: number,
    size: number,
    tail: number,
    tint: number = TINT.light,
    second = 0,
  ) {
    piece.look.set(color.r * power, color.g * power, color.b * power, size)
    piece.more.set(tail, kind, tint, Math.random())
    this.pool.add(piece, second)
  }

  update(show: boolean) {
    this.mesh.visible = this.pool.flush() || show
  }

  reset() {
    this.pool.clear()
  }
}
