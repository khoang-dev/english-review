import {
  Color,
  InstancedMesh,
  MathUtils,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  DoubleSide,
} from 'three'
import type { Vector3 } from 'three'

const COUNT = 90
const COLORS = ['#ff5d73', '#ffc02e', '#12a594', '#4dabf7', '#b67df0'].map((c) => new Color(c))

interface Piece {
  position: [number, number, number]
  velocity: [number, number, number]
  spin: number
}

/** A burst of paper that flies up and flutters down. */
export class Confetti {
  readonly mesh = new InstancedMesh(
    new PlaneGeometry(0.2, 0.12),
    new MeshBasicMaterial({ side: DoubleSide }),
    COUNT,
  )
  private pieces: Piece[] = []
  private life = 0
  private readonly dummy = new Object3D()

  constructor() {
    for (let i = 0; i < COUNT; i++) this.mesh.setColorAt(i, COLORS[i % COLORS.length]!)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }

  burst(at: Vector3) {
    this.life = 2.2
    this.mesh.visible = true
    this.pieces = Array.from({ length: COUNT }, () => ({
      position: [at.x, at.y, at.z],
      velocity: [
        MathUtils.randFloatSpread(7),
        MathUtils.randFloat(4, 10),
        MathUtils.randFloatSpread(7),
      ],
      spin: MathUtils.randFloat(4, 12),
    }))
  }

  update(dt: number) {
    if (this.life <= 0) return
    this.life -= dt
    this.mesh.visible = this.life > 0
    this.pieces.forEach(({ position, velocity, spin }, i) => {
      // Paper slows down quickly, then falls gently
      velocity[1] = Math.max(-2.2, velocity[1] - 14 * dt)
      velocity[0] *= 1 - dt
      velocity[2] *= 1 - dt
      for (const axis of [0, 1, 2] as const) position[axis] += velocity[axis] * dt
      this.dummy.position.set(position[0], Math.max(0.05, position[1]), position[2])
      this.dummy.rotation.set(this.life * spin, this.life * spin * 0.7, i)
      this.dummy.scale.setScalar(Math.min(1, this.life * 2))
      this.dummy.updateMatrix()
      this.mesh.setMatrixAt(i, this.dummy.matrix)
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
