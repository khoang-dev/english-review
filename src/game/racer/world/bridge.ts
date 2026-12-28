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

/** The bridge comes into sight in the last bend of the tunnel. */
const BRIDGE_AHEAD = 560

/** The headland with its tunnel, and the suspension bridge behind it. */
export function createBridge(detail: Detail): WorldPart {
  const group = new Group()
  const stretches = new Stretches()
  const grain = createGrain()
  const tunnelMatter = createMatter({ lamps: 'tunnel', grain })
  const matter = createMatter({ lamps: 'street', grain })
  const lit = createMatter({ lamps: 'street', grain, floodlit: true })
  const thin = createMatter({ lamps: 'street', grain, thin: true })
  const rock = createRock(grain)
  const plant = createPlants(grain)

  function add(mesh: Mesh, from: number, to: number, ahead?: number) {
    group.add(mesh)
    stretches.add(mesh, from, to, ahead)
  }

  // The mountain, seen from far down the coast
  const [tunnelFrom, tunnelTo] = ZONES.tunnel
  const headland = createHeadland(detail.density)
  add(new Mesh(headland.geometry, rock), tunnelFrom, tunnelFrom, 1500)
  add(plant('bush', headland.bushes, 3), tunnelFrom, tunnelFrom, 700)
  add(plant('pine', headland.pines, 4), tunnelFrom, tunnelFrom, 900)

  const inside = new Glows()
  const [front, back, sign] = createPortals(tunnelMatter, inside)
  add(front!, tunnelFrom, tunnelFrom + 10, 900)
  add(sign!, tunnelFrom, tunnelFrom, 900)
  group.add(createTunnel(grain, tunnelMatter, stretches, inside))
  add(inside.build(detail.calm), tunnelFrom, tunnelTo, 700)

  // The way out
  const cutting = createCutting()
  add(back!, tunnelTo, SHORE, 180)
  add(new Mesh(cutting.geometry, rock), tunnelTo, SHORE, 260)
  add(plant('bush', cutting.bushes, 8), tunnelTo, SHORE, 260)
  add(plant('pine', cutting.pines, 9), tunnelTo, SHORE, 260)
  for (const mesh of createApproach(matter)) add(mesh, tunnelTo, SHORE, 260)

  // The bridge
  const lights = new Glows()
  createTowers(lit, lights).forEach((mesh, i) => {
    const at = [...TOWERS, ...ANCHORS][i]!
    add(mesh, at - 25, at + 25, 1300)
  })
  for (const mesh of createCables(thin, lights)) add(mesh, BRIDGE_FROM, BRIDGE_TO, BRIDGE_AHEAD)
  const hangers = hangerStations()
  for (const [from, to] of [
    [BRIDGE_FROM, MIDDLE - 200],
    [MIDDLE - 200, MIDDLE + 200],
    [MIDDLE + 200, BRIDGE_TO],
  ] as const) {
    add(createDeck(from, to, matter), from, to, 700)
    add(createTruss(from, to, matter), from, to, 420)
    add(createRails(from, to, thin), from, to, 700)
    add(createFence(from, to), from, to, 700)
    for (const mesh of createPosts(from, to, thin, hangers)) add(mesh, from, to, 260)
  }
  add(createStreetLamps(matter, lights), tunnelTo + 28, BRIDGE_TO, BRIDGE_AHEAD)
  add(lights.build(detail.calm), tunnelTo + 28, BRIDGE_TO, BRIDGE_AHEAD)
  add(createFoam(grain), TOWERS[0], TOWERS[1], 900)
  const ferry = createFerry(matter)
  const harbour = landAt(MIDDLE + 230, -270, 0)
  ferry.rotation.y = 0.5
  add(ferry, BRIDGE_FROM, BRIDGE_TO, 200)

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
