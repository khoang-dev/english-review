import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three'
import type { IUniform } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { softBox } from '../../kit/geometry'
import { shared } from '../../shared'
import { between, random, Sketch } from './kit'
import { groundAt, shoreAt, spotAt, standAt } from './land'
import { LOOKOUT, PIER } from './plan'
import { box, paint, post } from './shapes'

const at = (x: number, y: number, z: number) => new Vector3(x, y, z)

/** Small lamps seen from afar: a round glow that grows stronger towards the night. */
export class Lights {
  private readonly position: number[] = []
  private readonly size: number[] = []

  readonly add = (place: Vector3, size: number) => {
    this.position.push(place.x, place.y, place.z)
    this.size.push(size)
  }

  mesh(evening: IUniform<number>): Points {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.position, 3))
    geometry.setAttribute('size', new Float32BufferAttribute(this.size, 1))
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uEvening: evening, uNight: shared.uNight, uResolution: shared.uResolution },
      vertexShader: /* glsl */ `
        attribute float size;
        uniform vec2 uResolution;
        void main() {
          vec4 place = viewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * place;
          gl_PointSize = clamp(size * 7.0 * projectionMatrix[1][1] * uResolution.y * 0.5 / -place.z, 3.0, 220.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uEvening, uNight;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float glow = pow(max(0.0, 1.0 - r), 2.6) * 0.5 + smoothstep(0.17, 0.05, r) * 2.0;
          gl_FragColor = vec4(vec3(1.0, 0.62, 0.27) * glow * (0.25 + uEvening + uNight), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const points = new Points(geometry, material)
    points.frustumCulled = false
    points.renderOrder = 4
    return points
  }
}

const STRIPES = [
  ['#f6ecd9', '#e2583e'],
  ['#f6ecd9', '#2f8f8c'],
  ['#f9d48a', '#f6ecd9'],
  ['#f6ecd9', '#d8708f'],
] as const

/** A parasol with coloured panels, standing where `sketch.matrix` says. */
function parasol(sketch: Sketch, look: number, x = 0, z = 0) {
  const [light, bright] = STRIPES[look % STRIPES.length]!
  post(sketch, [x, 0, z], 0.035, 2.5, paint('#d9c7a6'), 0.03, 5)
  const roof = new ConeGeometry(1.45, 0.62, 16, 1, true).toNonIndexed()
  let corner = 0
  sketch.add(
    roof.translate(x, 2.5, z),
    (_, __, out) => out.copy(paint(Math.floor(corner++ / 12) % 2 ? light : bright)),
    0.12,
  )
  const rim = new ConeGeometry(1.45, 0.05, 16, 1, true)
  sketch.add(rim.scale(1, -1, 1).translate(x, 2.17, z), paint('#8f6a4c'))
}

function table(sketch: Sketch) {
  const wood = paint('#a87d54')
  box(sketch, [0, 0.72, 0], [1.9, 0.07, 0.85], wood)
  for (const z of [-0.85, 0.85]) box(sketch, [0, 0.42, z], [1.9, 0.06, 0.3], wood)
  for (const x of [-0.7, 0.7]) {
    box(sketch, [x, 0, 0], [0.09, 0.72, 0.6], paint('#6f5138'))
    box(sketch, [x, 0.36, 0], [0.08, 0.07, 1.8], paint('#6f5138'))
  }
}

/** An old camper van with surfboards on its roof, nose towards -z. */
function camper(sketch: Sketch) {
  const [cream, teal, glass] = [paint('#fbf0da'), paint('#2f9a98'), paint('#1f2c36')]
  const body = softBox(1.8, 1.05, 4.3, 0.24, 4).translate(0, 0.88, 0)
  sketch.add(body, () => teal, 0, 0.7)
  const cabin = softBox(1.7, 0.98, 4, 0.26, 4).translate(0, 1.62, 0.08)
  sketch.add(cabin, (point, _, out) => out.copy(point.y > 1.86 ? cream : teal), 0, 0.6)
  box(sketch, [0, 1.22, 0], [1.84, 0.09, 4.2], cream, 0, 0.6)
  for (const side of [-1, 1]) {
    for (const [z, long] of [
      [-1.35, 0.72],
      [-0.42, 0.95],
      [0.62, 0.95],
      [1.5, 0.6],
    ] as const)
      box(sketch, [side * 0.83, 1.4, z], [0.06, 0.5, long], glass, 0, 1)
    for (const z of [-1.4, 1.35]) {
      const wheel = new Sketch()
      post(wheel, [0, -0.12, 0], 0.33, 0.24, paint('#1b1a1b'), 0.33, 14)
      post(wheel, [0, 0.1, 0], 0.19, 0.04, cream, 0.17, 10, 0, 0.8)
      const turned = wheel.geometry().rotateZ((-side * Math.PI) / 2)
      const dark = turned.getAttribute('position').count
      let point = 0
      const split = dark - 44
      sketch.add(
        turned.translate(side * 0.84, 0.33, z),
        (_, __, out) => out.copy(point++ < split ? paint('#1b1a1b') : cream),
        0,
        0.3,
      )
    }
    post(sketch, [side * 0.55, 0.86, -2.17], 0.15, 0.03, paint('#ffe9b8'), 0.15, 10, 0.5, 0.8)
  }
  box(sketch, [0, 1.4, -1.94], [1.4, 0.52, 0.1], glass, 0, 1)
  box(sketch, [0, 1.42, 2.06], [1.2, 0.44, 0.06], glass, 0, 1)
  for (const z of [-2.2, 2.2])
    box(sketch, [0, 0.44, z], [1.8, 0.14, 0.14], paint('#e6e4de'), 0, 0.9)
  // Roof rack with two boards
  for (const z of [-1.1, 0.2, 1.4]) box(sketch, [0, 2.12, z], [1.4, 0.06, 0.06], paint('#7a5b41'))
  for (const [x, color] of [
    [-0.3, '#f2a03c'],
    [0.32, '#e2583e'],
  ] as const) {
    const board = softBox(0.5, 0.08, 2.9, 0.04, 2)
    const points = board.getAttribute('position')
    for (let i = 0; i < points.count; i++) {
      const taper = 1 - Math.abs(points.getZ(i) / 1.5) ** 2.6 * 0.9
      points.setX(i, points.getX(i) * taper)
    }
    sketch.add(board.translate(x, 2.22, 0.1), paint(color), 0, 0.7)
  }
}

/** The lookout beside the start: paving, a low wall, parasols and a parked camper. */
function lookout(sketch: Sketch, lights: Lights) {
  const chance = random(12)
  const stone = new Color()
  sketch.matrix.identity()
  const edge = -23.5
  for (let s = LOOKOUT.from; s < LOOKOUT.to; s += 2)
    for (let x = -9.6; x > edge; x -= 2) {
      stone.set('#c9ad8a').multiplyScalar(between(chance, 0.78, 1.08))
      const corner = (ds: number, dx: number) =>
        spotAt(s + ds, x - dx, groundAt(s + ds, x - dx) + 0.07)
      sketch.quad([corner(0, 2), corner(0, 0), corner(2, 0), corner(2, 2)], stone)
    }
  for (let s = LOOKOUT.from; s < LOOKOUT.to; s += 1.5) {
    standAt(s + 0.75, edge, 0, 1, 0.35, sketch.matrix)
    stone.set('#d3bd9c').multiplyScalar(between(chance, 0.82, 1.08))
    box(sketch, [0, 0, 0], [0.5, 1.05, 1.52], stone.clone())
    box(sketch, [0, 1.05, 0], [0.68, 0.12, 1.54], paint('#e8d8bc'))
  }
  // Posts along the wall carry a string of lamps
  for (let s = LOOKOUT.from + 2; s < LOOKOUT.to; s += 9) {
    standAt(s, edge, 0, 1, 0, sketch.matrix)
    post(sketch, [0, 0.5, 0], 0.05, 3, paint('#4a3a30'), 0.04, 5)
    if (s + 9 < LOOKOUT.to)
      for (let i = 0; i < 9; i++) {
        const t = i / 9
        const place = spotAt(s + t * 9, edge, groundAt(s + t * 9, edge) + 3.45 - 2.6 * t * (1 - t))
        lights.add(place, 0.07)
      }
  }
  const spots = [
    [33, -18.6],
    [41, -20.4],
    [49, -17.8],
    [71, -19.6],
    [79, -17.4],
    [88, -20],
    [96, -18],
  ] as const
  spots.forEach(([s, x], i) => {
    standAt(s, x, between(chance, -0.6, 0.6), 1, -0.07, sketch.matrix)
    parasol(sketch, i)
    table(sketch)
  })
  standAt(59, -14.2, 2.1, 1.15, -0.07, sketch.matrix)
  camper(sketch)
  // Flower tubs
  for (let s = 30; s < 104; s += 12) {
    standAt(s, -10.6, 0, 1, -0.07, sketch.matrix)
    post(sketch, [0, 0, 0], 0.34, 0.5, paint('#b8653f'), 0.44, 9)
  }
}

function beachLife(sketch: Sketch) {
  const chance = random(52)
  for (let i = 0; i < 26; i++) {
    const s = i < 15 ? between(chance, 160, 292) : between(chance, 530, 622)
    const x = shoreAt(s) + between(chance, 5, 17)
    if (Math.abs(s - PIER.s) < 5) continue
    standAt(s, x, between(chance, -0.5, 0.5), 1, 0, sketch.matrix)
    parasol(sketch, Math.floor(chance() * 4))
    for (const side of [-0.7, 0.7]) {
      const [, color] = STRIPES[Math.floor(chance() * 4)]!
      box(sketch, [side, 0.28, 0.3], [0.62, 0.08, 1.9], paint(color))
    }
  }
}

/** Telephone poles; returns the ends of their wires. */
function poles(sketch: Sketch): Vector3[] {
  const wires: Vector3[] = []
  const chance = random(33)
  for (const [from, to] of [
    [352, 940],
    [1172, 1580],
  ] as const) {
    let before: Vector3[] = []
    for (let s = from; s < to; s += 41) {
      standAt(s, 11.5, between(chance, -0.05, 0.05), 1, 0.4, sketch.matrix)
      sketch.matrix.multiply(new Matrix4().makeRotationZ(between(chance, -0.03, 0.03)))
      post(sketch, [0, 0, 0], 0.15, 8.8, paint('#6a4f3b'), 0.1, 6)
      box(sketch, [0, 7.9, 0], [2, 0.13, 0.13], paint('#5a4332'))
      const ends = [-0.9, 0.15, 0.9].map((x) => {
        post(sketch, [x, 8.03, 0], 0.045, 0.18, paint('#d8e6e2'), 0.035, 5, 0, 0.8)
        return at(x, 8.2, 0).applyMatrix4(sketch.matrix)
      })
      before.forEach((start, i) => {
        const point = (t: number) => {
          const place = start.clone().lerp(ends[i]!, t)
          place.y -= 3.6 * t * (1 - t)
          return place
        }
        for (let k = 0; k < 10; k++) wires.push(point(k / 10), point((k + 1) / 10))
      })
      before = ends
    }
  }
  return wires
}

// ——— Signs ———

type Spot = readonly [x: number, y: number, width: number, height: number]
const PICTURES = {
  bend: [0, 0, 256, 256],
  drive: [256, 0, 768, 256],
  city: [0, 256, 512, 256],
  tunnel: [512, 256, 512, 256],
} as const satisfies Record<string, Spot>

function paintSigns(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const pen = canvas.getContext('2d')!
  const write = (text: string, x: number, y: number, size: number, color: string) => {
    pen.fillStyle = color
    pen.font = `800 ${size}px 'Nunito Variable', sans-serif`
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    pen.fillText(text, x, y)
  }
  // White arrows on red, for bends to the right
  pen.fillStyle = '#c2281f'
  pen.fillRect(0, 0, 256, 256)
  pen.strokeStyle = '#fff6ea'
  pen.lineWidth = 46
  pen.beginPath()
  for (const x of [58, 148]) {
    pen.moveTo(x, 20)
    pen.lineTo(x + 66, 128)
    pen.lineTo(x, 236)
  }
  pen.stroke()
  // Three boards of weathered wood
  const chance = random(4)
  for (let board = 0; board < 3; board++) {
    pen.fillStyle = ['#8a5a36', '#96643d', '#7f5231'][board]!
    pen.fillRect(256, board * 86, 768, 84)
    for (let i = 0; i < 46; i++) {
      pen.fillStyle = `rgba(${chance() < 0.5 ? '50,26,12' : '214,160,108'},${between(chance, 0.08, 0.26)})`
      pen.fillRect(256 + chance() * 700, board * 86 + chance() * 82, between(chance, 40, 330), 2)
    }
    pen.fillStyle = '#2a170c'
    pen.fillRect(256, board * 86 + 83, 768, 4)
  }
  write('OCEAN DRIVE', 643, 133, 104, '#3a1f10')
  write('OCEAN DRIVE', 640, 128, 104, '#fff0d2')
  const board = (x: number, lines: [string, string]) => {
    pen.fillStyle = '#f4f1e6'
    pen.fillRect(x, 256, 512, 256)
    pen.fillStyle = '#1c5f4a'
    pen.fillRect(x + 12, 268, 488, 232)
    lines.forEach((line, i) => {
      const [name, distance] = line.split('|') as [string, string]
      pen.textAlign = 'left'
      write(name, x + 150, 328 + i * 112, 76, '#fffdf4')
      write(distance, x + 398, 328 + i * 112, 66, i ? '#ffe9a8' : '#fffdf4')
    })
  }
  board(0, ['BEACH|400', 'CITY|3 km'])
  board(512, ['TUNNEL|300', 'CITY|2 km'])
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function createSigns(sketch: Sketch): Mesh {
  const boards: BufferGeometry[] = []
  const matrix = new Matrix4()
  const add = (
    picture: keyof typeof PICTURES,
    s: number,
    x: number,
    yaw: number,
    size: readonly [width: number, height: number, up: number],
    flip = false,
  ) => {
    const [width, height, up] = size
    const [px, py, pw, ph] = PICTURES[picture]
    standAt(s, x, yaw, 1, 0, matrix)
    sketch.matrix.copy(matrix)
    const half = Math.max(0.01, width / 2 - 0.35)
    for (const side of width > 1.5 ? [-half, half] : [0])
      post(
        sketch,
        [side, -0.4, -0.08],
        width > 3 ? 0.11 : 0.05,
        up + height / 2 + 0.5,
        paint('#6b5442'),
        undefined,
        6,
      )
    box(sketch, [0, up - height / 2, -0.045], [width, height, 0.05], paint('#7d746a'))
    const plane = new PlaneGeometry(width, height)
    const uv = plane.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) {
      const u = flip ? 1 - uv.getX(i) : uv.getX(i)
      uv.setXY(i, (px + u * pw) / 1024, 1 - (py + (1 - uv.getY(i)) * ph) / 512)
    }
    boards.push(plane.translate(0, up, 0).applyMatrix4(matrix))
  }
  add('drive', 96, 13.2, -0.16, [4.8, 1.6, 2.4])
  add('city', 352, 11.2, -0.06, [3.2, 1.6, 3.1])
  add('tunnel', 1300, 11.2, -0.06, [3.2, 1.6, 3.1])
  for (let s = 492; s < 690; s += 28) add('bend', s, -9.7, 0.12, [0.95, 0.95, 1.55])
  for (let s = 852; s < 1060; s += 28) add('bend', s, 9.6, -0.12, [0.95, 0.95, 1.55], true)
  for (let s = 1172; s < 1345; s += 28) add('bend', s, -9.7, 0.12, [0.95, 0.95, 1.55])
  const geometry = mergeGeometries(boards)
  for (const board of boards) board.dispose()
  const map = paintSigns()
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ map, roughness: 0.5 }))
  mesh.receiveShadow = true
  return mesh
}

/** Lookout, beach, poles and signs: solid things go into `sketch`, the rest is returned. */
export function sketchProps(sketch: Sketch, lights: Lights): Group {
  const group = new Group()
  lookout(sketch, lights)
  beachLife(sketch)
  const wires = poles(sketch)
  const lines = new LineSegments(
    new BufferGeometry().setFromPoints(wires),
    new LineBasicMaterial({ color: '#2b211d', transparent: true, opacity: 0.75 }),
  )
  lines.frustumCulled = false
  group.add(lines, createSigns(sketch))
  return group
}
