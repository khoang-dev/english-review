import { BufferAttribute, BufferGeometry, DoubleSide, PlaneGeometry } from 'three'
import { LANES } from '../../../rounds'
import { LANE_LIGHT, TOOLS, laneUniforms, lightMaterial } from './light'
import type { GateState } from './light'
import { HANG } from './panels'
import { join, mark } from './shapes'
import { PANEL } from './words'

/** Half the width of the door that a curtain closes. */
const DOOR = 1.72

/** One sheet per lane; `position` is -1 to 1 across the door, 0 to 1 up, and the lane. */
export function createCurtainGeometry(): BufferGeometry {
  const COLUMNS = 8
  const ROWS = 6
  const place: number[] = []
  const index: number[] = []
  for (let lane = 0; lane < LANES; lane++) {
    const first = place.length / 3
    for (let j = 0; j <= ROWS; j++)
      for (let i = 0; i <= COLUMNS; i++) place.push((i / COLUMNS) * 2 - 1, j / ROWS, lane)
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLUMNS; i++) {
        const a = first + j * (COLUMNS + 1) + i
        const c = a + COLUMNS + 1
        index.push(a, a + 1, c, a + 1, c + 1, c)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(place), 3))
  geometry.setIndex(index)
  return geometry
}

/**
 * Curtains of light between the words and the road, for the car to drive through. While the words
 * float above the gantry the curtains fan out up to them, so one sees which lane is which word.
 */
export const createCurtainMaterial = (state: GateState, calm: boolean) =>
  lightMaterial({
    side: DoubleSide,
    haze: 0.6,
    uniforms: laneUniforms(state),
    defines: calm ? { CALM: '' } : {},
    vertex: /* glsl */ `
      uniform vec3 uOpen;
      varying vec2 vPlace;
      varying vec3 vTint;
      varying float vLane, vOpen, vLevel, vTall;
      ${LANE_LIGHT}
      ${HANG}
      vec3 place() {
        int i = int(position.z + 0.5);
        vLane = position.z;
        vTint = laneTint(i);
        vLevel = laneLevel(i);
        vOpen = uOpen[i];
        vec3 top = hang(vec3(position.x * ${(PANEL.width / 2 - 0.1).toFixed(3)}, ${(-PANEL.height / 2 - 0.02).toFixed(3)}, 0.0), vLane);
        vec3 foot = vec3((vLane - 1.0) * 3.9 + position.x * ${DOOR.toFixed(2)}, 0.02, 0.3);
        vPlace = vec2(position.x * ${DOOR.toFixed(2)}, position.y);
        vTall = top.y;
        return mix(foot, top, position.y);
      }`,
    fragment: /* glsl */ `
      ${LANE_LIGHT}
      ${TOOLS}
      varying vec2 vPlace;
      varying vec3 vTint;
      varying float vLane, vOpen, vLevel, vTall;
      const float DOOR = ${DOOR.toFixed(2)};

      vec4 glow() {
        float up = vPlace.y;
        float high = up * vTall;
        float px = fwidth(vPlace.x);

        // After the answer the strokes slide to both sides, like a real curtain
        float mark = uMark[int(vLane + 0.5)];
        float answered = step(0.5, mark) * step(mark, 2.5);
        float gap = answered * (DOOR - 0.24) * smoothstep(0.0, 0.17, uSince);
        float side = abs(vPlace.x);
        float squeeze = DOOR / (DOOR - gap);
        float x = max(side - gap, 0.0) * squeeze * sign(vPlace.x);
        float drawn = smoothstep(gap - 0.02, gap + 0.02, side + 0.01);

        // Strokes of different width, height and speed, with light falling down in them
        const float CELL = 0.1;
        float column = floor(x / CELL);
        float id = column + vLane * 71.0;
        float luck = hash(id), more = hash(id + 0.37);
        float across = (fract(x / CELL) - 0.5 - (luck - 0.5) * 0.5) * CELL / squeeze;
        float stroke = bar(across, mix(0.004, 0.017, more * more), px);
        float fall = fract(up * mix(0.5, 1.1, luck) + uTime * mix(0.35, 0.95, more) + luck * 7.0);
        float drop = pow(fall, 7.0);
        float reach = smoothstep(mix(0.1, 0.75, luck), 1.0, up);
        float shape = 0.1 + 0.75 * reach + 0.5 * exp(-high * 2.6);
        float light = stroke * (shape * mix(0.5, 1.3, more) + drop * 1.7);

        // Scan lines, and a brighter band that rises again and again
        float lines = 0.8 + 0.2 * sin(6.2832 * (high * 9.0 - uTime * 2.0));
        float band = exp(-abs(fract(up - uTime * 0.33 + vLane * 0.31) - 0.5) * 16.0);
        light = light * lines * (1.0 + 1.1 * band);

        // A thin veil of colour, stronger where the light comes from and where it lands
        float veil = 0.05 + 0.16 * smoothstep(0.45, 1.0, up) + 0.22 * exp(-high * 1.9) + 0.08 * band;
        // The posts of the door
        float post = bar(side - DOOR + 0.03, 0.014, px) + 0.35 * exp(-max(0.0, DOOR - side) * 9.0);
        light = (light * 1.25 + veil) * drawn + post * (0.75 + 0.9 * exp(-high * 1.6) + 0.5 * band);

        float hit = answered * uSince;
        light *= 1.0 + 1.6 * answered * exp(-hit * 8.0);

        #ifdef CALM
          float shown = vOpen;
        #else
          float shown = smoothstep(0.0, 0.12, vOpen * 1.15 - (1.0 - up));
        #endif
        float power = shown * vLevel;
        vec3 color = mix(vTint, vec3(1.0), 0.18 * stroke * drawn);
        float cover = min(0.6, light) * mix(0.42, 0.12, uNight) + 0.05 * drawn;
        return vec4(color * light * mix(1.25, 0.85, uNight), cover) * power;
      }`,
  })

/** Height of the light above a gate. */
const PILLAR = 78

export const createPillarGeometry = (): BufferGeometry =>
  join(
    Array.from({ length: LANES }, (_, lane) =>
      mark(new PlaneGeometry(2, 1, 1, 8).translate(0, 0.5, 0), 'lane', lane),
    ),
  )

/** Pillars of light over the lanes show the way to a gate that is still far; `uFar` 0 to 1. */
export const createPillarMaterial = (state: GateState, far: { value: number }) =>
  lightMaterial({
    side: DoubleSide,
    haze: 0.3,
    uniforms: { ...laneUniforms(state), uFar: far },
    vertex: /* glsl */ `
      attribute float lane;
      varying vec2 vUv;
      varying vec3 vTint;
      ${LANE_LIGHT}
      ${HANG}
      vec3 place() {
        vUv = uv;
        vTint = laneTint(int(lane + 0.5));
        vec3 foot = hang(vec3(0.0, 0.9, 0.0), lane);
        // They open a little towards the sky
        float high = position.y * ${PILLAR.toFixed(1)};
        return foot + vec3(position.x * (1.6 + high * 0.03) + (lane - 1.0) * high * 0.07, high, 0.0);
      }`,
    fragment: /* glsl */ `
      ${TOOLS}
      uniform float uFar;
      varying vec2 vUv;
      varying vec3 vTint;
      vec4 glow() {
        float across = 1.0 - abs(vUv.x - 0.5) * 2.0;
        float light = across * across * pow(1.0 - vUv.y, 1.5);
        light *= 0.85 + 0.15 * sin(vUv.y * 40.0 - uTime * 5.0);
        light *= uFar;
        return vec4(vTint * light * mix(1.7, 0.45, uNight), min(0.8, light * mix(1.3, 0.05, uNight)));
      }`,
  })
