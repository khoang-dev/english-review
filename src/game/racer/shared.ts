import { Color, MathUtils, Vector2, Vector3 } from 'three'
import type { Texture } from 'three'
import { LAMPS, tunnelAt, ZONES } from './track'

/**
 * Uniforms that shaders of several parts read. Put the object itself into a material's uniforms
 * (`uTime: shared.uTime`), so one write reaches them all. The engine writes those of the car and
 * the race, atmosphere.ts those of the light.
 */
export const shared = {
  uTime: { value: 0 },
  /** 0 by daylight, 1 once lamps, windows and neon are lit. */
  uNight: { value: 0 },
  /** Metres driven, for things that pass by. */
  uTravel: { value: 0 },
  /** 0 standing still, 1 at top speed. */
  uSpeed: { value: 0 },
  uBoost: { value: 0 },

  /** The player's car: place, and the directions of the road there. */
  uPlayer: { value: new Vector3() },
  uForward: { value: new Vector3(0, 0, -1) },
  uRight: { value: new Vector3(1, 0, 0) },
  /** The player's distance from the middle of the road. */
  uPlayerX: { value: 0 },
  /** Brightness of the player's headlights on the road. */
  uHeadlights: { value: 0 },

  /** Lamps passing overhead, mirrored in the cars (kit/materials.ts): brightness and colour. */
  uLamps: { value: 0 },
  uLampColor: { value: new Color('#ffb46b') },
  /** Metres between two lamps, and their height above the road. */
  uLampSpacing: { value: 12 },
  uLampHeight: { value: 6 },
  /** Neon signs passing on both sides, mirrored in the cars. */
  uNeon: { value: 0 },

  /** The last picture (Post.history) and whether to mirror it on the wet road. */
  uHistory: { value: null as Texture | null },
  uReflections: { value: 0 },
  uResolution: { value: new Vector2(1, 1) },

  /** Towards the sun (or the moon), its colour, and the colours of the sky, in linear HDR. */
  uSunDirection: { value: new Vector3(-0.5, 0.2, -0.85).normalize() },
  uSunColor: { value: new Color('#ffb070') },
  uZenith: { value: new Color('#4a6fb0') },
  uHorizon: { value: new Color('#ffb27a') },
}

/** Set the lamps and signs that the cars mirror to those around distance `s`. */
export function passLights(s: number, night: number) {
  const tunnel = tunnelAt(s)
  const lamps = tunnel > 0 ? LAMPS.tunnel : LAMPS.street
  const street = MathUtils.smoothstep(s, ZONES.bridge[0] - 30, ZONES.bridge[0] + 40) * night
  shared.uLamps.value = tunnel > 0 ? tunnel : street * 0.6
  shared.uLampSpacing.value = lamps.spacing
  shared.uLampHeight.value = lamps.height
  shared.uLampColor.value.set(tunnel > 0 ? '#ffb46b' : '#ffe0b8')
  shared.uNeon.value = MathUtils.smoothstep(s, ZONES.city[0], ZONES.city[0] + 160) * night
}
