import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import type { Matrix4 } from 'three'
import { LANE_WIDTH, pointAt } from '../../track'
import { LANE_LIGHT, TOOLS, laneUniforms, lightMaterial } from './light'
import type { GateState } from './light'

/** The light on the road begins this far before a gate and ends this far behind it. */
const BEFORE = 66
const AFTER = 120
const HALF = LANE_WIDTH * 1.5

/** A strip of the road around distance `s`; `inverse` leads from the world to the gate. */
export function createCarpetGeometry(s: number, inverse: Matrix4): BufferGeometry {
  const STEP = 3
  const COLUMNS = 6
  const place: number[] = []
  const road: number[] = []
  const index: number[] = []
  const point = new Vector3()
  const rows = (BEFORE + AFTER) / STEP
  for (let j = 0; j <= rows; j++) {
    const ahead = -BEFORE + j * STEP
    for (let i = 0; i <= COLUMNS; i++) {
      const x = ((i / COLUMNS) * 2 - 1) * HALF
      place.push(
        ...pointAt(s + ahead, x, 0.045, point)
          .applyMatrix4(inverse)
          .toArray(),
      )
      road.push(x, ahead)
      if (i === COLUMNS || j === rows) continue
      const a = j * (COLUMNS + 1) + i
      const c = a + COLUMNS + 1
      index.push(a, a + 1, c, a + 1, c + 1, c)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(place), 3))
  geometry.setAttribute('road', new BufferAttribute(new Float32Array(road), 2))
  geometry.setIndex(index)
  return geometry
}

/**
 * Light on the asphalt: arrows that lead into the lanes, the glow of the curtains, and after the
 * answer a wave that runs on in front of the car.
 */
export function createCarpetMaterial(state: GateState, calm: boolean) {
  const material = lightMaterial({
    haze: 0.8,
    uniforms: laneUniforms(state),
    defines: calm ? { CALM: '' } : {},
    vertex: /* glsl */ `
      attribute vec2 road;
      varying vec2 vRoad;
      vec3 place() {
        vRoad = road;
        return position;
      }`,
    fragment: /* glsl */ `
      ${LANE_LIGHT}
      ${TOOLS}
      uniform vec3 uOpen;
      varying vec2 vRoad;
      vec4 glow() {
        float ahead = vRoad.y;
        float wide = fwidth(vRoad.x), far = fwidth(ahead);
        float place = clamp((vRoad.x + ${HALF.toFixed(2)}) / 3.9, 0.0, 2.999);
        float lane = floor(place);
        int i = int(lane);
        float x = (place - lane - 0.5) * 3.9;
        float side = abs(x);
        float mark = uMark[i];
        vec3 tint = laneTint(i);
        float level = laneLevel(i);
        float light = 0.0;

        // Arrows: one in a row for lane 1, two for lane 2, three for lane 3
        float line = ahead + side * 0.9;
        float group = mod(line, 12.0);
        float px = far + wide * 0.9;
        float arrow = 0.0;
        for (float k = 0.0; k < 3.0; k++) {
          if (k <= lane) arrow += bar(group - 6.0 + (k - lane * 0.5) * -1.7, 0.42, px);
        }
        arrow *= clamp((1.28 - side) / wide, 0.0, 1.0);
        float run = pow(0.5 + 0.5 * cos(6.2832 * (ahead / 36.0 - uTime * 1.5)), 3.0);
        #ifdef CALM
          run = 0.5;
        #endif
        float come = smoothstep(-64.0, -40.0, ahead) * (1.0 - smoothstep(-6.0, -2.0, ahead));
        light += arrow * come * (0.3 + 0.9 * run);

        // Thin lines at both sides, closer to the gate brighter
        float edge = bar(side - 1.74, 0.03, wide);
        light += edge * smoothstep(-64.0, -4.0, ahead) * (1.0 - smoothstep(0.0, 3.0, ahead)) * 0.9;

        // Where the curtain lands, and its smeared reflection towards the driver
        float streak = 0.45 + 0.55 * noise(vec2(x * 7.0 + lane * 31.0, 0.0));
        float pool = exp(-abs(ahead) * 1.4) * 0.9;
        pool += (ahead < 0.0 ? exp(ahead * 0.16) : exp(-ahead * 0.5)) * 0.34 * streak;
        light += pool * (1.0 - smoothstep(1.35, 1.95, side));

        // The rough asphalt catches the light grain by grain
        float grain = mix(0.55 + 0.9 * noise(vRoad * 21.0), 1.0, smoothstep(0.02, 0.09, far));
        light *= grain * uOpen[i];

        // After the answer the light runs on ahead of the car
        if (mark > 0.5 && mark < 2.5) {
          bool good = mark < 1.5;
          float front = uSince * (good ? 230.0 : 120.0);
          float ends = good ? 112.0 : 52.0;
          float lit = (1.0 - smoothstep(front - 9.0, front, ahead)) * step(0.0, ahead);
          lit *= 1.0 - smoothstep(ends * 0.7, ends, ahead);
          lit *= 1.0 - smoothstep(good ? 0.9 : 0.45, good ? 1.7 : 1.0, uSince);
          float trail;
          if (good) {
            float next = mod(line - uTime * 40.0, 8.0) - 4.0;
            trail = bar(next, 0.8, px) * 1.2 + 0.1 + bar(side - 1.74, 0.05, wide) * 1.4;
          } else {
            float broken = step(0.35, hash(vec2(floor(ahead * 0.7), floor(uTime * 24.0))));
            trail = (bar(mod(ahead + x * 1.2, 4.0) - 2.0, 0.7, px) * 0.9 + 0.12) * broken;
          }
          light += trail * lit * (1.0 - smoothstep(1.7, 1.9, side)) + lit * 1.6 * exp(-abs(ahead - front) * 0.3);
        }
        light *= level;
        float cover = min(0.55, light) * mix(0.5, 0.15, uNight);
        return vec4(tint * light * mix(1.05, 0.7, uNight), cover);
      }`,
  })
  // It lies on the road: keep it from flickering through it
  material.polygonOffset = true
  material.polygonOffsetFactor = -2
  material.polygonOffsetUnits = -4
  return material
}
