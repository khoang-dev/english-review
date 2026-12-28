import {
  Color,
  HalfFloatType,
  MathUtils,
  NoToneMapping,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from 'three'
import type { PerspectiveCamera, WebGLRenderer } from 'three'
import { shared } from '../shared'
import { nightAt, tunnelAt } from '../track'
import type { Detail, Post } from '../types'
import { createBloom } from './post/bloom'
import { FINAL } from './post/final'
import { createGrade } from './post/grade'
import { createPainter, passMaterial } from './post/pass'
import { createSun } from './post/sun'

const { clamp, lerp, smoothstep } = MathUtils

/** Seconds that a flash takes to fade. */
const FLASH = 0.4

/** Draws the scene in high dynamic range, adds glow and sun and develops it like film. */
export function createPost(renderer: WebGLRenderer, detail: Detail): Post {
  // The last pass does it; materials only do when they draw to the screen
  renderer.toneMapping = NoToneMapping
  const { phone, calm } = detail
  /** What each level of savings leaves: edge smoothing, and steps of the glow. */
  const plans = [
    { samples: phone ? 2 : 4, steps: 6 },
    { samples: phone ? 0 : 2, steps: 5 },
    { samples: 0, steps: 4 },
  ] as const

  let savings = 0
  const picture = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    samples: plans[0].samples,
    // Nobody reads the depth, so phones needn't write it to memory
    resolveDepthBuffer: false,
    storeMultisampledDepthBuffer: false,
  })
  const painter = createPainter(renderer)
  const bloom = createBloom(painter, picture.texture, phone)
  const sun = createSun(painter, bloom.uBright)
  const grade = createGrade(painter)

  const uGlowColor = { value: new Vector3() }
  const uStreak = { value: 0 }
  const uSunny = { value: 0 }
  const uVeil = { value: 1 }
  const uFocus = { value: new Vector2(0.5, 0.5) }
  const uMotion = { value: new Vector2() }
  const uShape = { value: new Vector2(1, 0.8) }
  const uGrain = { value: 0 }
  const uSeed = { value: 0 }
  const uFlash = { value: new Vector4(0, 0, 0, 0) }
  const final = passMaterial(
    'PostFinal',
    {
      uPicture: { value: picture.texture },
      uBright: bloom.uBright,
      uGlow: { value: bloom.glow },
      uTight: { value: bloom.tight },
      uStreaks: { value: bloom.streaks },
      uSunlight: { value: sun.texture },
      uGrade: { value: grade.texture },
      uGlowColor,
      uStreak,
      uSunny,
      uVeil,
      uFocus,
      uMotion,
      uShape,
      uGrain,
      uSeed,
      uFlash,
    },
    FINAL,
    { defines: { TAPS: phone ? 6 : 10 } },
  )

  const ray = new Vector3()
  /** Where a direction is in the picture, from 0 to 1. False when it is behind the camera. */
  function find(direction: Vector3, camera: PerspectiveCamera, out: Vector2): boolean {
    ray.copy(direction).transformDirection(camera.matrixWorldInverse)
    if (ray.z > -0.05) return false
    ray.applyMatrix4(camera.projectionMatrix)
    out.set(ray.x * 0.5 + 0.5, ray.y * 0.5 + 0.5)
    return true
  }

  /** 0 when the sun has set, is hidden by rock or far outside the picture. */
  function sunlight(day: number, s: number, camera: PerspectiveCamera): number {
    const up = (1 - smoothstep(day, 0.36, 0.46)) * (1 - tunnelAt(s))
    if (savings > 1 || up <= 0 || !find(shared.uSunDirection.value, camera, sun.place)) return 0
    const { x, y } = sun.place
    const away = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5))
    return up * (1 - smoothstep(away, 0.5, 0.65))
  }

  const flashColor = new Color()
  let flashStrength = 0
  let flashLeft = 0
  const size = new Vector2()
  /** Width, height and pixel ratio of the canvas. */
  const last = new Vector3()

  return {
    get history() {
      return bloom.whole
    },

    render(scene, camera, frame) {
      const { day, s, speed, boost, dt } = frame
      const night = nightAt(day)
      const { autoClear } = renderer
      const { autoReset } = renderer.info
      // Count all passes together as one picture
      if (autoReset) renderer.info.reset()
      renderer.info.autoReset = false
      renderer.autoClear = true

      grade.update(day)
      renderer.setRenderTarget(picture)
      renderer.render(scene, camera)

      uStreak.value = savings > 1 ? 0 : night * 0.32
      bloom.render(plans[savings]!.steps, uStreak.value > 0)
      const warmth = 1 - night
      uGlowColor.value
        .set(1 + 0.1 * warmth, 1, 1 - 0.16 * warmth)
        .multiplyScalar(lerp(0.2, 0.8, night))
      uVeil.value = lerp(0.12, 1, night)
      uSunny.value = sunlight(day, s, camera)
      if (uSunny.value > 0) sun.render(uSunny.value, savings === 0)

      if (!find(shared.uForward.value, camera, uFocus.value)) uFocus.value.set(0.5, 0.5)
      uFocus.value.clampScalar(0.35, 0.65)
      const rush = calm || savings > 1 ? 0 : 0.035 * smoothstep(speed, 25, 85) + 0.045 * boost
      const fringe = savings > 0 ? 0 : 1
      uMotion.value.set(rush + 0.0025 * fringe, fringe * (0.35 + 0.35 * boost))
      uGrain.value = savings > 1 ? 0 : 0.012
      if (!calm) uSeed.value = (uSeed.value + 1) % 64

      flashLeft = Math.max(0, flashLeft - dt / FLASH)
      const { r, g, b } = flashColor
      uFlash.value.set(r, g, b, flashStrength * flashLeft * flashLeft)

      painter.draw(final, null)
      renderer.autoClear = autoClear
      renderer.info.autoReset = autoReset
    },

    setSize(width, height, pixelRatio) {
      // Setting a size empties the canvas, even when it is the same one
      if (last.x === width && last.y === height && last.z === pixelRatio) return
      last.set(width, height, pixelRatio)
      renderer.setDrawingBufferSize(width, height, pixelRatio)
      renderer.getDrawingBufferSize(size)
      picture.setSize(Math.max(1, size.x), Math.max(1, size.y))
      if (!width || !height) return
      bloom.setSize(width, height)
      sun.setSize(width, height)
      // On a narrow phone the words reach closer to the sides
      uShape.value.set(clamp((width / height) * 1.1, 0.6, 1), width > height ? 0.8 : 0.9)
    },

    flash(color, strength) {
      flashColor.set(color).convertLinearToSRGB()
      flashStrength = strength * (calm ? 0.8 : 2.2)
      flashLeft = 1
    },

    setSavings(level) {
      savings = clamp(Math.round(level), 0, 2)
      const { samples } = plans[savings]!
      if (picture.samples === samples) return
      // The next picture makes the buffer again
      picture.samples = samples
      picture.dispose()
    },

    dispose() {
      for (const each of [picture, bloom, sun, grade, final, painter]) each.dispose()
    },
  }
}
