import { HalfFloatType, Vector3, WebGLRenderTarget } from 'three'
import type { Painter } from './pass'
import { passMaterial } from './pass'

/**
 * The colours of the picture: film curve and grading. They are worked out for a table of 32 x 32 x
 * 32 colours, and again whenever the time of day has moved on. The screen only looks them up, so a
 * phone gets the same careful colours as a big computer.
 */

type Rgb = readonly [number, number, number]

interface Look {
  /** Time of day this look belongs to; those in between are mixed. */
  day: number
  exposure: number
  /** Around middle grey; 1 leaves it as it is. */
  contrast: number
  saturation: number
  /** Tints of the dark and the light parts. */
  dark: Rgb
  light: Rgb
  /** What is left of the light in the deepest black. */
  black: Rgb
}

const LOOKS: readonly Look[] = [
  {
    // Golden hour: honey in the light, teal in the shade
    day: 0,
    exposure: 1,
    contrast: 1.07,
    saturation: 1.08,
    dark: [0.86, 1.02, 1.12],
    light: [1.04, 1, 0.93],
    black: [0.0008, 0.0014, 0.002],
  },
  {
    // Sunset: redder light, bluer shade
    day: 0.33,
    exposure: 1,
    contrast: 1.08,
    saturation: 1.06,
    dark: [0.88, 0.97, 1.2],
    light: [1.05, 0.99, 0.94],
    black: [0.001, 0.0012, 0.0024],
  },
  {
    // Dusk: rose and violet
    day: 0.62,
    exposure: 1.04,
    contrast: 1.04,
    saturation: 1.1,
    dark: [0.94, 0.9, 1.28],
    light: [1.07, 0.95, 1.04],
    black: [0.0014, 0.0012, 0.0032],
  },
  {
    // Night: cool shade, clean and vivid neon
    day: 1,
    exposure: 1.05,
    contrast: 1.03,
    saturation: 1.12,
    dark: [0.84, 0.97, 1.3],
    light: [1.02, 0.98, 1.02],
    black: [0.0012, 0.0016, 0.0036],
  },
]

const SIZE = 32
/** The table is finer in the dark; this is the brightest light it knows. */
const BRIGHTEST = 24
const FINENESS = 128
const STOPS = Math.log2(1 + BRIGHTEST * FINENESS)

const DEVELOP = /* glsl */ `
in vec2 vUv;
out vec4 outColor;
uniform vec3 uTone;
uniform vec3 uDark;
uniform vec3 uLight;
uniform vec3 uBlack;

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

// The ACES film curve, with a little more light in the deep shadows
vec3 film(vec3 x) {
  vec3 v = x / 0.6;
  vec3 y = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
  return max(y, 0.0) + 0.22 * x * exp(-28.0 * x);
}

vec3 develop(vec3 color) {
  color *= uTone.x;
  float light = max(dot(color, LUMA), 1e-5);
  float stops = log2(light / 0.18);
  vec3 tint = mix(uDark, uLight, smoothstep(-5.0, 2.5, stops));
  color *= tint / dot(tint, LUMA) * exp2(stops * (uTone.y - 1.0));

  // Very bright light spills into the other colours of the film and turns white
  color = mix(color, vec3(dot(color, vec3(1.0 / 3.0))), 0.03);
  // The curve on each colour alone turns orange into yellow and neon into white. The curve on the
  // brightest one keeps the hue but looks flat. Half of each has both: life and true colours.
  float peak = max(color.r, max(color.g, color.b));
  vec3 even = color * film(vec3(peak)) / max(peak, 1e-5);
  color = mix(film(color), even, 0.6 - 0.45 * smoothstep(4.0, 20.0, peak));

  float grey = dot(color, LUMA);
  color = max(mix(vec3(grey), color, uTone.z), 0.0);
  // Too colourful for a screen: rather paler than another hue
  float over = max(color.r, max(color.g, color.b));
  if (over > 1.0) color = grey + (color - grey) * (1.0 - grey) / (over - grey);
  return uBlack + color * (1.0 - uBlack);
}

void main() {
  // Red runs along each square, green upwards, and blue from square to square
  vec2 place = floor(vUv * vec2(${SIZE * SIZE}.0, ${SIZE}.0));
  vec3 cell = vec3(mod(place.x, ${SIZE}.0), place.y, floor(place.x / ${SIZE}.0)) / ${SIZE - 1}.0;
  vec3 color = develop((exp2(cell * ${STOPS.toFixed(5)}) - 1.0) / ${FINENESS}.0);
  vec3 curved = 1.055 * pow(color, vec3(1.0 / 2.4)) - 0.055;
  outColor = vec4(mix(curved, color * 12.92, step(color, vec3(0.0031308))), 1.0);
}`

/** Shader code: `grade(color)` turns light into what the screen shows, ready for output. */
export const GRADE = /* glsl */ `
uniform sampler2D uGrade;
vec3 grade(vec3 color) {
  vec3 at = log2(1.0 + color * ${FINENESS}.0) * ${((SIZE - 1) / STOPS).toFixed(6)};
  at = clamp(at, 0.0, ${SIZE - 1}.0);
  float square = min(floor(at.b), ${SIZE - 2}.0);
  vec2 uv = (vec2(square * ${SIZE}.0 + at.r, at.g) + 0.5) / vec2(${SIZE * SIZE}.0, ${SIZE}.0);
  vec3 below = texture(uGrade, uv).rgb;
  return mix(below, texture(uGrade, uv + vec2(${1 / SIZE}, 0.0)).rgb, at.b - square);
}`

export function createGrade(painter: Painter) {
  const table = new WebGLRenderTarget(SIZE * SIZE, SIZE, {
    type: HalfFloatType,
    depthBuffer: false,
  })
  const uTone = { value: new Vector3() }
  const uDark = { value: new Vector3() }
  const uLight = { value: new Vector3() }
  const uBlack = { value: new Vector3() }
  const material = passMaterial('PostGrade', { uTone, uDark, uLight, uBlack }, DEVELOP)
  let drawn = -1

  function mix(out: Vector3, a: Rgb, b: Rgb, share: number) {
    out.set(
      a[0] + (b[0] - a[0]) * share,
      a[1] + (b[1] - a[1]) * share,
      a[2] + (b[2] - a[2]) * share,
    )
  }

  return {
    texture: table.texture,
    update(day: number) {
      if (Math.abs(day - drawn) < 0.004) return
      drawn = day
      let next = 1
      while (next < LOOKS.length - 1 && LOOKS[next]!.day < day) next++
      const a = LOOKS[next - 1]!
      const b = LOOKS[next]!
      const share = Math.min(1, Math.max(0, (day - a.day) / (b.day - a.day)))
      uTone.value.set(
        a.exposure + (b.exposure - a.exposure) * share,
        a.contrast + (b.contrast - a.contrast) * share,
        a.saturation + (b.saturation - a.saturation) * share,
      )
      mix(uDark.value, a.dark, b.dark, share)
      mix(uLight.value, a.light, b.light, share)
      mix(uBlack.value, a.black, b.black, share)
      painter.draw(material, table)
    },
    dispose() {
      table.dispose()
      material.dispose()
    },
  }
}
