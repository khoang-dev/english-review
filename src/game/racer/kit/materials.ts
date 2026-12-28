import { Color, MeshPhysicalMaterial, MeshStandardMaterial } from 'three'
import type { MeshStandardMaterialParameters } from 'three'
import { shared } from '../shared'
import type { Paint } from '../types'

/**
 * Materials of the cars. Reflections of the sky come from `scene.environment`; lamps and neon
 * signs that pass by are worked out in the shader (`withPassingLights`), which is what makes the
 * paint come alive in the tunnel and the city.
 */

const PASSING_PARS = /* glsl */ `
  uniform float uTravel, uPlayerX, uLamps, uLampSpacing, uLampHeight, uNeon;
  uniform vec3 uPlayer, uForward, uRight, uLampColor;
  float passHash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  /** Light from the lamps above and the signs at both sides that arrives along ray. */
  vec3 passingLights(vec3 place, vec3 ray) {
    vec3 from = place - uPlayer;
    float along = dot(from, uForward) + uTravel;
    float side = dot(from, uRight) + uPlayerX;
    float f = dot(ray, uForward), r = dot(ray, uRight), u = ray.y;
    vec3 light = vec3(0.0);
    if (uLamps > 0.0 && u > 0.04) {
      float t = (uLampHeight - from.y) / u;
      float soft = 0.05 + t * 0.012;
      float x = abs(side + r * t) - 3.4;
      float s = 1.0 - abs(fract((along + f * t) / uLampSpacing) - 0.5) * 2.0;
      float strip = smoothstep(0.42 + soft, 0.42 - soft, abs(x)) * smoothstep(0.62 + soft, 0.62 - soft, s);
      light += uLampColor * strip * uLamps * 7.0 * exp(-t * 0.03);
    }
    if (uNeon > 0.0 && abs(r) > 0.08) {
      float wall = r > 0.0 ? 17.0 : -17.0;
      float t = (wall - side) / r;
      float s = (along + f * t) / 11.0;
      float height = from.y + u * t;
      float cell = floor(s) + (r > 0.0 ? 0.0 : 57.0);
      float pick = passHash(cell);
      vec3 hue = 0.55 + 0.45 * cos(6.2831 * (pick + vec3(0.0, 0.36, 0.62)));
      float low = 2.0 + 5.0 * passHash(cell + 7.0);
      float sign = smoothstep(0.08, 0.2, fract(s)) * smoothstep(0.92, 0.8, fract(s));
      sign *= smoothstep(low - 1.0, low, height) * smoothstep(low + 7.0, low + 5.0, height);
      light += hue * hue * sign * step(0.3, passHash(cell + 3.0)) * uNeon * 3.2 * exp(-t * 0.012);
    }
    return light;
  }
`

const PASSING_LIGHT = /* glsl */ `
  {
    #ifdef USE_CLEARCOAT
      vec3 passNormal = clearcoatNormal;
      float passAmount = clearcoatDielectricF0Fix;
    #else
      vec3 passNormal = normal;
      float passAmount = 1.0;
    #endif
    vec3 passView = normalize(vViewPosition);
    vec3 passRay = inverseTransformDirection(reflect(-passView, passNormal), viewMatrix);
    vec3 passPlace = cameraPosition - inverseTransformDirection(passView, viewMatrix) * length(vViewPosition);
    float passFresnel = 0.05 + 0.95 * pow(1.0 - saturate(dot(passView, passNormal)), 5.0);
    outgoingLight += passingLights(passPlace, passRay) * passFresnel * passAmount;
  }
`

/** Mirror passing lamps and signs in a glossy material. */
export function withPassingLights<T extends MeshStandardMaterial>(material: T, amount = 1): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTravel: shared.uTravel,
      uPlayerX: shared.uPlayerX,
      uLamps: shared.uLamps,
      uLampSpacing: shared.uLampSpacing,
      uLampHeight: shared.uLampHeight,
      uLampColor: shared.uLampColor,
      uNeon: shared.uNeon,
      uPlayer: shared.uPlayer,
      uForward: shared.uForward,
      uRight: shared.uRight,
    })
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PASSING_PARS}`)
      .replace(
        '#include <opaque_fragment>',
        `${PASSING_LIGHT.replace('clearcoatDielectricF0Fix', '1.0').replace(
          'passFresnel * passAmount',
          `passFresnel * passAmount * ${amount.toFixed(2)}`,
        )}\n#include <opaque_fragment>`,
      )
  }
  material.customProgramCacheKey = () => `passing-lights-${amount}`
  return material
}

const FINISH = {
  gloss: { metalness: 0, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.03 },
  metallic: { metalness: 0.62, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.03 },
  pearl: { metalness: 0.3, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03 },
  matte: { metalness: 0.35, roughness: 0.58, clearcoat: 0.12, clearcoatRoughness: 0.6 },
} as const

/** Car paint: colour under a glossy clear coat. */
export function createPaint({ color, finish }: Pick<Paint, 'color' | 'finish'>) {
  const material = withPassingLights(new MeshPhysicalMaterial({ color, ...FINISH[finish] }), 1.6)
  dress(material, { color, finish })
  return material
}

/** Repaint: change colour and finish of a paint material. */
export function dress(material: MeshPhysicalMaterial, { color, finish }: Omit<Paint, 'name'>) {
  material.color.set(color)
  Object.assign(material, FINISH[finish])
  // A second colour that shows where you look along the surface
  material.sheen = finish === 'pearl' ? 0.6 : 0
  material.sheenRoughness = 0.35
  material.sheenColor.set(color).offsetHSL(0.09, 0.1, 0.18)
  material.needsUpdate = true
}

/** Everything on a car that isn't painted. Make one set per car, so it can be freed with it. */
export function createTrims() {
  const make = (options: MeshStandardMaterialParameters) => new MeshStandardMaterial(options)
  return {
    /** Tinted windows, dark from outside. */
    glass: withPassingLights(make({ color: '#0b0f16', roughness: 0.04, metalness: 0.2 }), 1.4),
    /** Shiny black: grilles, pillars, splitters. */
    gloss: withPassingLights(make({ color: '#08090b', roughness: 0.16, metalness: 0.1 })),
    /** Dull black plastic and everything that lies in the dark. */
    plastic: make({ color: '#15171a', roughness: 0.78, metalness: 0 }),
    dark: make({ color: '#050506', roughness: 1, metalness: 0 }),
    chrome: withPassingLights(make({ color: '#e8ecf2', roughness: 0.09, metalness: 1 }), 3),
    /** Polished aluminium of rims. */
    alloy: withPassingLights(make({ color: '#b9bec8', roughness: 0.28, metalness: 0.95 }), 1.5),
    rubber: make({ color: '#17181b', roughness: 0.9, metalness: 0 }),
    leather: make({ color: '#3a2a22', roughness: 0.65, metalness: 0 }),
    /** Lamps: brightness is set with `glow`. */
    headlight: make({ color: '#dfe8f5', roughness: 0.15, metalness: 0.2, emissive: '#eaf2ff' }),
    taillight: make({ color: '#7a0710', roughness: 0.2, metalness: 0.1, emissive: '#ff1426' }),
    indicator: make({ color: '#c96a12', roughness: 0.25, metalness: 0, emissive: '#ff8a1c' }),
  }
}

export type Trims = ReturnType<typeof createTrims>

/** Head and tail lights together; above 1 they bloom. `on` is 0 by day and 1 at night. */
export function setLamps(trims: Trims, on: number, braking: boolean) {
  trims.headlight.emissiveIntensity = 0.35 + on * 5
  trims.taillight.emissiveIntensity = braking ? 4.2 : 0.45 + on * 2.2
  trims.indicator.emissiveIntensity = 0.15 + on * 0.8
}

/** A colour as numbers for vertex colours, in the renderer's linear space. */
export const rgb = (color: string) => new Color(color).toArray()
