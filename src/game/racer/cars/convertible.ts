import { Group, Vector3 } from 'three'
import { disposeTree } from '../../dispose'
import { weld } from '../kit/geometry'
import { dress, setLamps } from '../kit/materials'
import type { CarModel, CarSpec, Paint } from '../types'
import { AXLES, Body } from './convertible/body'
import { buildCockpit } from './convertible/cockpit'
import { buildDriver } from './convertible/driver'
import { buildFront } from './convertible/front'
import { createMaterials } from './convertible/materials'
import { PIPE, buildLuggage, buildRear, buildSides } from './convertible/rear'
import { Parts } from './convertible/shapes'
import { createWheels } from './convertible/wheels'
import { buildWindscreen } from './convertible/windscreen'

/** An open roadster in the spirit of the 1960s, with a driver, a rack and a suitcase. */
function createConvertible(paint: Paint): CarModel {
  const materials = createMaterials(paint)
  const shape = new Body()
  const parts = new Parts()
  shape.build(parts, materials)
  buildFront(parts, shape, materials)
  const lamp = buildRear(parts, shape, materials)
  buildSides(parts, shape, materials)
  buildWindscreen(parts, shape, materials)
  buildCockpit(parts, shape, materials)
  buildDriver(parts, materials)
  buildLuggage(parts, shape, materials)
  const body = weld(parts.group)
  const wheels = createWheels(materials, AXLES, 0.69)
  const group = new Group()
  group.add(body, ...wheels.map((wheel) => wheel.steer))

  let lights = 0
  let braking = false
  const lamps = () => {
    setLamps(materials, lights, braking)
    materials.taillight.emissiveIntensity *= 0.6
    materials.prints.emissiveIntensity = lights * 0.8
  }
  lamps()
  return {
    group,
    body,
    wheels,
    exhausts: [PIPE.clone().setX(-PIPE.x), PIPE.clone()],
    tailLights: [new Vector3(-lamp.x, lamp.y, lamp.z), lamp],
    size: { length: 4.1, width: 1.68, height: 1.18 },
    setPaint(next) {
      dress(materials.coat, next)
      if (next.accent) materials.hide.color.set(next.accent)
    },
    setLights(on) {
      lights = on
      lamps()
    },
    setBrake(on) {
      braking = on
      lamps()
    },
    dispose: () => disposeTree(group),
  }
}

export const convertible: CarSpec = {
  id: 'convertible',
  name: 'convertible',
  ipa: 'kənˈvɜːrtəbl',
  meaning: 'xe mui trần',
  stats: { speed: 3, boost: 3, handling: 5 },
  sound: { idle: 85, top: 450, growl: 0.35, gears: 6 },
  paints: [
    { name: 'Cherry red', color: '#b5121f', finish: 'gloss', accent: '#e8d9bd' },
    { name: 'Racing green', color: '#15532f', finish: 'gloss', accent: '#b0743c' },
    { name: 'Silver blue', color: '#6f93ad', finish: 'metallic', accent: '#7d2a22' },
    { name: 'Cream white', color: '#efe6d2', finish: 'gloss', accent: '#8a3b22' },
    { name: 'Midnight', color: '#141d3d', finish: 'pearl', accent: '#d9b98a' },
    { name: 'Champagne', color: '#b89a6c', finish: 'metallic', accent: '#5a2a1c' },
  ],
  create: createConvertible,
}
