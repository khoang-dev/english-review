import { Group, Vector3 } from 'three'
import { disposeTree } from '../../dispose'
import { part, weld } from '../kit/geometry'
import { setLamps } from '../kit/materials'
import type { CarModel, CarSpec, Paint } from '../types'
import { addCockpit } from './formula/cockpit'
import { EXHAUST, addUnderside } from './formula/floor'
import { addHull } from './formula/hull'
import { createLooks } from './formula/looks'
import type { Add } from './formula/looks'
import { addSuspension, createSlick } from './formula/wheels'
import { addFrontWing, addRearWing } from './formula/wings'

function createFormula(paint: Paint): CarModel {
  const { looks, setPaint, dispose } = createLooks(paint)
  const parts = new Group()
  const add: Add = (material, ...geometries) =>
    parts.add(...geometries.map((geometry) => part(geometry, material)))
  addHull(add, looks)
  addUnderside(add, looks)
  addSuspension(add, looks)
  addFrontWing(add, looks)
  const lamp = addRearWing(add, looks)
  addCockpit(add, looks)
  const body = weld(parts)

  const wheels = [true, false].flatMap((front) =>
    ([1, -1] as const).map((side) => createSlick(looks, side, front)),
  )
  const group = new Group()
  group.add(body, ...wheels.map((wheel) => wheel.steer))

  let lights = 0
  let braking = false
  const light = () => {
    setLamps(looks, lights, braking)
    looks.disc.emissiveIntensity = braking ? 0.5 + lights * 1.6 : 0
  }
  light()
  return {
    group,
    body,
    wheels,
    exhausts: [EXHAUST.clone()],
    tailLights: [new Vector3(-lamp.x, lamp.y, lamp.z), lamp],
    size: { length: 5.3, width: 2, height: 1 },
    setPaint,
    setLights(on) {
      lights = on
      light()
    },
    setBrake(on) {
      braking = on
      light()
    },
    dispose() {
      disposeTree(group)
      dispose()
    },
  }
}

export const formula: CarSpec = {
  id: 'formula',
  name: 'racing car',
  ipa: 'ˈreɪsɪŋ kɑːr',
  meaning: 'xe đua',
  stats: { speed: 5, boost: 5, handling: 5 },
  sound: { idle: 140, top: 780, growl: 0.55, gears: 8 },
  paints: [
    { name: 'Electric blue', color: '#0f5bff', finish: 'gloss', accent: '#ffffff' },
    { name: 'Racing red', color: '#d3101c', finish: 'metallic', accent: '#fff2dc' },
    { name: 'Sunset orange', color: '#ff5a14', finish: 'gloss', accent: '#2b1250' },
    { name: 'Emerald green', color: '#04724d', finish: 'metallic', accent: '#f3c24b' },
    { name: 'Pearl white', color: '#eef1f6', finish: 'pearl', accent: '#d81e6a' },
    { name: 'Midnight black', color: '#14161c', finish: 'matte', accent: '#17e0c0' },
  ],
  create: createFormula,
}
