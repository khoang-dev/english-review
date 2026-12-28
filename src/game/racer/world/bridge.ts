import { Group, Mesh } from 'three'
import { disposeTree } from '../../dispose'
import { Stretches } from '../kit/stretches'
import { landAt, ZONES } from '../track'
import type { Detail, WorldPart } from '../types'
import { createCables, createRails } from './bridge/cables'
import { createDeck, createFence, createPosts, createStreetLamps, createTruss } from './bridge/deck'
import { Glows } from './bridge/glow'
import { createMatter } from './bridge/matter'
import { createCutting, createHeadland, SHORE } from './bridge/mountain'
import { ANCHORS, BRIDGE_FROM, BRIDGE_TO, hangerStations, MIDDLE, TOWERS } from './bridge/plan'
import { createPlants } from './bridge/plants'
import { createApproach, createPortals } from './bridge/portal'
import { createRock } from './bridge/rock'
import { createGrain } from './bridge/textures'
import { createTowers } from './bridge/towers'
import { createFerry, createFoam } from './bridge/water'
import { createTunnel } from './tunnel'

/** From here on, in the last bend of the tunnel, the bridge can be seen. */
const SIGHT = 1750

/** The headland with its tunnel, and the suspension bridge behind it. */
export function createBridge(detail: Detail): WorldPart {
  const group = new Group()
  const stretches = new Stretches()
  const grain = createGrain()
  const tunnelMatter = createMatter({ lamps: 'tunnel', grain })
  const portalMatter = createMatter({ lamps: 'tunnel', grain, floodlit: true })
  const matter = createMatter({ lamps: 'street', grain })
  const lit = createMatter({ lamps: 'street', grain, floodlit: true })
  const thin = createMatter({ lamps: 'street', grain, thin: true })
  const rock = createRock(grain)
  const plant = createPlants(grain)

  function add(mesh: Mesh, from: number, to: number, ahead: number) {
    group.add(mesh)
    stretches.add(mesh, from, to, ahead)
  }
  /** Something behind the tunnel: hidden until the way out comes into sight. */
  const addBehind = (mesh: Mesh, from: number, to: number, ahead = 1300) =>
    add(mesh, from, to, Math.min(ahead, from - SIGHT))

  // The mountain, seen from far down the coast
  const [tunnelFrom, tunnelTo] = ZONES.tunnel
  const headland = createHeadland(detail.density)
  add(new Mesh(headland.geometry, rock), tunnelFrom, tunnelFrom, 1500)
  add(plant('bush', headland.bushes, 3), tunnelFrom, tunnelFrom, 700)
  add(plant('pine', headland.pines, 4), tunnelFrom, tunnelFrom, 900)

  const inside = new Glows()
  const [front, back, sign] = createPortals(portalMatter, inside)
  add(front!, tunnelFrom, tunnelFrom + 10, 900)
  add(sign!, tunnelFrom, tunnelFrom, 900)
  group.add(createTunnel(grain, tunnelMatter, stretches, inside))
  add(inside.build(detail.calm), tunnelFrom, tunnelTo, 700)

  // The way out
  const cutting = createCutting()
  addBehind(back!, tunnelTo, SHORE)
  addBehind(new Mesh(cutting.geometry, rock), tunnelTo, SHORE)
  addBehind(plant('bush', cutting.bushes, 8), tunnelTo, SHORE)
  addBehind(plant('pine', cutting.pines, 9), tunnelTo, SHORE)
  for (const mesh of createApproach(matter)) addBehind(mesh, tunnelTo, SHORE)

  // The bridge
  const lights = new Glows()
  createTowers(lit, lights).forEach((mesh, i) => {
    const at = [...TOWERS, ...ANCHORS][i]!
    addBehind(mesh, at - 25, at + 25)
  })
  for (const mesh of createCables(thin, lights)) addBehind(mesh, BRIDGE_FROM, BRIDGE_TO)
  const hangers = hangerStations()
  for (const [from, to] of [
    [BRIDGE_FROM, MIDDLE - 200],
    [MIDDLE - 200, MIDDLE + 200],
    [MIDDLE + 200, BRIDGE_TO],
  ] as const) {
    addBehind(createDeck(from, to, matter), from, to, 700)
    addBehind(createTruss(from, to, matter), from, to, 420)
    addBehind(createRails(from, to, thin), from, to, 700)
    addBehind(createFence(from, to), from, to, 700)
    for (const mesh of createPosts(from, to, thin, hangers)) addBehind(mesh, from, to, 260)
  }
  addBehind(createStreetLamps(matter, lights), tunnelTo + 28, BRIDGE_TO)
  addBehind(lights.build(detail.calm), tunnelTo + 28, BRIDGE_TO)
  addBehind(createFoam(grain), TOWERS[0], TOWERS[1], 400)
  const ferry = createFerry(matter)
  const harbour = landAt(MIDDLE + 230, -270, 0)
  ferry.rotation.y = 0.5
  addBehind(ferry, BRIDGE_FROM, BRIDGE_TO)

  return {
    group,
    update({ s, time }) {
      stretches.update(s)
      if (!ferry.visible) return
      // Slow swell, slow journey
      const way = ((time * 3) % 260) - 130
      ferry.position.set(
        harbour.x - Math.sin(0.5) * way,
        Math.sin(time * 0.5) * 0.15,
        harbour.z - Math.cos(0.5) * way,
      )
    },
    dispose() {
      disposeTree(group)
      grain.dispose()
    },
  }
}
