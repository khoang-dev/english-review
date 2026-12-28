import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  MathUtils,
  Mesh,
  ShapeUtils,
  Vector2,
  Vector3,
} from 'three'
import type { Material } from 'three'
import { mirror } from '../../kit/geometry'

/**
 * Shapes for bodywork made of flat panels. No edge is sharp: it is a narrow chamfer whose normals
 * turn from one face to the other, which catches the light like a round edge and costs little.
 */

/** A corner of a flat outline; `radius` rounds it. */
export type Corner = readonly [x: number, y: number, radius?: number]
/** A corner of a line in space. */
export type Stop = readonly [x: number, y: number, z: number, radius?: number]

/** A point on a line and the direction the line has there. */
export interface Step {
  place: Vector3
  along: Vector3
}

/** A point on an outline and the direction away from what it encloses. */
interface Dot {
  x: number
  y: number
  nx: number
  ny: number
}

const SOFT = 0.004

interface Piece {
  from: number
  length: number
  start: Vector3
  along: Vector3
  /** Bends have a radius and a side they turn to. */
  radius: number
  side: Vector3
}

/** A line through some corners that it rounds. Places on it are metres from its start. */
export class Line {
  /** Where it needs points to look smooth. */
  readonly marks: number[] = [0]
  length = 0
  private readonly pieces: Piece[] = []

  constructor(stops: readonly Stop[], closed = false, soft = SOFT) {
    const corners = stops.map(([x, y, z]) => new Vector3(x, y, z))
    const bends = corners.map((corner, i) => {
      const before = corners[i - 1] ?? (closed ? corners.at(-1)! : corner)
      const after = corners[i + 1] ?? (closed ? corners[0]! : corner)
      const into = corner.clone().sub(before)
      const out = after.clone().sub(corner)
      const room = 0.499 * Math.min(into.length(), out.length())
      const turn = room > 0 ? into.angleTo(out) : 0
      into.normalize()
      out.normalize()
      if (turn < 1e-3) return { start: corner, end: corner, into, turn: 0, radius: 0, side: out }
      const cut = Math.min((stops[i]![3] ?? soft) * Math.tan(turn / 2), room)
      return {
        start: corner.clone().addScaledVector(into, -cut),
        end: corner.clone().addScaledVector(out, cut),
        into,
        turn,
        radius: cut / Math.tan(turn / 2),
        side: out.clone().addScaledVector(into, -into.dot(out)).normalize(),
      }
    })
    bends.forEach(({ start, end, into, turn, radius, side }, i) => {
      if (turn) {
        const smooth = MathUtils.clamp(Math.round(radius * 50), 1, 4)
        const steps = Math.max(1, Math.round((turn / (Math.PI / 2)) * smooth))
        this.add({ start, along: into, side, radius }, turn * radius, steps)
      }
      const next = bends[i + 1] ?? (closed ? bends[0] : undefined)
      if (!next) return
      const along = next.start.clone().sub(end)
      const length = along.length()
      if (length > 1e-6) this.add({ start: end, along: along.normalize(), side, radius: 0 }, length)
    })
    // The end of a closed line is its start
    if (closed) this.marks.pop()
  }

  private add(piece: Omit<Piece, 'from' | 'length'>, length: number, steps = 1) {
    this.pieces.push({ ...piece, from: this.length, length })
    for (let i = 1; i <= steps; i++) this.marks.push(this.length + (length * i) / steps)
    this.length += length
  }

  at(distance: number): Step {
    const { pieces } = this
    const piece = pieces.find(({ from, length }) => distance < from + length) ?? pieces.at(-1)!
    const { start, along, side, radius, from } = piece
    const gone = distance - from
    // It goes on straight before its start and after its end
    if (!radius || gone < 0) {
      return { place: start.clone().addScaledVector(along, gone), along: along.clone() }
    }
    const angle = gone / radius
    return {
      place: start
        .clone()
        .addScaledVector(along, radius * Math.sin(angle))
        .addScaledVector(side, radius * (1 - Math.cos(angle))),
      along: along.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle)),
    }
  }

  steps(): Step[] {
    return this.marks.map((mark) => this.at(mark))
  }

  /** The first distance where the line passes a height, or a place along or across the car. */
  where(axis: 'x' | 'y' | 'z', value: number): number {
    const steps = this.steps()
    const i = steps.findIndex(({ place }, k) => {
      const next = steps[k + 1]?.place
      return next && (place[axis] - value) * (next[axis] - value) <= 0
    })
    const [a, b] = [steps[i]!.place[axis], steps[i + 1]!.place[axis]]
    return MathUtils.mapLinear(value, a, b, this.marks[i]!, this.marks[i + 1]!)
  }
}

/** An outline whose inside lies to the left when you walk along it. */
export function outline(corners: readonly Corner[], closed = true, soft = SOFT): Dot[] {
  const stops = corners.map(([x, y, radius]): Stop => [x, y, 0, Math.max(radius ?? soft, 1e-4)])
  return new Line(stops, closed, soft)
    .steps()
    .map(({ place, along }) => ({ x: place.x, y: place.y, nx: along.y, ny: -along.x }))
}

const circle = (radius: number, sides: number): Dot[] =>
  Array.from({ length: sides }, (_, i) => {
    const angle = ((i + 0.5) / sides) * Math.PI * 2
    const [nx, ny] = [Math.cos(angle), Math.sin(angle)]
    return { x: nx * radius, y: ny * radius, nx, ny }
  })

const ab = new Vector3()
const ac = new Vector3()

/** Collects corners and triangles; a triangle looks to the side its normals point to. */
class Facets {
  private readonly places: Vector3[] = []
  private readonly normals: Vector3[] = []
  private readonly index: number[] = []

  corner(place: Vector3, normal: Vector3): number {
    this.places.push(place)
    return this.normals.push(normal) - 1
  }

  triangle(a: number, b: number, c: number) {
    const { places, normals, index } = this
    ab.subVectors(places[b]!, places[a]!)
    ac.subVectors(places[c]!, places[a]!)
    ab.cross(ac)
    if (ab.lengthSq() < 1e-16) return
    const facing = ab.dot(normals[a]!) + ab.dot(normals[b]!) + ab.dot(normals[c]!)
    if (facing > 0) index.push(a, b, c)
    else index.push(a, c, b)
  }

  /** Joins two rows of corners with a band. */
  band(a: number[], b: number[], closed: boolean) {
    for (let i = 0; i + (closed ? 0 : 1) < a.length; i++) {
      const next = (i + 1) % a.length
      this.triangle(a[i]!, a[next]!, b[next]!)
      this.triangle(a[i]!, b[next]!, b[i]!)
    }
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry()
    const flat = (list: Vector3[]) => {
      const values = new Float32Array(list.length * 3)
      list.forEach((vector, i) => vector.toArray(values, i * 3))
      return new BufferAttribute(values, 3)
    }
    geometry.setAttribute('position', flat(this.places))
    geometry.setAttribute('normal', flat(this.normals))
    geometry.setIndex(this.index)
    return geometry
  }
}

// ——— Sheets ———

/** What a sheet lies on: a point for every (u, v). */
export interface Surface {
  at: (u: number, v: number) => Vector3
  /** Lines along which the mesh gets corners, because the surface bends there. */
  us?: readonly number[]
  vs?: readonly number[]
  /** Outside is where u turned to v by the left hand points to. */
  flip?: boolean
}

export interface SheetOptions {
  holes?: readonly (readonly Corner[])[]
  /** Width of the rounded edge, and how deep the edge reaches down. */
  edge?: number
  depth?: number
  /** How deep the edges of the holes reach, if not as deep as the others. */
  frame?: number
  /** Distance from the surface. */
  lift?: number
  /** Close it at the back as well, for things seen from both sides. */
  back?: boolean
}

type Flat = Pick<Dot, 'x' | 'y'>

/** Adds dots where an outline crosses the lines of a surface. */
function split(dots: Dot[], us: readonly number[], vs: readonly number[]): Dot[] {
  return dots.flatMap((a, i) => {
    const b = dots[(i + 1) % dots.length]!
    const crossings = [
      ...us.map((u) => (u - a.x) / (b.x - a.x)),
      ...vs.map((v) => (v - a.y) / (b.y - a.y)),
    ]
      .filter((t) => t > 1e-4 && t < 1 - 1e-4)
      .sort((p, q) => p - q)
    const mix = (key: keyof Dot, t: number) => MathUtils.lerp(a[key], b[key], t)
    return [
      a,
      ...crossings.map((t) => ({
        x: mix('x', t),
        y: mix('y', t),
        nx: mix('nx', t),
        ny: mix('ny', t),
      })),
    ]
  })
}

/** Cuts triangles up, so that none crosses the line where `axis` is `at`. */
function slice(points: Flat[], triangles: number[][], axis: 'x' | 'y', at: number): number[][] {
  const cuts = new Map<string, number>()
  const cut = (a: number, b: number) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    const known = cuts.get(key)
    if (known !== undefined) return known
    const [p, q] = [points[a]!, points[b]!]
    const t = (at - p[axis]) / (q[axis] - p[axis])
    const index =
      points.push({ x: MathUtils.lerp(p.x, q.x, t), y: MathUtils.lerp(p.y, q.y, t) }) - 1
    cuts.set(key, index)
    return index
  }
  return triangles.flatMap((triangle) => {
    const sides = triangle.map((i) => {
      const away = points[i]![axis] - at
      return Math.abs(away) < 1e-6 ? 0 : Math.sign(away)
    })
    if (!sides.includes(1) || !sides.includes(-1)) return [triangle]
    // Start with the corner on the line, or else with the one that is alone on its side
    const on = sides.indexOf(0)
    const lone = sides.findIndex(
      (side, i) => side === -sides[(i + 1) % 3]! && side === -sides[(i + 2) % 3]!,
    )
    const [a, b, c] = [0, 1, 2].map((i) => triangle[((on < 0 ? lone : on) + i) % 3]!) as [
      number,
      number,
      number,
    ]
    if (on >= 0) {
      const middle = cut(b, c)
      return [
        [a, b, middle],
        [a, middle, c],
      ]
    }
    const [left, right] = [cut(a, b), cut(a, c)]
    return [
      [a, left, right],
      [left, b, c],
      [left, c, right],
    ]
  })
}

/**
 * A sheet of metal, glass or plastic with an outline, holes and rounded edges that reach down into
 * the gaps around it.
 */
export function sheet(surface: Surface, corners: readonly Corner[], options: SheetOptions = {}) {
  // Deep walls would mirror the sky in the gaps, which have to stay dark
  const { holes = [], edge = 0.005, depth = edge + 0.002, lift = 0, back = false } = options
  const { us = [], vs = [], flip = false } = surface
  const facets = new Facets()
  const e = 0.001

  const frame = ({ x, y }: Flat) => {
    const du = surface.at(x + e, y).sub(surface.at(x - e, y))
    const dv = surface.at(x, y + e).sub(surface.at(x, y - e))
    const normal = du.clone().cross(dv).normalize()
    return { normal: flip ? normal.negate() : normal, du, dv }
  }

  const loops = [corners, ...holes].map((loop, i) => {
    const counterclockwise = ShapeUtils.area(loop.map(([x, y]) => ({ x, y }))) > 0
    const turned = counterclockwise === (i === 0) ? loop : [...loop].reverse()
    const rounded = turned.map(([x, y, radius = edge]): Corner => [x, y, Math.max(radius, edge)])
    const inset = outline(rounded).map((dot) => ({
      ...dot,
      x: dot.x - dot.nx * edge,
      y: dot.y - dot.ny * edge,
    }))
    return split(inset, us, vs)
  })

  // The face, cut along the lines of the surface
  const [contour, ...openings] = loops.map((loop) =>
    loop
      .filter(({ x, y }, k) => {
        const before = loop.at(k - 1)!
        return Math.hypot(x - before.x, y - before.y) > 1e-5
      })
      .map(({ x, y }) => new Vector2(x, y)),
  )
  const points: Flat[] = [contour!, ...openings].flat()
  let triangles: number[][] = ShapeUtils.triangulateShape(contour!, openings)
  for (const u of us) triangles = slice(points, triangles, 'x', u)
  for (const v of vs) triangles = slice(points, triangles, 'y', v)
  for (const side of back ? [1, -1] : [1]) {
    const face = points.map((point) => {
      const { normal } = frame(point)
      const place = surface.at(point.x, point.y)
      place.addScaledVector(normal, side > 0 ? lift : lift - depth)
      return facets.corner(place, normal.multiplyScalar(side))
    })
    for (const [a, b, c] of triangles) facets.triangle(face[a!]!, face[b!]!, face[c!]!)
  }

  // The edge: a quarter circle, the wall, and at the back another quarter circle
  const steps = MathUtils.clamp(Math.round(edge * 70), 1, 3)
  const quarter = Array.from({ length: steps + 1 }, (_, i) => ((i / steps) * Math.PI) / 2)
  loops.forEach((loop, k) => {
    const rings = quarter.map((turn) => ({ turn, down: edge * (1 - Math.cos(turn)) }))
    if (back) {
      for (const turn of quarter)
        rings.push({ turn: turn + Math.PI / 2, down: depth - edge * (1 - Math.sin(turn)) })
    } else rings.push({ turn: Math.PI / 2, down: k ? (options.frame ?? depth) : depth })
    const frames = loop.map((dot) => {
      const { normal, du, dv } = frame(dot)
      const out = du.normalize().multiplyScalar(dot.nx).addScaledVector(dv.normalize(), dot.ny)
      return { normal, out: out.addScaledVector(normal, -normal.dot(out)).normalize() }
    })
    const rows = rings.map(({ turn, down }) =>
      loop.map(({ x, y, nx, ny }, i) => {
        const { normal, out } = frames[i]!
        const reach = edge * Math.sin(turn)
        return facets.corner(
          surface.at(x + nx * reach, y + ny * reach).addScaledVector(normal, lift - down),
          normal.clone().multiplyScalar(Math.cos(turn)).addScaledVector(out, Math.sin(turn)),
        )
      }),
    )
    for (let i = 0; i + 1 < rows.length; i++) facets.band(rows[i]!, rows[i + 1]!, true)
  })
  return facets.build()
}

/** A plane through `origin` that is spanned by two directions, seen with `u` to the right. */
export function plane(origin: Stop, u: Stop, v: Stop, flip = false): Surface {
  const [start, across, up] = [origin, u, v].map(([x, y, z]) => new Vector3(x, y, z)) as [
    Vector3,
    Vector3,
    Vector3,
  ]
  return {
    at: (x, y) => start.clone().addScaledVector(across, x).addScaledVector(up, y),
    flip,
  }
}

/**
 * A profile [distance outwards, height] pulled along a line of the ground plan that runs round the
 * car clockwise, seen from above. `u` is metres along the plan, `v` metres up the profile; `zero`
 * says where they start.
 */
export function moulding(plan: Line, profile: Line, zero: { u: number; v: number }): Surface {
  return {
    at(u, v) {
      const { place, along } = plan.at(u + zero.u)
      const { x: out, y } = profile.at(v + zero.v).place
      return new Vector3(place.x + along.z * out, y, place.z - along.x * out)
    },
    us: plan.marks.map((mark) => mark - zero.u),
    vs: profile.marks.map((mark) => mark - zero.v),
    flip: true,
  }
}

const FACING: Surface = plane([0, 0, 0], [1, 0, 0], [0, 1, 0])

/**
 * A flat piece standing in the xy plane, `depth` thick, with its middle at z = 0. Without `back` it
 * is open where it touches what lies behind.
 */
export function plate(corners: readonly Corner[], depth: number, options: SheetOptions = {}) {
  const edge = Math.min(options.edge ?? SOFT, depth * 0.49)
  return sheet(FACING, corners, { back: true, ...options, edge, depth, lift: depth / 2 })
}

// ——— Bars, tubes and turned parts ———

export interface SweepOptions {
  /** Where the top of the section points to at the start. */
  up?: Stop
  closed?: boolean
  /** Close the ends. */
  caps?: boolean
  /** Scales the section along the way, 0 to 1. */
  size?: (t: number) => number
}

/** Pulls a section along a path. Seen along the path, x of the section is to the right. */
export function sweep(section: Dot[], path: Step[], options: SweepOptions = {}): BufferGeometry {
  const { closed = false, caps = true, size } = options
  const facets = new Facets()
  const up = new Vector3(...((options.up?.slice(0, 3) ?? [0, 1, 0]) as [number, number, number]))
  if (Math.abs(up.dot(path[0]!.along)) > 0.95) up.set(1, 0, 0)
  const ends = caps && !closed
  const rows: number[][] = []
  path.forEach(({ place, along }, i) => {
    up.addScaledVector(along, -up.dot(along)).normalize()
    const height = up.clone()
    const across = along.clone().cross(height)
    const scale = size?.(i / (path.length - 1)) ?? 1
    const ring = (inset: number, shift: number, facing: number) =>
      section.map(({ x, y, nx, ny }) =>
        facets.corner(
          place
            .clone()
            .addScaledVector(across, x * scale - nx * inset)
            .addScaledVector(height, y * scale - ny * inset)
            .addScaledVector(along, shift),
          facing
            ? along.clone().multiplyScalar(facing)
            : across.clone().multiplyScalar(nx).addScaledVector(height, ny),
        ),
      )
    const end = ends ? (i === 0 ? -1 : i === path.length - 1 ? 1 : 0) : 0
    const side = ring(0, -end * SOFT, 0)
    if (!end) {
      rows.push(side)
      return
    }
    const cap = ring(SOFT, 0, end)
    for (let k = 1; k + 1 < cap.length; k++) facets.triangle(cap[0]!, cap[k]!, cap[k + 1]!)
    rows.push(...(end < 0 ? [cap, side] : [side, cap]))
  })
  for (let i = 0; i + 1 < rows.length; i++) facets.band(rows[i]!, rows[i + 1]!, true)
  if (closed) facets.band(rows.at(-1)!, rows[0]!, true)
  return facets.build()
}

/** A bar with the given section (counterclockwise) along some corners. */
export const bar = (
  section: readonly Corner[],
  stops: readonly Stop[],
  options: SweepOptions = {},
) => sweep(outline(section), new Line(stops, options.closed).steps(), options)

/** A round tube along some corners. */
export const tube = (
  stops: readonly Stop[],
  radius: number,
  sides = 6,
  options: SweepOptions = {},
) => sweep(circle(radius, sides), new Line(stops, options.closed, radius * 2.5).steps(), options)

/** A coil spring that stands on y = 0. */
export function coil(radius: number, height: number, turns: number, wire: number): BufferGeometry {
  const steps = turns * 6
  const at = (t: number) =>
    new Vector3(
      Math.cos(t * turns * Math.PI * 2) * radius,
      t * height,
      Math.sin(t * turns * Math.PI * 2) * radius,
    )
  const path = Array.from({ length: steps + 1 }, (_, i) => ({
    place: at(i / steps),
    along: at(i / steps + 1e-3)
      .sub(at(i / steps - 1e-3))
      .normalize(),
  }))
  return sweep(circle(wire, 3), path, { caps: false })
}

/**
 * A shape turned around the y axis. The profile is [distance from the axis, height] and runs
 * upwards on the outside.
 */
export function turned(profile: readonly Corner[], sides = 20, loop = false): BufferGeometry {
  const facets = new Facets()
  const dots = outline(profile, loop)
  const rows = Array.from({ length: sides }, (_, i) => {
    const angle = (i / sides) * Math.PI * 2
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    return dots.map(({ x, y, nx, ny }) =>
      facets.corner(new Vector3(x * cos, y, x * sin), new Vector3(nx * cos, ny, nx * sin)),
    )
  })
  rows.forEach((row, i) => facets.band(row, rows[(i + 1) % sides]!, loop))
  return facets.build()
}

/** A box with soft edges out of 44 triangles, with its middle at 0. */
export function block(width: number, height: number, depth: number, soft = 0.006): BufferGeometry {
  const facets = new Facets()
  const half = [width / 2, height / 2, depth / 2]
  const inset = Math.min(soft, ...half.map((size) => size * 0.9))
  const signs = [-1, 1]
  // Three corners at each end: one for each of the faces that meet there
  const corners = signs.map((sx) =>
    signs.map((sy) =>
      signs.map((sz) =>
        [0, 1, 2].map((axis) => {
          const sign = [sx, sy, sz]
          const at = half.map((size, i) => sign[i]! * (i === axis ? size : size - inset))
          const normal = [0, 0, 0]
          normal[axis] = sign[axis]!
          return facets.corner(
            new Vector3(...(at as [number, number, number])),
            new Vector3(...(normal as [number, number, number])),
          )
        }),
      ),
    ),
  )
  const corner = (sign: number[], axis: number) => corners[sign[0]!]![sign[1]!]![sign[2]!]![axis]!
  for (const axis of [0, 1, 2]) {
    const [b, c] = [(axis + 1) % 3, (axis + 2) % 3] as [number, number]
    const pick = (a: number, u: number, v: number) => {
      const sign = [0, 0, 0]
      sign[axis] = a
      sign[b] = u
      sign[c] = v
      return sign
    }
    for (const side of [0, 1]) {
      // A face, and the four edges that run along this axis
      const face = [pick(side, 0, 0), pick(side, 1, 0), pick(side, 1, 1), pick(side, 0, 1)]
      const [p, q, r, s] = face.map((sign) => corner(sign, axis)) as [
        number,
        number,
        number,
        number,
      ]
      facets.triangle(p, q, r)
      facets.triangle(p, r, s)
      for (const other of [0, 1]) {
        const [near, far] = [pick(0, side, other), pick(1, side, other)]
        facets.triangle(corner(near, b), corner(far, b), corner(far, c))
        facets.triangle(corner(near, b), corner(far, c), corner(near, c))
      }
    }
  }
  for (const sx of [0, 1])
    for (const sy of [0, 1])
      for (const sz of [0, 1]) {
        const sign = [sx, sy, sz]
        facets.triangle(corner(sign, 0), corner(sign, 1), corner(sign, 2))
      }
  return facets.build()
}

/** A plain box for what is too small or too dark to show its edges. */
export const box = (width: number, height: number, depth: number): BufferGeometry =>
  new BoxGeometry(width, height, depth)

/** Gives a shape a colour of its own, for parts that share one material. */
export function tint(geometry: BufferGeometry, color: string): BufferGeometry {
  const { r, g, b } = new Color(color)
  const { count } = geometry.getAttribute('position')
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3)
  return geometry.setAttribute('color', new BufferAttribute(colors, 3))
}

/** Collects the parts of the car, to be welded together by material. */
export class Parts {
  readonly group = new Group()

  add(material: Material, ...geometries: BufferGeometry[]) {
    for (const geometry of geometries) this.group.add(new Mesh(geometry, material))
  }

  /** The same parts on the right, as given, and on the left. */
  both(material: Material, ...geometries: BufferGeometry[]) {
    this.add(material, ...geometries, ...geometries.map(mirror))
  }
}
