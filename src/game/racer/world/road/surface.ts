import { BufferAttribute, BufferGeometry, MathUtils, Vector3 } from 'three'
import { frameAt, newFrame, ROAD_HALF, ZONES } from '../../track'
import { placeAt } from './material'

/** The shape of the road: asphalt, the gravel beside it on the coast, and the kerbs. */

/** Metres between two rows of points; the widest gap to the real bend is 3 mm. */
const STEP = 3
const KERB_BLOCK = 2.4

/** A point of a line across the road: metres to the right and up, and what is there. */
interface Corner {
  x: number
  y: number
  /** 0 is asphalt or gravel, 1 a kerb. */
  kerb: number
}

const ground = (x: number, y: number): Corner => ({ x, y, kerb: 0 })

/** Soft bumps between -1 and 1 that depend on the distance only. */
const wobble = (s: number, side: number) =>
  Math.sin(s * 0.31 + side * 2) * 0.45 + Math.sin(s * 0.83 + side) * 0.35 + Math.sin(s * 1.9) * 0.2

/** From the ground under the grass on the left over the asphalt to the right. */
function coastLine(s: number): Corner[] {
  const side = (sign: 1 | -1) => {
    const out = wobble(s, sign)
    return [
      ground(sign * (9.35 + out * 0.2), -0.34),
      ground(sign * (8.85 + out * 0.2), -0.045 - out * 0.012),
      ground(sign * 8.2, -0.05),
      ground(sign * (ROAD_HALF + 0.12), -0.028),
      ground(sign * (ROAD_HALF - 0.06), 0),
    ]
  }
  return [...side(-1), ...side(1).reverse()]
}

/** Elsewhere others build what stands beside the asphalt: it only dips under their edge. */
function plainLine(): Corner[] {
  return [
    ground(-ROAD_HALF - 0.12, -0.07),
    ground(-ROAD_HALF, 0),
    ground(ROAD_HALF, 0),
    ground(ROAD_HALF + 0.12, -0.07),
  ]
}

export interface Span {
  from: number
  to: number
  /** 1 is the right side. */
  side: 1 | -1
}

/** Kerbs lie on the inside of the bends of the coast, where they are tightest. */
function findKerbs(): Span[] {
  const spans: Span[] = []
  const frame = newFrame()
  const curveAt = (s: number) => frameAt(s, frame).curve
  let from = 130
  for (let s = from; s < ZONES.coast[1] - 40; s++) {
    // One bend ends where the next begins
    if (Math.sign(curveAt(s)) === Math.sign(curveAt(s + 1)) && s < ZONES.coast[1] - 41) continue
    let peak = 0
    for (let at = from; at <= s; at++) peak = Math.max(peak, Math.abs(curveAt(at)))
    const tight = (at: number) => Math.abs(curveAt(at)) > peak * 0.87
    if (peak > 0.001) {
      let [start, end] = [from, s]
      while (!tight(start)) start++
      while (!tight(end)) end--
      const blocks = Math.round((end - start) / KERB_BLOCK / 2) * 2
      const side = curveAt((start + end) / 2) > 0 ? -1 : 1
      start = Math.round(start / KERB_BLOCK / 2) * KERB_BLOCK * 2
      spans.push({ from: start, to: start + blocks * KERB_BLOCK, side })
    }
    from = s + 1
  }
  return spans
}

/** Across a kerb, from the road outwards; `rise` flattens its ends. */
function kerbLine(side: 1 | -1, rise: number): Corner[] {
  const line = [
    [6.92, -0.006],
    [6.97, 0.012],
    [7.2, 0.032],
    [7.44, 0.055],
    [7.57, 0.052],
    [7.66, -0.05],
  ].map(([x, y]) => ({ x: side * x!, y: y! > 0 ? y! * rise : y!, kerb: 1 }))
  return side > 0 ? line : line.reverse()
}

/** Collects the triangles of one stretch, measured from its first point. */
class Sweep {
  readonly origin: Vector3
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly ahead: number[] = []
  private readonly road: number[] = []
  private readonly place: number[] = []
  private readonly index: number[] = []
  private readonly frame = newFrame()

  constructor(readonly from: number) {
    this.origin = frameAt(from).position.clone()
  }

  /** Pulls a line along the road. */
  pull(from: number, to: number, line: (s: number) => Corner[]) {
    const rows = Math.max(1, Math.ceil((to - from) / STEP))
    for (let row = 0; row <= rows; row++) {
      const s = MathUtils.lerp(from, to, row / rows)
      const { position, forward, right, up, curve } = frameAt(s, this.frame)
      const corners = line(s)
      const surroundings = placeAt(s)
      const first = this.position.length / 3
      corners.forEach(({ x, y, kerb }, i) => {
        const before = corners[Math.max(0, i - 1)]!
        const after = corners[Math.min(corners.length - 1, i + 1)]!
        place.copy(position).sub(this.origin).addScaledVector(right, x).addScaledVector(up, y)
        this.position.push(place.x, place.y, place.z)
        facing
          .copy(up)
          .multiplyScalar(after.x - before.x)
          .addScaledVector(right, before.y - after.y)
          .normalize()
        // The asphalt itself is flat up to its edge
        if (!kerb && Math.abs(x) <= ROAD_HALF) facing.copy(up)
        this.normal.push(facing.x, facing.y, facing.z)
        this.ahead.push(forward.x, forward.y, forward.z)
        this.road.push(s, x, kerb, curve)
        this.place.push(...surroundings)
        if (!row || !i) return
        const [d, c] = [first + i, first + i - 1]
        const [b, a] = [d - corners.length, c - corners.length]
        this.index.push(a, b, c, b, d, c)
      })
    }
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry()
    const set = (name: string, values: number[], size: number) =>
      geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size))
    set('position', this.position, 3)
    set('normal', this.normal, 3)
    set('ahead', this.ahead, 3)
    set('road', this.road, 4)
    set('place', this.place, 3)
    geometry.setIndex(this.index)
    return geometry
  }
}

const place = new Vector3()
const facing = new Vector3()

export interface SurfacePiece {
  from: number
  to: number
  geometry: BufferGeometry
  /** The geometry is measured from here. */
  origin: Vector3
}

/** The surface between two distances, cut into pieces of about `length` metres. */
export function buildSurface(
  from: number,
  to: number,
  coast: boolean,
  length = 230,
): SurfacePiece[] {
  const kerbs = coast ? findKerbs() : []
  const count = Math.round((to - from) / length)
  return Array.from({ length: count }, (_, i) => {
    const piece = {
      from: from + ((to - from) * i) / count,
      to: from + ((to - from) * (i + 1)) / count,
    }
    const sweep = new Sweep(piece.from)
    sweep.pull(piece.from, piece.to, coast ? coastLine : plainLine)
    for (const kerb of kerbs) {
      const start = Math.max(kerb.from, piece.from)
      const end = Math.min(kerb.to, piece.to)
      if (start >= end) continue
      sweep.pull(start, end, (s) => {
        const rise = MathUtils.smoothstep(Math.min(s - kerb.from, kerb.to - s), -0.5, 7)
        return kerbLine(kerb.side, rise)
      })
    }
    return { ...piece, geometry: sweep.geometry(), origin: sweep.origin }
  })
}
