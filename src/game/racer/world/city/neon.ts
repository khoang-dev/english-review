import { CanvasTexture, LinearMipmapLinearFilter } from 'three'

/**
 * Pictures of all signs. They have no colours of their own yet: red is the first tube, green the
 * second one, blue the lit board behind. So one drawing gives signs in every colour (signs.ts).
 */

type Pen = CanvasRenderingContext2D

/** Letters as single lines like bent glass tubes, 10 high: width and path. */
const LETTERS: Record<string, readonly [width: number, path: string]> = {
  A: [6, 'M0 10 3 0 6 10M1.2 6.6H4.8'],
  B: [5.6, 'M0 5H3.1A2.5 2.5 0 0 0 3.1 0H0V10H3A2.5 2.5 0 0 0 3 5'],
  C: [6, 'M6 3A3 3 0 0 0 0 3V7A3 3 0 0 0 6 7'],
  D: [6, 'M0 0V10H2.5A3.5 3.5 0 0 0 6 6.5V3.5A3.5 3.5 0 0 0 2.5 0Z'],
  E: [5, 'M5 0H0V10H5M0 5H4'],
  F: [5, 'M5 0H0V10M0 5H4'],
  G: [6, 'M6 3A3 3 0 0 0 0 3V7A3 3 0 0 0 6 7V5.4H3.6'],
  H: [6, 'M0 0V10M6 0V10M0 5H6'],
  I: [0, 'M0 0V10'],
  K: [5.6, 'M0 0V10M5.6 0 0 6M2 4.2 5.6 10'],
  L: [4.8, 'M0 0V10H4.8'],
  M: [7, 'M0 10V0L3.5 6 7 0V10'],
  N: [6, 'M0 10V0L6 10V0'],
  O: [6, 'M0 3A3 3 0 0 1 6 3V7A3 3 0 0 1 0 7Z'],
  P: [5.6, 'M0 10V0H3A2.6 2.6 0 0 1 3 5.2H0'],
  R: [5.6, 'M0 10V0H3A2.6 2.6 0 0 1 3 5.2H0M2.8 5.2 5.6 10'],
  S: [
    5.6,
    'M5.6 2.5A2.6 2.5 0 0 0 3 0H2.6A2.5 2.5 0 0 0 2.6 5H3A2.5 2.5 0 0 1 3 10H2.6A2.6 2.5 0 0 1 0 7.5',
  ],
  T: [6, 'M0 0H6M3 0V10'],
  U: [6, 'M0 0V7A3 3 0 0 0 6 7V0'],
  V: [6, 'M0 0 3 10 6 0'],
  W: [8, 'M0 0 2 10 4 3 6 10 8 0'],
  Y: [6, 'M0 0 3 5 6 0M3 5V10'],
  Z: [6, 'M0 0H6L0 10H6'],
  2: [5.6, 'M0 2.7A2.8 2.7 0 0 1 5.6 2.7C5.6 5 0 7 0 10H5.6'],
  4: [5.6, 'M4.2 10V0L0 7H5.6'],
}

/** Pictures 100 wide and high: lines of the first tube and of the second. */
const DRAWINGS = {
  flamingo: [
    'M57 20C52 9 37 11 37 24C37 40 62 38 60 54C58 62 45 58 44 67C43 77 60 82 74 76C88 70 93 58 90 48C80 56 72 53 60 54',
    'M57 20L65 31L55 29M62 79V96H54M72 77L79 86L70 96',
  ],
  cocktail: ['M18 24H82L50 58ZM50 58V90M32 90H68', 'M29 36H71M60 32L78 6M46 41a5 5 0 1 0 .1 0Z'],
  bowl: [
    'M10 50H90C90 74 72 84 62 84H38C28 84 10 74 10 50ZM36 84V91H64V84',
    'M58 50L84 12M67 50L93 18M20 50C20 38 32 38 32 50C32 36 44 36 44 50C44 38 56 38 56 50M26 30C21 23 31 19 26 10M42 30C37 23 47 19 42 10',
  ],
  cat: [
    'M24 40L20 12L38 25C46 21 54 21 62 25L80 12L76 40C83 57 72 78 50 78C28 78 17 57 24 40Z',
    'M36 43V51M64 43V51M46 58L50 62L54 58M50 62C50 69 42 70 39 66M50 62C50 69 58 70 61 66M6 53L25 56M8 68L26 63M94 53L75 56M92 68L74 63',
  ],
  record: [
    'M50 10a40 40 0 1 0 .1 0ZM24 38A29 29 0 0 1 38 24M76 62A29 29 0 0 1 62 76',
    'M50 36a14 14 0 1 0 .1 0ZM50 48a2 2 0 1 0 .1 0Z',
  ],
  arrow: ['M8 36H52V14L92 50L52 86V64H8Z', 'M20 50H70M58 38L71 50L58 62'],
  palm: [
    'M50 92C54 72 53 56 47 40M22 92H80',
    'M47 40C35 28 22 30 12 43M47 40C37 20 26 15 13 19M47 40C46 22 54 11 67 11M47 40C59 26 73 26 85 37M47 40C60 37 72 45 76 60M47 40C35 41 27 50 25 63',
  ],
  heart: [
    'M50 86C20 64 8 47 13 31C20 12 42 13 50 32C58 13 80 12 87 31C92 47 80 64 50 86Z',
    'M50 70C32 56 25 46 28 37C32 28 44 30 50 44C56 30 68 28 72 37C75 46 68 56 50 70Z',
  ],
  star: [
    'M50 8L62 37L93 40L69 60L77 91L50 74L23 91L31 60L7 40L38 37Z',
    'M50 30L57 46L74 48L61 58L65 75L50 66L35 75L39 58L26 48L43 46Z',
  ],
  moon: ['M58 10A41 41 0 1 0 90 62A33 33 0 1 1 58 10Z', 'M72 16V36M62 26H82M86 40V50M81 45H91'],
  crown: ['M14 74L8 26L32 48L50 16L68 48L92 26L86 74Z', 'M14 86H86M50 56a4 4 0 1 0 .1 0Z'],
  cup: [
    'M16 40H70V62C70 80 60 88 43 88C26 88 16 80 16 62ZM70 46H78C92 46 92 68 78 68H70',
    'M30 30C25 23 35 19 30 10M43 30C38 23 48 19 43 10M56 30C51 23 61 19 56 10',
  ],
  cone: [
    'M32 50L50 94L68 50M40 68L60 52M45 80L66 58M60 68L40 52',
    'M30 50C21 32 34 12 50 12C66 12 79 32 70 50C62 56 56 47 50 52C44 56 38 48 30 50Z',
  ],
  note: ['M34 76V20L80 12V66M34 34L80 26', 'M34 76a10 8 0 1 1 -.1 -1ZM80 66a10 8 0 1 1 -.1 -1Z'],
  fish: [
    'M10 50C26 24 56 24 72 50C56 76 26 76 10 50ZM72 50L92 30V70Z',
    'M27 45a2 2 0 1 0 .1 0ZM42 34C49 44 49 56 42 66M54 42C58 47 58 53 54 58',
  ],
  bolt: ['M58 6L22 54H46L38 94L78 40H53Z', 'M12 30L20 34M10 66L18 62M90 66L82 62M88 22L80 27'],
} as const

export type Drawing = keyof typeof DRAWINGS

type Style = 'tubes' | 'board' | 'bulbs'

/** Upright signs, letters one below the other; the picture stands above them. */
const TALL = {
  hotel: ['HOTEL', 'tubes', 'star'],
  ramen: ['RAMEN', 'board', 'bowl'],
  cinema: ['CINEMA', 'bulbs', undefined],
  books: ['BOOKS', 'board', undefined],
  music: ['MUSIC', 'tubes', 'note'],
  coffee: ['COFFEE', 'board', 'cup'],
  arcade: ['ARCADE', 'bulbs', 'bolt'],
  open: ['OPEN', 'tubes', 'arrow'],
  hours: ['24|HOURS', 'board', undefined],
  learn: ['LEARN', 'board', 'star'],
  pizza: ['PIZZA', 'tubes', undefined],
  sushi: ['SUSHI', 'tubes', 'fish'],
  dance: ['DANCE', 'bulbs', 'record'],
  smile: ['SMILE', 'tubes', 'cat'],
  bakery: ['BAKERY', 'board', undefined],
  park: ['PARK', 'board', 'arrow'],
} as const satisfies Record<string, readonly [string, Style, Drawing | undefined]>

/** Signs four times as wide as high. */
const WIDE = {
  open: ['OPEN', 'tubes'],
  luck: ['GOOD LUCK', 'bulbs'],
  going: ['KEEP GOING', 'tubes'],
  never: ['NEVER GIVE UP', 'tubes'],
  dream: ['DREAM BIG', 'tubes'],
  hours: ['24 HOURS', 'board'],
  coffee: ['COFFEE', 'board'],
  cinema: ['CINEMA', 'bulbs'],
  music: ['MUSIC', 'board'],
  books: ['BOOKS', 'board'],
  ramen: ['RAMEN', 'board'],
  arcade: ['ARCADE', 'bulbs'],
  hotel: ['HOTEL', 'tubes'],
  learn: ['LEARN', 'board'],
  bakery: ['BAKERY', 'board'],
  market: ['MARKET', 'board'],
} as const satisfies Record<string, readonly [string, Style]>

export type Tall = keyof typeof TALL
export type Wide = keyof typeof WIDE

const RED = '255,0,0'
const GREEN = '0,255,0'

/** Bent glass: a wide weak glow, and a bright line in the middle. */
function tube(pen: Pen, path: Path2D, channel: string, width: number) {
  pen.globalCompositeOperation = 'lighter'
  pen.lineCap = pen.lineJoin = 'round'
  for (const [wide, alpha] of [
    [4.4, 0.09],
    [2.9, 0.13],
    [1.8, 0.22],
    [1, 0.75],
  ] as const) {
    pen.lineWidth = width * wide
    pen.strokeStyle = `rgba(${channel},${alpha})`
    pen.stroke(path)
  }
  pen.globalCompositeOperation = 'source-over'
}

const box = (x: number, y: number, w: number, h: number, r: number) => {
  const path = new Path2D()
  path.roundRect(x, y, w, h, r)
  return path
}

function drawing(pen: Pen, name: Drawing, x: number, y: number, size: number) {
  const place = new DOMMatrix([size / 100, 0, 0, size / 100, x, y])
  DRAWINGS[name].forEach((lines, i) => {
    const path = new Path2D()
    path.addPath(new Path2D(lines), place)
    tube(pen, path, i ? GREEN : RED, Math.max(3, size * 0.034))
  })
}

/** Writes in tubes; `high` is the height of the letters. */
function glassText(pen: Pen, text: string, x: number, y: number, high: number, channel: string) {
  const scale = high / 10
  const path = new Path2D()
  let at = x
  for (const letter of text) {
    const [width, lines] = LETTERS[letter] ?? [3, '']
    path.addPath(new Path2D(lines), new DOMMatrix([scale, 0, 0, scale, at, y]))
    at += (width + 2.6) * scale
  }
  tube(pen, path, channel, high * 0.11)
}
const glassWidth = (text: string) =>
  [...text].reduce((sum, letter) => sum + (LETTERS[letter]?.[0] ?? 3) + 2.6, -2.6) / 10

/** Bulbs around a box, chasing each other (signs.ts makes green ones run). */
function bulbs(pen: Pen, x: number, y: number, w: number, h: number, step: number) {
  const across = Math.round(w / step)
  const down = Math.round(h / step)
  pen.fillStyle = 'rgb(0,255,0)'
  for (let i = 0; i < 2 * (across + down); i++) {
    const [bx, by] =
      i < across
        ? [(i / across) * w, 0]
        : i < across + down
          ? [w, ((i - across) / down) * h]
          : i < 2 * across + down
            ? [w - ((i - across - down) / across) * w, h]
            : [0, h - ((i - 2 * across - down) / down) * h]
    pen.beginPath()
    pen.arc(x + bx, y + by, step * 0.27, 0, 7)
    pen.fill()
  }
}

function solidText(pen: Pen, text: string, x: number, y: number, size: number, width: number) {
  pen.font = `900 ${size}px 'Nunito Variable', sans-serif`
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillStyle = 'rgb(150,0,0)'
  pen.fillText(text, x, y + size * 0.05, width)
}

const board = (pen: Pen, path: Path2D) => {
  pen.fillStyle = 'rgb(0,0,215)'
  pen.fill(path)
}

function tall(pen: Pen, [text, style, picture]: readonly [string, Style, Drawing | undefined]) {
  const w = 128
  const h = 512
  let top = 26
  if (style === 'board') board(pen, box(6, 6, w - 12, h - 12, 14))
  if (style === 'tubes') tube(pen, box(9, 9, w - 18, h - 18, 18), GREEN, 4)
  if (style === 'bulbs') bulbs(pen, 12, 12, w - 24, h - 24, 17)
  if (picture) {
    if (style === 'board') {
      pen.fillStyle = '#000'
      pen.fill(box(14, 14, w - 28, w - 28, 10))
    }
    drawing(pen, picture, 22, 20, w - 44)
    top = w - 6
  }
  const rows = text.includes('|') ? [text.slice(0, 2), ...text.slice(3)] : [...text]
  const step = (h - 22 - top) / rows.length
  rows.forEach((row, i) => {
    const y = top + step * (i + 0.5)
    if (style === 'tubes') {
      const high = Math.min(step * 0.74, 66)
      glassText(pen, row, w / 2 - (glassWidth(row) * high) / 2, y - high / 2, high, RED)
    } else solidText(pen, row, w / 2, y, Math.min(step * 1.12, 92), w - 34)
  })
}

function wide(pen: Pen, [text, style]: readonly [string, Style]) {
  const w = 512
  const h = 128
  if (style === 'board') board(pen, box(5, 5, w - 10, h - 10, 12))
  if (style === 'tubes') tube(pen, box(9, 9, w - 18, h - 18, 20), GREEN, 4)
  if (style === 'bulbs') bulbs(pen, 12, 12, w - 24, h - 24, 17.4)
  if (style === 'tubes') {
    const high = Math.min(66, (w - 70) / glassWidth(text))
    glassText(pen, text, w / 2 - (glassWidth(text) * high) / 2, (h - high) / 2, high, RED)
  } else solidText(pen, text, w / 2, h / 2, style === 'bulbs' ? 74 : 92, w - 60)
}

const SIZE = 1024

function page(phone: boolean, w: number, h: number, draws: ((pen: Pen) => void)[]) {
  const scale = phone ? 0.5 : 1
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE * scale
  const pen = canvas.getContext('2d')
  if (pen) {
    pen.fillStyle = '#000'
    pen.fillRect(0, 0, SIZE, SIZE)
    const columns = SIZE / w
    draws.forEach((draw, i) => {
      const x = (i % columns) * w * scale
      const y = Math.floor(i / columns) * h * scale
      pen.setTransform(scale, 0, 0, scale, x, y)
      draw(pen)
    })
  }
  const texture = new CanvasTexture(canvas)
  texture.minFilter = LinearMipmapLinearFilter
  texture.anisotropy = 4
  return texture
}

const names = <T extends object>(list: T) => Object.keys(list) as (keyof T)[]

/** The three sheets of pictures, in the order of `SHEETS`. */
export function createSheets(phone: boolean) {
  return {
    tall: page(
      phone,
      128,
      512,
      names(TALL).map((name) => (pen) => tall(pen, TALL[name])),
    ),
    wide: page(
      phone,
      512,
      128,
      names(WIDE).map((name) => (pen) => wide(pen, WIDE[name])),
    ),
    drawings: page(
      phone,
      256,
      256,
      names(DRAWINGS).map((name) => (pen) => drawing(pen, name, 20, 20, 216)),
    ),
  }
}

/** Where a picture lies on its sheet: left, top, width and height from 0 to 1, y downwards. */
function cell(index: number, w: number, h: number) {
  const columns = SIZE / w
  return [
    ((index % columns) * w) / SIZE,
    (Math.floor(index / columns) * h) / SIZE,
    w / SIZE,
    h / SIZE,
  ] as const
}

export const SHEETS = { tall: 0, wide: 1, drawings: 2 } as const
export type Picture =
  | { sheet: 'tall'; name: Tall }
  | { sheet: 'wide'; name: Wide }
  | { sheet: 'drawings'; name: Drawing }

export function cellOf({ sheet, name }: Picture) {
  if (sheet === 'tall') return cell(names(TALL).indexOf(name), 128, 512)
  if (sheet === 'wide') return cell(names(WIDE).indexOf(name), 512, 128)
  return cell(names(DRAWINGS).indexOf(name), 256, 256)
}
