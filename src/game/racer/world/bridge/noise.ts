/** Repeatable randomness: the rock, plants and stains are the same in every race. */

/** A number from 0 to 1 that belongs to a whole number (or a pair of them). */
export function hash(x: number, y = 0): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const fade = (t: number) => t * t * (3 - 2 * t)

/** Smooth noise from -1 to 1 with bumps about one unit wide. With `wrap` it repeats after that many. */
export function noise(x: number, y: number, wrap = 0): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const u = fade(x - ix)
  const v = fade(y - iy)
  const at = (i: number, j: number) =>
    wrap ? hash(((i % wrap) + wrap) % wrap, ((j % wrap) + wrap) % wrap) : hash(i, j)
  const low = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * u
  const high = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * u
  return (low + (high - low) * v) * 2 - 1
}

/** Several sizes of noise on top of each other, about -1 to 1. */
export function cloud(x: number, y: number, octaves = 4, wrap = 0): number {
  let sum = 0
  let weight = 0
  for (let i = 0, amount = 1, size = 1; i < octaves; i++, amount /= 2, size *= 2) {
    sum += noise(x * size + i * 17, y * size + i * 31, wrap * size) * amount
    weight += amount
  }
  return sum / weight
}

/** Sharp crests with round valleys, 0 to 1: buttresses and gullies. */
export function crests(x: number, y: number, octaves = 3): number {
  let sum = 0
  let weight = 0
  for (let i = 0, amount = 1, size = 1; i < octaves; i++, amount /= 2, size *= 2.1) {
    sum += (1 - Math.abs(noise(x * size + i * 13.7, y * size + i * 5.3))) * amount
    weight += amount
  }
  return sum / weight
}

/** A stream of random numbers that starts the same way every time. */
export function dice(seed: number) {
  let i = 0
  return (from = 0, to = 1) => from + (to - from) * hash(seed * 7919 + i++, seed)
}
