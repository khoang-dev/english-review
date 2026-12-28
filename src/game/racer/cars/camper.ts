import type { CarSpec } from '../types'
import { createRoughCar } from './rough'

export const camper: CarSpec = {
  id: 'camper',
  name: 'camper van',
  ipa: 'ˈkæmpər væn',
  meaning: 'xe cắm trại',
  stats: { speed: 1, boost: 2, handling: 3 },
  sound: { idle: 52, top: 240, growl: 0.6, gears: 4 },
  paints: [
    { name: 'Ocean teal', color: '#1d8f95', finish: 'gloss', accent: '#f6efe0' },
    { name: 'Mustard yellow', color: '#e2a21b', finish: 'gloss', accent: '#f6efe0' },
  ],
  create: (paint) => createRoughCar(paint, { length: 4.5, width: 1.8, height: 2.05, radius: 0.34 }),
}
