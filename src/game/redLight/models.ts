import {
  BoxGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  Object3D,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  RingGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
} from 'three'
import type { BufferGeometry, ColorRepresentation, Texture } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { SignTexture } from '../sign'
import type { SignColors } from '../sign'

/** Everything you see in Red Light, Green Light: toon-shaded models built in code, no downloads. */

// WebGL can't read Tailwind classes, so the game's colours live here
export const PALETTE = {
  skyTop: '#57b8ea',
  skyLow: '#fff1d6',
  sand: '#efcf9a',
  sandDark: '#e0b87c',
  line: '#ff5d73',
  suit: '#12a594',
  suitDark: '#0b7a70',
  skin: '#ffd2ae',
  hair: '#3b2a2a',
  shoe: '#ffffff',
  guard: '#ff4f8b',
  guardDark: '#d92f6e',
  mask: '#23202b',
  dress: '#3f51c7',
  shirt: '#ffe9a8',
  ribbon: '#ff6fa3',
  bark: '#a26b46',
  blossom: '#ffa9c6',
  right: '#10b981',
  wrong: '#f43f5e',
  ink: '#1c3267',
} as const

/** Hair of the other players. */
export const HAIR_COLORS = ['#3b2a2a', '#7a4a2b', '#23202b', '#c98a3c', '#5a3d6b'] as const

/** Pads and signs of the three lanes. */
const LANE_COLORS = ['#ff9f43', '#4dabf7', '#b67df0'] as const

/** Three flat tones instead of smooth shading: the cartoon look. */
const toonSteps = new DataTexture(new Uint8Array([150, 215, 255]), 3, 1, RedFormat)
toonSteps.minFilter = toonSteps.magFilter = NearestFilter
toonSteps.needsUpdate = true

function toon(color: ColorRepresentation) {
  return new MeshToonMaterial({ color, gradientMap: toonSteps })
}

function part(geometry: BufferGeometry, color: string, x = 0, y = 0, z = 0): Mesh {
  const mesh = new Mesh(geometry, toon(color))
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  return mesh
}

function paint(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/* ---------------------------------------- Characters ---------------------------------------- */

export interface Runner {
  group: Group
  /** Falls over as a whole when hit. */
  body: Group
  arms: [Group, Group]
  legs: [Group, Group]
}

/** A limb that swings from its top. */
function limb(length: number, radius: number, color: string, tip: string, x: number, y: number) {
  const pivot = new Group()
  pivot.position.set(x, y, 0)
  pivot.add(
    part(new CapsuleGeometry(radius, length, 4, 10), color, 0, -length / 2, 0),
    part(new SphereGeometry(radius * 1.25, 12, 10), tip, 0, -length - radius * 0.6, -0.03),
  )
  return pivot
}

/** A player in a tracksuit with a number on the back, seen from behind. */
export function createRunner(number: number, hairColor: string = PALETTE.hair): Runner {
  const { suit } = PALETTE
  const group = new Group()
  const body = new Group()
  const dark = new Color(suit).multiplyScalar(0.72).getStyle()

  const torso = part(new CapsuleGeometry(0.36, 0.42, 6, 18), suit, 0, 1.12, 0)
  const hips = part(new SphereGeometry(0.36, 16, 12), dark, 0, 0.86, 0)
  hips.scale.y = 0.7

  const head = new Group()
  head.position.y = 1.98
  const hair = part(new SphereGeometry(0.43, 22, 16), hairColor, 0, 0.06, 0.04)
  const bun = part(new SphereGeometry(0.16, 14, 10), hairColor, 0, 0.46, 0.1)
  const ear = (x: number) => part(new SphereGeometry(0.09, 10, 8), PALETTE.skin, x, -0.04, -0.02)
  head.add(
    part(new SphereGeometry(0.41, 22, 16), PALETTE.skin, 0, 0, -0.06),
    hair,
    bun,
    ear(-0.42),
    ear(0.42),
  )

  const badge = new Mesh(
    new PlaneGeometry(0.46, 0.34),
    new MeshBasicMaterial({
      map: paint(192, 144, (ctx) => {
        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        ctx.roundRect(0, 0, 192, 144, 26)
        ctx.fill()
        ctx.fillStyle = PALETTE.ink
        ctx.font = "800 88px 'Nunito Variable', sans-serif"
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(number).padStart(3, '0'), 96, 78)
      }),
      transparent: true,
    }),
  )
  badge.position.set(0, 1.24, 0.375)

  const arms: [Group, Group] = [
    limb(0.42, 0.11, suit, PALETTE.skin, -0.44, 1.42),
    limb(0.42, 0.11, suit, PALETTE.skin, 0.44, 1.42),
  ]
  arms[0].rotation.z = -0.22
  arms[1].rotation.z = 0.22
  const legs: [Group, Group] = [
    limb(0.4, 0.14, dark, PALETTE.shoe, -0.19, 0.76),
    limb(0.4, 0.14, dark, PALETTE.shoe, 0.19, 0.76),
  ]
  body.add(torso, hips, head, badge, ...arms, ...legs)
  group.add(body)
  return { group, body, arms, legs }
}

/** Masked guard with a letter on the mask, facing the players. */
export function createGuard(letter: string): Group {
  const guard = new Group()
  const mask = new Mesh(
    new CircleGeometry(0.33, 28),
    new MeshBasicMaterial({
      map: paint(128, 128, (ctx) => {
        ctx.fillStyle = PALETTE.mask
        ctx.fillRect(0, 0, 128, 128)
        ctx.fillStyle = '#ffffff'
        ctx.font = "800 78px 'Nunito Variable', sans-serif"
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(letter, 64, 70)
      }),
    }),
  )
  mask.position.set(0, 2.2, 0.45)
  const arm = (x: number) => {
    const pivot = limb(0.6, 0.15, PALETTE.guard, PALETTE.mask, x, 1.7)
    pivot.rotation.x = -0.5
    pivot.rotation.z = -Math.sign(x) * 0.35
    return pivot
  }
  guard.add(
    part(new CapsuleGeometry(0.46, 0.9, 6, 18), PALETTE.guard, 0, 1.15, 0),
    part(new TorusGeometry(0.47, 0.07, 8, 24).rotateX(Math.PI / 2), PALETTE.mask, 0, 1, 0),
    part(new SphereGeometry(0.5, 22, 16), PALETTE.guardDark, 0, 2.2, -0.04),
    arm(-0.55),
    arm(0.55),
    mask,
  )
  return guard
}

export interface Doll {
  group: Group
  head: Group
  eyes: MeshBasicMaterial
}

/** The giant doll that watches the field. Its head is turned by the engine; its eyes glow. */
export function createDoll(): Doll {
  const group = new Group()
  const eyes = new MeshBasicMaterial({ color: '#23202b' })

  const dress = part(new CylinderGeometry(0.75, 1.9, 3.4, 28), PALETTE.dress, 0, 3.2, 0)
  const hem = part(
    new TorusGeometry(1.88, 0.14, 10, 36).rotateX(Math.PI / 2),
    '#ffffff',
    0,
    1.55,
    0,
  )
  const chest = part(new SphereGeometry(0.98, 26, 18), PALETTE.shirt, 0, 4.9, 0)
  const collar = part(
    new TorusGeometry(0.62, 0.16, 10, 28).rotateX(Math.PI / 2),
    PALETTE.ribbon,
    0,
    5.62,
    0,
  )
  const button = (y: number, z: number) =>
    part(new SphereGeometry(0.13, 12, 10), PALETTE.ribbon, 0, y, z)
  group.add(dress, hem, chest, collar, button(4.3, 1), button(3.6, 1.2), button(2.9, 1.42))
  for (const side of [-1, 1]) {
    const arm = limb(1.9, 0.27, PALETTE.shirt, PALETTE.skin, side * 1, 5.1)
    arm.rotation.z = side * 0.32
    group.add(
      arm,
      part(new CylinderGeometry(0.28, 0.28, 1.6, 14), '#ffffff', side * 0.6, 0.9, 0),
      part(new SphereGeometry(0.42, 16, 12), PALETTE.mask, side * 0.6, 0.25, 0.15),
    )
  }

  // The face looks at the players (+z) when head.rotation.y is 0
  const head = new Group()
  head.position.y = 7.15
  const face = part(new SphereGeometry(1.55, 34, 26), PALETTE.skin)
  face.scale.set(1.06, 1, 0.98)
  const hair = part(
    new SphereGeometry(1.66, 34, 26, 0, Math.PI * 2, 0, Math.PI * 0.58),
    PALETTE.hair,
    0,
    0.1,
    -0.12,
  )
  hair.rotation.x = -0.42
  const back = part(new SphereGeometry(1.5, 28, 20), PALETTE.hair, 0, -0.05, -0.24)
  head.add(face, hair, back)
  for (const side of [-1, 1]) {
    const eye = new Mesh(new SphereGeometry(0.23, 18, 14), eyes)
    eye.position.set(side * 0.55, 0.02, 1.4)
    eye.scale.z = 0.5
    const shine = new Mesh(
      new SphereGeometry(0.07, 10, 8),
      new MeshBasicMaterial({ color: '#ffffff' }),
    )
    shine.position.set(side * 0.55 + 0.08, 0.1, 1.53)
    const cheek = new Mesh(
      new CircleGeometry(0.2, 20),
      new MeshBasicMaterial({ color: '#ff9aa8', transparent: true, opacity: 0.8 }),
    )
    cheek.position.set(side * 0.86, -0.38, 1.31)
    cheek.rotation.y = side * 0.58
    head.add(
      eye,
      shine,
      cheek,
      part(new SphereGeometry(0.62, 20, 16), PALETTE.hair, side * 1.45, 1.15, -0.15),
      part(new TorusGeometry(0.4, 0.13, 10, 22), PALETTE.ribbon, side * 1.16, 0.86, 0),
    )
  }
  const mouth = part(
    new TorusGeometry(0.2, 0.05, 8, 18, Math.PI).rotateZ(Math.PI),
    PALETTE.line,
    0,
    -0.5,
    1.46,
  )
  head.add(mouth)
  group.add(head)
  return { group, head, eyes }
}

/* ------------------------------------------- World ------------------------------------------ */

/** Blossom tree behind the doll. */
export function createTree(): Group {
  const tree = new Group()
  tree.add(part(new CylinderGeometry(0.5, 0.95, 8, 12), PALETTE.bark, 0, 4, 0))
  const puffs: [number, number, number, number][] = [
    [0, 10.5, 0, 3],
    [-2.8, 9.2, 0.3, 2.2],
    [2.9, 9.4, 0.2, 2.3],
    [1.2, 12.2, -0.6, 2],
    [-1.5, 11.8, -0.4, 2],
  ]
  for (const [x, y, z, size] of puffs) {
    tree.add(part(new SphereGeometry(size, 20, 16), PALETTE.blossom, x, y, z))
  }
  return tree
}

export function createSky(): Texture {
  return paint(8, 256, (ctx) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 256)
    gradient.addColorStop(0, PALETTE.skyTop)
    gradient.addColorStop(0.62, PALETTE.skyLow)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 8, 256)
  })
}

/** Sand with soft specks; tiles in both directions. */
export function createSand(): Texture {
  const texture = paint(512, 512, (ctx) => {
    ctx.fillStyle = PALETTE.sand
    ctx.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 900; i++) {
      ctx.globalAlpha = 0.1 + Math.random() * 0.22
      ctx.fillStyle = Math.random() > 0.45 ? PALETTE.sandDark : '#fff3d8'
      ctx.beginPath()
      ctx.arc(
        10 + Math.random() * 492,
        10 + Math.random() * 492,
        1 + Math.random() * 3.5,
        0,
        Math.PI * 2,
      )
      ctx.fill()
    }
  })
  texture.wrapS = texture.wrapT = RepeatWrapping
  return texture
}

/** Playground wall painted with sky, clouds, hills and little houses; tiles sideways. */
export function createMural(): Texture {
  const width = 2048
  const texture = paint(width, 512, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 512)
    sky.addColorStop(0, '#79cdf2')
    sky.addColorStop(1, '#ffe7c4')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, width, 512)

    ctx.fillStyle = '#ffffff'
    for (const [x, y, s] of [
      [230, 130, 1],
      [760, 90, 1.25],
      [1240, 160, 0.9],
      [1720, 100, 1.15],
    ] as const) {
      ctx.beginPath()
      for (const [dx, dy, r] of [
        [0, 0, 44],
        [52, 10, 34],
        [-52, 12, 32],
        [20, -26, 32],
      ] as const)
        ctx.ellipse(x + dx * s, y + dy * s, r * s, r * s * 0.86, 0, 0, Math.PI * 2)
      ctx.fill()
    }

    // Whole waves per tile, so both ends meet
    const hills = (color: string, base: number, height: number, waves: number, phase: number) => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(0, 512)
      for (let x = 0; x <= width; x += 8)
        ctx.lineTo(x, base - height * Math.sin((x / width) * Math.PI * 2 * waves + phase))
      ctx.lineTo(width, 512)
      ctx.fill()
    }
    hills('#9edba0', 340, 46, 3, 0)
    for (const [x, y, wall, roof] of [
      [180, 356, '#fff6e5', '#ff7a7a'],
      [560, 372, '#ffe08a', '#e8637c'],
      [980, 350, '#ffffff', '#5b8def'],
      [1430, 366, '#ffd3e0', '#8a63d2'],
      [1840, 356, '#fff6e5', '#ff9f43'],
    ] as const) {
      ctx.fillStyle = wall
      ctx.fillRect(x, y, 96, 84)
      ctx.fillStyle = roof
      ctx.beginPath()
      ctx.moveTo(x - 16, y)
      ctx.lineTo(x + 48, y - 54)
      ctx.lineTo(x + 112, y)
      ctx.fill()
      ctx.fillStyle = PALETTE.ink
      ctx.globalAlpha = 0.75
      ctx.fillRect(x + 16, y + 20, 22, 22)
      ctx.fillRect(x + 58, y + 20, 22, 22)
      ctx.globalAlpha = 1
    }
    hills('#6cc58a', 434, 26, 5, 1.3)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 494, width, 18)
  })
  texture.wrapS = RepeatWrapping
  return texture
}

/** A string of little flags, `length` long towards the far end, hanging in arcs of `arc`. */
export function createBunting(length: number, height: number, arc: number) {
  const perArc = 10
  const count = Math.round(length / arc) * perArc
  const colors = ['#ff5d73', '#ffc02e', '#12a594', '#ffffff', '#b67df0'].map((c) => new Color(c))
  const flags = new InstancedMesh(
    new ConeGeometry(0.32, 0.75, 3).rotateX(Math.PI).scale(0.12, 1, 1),
    new MeshToonMaterial({ gradientMap: toonSteps }),
    count,
  )
  const dummy = new Object3D()
  for (let i = 0; i < count; i++) {
    const t = (i % perArc) / perArc
    dummy.position.set(0, height - Math.sin(t * Math.PI) * 0.8, -(i / perArc) * arc)
    dummy.updateMatrix()
    flags.setMatrixAt(i, dummy.matrix)
    flags.setColorAt(i, colors[i % colors.length]!)
  }
  flags.frustumCulled = false
  return flags
}

/* ------------------------------------------- Answers ---------------------------------------- */

export type GoalState = 'idle' | 'right' | 'wrong'

/** An answer to run to: a painted pad on the sand and a sign above it. */
export class Goal {
  readonly group = new Group()
  private readonly sign: SignTexture
  private readonly pad: MeshBasicMaterial
  private readonly board: MeshToonMaterial
  private readonly color: string

  constructor(text: string, lane: number, width: number) {
    this.color = LANE_COLORS[lane % LANE_COLORS.length]!
    this.sign = new SignTexture(text, this.signColors('idle'))
    this.pad = new MeshBasicMaterial({ color: this.color, transparent: true, opacity: 0.85 })
    this.board = toon(this.color)

    const ring = new Mesh(new RingGeometry(width * 0.4, width * 0.47, 40), this.pad)
    const disc = new Mesh(
      new CircleGeometry(width * 0.34, 36),
      new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45 }),
    )
    for (const mesh of [ring, disc]) {
      mesh.rotation.x = -Math.PI / 2
      mesh.position.y = 0.03
      this.group.add(mesh)
    }

    const frame = new Mesh(new RoundedBoxGeometry(width, width / 2, 0.22, 4, 0.14), this.board)
    frame.position.set(0, 3.25, 0)
    frame.castShadow = true
    const face = new Mesh(
      new PlaneGeometry(width * 0.94, width * 0.47),
      new MeshBasicMaterial({ map: this.sign.texture, transparent: true }),
    )
    face.position.set(0, 3.25, 0.13)
    this.group.add(frame, face)
    for (const side of [-1, 1]) {
      const post = new Mesh(new CylinderGeometry(0.08, 0.08, 2.8, 10), this.board)
      post.position.set(side * width * 0.42, 1.4, -0.05)
      post.castShadow = true
      this.group.add(post)
    }
  }

  private signColors(state: GoalState): SignColors {
    return state === 'idle'
      ? { background: '#ffffff', border: '#ffffff', text: PALETTE.ink }
      : { background: PALETTE[state], border: '#ffffff', text: '#ffffff' }
  }

  draw(state: GoalState) {
    const color = state === 'idle' ? this.color : PALETTE[state]
    this.sign.draw(this.signColors(state))
    this.pad.color.set(color)
    this.board.color.set(color)
  }

  dispose() {
    disposeTree(this.group)
    this.sign.dispose()
  }
}

/** Free the GPU memory of everything under `root`, textures included. */
export function disposeTree(root: Object3D) {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    object.geometry.dispose()
    for (const material of [object.material].flat()) {
      if ('map' in material && material.map) (material.map as Texture).dispose()
      material.dispose()
    }
    if (object instanceof InstancedMesh) object.dispose()
  })
}

export function box(width: number, height: number, depth: number, color: string): Mesh {
  return part(new BoxGeometry(width, height, depth), color)
}
