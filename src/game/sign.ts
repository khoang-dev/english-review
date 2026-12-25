import { CanvasTexture, SRGBColorSpace } from 'three'

const FONT = "'Nunito Variable', sans-serif"

export interface SignColors {
  background: string
  border: string
  text: string
}

/** Split `text` into the lines that fit `width` at the context's current font. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const last = lines.at(-1)
    if (last !== undefined && ctx.measureText(`${last} ${word}`).width <= width) {
      lines[lines.length - 1] = `${last} ${word}`
    } else {
      lines.push(word)
    }
  }
  return lines
}

/** A 2:1 sign with a word as large as fits, as a texture; `draw` again to recolour it. */
export class SignTexture {
  readonly texture: CanvasTexture
  private readonly canvas = document.createElement('canvas')

  constructor(
    private readonly text: string,
    colors: SignColors,
  ) {
    this.canvas.width = 512
    this.canvas.height = 256
    this.texture = new CanvasTexture(this.canvas)
    this.texture.colorSpace = SRGBColorSpace
    this.texture.anisotropy = 4
    this.draw(colors)
  }

  draw({ background, border, text }: SignColors) {
    const ctx = this.canvas.getContext('2d')
    if (!ctx) return
    const { width, height } = this.canvas
    ctx.clearRect(0, 0, width, height)
    ctx.fillStyle = background
    ctx.strokeStyle = border
    ctx.lineWidth = 14
    ctx.beginPath()
    ctx.roundRect(8, 8, width - 16, height - 16, 44)
    ctx.fill()
    ctx.stroke()

    // Biggest size at which the word fits in two lines
    const maxWidth = width - 56
    let size = 104
    let lines: string[]
    do {
      size -= 4
      ctx.font = `800 ${size}px ${FONT}`
      lines = wrap(ctx, this.text, maxWidth)
    } while (
      size > 32 &&
      (lines.length > 2 || lines.some((line) => ctx.measureText(line).width > maxWidth))
    )
    ctx.fillStyle = text
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    lines.forEach((line, i) => {
      ctx.fillText(line, width / 2, height / 2 + (i - (lines.length - 1) / 2) * size + 4)
    })
    this.texture.needsUpdate = true
  }

  dispose() {
    this.texture.dispose()
  }
}
