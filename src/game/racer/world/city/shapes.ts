import { BufferAttribute, BufferGeometry, Color } from 'three'
import { lightU, lightV } from './light'
import type { Place } from './place'

/** Glow 1 in the vertex colours means this many times the colour. */
export const GLOW = 12

const TAU = Math.PI * 2

type Triple = readonly [x: number, y: number, z: number]

const facing = ([x, y, z]: Triple, way: number): Triple => [x * way, y * way, z * way]

/**
 * Draws many small solid things into one geometry: posts, ledges, balconies, tanks. Set the place
 * (`at`) and the paint, then add shapes in local metres; everything ends up in one draw call.
 */
export class Shapes {
  private position = new Float32Array(3 * 2048)
  private normal = new Int8Array(4 * 2048)
  private paint = new Uint8Array(4 * 2048)
  private street = new Float32Array(2 * 2048)
  private index = new Uint32Array(6 * 1024)
  private corners = 0
  private indices = 0
  private place!: Place
  private readonly rgba: [number, number, number, number] = [255, 255, 255, 0]
  private readonly tint = new Color()

  get empty() {
    return this.corners === 0
  }

  at(place: Place): this {
    this.place = place
    return this
  }

  /** Colour of the next shapes; `glow` is how many times brighter than lit paint they shine. */
  color(color: string | Color, glow = 0, shade = 1): this {
    this.tint.set(color).multiplyScalar(shade)
    // Square roots keep dark colours smooth in eight bits
    this.rgba[0] = Math.round(Math.sqrt(Math.min(1, this.tint.r)) * 255)
    this.rgba[1] = Math.round(Math.sqrt(Math.min(1, this.tint.g)) * 255)
    this.rgba[2] = Math.round(Math.sqrt(Math.min(1, this.tint.b)) * 255)
    this.rgba[3] = Math.round(Math.min(1, glow / GLOW) * 255)
    return this
  }

  private corner(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
    if ((this.corners + 1) * 3 > this.position.length) this.grow()
    const { origin, x: right, y: up, z: out, s, sx, sz, side, height } = this.place
    const i = this.corners++
    this.position[i * 3] = origin.x + right.x * x + up.x * y + out.x * z
    this.position[i * 3 + 1] = origin.y + right.y * x + up.y * y + out.y * z
    this.position[i * 3 + 2] = origin.z + right.z * x + up.z * y + out.z * z
    this.normal[i * 4] = Math.round((right.x * nx + up.x * ny + out.x * nz) * 127)
    this.normal[i * 4 + 1] = Math.round((right.y * nx + up.y * ny + out.y * nz) * 127)
    this.normal[i * 4 + 2] = Math.round((right.z * nx + up.z * ny + out.z * nz) * 127)
    this.paint.set(this.rgba, i * 4)
    this.street[i * 2] = lightU(s + sx * x + sz * z)
    this.street[i * 2 + 1] = lightV(side, height + y)
    return i
  }

  private grow() {
    const twice = <T extends Float32Array | Int8Array | Uint8Array>(
      old: T,
      make: (n: number) => T,
    ) => {
      const bigger = make(old.length * 2)
      bigger.set(old)
      return bigger
    }
    this.position = twice(this.position, (n) => new Float32Array(n))
    this.normal = twice(this.normal, (n) => new Int8Array(n))
    this.paint = twice(this.paint, (n) => new Uint8Array(n))
    this.street = twice(this.street, (n) => new Float32Array(n))
  }

  private face(a: number, b: number, c: number) {
    if (this.indices + 3 > this.index.length) {
      const bigger = new Uint32Array(this.index.length * 2)
      bigger.set(this.index)
      this.index = bigger
    }
    this.index[this.indices++] = a
    this.index[this.indices++] = b
    this.index[this.indices++] = c
  }

  /** A flat rectangle from its lower left corner, along two edges; seen from the front. */
  quad(
    [x, y, z]: readonly [number, number, number],
    [ux, uy, uz]: readonly [number, number, number],
    [vx, vy, vz]: readonly [number, number, number],
  ): this {
    let nx = uy * vz - uz * vy
    let ny = uz * vx - ux * vz
    let nz = ux * vy - uy * vx
    const size = Math.hypot(nx, ny, nz) || 1
    nx /= size
    ny /= size
    nz /= size
    const a = this.corner(x, y, z, nx, ny, nz)
    const b = this.corner(x + ux, y + uy, z + uz, nx, ny, nz)
    const c = this.corner(x + ux + vx, y + uy + vy, z + uz + vz, nx, ny, nz)
    const d = this.corner(x + vx, y + vy, z + vz, nx, ny, nz)
    this.face(a, b, c)
    this.face(a, c, d)
    return this
  }

  /** A box; leave out the back when it touches a wall. */
  box(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    { back = true, bottom = true } = {},
  ): this {
    const w = x1 - x0
    const h = y1 - y0
    const d = z1 - z0
    this.quad([x0, y0, z1], [w, 0, 0], [0, h, 0])
    this.quad([x1, y0, z1], [0, 0, -d], [0, h, 0])
    this.quad([x0, y0, z0], [0, 0, d], [0, h, 0])
    this.quad([x0, y1, z1], [w, 0, 0], [0, 0, -d])
    if (back) this.quad([x1, y0, z0], [-w, 0, 0], [0, h, 0])
    if (bottom) this.quad([x0, y0, z0], [w, 0, 0], [0, 0, d])
    return this
  }

  /** A box whose top is smaller: `inset` metres on the left, right, front and back. */
  hood(
    [x0, x1, y0, y1, z0, z1]: readonly [number, number, number, number, number, number],
    [left, right, front, rear]: readonly [number, number, number, number],
  ): this {
    const h = y1 - y0
    const w = x1 - x0
    const d = z1 - z0
    const tw = w - left - right
    const td = d - front - rear
    this.patch(
      [x0, y0, z1],
      [x1, y0, z1],
      [x1 - right, y1, z1 - front],
      [x0 + left, y1, z1 - front],
    )
    this.patch([x1, y0, z0], [x0, y0, z0], [x0 + left, y1, z0 + rear], [x1 - right, y1, z0 + rear])
    this.patch(
      [x1, y0, z1],
      [x1, y0, z0],
      [x1 - right, y1, z0 + rear],
      [x1 - right, y1, z1 - front],
    )
    this.patch([x0, y0, z0], [x0, y0, z1], [x0 + left, y1, z1 - front], [x0 + left, y1, z0 + rear])
    if (h > 0) this.quad([x0 + left, y1, z1 - front], [tw, 0, 0], [0, 0, -td])
    return this
  }

  /** Any four corners, against the clock as seen from its front. */
  patch(...points: [Triple, Triple, Triple, Triple]) {
    const [a, b, , d] = points
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
    const v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]] as const
    const n = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ] as const
    const size = Math.hypot(...n) || 1
    const [i, j, k, l] = points.map(([x, y, z]) =>
      this.corner(x, y, z, n[0] / size, n[1] / size, n[2] / size),
    ) as [number, number, number, number]
    this.face(i, j, k)
    this.face(i, k, l)
  }

  /** A round post or cone standing at `x`, `z`; `top` is its upper radius. */
  post(
    x: number,
    z: number,
    y0: number,
    y1: number,
    radius: number,
    top = radius,
    sides = 6,
    lid = true,
  ): this {
    const slope = (radius - top) / (y1 - y0)
    const long = Math.hypot(1, slope)
    let previous = -1
    for (let i = 0; i <= sides; i++) {
      const angle = (i / sides) * TAU
      const sin = Math.sin(angle)
      const cos = Math.cos(angle)
      const a = this.corner(
        x + sin * radius,
        y0,
        z + cos * radius,
        sin / long,
        slope / long,
        cos / long,
      )
      this.corner(x + sin * top, y1, z + cos * top, sin / long, slope / long, cos / long)
      if (previous >= 0) {
        this.face(previous, a, previous + 1)
        this.face(previous + 1, a, a + 1)
      }
      previous = a
    }
    if (lid && top > 0.01) {
      const middle = this.corner(x, y1, z, 0, 1, 0)
      const rim = this.corners
      for (let i = 0; i <= sides; i++) {
        const angle = (i / sides) * TAU
        this.corner(x + Math.sin(angle) * top, y1, z + Math.cos(angle) * top, 0, 1, 0)
      }
      for (let i = 0; i < sides; i++) this.face(middle, rim + i, rim + i + 1)
    }
    return this
  }

  /** A thin bar between two points. */
  rod(
    from: readonly [number, number, number],
    to: readonly [number, number, number],
    radius: number,
    sides = 4,
    lids = false,
  ): this {
    const dx = to[0] - from[0]
    const dy = to[1] - from[1]
    const dz = to[2] - from[2]
    const size = Math.hypot(dx, dy, dz) || 1
    const d = [dx / size, dy / size, dz / size] as const
    // Two directions across the bar
    const flat = Math.abs(d[1]) > 0.9
    let u = flat ? [1, 0, 0] : [d[2], 0, -d[0]]
    const length = Math.hypot(u[0]!, u[1]!, u[2]!)
    u = [u[0]! / length, u[1]! / length, u[2]! / length]
    const v = [
      d[1] * u[2]! - d[2] * u[1]!,
      d[2] * u[0]! - d[0] * u[2]!,
      d[0] * u[1]! - d[1] * u[0]!,
    ]
    const middles = lids ? [from, to].map((p, k) => this.corner(...p, ...facing(d, k * 2 - 1))) : []
    let previous = -1
    for (let i = 0; i <= sides; i++) {
      const angle = ((i + 0.5) / sides) * TAU
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const nx = u[0]! * cos + v[0]! * sin
      const ny = u[1]! * cos + v[1]! * sin
      const nz = u[2]! * cos + v[2]! * sin
      const a = this.corner(
        from[0] + nx * radius,
        from[1] + ny * radius,
        from[2] + nz * radius,
        nx,
        ny,
        nz,
      )
      this.corner(to[0] + nx * radius, to[1] + ny * radius, to[2] + nz * radius, nx, ny, nz)
      if (previous >= 0) {
        this.face(previous, a, previous + 1)
        this.face(previous + 1, a, a + 1)
        if (lids) {
          this.face(middles[0]!, a, previous)
          this.face(middles[1]!, previous + 1, a + 1)
        }
      }
      previous = a
    }
    return this
  }

  /** A ball, or with `squash` a flat or tall one. */
  ball(x: number, y: number, z: number, radius: number, squash = 1, sides = 8, rings = 5): this {
    const first = this.corners
    for (let j = 0; j <= rings; j++) {
      const tilt = (j / rings) * Math.PI
      const ny = Math.cos(tilt)
      const wide = Math.sin(tilt)
      for (let i = 0; i <= sides; i++) {
        const angle = (i / sides) * TAU
        const nx = Math.sin(angle) * wide
        const nz = Math.cos(angle) * wide
        this.corner(x + nx * radius, y + ny * radius * squash, z + nz * radius, nx, ny, nz)
      }
    }
    this.net(first, sides, rings)
    return this
  }

  /** The crown of a tree: a lumpy ball, lighter towards the top. */
  crown(x: number, y: number, z: number, radius: number, color: string, seed: number): this {
    const sides = 11
    const rings = 7
    const first = this.corners
    for (let j = 0; j <= rings; j++) {
      const tilt = (j / rings) * Math.PI
      const ny = Math.cos(tilt)
      const wide = Math.sin(tilt)
      this.color(color, 0, 0.55 + 0.75 * (0.5 + 0.5 * ny) ** 1.5)
      for (let i = 0; i <= sides; i++) {
        const angle = (i / sides) * TAU
        const lump = Math.sin(angle * 4 + j * 2.1 + seed) + Math.sin(angle * 7 - j * 1.7 + seed * 3)
        const r = radius * (1 + 0.11 * lump * wide)
        const nx = Math.sin(angle) * wide
        const nz = Math.cos(angle) * wide
        const dip = ny - 0.18 * lump
        const size = Math.hypot(nx, dip, nz) || 1
        this.corner(x + nx * r, y + ny * r * 0.8, z + nz * r, nx / size, dip / size, nz / size)
      }
    }
    this.net(first, sides, rings)
    return this
  }

  /** Joins rows of corners, from the top to the bottom, into a closed skin. */
  private net(first: number, sides: number, rings: number) {
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < sides; i++) {
        const a = first + j * (sides + 1) + i
        const b = a + sides + 1
        this.face(a, b, a + 1)
        this.face(a + 1, b, b + 1)
      }
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry()
    const n = this.corners
    geometry.setAttribute('position', new BufferAttribute(this.position.slice(0, n * 3), 3))
    geometry.setAttribute('normal', new BufferAttribute(this.normal.slice(0, n * 4), 4, true))
    geometry.setAttribute('paint', new BufferAttribute(this.paint.slice(0, n * 4), 4, true))
    geometry.setAttribute('street', new BufferAttribute(this.street.slice(0, n * 2), 2))
    const index = this.index.slice(0, this.indices)
    geometry.setIndex(new BufferAttribute(n > 65535 ? index : new Uint16Array(index), 1))
    return geometry
  }
}
