import { MeshStandardMaterial, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { LANES } from '../../../rounds'
import { softBox } from '../../kit/geometry'
import { laneX } from '../../track'
import { LANE_LIGHT, TOOLS, laneUniforms, lightMaterial } from './light'
import type { GateState } from './light'
import { along, arch, join, mark, rod, tint } from './shapes'
import type { Station } from './shapes'

/**
 * The gantry of a word gate: a slim blade that rises beside the road, bends over it and carries a
 * rail with one projector per lane. All of it stays under 6.3 m, so it fits into the tunnel.
 */

const FOOT = 8.45
const TOP = 6.05
/** Front and back edge of the blade. */
const NOSE = 0.72
const TAIL = -0.78

const WHITE = '#dfe3ea'
const GRAPHITE = '#23262e'
const DARK = '#0c0d11'

const RAIL_Y = 5.27
const RAIL_Z = 0.02
/** Under the projectors hang the words. */
export const LENS = { y: 4.93, z: 0.44, half: 1.7 } as const

/** Thicker at the feet, like something that grows out of the ground. */
const weight = ({ t }: Station) => 1 + 0.55 * Math.abs(t * 2 - 1) ** 6

function structure(): BufferGeometry {
  const stations = arch(FOOT, TOP, 4.2, 168)
  const parts: BufferGeometry[] = []

  // The dark core; the white panels on it leave narrow gaps
  const core = (station: Station): [number, number][] => {
    const w = weight(station)
    return [
      [-0.05, NOSE - 0.1],
      [-0.055, TAIL + 0.06],
      [0.04 * w, TAIL + 0.05],
      [0.15 * w, 0.2],
      [0, NOSE - 0.07],
      [-0.05, NOSE - 0.1],
    ]
  }
  parts.push(
    tint(
      along(stations, (s) => [...core(s)].reverse()),
      GRAPHITE,
    ),
  )

  const PANELS = 14
  for (let i = 0; i < PANELS; i++) {
    const size = (stations.length - 1) / PANELS
    const own = stations
      .slice(Math.round(i * size), Math.round((i + 1) * size) + 1)
      .map((station) => ({ ...station }))
    // Pull both ends in by a centimetre
    for (const [end, inner] of [
      [own[0]!, own[1]!],
      [own.at(-1)!, own.at(-2)!],
    ] as const) {
      const f = 0.016 / Math.hypot(inner.x - end.x, inner.y - end.y)
      end.x += (inner.x - end.x) * f
      end.y += (inner.y - end.y) * f
    }
    parts.push(
      tint(
        along(own, (s) => {
          const w = weight(s)
          return [
            [0.045 * w, TAIL],
            [0.1 * w, TAIL + 0.35],
            [0.165 * w, -0.05],
            [0.185 * w, 0.2],
            [0.17 * w, 0.42],
            [0.115 * w, 0.6],
            [0.03 * w, NOSE],
          ]
        }),
        WHITE,
      ),
      // The nose, bent inwards
      tint(
        along(own, (s) => [
          [0.03 * weight(s), NOSE],
          [-0.025, NOSE - 0.015],
          [-0.07, NOSE - 0.1],
        ]),
        i === 0 || i === PANELS - 1 ? GRAPHITE : WHITE,
      ),
    )
  }

  // Feet
  for (const side of [-1, 1]) {
    parts.push(
      tint(softBox(0.62, 1.0, 1.95, 0.12, 3).translate(side * (FOOT + 0.06), 0.02, -0.03), DARK),
      tint(softBox(0.42, 0.7, 1.72, 0.1, 3).translate(side * (FOOT + 0.03), 0.42, -0.03), GRAPHITE),
    )
  }

  // The rail, slightly arched, and the struts that hold it
  const end = 7.02
  const railY = (x: number) => RAIL_Y + 0.13 * (1 - (x / end) ** 2)
  const rail: Station[] = Array.from({ length: 41 }, (_, i) => {
    const x = -end + (2 * end * i) / 40
    return { x, y: railY(x), nx: 0, ny: 1, t: i / 40 }
  })
  parts.push(
    tint(
      along(rail, () =>
        [
          [-0.06, RAIL_Z + 0.02],
          [-0.03, RAIL_Z + 0.13],
          [0.05, RAIL_Z + 0.13],
          [0.09, RAIL_Z],
          [0.05, RAIL_Z - 0.13],
          [-0.03, RAIL_Z - 0.13],
          [-0.06, RAIL_Z - 0.02],
        ]
          .map(([out, z]) => [out!, z!] as const)
          .reverse(),
      ),
      GRAPHITE,
    ),
  )
  const soffit = (x: number) => TOP * (1 - Math.abs(x / FOOT) ** 4.2) ** (1 / 4.2) - 0.05
  for (let i = -5; i <= 5; i++) {
    const x = i * 1.17
    const top = x + (i % 2 ? 0.42 : -0.42)
    for (const z of [0.34, -0.4]) {
      parts.push(
        tint(
          rod(new Vector3(x, railY(x) + 0.04, RAIL_Z), new Vector3(top, soffit(top), z), 0.022, 5),
          GRAPHITE,
        ),
      )
    }
  }

  // One projector per lane
  for (let lane = 0; lane < LANES; lane++) {
    const x = laneX(lane)
    parts.push(tint(softBox(3.56, 0.13, 0.2, 0.05, 2).translate(x, LENS.y + 0.055, LENS.z), DARK))
    for (const dx of [-1.1, 0, 1.1]) {
      parts.push(
        tint(
          rod(
            new Vector3(x + dx, LENS.y + 0.08, LENS.z),
            new Vector3(x + dx, railY(x + dx), RAIL_Z),
            0.035,
            6,
          ),
          GRAPHITE,
        ),
      )
    }
  }
  return join(parts)
}

/** Everything on the gantry that shines. `kind` tells the shader what it is. */
function strips(): BufferGeometry {
  const stations = arch(FOOT, TOP, 4.2, 168)
  const parts = [
    // 0: the line along the nose
    mark(
      along(stations.slice(4, -4), () => [
        [-0.052, NOSE - 0.052],
        [-0.004, NOSE + 0.012],
      ]),
      'kind',
      0,
    ),
    // 1: the band on the underside, over the heads of the drivers
    mark(
      along(stations.slice(14, -14), () => [
        [-0.075, 0.27],
        [-0.075, -0.32],
      ]),
      'kind',
      1,
    ),
    // 2: the line along the tail, seen from behind
    mark(
      along(stations.slice(10, -10), (s) => [
        [0.05 * weight(s), TAIL - 0.004],
        [0.0, TAIL + 0.035],
      ]),
      'kind',
      2,
    ),
  ]
  for (let lane = 0; lane < LANES; lane++) {
    const lens: Station[] = [-1, 0, 1].map((side) => ({
      x: laneX(lane) + side * LENS.half,
      y: LENS.y - 0.012,
      nx: 0,
      ny: 1,
      t: (side + 1) / 2,
    }))
    // 3: the lens of the projector
    parts.push(
      mark(
        along(lens, () => [
          [0.045, LENS.z + 0.105],
          [-0.005, LENS.z + 0.09],
          [-0.005, LENS.z - 0.03],
        ]),
        'kind',
        3,
      ),
    )
  }
  return join(parts)
}

export const createGantryGeometry = () => ({ structure: structure(), strips: strips() })

export const createGantryMaterial = () =>
  new MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.3 })

export const createStripMaterial = (state: GateState) =>
  lightMaterial({
    solid: true,
    haze: 0.5,
    uniforms: laneUniforms(state),
    vertex: /* glsl */ `
      attribute float kind;
      varying float vKind;
      varying vec3 vSpot;
      varying vec2 vUv;
      vec3 place() {
        vKind = kind;
        vSpot = position;
        vUv = uv;
        return position;
      }`,
    fragment: /* glsl */ `
      ${LANE_LIGHT}
      ${TOOLS}
      uniform vec3 uOpen;
      varying float vKind;
      varying vec3 vSpot;
      varying vec2 vUv;
      vec4 glow() {
        // Every lane lights its part of the gantry; the colours melt into each other
        float at = clamp((vSpot.x + 3.9) / 3.9, 0.0, 2.0);
        vec3 weights = vec3(max(0.0, 1.0 - at), 1.0 - abs(at - 1.0), max(0.0, at - 1.0));
        weights = smoothstep(vec3(0.15), vec3(0.85), weights);
        vec3 light = vec3(0.0);
        for (int i = 0; i < 3; i++) light += laneTint(i) * laneLevel(i) * weights[i];
        light /= dot(weights, vec3(1.0));
        float awake = max(uOpen.x, max(uOpen.y, uOpen.z));
        float power = 2.4;
        if (vKind < 0.5) {
          // Pulses climb up the legs and meet in the middle
          float from = abs(vUv.x - 0.5) * 2.0;
          float wave = pow(0.5 + 0.5 * cos(6.2832 * (from * 2.0 + uTime * 0.9)), 6.0);
          power = mix(0.9, 2.2, awake) + 2.6 * wave;
          light = mix(light, vec3(1.0), 0.12 + 0.3 * wave);
        } else if (vKind < 1.5) {
          float px = fwidth(vUv.x * 60.0);
          float cell = fract(vUv.x * 60.0) - 0.5;
          float from = abs(vUv.x - 0.5) * 2.0;
          float run = 0.35 + 0.65 * pow(0.5 + 0.5 * cos(6.2832 * (from * 3.0 + uTime * 1.4)), 3.0);
          power = 0.06 + bar(cell, 0.3, px) * run * mix(0.4, 1.7, awake);
        } else if (vKind < 2.5) {
          power = 1.4;
        } else {
          power = mix(0.8, 3.0, awake);
          light = mix(light, vec3(1.0), 0.25);
        }
        return vec4(light * power, 1.0);
      }`,
  })
