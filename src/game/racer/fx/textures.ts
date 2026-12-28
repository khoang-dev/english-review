import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'

const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

function finish(texture: DataTexture): DataTexture {
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

/** Soft noise that repeats, another one in each of the four channels. */
export function createNoise(size = 128): DataTexture {
  const total = new Float32Array(size * size * 4)
  let weight = 0.5
  for (let cells = 4; cells <= 64; cells *= 2, weight *= 0.55) {
    const grid = new Float32Array(cells * cells * 4).map(() => Math.random())
    for (let y = 0, i = 0; y < size; y++) {
      const gy = (y / size) * cells
      const y0 = Math.floor(gy)
      const ty = smooth(gy - y0)
      const y1 = ((y0 + 1) % cells) * cells
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * cells
        const x0 = Math.floor(gx)
        const tx = smooth(gx - x0)
        const x1 = (x0 + 1) % cells
        for (let c = 0; c < 4; c++, i++) {
          const a = grid[(y0 * cells + x0) * 4 + c]!
          const b = grid[(y0 * cells + x1) * 4 + c]!
          const d = grid[(y1 + x0) * 4 + c]!
          const e = grid[(y1 + x1) * 4 + c]!
          const top = a + (b - a) * tx
          total[i]! += (top + (d + (e - d) * tx - top) * ty) * weight
        }
      }
    }
  }
  const data = Uint8Array.from(total, (value) => Math.min(255, Math.max(0, value * 255 * 0.95)))
  const texture = new DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = RepeatWrapping
  return finish(texture)
}

const TILE = 64
const DEPTH = 32
const GRID = 16

/**
 * Four puffs of smoke, worked out as real clouds: red is the light they show when lit from the
 * right, green from the left, blue from above; alpha is how thick they are. So the sun can come
 * from anywhere and the puff still looks round.
 */
export function createPuffs(): DataTexture {
  const size = TILE * 2
  const data = new Uint8Array(size * size * 4)
  const lattice = new Float32Array(GRID ** 3).map(() => Math.random())
  const noise = (x: number, y: number, z: number) => {
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const z0 = Math.floor(z)
    const tx = smooth(x - x0)
    const ty = smooth(y - y0)
    const x1 = x0 & 15
    const x2 = (x0 + 1) & 15
    const y1 = (y0 & 15) * GRID
    const y2 = ((y0 + 1) & 15) * GRID
    let near = 0
    for (let layer = 0; ; layer++) {
      const z1 = ((z0 + layer) & 15) * GRID * GRID
      const a = lattice[z1 + y1 + x1]!
      const b = lattice[z1 + y2 + x1]!
      const low = a + (lattice[z1 + y1 + x2]! - a) * tx
      const value = low + (b + (lattice[z1 + y2 + x2]! - b) * tx - low) * ty
      if (layer) return near + (value - near) * smooth(z - z0)
      near = value
    }
  }
  // What a cell lets through, and the light that reaches it from three sides
  const cells = TILE * TILE * DEPTH
  const clear = new Float32Array(cells)
  const light = [new Float32Array(cells), new Float32Array(cells), new Float32Array(cells)]
  const cell = (x: number, y: number, z: number) => (z * TILE + y) * TILE + x
  /** From the number of a cell to -1 … 1. */
  const place = (i: number, count: number) => ((i + 0.5) / count) * 2 - 1

  for (let tile = 0; tile < 4; tile++) {
    clear.fill(0)
    for (let ball = 0; ball < 13; ball++) {
      const angle = ball * 2.4 + tile
      const away = 0.46 * Math.sqrt(ball / 13)
      const radius = 0.24 + Math.random() * 0.2
      const middle = [Math.cos(angle) * away, Math.sin(angle) * away, (Math.random() - 0.5) * 0.5]
      const reach = (axis: number, half: number, count: number) =>
        [-radius, radius].map((side) => {
          const i = ((middle[axis]! + side) / half + 1) * (count / 2)
          return Math.min(count, Math.max(0, Math.ceil(i - 0.5)))
        }) as [from: number, to: number]
      const [x0, x1] = reach(0, 1, TILE)
      const [y0, y1] = reach(1, 1, TILE)
      const [z0, z1] = reach(2, 0.8, DEPTH)
      for (let z = z0; z < z1; z++) {
        const dz = place(z, DEPTH) * 0.8 - middle[2]!
        for (let y = y0; y < y1; y++) {
          const dy = place(y, TILE) - middle[1]!
          for (let x = x0; x < x1; x++) {
            const dx = place(x, TILE) - middle[0]!
            const inside = 1 - (dx * dx + dy * dy + dz * dz) / (radius * radius)
            if (inside > 0) clear[cell(x, y, z)]! += inside
          }
        }
      }
    }
    for (let z = 0, i = 0; z < DEPTH; z++) {
      const pz = place(z, DEPTH) * 0.8
      for (let y = 0; y < TILE; y++) {
        const py = place(y, TILE)
        for (let x = 0; x < TILE; x++, i++) {
          let density = clear[i]!
          if (density > 0) {
            const px = place(x, TILE)
            const wisps =
              noise(px * 3 + tile * 5, py * 3, pz * 3) * 0.62 +
              noise(px * 7, py * 7 + tile * 3, pz * 7) * 0.38
            density = Math.max(0, Math.min(1, density * 1.5) - wisps * 0.95) * 1.5
          }
          clear[i] = density > 0 ? Math.exp(-density * 0.3) : 1
        }
      }
    }
    const [right, left, above] = light as [Float32Array, Float32Array, Float32Array]
    for (let z = 0; z < DEPTH; z++) {
      for (let a = 0; a < TILE; a++) {
        let fromRight = 1
        let fromLeft = 1
        let fromAbove = 1
        for (let b = 0; b < TILE; b++) {
          const i = cell(TILE - 1 - b, a, z)
          right[i] = fromRight
          fromRight *= clear[i]!
          const j = cell(b, a, z)
          left[j] = fromLeft
          fromLeft *= clear[j]!
          const k = cell(a, TILE - 1 - b, z)
          above[k] = fromAbove
          fromAbove *= clear[k]!
        }
      }
    }
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        let open = 1
        const seen = [0, 0, 0]
        for (let z = DEPTH - 1; z >= 0; z--) {
          const i = cell(x, y, z)
          const hit = open * (1 - clear[i]!)
          open *= clear[i]!
          for (let side = 0; side < 3; side++) seen[side]! += hit * light[side]![i]!
        }
        const to = ((y + (tile >> 1) * TILE) * size + x + (tile & 1) * TILE) * 4
        const solid = Math.max(1e-4, 1 - open)
        for (let side = 0; side < 3; side++) data[to + side] = (seen[side]! / solid) * 255
        data[to + 3] = (1 - open) * 255
      }
    }
  }
  return finish(new DataTexture(data, size, size))
}
