import {
  CanvasTexture,
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import { Dice } from './dice'

/** What can be seen through the windows: lamps in rooms, and shops on the ground floor. */

/** Rows of colours in the texture of rooms. */
export const ROOMS = { homes: 0, mixed: 1, offices: 2, party: 3 } as const
export type Rooms = keyof typeof ROOMS

const SIZE = 256
const ROWS = SIZE / 4

/** Colours of lamps and how many of ten windows have them. */
const LAMPS: Record<Rooms, readonly (readonly [color: string, share: number])[]> = {
  homes: [
    ['#ffb25e', 4],
    ['#ffcf94', 3],
    ['#ff9440', 1.6],
    ['#8fc4ff', 0.8],
    ['#ff7fb0', 0.6],
  ],
  mixed: [
    ['#ffc27a', 3.4],
    ['#ffe6c4', 2.6],
    ['#bcdcff', 2],
    ['#ff8f4a', 1],
    ['#6fd6ff', 1],
  ],
  offices: [
    ['#d5e8ff', 4],
    ['#a9d2ff', 3],
    ['#fff0d6', 2],
    ['#7fe3ff', 1],
  ],
  party: [
    ['#ff4fb0', 3],
    ['#55dcff', 2.6],
    ['#a56bff', 2.2],
    ['#ffb545', 2.2],
  ],
}

/** Size of groups of windows that tend to be lit together. */
const GROUPS: Record<Rooms, readonly [bays: number, floors: number]> = {
  homes: [2, 1],
  mixed: [3, 2],
  offices: [7, 1],
  party: [2, 2],
}

/**
 * One texel per window: the colour of its lamp, and in alpha a number from 0 to 1 that says
 * from which share of lit windows on it is switched on. Far away the mipmaps give the average.
 */
export function createRooms(): DataTexture {
  const dice = new Dice(11)
  const data = new Uint8Array(SIZE * SIZE * 4)
  const color = new Color()
  for (const name of Object.keys(ROOMS) as Rooms[]) {
    const [wide, high] = GROUPS[name]
    const lamps = LAMPS[name]
    const total = lamps.reduce((sum, [, share]) => sum + share, 0)
    const groups = Float32Array.from({ length: SIZE * ROWS }, () => dice.next())
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < SIZE; x++) {
        let pick = dice.next() * total
        const lamp = lamps.find(([, share]) => (pick -= share) < 0) ?? lamps[0]!
        color.set(lamp[0]).multiplyScalar(dice.range(0.3, 1))
        color.convertLinearToSRGB()
        const group = groups[Math.floor(y / high) * SIZE + Math.floor((x + y * 3) / wide)]!
        // Two dice weighted 6 to 4, put back to an even spread
        const mixed = 0.6 * group + 0.4 * dice.next()
        const even =
          mixed < 0.4
            ? (mixed * mixed) / 0.48
            : mixed < 0.6
              ? (mixed - 0.2) / 0.6
              : 1 - (1 - mixed) ** 2 / 0.48
        const at = ((ROOMS[name] * ROWS + y) * SIZE + x) * 4
        data[at] = color.r * 255
        data[at + 1] = color.g * 255
        data[at + 2] = color.b * 255
        data[at + 3] = even * 255
      }
    }
  }
  const texture = new DataTexture(data, SIZE, SIZE)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

/** Shops in the order of their pictures. */
export const SHOPS = {
  market: 0,
  ramen: 1,
  arcade: 2,
  books: 3,
  fashion: 4,
  coffee: 5,
  music: 6,
  bakery: 7,
} as const
export type Shop = keyof typeof SHOPS

type Pen = CanvasRenderingContext2D

const TILE = 256

function wash(pen: Pen, top: string, bottom: string) {
  const fill = pen.createLinearGradient(0, 0, 0, TILE)
  fill.addColorStop(0, top)
  fill.addColorStop(1, bottom)
  pen.fillStyle = fill
  pen.fillRect(0, 0, TILE, TILE)
}

/** A round patch of light. */
function shine(pen: Pen, x: number, y: number, radius: number, color: string) {
  const fill = pen.createRadialGradient(x, y, 0, x, y, radius)
  fill.addColorStop(0, color)
  fill.addColorStop(1, 'transparent')
  pen.fillStyle = fill
  pen.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

/** Boards full of things `wide` pixels across. */
function shelves(
  pen: Pen,
  dice: Dice,
  { x, y, w, h, rows }: { x: number; y: number; w: number; h: number; rows: number },
  wide: readonly [number, number],
  colors: readonly string[],
  board: string,
) {
  const step = h / rows
  for (let row = 0; row < rows; row++) {
    const floor = y + step * (row + 1) - 4
    for (let at = x + 2; at < x + w - 4;) {
      const size = dice.range(...wide)
      const tall = step * dice.range(0.45, 0.82)
      pen.fillStyle = dice.pick(colors)
      pen.fillRect(at, floor - tall, size, tall)
      pen.fillStyle = 'rgba(255,255,255,0.35)'
      pen.fillRect(at, floor - tall, size * 0.35, tall * 0.4)
      at += size + 1.5
    }
    pen.fillStyle = board
    pen.fillRect(x, floor, w, 4)
  }
}

/** Somebody standing or sitting, as a dark shape. */
function person(pen: Pen, x: number, feet: number, tall: number, color: string) {
  pen.fillStyle = color
  pen.beginPath()
  pen.arc(x, feet - tall * 0.9, tall * 0.085, 0, 7)
  pen.fill()
  pen.beginPath()
  pen.roundRect(x - tall * 0.13, feet - tall * 0.79, tall * 0.26, tall * 0.8, tall * 0.1)
  pen.fill()
}

const GOODS = [
  '#ff4d6d',
  '#ffd23f',
  '#3ddc97',
  '#3fa9ff',
  '#ff8c42',
  '#f5f5f5',
  '#b06bff',
  '#19c2c2',
]
const BOOKS = [
  '#c0392b',
  '#e2b04a',
  '#2e7d6b',
  '#33538f',
  '#f0e2c4',
  '#8e4a86',
  '#d9773c',
  '#5a8f3c',
]

const PICTURES: Record<Shop, (pen: Pen, dice: Dice) => void> = {
  market(pen, dice) {
    wash(pen, '#f4f9ff', '#cfe0ef')
    shelves(pen, dice, { x: 8, y: 40, w: 158, h: 196, rows: 5 }, [7, 15], GOODS, '#8fa3b8')
    pen.fillStyle = '#dff6ff'
    pen.fillRect(176, 34, 74, 206)
    shelves(pen, dice, { x: 180, y: 38, w: 66, h: 198, rows: 5 }, [6, 9], GOODS, '#7fb4d6')
    pen.fillStyle = '#4f7f9f'
    pen.fillRect(211, 34, 4, 206)
    pen.fillStyle = '#ff5a3c'
    pen.fillRect(0, 14, TILE, 14)
    person(pen, 120, 252, 150, '#27324a')
  },
  ramen(pen, dice) {
    wash(pen, '#ffb35c', '#7a3312')
    for (let x = 0; x < TILE; x += 21) {
      pen.fillStyle = `rgba(70,24,6,${dice.range(0.12, 0.35)})`
      pen.fillRect(x, 0, 19, TILE)
    }
    for (let x = 18; x < 240; x += 22) {
      pen.fillStyle = '#fff1cf'
      pen.fillRect(x, 58, 14, dice.range(44, 62))
      pen.fillStyle = '#c0311d'
      for (let y = 66; y < 96; y += 9) pen.fillRect(x + 4, y, dice.range(4, 7), 4)
    }
    for (const x of [36, 100, 164, 228]) {
      shine(pen, x, 28, 42, 'rgba(255,120,50,0.8)')
      pen.fillStyle = '#ff4a26'
      pen.beginPath()
      pen.ellipse(x, 28, 15, 18, 0, 0, 7)
      pen.fill()
    }
    pen.fillStyle = '#3a160a'
    pen.fillRect(0, 186, TILE, 70)
    pen.fillStyle = '#d98a4a'
    pen.fillRect(0, 180, TILE, 8)
    for (const x of [46, 112, 206]) person(pen, x, 268, 150, '#1c0b0a')
  },
  arcade(pen, dice) {
    wash(pen, '#3a1470', '#12082c')
    for (let x = 6; x < 250; x += 42) {
      const color = dice.pick(['#ff3fa4', '#2de2ff', '#7dff8a', '#ffd23f', '#9a6bff'])
      shine(pen, x + 18, 120, 60, `${color}99`)
      pen.fillStyle = '#0a0618'
      pen.fillRect(x, 66, 36, 180)
      pen.fillStyle = color
      pen.fillRect(x + 4, 70, 28, 14)
      pen.fillRect(x + 5, 96, 26, 38)
      pen.fillStyle = 'rgba(255,255,255,0.7)'
      for (let i = 0; i < 6; i++) pen.fillRect(x + dice.range(7, 27), dice.range(98, 130), 4, 4)
    }
    pen.fillStyle = '#ff3fa4'
    pen.fillRect(0, 24, TILE, 7)
    pen.fillStyle = '#2de2ff'
    pen.fillRect(0, 40, TILE, 4)
    person(pen, 92, 262, 158, '#05030d')
    person(pen, 200, 262, 146, '#05030d')
  },
  books(pen, dice) {
    wash(pen, '#ffc98a', '#8a4d22')
    shelves(pen, dice, { x: 4, y: 26, w: 120, h: 214, rows: 6 }, [3, 8], BOOKS, '#54290f')
    shelves(pen, dice, { x: 132, y: 26, w: 120, h: 214, rows: 6 }, [3, 8], BOOKS, '#54290f')
    shine(pen, 64, 30, 90, 'rgba(255,225,160,0.55)')
    shine(pen, 192, 30, 90, 'rgba(255,225,160,0.55)')
    person(pen, 150, 256, 146, '#2a1510')
  },
  fashion(pen) {
    wash(pen, '#ffd3e6', '#f07fb2')
    for (const x of [44, 128, 212]) {
      shine(pen, x, 60, 110, 'rgba(255,255,255,0.75)')
      pen.fillStyle = '#fff7fb'
      pen.fillRect(x - 24, 226, 48, 12)
    }
    const dress = (x: number, color: string) => {
      person(pen, x, 226, 150, '#3c2333')
      pen.fillStyle = color
      pen.beginPath()
      pen.moveTo(x - 15, 110)
      pen.lineTo(x + 15, 110)
      pen.lineTo(x + 32, 200)
      pen.lineTo(x - 32, 200)
      pen.fill()
    }
    dress(44, '#5b2bd6')
    dress(128, '#ffe14d')
    dress(212, '#12b5c9')
  },
  coffee(pen, dice) {
    wash(pen, '#ffcf96', '#6e3f22')
    pen.fillStyle = '#24352f'
    pen.fillRect(26, 62, 112, 66)
    pen.fillStyle = '#e8f0e6'
    for (let y = 74; y < 120; y += 11) pen.fillRect(38, y, dice.range(44, 86), 4)
    shelves(
      pen,
      dice,
      { x: 152, y: 58, w: 92, h: 88, rows: 3 },
      [8, 12],
      ['#fff', '#f2d9b8', '#c96f3b'],
      '#4c2712',
    )
    for (const x of [48, 128, 208]) {
      pen.fillStyle = '#1d1210'
      pen.fillRect(x - 1, 0, 2, 26)
      shine(pen, x, 34, 58, 'rgba(255,214,130,0.95)')
      pen.fillStyle = '#fffbe8'
      pen.beginPath()
      pen.arc(x, 32, 9, 0, 7)
      pen.fill()
    }
    pen.fillStyle = '#3a1f12'
    pen.fillRect(0, 190, TILE, 66)
    for (const x of [30, 84, 178, 222]) person(pen, x, 262, 138, '#1f110d')
  },
  music(pen, dice) {
    wash(pen, '#7a3fd0', '#23103f')
    for (let y = 40; y < 170; y += 42) {
      for (let x = 14; x < 230; x += 40) {
        pen.fillStyle = dice.pick(GOODS)
        pen.fillRect(x, y, 32, 32)
        pen.fillStyle = 'rgba(10,5,25,0.75)'
        pen.beginPath()
        pen.arc(x + 16, y + 16, dice.range(7, 12), 0, 7)
        pen.fill()
      }
    }
    pen.fillStyle = '#ff4fb0'
    pen.fillRect(0, 20, TILE, 6)
    pen.fillStyle = '#170a2c'
    pen.fillRect(0, 196, TILE, 60)
    person(pen, 70, 262, 150, '#0c0518')
    person(pen, 188, 262, 156, '#0c0518')
  },
  bakery(pen, dice) {
    wash(pen, '#fff0cf', '#e09a4e')
    for (let row = 0; row < 4; row++) {
      const y = 70 + row * 42
      for (let x = 20; x < 240; x += 26) {
        pen.fillStyle = dice.pick(['#c8772e', '#e39a48', '#a85a20', '#f3c27a'])
        pen.beginPath()
        pen.ellipse(x, y - 8, 12, dice.range(7, 11), 0, 0, 7)
        pen.fill()
      }
      pen.fillStyle = '#7a4520'
      pen.fillRect(8, y, 240, 5)
    }
    shine(pen, 70, 20, 80, 'rgba(255,255,230,0.9)')
    shine(pen, 190, 20, 80, 'rgba(255,255,230,0.9)')
    person(pen, 206, 260, 150, '#4a2a1a')
  },
}

/** The back walls of eight shops, side by side in two rows. */
export function createShops(phone: boolean): CanvasTexture {
  const canvas = document.createElement('canvas')
  const scale = phone ? 0.5 : 1
  canvas.width = TILE * 4 * scale
  canvas.height = TILE * 2 * scale
  const pen = canvas.getContext('2d')
  if (pen) {
    for (const shop of Object.keys(SHOPS) as Shop[]) {
      const at = SHOPS[shop]
      pen.setTransform(
        scale,
        0,
        0,
        scale,
        (at % 4) * TILE * scale,
        Math.floor(at / 4) * TILE * scale,
      )
      pen.save()
      pen.beginPath()
      pen.rect(0, 0, TILE, TILE)
      pen.clip()
      PICTURES[shop](pen, new Dice(at + 3))
      pen.restore()
    }
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.minFilter = LinearMipmapLinearFilter
  texture.flipY = false
  return texture
}
