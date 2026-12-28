import { BoxGeometry, Mesh } from 'three'
import type { BufferAttribute, BufferGeometry, Material } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createWheel } from '../../kit/wheels'
import type { CarWheel } from '../../types'
import type { Looks } from './looks'
import { WHEEL } from './lines'
import { turned } from './shapes'

/** The kit's off-road rims on mud tyres with blocks that grip round the shoulder. */

const BLOCKS = 19

/** A block of the tread standing on the tyre, narrower at the top; `x` is where it lies across. */
function lug(x: readonly [number, number], long: number, turn: number, skew = 0): BufferGeometry {
  const { radius } = WHEEL
  const [low, high] = [radius - 0.05, radius + 0.006]
  const geometry = new BoxGeometry(x[1] - x[0], high - low, long)
  geometry.translate((x[0] + x[1]) / 2, (low + high) / 2, 0)
  const position = geometry.getAttribute('position') as BufferAttribute
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > radius) position.setX(i, position.getX(i) * 0.93)
    position.setZ(i, position.getZ(i) * (position.getY(i) > radius ? 0.86 : 1))
  }
  geometry.deleteAttribute('uv')
  return geometry.rotateY(skew).rotateX(turn)
}

function createTyre(): BufferGeometry {
  const { radius, rim, width } = WHEEL
  const half = width / 2
  const floor = radius - 0.026
  const parts = [
    turned(
      [
        [rim * 0.97, -half * 0.78],
        [rim + 0.07, -half, 0.09],
        [floor, -half * 0.8, 0.028],
        [floor, half * 0.8, 0.028],
        [rim + 0.07, half, 0.09],
        [rim * 0.97, half * 0.78],
      ],
      28,
    ).rotateZ(-Math.PI / 2),
  ]
  for (let i = 0; i < BLOCKS; i++) {
    const turn = (i / BLOCKS) * Math.PI * 2
    const next = turn + Math.PI / BLOCKS
    parts.push(
      lug([half * 0.5, half * 0.97], 0.088, turn),
      lug([-half * 0.97, -half * 0.5], 0.088, next),
      lug([-half * 0.36, half * 0.36], 0.05, turn + 0.08, 0.5),
    )
  }
  return mergeGeometries(parts)!
}

/** The wheels at the given places, all on the same tyre. */
export function createWheels(
  looks: Looks,
  places: readonly { side: 1 | -1; front: boolean }[],
): CarWheel[] {
  const tyre = createTyre()
  return places.map(({ side, front }) => {
    const { x, ...size } = WHEEL
    const wheel = createWheel({
      ...size,
      style: 'offroad',
      trims: looks,
      spokes: looks.rim,
      caliper: looks.alloy,
      side,
      front,
    })
    wheel.steer.position.set(side * x, size.radius, 0)
    swap(wheel, looks.rubber, tyre)
    return wheel
  })
}

function swap({ spin }: CarWheel, rubber: Material, tyre: BufferGeometry) {
  const old = spin.children.find((mesh) => mesh instanceof Mesh && mesh.material === rubber)
  if (!(old instanceof Mesh)) return
  old.geometry.dispose()
  old.geometry = tyre
}
