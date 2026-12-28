import { Group, MathUtils, Mesh, Vector3 } from 'three'
import { disposeTree } from '../../dispose'
import { Stretches } from '../kit/stretches'
import { shared } from '../shared'
import type { Detail, WorldPart } from '../types'
import { createRoadBehind, sketchMouth } from './coast/behind'
import { createGulls } from './coast/gulls'
import { sketchHarbour } from './coast/harbour'
import { sketchHouses } from './coast/houses'
import { Sketch } from './coast/kit'
import { LAND_FROM, LAND_TO } from './coast/land'
import {
  createFoliageMaterial,
  createGrain,
  createGroundMaterial,
  createPaintedMaterial,
} from './coast/materials'
import { createPalms } from './coast/palms'
import { createPlants } from './coast/plants'
import { Lights, sketchProps } from './coast/props'
import { createSurf } from './coast/surf'
import { createTerrain } from './coast/terrain'
import { createTrees } from './coast/trees'

/** The garage looks around at the start: what lies behind is hidden only after this distance. */
const LOOK_BACK = 150
/** Land further ahead than this is drawn with fewer triangles. */
const FINE = { screen: 160, phone: 90 }

/** The coast road at golden hour: cliffs, beaches and the sea on the left, hills on the right. */
export function createCoast(detail: Detail): WorldPart {
  const group = new Group()
  const evening = { value: 0 }
  const grain = createGrain()
  const foliage = createFoliageMaterial()
  const painted = createPaintedMaterial(grain, evening)
  const stretches = new Stretches()
  const view = new Vector3()
  const fine = detail.phone ? FINE.phone : FINE.screen
  const add = (mesh: Mesh, from: number, to: number, ahead?: number) => {
    group.add(mesh)
    stretches.add(mesh, from, Math.max(to, LOOK_BACK), ahead)
  }

  const land = createTerrain(createGroundMaterial(grain), detail.density)
  for (const { mesh } of land) group.add(mesh)
  for (const { mesh, from, to } of createSurf(grain)) add(mesh, from, to, 1300)

  // Houses in two parts, and all the rest that people made
  const lights = new Lights()
  for (const [from, to] of [
    [LAND_FROM, 500],
    [500, 1000],
    [1000, LAND_TO],
  ] as const) {
    const sketch = new Sketch()
    sketchHouses(sketch, from, to)
    add(new Mesh(sketch.geometry(), painted), from, to)
  }
  const props = new Sketch()
  sketchHarbour(props, lights.add)
  sketchMouth(props, lights)
  group.add(sketchProps(props, lights))
  const built = new Mesh(props.geometry(), painted)
  built.castShadow = true
  built.receiveShadow = true
  built.frustumCulled = false
  group.add(built, lights.mesh(evening), createGulls(detail.phone ? 12 : 26))

  const roadBehind = createRoadBehind(painted)
  group.add(roadBehind)

  const crowds = [
    createPalms(foliage, detail),
    ...createTrees(foliage, detail),
    ...createPlants(foliage, detail),
  ]
  for (const crowd of crowds) group.add(crowd.group)

  return {
    group,
    update({ s, day, camera }) {
      group.visible = s < LAND_TO + 40
      if (!group.visible) return
      evening.value = MathUtils.smoothstep(day, 0.02, 0.3)
      stretches.update(s)
      // Only the garage turns the camera around
      const ahead = camera.getWorldDirection(view).dot(shared.uForward.value) > 0.7
      const behind = ahead ? 45 : 420
      roadBehind.visible = !ahead && s < LOOK_BACK
      for (const { mesh, from, to, far } of land)
        mesh.visible = to > s - behind && from > s + fine === far
      for (const crowd of crowds) crowd.update(s, behind)
    },
    dispose() {
      disposeTree(group)
      grain.dispose()
    },
  }
}
