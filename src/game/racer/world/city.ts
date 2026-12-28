import { Group, Mesh } from 'three'
import type { BufferGeometry, Material } from 'three'
import { disposeTree } from '../../dispose'
import { Stretches } from '../kit/stretches'
import type { Detail, WorldPart } from '../types'
import { createFacadeMaterial } from './city/facade'
import { furnish } from './city/furniture'
import { createGlowMaterial, Glows } from './city/glows'
import { createGround, createGroundMaterial, createLand } from './city/ground'
import { buildHarbour, createWheel } from './city/harbour'
import { buildHouse } from './city/houses'
import type { Kit } from './city/houses'
import { createRooms, createShops } from './city/interiors'
import { StreetLight } from './city/light'
import { createSheets } from './city/neon'
import { createPaintMaterial } from './city/paint'
import { STREET } from './city/place'
import { planHouses, RAILWAY, STANDS } from './city/plan'
import { buildRailway, Train } from './city/railway'
import { Shapes } from './city/shapes'
import { createSignMaterial, Signs } from './city/signs'
import { buildSkyline, createLandmark } from './city/skyline'
import { buildStands, createCrowd } from './city/stands'
import { Walls } from './city/walls'

/** Length of the pieces the street is cut into. */
const STRETCH = 203
/** The town comes into view inside the tunnel, before its end. */
const SEEN_FROM = 1880

const newKit = (light: StreetLight): Kit => ({
  walls: new Walls(),
  shapes: new Shapes(),
  signs: new Signs(),
  tubes: new Signs(),
  glows: new Glows(),
  light,
})

/** The neon city at the end of the race, and its skyline seen from the bridge. */
export function createCity(detail: Detail): WorldPart {
  const { phone, calm, density } = detail
  const group = new Group()
  const stretches = new Stretches()
  const light = new StreetLight()

  const rooms = createRooms()
  const shops = createShops(phone)
  const sheets = createSheets(phone)
  const streetLight: { value: ReturnType<StreetLight['toTexture']> | null } = { value: null }
  const uniforms = { uStreetLight: streetLight, uRooms: { value: rooms }, uShops: { value: shops } }
  const signSheets = {
    uTall: { value: sheets.tall },
    uWide: { value: sheets.wide },
    uDrawings: { value: sheets.drawings },
  }
  const materials = {
    walls: createFacadeMaterial(uniforms, phone ? 'plain' : 'street'),
    towers: createFacadeMaterial(uniforms, 'towers'),
    paint: createPaintMaterial(uniforms),
    signs: createSignMaterial(signSheets, calm),
    tubes: createSignMaterial(signSheets, calm, true),
    glows: createGlowMaterial(calm, phone ? 330 : 560),
    farGlows: createGlowMaterial(calm, 1e5, 0.12),
    ground: createGroundMaterial(uniforms),
  }

  const add = (
    geometry: BufferGeometry,
    material: Material,
    from: number,
    to: number,
    ahead: number,
  ) => {
    const mesh = new Mesh(geometry, material)
    group.add(mesh)
    stretches.add(mesh, from, to, ahead)
    return mesh
  }
  /** Turn what was collected into meshes, visible from `ahead` metres away. */
  const finish = (
    kit: Kit,
    from: number,
    to: number,
    ahead: number,
    detailAhead: number,
    lights = materials.glows,
  ) => {
    add(kit.walls.build(), materials.walls, from, to, ahead)
    add(kit.shapes.build(), materials.paint, from, to, detailAhead)
    if (!kit.signs.empty) add(kit.signs.build(), materials.signs, from, to, ahead)
    if (!kit.tubes.empty) add(kit.tubes.build(), materials.tubes, from, to, ahead).renderOrder = 3
    if (kit.glows.empty) return
    const glows = kit.glows.build(lights)
    group.add(glows)
    stretches.add(glows, from, to, detailAhead)
  }

  const houses = planHouses()
  for (let from = STREET.from; from < STREET.to; from += STRETCH) {
    const to = Math.min(from + STRETCH, STREET.to)
    const kit = newKit(light)
    for (const house of houses) if (house.from >= from && house.from < to) buildHouse(house, kit)
    furnish(from, to, density, kit)
    if (RAILWAY >= from && RAILWAY < to) buildRailway(kit)
    if (STANDS.from >= from && STANDS.from < to) buildStands(kit)
    // The first houses already belong to the skyline
    const far = from < 3800 ? 1700 : phone ? 520 : 760
    finish(kit, from, to, far, phone ? 330 : 560)
    add(createGround(from, to), materials.ground, from, to, from < 3500 ? 1500 : 700)
  }

  const harbour = newKit(light)
  buildHarbour(harbour)
  const wheel = createWheel()
  finish(harbour, SEEN_FROM, STREET.from + 20, 60, 60, materials.farGlows)
  group.add(wheel)
  stretches.add(wheel, SEEN_FROM, STREET.from + 20, 60)

  const towers = new Walls()
  const beacons = new Glows()
  const landmark = createLandmark(towers, beacons)
  buildSkyline(towers, beacons)
  group.add(landmark, beacons.build(materials.farGlows))
  stretches.add(landmark, SEEN_FROM, STREET.to, 0)
  stretches.add(group.children.at(-1)!, SEEN_FROM, STREET.to, 0)
  add(towers.build(), materials.towers, SEEN_FROM, STREET.to, 0)
  add(createLand(), materials.ground, SEEN_FROM, STREET.to, 0)

  const crowd = createCrowd(uniforms, detail)
  group.add(crowd)
  stretches.add(crowd, STANDS.from, STANDS.to, 420)
  const train = new Train(materials.paint)
  group.add(train.group)
  stretches.add(train.group, RAILWAY - 5, RAILWAY + 5, 340)

  streetLight.value = light.toTexture()

  return {
    group,
    update({ s, dt }) {
      stretches.update(s)
      train.update(s, dt)
    },
    dispose() {
      disposeTree(group)
      for (const texture of [rooms, shops, streetLight.value, ...Object.values(sheets)])
        texture?.dispose()
    },
  }
}
