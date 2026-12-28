import { Group, Vector3 } from 'three'
import { disposeTree } from '../../dispose'
import { Shell, part, weld } from '../kit/geometry'
import { createPaint, createTrims, dress, setLamps } from '../kit/materials'
import { createWheel } from '../kit/wheels'
import type { CarModel, Paint } from '../types'

/** A plain coupé out of the kit: stands in for a car, and shows how the kit is used. */
export function createRoughCar(
  paint: Paint,
  {
    length,
    width,
    height,
    radius,
  }: { length: number; width: number; height: number; radius: number },
): CarModel {
  const trims = createTrims()
  const coat = createPaint(paint)
  const l = length / 2
  const half = width / 2 - 0.04
  const front = -l * 0.62
  const rear = l * 0.6
  const belt = height * 0.62
  const arch = (z: number) => ({ z, y: radius, radius: radius + 0.05, flare: 0.04 })

  const shell = new Shell({
    half: [
      [-l, half * 0.78],
      [-l * 0.86, half * 0.95],
      [0, half],
      [l * 0.85, half * 0.97],
      [l, half * 0.86],
    ],
    sill: [
      [-l, 0.24],
      [front, 0.18],
      [rear, 0.18],
      [l, 0.3],
    ],
    waist: [
      [-l, 0.42],
      [0, 0.48],
      [l, 0.6],
    ],
    shoulder: [
      [-l, 0.5],
      [-l * 0.7, belt * 0.88],
      [0, belt * 0.95],
      [rear, belt],
      [l, belt * 0.94],
    ],
    top: [
      [-l, 0.54],
      [-l * 0.7, belt * 0.94],
      [0, belt],
      [rear, belt * 1.03],
      [l, belt * 0.96],
    ],
    tuck: [
      [-l, 0.06],
      [0, 0.09],
      [l, 0.08],
    ],
    lean: [
      [-l, 0.05],
      [0, 0.07],
      [l, 0.05],
    ],
    fillet: 0.08,
    arches: [arch(front), arch(rear)],
  })
  const cabin = new Shell({
    half: [
      [-l * 0.32, half * 0.84],
      [0, half * 0.86],
      [l * 0.72, half * 0.78],
    ],
    sill: [
      [-l * 0.32, belt * 0.9],
      [l * 0.72, belt * 0.9],
    ],
    waist: [
      [-l * 0.32, belt * 0.92],
      [l * 0.72, belt * 0.92],
    ],
    shoulder: [
      [-l * 0.32, belt * 0.95],
      [l * 0.02, height * 0.95],
      [l * 0.3, height * 0.95],
      [l * 0.72, belt],
    ],
    top: [
      [-l * 0.32, belt * 0.96],
      [l * 0.02, height * 0.99],
      [l * 0.25, height],
      [l * 0.72, belt * 1.01],
    ],
    lean: [
      [-l * 0.32, 0.02],
      [l * 0.02, 0.2],
      [l * 0.3, 0.2],
      [l * 0.72, 0.04],
    ],
    fillet: 0.1,
    steps: [60, 8, 10],
  })
  const parts = new Group()
  parts.add(
    part(shell.geometry, coat),
    part(shell.cap('front'), trims.gloss),
    part(shell.cap('back'), trims.gloss),
    part(cabin.geometry, trims.glass),
    part(shell.floor(), trims.dark),
    ...shell.liners().map((geometry) => part(geometry, trims.dark)),
    ...shell.lips().map((geometry) => part(geometry, trims.gloss)),
  )
  const body = weld(parts)

  const wheels = [front, rear].flatMap((z) =>
    ([1, -1] as const).map((side) => {
      const wheel = createWheel({
        radius,
        width: 0.27,
        rim: radius * 0.7,
        style: 'twin',
        trims,
        side,
        front: z < 0,
      })
      wheel.steer.position.set(side * (half - 0.1), radius, z)
      return wheel
    }),
  )
  const group = new Group()
  group.add(body, ...wheels.map((wheel) => wheel.steer))

  let lights = 0
  let braking = false
  return {
    group,
    body,
    wheels,
    exhausts: [new Vector3(-0.4, 0.32, l), new Vector3(0.4, 0.32, l)],
    tailLights: [new Vector3(-half * 0.8, belt * 0.85, l), new Vector3(half * 0.8, belt * 0.85, l)],
    size: { length, width, height },
    setPaint: (next) => dress(coat, next),
    setLights(on) {
      lights = on
      setLamps(trims, lights, braking)
    },
    setBrake(on) {
      braking = on
      setLamps(trims, lights, braking)
    },
    dispose: () => disposeTree(group),
  }
}
