import { CanvasTexture, Color, MeshStandardMaterial, SRGBColorSpace } from 'three'
import { createPaint, createTrims, dress, setLamps, withPassingLights } from '../../kit/materials'
import type { Paint } from '../../types'

/** The materials of the off-roader and how they change with paint and light. */

/** The roof is painted in the second colour. */
const second = ({ accent = '#1b1c1e', finish }: Paint) => ({
  color: accent,
  finish: finish === 'matte' ? ('matte' as const) : ('gloss' as const),
})

/** Steel rims in the colour of the roof; pale ones when that would be too dark to see them. */
function rimColor(paint: Paint) {
  const { r, g, b } = new Color(paint.accent)
  return Math.max(r, g, b) > 0.1 ? paint.accent! : '#cdc5b1'
}

/** A number plate with letters pressed into it. */
function drawPlate() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#f3efe2'
  pen.fillRect(0, 0, 256, 128)
  pen.strokeStyle = '#23262b'
  pen.lineWidth = 6
  pen.strokeRect(8, 8, 240, 112)
  pen.fillStyle = '#e2601a'
  pen.fillRect(14, 14, 228, 24)
  pen.fillStyle = '#23262b'
  pen.textAlign = 'center'
  pen.font = "800 62px 'Nunito Variable', sans-serif"
  pen.fillText('GO 4×4', 128, 98)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function createLooks(paint: Paint) {
  const looks = {
    ...createTrims(),
    coat: createPaint(paint),
    roof: createPaint(second(paint)),
    rim: withPassingLights(
      new MeshStandardMaterial({ color: rimColor(paint), roughness: 0.42, metalness: 0.45 }),
    ),
    /** Powder-coated steel of bumpers, rack and ladder. */
    steel: withPassingLights(
      new MeshStandardMaterial({ color: '#3b3e44', roughness: 0.42, metalness: 0.55 }),
      0.6,
    ),
    /** Luggage and small painted parts; each brings its colour along. */
    gear: new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
    plate: new MeshStandardMaterial({ map: drawPlate(), roughness: 0.45 }),
    /** Lamps on the roof. */
    beam: new MeshStandardMaterial({ color: '#f3ead2', roughness: 0.12, emissive: '#ffe6b0' }),
  }
  return looks
}

export type Looks = ReturnType<typeof createLooks>

export function repaint(looks: Looks, paint: Paint) {
  dress(looks.coat, paint)
  dress(looks.roof, second(paint))
  looks.rim.color.set(rimColor(paint))
}

export function light(looks: Looks, on: number, braking: boolean) {
  setLamps(looks, on, braking)
  looks.beam.emissiveIntensity = 0.12 + on * 5
}
