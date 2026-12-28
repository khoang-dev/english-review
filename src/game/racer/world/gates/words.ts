import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace, RedFormat } from 'three'
import { LANES } from '../../../rounds'

/** Size of a word panel in metres. */
export const PANEL = { width: 3.56, height: 1.7 } as const

const FONT = "'Nunito Variable', sans-serif"
const SIZE = 1024
/** The words are laid out in centimetres. */
const WIDTH = PANEL.width * 100
const HEIGHT = PANEL.height * 100
/** Room for the letters inside the frame, and the largest letters in one line and in two. */
const ROOM = WIDTH - 24
const LARGEST = [98, 78] as const
/** Long words may be squeezed a little: a bit narrower reads better than a bit smaller. */
const SQUEEZE = 0.9

interface Layout {
  lines: string[]
  size: number
}

function widthAt100(ctx: CanvasRenderingContext2D, line: string): number {
  ctx.font = `800 100px ${FONT}`
  return ctx.measureText(line).width
}

/** One line or two, whichever gives the larger letters. */
function layout(ctx: CanvasRenderingContext2D, word: string): Layout {
  const fit = (lines: string[]): Layout => {
    const widest = Math.max(1, ...lines.map((line) => widthAt100(ctx, line)))
    const largest = LARGEST[lines.length - 1] ?? LARGEST[1]
    return { lines, size: Math.min(largest, (ROOM / (widest * SQUEEZE)) * 100) }
  }
  const parts = word.trim().split(/\s+/)
  let best = fit([parts.join(' ')])
  for (let i = 1; i < parts.length; i++) {
    const two = fit([parts.slice(0, i).join(' '), parts.slice(i).join(' ')])
    // A word in one piece is recognised faster, so two lines have to be clearly larger
    if (two.size > best.size * (best.lines.length === 1 ? 1.15 : 1)) best = two
  }
  return best
}

function sheet(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const texture = new CanvasTexture(canvas)
  // Only one channel is kept: how much of a pixel a letter covers
  texture.format = RedFormat
  texture.colorSpace = NoColorSpace
  texture.minFilter = LinearMipmapLinearFilter
  texture.anisotropy = 8
  return { canvas, texture, ctx: canvas.getContext('2d', { willReadFrequently: true }) }
}

/** The three words of a gate, one below the other on one texture. */
export class WordSheet {
  private readonly sheet = sheet(SIZE, SIZE)
  readonly texture = this.sheet.texture

  draw(words: string[]) {
    const { ctx } = this.sheet
    if (!ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, SIZE, SIZE)
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    const row = SIZE / LANES
    for (const [lane, word] of words.slice(0, LANES).entries()) {
      const { lines, size } = layout(ctx, word)
      const squeeze = Math.min(
        1,
        ROOM / (Math.max(...lines.map((line) => widthAt100(ctx, line))) * (size / 100)),
      )
      ctx.font = `800 ${size}px ${FONT}`
      const sx = SIZE / WIDTH
      const sy = row / HEIGHT
      ctx.setTransform(sx * squeeze, 0, 0, sy, SIZE / 2, row * (lane + 0.5))
      const step = size * 0.93
      lines.forEach((line, i) => {
        const y = (i - (lines.length - 1) / 2) * step
        ctx.fillText(line, 0, y + size * 0.28)
      })
    }
    this.texture.needsUpdate = true
  }

  dispose() {
    this.texture.dispose()
  }
}

/** The digits 0 to 9 in a row, for the lane numbers. */
export function createDigits(): CanvasTexture {
  const { canvas, texture, ctx } = sheet(640, 96)
  if (ctx) {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#fff'
    ctx.font = `900 88px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    for (let digit = 0; digit < 10; digit++) ctx.fillText(`${digit}`, digit * 64 + 32, 79)
  }
  return texture
}
