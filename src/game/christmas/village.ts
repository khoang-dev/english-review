import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
} from 'three'
import type { BufferGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GlowPoints } from './glow'

/** Everything around the tree: snow, cabins, forest, presents, a toy train and a snowman. */

const SNOW = '#dfe9fb'
const WARM = '#ffc46b'

function part(
  geometry: BufferGeometry,
  color: string,
  [x, y, z]: readonly [number, number, number] = [0, 0, 0],
  { metalness = 0, roughness = 0.75 } = {},
): Mesh {
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, metalness, roughness }))
  mesh.position.set(x, y, z)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

/** Flat around the tree and towards the camera, hills further back. */
function groundHeight(x: number, z: number): number {
  const back = MathUtils.smoothstep(-z, 12, 55)
  const sides = MathUtils.smoothstep(Math.abs(x), 16, 60) * MathUtils.smoothstep(-z, -14, 12)
  const waves =
    Math.sin(x * 0.09 + 1.2) * 1.7 + Math.sin(x * 0.05 - z * 0.07) * 2 + Math.sin(z * 0.13) * 0.8
  const ripple = Math.sin(x * 0.55 + z * 0.3) * 0.05 + Math.sin(z * 0.7 - x * 0.2) * 0.04
  return Math.max(back, sides) * (3.6 + waves) + ripple
}

function createGround(): Mesh {
  const geometry = new PlaneGeometry(190, 200, 95, 100).rotateX(-Math.PI / 2).translate(0, 0, -10)
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++)
    position.setY(i, groundHeight(position.getX(i), position.getZ(i)))
  geometry.computeVertexNormals()
  const ground = new Mesh(geometry, new MeshStandardMaterial({ color: SNOW, roughness: 0.95 }))
  ground.receiveShadow = true
  return ground
}

/** Snowy fir trees, all in one draw call. */
function createForest(): InstancedMesh {
  const layer = (geometry: BufferGeometry, color: string) => {
    const { r, g, b } = new Color(color)
    const count = geometry.getAttribute('position').count
    geometry.setAttribute(
      'color',
      new Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3),
    )
    return geometry
  }
  const parts = [layer(new CylinderGeometry(0.16, 0.2, 0.8, 7).translate(0, 0.4, 0), '#4a3222')]
  for (const [y, radius, height] of [
    [1.4, 1.25, 1.7],
    [2.35, 0.98, 1.5],
    [3.2, 0.68, 1.3],
  ] as const) {
    parts.push(
      layer(new ConeGeometry(radius, height, 9).translate(0, y, 0), '#1d5a45'),
      layer(
        new ConeGeometry(radius * 0.72, height * 0.62, 9).translate(0, y + height * 0.215, 0),
        '#eef5ff',
      ),
    )
  }
  const spots: [number, number][] = []
  for (let i = 0; spots.length < 110; i++) {
    const x = MathUtils.seededRandom(i * 7 + 1) * 120 - 60
    const z = -10 - MathUtils.seededRandom(i * 13 + 5) * 48
    // Leave room behind the tree and for the cabins
    if (Math.abs(x) < 5 && z > -26) continue
    if (CABINS.some(([cx, cz]) => Math.hypot(cx - x, cz - z) < 4.2)) continue
    spots.push([x, z])
  }
  const forest = new InstancedMesh(
    mergeGeometries(parts),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    spots.length,
  )
  const dummy = new Object3D()
  spots.forEach(([x, z], i) => {
    dummy.position.set(x, groundHeight(x, z) - 0.1, z)
    dummy.scale.setScalar(MathUtils.lerp(0.8, 1.9, MathUtils.seededRandom(i + 99)))
    dummy.rotation.y = i
    dummy.updateMatrix()
    forest.setMatrixAt(i, dummy.matrix)
  })
  forest.castShadow = true
  return forest
}

/** x, z, turn, wall colour. */
const CABINS = [
  [-7.6, -11, 0.45, '#9a5a3c'],
  [8.4, -13, -0.4, '#8a4b38'],
  [-16.5, -15, 0.6, '#a86a42'],
  [17.5, -17, -0.55, '#96573a'],
  [26, -11, -0.7, '#8a4b38'],
  [-26, -10, 0.8, '#96573a'],
] as const

function gable(width: number, height: number, depth: number): ExtrudeGeometry {
  const shape = new Shape()
  shape.moveTo(-width / 2, 0)
  shape.lineTo(0, height)
  shape.lineTo(width / 2, 0)
  shape.closePath()
  return new ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2)
}

function createCabin(color: string): { cabin: Group; windows: [number, number, number][] } {
  const cabin = new Group()
  const windows: [number, number, number][] = [
    [-0.95, 1.15, 1.56],
    [0.95, 1.15, 1.56],
    [0, 2.55, 1.56],
  ]
  cabin.add(
    part(new BoxGeometry(3.6, 2.1, 3), color, [0, 1.05, 0]),
    part(gable(3.6, 1.8, 3), color, [0, 2.1, 0]),
    part(new BoxGeometry(0.66, 1.25, 0.1), '#5b2b22', [0, 0.65, 1.54]),
    part(new BoxGeometry(0.5, 1.7, 0.5), '#7c4a3a', [1, 3.6, -0.5]),
    part(new BoxGeometry(0.62, 0.16, 0.62), '#f3f8ff', [1, 4.5, -0.5]),
  )
  // Thick snow on both sides of the roof
  for (const side of [-1, 1]) {
    const snow = part(new RoundedBoxGeometry(2.95, 0.3, 3.7, 3, 0.14), '#f3f8ff')
    snow.position.set(side * 1.05, 3.08, 0)
    snow.rotation.z = -side * Math.atan(1)
    cabin.add(snow)
  }
  const glass = new MeshBasicMaterial({ color: '#ffcf7a' })
  for (const [x, y, z] of windows) {
    const pane = new Mesh(new BoxGeometry(0.62, 0.62, 0.06), glass)
    pane.position.set(x, y, z - 0.03)
    cabin.add(
      pane,
      part(new BoxGeometry(0.06, 0.62, 0.05), '#f6e7d2', [x, y, z + 0.02]),
      part(new BoxGeometry(0.62, 0.06, 0.05), '#f6e7d2', [x, y, z + 0.02]),
    )
  }
  return { cabin, windows }
}

function createPresents(): Group {
  const presents = new Group()
  const colors = ['#c5223f', '#f1ead9', '#1f7a62', '#d99a22', '#35589f'] as const
  const ribbons = ['#ffd76a', '#c5223f', '#ffe9c0', '#7d1530', '#f3f8ff'] as const
  const spots = [
    [-2.7, 2.1, 0.95, 0.8],
    [-1.55, 2.9, 0.75, 1],
    [-0.35, 3, 1.05, 0.7],
    [0.95, 3.05, 0.8, 0.95],
    [2.1, 2.5, 1, 0.85],
    [3.05, 1.5, 0.7, 0.7],
    [-3.3, 1, 0.7, 0.65],
    [0.35, 2.3, 0.9, 1.45],
  ] as const
  spots.forEach(([x, z, width, height], i) => {
    const box = new Group()
    const ribbon = ribbons[i % ribbons.length]!
    const shine = { metalness: 0.35, roughness: 0.4 }
    box.add(
      part(new RoundedBoxGeometry(width, height, width, 3, 0.05), colors[i % colors.length]!, [
        0,
        height / 2,
        0,
      ]),
      part(
        new BoxGeometry(width * 0.2, height + 0.03, width + 0.03),
        ribbon,
        [0, height / 2, 0],
        shine,
      ),
      part(
        new BoxGeometry(width + 0.03, height + 0.03, width * 0.2),
        ribbon,
        [0, height / 2, 0],
        shine,
      ),
    )
    for (const side of [-1, 1]) {
      const loop = part(
        new TorusGeometry(width * 0.17, width * 0.05, 8, 18),
        ribbon,
        [side * width * 0.16, height + width * 0.13, 0],
        shine,
      )
      loop.rotation.z = side * -0.5
      box.add(loop)
    }
    box.position.set(x, 0, z)
    box.rotation.y = (i * 1.3) % 0.9
    presents.add(box)
  })
  return presents
}

const TRACK = 4.75

export interface Train {
  group: Group
  /** Drive to `angle` (radians) on the track. */
  drive: (angle: number) => void
}

function createTrain(): Train {
  const group = new Group()
  const steel = { metalness: 0.7, roughness: 0.35 }
  for (const radius of [TRACK - 0.24, TRACK + 0.24]) {
    group.add(
      part(
        new TorusGeometry(radius, 0.035, 6, 96).rotateX(Math.PI / 2),
        '#c9a25a',
        [0, 0.1, 0],
        steel,
      ),
    )
  }
  const sleepers = new InstancedMesh(
    new BoxGeometry(0.14, 0.05, 0.78),
    new MeshStandardMaterial({ color: '#6b4329' }),
    72,
  )
  const dummy = new Object3D()
  for (let i = 0; i < 72; i++) {
    const angle = (i / 72) * Math.PI * 2
    dummy.position.set(Math.sin(angle) * TRACK, 0.06, Math.cos(angle) * TRACK)
    dummy.rotation.y = angle
    dummy.updateMatrix()
    sleepers.setMatrixAt(i, dummy.matrix)
  }
  group.add(sleepers)

  // Cars point along +x, which is the driving direction at the front of the track
  const wheels = (car: Group, xs: number[]) => {
    for (const x of xs)
      for (const z of [-0.27, 0.27])
        car.add(
          part(
            new CylinderGeometry(0.15, 0.15, 0.07, 16).rotateX(Math.PI / 2),
            '#e3b04b',
            [x, 0.25, z],
            steel,
          ),
        )
  }
  const engine = new Group()
  engine.add(
    part(new BoxGeometry(1.15, 0.16, 0.56), '#1f7a62', [0, 0.38, 0]),
    part(
      new CylinderGeometry(0.25, 0.25, 0.75, 20).rotateZ(Math.PI / 2),
      '#c5223f',
      [0.2, 0.68, 0],
      {
        metalness: 0.3,
        roughness: 0.35,
      },
    ),
    part(
      new CylinderGeometry(0.26, 0.26, 0.05, 20).rotateZ(Math.PI / 2),
      '#e3b04b',
      [0.59, 0.68, 0],
      steel,
    ),
    part(new BoxGeometry(0.42, 0.72, 0.56), '#c5223f', [-0.36, 0.8, 0]),
    part(new BoxGeometry(0.56, 0.08, 0.68), '#1f7a62', [-0.36, 1.2, 0]),
    part(new CylinderGeometry(0.12, 0.07, 0.32, 14), '#e3b04b', [0.38, 1.05, 0], steel),
  )
  wheels(engine, [-0.35, 0.05, 0.42])

  const cars = [engine]
  for (const [color, load] of [
    ['#1f7a62', '#d99a22'],
    ['#d99a22', '#c5223f'],
    ['#35589f', '#f1ead9'],
  ] as const) {
    const car = new Group()
    car.add(
      part(new RoundedBoxGeometry(0.9, 0.42, 0.56, 3, 0.06), color, [0, 0.55, 0]),
      part(new SphereGeometry(0.2, 16, 12), load, [-0.2, 0.84, 0.05], {
        metalness: 0.4,
        roughness: 0.25,
      }),
      part(new SphereGeometry(0.17, 16, 12), color, [0.2, 0.82, -0.05], {
        metalness: 0.4,
        roughness: 0.25,
      }),
    )
    wheels(car, [-0.28, 0.28])
    cars.push(car)
  }
  group.add(...cars)

  return {
    group,
    drive(angle) {
      cars.forEach((car, i) => {
        const at = angle - i * 0.245
        car.position.set(Math.sin(at) * TRACK, 0, Math.cos(at) * TRACK)
        car.rotation.y = at
      })
    },
  }
}

function createSnowman(): Group {
  const snowman = new Group()
  const white = '#f4f8ff'
  const coal = '#23202b'
  const nose = part(
    new ConeGeometry(0.07, 0.42, 10).rotateX(Math.PI / 2),
    '#f08a35',
    [0, 2.12, 0.55],
  )
  snowman.add(
    part(new SphereGeometry(0.75, 26, 20), white, [0, 0.62, 0]),
    part(new SphereGeometry(0.54, 26, 20), white, [0, 1.5, 0]),
    part(new SphereGeometry(0.4, 26, 20), white, [0, 2.15, 0]),
    part(new TorusGeometry(0.36, 0.1, 10, 26).rotateX(Math.PI / 2), '#c5223f', [0, 1.86, 0]),
    part(new BoxGeometry(0.18, 0.55, 0.08), '#c5223f', [0.24, 1.6, 0.46]),
    part(new CylinderGeometry(0.46, 0.46, 0.06, 24), coal, [0, 2.46, 0]),
    part(new CylinderGeometry(0.29, 0.31, 0.44, 24), coal, [0, 2.7, 0]),
    part(new CylinderGeometry(0.315, 0.315, 0.1, 24), '#c5223f', [0, 2.54, 0]),
    nose,
  )
  for (const [x, y, z] of [
    [-0.14, 2.24, 0.36],
    [0.14, 2.24, 0.36],
    [0, 1.66, 0.52],
    [0, 1.42, 0.54],
  ] as const)
    snowman.add(part(new SphereGeometry(0.05, 10, 8), coal, [x, y, z]))
  for (const side of [-1, 1]) {
    const arm = part(new CylinderGeometry(0.03, 0.045, 0.95, 6), '#5b3a26', [side * 0.82, 1.75, 0])
    arm.rotation.z = side * -0.95
    snowman.add(arm)
  }
  return snowman
}

function createLamp(): Group {
  const lamp = new Group()
  const iron = { metalness: 0.5, roughness: 0.5 }
  const bulb = new Mesh(
    new SphereGeometry(0.17, 14, 12),
    new MeshBasicMaterial({ color: '#ffe2a6' }),
  )
  bulb.position.y = 3.05
  lamp.add(
    part(new CylinderGeometry(0.06, 0.09, 2.7, 10), '#2a2f45', [0, 1.35, 0], iron),
    part(new CylinderGeometry(0.2, 0.2, 0.08, 12), '#2a2f45', [0, 2.74, 0], iron),
    part(new ConeGeometry(0.34, 0.26, 4), '#2a2f45', [0, 3.44, 0], iron),
    part(new ConeGeometry(0.26, 0.16, 4), '#f3f8ff', [0, 3.56, 0]),
    bulb,
  )
  return lamp
}

export interface Village {
  group: Group
  train: Train
}

export function createVillage(): Village {
  const group = new Group()
  group.add(createGround(), createForest(), createPresents())

  const glows: { position: [number, number, number]; size: number; on: number }[] = []
  for (const [x, z, turn, color] of CABINS) {
    const { cabin, windows } = createCabin(color)
    const y = groundHeight(x, z) - 0.15
    cabin.position.set(x, y, z)
    cabin.rotation.y = turn
    cabin.scale.setScalar(1.15)
    group.add(cabin)
    cabin.updateMatrixWorld()
    for (const [wx, wy, wz] of windows) {
      const at = cabin.localToWorld(cabin.position.clone().set(wx, wy, wz))
      glows.push({ position: [at.x, at.y, at.z], size: 2.6, on: 0.42 })
    }
  }

  const snowman = createSnowman()
  snowman.position.set(5.7, 0, 1.8)
  snowman.rotation.y = -0.35
  group.add(snowman)
  for (const [x, z] of [
    [-5.9, 1.6],
    [11.5, -4.5],
  ] as const) {
    const lamp = createLamp()
    lamp.position.set(x, 0, z)
    group.add(lamp)
    glows.push({ position: [x, 3.05, z], size: 3, on: 0.5 })
  }
  const lights = new GlowPoints(glows.length)
  glows.forEach((glow, i) => lights.set(i, { ...glow, color: WARM }))
  group.add(lights.points)

  // Snow crystals that catch the light
  const glints = new GlowPoints(130, { twinkle: 1 })
  for (let i = 0; i < glints.count; i++) {
    const x = MathUtils.randFloatSpread(36)
    const z = MathUtils.randFloat(-9, 15)
    glints.set(i, {
      position: [x, groundHeight(x, z) + 0.03, z],
      color: '#dbe8ff',
      size: 0.24,
      on: 0.55,
    })
  }
  group.add(glints.points)

  const train = createTrain()
  group.add(train.group)
  return { group, train }
}
