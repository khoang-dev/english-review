import { Color } from 'three'
import { landAt } from '../../track'
import type { Glows } from './glows'
import { SHOPS } from './interiors'
import type { StreetLight } from './light'
import type { Drawing } from './neon'
import { frontage, within } from './place'
import type { Place } from './place'
import { quiet } from './plan'
import type { House, HouseKind } from './plan'
import type { Shapes } from './shapes'
import type { Colors, Screen, Signs } from './signs'
import type { Look, Walls } from './walls'

/** What a stretch of the street is drawn with. */
export interface Kit {
  walls: Walls
  shapes: Shapes
  /** Signs with a board, and tubes that hang in the air. */
  signs: Signs
  tubes: Signs
  glows: Glows
  light: StreetLight
}

const SHOP_HEIGHT = 4.3
const METAL = '#20242f'

const TINTS: Record<HouseKind, readonly string[]> = {
  brick: ['#8a4a3c', '#7a3f3a', '#9a6046', '#6d4650', '#8f6a55'],
  office: ['#39425e', '#2f3a52', '#4a4a68'],
  deco: ['#e6a4b8', '#a9d9d2', '#f0d2a8', '#c9b2e6', '#f2c2a2'],
  flats: ['#8d8399', '#a08f92', '#6f7690', '#9a8a7c'],
  pencil: ['#5e5a78', '#77687f', '#4c5a74', '#806a74'],
  mall: ['#4a4066', '#3d4a6a', '#57405e'],
  cinema: ['#6b2f4c', '#4a3a6e'],
  tower: ['#2c3650', '#3a3654', '#27405a'],
}

const LOOKS: Record<HouseKind, Omit<Look, 'tint'>> = {
  brick: {
    kind: 'rooms',
    bay: 2.7,
    floor: 3.4,
    pane: [0.27, 0.24, 0.8, 0.2],
    lit: 0.55,
    rooms: 'homes',
  },
  office: {
    kind: 'glass',
    bay: 2.4,
    floor: 3.7,
    pane: [0.03, 0.2, 0.96, 0.06],
    lit: 0.5,
    rooms: 'offices',
  },
  deco: {
    kind: 'rooms',
    bay: 3.1,
    floor: 3.5,
    pane: [0.16, 0.26, 0.76, 0.18],
    lit: 0.62,
    rooms: 'homes',
  },
  flats: {
    kind: 'rooms',
    bay: 3.4,
    floor: 3.1,
    pane: [0.1, 0.06, 0.8, 0.34],
    lit: 0.58,
    rooms: 'homes',
  },
  pencil: {
    kind: 'rooms',
    bay: 2.6,
    floor: 3.3,
    pane: [0.06, 0.22, 0.86, 0.1],
    lit: 0.62,
    rooms: 'mixed',
  },
  mall: { kind: 'plain', bay: 4, floor: 4.2, pane: [0, 0, 1, 0], lit: 0, rooms: 'party' },
  cinema: { kind: 'plain', bay: 3, floor: 4, pane: [0, 0, 1, 0], lit: 0, rooms: 'party' },
  tower: {
    kind: 'glass',
    bay: 2.9,
    floor: 3.9,
    pane: [0.04, 0.16, 0.97, 0.05],
    lit: 0.48,
    rooms: 'mixed',
  },
}

/** Draws one house with its shops, signs and everything that hangs on its front. */
export function buildHouse(house: House, kit: Kit) {
  new Builder(house, kit).build()
}

class Builder {
  private readonly place: Place
  private readonly width: number
  private readonly level: number
  private readonly top: number
  private readonly depth: number
  /** Place of the free side wall: its origin is the corner at the street. */
  private readonly near: Place
  private readonly tint: string
  private readonly look: Look
  private readonly palette: Colors
  private readonly power: number

  constructor(
    private readonly house: House,
    private readonly kit: Kit,
  ) {
    const { side, from, to, out, floors, kind, dice, quarter } = house
    const { place, width, level } = frontage(side, from, to, out)
    this.place = place
    this.width = width
    this.level = level
    this.top = SHOP_HEIGHT + floors * LOOKS[kind].floor
    this.depth = 26
    this.near = within(place, side < 0 ? 0 : width, 0, 0, (side * Math.PI) / 2)
    this.palette = dice.pick(quarter.neon)
    this.power = quiet(from)
    this.tint = dice.pick(TINTS[kind])
    const accents = { office: 'floors', deco: 'floors', mall: 'stripes', tower: 'stripes' } as const
    const accent = kind in accents ? accents[kind as keyof typeof accents] : undefined
    this.look = {
      ...LOOKS[kind],
      tint: this.tint,
      lit: LOOKS[kind].lit * dice.range(0.75, 1.15),
      ...(accent && (kind === 'deco' || dice.chance(0.6))
        ? { accent: { kind: accent, color: this.palette[dice.whole(0, 1)]!, power: 1.6 } }
        : {}),
    }
  }

  build() {
    this.body()
    this.shops()
    const { kind } = this.house
    if (kind === 'deco') this.deco()
    else if (kind === 'brick') this.brick()
    else if (kind === 'flats') this.balconies()
    else if (kind === 'mall') this.mall()
    else if (kind === 'cinema') this.cinema()
    else if (kind === 'pencil') this.pencil()
    else this.fins()
    if (kind !== 'cinema') this.blades()
    if (this.house.corner) this.cornerSign()
    this.roof()
  }

  private body() {
    const { side, from, to, out, dice, corner, kind } = this.house
    const { walls, shapes } = this.kit
    const seed = dice.next()
    const deep = out + this.depth
    const [leftS, rightS] = side < 0 ? [from, to] : [to, from]
    const left = landAt(leftS, side * out, 0)
    const right = landAt(rightS, side * out, 0)
    const leftBack = landAt(leftS, side * deep, 0)
    const rightBack = landAt(rightS, side * deep, 0)
    const base = this.level + SHOP_HEIGHT
    const top = this.level + this.top
    const shop: Look = {
      kind: 'shops',
      bay: 4.6,
      floor: 4.3,
      pane: [0.045, 0.1, 0.8, 0.16],
      lit: SHOPS[dice.pick(this.house.quarter.shops)] / 8,
      rooms: 'homes',
      tint: '#4a4458',
    }
    const front = { side, from: leftS, to: rightS, level: this.level }
    walls.add(left, right, this.level, base, shop, seed, { beside: front, skirt: 2 })
    walls.add(left, right, base, top, this.look, seed, { beside: front })
    for (const [a, b, s] of [
      [right, rightBack, rightS],
      [leftBack, left, leftS],
    ] as const) {
      const beside = { side, from: s, to: s, level: this.level }
      const free = s === from && corner
      // Fire walls between houses have few windows
      const look = free
        ? this.look
        : { ...this.look, kind: kind === 'tower' ? this.look.kind : 'plain', accent: undefined }
      walls.add(a, b, this.level, base, free ? shop : { ...shop, kind: 'plain' }, seed, {
        beside,
        skirt: 2,
      })
      walls.add(a, b, base, top, look as Look, seed, { beside })
    }
    walls.add(rightBack, leftBack, this.level, top, { ...this.look, accent: undefined }, seed, {
      beside: front,
    })
    if (kind === 'tower') {
      // A slim tower stands back on the roof
      const high = top + dice.range(30, 85)
      const inset = 4
      const at = (s: number, x: number) => landAt(s, side * x, 0)
      const [l, r] = side < 0 ? [from + inset, to - inset] : [to - inset, from + inset]
      const ring = [
        at(l, out + inset),
        at(r, out + inset),
        at(r, deep - inset),
        at(l, deep - inset),
      ]
      const shaft: Look = {
        ...this.look,
        rooms: 'mixed',
        accent: { kind: 'crown', color: this.palette[1], power: 1.5 },
      }
      ring.forEach((a, i) =>
        walls.add(a, ring[(i + 1) % 4]!, top, high, shaft, seed, {
          beside: { ...front, level: this.level - 24 },
        }),
      )
    }
    shapes.at(this.place).color('#2a2a3c')
    shapes.quad([0, this.top, 0], [this.width, 0, 0], [0, 0, -this.depth])
  }

  /** Lit band with names above the shops, and awnings. */
  private shops() {
    const { shapes, signs, light } = this.kit
    const { dice, quarter, side } = this.house
    const count = Math.max(1, Math.round(this.width / 8))
    const wide = this.width / count
    for (let i = 0; i < count; i++) {
      const x = i * wide
      const colors = dice.pick(quarter.neon)
      const glow = new Color(colors[2]).lerp(new Color('#ffc890'), 0.55)
      light.add(side, this.place.s + this.place.sx * (x + wide / 2), 1.6, glow, 0.95, 5.5)
      shapes.at(this.place).color('#16161f')
      shapes.box(x + 0.15, x + wide - 0.15, 3.42, 4.5, 0, 0.34, { back: false })
      const w = Math.min(wide - 0.5, 3.8)
      signs.add(
        this.place,
        [x + (wide - w) / 2, 3.5, 0.36, w, 0.94],
        { sheet: 'wide', name: dice.pick(quarter.wide) },
        colors,
        { power: 0.95 * this.power },
      )
      if (dice.chance(0.45)) {
        const cloth = dice.pick([colors[0], colors[2], '#f3e6d2'])
        shapes.color(cloth, 0.1, 0.55)
        const [a, b] = [x + 0.4, x + wide - 0.4]
        shapes.quad([a, 2.75, 1.75], [b - a, 0, 0], [0, 0.62, -1.4])
        shapes.color(cloth, 0.25, 0.4)
        shapes.quad([a, 2.5, 1.75], [b - a, 0, 0], [0, 0.25, 0])
        shapes.quad([b, 2.75, 1.75], [a - b, 0, 0], [0, 0.62, -1.4])
      }
    }
  }

  private get floorTops() {
    const { floor } = LOOKS[this.house.kind]
    return Array.from({ length: this.house.floors }, (_, i) => SHOP_HEIGHT + i * floor)
  }

  private deco() {
    const { shapes, tubes, light } = this.kit
    const { side, dice } = this.house
    const w = this.width
    shapes.at(this.place)
    for (const y of this.floorTops.slice(1)) {
      shapes.color(this.tint, 0, 0.9)
      shapes.box(0, w, y - 0.32, y - 0.12, 0, 0.55, { back: false })
    }
    // A fin in the middle carries the name of the hotel
    const middle = w / 2
    shapes.color(this.tint).box(middle - 0.5, middle + 0.5, SHOP_HEIGHT, this.top + 3.4, 0, 1.3)
    for (const [i, x] of [middle - 0.55, middle + 0.55].entries()) {
      shapes
        .color(this.palette[i]!, 6)
        .box(x - 0.05, x + 0.05, SHOP_HEIGHT + 0.4, this.top + 3, 1.3, 1.42)
    }
    const s = this.place.s + this.place.sx * middle
    light.add(side, s, this.top * 0.5, new Color(this.palette[0]), 0.9, 9)
    if (dice.chance(0.55))
      this.airSign(dice.pick(this.house.quarter.drawings), middle, this.top + 1.2, 4.4, tubes)
  }

  /** Neon tubes on a frame above the roof, looking at the traffic. */
  private airSign(name: Drawing, x: number, y: number, size: number, tubes: Signs) {
    const { side } = this.house
    const at = within(this.place, x, y, -1.5, (side * Math.PI) / 2)
    this.kit.shapes.at(at).color(METAL)
    for (const post of [-0.3, 0.3])
      this.kit.shapes.box(post * size - 0.06, post * size + 0.06, -2, size * 0.8, -0.3, -0.18)
    const colors = this.palette
    tubes.add(at, [-size / 2, 0, 0, size, size], { sheet: 'drawings', name }, colors, {
      power: 1.15 * this.power,
    })
    this.halo(at, 0, size / 2, colors[0], size * 2.6)
  }

  private halo(place: Place, x: number, y: number, color: string, size: number, power = 0.22) {
    const at = within(place, x, y, 0.4).origin
    this.kit.glows.add(at, color, size, power * this.power, { soft: 1 })
  }

  private brick() {
    const { shapes } = this.kit
    const { dice } = this.house
    const w = this.width
    const { bay, floor } = LOOKS.brick
    const bays = Math.max(1, Math.round(w / bay))
    const step = w / bays
    shapes.at(this.place).color(this.tint, 0, 1.25)
    shapes.box(-0.1, w + 0.1, this.top - 0.9, this.top + 0.5, 0, 0.75, { back: false })
    shapes.box(0, w, SHOP_HEIGHT + 0.1, SHOP_HEIGHT + 0.5, 0, 0.35, { back: false })
    for (const y of this.floorTops) {
      shapes.color('#b9a79c', 0, 0.8)
      for (let i = 0; i < bays; i++) {
        const x = (i + 0.5) * step
        shapes.box(x - step * 0.27, x + step * 0.27, y + floor * 0.16, y + floor * 0.23, 0, 0.22, {
          back: false,
        })
      }
      for (let i = 0; i < bays; i++)
        if (dice.chance(0.24)) this.airConditioner((i + 0.5) * step, y + floor * 0.23)
    }
    if (w > 12) this.fireEscape(dice.range(3, w - 6))
  }

  private airConditioner(x: number, y: number) {
    this.kit.shapes
      .at(this.place)
      .color('#8f95a3')
      .box(x - 0.42, x + 0.42, y, y + 0.55, 0, 0.5, { back: false })
  }

  private fireEscape(x: number) {
    const { shapes } = this.kit
    shapes.at(this.place).color('#1b1c26')
    const tops = this.floorTops
    tops.forEach((y, i) => {
      if (i) {
        shapes.box(x, x + 3.6, y, y + 0.08, 0, 1.25, { back: false })
        shapes.box(x, x + 3.6, y + 0.95, y + 1.02, 1.18, 1.25)
        shapes.box(x, x + 3.6, y + 0.5, y + 0.55, 1.18, 1.25)
        for (const post of [0, 1.2, 2.4, 3.54])
          shapes.box(x + post, x + post + 0.06, y, y + 1, 1.18, 1.25)
      }
      const next = tops[i + 1]
      if (!i || next === undefined) return
      const [a, b] = i % 2 ? [x + 0.3, x + 3.2] : [x + 3.2, x + 0.3]
      for (const z of [0.55, 1.1]) shapes.rod([a, y, z], [b, next, z], 0.05)
      for (let k = 1; k < 8; k++) {
        const t = k / 8
        const at = a + (b - a) * t
        shapes.box(at - 0.12, at + 0.12, y + (next - y) * t, y + (next - y) * t + 0.04, 0.55, 1.1)
      }
    })
  }

  private balconies() {
    const { shapes } = this.kit
    const { dice } = this.house
    const w = this.width
    const { bay } = LOOKS.flats
    const bays = Math.max(1, Math.round(w / bay))
    const step = w / bays
    shapes.at(this.place)
    const rail = dice.pick(['#c9c3d4', '#7f93a8', '#b59a8c'])
    for (const y of this.floorTops) {
      for (let i = 0; i < bays; i++) {
        if ((i + 1) % 4 === 0) continue
        const [a, b] = [i * step + 0.12, (i + 1) * step - 0.12]
        shapes.color('#8b859a').box(a, b, y - 0.16, y, 0, 1.35, { back: false })
        shapes.color(rail, 0, 0.8).box(a, b, y, y + 0.95, 1.27, 1.35)
        if (dice.chance(0.3)) this.airConditioner(a + 0.6, y + 0.02)
        shapes.at(this.place)
        if (dice.chance(0.2)) {
          // Something to dry
          shapes.color(dice.pick(['#f4f1ff', '#ff9ab8', '#8fd0ff', '#ffd98a']))
          shapes.box(a + 1.2, a + 2.1, y + 1.2, y + 2, 1.1, 1.14)
        }
      }
    }
    shapes.color(this.tint, 0, 1.1).box(0, w, this.top - 0.3, this.top + 1, 0, 0.3, { back: false })
  }

  private fins() {
    const { shapes } = this.kit
    const w = this.width
    const { bay } = LOOKS[this.house.kind]
    const count = Math.max(1, Math.round(w / bay))
    shapes.at(this.place).color('#5a6480')
    for (let i = 0; i <= count; i += 2) {
      const x = (i / count) * w
      shapes.box(x - 0.09, x + 0.09, SHOP_HEIGHT, this.top + 0.8, 0, 0.42, { back: false })
    }
    shapes.color('#3c435c').box(0, w, this.top - 0.2, this.top + 0.9, 0, 0.25, { back: false })
    shapes.color(this.palette[1], 5).box(0, w, SHOP_HEIGHT + 0.28, SHOP_HEIGHT + 0.4, 0.3, 0.42)
  }

  /** Every floor has its own little sign at the edge. */
  private pencil() {
    const { shapes, signs } = this.kit
    const { side, dice, quarter } = this.house
    const { floor } = LOOKS.pencil
    const place = this.near
    const edge = side < 0 ? 0.5 : -2.7
    shapes.at(place).color('#191a26')
    shapes.box(edge, edge + 2.2, SHOP_HEIGHT + 0.6, this.top - 0.6, -1.5, -1.1)
    this.floorTops.slice(0, 5).forEach((y, i) => {
      const colors = dice.pick(quarter.neon)
      const low = SHOP_HEIGHT + 0.7 + i * 2.1
      signs.add(
        place,
        [edge + 0.08, low, -1.08, 2.04, 0.51 * 2],
        { sheet: 'wide', name: dice.pick(quarter.wide) },
        colors,
        { power: 0.9 * this.power },
      )
      shapes.color(dice.pick(quarter.neon)[1], 3)
      shapes.box(edge + 0.1, edge + 2.1, low + 1.2, low + 1.7, -1.1, -1.08)
      shapes.at(this.place).color('#8a8496')
      shapes.box(0, this.width, y + floor * 0.06, y + floor * 0.16, 0, 0.3, { back: false })
      shapes.at(place)
    })
    this.kit.light.add(side, this.house.from, 9, new Color(this.palette[2]), 0.8, 8)
  }

  private mall() {
    const { signs, light, shapes } = this.kit
    const { side, dice, quarter } = this.house
    const h = Math.min(this.top - SHOP_HEIGHT - 2.4, 13)
    const w = Math.min(this.width - 3, h * 1.5)
    const x = (this.width - w) / 2
    shapes.at(this.place).color('#14141e')
    shapes.box(x - 0.4, x + w + 0.4, SHOP_HEIGHT + 0.9, SHOP_HEIGHT + 1.7 + h, 0, 0.5, {
      back: false,
    })
    signs.screen(
      this.place,
      [x, SHOP_HEIGHT + 1.3, 0.56, w, h],
      dice.pick<Screen>(['bars', 'waves', 'arrows', 'picture']),
      { sheet: 'drawings', name: dice.pick(quarter.drawings) },
      this.palette,
      { phase: dice.next(), power: 0.8 * this.power },
    )
    light.add(
      side,
      this.place.s + (this.place.sx * this.width) / 2,
      8,
      new Color(this.palette[0]),
      1.3,
      11,
    )
  }

  private cinema() {
    const { shapes, signs, glows, light } = this.kit
    const { side } = this.house
    const w = this.width
    const [a, b] = [w * 0.12, w * 0.88]
    // The canopy reaches over the pavement; its edge and underside are full of bulbs
    shapes.at(this.place).color('#2c1626').box(a, b, 4.7, 6.3, 0, 4.4, { back: false })
    shapes.color('#ffd9a0', 2.2).box(a + 0.2, b - 0.2, 4.66, 4.7, 0.2, 4.2)
    const gold: Colors = ['#ff2f5e', '#ffcf6a', '#fff0d0']
    const canopy = this.near
    const x = side < 0 ? 0.2 : -4.2
    const lift = side < 0 ? a : w - b
    signs.add(canopy, [x, 4.75, -lift + 0.05, 4, 1.5], { sheet: 'wide', name: 'cinema' }, gold, {
      blink: 'chase',
      power: 1.3 * this.power,
    })
    signs.add(
      this.place,
      [w / 2 - 3, 4.75, 4.45, 6, 1.5],
      { sheet: 'wide', name: 'cinema' },
      gold,
      {
        blink: 'chase',
        power: 1.3,
      },
    )
    for (let i = a; i <= b; i += 0.8)
      glows.add(within(this.place, i, 4.72, 4.42).origin, '#ffd28a', 0.32, 1.6, {
        blink: 'twinkle',
        phase: i,
      })
    const s = this.place.s + (this.place.sx * w) / 2
    light.add(side, s, 2, new Color('#ffb870'), 1.8, 9)
    this.blade('cinema', side < 0 ? a + 0.4 : b - 0.4, 7, 3.1, 'chase')
    shapes.at(this.place).color(this.tint, 0, 1.4)
    for (let i = 0; i < 6; i++) {
      const at = ((i + 0.5) / 6) * w
      shapes.box(at - 0.35, at + 0.35, 6.4, this.top + 1.2, 0, 0.5, { back: false })
      shapes.color(this.palette[1], 4).box(at - 0.04, at + 0.04, 6.6, this.top + 0.9, 0.5, 0.56)
      shapes.color(this.tint, 0, 1.4)
    }
  }

  /** An upright sign that sticks out over the pavement and looks at the traffic. */
  private blade(
    name: (typeof this.house.quarter.tall)[number],
    x: number,
    y: number,
    wide: number,
    blink: 'steady' | 'chase' | 'broken' | 'pulse' = 'steady',
  ) {
    const { shapes, signs, light } = this.kit
    const { side, dice, quarter } = this.house
    const at = within(this.place, x, y, 0, (side * Math.PI) / 2)
    const high = wide * 4
    const [a, b] = side < 0 ? [0.3, 0.3 + wide] : [-0.3 - wide, -0.3]
    shapes
      .at(at)
      .color('#12121b')
      .box(a - 0.06, b + 0.06, -0.06, high + 0.06, -0.24, 0.1)
    shapes.color(METAL)
    for (const bar of [0.12, 0.88])
      shapes.box(side < 0 ? 0 : b, side < 0 ? a : 0, high * bar - 0.06, high * bar + 0.06, -0.12, 0)
    const colors = dice.pick(quarter.neon)
    signs.add(at, [a, 0, 0.13, wide, high], { sheet: 'tall', name }, colors, {
      power: 1.1 * this.power,
      blink,
      phase: dice.next(),
    })
    const strongest = new Color(colors[0]).lerp(new Color(colors[2]), 0.4)
    light.add(side, this.place.s + this.place.sx * x, y + high / 2, strongest, 1.15 * this.power, 7)
    this.halo(at, (a + b) / 2, high / 2, colors[0], high * 1.5, 0.13)
  }

  private blades() {
    const { dice, quarter, side } = this.house
    // Two signs behind each other need some metres between them to be read
    const count = Math.max(1, Math.floor(this.width / 9))
    for (let i = 0; i < count; i++) {
      const s = (i + dice.range(0.2, 0.6)) / count
      const x = side < 0 ? s * this.width : (1 - s) * this.width
      const name = dice.pick(quarter.tall)
      const wide = dice.range(1.5, 2.5)
      const room = this.top - 5 - wide * 4
      const y = 4.9 + Math.max(0, room) * dice.range(0, 0.55)
      const bulbs = name === 'arcade' || name === 'dance' || name === 'cinema'
      this.blade(name, x, y, wide, bulbs ? 'chase' : dice.chance(0.1) ? 'broken' : 'steady')
    }
  }

  /** The free wall at a side street faces the driver: the best place for something big. */
  private cornerSign() {
    const { signs, tubes, shapes, light } = this.kit
    const { side, dice, quarter } = this.house
    const near = this.near
    const wide = 9.5
    const x = side < 0 ? -wide - 1 : 1
    const high = Math.min(this.top - SHOP_HEIGHT - 2, dice.range(9, 13))
    const y = SHOP_HEIGHT + 1.3
    const name = dice.pick(quarter.drawings)
    const colors = this.palette
    if (high > 8 && dice.chance(0.62)) {
      shapes
        .at(near)
        .color('#14141e')
        .box(x - 0.3, x + wide + 0.3, y - 0.3, y + high + 0.3, 0, 0.4, { back: false })
      signs.screen(
        near,
        [x, y, 0.46, wide, high],
        dice.pick<Screen>(['sunset', 'picture', 'picture', 'arrows', 'waves', 'bars']),
        { sheet: 'drawings', name },
        colors,
        { phase: dice.next(), power: 0.95 * this.power },
      )
    } else {
      const size = Math.min(high, wide) * 0.92
      tubes.add(
        near,
        [x + (wide - size) / 2, y + 0.3, 0.35, size, size],
        { sheet: 'drawings', name },
        colors,
        {
          power: 1.3 * this.power,
          blink: 'pulse',
          phase: dice.next(),
        },
      )
      this.halo(near, x + wide / 2, y + size / 2, colors[0], size * 2.2)
    }
    light.add(side, this.house.from, 6, new Color(colors[0]), 1.5 * this.power, 11)
  }

  private roof() {
    const { shapes, glows } = this.kit
    const { dice, kind } = this.house
    const w = this.width
    const y = this.top
    shapes.at(this.place).color('#3a3a4e')
    shapes.box(0, 0.25, y, y + 0.8, -this.depth, 0)
    shapes.box(w - 0.25, w, y, y + 0.8, -this.depth, 0)
    if (kind === 'tower') return
    if ((kind === 'brick' || kind === 'flats') && dice.chance(0.6)) {
      const x = dice.range(3, w - 3)
      const z = -dice.range(3, 6)
      shapes.color('#2a2530')
      for (const [dx, dz] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const)
        shapes.box(x + dx - 0.1, x + dx + 0.1, y, y + 2.4, z + dz - 0.1, z + dz + 0.1)
      shapes.color('#7a5644').post(x, z, y + 2.4, y + 5.4, 1.7, 1.7, 10, false)
      shapes.color('#4a3a44').post(x, z, y + 5.4, y + 6.7, 1.85, 0.05, 10, false)
    }
    const x = dice.range(1, w - 1)
    shapes.color('#4c5062').box(x - 1, x + 1, y, y + 1.5, -5, -3)
    const mast = dice.range(4, 9)
    shapes.color(METAL).post(w - x, -4, y, y + mast, 0.08, 0.04, 4)
    for (const bar of [0.6, 0.75, 0.9])
      shapes.box(w - x - 0.7, w - x + 0.7, y + mast * bar, y + mast * bar + 0.05, -4.03, -3.97)
    const tip = within(this.place, w - x, y + mast, -4).origin
    if (dice.chance(0.4)) glows.add(tip, '#ff2020', 0.9, 2, { blink: 'beacon', phase: dice.next() })
  }
}
