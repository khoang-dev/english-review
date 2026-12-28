import {
  CustomBlending,
  DoubleSide,
  MeshStandardMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from 'three'
import { createPaint, createTrims, withPassingLights } from '../../kit/materials'
import type { Paint } from '../../types'
import { createArt } from './art'

/** The upper half and the roof. */
export const second = ({ accent = '#f6efe0' }: Paint) =>
  ({ color: accent, finish: 'gloss' }) as const

/** All materials of one camper. */
export function createLooks(paint: Paint) {
  const trims = createTrims()
  const art = createArt()
  trims.headlight.map = trims.headlight.emissiveMap = art
  trims.taillight.map = trims.taillight.emissiveMap = art
  trims.taillight.color.set('#ff5a50')
  trims.taillight.emissive.set('#ff0538')
  trims.dark.side = DoubleSide
  return {
    ...trims,
    coat: createPaint(paint),
    top: createPaint(second(paint)),
    /** Clear windows: they darken what is behind them, and mirror the sky at full strength. */
    glass: withPassingLights(
      new MeshStandardMaterial({
        color: '#050a0a',
        roughness: 0.04,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      }),
      1.4,
    ),
    /** White rubber: around the windows and on the tyres. */
    seal: new MeshStandardMaterial({ color: '#f3efe6', roughness: 0.55 }),
    /** Boards, stickers and plates. */
    print: withPassingLights(new MeshStandardMaterial({ map: art, roughness: 0.32 }), 1.2),
    cloth: new MeshStandardMaterial({ map: art, roughness: 0.85 }),
    /** Everything inside; it glows by itself once the lamp in there is on. */
    cabin: new MeshStandardMaterial({
      map: art,
      emissiveMap: art,
      emissive: '#ffb066',
      emissiveIntensity: 0,
      roughness: 0.85,
      side: DoubleSide,
    }),
  }
}

export type Looks = ReturnType<typeof createLooks>
