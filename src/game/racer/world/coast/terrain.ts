import { BufferAttribute, BufferGeometry, Color, MathUtils, Mesh, Sphere, Vector3 } from 'three'
import type { Material } from 'three'
import { fbm, noise } from './kit'
import { LAND_FROM, LAND_TO, spotAt, theLand } from './land'
import type { Sheet } from './land'
import { addRocks } from './rocks'

/** The land is drawn in pieces of this length. */
const PIECE = 200

const GOLD = new Color('#c7a457')
const OLIVE = new Color('#7d843c')
const GREEN = new Color('#587433')
const HEATH = new Color('#6d6a3a')

/** Colour of the grass: golden and dry on the hills, greener near the road and in hollows. */
export function meadowAt(s: number, x: number, out: Color): Color {
  const broad = fbm(s / 85 + 40, x / 60, 3)
  const small = noise(s / 14, x / 11 + 70)
  const dry = MathUtils.smoothstep(broad + small * 0.35, -0.42, 0.34)
  out.copy(OLIVE).lerp(GOLD, dry)
  out.lerp(GREEN, MathUtils.smoothstep(small - broad * 0.6, 0.15, 0.7) * 0.75)
  return out.lerp(HEATH, MathUtils.smoothstep(noise(s / 37 + 9, x / 29), 0.25, 0.7) * 0.6)
}

/** Points and triangles of all the ground, shared by the pieces. */
export class Pool {
  readonly position: number[] = []
  readonly normal: number[] = []
  readonly color: number[] = []
  readonly kind: number[] = []
  readonly road: number[] = []
  /** Triangles of every piece: all of them, and the few that do from far away. */
  readonly pieces: { near: number[]; far: number[] }[] = []

  piece(s: number) {
    const at = Math.floor((s - LAND_FROM) / PIECE)
    return (this.pieces[at] ??= { near: [], far: [] })
  }

  addSheet(sheet: Sheet) {
    const { rows, columns, side } = sheet
    const first = this.position.length / 3
    const place = new Vector3()
    const color = new Color()
    for (let row = 0, at = 0; row < rows; row++) {
      const s = sheet.sAt(row)
      for (let column = 0; column < columns; column++, at++) {
        const x = sheet.x[at]!
        spotAt(s, x, sheet.y[at]!, place)
        this.position.push(place.x, place.y, place.z)
        this.normal.push(0, 0, 0)
        meadowAt(s, x, color)
        this.color.push(color.r, color.g, color.b)
        const kind = sheet.kind
        this.kind.push(kind[at * 3]!, kind[at * 3 + 1]!, kind[at * 3 + 2]!)
        this.road.push(s, x)
      }
    }
    const weave = (faces: number[], row: number, skip: number) => {
      for (let column = 0; column + 1 < columns; column++) {
        const a = first + row * columns + column
        const c = a + columns * skip
        if (side > 0) faces.push(a, a + 1, c, a + 1, c + 1, c)
        else faces.push(a, c, a + 1, a + 1, c, c + 1)
      }
    }
    // Far away every fourth line of the fine nets is enough
    const skip = sheet.step < 5 ? 4 : 1
    for (let row = 0; row + 1 < rows; row++) {
      const { near, far } = this.piece(sheet.sAt(row))
      weave(near, row, 1)
      if (row % skip === 0) weave(far, row, skip)
    }
  }

  /** A rock with its points in the world; `bare` above 1.5 keeps grass off it. */
  addRock(
    points: readonly Vector3[],
    faces: readonly number[],
    s: number,
    x: number,
    bare: number,
    landmark = false,
  ) {
    const first = this.position.length / 3
    const middle = points[0]!
    const color = meadowAt(s, x, new Color())
    for (const point of points) {
      this.position.push(point.x, point.y, point.z)
      this.normal.push(0, 0, 0)
      this.color.push(color.r, color.g, color.b)
      this.kind.push(bare, 0, 0)
      this.road.push(s - (point.z - middle.z), x + point.x - middle.x)
    }
    const { near, far } = this.piece(s)
    for (const face of faces) near.push(first + face)
    if (landmark) for (const face of faces) far.push(first + face)
  }

  /** Normals from the triangles around every point. */
  smooth() {
    const { position, normal } = this
    const a = new Vector3()
    const b = new Vector3()
    const c = new Vector3()
    for (const { near: faces } of this.pieces) {
      for (let i = 0; i < faces.length; i += 3) {
        const [p, q, r] = [faces[i]! * 3, faces[i + 1]! * 3, faces[i + 2]! * 3]
        a.fromArray(position, p)
        b.fromArray(position, q).sub(a)
        c.fromArray(position, r).sub(a)
        b.cross(c)
        for (const at of [p, q, r]) {
          normal[at]! += b.x
          normal[at + 1]! += b.y
          normal[at + 2]! += b.z
        }
      }
    }
    for (let i = 0; i < normal.length; i += 3) {
      a.fromArray(normal, i).normalize().toArray(normal, i)
    }
  }
}

export interface Piece {
  mesh: Mesh
  from: number
  to: number
  /** The simple version, for a distance. */
  far: boolean
}

export function createTerrain(material: Material, density: number): Piece[] {
  const { sea, near, far } = theLand()
  const pool = new Pool()
  pool.addSheet(sea)
  pool.addSheet(near)
  pool.addSheet(far)
  addRocks(pool, density)
  pool.smooth()
  const attribute = (values: number[], size: number) =>
    new BufferAttribute(new Float32Array(values), size)
  const attributes = {
    position: attribute(pool.position, 3),
    normal: attribute(pool.normal, 3),
    color: attribute(pool.color, 3),
    kind: attribute(pool.kind, 3),
    road: attribute(pool.road, 2),
  }
  return pool.pieces.flatMap(({ near, far }, i) => {
    const from = LAND_FROM + i * PIECE
    const to = Math.min(LAND_TO, from + PIECE)
    return [near, far].map((faces, level) => {
      const geometry = new BufferGeometry()
      for (const [name, values] of Object.entries(attributes)) geometry.setAttribute(name, values)
      geometry.setIndex(new BufferAttribute(new Uint32Array(faces), 1))
      geometry.boundingSphere = new Sphere(spotAt((from + to) / 2, 60, 30), 260)
      const mesh = new Mesh(geometry, material)
      mesh.receiveShadow = level === 0
      return { mesh, from, to, far: level === 1 }
    })
  })
}
