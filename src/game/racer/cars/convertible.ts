import type { CarSpec } from '../types'
import { createRoughCar } from './rough'

export const convertible: CarSpec = {
  id: 'convertible',
  name: 'convertible',
  ipa: 'kənˈvɜːrtəbl',
  meaning: 'xe mui trần',
  stats: { speed: 3, boost: 3, handling: 5 },
  sound: { idle: 85, top: 450, growl: 0.35, gears: 6 },
  paints: [
    { name: 'Cherry red', color: '#b5121f', finish: 'gloss', accent: '#e8d9bd' },
    { name: 'Cream white', color: '#efe6d2', finish: 'gloss', accent: '#6b2f1c' },
  ],
  create: (paint) => createRoughCar(paint, { length: 4.0, width: 1.74, height: 1.2, radius: 0.32 }),
}
