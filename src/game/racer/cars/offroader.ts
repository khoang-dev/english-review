import type { CarSpec } from '../types'
import { createRoughCar } from './rough'

export const offroader: CarSpec = {
  id: 'offroader',
  name: 'off-roader',
  ipa: 'ˌɔːfˈroʊdər',
  meaning: 'xe địa hình',
  stats: { speed: 2, boost: 4, handling: 3 },
  sound: { idle: 58, top: 290, growl: 0.7, gears: 5 },
  paints: [
    { name: 'Desert sand', color: '#c2a36b', finish: 'matte', accent: '#1b1c1e' },
    { name: 'Forest green', color: '#2f4a34', finish: 'matte', accent: '#e9e5d8' },
  ],
  create: (paint) => createRoughCar(paint, { length: 4.4, width: 1.98, height: 2.0, radius: 0.44 }),
}
