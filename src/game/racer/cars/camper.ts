import { Group } from 'three'
import type { Material } from 'three'
import { disposeTree } from '../../dispose'
import { softBox, weld } from '../kit/geometry'
import { dress, setLamps } from '../kit/materials'
import type { CarModel, CarSpec, Paint } from '../types'
import { buildCabin } from './camper/cabin'
import { Parts, mount } from './camper/forms'
import { buildLoad } from './camper/load'
import { createLooks, second } from './camper/looks'
import type { Looks } from './camper/looks'
import { buildNose } from './camper/nose'
import { AXLES, buildShell } from './camper/shell'
import { sideS, skinAt } from './camper/skin'
import { LAMP, PIPES, buildTail } from './camper/tail'
import { RADIUS, createWheel } from './camper/wheels'

/** Handles of the doors, and the rail the sliding door runs in. */
function buildDoors(parts: Parts, { chrome, dark }: Looks) {
  for (const z of [-0.97, -0.72]) {
    const at = (lift: number, dz = 0) => skinAt(sideS(z + dz, 0.995), 0.995, lift)
    parts.both(
      chrome,
      mount(softBox(0.13, 0.022, 0.02, 0.009, 1), at(0.03)),
      mount(softBox(0.032, 0.036, 0.034, 0.012, 1), at(0.012, -0.045)),
    )
  }
  const rail = (height: number, depth: number, lift: number) =>
    mount(softBox(0.78, height, depth, 0.005, 1), skinAt(sideS(0.92, 1.03), 1.03, lift))
  parts.both(dark, rail(0.022, 0.012, -0.002))
  parts.both(chrome, rail(0.007, 0.012, 0.0015))
}

function createCamper(paint: Paint): CarModel {
  const looks = createLooks(paint)
  const parts = new Parts()
  buildShell(parts, looks)
  buildDoors(parts, looks)
  buildCabin(parts, looks)
  buildNose(parts, looks)
  buildTail(parts, looks)
  buildLoad(parts, looks)
  const body = weld(parts.group)
  const wheels = AXLES.flatMap((z) =>
    ([1, -1] as const).map((side) => {
      const wheel = createWheel(looks, side, z < 0)
      wheel.steer.position.set(side * 0.72, RADIUS, z)
      return wheel
    }),
  )
  const group = new Group()
  group.add(body, ...wheels.map((wheel) => wheel.steer))

  let lights = 0
  let braking = false
  const lamps = () => {
    setLamps(looks, lights, braking)
    // Big lamps with a red print: less is enough, and they stay red
    looks.taillight.emissiveIntensity = braking ? 3 : 0.45 + lights * 0.75
    looks.cabin.emissiveIntensity = lights * 0.85
    // The string of lamps at the rear window shares this glass
    looks.indicator.emissiveIntensity = 0.3 + lights * 2.2
  }
  lamps()
  return {
    group,
    body,
    wheels,
    exhausts: PIPES.map((end) => end.clone()),
    tailLights: [LAMP.clone().setX(-LAMP.x), LAMP.clone()],
    size: { length: 4.4, width: 1.76, height: 2.3 },
    setPaint(next) {
      dress(looks.coat, next)
      dress(looks.top, second(next))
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
      for (const material of Object.values(looks) as Material[]) material.dispose()
    },
  }
}

export const camper: CarSpec = {
  id: 'camper',
  name: 'camper van',
  ipa: 'ˈkæmpər væn',
  meaning: 'xe cắm trại',
  stats: { speed: 2, boost: 5, handling: 3 },
  sound: { idle: 52, top: 240, growl: 0.6, gears: 4 },
  paints: [
    { name: 'Ocean teal', color: '#1d8f95', finish: 'gloss', accent: '#f6efe0' },
    { name: 'Mustard yellow', color: '#e2a21b', finish: 'gloss', accent: '#f8f1e2' },
    { name: 'Coral pink', color: '#f0716a', finish: 'gloss', accent: '#fff3e2' },
    { name: 'Fresh mint', color: '#7fcdab', finish: 'gloss', accent: '#fdfaf0' },
    { name: 'Sky blue', color: '#4f9fdb', finish: 'gloss', accent: '#f7f4ec' },
    { name: 'Cherry red', color: '#b5121f', finish: 'gloss', accent: '#f4e8d0' },
    { name: 'Night surf', color: '#1d2b57', finish: 'metallic', accent: '#f3b48c' },
  ],
  create: createCamper,
}
