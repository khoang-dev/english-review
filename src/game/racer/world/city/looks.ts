import type { HouseKind } from './plan'
import type { Look } from './walls'

/** Wall colours of each kind of house, and how its windows look. */
export const TINTS: Record<HouseKind, readonly string[]> = {
  brick: ['#8a4a3c', '#7a3f3a', '#9a6046', '#6d4650', '#8f6a55'],
  office: ['#39425e', '#2f3a52', '#4a4a68'],
  deco: ['#e6a4b8', '#a9d9d2', '#f0d2a8', '#c9b2e6', '#f2c2a2'],
  flats: ['#8d8399', '#a08f92', '#6f7690', '#9a8a7c'],
  pencil: ['#5e5a78', '#77687f', '#4c5a74', '#806a74'],
  mall: ['#4a4066', '#3d4a6a', '#57405e'],
  cinema: ['#6b2f4c', '#4a3a6e'],
  tower: ['#2c3650', '#3a3654', '#27405a'],
}

export const LOOKS: Record<HouseKind, Omit<Look, 'tint'>> = {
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
