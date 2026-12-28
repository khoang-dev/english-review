import { DataTexture, DataUtils, HalfFloatType, LinearFilter, MathUtils } from 'three'
import { frameAt, gridPlace, newFrame, RIVALS, TRACK_FROM, ZONES } from '../../track'
import { chance } from './textures'

/** One number per metre of road. */
const COUNT = 2048
/** Pairs of tyres that can lie beside each other. */
const LAYERS = 4

/** Where the picture of the tyre marks begins and how long it is, in metres. */
export const MARKS = { from: TRACK_FROM, length: COUNT }

/**
 * Tyre marks as numbers: for every metre of the coast road where up to four pairs of tyres went
 * (metres from the middle) and how much rubber they left. The shader draws them as lines, which
 * keeps them sharp from any distance.
 */
export function createTyreMarks(): DataTexture {
  const random = chance(5)
  const data = new Uint16Array(COUNT * 2 * 4)
  const used = Array.from({ length: LAYERS }, () => TRACK_FROM)
  const frame = newFrame()

  function draw(
    layer: number,
    from: number,
    length: number,
    strength: number,
    path: (t: number) => number,
    attack = 0.12,
  ) {
    const first = Math.round(from - TRACK_FROM)
    used[layer] = from + length + 3
    for (let i = -1; i <= length + 1; i++) {
      const column = first + i
      if (column < 0 || column >= COUNT) continue
      const t = MathUtils.clamp(i / length, 0, 1)
      const rubber = MathUtils.smoothstep(t, 0, attack) * (1 - t) ** 0.8 * strength
      const at = ((layer >> 1) * COUNT + column) * 4 + (layer & 1) * 2
      data[at] = DataUtils.toHalfFloat(path(t))
      data[at + 1] = DataUtils.toHalfFloat(i < 0 || i > length ? 0 : rubber)
    }
  }

  // Spinning wheels at the start, from the back of every place on the grid
  for (let place = RIVALS + 1; place > 0; place--) {
    const { s, x } = gridPlace(place)
    const layer = x < 0 ? 0 : x > 0 ? 1 : 2
    const drift = (random() - 0.5) * 0.5
    const length = place > 2 ? 14.5 : 34
    draw(layer, s - 1.4, length, 0.75 + random() * 0.25, (t) => x + drift * t * t, 0.04)
    // Older starts, a little beside
    const beside = x + (random() < 0.5 ? -1 : 1) * (0.25 + random() * 0.3)
    if (used[3]! < s - 2) draw(3, s - 1.8, 11 + random() * 8, 0.55, (t) => beside - drift * t, 0.08)
  }

  for (let layer = 0; layer < LAYERS; layer++) {
    for (let s = used[layer]! + random() * 40; s < ZONES.coast[1] - 60;) {
      const { curve } = frameAt(s + 25, frame)
      const bend = MathUtils.clamp(Math.abs(curve) / 0.0022, 0, 1)
      const start = MathUtils.smoothstep(-s, -330, -150)
      const busy = Math.max(bend, start)
      const length = MathUtils.lerp(16, 58, random()) * (0.8 + bend * 0.6)
      const lane = (Math.floor(random() * 3) - 1) * 3.9 + (random() - 0.5) * 1.3
      // Cars that slide in a bend are carried to its outside
      const slide = Math.sign(curve) * bend * (0.6 + random() * 3.2) + (random() - 0.5) * 0.7
      const swing = (random() - 0.5) * 0.5
      const path = (t: number) =>
        MathUtils.clamp(lane + slide * t * t + swing * Math.sin(t * 5), -6.4, 6.4)
      draw(layer, s, Math.round(length), (0.25 + random() * 0.5) * (0.5 + busy * 0.6), path)
      s = used[layer]! + random() * MathUtils.lerp(150, 22, busy)
    }
  }

  const texture = new DataTexture(data, COUNT, 2)
  texture.type = HalfFloatType
  texture.magFilter = texture.minFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}
