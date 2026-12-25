import {
  BoxGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
} from 'three'
import type { BufferGeometry } from 'three'

/** Low-poly models for Word Run, built from primitives (no files to download). */

// WebGL can't read Tailwind classes, so the game's colours live here
export const COLORS = {
  sky: '#bfe0ff',
  grass: '#8fd694',
  road: '#7a869c',
  line: '#ffffff',
  sign: '#ffffff',
  text: '#1c3267',
  post: '#2f62d9',
  right: '#10b981',
  wrong: '#f43f5e',
  chick: '#ffc02e',
  beak: '#f97316',
  eye: '#1d293d',
  leaf: '#3fa66b',
  trunk: '#9a6b43',
  cloud: '#ffffff',
} as const

const FONT = "'Nunito Variable', sans-serif"

function part(geometry: BufferGeometry, color: string, x = 0, y = 0, z = 0): Mesh {
  const mesh = new Mesh(geometry, new MeshLambertMaterial({ color }))
  mesh.position.set(x, y, z)
  return mesh
}

export interface Chick {
  group: Group
  body: Group
  wings: [Mesh, Mesh]
  feet: [Mesh, Mesh]
}

/** The player: a round yellow chick seen from behind, looking slightly to one side. */
export function createChick(): Chick {
  const group = new Group()
  const body = new Group()

  const torso = part(new SphereGeometry(0.62, 24, 18), COLORS.chick, 0, 0.85, 0)
  const head = new Group()
  head.position.set(0, 1.55, -0.12)
  head.rotation.y = -0.5
  head.add(
    part(new SphereGeometry(0.44, 24, 18), COLORS.chick),
    part(new SphereGeometry(0.07, 12, 10), COLORS.eye, -0.27, 0.08, -0.33),
    part(new SphereGeometry(0.07, 12, 10), COLORS.eye, 0.27, 0.08, -0.33),
  )
  const beak = part(new ConeGeometry(0.13, 0.28, 10), COLORS.beak, 0, -0.05, -0.52)
  beak.rotation.x = -Math.PI / 2
  const tuft = part(new ConeGeometry(0.09, 0.3, 8), COLORS.beak, 0, 0.5, 0)
  head.add(beak, tuft)

  const tail = part(new ConeGeometry(0.2, 0.4, 10), COLORS.chick, 0, 1, 0.62)
  tail.rotation.x = Math.PI / 3

  const wing = () => new SphereGeometry(0.3, 14, 10).scale(0.35, 0.8, 1).translate(0, -0.18, 0)
  const wings: [Mesh, Mesh] = [
    part(wing(), '#f5a800', -0.6, 1.02, 0),
    part(wing(), '#f5a800', 0.6, 1.02, 0),
  ]
  body.add(torso, head, tail, ...wings)

  const foot = () => new CapsuleGeometry(0.08, 0.22, 4, 8).translate(0, -0.12, 0)
  const feet: [Mesh, Mesh] = [
    part(foot(), COLORS.beak, -0.22, 0.32, 0),
    part(foot(), COLORS.beak, 0.22, 0.32, 0),
  ]

  const shadow = new Mesh(
    new CircleGeometry(0.62, 24),
    new MeshBasicMaterial({ color: '#1d293d', transparent: true, opacity: 0.22 }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.03

  group.add(body, ...feet, shadow)
  return { group, body, wings, feet }
}

export function createTree(): Group {
  const tree = new Group()
  tree.add(
    part(new CylinderGeometry(0.16, 0.22, 1.1, 8), COLORS.trunk, 0, 0.55, 0),
    part(new IcosahedronGeometry(0.95, 1), COLORS.leaf, 0, 1.75, 0),
    part(new IcosahedronGeometry(0.6, 1), COLORS.leaf, 0.35, 2.5, 0.1),
  )
  return tree
}

export function createCloud(): Group {
  const cloud = new Group()
  const puffs: [number, number, number][] = [
    [0, 0, 1.3],
    [1.4, -0.2, 0.95],
    [-1.4, -0.25, 0.9],
  ]
  for (const [x, y, size] of puffs) {
    const puff = new Mesh(
      new SphereGeometry(size, 14, 10),
      new MeshBasicMaterial({ color: COLORS.cloud, fog: false }),
    )
    puff.position.set(x, y, 0)
    cloud.add(puff)
  }
  return cloud
}

export type SignState = 'idle' | 'right' | 'wrong'

/** Split `text` into the lines that fit `width` at the context's current font. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const last = lines.at(-1)
    if (last !== undefined && ctx.measureText(`${last} ${word}`).width <= width) {
      lines[lines.length - 1] = `${last} ${word}`
    } else {
      lines.push(word)
    }
  }
  return lines
}

/** A gate over one lane with a word on its sign. */
export class Gate {
  readonly group = new Group()
  private readonly canvas = document.createElement('canvas')
  private readonly texture: CanvasTexture

  constructor(
    private readonly text: string,
    width: number,
  ) {
    this.canvas.width = 512
    this.canvas.height = 256
    this.texture = new CanvasTexture(this.canvas)
    this.texture.colorSpace = SRGBColorSpace
    this.texture.anisotropy = 4

    const sign = new Mesh(
      new PlaneGeometry(width, width / 2),
      new MeshBasicMaterial({ map: this.texture, transparent: true, fog: false }),
    )
    sign.position.set(0, 3, 0.08)
    const post = () => new BoxGeometry(0.12, 3, 0.12)
    this.group.add(
      sign,
      part(post(), COLORS.post, -width / 2 + 0.06, 1.5, 0),
      part(post(), COLORS.post, width / 2 - 0.06, 1.5, 0),
    )
    this.draw('idle')
  }

  draw(state: SignState) {
    const ctx = this.canvas.getContext('2d')
    if (!ctx) return
    const { width, height } = this.canvas
    ctx.clearRect(0, 0, width, height)
    ctx.fillStyle = state === 'idle' ? COLORS.sign : COLORS[state]
    ctx.strokeStyle = state === 'idle' ? COLORS.post : COLORS.sign
    ctx.lineWidth = 14
    ctx.beginPath()
    ctx.roundRect(8, 8, width - 16, height - 16, 44)
    ctx.fill()
    ctx.stroke()

    // Biggest size at which the word fits in two lines
    const maxWidth = width - 56
    let size = 104
    let lines: string[]
    do {
      size -= 4
      ctx.font = `800 ${size}px ${FONT}`
      lines = wrap(ctx, this.text, maxWidth)
    } while (
      size > 32 &&
      (lines.length > 2 || lines.some((line) => ctx.measureText(line).width > maxWidth))
    )
    ctx.fillStyle = state === 'idle' ? COLORS.text : COLORS.sign
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    lines.forEach((line, i) => {
      ctx.fillText(line, width / 2, height / 2 + (i - (lines.length - 1) / 2) * size + 4)
    })
    this.texture.needsUpdate = true
  }

  dispose() {
    disposeTree(this.group)
    this.texture.dispose()
  }
}

/** Free the GPU memory of everything under `root`. */
export function disposeTree(root: Group) {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    object.geometry.dispose()
    for (const material of [object.material].flat()) material.dispose()
  })
}
