import { Group } from 'three'
import { disposeTree } from '../../dispose'
import { weld } from '../kit/geometry'
import type { CarModel, CarSpec, Paint } from '../types'
import { buildBody } from './offroader/body'
import { buildCabin } from './offroader/cabin'
import { buildChassis } from './offroader/chassis'
import { buildFront } from './offroader/front'
import { FRONT, REAR } from './offroader/lines'
import { createLooks, light, repaint } from './offroader/looks'
import { LAMP, PIPES, buildRear } from './offroader/rear'
import { buildRoof } from './offroader/roof'
import { Parts } from './offroader/shapes'
import { createWheels } from './offroader/wheels'

function createOffroader(paint: Paint): CarModel {
  const looks = createLooks(paint)
  const parts = new Parts()
  const places = [FRONT, REAR].flatMap((z) =>
    ([1, -1] as const).map((side) => ({ side, front: z < 0, z })),
  )
  const [spare, ...wheels] = createWheels(looks, [{ side: 1, front: false }, ...places])
  wheels.forEach((wheel, i) => wheel.steer.position.setZ(places[i]!.z))

  for (const build of [buildBody, buildCabin, buildFront, buildRoof, buildChassis])
    build(parts, looks)
  buildRear(parts, looks, spare!.spin)
  const body = weld(parts.group)

  const group = new Group()
  group.add(body, ...wheels.map((wheel) => wheel.steer))

  let lights = 0
  let braking = false
  const lamps = () => light(looks, lights, braking)
  lamps()
  return {
    group,
    body,
    wheels,
    exhausts: PIPES.map((end) => end.clone()),
    tailLights: [LAMP.clone().setX(-LAMP.x), LAMP.clone()],
    size: { length: 4.4, width: 1.96, height: 2.0 },
    setPaint: (next) => repaint(looks, next),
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
      for (const material of Object.values(looks)) material.dispose()
    },
  }
}

export const offroader: CarSpec = {
  id: 'offroader',
  name: 'off-roader',
  ipa: 'ˌɔːfˈroʊdər',
  meaning: 'xe địa hình',
  stats: { speed: 2, boost: 4, handling: 3 },
  sound: { idle: 58, top: 290, growl: 0.7, gears: 5 },
  paints: [
    { name: 'Desert sand', color: '#c2a36b', finish: 'matte', accent: '#1b1c1e' },
    { name: 'Forest green', color: '#2b5540', finish: 'gloss', accent: '#ece6d3' },
    { name: 'Campfire orange', color: '#ee6a12', finish: 'gloss', accent: '#f2ede0' },
    { name: 'Ice blue', color: '#8fbdd3', finish: 'metallic', accent: '#f4f6f7' },
    { name: 'Graphite', color: '#43474e', finish: 'metallic', accent: '#141518' },
    { name: 'Cherry red', color: '#8e1220', finish: 'pearl', accent: '#ece6d3' },
  ],
  create: createOffroader,
}
