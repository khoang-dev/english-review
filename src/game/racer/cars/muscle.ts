import { DoubleSide, Group, RingGeometry } from 'three'
import { disposeTree } from '../../dispose'
import { part, weld } from '../kit/geometry'
import { createPaint, createTrims, dress, setLamps } from '../kit/materials'
import { createWheel } from '../kit/wheels'
import type { CarModel, CarSpec, Paint } from '../types'
import { buildBody } from './muscle/body'
import { buildCabin } from './muscle/cabin'
import { buildDetails } from './muscle/details'
import { WHEELS } from './muscle/form'
import { buildFront } from './muscle/front'
import { OUTER, PIPES, buildRear } from './muscle/rear'
import { Parts } from './muscle/shapes'

/** The stripes: glossy, or as dull as the paint around them. */
const second = ({ accent, color, finish }: Paint) =>
  ({ color: accent ?? color, finish: finish === 'matte' ? 'matte' : 'gloss' }) as const

const TYRES = [
  { ...WHEELS.front, radius: 0.35, width: 0.26, rim: 0.2275, outside: 0.902 },
  { ...WHEELS.rear, radius: 0.37, width: 0.31, rim: 0.24, outside: 0.94 },
]

function createMuscleCar(paint: Paint): CarModel {
  const trims = createTrims()
  // Linings are seen from both sides: through the wheel openings, under the bumpers
  trims.dark.side = trims.plastic.side = DoubleSide
  const coat = createPaint(paint)
  const stripes = createPaint(second(paint))

  const parts = new Parts()
  buildBody(parts, coat, stripes, trims)
  buildCabin(parts, coat, stripes, trims)
  buildFront(parts, coat, stripes, trims)
  buildRear(parts, coat, stripes, trims)
  buildDetails(parts, coat, stripes, trims)
  const body = weld(parts.group)

  const wheels = TYRES.flatMap(({ z, radius, width, rim, outside }) =>
    ([1, -1] as const).map((side) => {
      const wheel = createWheel({
        radius,
        width,
        rim,
        style: 'classic',
        trims,
        spokes: trims.chrome,
        caliper: trims.dark,
        side,
        front: z < 0,
      })
      // A thin line around the tyre in the colour of the stripes
      const line = rim + (radius - rim) * 0.5
      const ring = new RingGeometry(line - 0.004, line + 0.004, 56).rotateY((side * Math.PI) / 2)
      wheel.spin.add(part(ring, stripes, [side * (width / 2 + 0.0015), 0, 0]))
      wheel.steer.position.set(side * (outside - width / 2), radius, z)
      return wheel
    }),
  )
  const group = new Group()
  group.add(body, ...wheels.map((wheel) => wheel.steer))

  let lights = 0
  let braking = false
  const lamps = () => setLamps(trims, lights, braking)
  lamps()
  return {
    group,
    body,
    wheels,
    exhausts: PIPES.map((end) => end.clone()),
    tailLights: [OUTER.clone().setX(-OUTER.x), OUTER.clone()],
    size: { length: 4.75, width: 1.93, height: 1.32 },
    setPaint(next) {
      dress(coat, next)
      dress(stripes, second(next))
    },
    setLights(on) {
      lights = on
      lamps()
    },
    setBrake(on) {
      braking = on
      lamps()
    },
    dispose() {
      disposeTree(group)
      // Materials of the kit that this car has no part for
      for (const material of Object.values(trims)) material.dispose()
    },
  }
}

export const muscle: CarSpec = {
  id: 'muscle',
  name: 'muscle car',
  ipa: 'ˈmʌsl kɑːr',
  meaning: 'xe cơ bắp (kiểu Mỹ)',
  stats: { speed: 4, boost: 5, handling: 2 },
  sound: { idle: 62, top: 330, growl: 1, gears: 5 },
  paints: [
    { name: 'Midnight blue', color: '#12306b', finish: 'metallic', accent: '#f4f2ea' },
    { name: 'Cherry red', color: '#a80f1d', finish: 'gloss', accent: '#f4f2ea' },
    { name: 'Forest green', color: '#123f2a', finish: 'metallic', accent: '#e6c36a' },
    { name: 'Golden sunset', color: '#f08a12', finish: 'pearl', accent: '#16181d' },
    { name: 'Thunder grey', color: '#3a3e45', finish: 'matte', accent: '#e2571e' },
    { name: 'Pearl white', color: '#eceae2', finish: 'pearl', accent: '#1b3f8f' },
  ],
  create: createMuscleCar,
}
