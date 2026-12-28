import { CanvasTexture, SRGBColorSpace } from 'three'
import type { BufferAttribute, BufferGeometry } from 'three'

/** Everything on the camper that is printed, woven or painted by hand, on one small canvas. */

const SIZE = 1024
type Box = readonly [x: number, y: number, width: number, height: number]

const PRINTS = {
  sunset: [0, 0, 192, 1024],
  lagoon: [192, 0, 192, 1024],
  candy: [384, 0, 192, 1024],
  english: [576, 0, 448, 136],
  plate: [576, 136, 448, 118],
  daisy: [576, 256, 176, 176],
  wave: [752, 256, 176, 176],
  curtain: [576, 432, 176, 176],
  blanket: [752, 432, 272, 176],
  roll: [576, 608, 128, 128],
  lens: [704, 608, 128, 128],
  redLens: [832, 608, 128, 128],
} satisfies Record<string, Box>
export type Print = keyof typeof PRINTS

const TINTS = {
  white: '#fffaf0',
  lining: '#d8c6a4',
  carpet: '#5b4334',
  seat: '#c9713a',
  piping: '#f3e3c2',
  leather: '#8c4f2a',
  strap: '#4a2c1c',
  brass: '#d9b25c',
  coral: '#ff6b57',
  sun: '#ffc23d',
  sea: '#27a5a8',
  black: '#1a1a1d',
} as const
export type Tint = keyof typeof TINTS
const tintBox = (tint: Tint): Box => [576 + Object.keys(TINTS).indexOf(tint) * 32, 768, 32, 32]

/** Lay a print over a part whose uv runs from 0 to 1. */
export function print(geometry: BufferGeometry, name: Print): BufferGeometry {
  const [x, y, width, height] = PRINTS[name]
  const uv = geometry.getAttribute('uv') as BufferAttribute
  for (let i = 0; i < uv.count; i++)
    uv.setXY(
      i,
      (x + 2 + uv.getX(i) * (width - 4)) / SIZE,
      1 - (y + 2 + (1 - uv.getY(i)) * (height - 4)) / SIZE,
    )
  return geometry
}

/** Look straight at a round part made around +z: its print fills the circle of this radius. */
export function facing(geometry: BufferGeometry, radius: number): BufferGeometry {
  const position = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv') as BufferAttribute
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, 0.5 + position.getX(i) / radius / 2, 0.5 + position.getY(i) / radius / 2)
  return geometry
}

/** One plain colour for a whole part. */
export function tint(geometry: BufferGeometry, name: Tint): BufferGeometry {
  const [x, y, width, height] = tintBox(name)
  const uv = geometry.getAttribute('uv') as BufferAttribute
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, (x + width / 2) / SIZE, 1 - (y + height / 2) / SIZE)
  return geometry
}

type Pen = CanvasRenderingContext2D

const FONT = "'Nunito Variable', 'Arial Rounded MT Bold', 'Trebuchet MS', Arial, sans-serif"

function flower(pen: Pen, x: number, y: number, size: number, petals: string, heart: string) {
  pen.fillStyle = petals
  for (let i = 0; i < 8; i++) {
    pen.save()
    pen.translate(x, y)
    pen.rotate((i / 8) * Math.PI * 2)
    pen.beginPath()
    pen.ellipse(0, -size * 0.56, size * 0.23, size * 0.42, 0, 0, Math.PI * 2)
    pen.fill()
    pen.restore()
  }
  pen.fillStyle = heart
  pen.beginPath()
  pen.arc(x, y, size * 0.27, 0, Math.PI * 2)
  pen.fill()
}

function heart(pen: Pen, x: number, y: number, size: number) {
  pen.beginPath()
  pen.moveTo(x, y + size * 0.46)
  pen.bezierCurveTo(
    x - size * 0.95,
    y - size * 0.15,
    x - size * 0.4,
    y - size * 0.8,
    x,
    y - size * 0.24,
  )
  pen.bezierCurveTo(
    x + size * 0.4,
    y - size * 0.8,
    x + size * 0.95,
    y - size * 0.15,
    x,
    y + size * 0.46,
  )
  pen.fill()
}

/** Three boards: bands across, a line down the middle, everything seen from above, tail below. */
function boards(pen: Pen) {
  const fill = (x: number, y: number, width: number, height: number, color: string) => {
    pen.fillStyle = color
    pen.fillRect(x, y, width, height)
  }
  // Sunset: rings of a setting sun near the nose, bands at the tail
  fill(0, 0, 192, 1024, '#fff1d6')
  pen.save()
  pen.beginPath()
  pen.rect(0, 0, 192, 1024)
  pen.clip()
  for (const [radius, color] of [
    [250, '#ffc23d'],
    [205, '#ff8f3a'],
    [160, '#f4553d'],
    [115, '#b7304f'],
    [70, '#fff1d6'],
  ] as const) {
    pen.fillStyle = color
    pen.beginPath()
    pen.arc(96, 330, radius, 0, Math.PI * 2)
    pen.fill()
  }
  pen.restore()
  fill(0, 330, 192, 300, '#fff1d6')
  ;['#b7304f', '#f4553d', '#ff8f3a', '#ffc23d'].forEach((color, i) =>
    fill(0, 330 + i * 34, 192, 24, color),
  )
  ;['#ffc23d', '#ff8f3a', '#f4553d', '#b7304f'].forEach((color, i) =>
    fill(0, 760 + i * 44, 192, 34, color),
  )
  fill(93, 466, 6, 294, '#a8623c')

  // Lagoon: turquoise with white racing lines and a flower
  fill(192, 0, 192, 1024, '#1fb5b2')
  fill(192, 0, 192, 150, '#fff6e2')
  fill(192, 150, 192, 26, '#0d6f86')
  fill(192, 820, 192, 26, '#0d6f86')
  fill(192, 846, 192, 178, '#fff6e2')
  for (const x of [232, 330]) fill(x, 176, 14, 644, '#fff6e2')
  flower(pen, 288, 330, 74, '#fff6e2', '#ffb02e')
  flower(pen, 288, 700, 52, '#ffd9cf', '#f4553d')

  // Candy: warm yellow with a coral wave down one side
  fill(384, 0, 192, 1024, '#ffd04a')
  pen.fillStyle = '#ff6b57'
  pen.beginPath()
  pen.moveTo(576, 0)
  for (let y = 0; y <= 1024; y += 8) pen.lineTo(480 + 40 * Math.sin((y / 1024) * 9), y)
  pen.lineTo(576, 1024)
  pen.fill()
  pen.strokeStyle = '#fff6e2'
  pen.lineWidth = 16
  pen.beginPath()
  for (let y = 0; y <= 1024; y += 8) pen.lineTo(480 + 40 * Math.sin((y / 1024) * 9), y)
  pen.stroke()
}

function stickers(pen: Pen) {
  const text = (words: string, x: number, y: number, size: number, width?: number) => {
    pen.font = `900 ${size}px ${FONT}`
    pen.fillText(words, x, y, width)
  }
  pen.textBaseline = 'middle'
  // I ♥ ENGLISH
  pen.fillStyle = '#fffdf6'
  pen.fillRect(576, 0, 448, 136)
  pen.fillStyle = '#17335c'
  pen.fillRect(576, 0, 448, 10)
  pen.fillRect(576, 126, 448, 10)
  pen.textAlign = 'center'
  text('I', 604, 73, 104)
  text('ENGLISH', 868, 73, 88, 292)
  pen.fillStyle = '#e6283c'
  heart(pen, 670, 76, 62)

  // HELLO 1
  pen.fillStyle = '#17335c'
  pen.fillRect(576, 136, 448, 118)
  pen.fillStyle = '#fff4d8'
  pen.beginPath()
  pen.roundRect(583, 143, 434, 104, 14)
  pen.fill()
  pen.fillStyle = '#17335c'
  text('HELLO 1', 800, 199, 92, 390)

  // A daisy and a wave
  pen.fillStyle = '#ffd04a'
  pen.fillRect(576, 256, 176, 176)
  flower(pen, 664, 344, 84, '#ffffff', '#f4553d')
  pen.fillStyle = '#ff8f3a'
  pen.fillRect(752, 256, 176, 176)
  pen.fillStyle = '#ffe08a'
  pen.beginPath()
  pen.arc(840, 330, 40, 0, Math.PI * 2)
  pen.fill()
  ;['#fffaf0', '#1b7fa3', '#17335c'].forEach((color, i) => {
    pen.fillStyle = color
    pen.beginPath()
    pen.moveTo(752, 432)
    for (let x = 0; x <= 176; x += 4) pen.lineTo(752 + x, 346 + i * 20 + 9 * Math.sin(x / 14 + i))
    pen.lineTo(928, 432)
    pen.fill()
  })
}

function cloth(pen: Pen) {
  pen.fillStyle = '#ff9d4d'
  pen.fillRect(576, 432, 176, 176)
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const x = 598 + i * 44 + (j % 2) * 22
      flower(pen, x > 750 ? x - 176 : x, 454 + j * 44, 15, '#fff6e2', '#e6483c')
    }
  // A woven blanket: stripes across
  const stripes = ['#c22f45', '#ffb02e', '#fff1d6', '#1fa3a1', '#fff1d6', '#17335c', '#ff7a3d']
  let x = 752
  for (let i = 0; x < 1024; i++) {
    const width = 10 + ((i * 7) % 5) * 5
    pen.fillStyle = stripes[i % stripes.length]!
    pen.fillRect(x, 432, Math.min(width, 1024 - x), 176)
    x += width
  }
  // The rolled end of it
  pen.fillStyle = '#ffb02e'
  pen.fillRect(576, 608, 128, 128)
  for (const [color, turn] of [
    ['#c22f45', 0],
    ['#17335c', Math.PI],
  ] as const) {
    pen.strokeStyle = color
    pen.lineWidth = 6
    pen.beginPath()
    for (let a = 0; a < 26; a += 0.2)
      pen.lineTo(640 + Math.cos(a + turn) * a * 2.4, 672 + Math.sin(a + turn) * a * 2.4)
    pen.stroke()
  }
}

/** Ribbed glass of the lamps; it dims the glow where it is dark. */
function lenses(pen: Pen) {
  const glass = (x: number, light: string, rib: string, gap: number) => {
    pen.fillStyle = light
    pen.fillRect(x, 608, 128, 128)
    pen.fillStyle = rib
    for (let i = gap / 2; i < 128; i += gap) pen.fillRect(x + i, 608, gap * 0.28, 128)
  }
  glass(704, '#ffffff', '#b9c4d2', 11)
  const shine = pen.createRadialGradient(768, 672, 8, 768, 672, 64)
  shine.addColorStop(0, '#ffffff')
  shine.addColorStop(0.35, 'rgba(255,255,255,0.5)')
  shine.addColorStop(1, 'rgba(110,122,140,0.65)')
  pen.fillStyle = shine
  pen.fillRect(704, 608, 128, 128)
  // Red all through, or the bright brake lamps would burn out to orange
  glass(832, '#f04038', '#a81c1c', 16)
  const core = pen.createRadialGradient(896, 672, 4, 896, 672, 60)
  core.addColorStop(0, 'rgba(255,120,104,0.9)')
  core.addColorStop(0.45, 'rgba(255,70,60,0.4)')
  core.addColorStop(1, 'rgba(120,0,8,0.45)')
  pen.fillStyle = core
  pen.fillRect(832, 608, 128, 128)
}

export function createArt(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const pen = canvas.getContext('2d')!
  boards(pen)
  stickers(pen)
  cloth(pen)
  lenses(pen)
  for (const tint of Object.keys(TINTS) as Tint[]) {
    pen.fillStyle = TINTS[tint]
    pen.fillRect(...tintBox(tint))
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
