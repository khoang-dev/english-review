import {
  AddEquation,
  CustomBlending,
  HalfFloatType,
  OneFactor,
  SrcAlphaFactor,
  Vector2,
  WebGLRenderTarget,
} from 'three'
import type { Texture } from 'three'
import type { Painter } from './pass'
import { CLEAN, passMaterial } from './pass'

/**
 * Glow around everything brighter than white. The bright parts are made smaller and smaller, then
 * added up again from the smallest to the largest: wide, soft light for the price of a few small
 * pictures. Their size in dots is the same on every screen, so the glow looks the same as well.
 */

/** Dots of the first small picture, if it were square. */
const BASE = 300
/** How much of the glow comes from each step, from tight to wide. */
const WEIGHTS = [0.24, 0.2, 0.18, 0.16, 0.13, 0.09]

/** First step: the bright parts, and the whole picture for the wet road to mirror. */
const FIRST = /* glsl */ `
in vec2 vUv;
layout(location = 0) out vec4 outBright;
layout(location = 1) out vec4 outWhole;
uniform sampler2D uMap;
uniform vec2 uDot;
${CLEAN}

void main() {
  vec4 bright = vec4(0.0);
  vec4 whole = vec4(0.0);
  for (int y = 0; y < TAPS; y++) for (int x = 0; x < TAPS; x++) {
    vec2 at = (vec2(x, y) * 2.0 + 1.0) / float(TAPS) - 1.0;
    vec2 near = 1.0 - abs(at);
    float weight = near.x * near.y;
    vec3 color = clean(texture(uMap, vUv + at * uDot).rgb, 12.0);
    whole += vec4(color, 1.0) * weight;
    float peak = max(color.r, max(color.g, color.b));
    // Single sparks count less, or they would flicker
    weight /= 1.0 + 0.2 * peak;
    float knee = clamp(peak - 0.5, 0.0, 0.8);
    float over = max(knee * knee / 1.6, peak - 0.9);
    bright += vec4(color * over / max(peak, 1e-4), 1.0) * weight;
  }
  outBright = vec4(bright.rgb / bright.a, 1.0);
  outWhole = vec4(whole.rgb / whole.a, 1.0);
}`

const DOWN = /* glsl */ `
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uMap;
uniform vec2 uDot;
vec3 tap(float x, float y) { return texture(uMap, vUv + vec2(x, y) * uDot).rgb; }
void main() {
  vec3 color = (tap(-1.0, -1.0) + tap(1.0, -1.0) + tap(-1.0, 1.0) + tap(1.0, 1.0)) * 0.125;
  color += tap(0.0, 0.0) * 0.125;
  color += (tap(-2.0, 0.0) + tap(2.0, 0.0) + tap(0.0, -2.0) + tap(0.0, 2.0)) * 0.0625;
  color += (tap(-2.0, -2.0) + tap(2.0, -2.0) + tap(-2.0, 2.0) + tap(2.0, 2.0)) * 0.03125;
  outColor = vec4(color, 1.0);
}`

/** Adds a softened smaller step to the one above, which keeps `uShare.y` of its own light. */
const UP = /* glsl */ `
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uMap;
uniform vec2 uDot;
uniform vec2 uShare;
vec3 tap(float x, float y) { return texture(uMap, vUv + vec2(x, y) * uDot).rgb; }
void main() {
  vec3 color = tap(0.0, 0.0) * 4.0;
  color += (tap(-1.0, 0.0) + tap(1.0, 0.0) + tap(0.0, -1.0) + tap(0.0, 1.0)) * 2.0;
  color += tap(-1.0, -1.0) + tap(1.0, -1.0) + tap(-1.0, 1.0) + tap(1.0, 1.0);
  outColor = vec4(color / 16.0 * uShare.x, uShare.y);
}`

/** What is very bright, squeezed to an eighth of the width. */
const SQUEEZE = /* glsl */ `
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uMap;
uniform vec2 uDot;
void main() {
  vec3 color = vec3(0.0);
  for (int i = 0; i < 8; i++)
    color += texture(uMap, vUv + vec2(float(i) * 2.0 - 7.0, 0.0) * uDot).rgb;
  color /= 8.0;
  float peak = max(color.r, max(color.g, color.b));
  outColor = vec4(color * smoothstep(0.1, 0.9, peak), 1.0);
}`

/** Draws it out into thin lines like the ones an old cinema lens makes. */
const STREAK = /* glsl */ `
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uMap;
uniform vec2 uDot;
void main() {
  vec4 color = vec4(texture(uMap, vUv).rgb, 1.0);
  for (float i = 1.5; i < 18.0; i += 2.0) {
    // As long on a narrow phone as on a wide screen, measured by the width
    float weight = 2.0 * exp(i * uDot.x * -15.0);
    vec2 aside = vec2(i, 0.0) * uDot;
    vec3 pair = texture(uMap, vUv - aside).rgb + texture(uMap, vUv + aside).rgb;
    color += vec4(pair * 0.5, 1.0) * weight;
  }
  outColor = vec4(color.rgb / color.a, 1.0);
}`

export function createBloom(painter: Painter, picture: Texture, phone: boolean) {
  const small = { type: HalfFloatType, depthBuffer: false }
  const newFirst = () => new WebGLRenderTarget(1, 1, { ...small, count: 2 })
  let first = newFirst()
  /** After a new size the road goes on mirroring the old picture until there is a new one. */
  let old: WebGLRenderTarget | undefined
  const steps = [first]
  while (steps.length < WEIGHTS.length) steps.push(new WebGLRenderTarget(1, 1, small))
  const squeezed = new WebGLRenderTarget(1, 1, small)
  const streaks = new WebGLRenderTarget(1, 1, small)

  const uMap = { value: picture }
  const uDot = { value: new Vector2() }
  const uShare = { value: new Vector2() }
  const start = passMaterial('PostFirst', { uMap, uDot }, FIRST, {
    defines: { TAPS: phone ? 4 : 6 },
  })
  const down = passMaterial('PostDown', { uMap, uDot }, DOWN)
  const up = passMaterial('PostUp', { uMap, uDot, uShare }, UP, {
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: SrcAlphaFactor,
  })
  const squeeze = passMaterial('PostSqueeze', { uMap, uDot }, SQUEEZE)
  const streak = passMaterial('PostStreak', { uMap, uDot }, STREAK)

  function draw(material: typeof down, from: WebGLRenderTarget, to: WebGLRenderTarget) {
    uMap.value = from.texture
    uDot.value.set(1 / from.width, 1 / from.height)
    painter.draw(material, to, material === up)
  }

  const uBright = { value: first.texture }

  return {
    /** The bright parts at the finest step, and how much of the glow they are. */
    uBright,
    tight: WEIGHTS[0]!,
    /** All wider steps added up. */
    glow: steps[1]!.texture,
    streaks: streaks.texture,
    /** The whole picture, small and soft. */
    get whole() {
      return (old ?? first).textures[1]!
    },

    /** Only the shape of the picture counts: `width` and `height` in any unit. */
    setSize(width: number, height: number) {
      const scale = BASE / Math.sqrt(width * height)
      const across = Math.max(1, Math.round(width * scale))
      const high = Math.max(1, Math.round(height * scale))
      if (across === first.width && high === first.height) return
      if (old) first.dispose()
      else old = first
      first = steps[0] = newFirst()
      uBright.value = first.texture
      const size = (target: WebGLRenderTarget, x: number, y: number) =>
        target.setSize(Math.ceil(across * x), Math.ceil(high * y))
      steps.forEach((step, i) => size(step, 0.5 ** i, 0.5 ** i))
      size(squeezed, 1 / 8, 1)
      size(streaks, 1 / 8, 1)
    },

    /** `count` is the number of steps: fewer are cheaper and glow less far. */
    render(count: number, withStreaks: boolean) {
      uMap.value = picture
      uDot.value.set(1 / first.width, 1 / first.height)
      painter.draw(start, first)
      old?.dispose()
      old = undefined
      if (withStreaks) {
        draw(squeeze, first, squeezed)
        draw(streak, squeezed, streaks)
      }
      for (let i = 1; i < count; i++) draw(down, steps[i - 1]!, steps[i]!)
      let widest = 0
      for (let i = count - 1; i < WEIGHTS.length; i++) widest += WEIGHTS[i]!
      for (let i = count - 1; i > 1; i--) {
        uShare.value.set(i === count - 1 ? widest : 1, WEIGHTS[i - 1]!)
        draw(up, steps[i]!, steps[i - 1]!)
      }
    },

    dispose() {
      old?.dispose()
      for (const target of [...steps, squeezed, streaks]) target.dispose()
      for (const material of [start, down, up, squeeze, streak]) material.dispose()
    },
  }
}
