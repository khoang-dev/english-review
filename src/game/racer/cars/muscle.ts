import type { CarSpec } from '../types'
import { createRoughCar } from './rough'

export const muscle: CarSpec = {
  id: 'muscle',
  name: 'muscle car',
  ipa: 'ˈmʌsl kɑːr',
  meaning: 'xe cơ bắp (kiểu Mỹ)',
  stats: { speed: 4, boost: 5, handling: 2 },
  sound: { idle: 62, top: 330, growl: 1, gears: 5 },
  paints: [
    { name: 'Midnight blue', color: '#12306b', finish: 'metallic', accent: '#f4f2ea' },
    { name: 'Cherry red', color: '#a80f1d', finish: 'gloss', accent: '#f4f2ea' },
  ],
  create: (paint) =>
    createRoughCar(paint, { length: 4.75, width: 1.94, height: 1.35, radius: 0.36 }),
}
