import {
  CanvasTexture,
  Color,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import type { BufferGeometry, Material } from 'three'
import { createPaint, createTrims, dress, withPassingLights } from '../../kit/materials'
import type { Paint } from '../../types'

/** Hands parts to the car: all geometries of one material end up in one mesh. */
export type Add = (material: Material, ...geometries: BufferGeometry[]) => void

/**
 * The livery is worked out per pixel, so its edges stay sharp however close you look: `uv.x` tells
 * how many metres a point lies inside the second colour, `uv.y` how far inside the black. Three
 * bars follow behind the second colour, thinner and thinner, like the slits of a setting sun.
 */
const LIVERY = /* glsl */ `
  #include <color_fragment>
  #define crisp(d) clamp((d) / max(fwidth(d), 1e-5) + 0.5, 0.0, 1.0)
  float liveryA = vLivery.x;
  float second = crisp(liveryA);
  second = max(second, crisp(0.034 - abs(liveryA + 0.076)));
  second = max(second, crisp(0.021 - abs(liveryA + 0.172)));
  second = max(second, crisp(0.010 - abs(liveryA + 0.248)));
  diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, second);
  float black = crisp(vLivery.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.0065, 0.007, 0.0085), black);
`

/** Paint in two colours and black under one clear coat. */
function createCoat(paint: Paint) {
  const material = createPaint(paint)
  const accent = { value: new Color(paint.accent ?? '#ffffff') }
  const passing = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    passing.call(material, shader, renderer)
    shader.uniforms.uAccent = accent
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLivery;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvLivery = uv;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vLivery;\nuniform vec3 uAccent;',
      )
      .replace('#include <color_fragment>', LIVERY)
  }
  material.customProgramCacheKey = () => 'formula-livery'
  return { material, accent }
}

/** Woven strands that show when you come close, and a slightly uneven satin finish. */
const WEAVE = /* glsl */ `
  #include <metalnessmap_fragment>
  {
    vec3 facing = abs(cross(dFdx(vPlace), dFdy(vPlace)));
    vec2 weave = facing.y > max(facing.x, facing.z) ? vPlace.xz : facing.x > facing.z ? vPlace.zy : vPlace.xy;
    weave /= 0.008;
    float near = smoothstep(0.75, 0.2, length(fwidth(vPlace)) / 0.008);
    vec2 tow = floor(weave);
    vec2 across = fract(weave) - 0.5;
    float over = step(2.0, mod(tow.x + tow.y, 4.0));
    float strand = 1.0 - 2.4 * pow(mix(across.x, across.y, over), 2.0);
    float cloud = sin(vPlace.x * 7.0 + 1.7 * sin(vPlace.z * 5.0)) * sin(vPlace.z * 6.0 + vPlace.y * 9.0);
    diffuseColor.rgb *= 1.0 + 0.16 * cloud + near * (strand * mix(0.75, 1.6, over) - 1.0);
    roughnessFactor += 0.05 * cloud + near * mix(0.09, -0.08, over);
  }
`

function createCarbon() {
  const material = withPassingLights(
    new MeshStandardMaterial({ color: '#17191d', roughness: 0.43, metalness: 0.35 }),
    0.7,
  )
  const passing = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    passing.call(material, shader, renderer)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
      .replace('#include <metalnessmap_fragment>', WEAVE)
  }
  material.customProgramCacheKey = () => 'formula-carbon'
  return material
}

// ——— Lettering, drawn with lines so that it looks the same on every device ———

/** Corners on a grid of 3 × 3 points; `|` lifts the pen. */
const GLYPHS: Record<string, string> = {
  A: '02 00 20 22|01 21',
  C: '20 00 02 22',
  E: '20 00 02 22|01 21',
  N: '02 00 22 20',
  R: '02 00 20 21 01|11 22',
  S: '20 00 01 21 22 02',
  T: '00 20|10 12',
  U: '00 02 22 20',
}

/** Writes `text` in slanted capitals: `x`, `y` is the top left, `height` and `width` one letter. */
function write(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  slant = 0.2,
) {
  context.lineWidth = height * 0.2
  context.lineJoin = 'miter'
  context.miterLimit = 3
  const inset = context.lineWidth / 2
  const step = width * 1.32
  ;[...text].forEach((letter, i) => {
    for (const line of (GLYPHS[letter] ?? '').split('|')) {
      context.beginPath()
      for (const corner of line.split(' ').filter(Boolean)) {
        const down = inset + (Number(corner[1]) / 2) * (height - inset * 2)
        const right = inset + (Number(corner[0]) / 2) * (width - inset * 2)
        context.lineTo(x + i * step + right + (height - down) * slant, y + down)
      }
      context.stroke()
    }
  })
}

const SEVEN = [0.2, 0, 1, 0, 0.95, 0.25, 0.5, 1, 0.12, 1, 0.58, 0.27, 0.13, 0.27]

/** Draws the race number into a box. */
function seven(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  context.beginPath()
  for (let i = 0; i < SEVEN.length; i += 2)
    context.lineTo(x + SEVEN[i]! * width, y + SEVEN[i + 1]! * height)
  context.fill()
}

function canvas(width: number, height: number) {
  const element = document.createElement('canvas')
  element.width = width
  element.height = height
  return element.getContext('2d')!
}

function toTexture(context: CanvasRenderingContext2D) {
  const texture = new CanvasTexture(context.canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** Where on the sheet of transfers each one is: left, bottom, right and top, 0 to 1. */
export const TRANSFERS = {
  seven: [0, 0, 0.25, 1],
  sunset: [0.27, 0.5, 1, 1],
  racer: [0.27, 0, 0.86, 0.48],
} as const

export type Transfer = keyof typeof TRANSFERS

function transferSheet() {
  const context = canvas(1024, 256)
  context.fillStyle = context.strokeStyle = '#fff'
  seven(context, 14, 12, 228, 232)
  write(context, 'SUNSET', 290, 14, 88, 100)
  write(context, 'RACER', 290, 144, 88, 100)
  return toTexture(context)
}

/** Point the 0-to-1 uv of a geometry at one of the transfers. */
export function transfer(geometry: BufferGeometry, name: Transfer, turn = false): BufferGeometry {
  const [left, bottom, right, top] = TRANSFERS[name]
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) {
    const a = turn ? 1 - uv.getX(i) : uv.getX(i)
    const b = turn ? 1 - uv.getY(i) : uv.getY(i)
    uv.setXY(i, left + (right - left) * a, bottom + (top - bottom) * b)
  }
  return geometry
}

/** Half way round a tyre: the lower half is the outer wall from rim to shoulder, then the tread. */
function tyreSkin() {
  const context = canvas(1024, 256)
  const { width, height } = context.canvas
  context.fillStyle = '#1c1d20'
  context.fillRect(0, 0, width, height)
  // The tread is dusty and scrubbed in fine lines around
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let y = 8; y < 122; y++) {
    const edge = Math.min(1, (y - 8) / 20, (122 - y) / 20)
    context.fillStyle = `rgba(255, 244, 230, ${(0.035 + 0.05 * random()) * edge})`
    context.fillRect(0, y, width, 1)
  }
  for (let i = 0; i < 500; i++) {
    context.fillStyle = random() > 0.5 ? 'rgba(255, 246, 235, 0.07)' : 'rgba(0, 0, 0, 0.12)'
    context.fillRect(random() * width, 10 + random() * 108, 10 + random() * 70, 1 + random() * 1.5)
  }
  // The outer wall, from the shoulder (above) to the rim (below)
  context.fillStyle = '#101114'
  context.fillRect(0, 132, width, 124)
  context.fillStyle = '#ffae2b'
  context.fillRect(0, 176, 560, 13)
  context.fillRect(960, 176, 64, 13)
  context.fillStyle = context.strokeStyle = '#e9e6df'
  write(context, 'SUNSET', 590, 160, 40, 46, 0.15)
  context.fillStyle = 'rgba(255, 255, 255, 0.1)'
  context.fillRect(0, 232, width, 2)
  context.fillRect(0, 144, width, 1)
  const texture = toTexture(context)
  texture.wrapS = RepeatWrapping
  return texture
}

/** All materials of one car. */
export function createLooks(paint: Paint) {
  const trims = createTrims()
  const { material: coat, accent } = createCoat(paint)
  const sheet = transferSheet()
  /** Lettering in the second colour, and in the first where it lies on the second. */
  const [ink, inkOnAccent] = [paint.accent ?? '#ffffff', paint.color].map((color) => {
    const material = createPaint({ color, finish: paint.finish })
    Object.assign(material, { map: sheet, transparent: true, depthWrite: false })
    return material
  }) as [MeshPhysicalMaterial, MeshPhysicalMaterial]

  const looks = {
    ...trims,
    coat,
    ink,
    inkOnAccent,
    carbon: createCarbon(),
    tyre: new MeshStandardMaterial({ map: tyreSkin(), roughness: 0.8, metalness: 0 }),
    /** Satin magnesium of the rims. */
    rim: withPassingLights(
      new MeshStandardMaterial({ color: '#50545d', roughness: 0.33, metalness: 0.85 }),
      1.2,
    ),
    /** Discs that start to glow when the driver brakes. */
    disc: new MeshStandardMaterial({
      color: '#2c2a2a',
      roughness: 0.5,
      metalness: 0.6,
      emissive: '#ff4a12',
      emissiveIntensity: 0,
    }),
    titanium: withPassingLights(
      new MeshStandardMaterial({ color: '#8d857e', roughness: 0.3, metalness: 1 }),
      1.4,
    ),
    /** Mirrored visor with a warm sheen. */
    visor: withPassingLights(
      new MeshStandardMaterial({ color: '#c9853f', roughness: 0.06, metalness: 1 }),
      3,
    ),
    suit: new MeshStandardMaterial({ color: '#1d2028', roughness: 0.86, metalness: 0 }),
  }

  return {
    looks,
    setPaint(next: Paint) {
      const second = next.accent ?? '#ffffff'
      dress(coat, next)
      accent.value.set(second)
      dress(ink, { color: second, finish: next.finish })
      dress(inkOnAccent, next)
    },
    dispose() {
      sheet.dispose()
      for (const material of Object.values(looks)) {
        if ('map' in material) material.map?.dispose()
        material.dispose()
      }
    },
  }
}

export type Looks = ReturnType<typeof createLooks>['looks']
