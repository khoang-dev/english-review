import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  MathUtils,
  Points,
  ShaderMaterial,
} from 'three'
import type { ColorRepresentation, Vector3 } from 'three'

/**
 * Soft lights drawn as camera-facing sprites: bulbs, windows, sparks. Looks like a bloom effect
 * without the cost of one, so it also runs on phones.
 */

/** Shared by all glows and the snow; the engine updates them once per frame. */
export const glowUniforms = {
  uTime: { value: 0 },
  /** Pixels per world unit at distance 1. */
  uScale: { value: 1 },
}

const vertexShader = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aOn;
  uniform float uTime;
  uniform float uScale;
  uniform float uTwinkle;
  varying vec3 vColor;
  varying float vOn;
  void main() {
    vColor = aColor;
    vOn = aOn * mix(1.0, 0.6 + 0.4 * sin(uTime * 3.0 + aPhase), uTwinkle);
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    // Towards the camera a little, so the thing it sits on doesn't cut the glow in half
    view.z += 0.2;
    gl_Position = projectionMatrix * view;
    gl_PointSize = aSize * (0.4 + 0.6 * min(1.0, vOn)) * uScale / -view.z;
  }
`

const fragmentShader = /* glsl */ `
  uniform float uIdle;
  varying vec3 vColor;
  varying float vOn;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float core = smoothstep(0.26, 0.05, d);
    float halo = pow(1.0 - d, 2.6);
    vec3 light = vColor * halo * 0.75 + mix(vColor, vec3(1.0), 0.5) * core;
    gl_FragColor = vec4(light * vOn + vColor * core * uIdle, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export interface Glow {
  position: Vector3 | [number, number, number]
  color: ColorRepresentation
  /** Diameter of the whole halo in world units. */
  size: number
  /** Brightness: 0 is off. */
  on?: number
}

export class GlowPoints {
  readonly points: Points<BufferGeometry, ShaderMaterial>
  private readonly attributes: Record<
    'position' | 'aColor' | 'aSize' | 'aPhase' | 'aOn',
    BufferAttribute
  >
  private readonly color = new Color()

  constructor(
    readonly count: number,
    /** `twinkle` 0–1; `idle` is how much of a switched-off bulb you still see. */
    { twinkle = 0, idle = 0 } = {},
  ) {
    const geometry = new BufferGeometry()
    const attribute = (size: number) => new BufferAttribute(new Float32Array(count * size), size)
    this.attributes = {
      position: attribute(3),
      aColor: attribute(3),
      aSize: attribute(1),
      aPhase: attribute(1),
      aOn: attribute(1),
    }
    for (const [name, value] of Object.entries(this.attributes)) geometry.setAttribute(name, value)
    for (let i = 0; i < count; i++) this.attributes.aPhase.setX(i, Math.random() * Math.PI * 2)
    this.points = new Points(
      geometry,
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: { ...glowUniforms, uTwinkle: { value: twinkle }, uIdle: { value: idle } },
        blending: AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    )
    this.points.frustumCulled = false
  }

  set(i: number, { position, color, size, on = 1 }: Glow) {
    const [x, y, z] = Array.isArray(position) ? position : position.toArray()
    this.attributes.position.setXYZ(i, x, y, z)
    this.color.set(color)
    this.attributes.aColor.setXYZ(i, this.color.r, this.color.g, this.color.b)
    this.attributes.aSize.setX(i, size)
    this.attributes.aOn.setX(i, on)
    for (const attribute of Object.values(this.attributes)) attribute.needsUpdate = true
  }

  move(i: number, x: number, y: number, z: number) {
    this.attributes.position.setXYZ(i, x, y, z)
    this.attributes.position.needsUpdate = true
  }

  turnOn(i: number, on: number) {
    this.attributes.aOn.setX(i, on)
    this.attributes.aOn.needsUpdate = true
  }

  set twinkle(value: number) {
    this.points.material.uniforms.uTwinkle!.value = value
  }
}

interface Spark {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  life: number
  span: number
  gravity: number
}

/** Short-lived flying lights: trails, bursts and fireworks, reusing a fixed pool. */
export class Sparks {
  readonly glow: GlowPoints
  private readonly sparks: (Spark | undefined)[]
  private next = 0

  constructor(private readonly size = 420) {
    this.glow = new GlowPoints(size)
    this.sparks = Array.from({ length: size }, () => undefined)
  }

  emit(
    at: Vector3,
    color: ColorRepresentation,
    { count = 1, speed = 1, size = 0.3, life = 0.8, gravity = 2, round = false } = {},
  ) {
    for (let n = 0; n < count; n++) {
      const i = this.next
      this.next = (this.next + 1) % this.size
      const angle = Math.random() * Math.PI * 2
      const lift = Math.random() * 2 - 1
      const flat = Math.sqrt(1 - lift * lift)
      const v = speed * (round ? MathUtils.randFloat(0.85, 1) : MathUtils.randFloat(0.2, 1))
      const span = life * MathUtils.randFloat(0.6, 1)
      this.sparks[i] = {
        x: at.x,
        y: at.y,
        z: at.z,
        vx: Math.cos(angle) * flat * v,
        vy: lift * v,
        vz: Math.sin(angle) * flat * v,
        life: span,
        span,
        gravity,
      }
      this.glow.set(i, { position: at, color, size: size * MathUtils.randFloat(0.6, 1.2) })
    }
  }

  update(dt: number) {
    const drag = Math.exp(-1.6 * dt)
    this.sparks.forEach((spark, i) => {
      if (!spark) return
      spark.life -= dt
      if (spark.life <= 0) {
        this.sparks[i] = undefined
        this.glow.turnOn(i, 0)
        return
      }
      spark.vx *= drag
      spark.vz *= drag
      spark.vy = spark.vy * drag - spark.gravity * dt
      spark.x += spark.vx * dt
      spark.y += spark.vy * dt
      spark.z += spark.vz * dt
      this.glow.move(i, spark.x, spark.y, spark.z)
      this.glow.turnOn(i, spark.life / spark.span)
    })
  }
}
