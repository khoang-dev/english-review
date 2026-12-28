import {
  CanvasTexture,
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  RepeatWrapping,
} from 'three'
import type { Texture } from 'three'
import { RIVALS } from '../../track'

/** Pictures the road is painted with, all made of numbers when the race is built. */

const { clamp, lerp, smoothstep } = MathUtils

/** Random numbers from 0 to 1 that are the same every time (mulberry32). */
export function chance(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A picture that repeats and stays calm when it is seen from the side or far away. */
function repeating(data: Uint8Array, size: number): DataTexture {
  const texture = new DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

/**
 * The stones in the asphalt seen from very near. Red and green: how the surface tilts to the
 * right and ahead; blue: how bright a stone is; alpha: how high it sticks out.
 */
export function createGrain(size = 512): DataTexture {
  const random = chance(7)
  const height = new Float32Array(size * size)
  const shade = new Float32Array(size * size).fill(0.16)
  const mask = size - 1
  const stones = Math.round(size * size * 0.05)
  for (let i = 0; i < stones; i++) {
    const radius = 2 + random() ** 2 * 5
    const x = random() * size
    const y = random() * size
    const turn = random() * Math.PI
    const cos = Math.cos(turn) / radius
    const sin = Math.sin(turn) / radius
    const long = 0.62 + random() * 0.38
    const sunk = random() * 0.55
    const bright = 0.3 + random() ** 2.2 * 0.7
    // Broken stones have tilted faces
    const tiltX = (random() - 0.5) * 0.5
    const tiltY = (random() - 0.5) * 0.5
    const reach = Math.ceil(radius / long)
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const u = dx * cos + dy * sin
        const v = (dy * cos - dx * sin) * long
        const d = u * u + v * v
        if (d >= 1) continue
        const at = ((Math.floor(y + dy) & mask) * size + (Math.floor(x + dx) & mask)) | 0
        const top = (1 - d * d * d) * (1 - sunk) + u * tiltX + v * tiltY
        if (top <= height[at]!) continue
        height[at] = top
        shade[at] = bright * (0.75 + 0.25 * (1 - d))
      }
    }
  }
  const data = new Uint8Array(size * size * 4)
  for (let y = 0, at = 0; y < size; y++) {
    const above = ((y + 1) & mask) * size
    const below = ((y - 1) & mask) * size
    for (let x = 0; x < size; x++, at++) {
      const dx = height[y * size + ((x + 1) & mask)]! - height[y * size + ((x - 1) & mask)]!
      const dy = height[above + x]! - height[below + x]!
      data[at * 4] = clamp(128 - dx * 110, 0, 255)
      data[at * 4 + 1] = clamp(128 - dy * 110, 0, 255)
      data[at * 4 + 2] = clamp(shade[at]! * 255, 0, 255)
      data[at * 4 + 3] = clamp(height[at]! * 230, 0, 255)
    }
  }
  return repeating(data, size)
}

/** Four different soft clouds, one per channel, from big blotches to fine speckles. */
export function createNoise(size = 256): DataTexture {
  const data = new Uint8Array(size * size * 4)
  const sum = new Float32Array(size * size)
  const cells = [4, 4, 8, 16]
  cells.forEach((first, channel) => {
    const random = chance(101 + channel)
    sum.fill(0)
    let weight = 1
    for (let cell = first; cell <= size / 4; cell *= 2, weight *= 0.52) {
      const lattice = Float32Array.from({ length: cell * cell }, random)
      const step = cell / size
      for (let y = 0, at = 0; y < size; y++) {
        const v = y * step
        const j = Math.floor(v)
        const b = smoothstep(v - j, 0, 1)
        const row = j * cell
        const next = ((j + 1) % cell) * cell
        for (let x = 0; x < size; x++, at++) {
          const u = x * step
          const i = Math.floor(u)
          const f = u - i
          const a = f * f * (3 - 2 * f)
          const k = i + 1 === cell ? 0 : i + 1
          const low = lattice[row + i]! * (1 - a) + lattice[row + k]! * a
          const high = lattice[next + i]! * (1 - a) + lattice[next + k]! * a
          sum[at]! += (low * (1 - b) + high * b) * weight
        }
      }
    }
    // Spread it over the whole range
    let min = Infinity
    let max = -Infinity
    for (const value of sum) {
      if (value < min) min = value
      if (value > max) max = value
    }
    for (let at = 0; at < sum.length; at++)
      data[at * 4 + channel] = Math.round(((sum[at]! - min) / (max - min)) * 255)
  })
  return repeating(data, size)
}

/** Metres of road in one of the four fields of the repairs picture, and how far lines reach. */
export const FIELD = 16
export const REACH = 0.25

/**
 * What years of traffic and road works leave behind, in four fields of 16 x 16 m. Red: seams
 * filled with tar; green: open cracks (both: 1 on the line, 0 at `REACH` metres from it); blue:
 * patches of newer asphalt; alpha: oil stains.
 */
export function createRepairs(size = 1024): DataTexture {
  const random = chance(23)
  const half = size / 2
  const metre = half / FIELD
  const data = new Uint8Array(size * size * 4)

  /** Draws the way to the nearest point of a piece of a line. */
  function segment(field: number, channel: number, ax: number, ay: number, bx: number, by: number) {
    const left = (field % 2) * half
    const top = Math.floor(field / 2) * half
    const reach = REACH * metre
    const dx = bx - ax
    const dy = by - ay
    const length = dx * dx + dy * dy || 1
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - reach))
    const x1 = Math.min(half - 1, Math.ceil(Math.max(ax, bx) + reach))
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - reach))
    const y1 = Math.min(half - 1, Math.ceil(Math.max(ay, by) + reach))
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const t = clamp(((x - ax) * dx + (y - ay) * dy) / length, 0, 1)
        const away = Math.hypot(x - ax - dx * t, y - ay - dy * t) / reach
        if (away >= 1) continue
        const at = ((top + y) * size + left + x) * 4 + channel
        const value = (1 - away) * 255
        if (value > data[at]!) data[at] = value
      }
    }
  }

  /** A crooked line; now and then a side branch. Places in metres. */
  function wander(
    field: number,
    channel: number,
    x: number,
    y: number,
    angle: number,
    length: number,
    { bend = 0.5, step = 0.35, branch = 0 } = {},
  ) {
    const goal = angle
    for (let gone = 0; gone < length; gone += step) {
      angle += (random() - 0.5) * bend + (goal - angle) * 0.22
      const nx = x + Math.cos(angle) * step
      const ny = y + Math.sin(angle) * step
      // Fields are laid out in any order, so nothing may touch their ends
      if (ny < 0.5 || ny > FIELD - 0.5) return
      segment(field, channel, x * metre, y * metre, nx * metre, ny * metre)
      if (random() < branch)
        wander(field, channel, nx, ny, angle + (random() < 0.5 ? 1 : -1) * (0.5 + random()), 1.6, {
          bend,
          step,
        })
      x = nx
      y = ny
    }
  }

  /** Newer asphalt in a hole that was cut out, sealed all around. */
  function patch(field: number, x: number, y: number, width: number, length: number) {
    const left = (field % 2) * half
    const top = Math.floor(field / 2) * half
    for (let py = Math.floor(y * metre); py < (y + length) * metre; py++)
      for (let px = Math.floor(x * metre); px < (x + width) * metre; px++)
        data[((top + py) * size + left + px) * 4 + 2] = 255
    const corners = [
      [x, y],
      [x + width, y + (random() - 0.5) * 0.12],
      [x + width + (random() - 0.5) * 0.1, y + length],
      [x, y + length + (random() - 0.5) * 0.12],
    ] as const
    corners.forEach(([ax, ay], i) => {
      const [bx, by] = corners[(i + 1) % 4]!
      let [px, py] = [ax, ay]
      for (let k = 1; k <= 8; k++) {
        const nx = lerp(ax, bx, k / 8) + (k < 8 ? (random() - 0.5) * 0.05 : 0)
        const ny = lerp(ay, by, k / 8) + (k < 8 ? (random() - 0.5) * 0.05 : 0)
        segment(field, 0, px * metre, py * metre, nx * metre, ny * metre)
        px = nx
        py = ny
      }
    })
  }

  function stain(field: number, x: number, y: number, radius: number, strength: number) {
    const left = (field % 2) * half
    const top = Math.floor(field / 2) * half
    const reach = radius * metre
    for (let dy = -Math.ceil(reach); dy <= reach; dy++) {
      for (let dx = -Math.ceil(reach); dx <= reach; dx++) {
        const px = Math.round(x * metre + dx)
        const py = Math.round(y * metre + dy)
        if (px < 0 || py < 0 || px >= half || py >= half) continue
        const value = (1 - smoothstep(Math.hypot(dx, dy) / reach, 0.25, 1)) * strength * 255
        const at = ((top + py) * size + left + px) * 4 + 3
        data[at] = Math.min(255, data[at]! + value)
      }
    }
  }

  // Two seams right across the road, one of them forked
  wander(0, 0, 0.4, 4.2, 0.05, 16, { bend: 0.55, branch: 0.05 })
  wander(0, 0, 3.5, 11.4, -0.04, 9, { bend: 0.7, branch: 0.08 })
  wander(0, 1, 9.5, 9.6, 1.5, 5, { bend: 0.9, step: 0.2, branch: 0.12 })
  // A long one along a lane
  wander(1, 0, 5.3, 1, 1.56, 13.5, { bend: 0.4, branch: 0.06 })
  wander(1, 0, 11.2, 5.5, 1.62, 6.5, { bend: 0.5 })
  wander(1, 1, 11, 2.2, 0.4, 4, { bend: 1, step: 0.2, branch: 0.15 })
  // Where a pipe was laid, and a small square
  patch(2, 5.95, 2.6, 3.1, 7.2)
  patch(2, 10.3, 9.4, 2.1, 2.7)
  wander(2, 1, 9.2, 6, 0.3, 4.2, { bend: 1.1, step: 0.2, branch: 0.16 })
  // Worn out: a net of cracks
  for (let i = 0; i < 9; i++)
    wander(3, 1, 9.2 + random() * 2.8, 3 + random() * 7, random() * 6.3, 2.6, {
      bend: 1.2,
      step: 0.18,
      branch: 0.2,
    })
  wander(3, 0, 1, 12.6, 0.02, 7.5, { bend: 0.5, branch: 0.05 })
  for (let field = 0; field < 4; field++)
    for (let i = 0; i < 16; i++) {
      // Oil drips onto the middle of a lane
      const x = FIELD / 2 + (Math.floor(random() * 3) - 1) * 3.9 + (random() - 0.5) * 1.1
      stain(field, x, 1 + random() * 14, 0.12 + random() ** 3 * 0.75, 0.25 + random() * 0.5)
    }
  return repeating(data, size)
}

/** The numbers 1 to 8 side by side, to be painted into the grid boxes. */
export function createNumbers(): Texture {
  const [width, height] = [128, 256]
  const places = RIVALS + 1
  const canvas = document.createElement('canvas')
  canvas.width = width * places
  canvas.height = height
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff'
  context.textAlign = 'center'
  context.textBaseline = 'alphabetic'
  context.font = "900 200px 'Nunito Variable', 'Arial Black', sans-serif"
  for (let i = 0; i < places; i++) {
    context.save()
    // Painted long, because it is read from a low seat
    context.translate((i + 0.5) * width, height * 0.9)
    context.scale(0.95, 1.42)
    context.fillText(String(i + 1), 0, 0)
    context.restore()
  }
  const texture = new CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping
  texture.anisotropy = 8
  return texture
}
