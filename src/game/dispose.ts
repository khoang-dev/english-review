import { InstancedMesh, Line, Mesh, Points } from 'three'
import type { Material, Object3D, Texture } from 'three'

/** Free the GPU memory of everything under `root`, textures included. */
export function disposeTree(root: Object3D) {
  root.traverse((object) => {
    if (!(object instanceof Mesh || object instanceof Points || object instanceof Line)) return
    object.geometry.dispose()
    for (const material of [object.material as Material | Material[]].flat()) {
      if ('map' in material && material.map) (material.map as Texture).dispose()
      material.dispose()
    }
    if (object instanceof InstancedMesh) object.dispose()
  })
}
