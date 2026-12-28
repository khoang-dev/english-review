import type { EngineKind } from './kinds'
import { seeded } from './samples'

/**
 * An engine is a row of exhaust pulses. They are worked out as two short loops, one for few and
 * one for many turns, which then only have to be played faster or slower.
 */

const SECONDS = 1.4
/** Samples per second: engines have nothing above 12 kHz, and half the work is quicker. */
const RATE = 24000

export interface EngineLoop {
  buffer: AudioBuffer
  /** Pitch of the loop at its normal speed. */
  pitch: number
}

/**
 * `growl` 0 to 1 makes every pulse a little different from the one before, `length` stretches the
 * pulses: they stand apart when the engine turns slowly.
 */
export function engineLoop(
  context: BaseAudioContext,
  kind: EngineKind,
  wantedPitch: number,
  growl: number,
  length: number,
): EngineLoop {
  const pulseLength = kind.pulse * length
  const gap = Math.round(RATE / wantedPitch)
  const cylinders = kind.beat.length
  const count = Math.round((SECONDS * RATE) / gap / cylinders) * cylinders
  const buffer = context.createBuffer(2, gap * count, RATE)
  const sides = [buffer.getChannelData(0), buffer.getChannelData(1)] as const
  const random = seeded(cylinders * 1000 + Math.round(wantedPitch))

  // Push and pull of the gas cancel out, so the loop has no direct current
  const push = 1 - 1 / (pulseLength * gap * 0.42)
  const pull = 1 - 1 / (pulseLength * gap * 1.5)
  const pullLevel = (1 - pull) / (1 - push)
  const rise = 1 - Math.exp(-1 / Math.max(2, gap * 0.03))
  const hissFade = 1 - 1 / (pulseLength * gap * 0.8)
  const long = Math.min(gap * count, Math.round(gap * pulseLength * 8))

  for (let i = 0; i < count; i++) {
    const cylinder = i % cylinders
    const strength = kind.beat[cylinder]! * (1 + (random() - 0.5) * (0.3 + growl * 0.6))
    const late = kind.swing[cylinder]! + (random() - 0.5) * (0.05 + growl * 0.08)
    const start = Math.round((i + 1 + late) * gap)
    let [a, b, hiss, attack] = [strength, strength * pullLevel, strength * kind.hiss, 0]
    let [left, right] = [0, 0]
    for (let k = 0; k < long; k++) {
      const at = (start + k) % (gap * count)
      attack += (1 - attack) * rise
      left += (random() * 2 - 1 - left) * 0.65
      right += (random() * 2 - 1 - right) * 0.65
      const pulse = (a - b) * attack
      sides[0][at]! += pulse + left * hiss * attack
      sides[1][at]! += pulse + right * hiss * attack
      a *= push
      b *= pull
      hiss *= hissFade
    }
  }

  let power = 0
  for (const side of sides) for (const value of side) power += value * value
  const level = 0.25 / Math.sqrt(power / (gap * count * 2))
  for (const side of sides) for (let i = 0; i < side.length; i++) side[i]! *= level
  return { buffer, pitch: RATE / gap }
}
