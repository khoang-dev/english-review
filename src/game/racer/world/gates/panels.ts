import { BufferAttribute, BufferGeometry, DoubleSide } from 'three'
import type { Texture } from 'three'
import { LANES } from '../../../rounds'
import { LANE_LIGHT, TOOLS, dice, laneUniforms, lightMaterial } from './light'
import type { GateState } from './light'
import { PANEL } from './words'

/** The holograms with the words. Each is cut into shards, so that it can break. */

const HALF_W = PANEL.width / 2
const HALF_H = PANEL.height / 2
/** Room around a panel for its glow and the tab with the lane number. */
const MARGIN = 0.44
const COLUMNS = 14
const ROWS = 8

/** Lower edge of the words above the road. */
export const PANEL_Y = 3.1

/**
 * GLSL: from a place on a panel, measured from its middle, to a place at the gate. Panels are bent
 * and lean towards the driver. From afar they are larger than life and float above the gantry, so
 * that the words can be read in time; they sink into their lanes as the car comes closer.
 */
export const HANG = /* glsl */ `
  uniform float uGrow, uLift;
  vec3 hang(vec3 p, float lane) {
    p.z += 0.026 * p.x * p.x;
    p.y += ${HALF_H.toFixed(3)};
    p.yz = vec2(p.y * 0.9877 - p.z * 0.1564, p.z * 0.9877 + p.y * 0.1564);
    p.x += (lane - 1.0) * (3.9 + 0.12 * (uGrow - 1.0));
    p *= uGrow;
    return p + vec3(0.0, ${PANEL_Y.toFixed(2)} + uLift, 0.42);
  }
`

/** Two sheets per lane: brackets behind for depth, and the panel itself out of shards. */
export function createPanelGeometry(): BufferGeometry {
  const place: number[] = []
  const lanes: number[] = []
  const shard: number[] = []
  const rim: number[] = []
  const random = dice(11)
  const width = HALF_W + MARGIN
  const height = HALF_H + MARGIN

  const triangle = (lane: number, z: number, points: readonly (readonly [number, number])[]) => {
    const x = points.reduce((sum, point) => sum + point[0], 0) / 3
    const y = points.reduce((sum, point) => sum + point[1], 0) / 3
    const luck = [random(), random()]
    points.forEach((point, i) => {
      place.push(point[0], point[1], z)
      lanes.push(lane)
      shard.push(x, y, luck[0]!, luck[1]!)
      rim.push(...[0, 1, 2].map((corner) => (corner === i ? 1 : 0)))
    })
  }

  for (let lane = 0; lane < LANES; lane++) {
    const back = [
      [-width, -height],
      [width, -height],
      [width, height],
      [-width, height],
    ] as const
    triangle(lane, -0.3, [back[0], back[1], back[2]])
    triangle(lane, -0.3, [back[0], back[2], back[3]])

    const net = Array.from({ length: ROWS + 1 }, (_, j) =>
      Array.from({ length: COLUMNS + 1 }, (_, i) => {
        const inner = i > 0 && i < COLUMNS && j > 0 && j < ROWS
        const shift = () => (inner ? (random() - 0.5) * 0.62 : 0)
        return [
          ((i + shift()) / COLUMNS - 0.5) * 2 * width,
          ((j + shift()) / ROWS - 0.5) * 2 * height,
        ] as const
      }),
    )
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLUMNS; i++) {
        const [a, b] = [net[j]![i]!, net[j]![i + 1]!]
        const [c, d] = [net[j + 1]![i + 1]!, net[j + 1]![i]!]
        if (random() < 0.5) {
          triangle(lane, 0, [a, b, c])
          triangle(lane, 0, [a, c, d])
        } else {
          triangle(lane, 0, [a, b, d])
          triangle(lane, 0, [b, c, d])
        }
      }
    }
  }
  const geometry = new BufferGeometry()
  const add = (name: string, values: number[], size: number) =>
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size))
  add('position', place, 3)
  add('lane', lanes, 1)
  add('shard', shard, 4)
  add('rim', rim, 3)
  return geometry
}

export const createPanelMaterial = (
  state: GateState,
  words: Texture,
  digits: Texture,
  calm: boolean,
) =>
  lightMaterial({
    side: DoubleSide,
    haze: 0.25,
    // Rocks and trees beside the road must not hide words that float above it
    nearer: '(uGrow - 1.0) * 34.0',
    uniforms: { ...laneUniforms(state), uWords: { value: words }, uDigits: { value: digits } },
    defines: calm ? { CALM: '' } : {},
    vertex: /* glsl */ `
      attribute float lane;
      attribute vec4 shard;
      attribute vec3 rim;
      uniform vec3 uOpen;
      varying vec2 vPlace;
      varying vec3 vRim;
      varying vec3 vTint;
      varying float vLane, vOpen, vLevel, vBroken, vBack;
      ${LANE_LIGHT}
      ${HANG}
      float overshoot(float t) {
        t -= 1.0;
        return 1.0 + t * t * (2.4 * t + 1.4);
      }
      mat3 turn(vec3 axis, float angle) {
        float s = sin(angle), c = cos(angle), k = 1.0 - c;
        vec3 a = axis;
        return mat3(
          a.x * a.x * k + c, a.x * a.y * k + a.z * s, a.x * a.z * k - a.y * s,
          a.x * a.y * k - a.z * s, a.y * a.y * k + c, a.y * a.z * k + a.x * s,
          a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, a.z * a.z * k + c);
      }
      vec3 place() {
        int i = int(lane + 0.5);
        vLane = lane;
        vPlace = position.xy;
        vRim = rim;
        vTint = laneTint(i);
        vLevel = laneLevel(i);
        vOpen = uOpen[i];
        vBack = step(position.z, -0.1);
        vBroken = 0.0;
        vec3 p = position;
        #ifndef CALM
          // A line of light grows sideways, then the panel unrolls from it
          p.x *= smoothstep(0.0, 0.35, vOpen);
          p.y *= mix(0.012, 1.0, overshoot(clamp((vOpen - 0.3) / 0.45, 0.0, 1.0)));
          // The car breaks through a wrong word: the shards fly on ahead of it
          if (uMark[i] > 1.5 && uMark[i] < 2.5) {
            float t = max(0.0, uSince - 0.07 - 0.05 * shard.z);
            vBroken = t;
            vec3 middle = vec3(shard.xy, position.z);
            vec3 axis = normalize(vec3(shard.w - 0.5, shard.z - 0.5, 0.25));
            vec3 speed = vec3(
              shard.x * 2.6 + (shard.z - 0.5) * 6.0,
              shard.y * 3.0 + (shard.w - 0.25) * 6.0,
              -mix(9.0, 44.0, shard.w * shard.w));
            p = middle + turn(axis, t * mix(5.0, 16.0, shard.w)) * (p - middle) / (1.0 + 0.5 * t);
            p += speed * (1.0 - exp(-1.8 * t)) / 1.8 - vec3(0.0, 5.0 * t * t, 0.0);
          }
        #endif
        return hang(p, lane);
      }`,
    fragment: /* glsl */ `
      ${LANE_LIGHT}
      ${TOOLS}
      uniform sampler2D uWords, uDigits;
      varying vec2 vPlace;
      varying vec3 vRim;
      varying vec3 vTint;
      varying float vLane, vOpen, vLevel, vBroken, vBack;
      const vec2 HALF = vec2(${HALF_W.toFixed(3)}, ${HALF_H.toFixed(3)});

      /** Distance from the edge of the glass, negative inside; two corners are cut off. */
      float plate(vec2 p, vec2 size, float cut) {
        vec2 q = abs(p) - size;
        float slash = (abs(p.x + p.y) - size.x - size.y + cut) * 0.7071;
        return max(max(q.x, q.y), slash);
      }

      vec4 glow() {
        vec2 p = vPlace;
        float px = max(fwidth(p.x), fwidth(p.y));
        vec3 tint = vTint;
        vec3 light = vec3(0.0);
        float cover = 0.0;

        #ifdef CALM
          float shown = smoothstep(0.0, 1.0, vOpen);
        #else
          float shown = smoothstep(0.3, 0.5, vOpen);
          shown *= mix(step(0.45, hash(floor(uTime * 26.0) + vLane * 7.0)), 1.0, step(0.96, vOpen));
        #endif

        if (vBack > 0.5) {
          // Corner brackets a bit behind the glass
          float d = plate(p, HALF + 0.09, 0.42);
          float corner = step(1.3, abs(p.x)) * step(0.45, abs(p.y));
          light = tint * bar(d, 0.012, px) * mix(0.18, 1.5, corner) * shown * vLevel;
          return vec4(light * (1.0 - smoothstep(0.0, 0.2, vBroken)), 0.0);
        }

        float d = plate(p, HALF, 0.34);
        float inside = clamp(0.5 - d / px, 0.0, 1.0);
        vec2 uv = p / (2.0 * HALF) + 0.5;
        uv.y = (clamp(uv.y, 0.01, 0.99) + 2.0 - vLane) / 3.0;
        float word = inside * texture2D(uWords, uv, -0.7).r;
        float soft = inside * texture2D(uWords, uv, 3.6).r;
        if (!gl_FrontFacing) word = soft = 0.0;

        // Dark glass, so that white letters stand out before any sky
        cover = inside * mix(0.975, 0.82, uNight);
        light = cover * (vec3(0.006, 0.008, 0.02) + tint * 0.03);
        float low = clamp(0.5 - p.y / 1.7, 0.0, 1.0);
        light += inside * tint * (0.16 * low * low * low + 0.12 * soft);
        // Scan lines, up close only
        float fine = 1.0 - smoothstep(0.008, 0.03, px);
        light += inside * tint * 0.035 * fine * (0.5 + 0.5 * sin(6.2832 * (p.y * 24.0 + uTime * 1.2)));
        // Light creeps in from the frame and out into the air
        light += inside * tint * 0.42 * exp(d / 0.085);
        float air = 1.0 - smoothstep(0.1, 0.42, d);
        light += (1.0 - inside) * tint * 0.28 * exp(-d / 0.1) * air;
        // The frame, with a spark running around it
        float around = atan(p.y * 2.0, p.x) / 6.2832;
        float spark = pow(max(0.0, 1.0 - 4.0 * fract(around - uTime * 0.22)), 2.0);
        float heavy = step(0.2, p.y) * step(p.x, -0.6) + step(p.y, -0.2) * step(0.6, p.x);
        light += tint * bar(d + 0.035, 0.013 + 0.014 * min(heavy, 1.0), px) * (2.3 + 3.0 * spark);

        // The tab with the lane number, and as many dots
        vec2 q = p - vec2(-HALF.x, HALF.y);
        float tab = max(max(-q.x, q.x - 0.74 + q.y * 0.6), max(-q.y + 0.03, q.y - 0.36));
        float onTab = clamp(0.5 - tab / px, 0.0, 1.0);
        vec2 cell = clamp((q - vec2(0.1, 0.045)) / vec2(0.24, 0.3), 0.0, 1.0);
        float digit = texture2D(uDigits, vec2((cell.x + vLane + 1.0) / 10.0, cell.y), -0.5).r;
        if (!gl_FrontFacing) digit = 0.0;
        light = mix(light, mix(tint * 1.15, vec3(0.004, 0.006, 0.014), digit), onTab);
        cover = max(cover, onTab);
        for (float k = 0.0; k < 3.0; k++) {
          vec2 at = q - vec2(0.92 + k * 0.2 - (q.y - 0.12) * 0.6, 0.12);
          float on = clamp(0.5 - max(abs(at.x) - 0.062, abs(at.y) - 0.045) / px, 0.0, 1.0);
          light += tint * on * (k <= vLane + 0.5 ? 1.8 : 0.22);
        }

        // The answer flashes over the whole glass
        float hit = uSince * step(0.5, uMark[int(vLane + 0.5)]) * step(uMark[int(vLane + 0.5)], 2.5);
        float flash = hit > 0.0 ? exp(-hit * 9.0) : 0.0;
        #ifdef CALM
          flash *= 0.3;
        #endif
        light += inside * tint * (flash * 1.1 + (hit > 0.0 ? 0.12 : 0.0));

        light = mix(light, vec3(mix(1.3, 1.1, uNight)), word);
        cover = max(cover, word);

        if (vBroken > 0.0) {
          float edge = min(vRim.x, min(vRim.y, vRim.z));
          light += tint * (3.4 * (1.0 - smoothstep(0.0, 0.09, edge)) + 0.55) * inside;
          float gone = 1.0 - smoothstep(0.4, 0.95, vBroken);
          light *= gone;
          cover *= gone;
        }
        float level = shown * vLevel;
        return vec4(light * level, cover * shown * min(1.0, 0.72 + 0.28 * vLevel));
      }`,
  })
