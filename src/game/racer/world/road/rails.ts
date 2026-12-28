import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  MathUtils,
  MeshStandardMaterial,
  Vector3,
} from 'three'
import { frameAt, newFrame, RAIL_X, TRACK_FROM, ZONES } from '../../track'
import type { TrackFrame } from '../../track'
import { chance } from './textures'
import type { Span } from './surface'

/** Guard rails of the coast road: a wavy steel beam on posts, with reflectors. */

const POSTS = 4
const REFLECTORS = 3 * POSTS
/** Metres over which an end goes down into the ground and away from the road. */
const END = 9

/** Outline of the beam from its lower to its upper edge: metres towards the road, and height. */
const BEAM = [
  [0.004, 0.425],
  [0.03, 0.43],
  [0.072, 0.462],
  [0.083, 0.488],
  [0.076, 0.516],
  [0.02, 0.556],
  [0.006, 0.582],
  [0.02, 0.608],
  [0.076, 0.648],
  [0.083, 0.676],
  [0.072, 0.702],
  [0.03, 0.734],
  [0.004, 0.739],
] as const

const STEEL = new Color('#c3c7cc')
const DULL = new Color('#7d7a76')
const POST = new Color('#8d8f92')
const AMBER = new Color('#ff9a2e').multiplyScalar(2.4)

/** The left side all along; the right side outside of bends and in front of the tunnel. */
function findRails(): Span[] {
  const end = ZONES.coast[1] - 9
  const spans: Span[] = [
    { from: TRACK_FROM, to: end, side: -1 },
    { from: 1448, to: end, side: 1 },
  ]
  const frame = newFrame()
  let from: number | undefined
  for (let s = 100; s < 1400; s += POSTS) {
    const outside = frameAt(s, frame).curve > 0.00085
    if (outside) from ??= s - 24
    else if (from !== undefined) {
      spans.push({ from, to: s + 28, side: 1 })
      from = undefined
    }
  }
  return spans
}

export interface RailPiece {
  from: number
  to: number
  geometry: BufferGeometry
  origin: Vector3
}

class Rail {
  readonly origin: Vector3
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly color: number[] = []
  private readonly index: number[] = []
  private readonly frame = newFrame()
  private readonly random: () => number

  constructor(
    readonly span: Span,
    readonly from: number,
    readonly to: number,
  ) {
    this.origin = frameAt(from).position.clone()
    this.random = chance(Math.round(from) + 977 * (span.side + 2))
    this.beam()
    for (let s = Math.ceil(from / POSTS) * POSTS; s < to; s += POSTS) this.post(s)
  }

  /** How far the beam has gone down into the ground at an end, 0 to 1. */
  private sunk(s: number) {
    const near = Math.min(this.span.from > TRACK_FROM ? s - this.span.from : END, this.span.to - s)
    return 1 - MathUtils.smoothstep(near, 0, END)
  }

  private add(
    { position, right, up, forward }: TrackFrame,
    x: number,
    y: number,
    z: number,
    normal: readonly [number, number, number],
    color: Color,
    shade: number,
  ) {
    point
      .copy(position)
      .sub(this.origin)
      .addScaledVector(right, x)
      .addScaledVector(up, y)
      .addScaledVector(forward, z)
    this.position.push(point.x, point.y, point.z)
    point
      .set(0, 0, 0)
      .addScaledVector(right, normal[0])
      .addScaledVector(up, normal[1])
      .addScaledVector(forward, normal[2])
      .normalize()
    this.normal.push(point.x, point.y, point.z)
    this.color.push(color.r * shade, color.g * shade, color.b * shade)
    return this.position.length / 3 - 1
  }

  private beam() {
    const { side } = this.span
    const rows = Math.ceil((this.to - this.from) / 2)
    for (let row = 0; row <= rows; row++) {
      const s = MathUtils.lerp(this.from, this.to, row / rows)
      frameAt(s, this.frame)
      const sunk = this.sunk(s)
      // Every beam is a little different, knocked and bleached by the sea air
      const old = 0.86 + 0.14 * Math.sin(Math.floor(s / POSTS) * 12.9898)
      const dent = (this.random() - 0.5) * 0.012
      const first = this.position.length / 3
      BEAM.forEach(([out, height], i) => {
        const [o0, h0] = BEAM[Math.max(0, i - 1)]!
        const [o1, h1] = BEAM[Math.min(BEAM.length - 1, i + 1)]!
        const x = side * (RAIL_X - out + dent + sunk * 0.9)
        const normal = [-side * (h1 - h0), -(o1 - o0), 0] as const
        // Dust and rust gather in the groove and at the lower edge
        const dirty = i < 2 ? 0.75 : i > 4 && i < 8 ? 0.35 : 0.08
        shade.lerpColors(STEEL, DULL, dirty)
        this.add(this.frame, x, height - sunk * 0.72, 0, normal, shade, old)
        if (!row || !i) return
        const [d, c] = [first + i, first + i - 1]
        const [b, a] = [d - BEAM.length, c - BEAM.length]
        if (side < 0) this.index.push(a, c, b, b, c, d)
        else this.index.push(a, b, c, b, d, c)
      })
    }
  }

  /** A box standing on the ground; `x` and `z` are ranges. */
  private box(x: [number, number], y: [number, number], z: [number, number], color: Color) {
    const faces = [
      [[0, 1, 0], (u: number, v: number) => [x[u]!, y[1], z[v]!]],
      [[0, 0, -1], (u: number, v: number) => [x[u]!, y[v]!, z[0]]],
      [[-1, 0, 0], (u: number, v: number) => [x[0], y[v]!, z[u]!]],
      [[1, 0, 0], (u: number, v: number) => [x[1], y[v]!, z[u]!]],
    ] as const
    for (const [normal, at] of faces) {
      const [a, b, c, d] = [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ].map(([u, v]) => {
        const [px, py, pz] = at(u!, v!) as [number, number, number]
        const low = py < 0.2 ? 0.55 : 1
        return this.add(this.frame, px, py, pz, normal, color, low)
      }) as [number, number, number, number]
      this.index.push(a, b, c, b, d, c)
    }
  }

  private post(s: number) {
    const sunk = this.sunk(s)
    if (sunk > 0.8) return
    const { side } = this.span
    frameAt(s, this.frame)
    const down = sunk * 0.72
    const out = sunk * 0.9
    const across = (from: number, to: number): [number, number] =>
      side > 0
        ? [RAIL_X + from + out, RAIL_X + to + out]
        : [-RAIL_X - to - out, -RAIL_X - from - out]
    this.box(across(0.1, 0.24), [-0.35, 0.7 - down], [-0.045, 0.045], POST)
    this.box(across(0.0, 0.1), [0.47 - down, 0.69 - down], [-0.06, 0.06], DULL)
    if (s % REFLECTORS === 0 && sunk < 0.1)
      this.box(across(0.12, 0.21), [0.72, 0.86], [-0.014, 0], AMBER)
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry()
    const set = (name: string, values: number[]) =>
      geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), 3))
    set('position', this.position)
    set('normal', this.normal)
    set('color', this.color)
    geometry.setIndex(this.index)
    return geometry
  }
}

const point = new Vector3()
const shade = new Color()

export function buildRails(length = 230): RailPiece[] {
  return findRails().flatMap((span) => {
    const count = Math.max(1, Math.round((span.to - span.from) / length))
    return Array.from({ length: count }, (_, i) => {
      const cut = (k: number) =>
        k === count
          ? span.to
          : span.from + Math.round(((span.to - span.from) * k) / count / POSTS) * POSTS
      const rail = new Rail(span, cut(i), cut(i + 1))
      return { from: rail.from, to: rail.to, geometry: rail.geometry(), origin: rail.origin }
    })
  })
}

/** Zinc-coated steel: dull from most sides, a bright flash where it mirrors the low sun. */
export const createSteel = () =>
  new MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.82,
    roughness: 0.34,
    side: DoubleSide,
  })
