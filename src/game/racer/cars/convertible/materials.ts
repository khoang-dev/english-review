import {
  BufferAttribute,
  CanvasTexture,
  Color,
  DoubleSide,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three'
import type { BufferGeometry, Material, MeshStandardMaterialParameters } from 'three'
import { shared } from '../../shared'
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

/** A scarf in the wind: `uv.x` runs from the knot to its loose end. */
function fluttering(material: MeshStandardMaterial) {
  extend(material, 'fluttering', (shader) => {
    shader.uniforms.uTime = shared.uTime
    shader.uniforms.uSpeed = shared.uSpeed
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime, uSpeed;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float loose = uv.x * uv.x * uSpeed;
        float wave = uTime * 17.0 - uv.x * 7.0;
        transformed += loose * vec3(0.05 * sin(wave), 0.09 + 0.045 * sin(wave * 1.3), 0.03);`,
      )
  })
  return material
}

/** Where the pictures lie on the one canvas, as [left, top, width, height] in shares of it. */
const PRINTS = { dial: [0, 0, 0.5, 1], plate: [0.5, 0, 0.5, 0.262] } as const

/** The face of the instruments and the number plate. */
function drawPrints(): CanvasTexture {
  const image = document.createElement('canvas')
  image.width = 512
  image.height = 256
  const pen = image.getContext('2d')!
  pen.fillStyle = '#0b0c0e'
  pen.fillRect(0, 0, 512, 256)
  pen.translate(128, 128)
  pen.strokeStyle = pen.fillStyle = '#f4ecd6'
  for (let i = 0; i <= 40; i++) {
    const angle = Math.PI * (0.75 + (1.5 * i) / 40)
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    const inner = i % 5 ? 104 : 92
    pen.lineWidth = i % 5 ? 3 : 7
    pen.beginPath()
    pen.moveTo(c * inner, s * inner)
    pen.lineTo(c * 116, s * 116)
    pen.stroke()
    pen.font = '700 25px sans-serif'
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    if (i % 5 === 0) pen.fillText(String((i / 5) * 20), c * 72, s * 72)
  }
  pen.rotate(Math.PI * 1.22)
  pen.fillStyle = '#ff6a2a'
  pen.fillRect(-22, -4, 118, 8)
  pen.beginPath()
  pen.arc(0, 0, 15, 0, Math.PI * 2)
  pen.fill()
  pen.setTransform(1, 0, 0, 1, 256, 0)
  pen.strokeStyle = pen.fillStyle = '#e9e6da'
  pen.lineWidth = 3
  pen.strokeRect(5, 5, 246, 57)
  pen.font = '800 45px sans-serif'
  pen.fillText('SUN 1963', 128, 36, 226)
  const texture = new CanvasTexture(image)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** Lays one of the pictures over a flat part whose `uv` runs from 0 to 1. */
export function print(geometry: BufferGeometry, name: keyof typeof PRINTS): BufferGeometry {
  const [left, top, width, height] = PRINTS[name]
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, left + uv.getX(i) * width, 1 - top - (1 - uv.getY(i)) * height)
  return geometry
}

export function createMaterials(paint: Paint) {
  const trims = createTrims()
  // The insides of the wheel openings and of the mouth are seen from both sides
  trims.dark.side = DoubleSide
  // Deep enough to stay red when braking
  trims.taillight.emissive.set('#ff060c')
  const map = drawPrints()
  return {
    ...trims,
    coat: createPaint(paint),
    glass: clear({ color: '#0c1512', opacity: 0.1, side: DoubleSide }, 1),
    cover: clear({ color: '#1a1f24', opacity: 0.05 }, 0.9),
    /** Seats, doors and trim in the colour of `accent`. */
    hide: shaded(new MeshStandardMaterial({ color: paint.accent, roughness: 0.52 })),
    /** Dull things in many colours: cloth, carpet, luggage. */
    cloth: shaded(new MeshStandardMaterial({ roughness: 0.82 })),
    /** Varnished and lacquered things in many colours: wood, helmet, switches. */
    lacquer: shaded(withPassingLights(new MeshStandardMaterial({ roughness: 0.22 }), 0.8)),
    scarf: fluttering(
      new MeshStandardMaterial({ color: '#e8b23a', roughness: 0.7, side: DoubleSide }),
    ),
    prints: new MeshStandardMaterial({
      map,
      emissiveMap: map,
      emissive: '#ffe3b0',
      emissiveIntensity: 0,
      roughness: 0.35,
    }),
  }
}

export type Materials = ReturnType<typeof createMaterials>

/** Vertex colours for the shaded materials; `light` tells how open to the sky a point is. */
export function tint(
  geometry: BufferGeometry,
  color: string,
  light: number | ((at: Vector3) => number) = 1,
): BufferGeometry {
  const { r, g, b } = new Color(color)
  const position = geometry.getAttribute('position')
  const colors = new Float32Array(position.count * 4)
  const at = new Vector3()
  for (let i = 0; i < position.count; i++) {
    const open = typeof light === 'number' ? light : light(at.fromBufferAttribute(position, i))
    colors.set([r, g, b, open], i * 4)
  }
  return geometry.setAttribute('color', new BufferAttribute(colors, 4))
}
