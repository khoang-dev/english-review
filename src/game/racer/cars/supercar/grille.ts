import {
  BufferAttribute,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import type { BufferGeometry } from 'three'

/** A black honeycomb for the openings in the nose and the tail. */

const SIZE = 64
/** Width of one tile of the pattern in metres: two cells. */
const TILE = 0.046

/** `disposeTree` frees the picture together with the material. */
export function createGrille(): MeshStandardMaterial {
  const pixels = new Uint8Array(SIZE * SIZE * 4)
  for (let row = 0; row < SIZE; row++) {
    for (let column = 0; column < SIZE; column++) {
      // Distance to the nearest of the cells' middles, which stand like bricks
      let near = 1
      for (let line = -1; line < 4; line++) {
        const dy = Math.abs((row + 0.5) / SIZE - (line * 0.5 + 0.25)) * 1.732
        const x = ((column + 0.5) / SIZE + (line % 2 ? 0 : 0.25) + 0.25) * 2
        const dx = Math.abs(x - Math.floor(x) - 0.5)
        near = Math.min(near, Math.max(dx, dx * 0.5 + dy * 0.866))
      }
      const web = Math.min(1, Math.max(0, (near - 0.37) / 0.07))
      pixels.set([8 + web * 52, 8 + web * 53, 9 + web * 56, 255], (row * SIZE + column) * 4)
    }
  }
  const map = new DataTexture(pixels, SIZE, SIZE)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.colorSpace = SRGBColorSpace
  map.needsUpdate = true
  return new MeshStandardMaterial({ map, roughness: 0.5, metalness: 0.2, side: DoubleSide })
}

/** Lays the pattern onto a surface as seen from the front or the back. */
export function meshed(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute('position')
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    uv[i * 2] = position.getX(i) / TILE
    uv[i * 2 + 1] = position.getY(i) / (TILE * 1.155)
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2))
  return geometry
}
