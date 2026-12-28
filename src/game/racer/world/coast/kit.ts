import { BufferAttribute, BufferGeometry, Color, Matrix4, Vector3 } from 'three'

/** Tools that all parts of the coast use: chance, noise and a sketchbook for coloured shapes. */

export type Random = () => number

/** Random numbers from 0 to 1 that are the same every time (mulberry32). */
export function random(seed: number): Random {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const between = (chance: Random, low: number, high: number) => low + (high - low) * chance()

const lattice = new Float32Array(65536)
const roll = random(11)
for (let i = 0; i < lattice.length; i++) lattice[i] = roll() * 2 - 1

/** Soft hills and hollows between -1 and 1, one unit wide. */
export function noise(x: number, y: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const u = x - i
  const v = y - j
  const a = u * u * (3 - 2 * u)
  const b = v * v * (3 - 2 * v)
  const row = (j & 255) << 8
  const next = ((j + 1) & 255) << 8
  const left = i & 255
  const right = (i + 1) & 255
  const low = lattice[row + left]! * (1 - a) + lattice[row + right]! * a
  const high = lattice[next + left]! * (1 - a) + lattice[next + right]! * a
  return low * (1 - b) + high * b
}

/** Noise with finer noise on top, still about -1 to 1. */
export function fbm(x: number, y: number, octaves = 4): number {
  let sum = 0
  let size = 0.56
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y) * size
    size *= 0.48
    const turned = x * 1.62 + y * 1.21 + 17.3
    y = y * 1.62 - x * 1.21 + 5.1
    x = turned
  }
  return sum
}

/** Noise in space, for lumps on rocks and trees. */
export function noise3(x: number, y: number, z: number): number {
  const k = Math.floor(z)
  const w = z - k
  const t = w * w * (3 - 2 * w)
  const low = noise(x + k * 37.7, y + k * 91.3)
  return low + (noise(x + (k + 1) * 37.7, y + (k + 1) * 91.3) - low) * t
}

/** Values at some distances with smooth passages in between, like those of the road. */
export function curve(...keys: (readonly [s: number, value: number])[]): (s: number) => number {
  return (s) => {
    const next = keys.findIndex(([at]) => at > s)
    if (next === 0) return keys[0]![1]
    if (next === -1) return keys.at(-1)![1]
    const [from, a] = keys[next - 1]!
    const [to, b] = keys[next]!
    const t = (s - from) / (to - from)
    return a + (b - a) * t * t * (3 - 2 * t)
  }
}

/** The colour of a point, worked out from its place and normal; writes into `out`. */
export type Tint = (place: Vector3, normal: Vector3, out: Color) => Color

const place = new Vector3()
const facing = new Vector3()
const shade = new Color()
const edgeA = new Vector3()
const edgeB = new Vector3()

/**
 * Collects coloured triangles and joins them to one geometry. Every point has two extra numbers
 * for its material (`extra`, see materials.ts). `matrix` moves what is added next.
 */
export class Sketch {
  readonly matrix = new Matrix4()
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly color: number[] = []
  private readonly extra: number[] = []
  private readonly index: number[] = []

  get triangles() {
    return this.index.length / 3
  }

  /** Adds a point and returns its number. */
  point(at: Vector3, normal: Vector3, color: Color, a = 0, b = 0): number {
    place.copy(at).applyMatrix4(this.matrix)
    facing.copy(normal).transformDirection(this.matrix)
    this.position.push(place.x, place.y, place.z)
    this.normal.push(facing.x, facing.y, facing.z)
    this.color.push(color.r, color.g, color.b)
    this.extra.push(a, b)
    return this.position.length / 3 - 1
  }

  face(a: number, b: number, c: number) {
    this.index.push(a, b, c)
  }

  /** Four corners against the clock, seen from the front. */
  quad(corners: readonly Vector3[], color: Color | readonly Color[], a = 0, b = 0) {
    const [p, q, , s] = corners as [Vector3, Vector3, Vector3, Vector3]
    const normal = edgeA.subVectors(q, p).cross(edgeB.subVectors(s, p)).normalize().clone()
    const first = this.position.length / 3
    corners.forEach((corner, i) =>
      this.point(corner, normal, color instanceof Color ? color : color[i]!, a, b),
    )
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }

  /** Adds a finished geometry in one colour, or coloured point by point. */
  add(source: BufferGeometry, color: Color | Tint, a = 0, b = 0) {
    const position = source.getAttribute('position')
    const normal = source.getAttribute('normal')
    const first = this.position.length / 3
    const at = new Vector3()
    const side = new Vector3()
    for (let i = 0; i < position.count; i++) {
      at.fromBufferAttribute(position, i)
      side.fromBufferAttribute(normal, i)
      this.point(at, side, color instanceof Color ? color : color(at, side, shade), a, b)
    }
    const { index } = source
    const count = index?.count ?? position.count
    for (let i = 0; i < count; i++) this.index.push(first + (index ? index.getX(i) : i))
    source.dispose()
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry()
    const set = (name: string, values: number[], size: number) =>
      geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size))
    set('position', this.position, 3)
    set('normal', this.normal, 3)
    set('color', this.color, 3)
    set('extra', this.extra, 2)
    geometry.setIndex(this.index)
    return geometry
  }
}
