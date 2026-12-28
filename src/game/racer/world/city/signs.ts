import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from 'three'
import type { IUniform } from 'three'
import { cellOf, SHEETS } from './neon'
import type { Picture } from './neon'
import { AIR, cityMaterial, FOG } from './paint'
import type { Place } from './place'

/** The colours of one sign: first and second tube, and the lit board behind them. */
export type Colors = readonly [first: string, second: string, board: string]

export const BLINK = { steady: 0, broken: 1, pulse: 2, chase: 3 } as const

/** Moving pictures on the big screens, see `screen` in the shader. */
export const SCREENS = { sunset: 0, bars: 1, arrows: 2, picture: 3, waves: 4 } as const
export type Screen = keyof typeof SCREENS

const SIZES = { position: 3, uv: 2, mood: 4, first: 3, second: 3, board: 3, area: 2 }
type Name = keyof typeof SIZES

/** Collects neon signs, lit boards and screens into one geometry. */
export class Signs {
  private readonly values = Object.fromEntries(
    Object.keys(SIZES).map((name) => [name, [] as number[]]),
  ) as Record<Name, number[]>
  private readonly index: number[] = []
  private readonly tint = new Color()

  get empty() {
    return this.index.length === 0
  }

  private quad(
    { origin, x: right, y: up, z: out }: Place,
    [x, y, z, w, h]: readonly number[] & { length: 5 },
    [left, top, wide, high]: readonly [number, number, number, number],
    colors: Colors,
    mood: readonly [kind: number, power: number, blink: number, phase: number],
  ) {
    const v = this.values
    const first = v.position.length / 3
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const) {
      const px = x! + i * w!
      const py = y! + j * h!
      v.position.push(
        origin.x + right.x * px + up.x * py + out.x * z!,
        origin.y + right.y * px + up.y * py + out.y * z!,
        origin.z + right.z * px + up.z * py + out.z * z!,
      )
      v.uv.push(left + wide * i, 1 - top - high * (1 - j))
      v.mood.push(...mood)
      this.tint.set(colors[0]).toArray(v.first, v.first.length)
      this.tint.set(colors[1]).toArray(v.second, v.second.length)
      this.tint.set(colors[2]).toArray(v.board, v.board.length)
      v.area.push(w!, h!)
    }
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }

  /** A sign facing the front of `place`: `x` and `y` are its lower left corner, `z` in front. */
  add(
    place: Place,
    [x, y, z, w, h]: readonly [x: number, y: number, z: number, w: number, h: number],
    picture: Picture,
    colors: Colors,
    { power = 1, blink = 'steady' as keyof typeof BLINK, phase = 0 } = {},
  ) {
    this.quad(place, [x, y, z, w, h], cellOf(picture), colors, [
      SHEETS[picture.sheet],
      power,
      BLINK[blink],
      phase,
    ])
  }

  /** A screen of many lamps; `picture` is the drawing on it where the pattern has one. */
  screen(
    place: Place,
    [x, y, z, w, h]: readonly [x: number, y: number, z: number, w: number, h: number],
    screen: Screen,
    picture: Picture,
    colors: Colors,
    { power = 1, phase = 0 } = {},
  ) {
    const mood = [3 + SCREENS[screen], power, 0, phase] as const
    this.quad(place, [x, y, z, w, h], cellOf(picture), colors, mood)
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry()
    for (const name of Object.keys(SIZES) as Name[])
      geometry.setAttribute(
        name,
        new BufferAttribute(new Float32Array(this.values[name]), SIZES[name]),
      )
    geometry.setIndex(this.index)
    return geometry
  }
}

const VERTEX = /* glsl */ `
  attribute vec4 mood;
  attribute vec3 first, second, board;
  attribute vec2 area;
  flat varying vec4 vMood;
  flat varying vec3 vFirst, vSecond, vBoard;
  flat varying vec2 vArea;
  varying vec2 vUv, vAt;
  #include <fog_pars_vertex>
  void main() {
    vMood = mood;
    vFirst = first;
    vSecond = second;
    vBoard = board;
    vArea = area;
    vUv = uv;
    // The four corners of each sign follow each other
    int corner = gl_VertexID % 4;
    vAt = vec2(float(corner == 1 || corner == 2), float(corner > 1));
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAGMENT = /* glsl */ `
  flat varying vec4 vMood;
  flat varying vec3 vFirst, vSecond, vBoard;
  flat varying vec2 vArea;
  varying vec2 vUv, vAt;
  uniform sampler2D uTall, uWide, uDrawings;
  uniform float uCalm;
  #include <fog_pars_fragment>
  ${AIR}

  /** Weak light has the colour of the gas, the middle of the tube is nearly white. */
  vec3 tube(float amount, vec3 color) {
    float core = smoothstep(0.62, 0.95, amount);
    return color * (amount * 0.7 + amount * amount * 2.6) + (vec3(0.9) + color * 0.6) * core * 1.5;
  }

  vec3 screen(float kind, vec2 p, vec2 area, float time) {
    vec2 at = p / area;
    if (kind < 0.5) {
      // A striped sun that goes down behind a grid
      vec2 sun = (p - area * vec2(0.5, 0.56)) / min(area.x, area.y) * 2.6;
      vec3 sky = mix(vBoard * 1.3, vec3(0.02, 0.0, 0.08), smoothstep(0.3, 1.0, at.y));
      float disc = smoothstep(1.02, 0.98, length(sun));
      float stripes = step(fract(sun.y * 4.0 + time * 0.25), 0.72 + 0.4 * sun.y);
      sky = mix(sky, mix(vFirst, vSecond, 0.5 + 0.5 * sun.y) * 1.7, disc * stripes);
      if (at.y < 0.34) {
        float deep = 0.34 / max(0.34 - at.y, 0.01);
        vec2 grid = abs(fract(vec2((at.x - 0.5) * deep * 6.0, deep * 1.4 + time)) - 0.5);
        float line = smoothstep(0.42, 0.5, max(grid.x, grid.y));
        sky = mix(vec3(0.03, 0.0, 0.1), vFirst * 1.8, line);
      }
      return sky;
    }
    if (kind < 1.5) {
      float column = floor(at.x * 14.0);
      float level = 0.5 + 0.28 * sin(time * 3.1 + column * 1.7) + 0.2 * sin(time * 4.7 + column * 0.9);
      float cell = step(0.14, fract(at.x * 14.0)) * step(0.2, fract(at.y * 24.0));
      return mix(vBoard * 0.12, mix(vFirst, vSecond, at.y) * 1.2, cell * step(at.y, level));
    }
    if (kind < 2.5) {
      float v = at.y * area.y / area.x * 2.0 - abs(at.x - 0.5) * 1.6 - time * 0.8;
      float arrow = smoothstep(0.02, 0.06, fract(v)) * smoothstep(0.56, 0.5, fract(v));
      return mix(vBoard * 0.18, mix(vFirst, vSecond, 0.5 + 0.5 * sin(floor(v) * 2.4)) * 1.8, arrow);
    }
    if (kind < 3.5) {
      float beat = 1.0 + 0.05 * sin(time * 3.0);
      vec2 local = (p - area * 0.5) / min(area.x, area.y) / beat * 1.05 + 0.5;
      vec3 back = mix(vBoard, vSecond * 0.35, 0.5 + 0.5 * sin(at.y * 5.0 + at.x * 3.0 - time));
      float rays = smoothstep(0.45, 0.55, abs(fract(atan(local.y - 0.5, local.x - 0.5) * 2.228 + time * 0.12) - 0.5) * 2.0);
      back *= 0.35 + 0.5 * rays;
      vec2 inside = step(0.0, local) * step(local, vec2(1.0));
      vec4 ink = texture2D(uDrawings, floor(vUv * 4.0 - 1e-4) * 0.25 + clamp(local, 0.01, 0.99) * 0.25);
      float shape = inside.x * inside.y;
      return back + (tube(ink.r, vFirst) + tube(ink.g, vSecond)) * shape * 0.8;
    }
    float wave = sin(at.x * 5.0 + time) + sin(at.y * 7.0 - time * 1.3 + at.x * 3.0);
    vec3 flow = mix(vFirst, vSecond, 0.5 + 0.5 * sin(wave * 2.0 + time * 0.5));
    return mix(flow * 1.3, vBoard * 0.4, smoothstep(0.25, 0.75, abs(fract(wave * 1.2) - 0.5) * 2.0));
  }

  void main() {
    float kind = vMood.x, blink = vMood.z, phase = vMood.w;
    float time = uTime * (1.0 - 0.7 * uCalm) + phase * 7.0;
    vec4 ink = vec4(0.0);
    vec3 color;
    if (kind > 2.5) {
      vec2 p = vAt * vArea;
      vec2 wide = fwidth(p);
      // Every lamp of the screen has one colour; from far away they melt together
      vec2 lamp = vec2(0.16);
      float near = 1.0 - smoothstep(0.03, 0.09, max(wide.x, wide.y));
      vec2 spot = mix(p, (floor(p / lamp) + 0.5) * lamp, step(0.01, near));
      color = screen(kind - 3.0, spot, vArea, time);
      vec2 grain = abs(fract(p / lamp) - 0.5);
      color *= mix(1.0, 1.35 * smoothstep(0.5, 0.36, max(grain.x, grain.y)), near);
      color *= 0.92;
    } else {
      if (kind < 0.5) ink = texture2D(uTall, vUv);
      else if (kind < 1.5) ink = texture2D(uWide, vUv);
      else ink = texture2D(uDrawings, vUv);
      ink.rgb = pow(ink.rgb, vec3(1.25));
      float on = 1.0, run = 1.0;
      if (blink > 2.5) run = 0.35 + 0.9 * step(0.5, fract((vUv.x + vUv.y) * 21.0 - time * 1.5));
      else if (blink > 1.5) on = 0.72 + 0.28 * sin(time * 2.2);
      else if (blink > 0.5)
        on = 1.0 - 0.75 * (1.0 - uCalm) * step(0.82, fract(sin(floor(time * 9.0) * 12.99) * 43758.5)) * step(0.6, fract(time * 0.23));
      color = tube(ink.r, vFirst) * on + tube(ink.g, vSecond) * run;
      color += vBoard * ink.b * 1.25;
    }
    color *= vMood.y * uNight;
    #ifndef OPEN_AIR
      color += nightAir(vec3(0.0)) * 0.05;
    #endif
    gl_FragColor = vec4(color, 1.0);
    #ifdef OPEN_AIR
      float seen = 1.0;
      #ifdef USE_FOG
        seen = exp(-fogDensity * fogDensity * vFogDepth * vFogDepth * 0.6);
      #endif
      gl_FragColor = vec4(color * seen, 0.55 * seen);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    #else
      ${FOG}
    #endif
  }
`

/** `open` signs are tubes on a dark pane of glass, through which the town still shows. */
export function createSignMaterial(
  sheets: Record<'uTall' | 'uWide' | 'uDrawings', IUniform>,
  calm: boolean,
  open = false,
) {
  return cityMaterial(
    { ...sheets, uCalm: { value: calm ? 1 : 0 } },
    {
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: DoubleSide,
      ...(open && {
        defines: { OPEN_AIR: '' },
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      }),
    },
  )
}
