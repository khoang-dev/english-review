import { Group, Mesh } from 'three'
import type { Object3D, Vector3 } from 'three'
import { disposeTree } from '../../dispose'
import { Stretches } from '../kit/stretches'
import { shared } from '../shared'
import { TRACK_FROM, TRACK_TO, ZONES } from '../track'
import type { Detail, WorldPart } from '../types'
import { createSurfaceMaterial } from './road/material'
import { buildRails, createSteel } from './road/rails'
import { createStuds } from './road/studs'
import { buildSurface } from './road/surface'
import { createGrain, createNoise, createNumbers, createRepairs } from './road/textures'
import { createTyreMarks } from './road/tyreMarks'

/** Patterns of the asphalt repeat after this many metres at the latest. */
const PATTERN = 192

/** The road: asphalt with everything painted, worn and mirrored on it, and what guards it. */
export function createRoad(detail: Detail): WorldPart {
  const group = new Group()
  const stretches = new Stretches()
  const textures = {
    uGrain: { value: createGrain() },
    uNoise: { value: createNoise() },
    uRepairs: { value: createRepairs() },
    uMarks: { value: createTyreMarks() },
    uNumbers: { value: createNumbers() },
  }
  const uniforms = {
    ...textures,
    /** The shader measures from here, near the player, where small numbers are exact. */
    uOrigin: { value: 0 },
    uMirror: { value: 0 },
  }

  function add(object: Object3D, origin: Vector3, from: number, to: number, ahead: number) {
    object.position.copy(origin)
    object.updateMatrixWorld()
    object.matrixAutoUpdate = false
    stretches.add(object, from, to, ahead)
    group.add(object)
  }

  const zones = [
    { from: TRACK_FROM, to: ZONES.coast[1], coast: true },
    { from: ZONES.tunnel[0], to: TRACK_TO, coast: false },
  ]
  for (const { from, to, coast } of zones) {
    const material = createSurfaceMaterial(coast, uniforms, detail)
    for (const piece of buildSurface(from, to, coast)) {
      const mesh = new Mesh(piece.geometry, material)
      mesh.receiveShadow = true
      add(mesh, piece.origin, piece.from, piece.to, 1500)
    }
  }

  const steel = createSteel()
  for (const piece of buildRails()) {
    const mesh = new Mesh(piece.geometry, steel)
    mesh.castShadow = mesh.receiveShadow = true
    add(mesh, piece.origin, piece.from, piece.to, 800)
  }

  const studs = createStuds()
  group.add(studs)

  return {
    group,
    update({ s }) {
      stretches.update(s)
      studs.visible = shared.uHeadlights.value > 0.01
      uniforms.uOrigin.value = Math.floor(s / PATTERN - 0.5) * PATTERN
      uniforms.uMirror.value = shared.uHistory.value ? shared.uReflections.value : 0
    },
    dispose() {
      disposeTree(group)
      for (const { value } of Object.values(textures)) value.dispose()
    },
  }
}
