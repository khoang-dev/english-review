import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
  Vector4,
} from 'three'
import type { IUniform, ShaderMaterialParameters } from 'three'
import type { Space } from './space'

/** Numbers per piece: five vectors of four. */
const STRIDE = 20
const NAMES = ['aStart', 'aMove', 'aLook', 'aFly', 'aMore']

/** One thing that flies: filled in, then written to a pool, which copies it. */
export class Piece {
  readonly place = new Vector3()
  readonly speed = new Vector3()
  /** Seconds until it is born, and how long it lives. */
  delay = 0
  life = 1
  /** How fast the air slows it down, per second. */
  drag = 1
  gravity = 0
  /** Part of the player's speed that it starts with. */
  carry = 0
  readonly look = new Vector4()
  readonly more = new Vector4()
}

/** Attributes of a piece, and where it is `t` seconds after its birth when it is `age` old. */
export const FLIGHT = /* glsl */ `
  attribute vec4 aStart, aMove, aLook, aFly, aMore;
  vec3 placeAt(float t, float age) {
    float reach = (1.0 - exp(-aFly.z * t)) / aFly.z;
    vec3 p = aStart.xyz + aMove.xyz * reach;
    p.y -= aFly.w * (t - reach) / aFly.z;
    #ifndef WORLD
      p.z += aFly.y * reach - (uDriven - aFly.x) + uPace * (age - t);
    #endif
    return p;
  }
`

/**
 * A ring of pieces that the graphics card moves by itself. Each is written once, when it is born;
 * when all places are taken, the oldest one goes.
 */
export class Pool {
  readonly geometry = new InstancedBufferGeometry()
  private readonly data: Float32Array
  private readonly buffer: InstancedInterleavedBuffer
  private readonly range = { start: 0, count: 0 }
  private next = 0
  private low = Infinity
  private high = -1
  /** When the last piece is gone. */
  private until = -Infinity

  constructor(
    shape: BufferGeometry,
    private readonly space: Space,
    readonly size: number,
  ) {
    this.data = new Float32Array(size * STRIDE)
    this.buffer = new InstancedInterleavedBuffer(this.data, STRIDE)
    this.buffer.setUsage(DynamicDrawUsage)
    this.buffer.onUpload(() => {
      this.low = Infinity
      this.high = -1
    })
    this.geometry.setIndex(shape.index)
    for (const [name, attribute] of Object.entries(shape.attributes))
      this.geometry.setAttribute(name, attribute)
    NAMES.forEach((name, i) =>
      this.geometry.setAttribute(name, new InterleavedBufferAttribute(this.buffer, 4, i * 4)),
    )
    this.geometry.instanceCount = size
  }

  /** `spare` takes the place of the player's speed for pieces that don't need it. */
  add({ place, speed, delay, life, drag, gravity, carry, look, more }: Piece, spare = 0) {
    const { uNow, uDriven, uPace } = this.space.uniforms
    // Backwards, so that the newest are drawn first: they are further from the camera
    this.next = (this.next || this.size) - 1
    const { data } = this
    const birth = uNow.value + delay
    let i = this.next * STRIDE
    data[i++] = place.x
    data[i++] = place.y
    data[i++] = place.z
    data[i++] = birth
    data[i++] = speed.x
    data[i++] = speed.y
    data[i++] = speed.z
    data[i++] = life
    data[i++] = look.x
    data[i++] = look.y
    data[i++] = look.z
    data[i++] = look.w
    data[i++] = uDriven.value + uPace.value * delay
    data[i++] = uPace.value * carry + spare
    data[i++] = Math.max(0.05, drag)
    data[i++] = gravity
    data[i++] = more.x
    data[i++] = more.y
    data[i++] = more.z
    data[i++] = more.w
    this.low = Math.min(this.low, this.next)
    this.high = Math.max(this.high, this.next)
    this.until = Math.max(this.until, birth + life)
  }

  /** Send new pieces to the graphics card; says whether any is alive. */
  flush(): boolean {
    if (this.high >= 0) {
      this.range.start = this.low * STRIDE
      this.range.count = (this.high - this.low + 1) * STRIDE
      this.buffer.updateRanges.length = 0
      this.buffer.updateRanges.push(this.range)
      this.buffer.needsUpdate = true
    }
    return this.space.uniforms.uNow.value < this.until
  }

  clear() {
    this.data.fill(0)
    this.low = 0
    this.high = this.size - 1
    this.until = -Infinity
  }
}

/** A band of quads: x is -1 or 1, y runs from 0 to 1. */
export function createBand(steps: number): BufferGeometry {
  const position = new Float32Array((steps + 1) * 6)
  const index: number[] = []
  for (let i = 0; i <= steps; i++) {
    position.set([-1, i / steps, 0, 1, i / steps, 0], i * 6)
    const a = i * 2
    if (i < steps) index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setIndex(index)
  return geometry
}

/** The same shape many times, each with four random numbers from 0 to 1. */
export function scatter(shape: BufferGeometry, count: number): InstancedBufferGeometry {
  const seeds = new Float32Array(count * 4).map(() => Math.random())
  const buffer = new InstancedInterleavedBuffer(seeds, 4)
  const geometry = new InstancedBufferGeometry()
  geometry.setIndex(shape.index)
  for (const [name, attribute] of Object.entries(shape.attributes))
    geometry.setAttribute(name, attribute)
  geometry.setAttribute('aSeed', new InterleavedBufferAttribute(buffer, 4, 0))
  geometry.instanceCount = count
  return geometry
}

type Options = Omit<ShaderMaterialParameters, 'uniforms'> & {
  uniforms: Record<string, IUniform>
}

/** Fog with the shared uniforms kept as they are: merging would copy them. */
export function effectMaterial({ uniforms, ...options }: Options): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    ...options,
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), ...uniforms },
  })
}

/** For things that are only light. */
export const LIGHT = { blending: AdditiveBlending, premultipliedAlpha: true } as const

/** How much light of distant things gets through the haze. */
export const HAZE = /* glsl */ `
  uniform float fogDensity;
  float through(float depth) { return exp(-fogDensity * fogDensity * depth * depth); }
`

export function effectMesh(geometry: BufferGeometry, material: ShaderMaterial, order: number) {
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = order
  return mesh
}

/** What is drawn first, from the far sky to what is closest to the camera. */
export const ORDER = {
  fireworks: -50,
  mist: 20,
  trails: 21,
  flames: 22,
  smoke: 23,
  paper: 24,
  shards: 25,
  lights: 26,
  air: 27,
} as const
