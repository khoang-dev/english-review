import { f } from './glsl'
import { FIELD, REACH } from './textures'
import { MARKS } from './tyreMarks'

/**
 * What the ground is made of at a pixel: stones, tar, rubber, gravel and water. Works in metres:
 * `p` is (to the right, along the road). Patterns repeat every 192 m along the road at the latest,
 * because the shader counts from `uOrigin`, which jumps by that much.
 */
export const SURFACE = /* glsl */ `
  uniform sampler2D uGrain, uNoise, uRepairs;
  uniform float uOrigin, uTime;
  /** Metres from uOrigin, metres from the middle, 1 on kerbs, turn of the road per metre. */
  varying vec4 vRoad;
  varying vec3 vAhead;
  /** Place seen from the player's car: ahead and to the right. */
  varying vec2 vCar;
  /** How wet it is, 1 under the open sky, neon lights at the sides. */
  varying vec3 vPlace;

  struct RoadSurface {
    vec3 color;
    /** How much it rises to the right and ahead. */
    vec2 slope;
    float rough;
    /** Paint has glass beads in it, which throw light back to where it came from. */
    float paint;
    /** A film of water, and standing water. */
    float film;
    float pool;
  };
  RoadSurface road;

  const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);

  vec4 dice(float n) {
    vec4 p = fract(vec4(n) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
    p += dot(p, p.wzxy + 33.33);
    return fract((p.xxyz + p.yzzw) * p.zywx);
  }

  /** How much of a pixel w metres wide lies between a and b. */
  float span(float v, float a, float b, float w) {
    return clamp((b - v) / w + 0.5, 0.0, 1.0) - clamp((a - v) / w + 0.5, 0.0, 1.0);
  }

  /** The same for bands that come again every period and are on for the first part of it. */
  float bands(float v, float period, float on, float w) {
    vec2 ends = (v + vec2(-0.5, 0.5) * w) / period;
    vec2 sum = floor(ends) * on + min(fract(ends) * period, on);
    return (sum.y - sum.x) / w;
  }

  /** A line of some width that fades instead of flickering once it is thinner than a pixel. */
  float line(float away, float halfWidth, float w) {
    return (1.0 - smoothstep(halfWidth - w * 0.5, halfWidth + w * 0.5, away)) * min(1.0, 2.0 * halfWidth / w);
  }

  #ifdef ROAD_COAST
    uniform sampler2D uMarks;

    /** Rubber left by tyres. */
    float tyreMarks(float s, float x, float w) {
      float at = (s - ${f(MARKS.from)} + 0.5) / ${f(MARKS.length)};
      vec4 a = texture2D(uMarks, vec2(at, 0.25));
      vec4 b = texture2D(uMarks, vec2(at, 0.75));
      vec4 away = abs(abs(x - vec4(a.xz, b.xz)) - vec4(0.78, 0.75, 0.81, 0.77));
      vec4 band = 1.0 - smoothstep(vec4(0.1 - w * 0.5), vec4(0.13 + w * 0.5), away);
      band = 1.0 - band * vec4(a.yw, b.yw);
      return 1.0 - band.x * band.y * band.z * band.w;
    }
  #endif

  void paintRoad() {
    float s = vRoad.x + uOrigin;
    float x = vRoad.y;
    vec2 p = vRoad.yx;
    vec2 dx = dFdx(p);
    vec2 dy = dFdy(p);
    // Metres that one pixel covers, across and along
    vec2 px = max(sqrt(dx * dx + dy * dy), 1e-4);

    vec4 stone = texture2D(uGrain, p / 0.75);
    vec4 lumps = texture2D(uGrain, TURN * p / 2.4);
    vec4 wide = texture2D(uNoise, p / 38.4);
    vec4 mid = texture2D(uNoise, TURN * p / 7.68);
    vec4 streak = texture2D(uNoise, p / vec2(5.3, 96.0));

    float lane = clamp(floor(x / 3.9 + 0.5), -1.0, 1.0);
    float u = x - lane * 3.9;
    // Tyres polish two tracks in every lane, and oil drips between them
    float worn = exp(-pow2((abs(u) - 0.8) / 0.34)) * (0.35 + 0.9 * streak.r);
    float oily = exp(-pow2(u / 0.42)) * streak.g;

    float mottle = wide.r * 0.6 + mid.g * 0.4;
    vec3 color = mix(vec3(0.046, 0.048, 0.054), vec3(0.092, 0.086, 0.079), mottle);
    float stones = mix(stone.b, lumps.b, 0.4);
    color *= 0.35 + 1.75 * stones;
    color *= 1.0 - 0.26 * worn - 0.22 * oily;
    float rough = 0.9 - 0.13 * worn - 0.07 * oily - 0.12 * (streak.b - 0.5);
    vec2 slope = (stone.rg - 0.5) * 0.7 + (lumps.rg - 0.5) * 0.5 + (mid.ab - 0.5) * 0.02;

    // Repairs: every ${FIELD} m one of four fields, turned one way or the other, or none
    float field = floor(s / ${f(FIELD)});
    vec4 pick = dice(field);
    vec2 q = vec2(x / ${f(FIELD)} + 0.5, fract(vRoad.x / ${f(FIELD)}));
    q = mix(q, 1.0 - q, step(0.5, pick.xy));
    vec2 corner = step(0.5, vec2(pick.z, fract(pick.z * 2.0)));
    vec4 repair = textureGrad(uRepairs, (q + corner) * 0.5, dx / ${f(FIELD * 2)}, dy / ${f(FIELD * 2)});
    repair.rgb *= step(0.3, pick.w);
    float thin = px.x + px.y * 0.35;
    float ragged = (mid.a - 0.5) * 0.02 + (lumps.a - 0.4) * 0.02;
    float patchy = smoothstep(0.4, 0.6, repair.b);
    float crack = line((1.0 - repair.g) * ${f(REACH)}, 0.009 + ragged * 0.4, thin) * step(0.02, repair.g);
    float tar = line((1.0 - repair.r) * ${f(REACH)}, 0.036 + ragged, thin) * step(0.02, repair.r);
    // The seams between the lanes were rolled one after the other
    float joint = line(abs(abs(x) - 1.68 - (mid.b - 0.5) * 0.09), 0.012 + 0.02 * wide.b, thin);
    joint *= smoothstep(0.35, 0.55, streak.a);
    color *= 1.0 - 0.3 * patchy;
    color *= 1.0 - 0.3 * repair.a;
    rough -= 0.16 * repair.a;
    color *= 1.0 - 0.75 * max(crack, joint * 0.8);
    color = mix(color, vec3(0.012, 0.012, 0.014), tar * 0.92);
    rough = mix(rough, 0.82, tar);
    slope *= 1.0 - 0.75 * tar;

    float paint = markings(p, s, px);
    // The peaks of the stones lose their paint first, most of all under the tyres
    float hold = smoothstep(0.1, 0.45, 1.02 - lumps.a * 0.45 - stone.a * 0.25 - mid.r * 0.35 - worn * 0.16);
    paint *= mix(0.35, 1.0, hold) * (1.0 - 0.85 * tar) * (1.0 - 0.8 * crack);
    vec3 white = vec3(0.66, 0.65, 0.61) * (0.72 + 0.4 * mid.g) * (0.8 + 0.35 * stones);
    color = mix(color, white, paint);
    rough = mix(rough, 0.52, paint);
    slope *= 1.0 - 0.55 * paint;

    float stud = studs(p, px);
    color = mix(color, vec3(0.42, 0.42, 0.4), stud);
    rough = mix(rough, 0.3, stud);
    slope = mix(slope, vec2(0.0, -0.5), stud);

    #ifdef ROAD_COAST
      float rubber = tyreMarks(s, x, px.x) * (0.45 + 0.8 * texture2D(uNoise, p / vec2(0.42, 48.0)).a);
      rubber *= 0.7 + 0.5 * (1.0 - stone.a);
      rubber = min(rubber, 0.92);
      color = mix(color, vec3(0.013, 0.013, 0.015), rubber * 0.86);
      rough = mix(rough, 1.0, rubber);
      slope *= 1.0 - 0.6 * rubber;

      if (vRoad.z > 0.5) {
        // Kerbs: red and white blocks, dirty and driven over
        float block = bands(vRoad.x, 4.8, 2.4, px.y);
        color = mix(vec3(0.6, 0.58, 0.54), vec3(0.5, 0.028, 0.018), block);
        color *= (0.6 + 0.5 * mid.g) * (0.75 + 0.5 * stones);
        float scuffs = smoothstep(0.5, 0.75, texture2D(uNoise, p / vec2(0.9, 24.0)).a) * 0.75;
        float gap = line(abs(fract(vRoad.x / 2.4 + 0.5) - 0.5) * 2.4, 0.02, px.y);
        color *= (1.0 - scuffs) * (1.0 - 0.7 * gap);
        rough = 0.55 + 0.2 * scuffs;
        slope *= 0.5;
        paint = 0.0;
      } else {
        // Wind and tyres carry sand and gravel over the edge of the asphalt
        float beside = abs(x) + (mid.g - 0.5) * 0.55 + (lumps.a - 0.5) * 0.12;
        float gravel = smoothstep(7.24, 7.4, beside);
        float dust = smoothstep(5.9, 7.7, abs(x) + (wide.g - 0.5) * 1.5 + (mid.r - 0.5) * 0.7);
        vec4 pebbles = texture2D(uGrain, TURN * p / 1.6 + 0.37);
        vec3 sand = mix(vec3(0.3, 0.225, 0.15), vec3(0.47, 0.375, 0.27), mid.g);
        color = mix(color, sand * 0.75, dust * (0.25 + 0.75 * (1.0 - stone.a)) * 0.62);
        rough = mix(rough, 0.95, dust * 0.8);
        vec3 loose = sand * (0.2 + 1.7 * mix(stone.b, pebbles.b, 0.65));
        color = mix(color, loose, gravel);
        rough = mix(rough, 0.96, gravel);
        slope = mix(slope, (stone.rg - 0.5) * 0.7 + (pebbles.rg - 0.5) * 1.5, gravel);
        paint *= 1.0 - gravel;
      }
    #endif

    road = RoadSurface(color, slope, rough, paint, 0.0, 0.0);

    #ifdef ROAD_WET
      // Water stays where the ground is low: in the tracks, along the edges, in open pores
      float wet = vPlace.x;
      float ground = wide.g * 0.62 + mid.r * 0.3 + mid.b * 0.08;
      ground -= worn * 0.05 + smoothstep(6.0, 7.4, abs(x)) * 0.13;
      // Far away the stones along the edge of the water would only flicker
      float close = 1.0 - smoothstep(0.03, 0.25, px.y);
      ground += ((lumps.a - 0.4) * 0.05 + (stone.a - 0.4) * 0.03) * close;
      float level = mix(0.02, 0.5, wet);
      road.film = smoothstep(-0.2, 0.06, level - ground) * smoothstep(0.0, 0.3, wet);
      road.film = max(road.film, smoothstep(0.2, 0.62, wet) * 0.92);
      road.pool = smoothstep(0.0, 0.035 + 0.05 * (1.0 - close), level - 0.09 - ground) * smoothstep(0.3, 0.5, wet);
      vec4 a = texture2D(uNoise, p / 3.2 + uTime * vec2(0.021, 0.034));
      vec4 b = texture2D(uNoise, TURN * p / 1.28 - uTime * vec2(0.043, 0.027));
      vec2 ripple = (a.ba + b.ab - 1.0) * 0.045;
      road.color *= mix(1.0, 0.36, road.film) * mix(1.0, 0.6, road.pool);
      road.rough = mix(road.rough, 0.3, road.film);
      road.rough = mix(road.rough, 0.05, road.pool);
      road.slope = mix(road.slope * mix(1.0, 0.5, road.film), ripple, road.pool);
      road.paint *= 1.0 - 0.45 * road.pool;
    #endif
  }
`
