import {
  CanvasTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import { cloud, hash } from './noise'

const SIZE = 256

/** Distance to the nearest crack between cells of a broken stone, `cells` per tile; 0 to 1. */
function cracks(u: number, v: number, cells: number): number {
  const x = u * cells
  const y = v * cells
  const [ix, iy] = [Math.floor(x), Math.floor(y)]
  let nearest = 9
  let second = 9
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = (ix + i + cells) % cells
      const cy = (iy + j + cells) % cells
      const dx = ix + i + hash(cx + cells * 31, cy) - x
      const dy = iy + j + hash(cy + cells * 57, cx) - y
      const away = dx * dx + dy * dy
      if (away < nearest) {
        second = nearest
        nearest = away
      } else if (away < second) second = away
    }
  return Math.min(1, Math.sqrt(second) - Math.sqrt(nearest))
}

/**
 * Grain for rock and concrete that repeats without seams. Red: soft clouds; green: height of
 * broken rock; blue and alpha: the slopes of that height.
 */
export function createGrain(): DataTexture {
  const height = new Float32Array(SIZE * SIZE)
  const soft = new Float32Array(SIZE * SIZE)
  for (let j = 0; j < SIZE; j++)
    for (let i = 0; i < SIZE; i++) {
      const [u, v] = [i / SIZE, j / SIZE]
      const rough = cloud(u * 6, v * 6, 5, 6)
      const at = j * SIZE + i
      soft[at] = cloud(u * 4 + 9, v * 4, 4, 4)
      // Cracks wander a little, so that the stones don't look like cells
      const bent = (at: number, by: number) => at + by - Math.floor(at + by)
      const [du, dv] = [cloud(u * 5, v * 5 + 2, 3, 5) * 0.16, cloud(u * 5 + 3, v * 5, 3, 5) * 0.16]
      const big = Math.min(1, cracks(bent(u, du), bent(v, dv), 4) * 2.1)
      const small = Math.min(1, cracks(bent(u, dv), bent(v, du), 11) * 1.6)
      height[at] = 0.27 * big + 0.13 * small + 0.6 * (rough * 0.75 + 0.5)
    }
  const data = new Uint8Array(SIZE * SIZE * 4)
  const around = (i: number, j: number) => height[((j + SIZE) % SIZE) * SIZE + ((i + SIZE) % SIZE)]!
  for (let j = 0; j < SIZE; j++)
    for (let i = 0; i < SIZE; i++) {
      const at = j * SIZE + i
      const slope = (a: number, b: number) =>
        127.5 + Math.max(-1, Math.min(1, (a - b) * 2.2)) * 127.5
      data[at * 4] = (soft[at]! * 0.5 + 0.5) * 255
      data[at * 4 + 1] = height[at]! * 255
      data[at * 4 + 2] = slope(around(i - 1, j), around(i + 1, j))
      data[at * 4 + 3] = slope(around(i, j - 1), around(i, j + 1))
    }
  const texture = new DataTexture(data, SIZE, SIZE)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

export const SIGN_FONT = "'Nunito Variable', sans-serif"

/** A picture drawn with `draw`, for signs. */
export function createSign(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
