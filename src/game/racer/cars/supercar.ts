import { Color, DoubleSide, Group } from 'three'
import { disposeTree } from '../../dispose'
import { weld } from '../kit/geometry'
import { createPaint, createTrims, dress, setLamps } from '../kit/materials'
import { createWheel } from '../kit/wheels'
import type { CarModel, CarSpec, Paint } from '../types'
import { buildBody, buildGaps } from './supercar/body'
import { buildCabin } from './supercar/cabin'
import { createGrille } from './supercar/grille'
import { FRONT, REAR } from './supercar/lines'
import { buildNose } from './supercar/nose'
import { Parts } from './supercar/shapes'
import { LAMP, PIPES, buildTail } from './supercar/tail'

/** The second colour of a paint: mirrors and stripes. */
const second = ({ accent = '#111318' }: Paint) => ({ color: accent, finish: 'gloss' }) as const

/** Calipers take the second colour too, unless it is so dark that nobody would see them. */
function caliperColor(paint: Paint) {
  const { r, g, b } = new Color(paint.accent ?? '#000000')
  return { color: Math.max(r, g, b) > 0.06 ? paint.accent! : paint.color, finish: 'gloss' } as const
}

function createSupercar(paint: Paint): CarModel {
  const trims = createTrims()
  // Linings are seen from both sides: through the wheel openings, under the bumpers
  trims.dark.side = trims.plastic.side = DoubleSide
  const coat = createPaint(paint)
  const accent = createPaint(second(paint))
  const calipers = createPaint(caliperColor(paint))
  const grille = createGrille()

  const parts = new Parts()
  buildBody(parts, coat, accent, trims)
  buildGaps(parts, trims)
  buildCabin(parts, coat, accent, trims)
  buildNose(parts, coat, grille, trims)
  buildTail(parts, coat, grille, trims)
  const body = weld(parts.group)

  const wheels = [FRONT, REAR].flatMap(({ z, radius, tyre }) =>
    ([1, -1] as const).map((side) => {
      const wheel = createWheel({
        radius,
        width: tyre,
        rim: radius - 0.092,
        style: 'twin',
        trims,
        caliper: calipers,
        side,
        front: z < 0,
      })
      wheel.steer.position.set(side * (z < 0 ? 0.96 : 0.99) - (side * tyre) / 2, radius, z)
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
    tailLights: [LAMP.clone().setX(-LAMP.x), LAMP.clone()],
    size: { length: 4.5, width: 2, height: 1.15 },
    setPaint(next) {
      dress(coat, next)
      dress(accent, second(next))
      dress(calipers, caliperColor(next))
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

export const supercar: CarSpec = {
  id: 'supercar',
  name: 'supercar',
  ipa: 'ˈsuːpərkɑːr',
  meaning: 'siêu xe',
  stats: { speed: 5, boost: 4, handling: 4 },
  sound: { idle: 95, top: 520, growl: 0.45, gears: 7 },
  paints: [
    { name: 'Sunset orange', color: '#ff5a1f', finish: 'pearl', accent: '#111318' },
    { name: 'Racing red', color: '#c80a16', finish: 'gloss', accent: '#ffc21a' },
    { name: 'Lagoon blue', color: '#0a6fd6', finish: 'metallic', accent: '#ff7a1f' },
    { name: 'Lime flash', color: '#8fd400', finish: 'pearl', accent: '#111318' },
    { name: 'Moonlight silver', color: '#aeb7c4', finish: 'metallic', accent: '#d0101c' },
    { name: 'Midnight purple', color: '#3a1466', finish: 'pearl', accent: '#18d6c3' },
    { name: 'Shadow black', color: '#1b1d22', finish: 'matte', accent: '#ff5a1f' },
  ],
  create: createSupercar,
}
