import {
  Color,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  MathUtils,
  RepeatWrapping,
  RGBAFormat,
} from 'three'
import { LAMPS } from '../../track'
import { SIDES, STREET } from './place'
import type { Side } from './place'

const COLUMNS = 1024
/** Rows per side of the road, two metres of height each. */
const ROWS = 16
const LENGTH = STREET.to - STREET.from

/** Place of a spot beside the road in the light map. */
export const lightU = (s: number) => (s - STREET.from) / LENGTH
export const lightV = (side: Side, height: number) =>
  ((side < 0 ? 0 : ROWS) + MathUtils.clamp(height / 2 + 0.5, 0.5, ROWS - 0.5)) / (2 * ROWS)

/**
 * The light that shop windows, signs and lamps throw on walls, pavements and people. There are far
 * too many of them for real lights: this map keeps their sum, by distance along the road and
 * height, for each side of the street.
 */
export class StreetLight {
  private readonly sum = new Float32Array(COLUMNS * ROWS * 2 * 3)

  constructor() {
    const glow = new Color('#ffcf9a')
    const { spacing } = LAMPS.street
    for (let s = Math.ceil(STREET.from / spacing) * spacing; s < STREET.to; s += spacing)
      for (const side of SIDES) this.add(side, s, 2.5, glow, 0.55, 6)
  }

  /** `reach` is the distance in metres at which a quarter of the light is left. */
  add(side: Side, s: number, height: number, color: Color, power: number, reach: number) {
    const perColumn = LENGTH / COLUMNS
    const column = (s - STREET.from) / perColumn - 0.5
    const row = height / 2
    const columns = (reach * 3.2) / perColumn
    const rows = (reach * 3.2) / 2
    const first = (side < 0 ? 0 : ROWS) * COLUMNS
    for (let j = Math.max(0, Math.ceil(row - rows)); j <= Math.min(ROWS - 1, row + rows); j++) {
      const from = Math.max(0, Math.ceil(column - columns))
      const to = Math.min(COLUMNS - 1, column + columns)
      for (let i = from; i <= to; i++) {
        const far = Math.hypot((i - column) * perColumn, (j - row) * 2) / reach
        const share = power * (1 / (1 + far * far) ** 2 - 0.008)
        if (share <= 0) continue
        const at = (first + j * COLUMNS + i) * 3
        this.sum[at]! += color.r * share
        this.sum[at + 1]! += color.g * share
        this.sum[at + 2]! += color.b * share
      }
    }
  }

  toTexture(): DataTexture {
    const data = new Uint16Array(COLUMNS * ROWS * 2 * 4)
    const one = DataUtils.toHalfFloat(1)
    for (let i = 0; i < COLUMNS * ROWS * 2; i++) {
      for (let k = 0; k < 3; k++) data[i * 4 + k] = DataUtils.toHalfFloat(this.sum[i * 3 + k]!)
      data[i * 4 + 3] = one
    }
    const texture = new DataTexture(data, COLUMNS, ROWS * 2, RGBAFormat, HalfFloatType)
    texture.minFilter = texture.magFilter = LinearFilter
    texture.wrapS = RepeatWrapping
    texture.needsUpdate = true
    return texture
  }
}
