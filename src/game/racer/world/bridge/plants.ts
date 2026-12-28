import {
  BufferAttribute,
  Color,
  CylinderGeometry,
  Euler,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three'
import type { BufferGeometry, Texture } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { shared } from '../../shared'
import { joined } from './build'
import type { Spot } from './mountain'
import { dice } from './noise'

/** Bushes and umbrella pines on the rock, each kind drawn in one go. */

function tinted(geometry: BufferGeometry, low: string, high: string, from: number, to: number) {
  const position = geometry.getAttribute('position')
  const color = new Float32Array(position.count * 3)
  const mixed = new Color()
  const [dark, light] = [new Color(low), new Color(high)]
  for (let i = 0; i < position.count; i++) {
    const t = Math.max(0, Math.min(1, (position.getY(i) - from) / (to - from)))
    mixed
      .copy(dark)
      .lerp(light, t * t)
      .toArray(color, i * 3)
  }
  geometry.setAttribute('color', new BufferAttribute(color, 3))
  return geometry
}

/** A lumpy ball of leaves. */
function tuft(x: number, y: number, z: number, wide: number, high: number, seed: number) {
  const random = dice(seed)
  const source = new IcosahedronGeometry(1, 1)
  source.deleteAttribute('uv')
  source.deleteAttribute('normal')
  const geometry = mergeVertices(source)
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const lump = random(0.78, 1.16)
    position.setXYZ(
      i,
      x + position.getX(i) * wide * lump,
      y + position.getY(i) * high * lump,
      z + position.getZ(i) * wide * lump,
    )
  }
  geometry.computeVertexNormals()
  return geometry
}

const bush = () =>
  tinted(
    joined([tuft(0, 0.32, 0, 0.62, 0.5, 1), tuft(0.5, 0.2, 0.2, 0.46, 0.34, 2)]),
    '#36441f',
    '#97a552',
    -0.1,
    0.85,
  )

function pine(): BufferGeometry {
  const trunk = new CylinderGeometry(0.13, 0.26, 6.6, 6, 3).translate(0, 3, 0)
  const position = trunk.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const up = position.getY(i) / 6.6
    position.setX(i, position.getX(i) + Math.sin(up * 2.4) * 0.7)
  }
  trunk.deleteAttribute('uv')
  trunk.computeVertexNormals()
  const crown = joined([
    tuft(0.5, 6.7, 0, 2.5, 0.75, 4),
    tuft(2, 6.3, 0.9, 1.6, 0.55, 5),
    tuft(-1.2, 6.2, 0.7, 1.7, 0.55, 6),
    tuft(0.4, 6.1, -1.7, 1.7, 0.55, 7),
  ])
  return joined([
    tinted(trunk, '#5a4032', '#96705a', 0, 6),
    tinted(crown, '#33441f', '#86984a', 5.5, 7.4),
  ])
}

function createLeaves(grain: Texture): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrain = { value: grain }
    shader.uniforms.uHorizon = shared.uHorizon
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLeaf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vLeaf;\nuniform sampler2D uGrain;\nuniform vec3 uHorizon;',
      )
      .replace(
        '#include <normal_fragment_maps>',
        `vec4 leaf = texture2D(uGrain, vLeaf.xy * 0.42 + vLeaf.z * 0.31);
        diffuseColor.rgb *= 0.35 + 1.35 * leaf.g;
        normal = normalize(normal + vec3(leaf.ba - 0.5, 0.0) * 1.7);
        // Leaves let some of the evening light through
        totalEmissiveRadiance += diffuseColor.rgb * mix(uHorizon, vec3(0.5), 0.3)
          * (0.22 + 0.3 * max(0.0, (vec4(normal, 0.0) * viewMatrix).y));`,
      )
  }
  material.customProgramCacheKey = () => 'leaves'
  return material
}

export function createPlants(grain: Texture) {
  const leaves = createLeaves(grain)
  return function plant(kind: 'bush' | 'pine', spots: Spot[], seed: number): InstancedMesh {
    const mesh = new InstancedMesh(kind === 'bush' ? bush() : pine(), leaves, spots.length)
    const random = dice(seed)
    const matrix = new Matrix4()
    const turn = new Quaternion()
    const scale = new Vector3()
    const color = new Color()
    spots.forEach(({ place, size }, i) => {
      turn.setFromEuler(new Euler(random(-0.12, 0.12), random(0, 6.28), random(-0.12, 0.12)))
      scale.set(size, size * random(0.75, 1.15), size)
      mesh.setMatrixAt(i, matrix.compose(place, turn, scale))
      mesh.setColorAt(i, color.setHSL(random(0.1, 0.27), 0.25, random(0.55, 0.95)))
    })
    return mesh
  }
}
