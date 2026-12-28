import { Color, Group, InstancedMesh, Matrix4 } from 'three'
import type { BufferGeometry, Material } from 'three'

/** One way to draw the things of a crowd; the first is for the nearest ones. */
export interface Level {
  geometry: BufferGeometry
  material: Material
  /** Up to how far away it is used, in metres along the road. */
  reach: number
  shadow?: boolean
}

const WHITE = new Color('#ffffff')

/**
 * Many copies of one thing along the road, drawn in one step per level. Only those around the
 * player are handed to the graphics card, again each time the player has moved on a bit.
 */
export class Crowd {
  readonly group = new Group()
  private readonly at: number[] = []
  private readonly matrices: number[] = []
  private readonly tints: number[] = []
  private levels: { mesh: InstancedMesh; reach: number; count: number }[] = []
  private last = Infinity
  private behind = 0
  private step = 1

  add(s: number, matrix: Matrix4, tint = WHITE) {
    this.at.push(s)
    for (const value of matrix.elements) this.matrices.push(value)
    this.tints.push(tint.r, tint.g, tint.b)
  }

  get size() {
    return this.at.length
  }

  /** Call once, when all have been added. */
  draw(...levels: Level[]): this {
    const sorted = [...this.at].sort((a, b) => a - b)
    this.step = levels[0]!.reach / 10
    this.levels = levels.map(({ geometry, material, reach, shadow = false }) => {
      // Room for the most crowded place
      let most = 1
      for (let from = 0, to = 0; to < sorted.length; to++) {
        while (sorted[to]! - sorted[from]! > reach * 2) from++
        most = Math.max(most, to - from + 1)
      }
      const mesh = new InstancedMesh(geometry, material, most)
      mesh.setColorAt(0, WHITE)
      mesh.castShadow = shadow
      mesh.receiveShadow = shadow
      mesh.frustumCulled = false
      this.group.add(mesh)
      return { mesh, reach, count: 0 }
    })
    return this
  }

  /** `behind` is how far back it can be seen, in metres. */
  update(s: number, behind: number) {
    if (Math.abs(s - this.last) < this.step && behind === this.behind) return
    this.last = s
    this.behind = behind
    for (const level of this.levels) level.count = 0
    for (let i = 0; i < this.at.length; i++) {
      const away = this.at[i]! - s
      if (away < -behind) continue
      for (const level of this.levels) {
        if (Math.abs(away) > level.reach) continue
        const to = level.count++
        const matrices = level.mesh.instanceMatrix.array
        const tints = level.mesh.instanceColor!.array
        for (let k = 0; k < 16; k++) matrices[to * 16 + k] = this.matrices[i * 16 + k]!
        for (let k = 0; k < 3; k++) tints[to * 3 + k] = this.tints[i * 3 + k]!
        break
      }
    }
    for (const { mesh, count } of this.levels) {
      mesh.count = count
      mesh.visible = count > 0
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    }
  }
}
