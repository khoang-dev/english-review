import {
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three'
import { GlowPoints } from './glow'

/** The Christmas tree: branches, one row of letter baubles and one string of lights per word. */

const FOOT = 1.05
const TOP = 10.6
const RADIUS = 3.7
const TIERS = 8

export const TREE_ROWS = 8
/** Middle of the tree with its star and presents: what the camera looks at. */
export const TREE_CENTER = 5.4

const LIGHT_COLORS = ['#ffb347', '#ff4d5e', '#ffd86b', '#4fe0a0', '#6fb7ff'] as const
export const BAUBLE_COLORS = ['#d3203f', '#e0a526', '#1f8f7a', '#e8e2f2', '#3f6fd8'] as const

/** Radius of the branches at height `y`; each tier flares out at its bottom. */
export function radiusAt(y: number): number {
  const t = MathUtils.clamp((y - FOOT) / (TOP - FOOT), 0, 1)
  const tier = (t * TIERS) % 1
  return RADIUS * (1 - t) ** 0.92 * (1.04 - tier * 0.24) + 0.06
}

/** Height of a word's row: the first (shortest) word is at the top. */
export function rowHeight(row: number): number {
  return 8.55 - row * ((8.55 - 1.95) / (TREE_ROWS - 1))
}

function createBranches(): InstancedMesh {
  const count = 3000
  const branches = new InstancedMesh(
    new ConeGeometry(0.13, 1, 5).translate(0, 0.32, 0),
    new MeshStandardMaterial({ roughness: 0.85 }),
    count,
  )
  const dummy = new Object3D()
  const direction = new Vector3()
  const up = new Vector3(0, 1, 0)
  const color = new Color()
  const dark = new Color('#0d3b2a')
  const light = new Color('#2f8a55')
  const snow = new Color('#eaf3ff')
  for (let i = 0; i < count; i++) {
    // More branches where the tree is wide
    const t = 1 - Math.sqrt(1 - (i / count) * 0.995)
    const y = FOOT + t * (TOP - FOOT)
    const angle = i * 2.39996 + Math.random() * 0.3
    const radius = Math.max(0, radiusAt(y) - MathUtils.randFloat(0.3, 0.62))
    const droop = MathUtils.lerp(-0.5, 0.9, t ** 3) + MathUtils.randFloatSpread(0.35)
    direction.set(Math.cos(angle), droop, Math.sin(angle)).normalize()
    dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
    dummy.quaternion.setFromUnitVectors(up, direction)
    const size = MathUtils.lerp(1.05, 0.5, t) * MathUtils.randFloat(0.8, 1.2)
    dummy.scale.set(size, size, size)
    dummy.updateMatrix()
    branches.setMatrixAt(i, dummy.matrix)
    color.lerpColors(dark, light, Math.random())
    // Snow lies on the lower, outer edge of each tier
    const tier = (t * TIERS) % 1
    if (tier < 0.42 && Math.random() < 0.34) color.lerp(snow, MathUtils.randFloat(0.55, 0.95))
    branches.setColorAt(i, color)
  }
  branches.castShadow = true
  branches.receiveShadow = true
  return branches
}

function createStar(): Mesh<ExtrudeGeometry, MeshStandardMaterial> {
  const shape = new Shape()
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 ? 0.36 : 0.86
    const angle = (i / 10) * Math.PI * 2 + Math.PI / 2
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(angle) * radius, Math.sin(angle) * radius)
  }
  shape.closePath()
  const star = new Mesh(
    new ExtrudeGeometry(shape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelSize: 0.08,
      bevelThickness: 0.14,
      bevelSegments: 2,
    }).translate(0, 0, -0.06),
    new MeshStandardMaterial({
      color: '#ffc94a',
      metalness: 0.7,
      roughness: 0.28,
      emissive: '#ffae2b',
      emissiveIntensity: 0,
    }),
  )
  star.position.y = TOP + 0.35
  return star
}

/** A shiny ball with a letter on the side that faces out (+z). */
function paintBauble(letter: string, color: string): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 512, 256)
    const pale = color === '#e8e2f2'
    ctx.fillStyle = pale ? '#a3142f' : '#fff8e7'
    ctx.fillRect(0, 34, 512, 6)
    ctx.fillRect(0, 216, 512, 6)
    ctx.font = "900 128px 'Nunito Variable', sans-serif"
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    // The middle of the front of a three.js sphere is a quarter of the way along the texture
    ctx.fillText(letter.toUpperCase(), 128, 134)
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export interface Hanging {
  group: Group
  /** Where it ends up on the tree. */
  target: Vector3
  angle: number
  size: number
  color: string
}

export interface ChristmasTree {
  group: Group
  star: Mesh<ExtrudeGeometry, MeshStandardMaterial>
  starGlow: GlowPoints
  lights: GlowPoints
  /** Bauble number `index` of the `count` letters in `row` (not added to the tree yet). */
  bauble: (letter: string, row: number, index: number, count: number) => Hanging
  /** Indexes in `lights` of a row's string. */
  rowLights: (row: number) => number[]
  dispose: () => void
}

export function createTree(): ChristmasTree {
  const group = new Group()

  const trunk = new Mesh(
    new CylinderGeometry(0.42, 0.58, 1.8, 14),
    new MeshStandardMaterial({ color: '#5b3a26', roughness: 0.9 }),
  )
  trunk.position.y = 0.7
  trunk.castShadow = true
  // Fills the gaps between branches
  const inside = new Mesh(
    new ConeGeometry(RADIUS * 0.78, TOP - FOOT - 0.4, 24),
    new MeshStandardMaterial({ color: '#08251c', roughness: 1 }),
  )
  inside.position.y = (TOP + FOOT) / 2 - 0.1
  group.add(trunk, inside, createBranches())

  const star = createStar()
  const starGlow = new GlowPoints(2)
  starGlow.set(0, { position: star.position, color: '#ffc85a', size: 9, on: 0 })
  starGlow.set(1, { position: star.position, color: '#fff0c0', size: 3.4, on: 0 })
  group.add(star, starGlow.points)

  // One string of bulbs under every row, hanging in shallow arcs
  const rows: number[][] = []
  const bulbs: { position: [number, number, number]; color: string }[] = []
  for (let row = 0; row < TREE_ROWS; row++) {
    const base = rowHeight(row) - 0.42
    const count = Math.round(12 + radiusAt(base) * 9)
    rows.push(
      Array.from({ length: count }, (_, i) => {
        const turn = i / count
        const angle = turn * Math.PI * 2
        const y = base - Math.abs(Math.sin(angle * 2.5)) * 0.13
        const radius = radiusAt(y) + 0.16
        bulbs.push({
          position: [Math.sin(angle) * radius, y, Math.cos(angle) * radius],
          color: LIGHT_COLORS[(i + row) % LIGHT_COLORS.length]!,
        })
        return bulbs.length - 1
      }),
    )
  }
  const lights = new GlowPoints(bulbs.length, { twinkle: 0.7, idle: 0.16 })
  bulbs.forEach((bulb, i) => lights.set(i, { ...bulb, size: 0.6, on: 0 }))
  group.add(lights.points)

  const ball = new SphereGeometry(1, 28, 20)
  const cap = new CylinderGeometry(0.24, 0.24, 0.22, 12).translate(0, 1.04, 0)
  const gold = new MeshStandardMaterial({ color: '#f0c35a', metalness: 0.8, roughness: 0.3 })
  const materials = new Map<string, MeshStandardMaterial>()

  function bauble(letter: string, row: number, index: number, count: number): Hanging {
    const color = BAUBLE_COLORS[(index + row) % BAUBLE_COLORS.length]!
    const key = letter + color
    let material = materials.get(key)
    if (!material) {
      const map = paintBauble(letter, color)
      material = new MeshStandardMaterial({
        map,
        metalness: 0.25,
        roughness: 0.22,
        // A little light of its own, so the letter reads at night
        emissive: '#ffffff',
        emissiveMap: map,
        emissiveIntensity: 0.32,
      })
      materials.set(key, material)
    }
    const y = rowHeight(row)
    const radius = radiusAt(y) + 0.24
    // Evenly spaced as seen from the front, but not wider than needed
    const step = Math.min(0.7, (1.84 * radius) / Math.max(1, count - 1))
    const size = Math.min(0.34, step * 0.48)
    const place = Math.asin(((index - (count - 1) / 2) * step) / radius)
    const target = new Vector3(Math.sin(place) * radius, y, Math.cos(place) * radius)
    // Turned towards the camera, so the letters at the sides can be read too
    const angle = place * 0.4

    const group = new Group()
    const sphere = new Mesh(ball, material)
    sphere.castShadow = true
    group.add(sphere, new Mesh(cap, gold))
    group.rotation.y = angle
    group.scale.setScalar(size)
    group.position.copy(target)
    return { group, target, angle, size, color }
  }

  return {
    group,
    star,
    starGlow,
    lights,
    bauble,
    rowLights: (row) => rows[row] ?? [],
    dispose() {
      ball.dispose()
      cap.dispose()
      gold.dispose()
      for (const material of materials.values()) {
        material.map?.dispose()
        material.dispose()
      }
    },
  }
}
