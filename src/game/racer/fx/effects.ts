import { Color, Group, Vector3 } from 'three'
import { disposeTree } from '../../dispose'
import { shared } from '../shared'
import type { Detail, Effects } from '../types'
import { Air, zonesAt } from './air'
import { Fireworks } from './fireworks'
import { Lights } from './lights'
import { Nitro } from './nitro'
import { Paper } from './paper'
import { Shards } from './shards'
import { Smoke } from './smoke'
import { createSpace } from './space'
import { createNoise, createPuffs } from './textures'
import { Trails } from './trails'

/** Something that happened since the last picture, in world space. */
interface Event {
  kind: 'burst' | 'sparks' | 'smoke'
  place: Vector3
  direction: Vector3
  color: Color
  amount: number
}

const MOST_EVENTS = 24

/** Fire, light trails, smoke, sparks, confetti and what floats in the air around the player. */
export function createEffects(detail: Detail): Effects {
  const { calm, phone } = detail
  const amount = Math.min(detail.density, phone ? 0.5 : 1)
  const group = new Group()
  const space = createSpace()
  const noise = createNoise()
  const puffs = createPuffs()
  const { uPlayerX, uNight } = shared

  const lights = new Lights(space, Math.round(900 * amount), { calm })
  const sky = new Lights(space, Math.round(1500 * amount), { calm, world: true })
  const smoke = new Smoke(space, puffs, noise, amount, uPlayerX)
  const nitro = new Nitro(space, noise, lights, smoke, detail, uPlayerX)
  const trails = new Trails(space, noise, uNight)
  const shards = new Shards(space, lights, amount, calm)
  const air = new Air(space, amount, calm, uPlayerX)
  const paper = new Paper(space, amount, calm)
  const fireworks = new Fireworks(sky, amount, calm)
  group.add(
    sky.mesh,
    smoke.mist,
    trails.mesh,
    nitro.group,
    smoke.mesh,
    paper.group,
    shards.mesh,
    lights.mesh,
    air.group,
  )

  // Events wait for the next update, when it is known where the player is
  const events = Array.from({ length: MOST_EVENTS }, (): Event => ({
    kind: 'smoke',
    place: new Vector3(),
    direction: new Vector3(),
    color: new Color(),
    amount: 0,
  }))
  let waiting = 0
  let party: number | undefined
  const happen = (kind: Event['kind'], place: Vector3): Event | undefined => {
    const event = events[waiting]
    if (!event) return undefined
    waiting++
    event.kind = kind
    event.place.copy(place)
    return event
  }

  return {
    group,
    attach(car) {
      nitro.attach(car)
      trails.attach(car)
      smoke.uniforms.uTail.value = -car.size.length / 2
    },
    burst(position, color) {
      happen('burst', position)?.color.set(color)
    },
    sparks(position, direction) {
      happen('sparks', position)?.direction.copy(direction).normalize()
    },
    smoke(position, strength) {
      const event = happen('smoke', position)
      if (event) event.amount = strength
    },
    celebrate(s) {
      party = s
    },
    reset() {
      waiting = 0
      party = undefined
      for (const part of [lights, sky, smoke, shards, nitro, trails, paper]) part.reset()
    },
    update(frame) {
      space.update(frame)
      for (let i = 0; i < waiting; i++) {
        const event = events[i]!
        space.enter(event.place, event.place)
        if (event.kind === 'burst') shards.burst(event.place, event.color)
        else if (event.kind === 'smoke') smoke.tyre(event.place, event.amount, frame.dt)
        else shards.sparks(event.place, space.turn(event.direction, event.direction))
      }
      waiting = 0
      if (party !== undefined) {
        paper.celebrate(party)
        fireworks.celebrate(party)
        party = undefined
      }
      // Pictures without time are drawn while loading: show all, so the shaders get ready
      const show = frame.dt === 0
      const zones = zonesAt(frame.s)
      nitro.update(frame, show)
      trails.update(frame, nitro.burn, show)
      smoke.update(zones.city, show)
      air.update(frame, zones, show)
      paper.update(zones.coast, show)
      shards.update(show)
      lights.update(show)
      sky.update(show)
    },
    dispose() {
      disposeTree(group)
      noise.dispose()
      puffs.dispose()
    },
  }
}
