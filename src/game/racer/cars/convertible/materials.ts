import { CanvasTexture, Color, MeshStandardMaterial, SRGBColorSpace } from 'three'
import type { BufferGeometry, Material, MeshStandardMaterialParameters, Vector3 } from 'three'
import { BufferAttribute, Vector3 as Point3 } from 'three'
import { createPaint, createTrims, withPassingLights } from '../../kit/materials'
import type { Paint } from '../../types'

/** Materials of the roadster: those of the kit, and glass, leather and wood of its own. */

type Compile = Material['onBeforeCompile']

/** Adds a change to the shader on top of the ones a material already has. */
function extend(material: Material, key: string, change: Compile) {
  const before = material.onBeforeCompile
  const name = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer)
    change(shader, renderer)
  }
  material.customProgramCacheKey = () => `${name} ${key}`
}

/**
 * Vertex colours whose alpha says how much of the sky reaches a point: the depths of the cockpit
 * and of the lamps are dark, although nothing here casts a real soft shadow.
 */
function shaded<T extends MeshStandardMaterial>(material: T): T {
  material.vertexColors = true
  extend(material, 'shaded', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <aomap_fragment>',
      `#include <aomap_fragment>
      reflectedLight.indirectDiffuse *= vColor.a;
      reflectedLight.indirectSpecular *= vColor.a * vColor.a;
      reflectedLight.directDiffuse *= 0.4 + 0.6 * vColor.a;
      reflectedLight.directSpecular *= vColor.a;`,
    )
  })
  return material
}

/** Clear glass: what it mirrors covers what is behind it, everything else shines through. */
function clear(options: MeshStandardMaterialParameters, reflection: number) {
  const material = withPassingLights(
    new MeshStandardMaterial({ roughness: 0.03, metalness: 0, transparent: true, ...options }),
    1.4,
  )
  extend(material, 'clear', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `{
        vec3 mirrored = totalSpecular * ${reflection.toFixed(2)};
        outgoingLight += mirrored - totalSpecular;
        float cover = max(mirrored.r, max(mirrored.g, mirrored.b));
        diffuseColor.a = clamp(opacity + cover, 0.0, 1.0);
        outgoingLight /= max(diffuseColor.a, 0.001);
      }
      #include <opaque_fragment>`,
    )
  })
  return material
}

function canvas(width: number, height: number, draw: (pen: CanvasRenderingContext2D) => void) {
  const image = document.createElement('canvas')
  image.width = width
  image.height = height
  draw(image.getContext('2d')!)
  const texture = new CanvasTexture(image)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function createMaterials(paint: Paint) {
  const trims = createTrims()
  return {
    ...trims,
    coat: createPaint(paint),
    glass: clear({ color: '#0c1512', opacity: 0.1 }, 1),
    cover: clear({ color: '#1a1f24', opacity: 0.06 }, 0.9),
    /** Seats, doors and trim in the colour of `accent`. */
    hide: shaded(new MeshStandardMaterial({ color: paint.accent, roughness: 0.52 })),
    /** Dull things in many colours: cloth, carpet, luggage. */
    cloth: shaded(new MeshStandardMaterial({ roughness: 0.82 })),
    /** Varnished and lacquered things in many colours: wood, helmet, switches. */
    lacquer: shaded(withPassingLights(new MeshStandardMaterial({ roughness: 0.22 }), 0.8)),
  }
}

export type Materials = ReturnType<typeof createMaterials>

/**
 * Vertex colours for the shaded materials: `light` tells how open to the sky a point is, 0 to 1.
 */
export function tint(
  geometry: BufferGeometry,
  color: string,
  light: number | ((at: Vector3, normal: Vector3) => number) = 1,
): BufferGeometry {
  const { r, g, b } = new Color(color)
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const colors = new Float32Array(position.count * 4)
  const at = new Point3()
  const facing = new Point3()
  for (let i = 0; i < position.count; i++) {
    const open =
      typeof light === 'number'
        ? light
        : light(at.fromBufferAttribute(position, i), facing.fromBufferAttribute(normal, i))
    colors.set([r, g, b, open], i * 4)
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 4))
  return geometry
}

export { canvas }
