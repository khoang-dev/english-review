import {
  BoxGeometry,
  Color,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  MathUtils,
  Vector3,
} from 'three'
import type { Texture } from 'three'
import type { CarModel, Frame } from '../types'
import type { Lights } from './lights'
import { KIND, TINT } from './lights'
import { createBand, effectMaterial, effectMesh, LIGHT, ORDER, Piece } from './pool'
import type { Smoke } from './smoke'
import { ROAD_SPACE } from './space'
import type { Space } from './space'

const MOST = 6
/** Half the width of the box around a flame, and its length. */
const WIDE = 0.27
const LONG = 2.1

const flameVertex = /* glsl */ `
  attribute vec4 aPipe;
  varying vec3 vPoint;
  flat varying vec3 vEye;
  flat varying float vSeed;
  void main() {
    vPoint = position;
    vSeed = aPipe.w;
    // The camera as seen from the end of the pipe
    vEye = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz - aPipe.xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position + aPipe.xyz, 1.0);
  }
`

/** Walks along the view ray through the flame and adds up its light, so it has real depth. */
const flameFragment = /* glsl */ `
  uniform float uNow, uBurn, uCalm;
  uniform sampler2D uNoise;
  varying vec3 vPoint;
  flat varying vec3 vEye;
  flat varying float vSeed;

  vec3 burning(vec3 p, float size) {
    float q = p.z / size;
    if (q > 1.0) return vec3(0.0);
    vec2 wobble = texture2D(uNoise, vec2(p.z * 0.35 - uNow * 2.3, vSeed)).rg - 0.47;
    p.xy += wobble * 0.16 * q;
    float r = length(p.xy);
    // Outer cone, torn by noise that rushes backwards
    float torn = texture2D(uNoise, vec2(atan(p.y, p.x) * 0.159 + vSeed, p.z * 0.5 - uNow * 4.5)).b;
    float around = mix(0.055, 0.17, smoothstep(0.0, 0.4, q)) * sqrt(1.0 - q);
    float cone = smoothstep(1.0, 0.1, r / around + (torn - 0.42) * 1.3) * (1.0 - q * 0.7);
    vec3 hue = mix(vec3(0.28, 0.16, 1.0), vec3(0.95, 0.16, 0.75), smoothstep(0.08, 0.42, q));
    hue = mix(hue, vec3(1.0, 0.36, 0.06), smoothstep(0.45, 0.85, q));
    vec3 light = hue * cone * 5.0;
    // White-blue core with bright diamonds where the gas bounces off the air
    float inside = 0.058 * pow(max(0.0, 1.0 - q / 0.75), 0.6);
    light += vec3(0.45, 0.66, 1.0) * exp(-r * r / (inside * inside + 1e-5) * 2.0) * 6.5
      * smoothstep(0.75, 0.2, q);
    float cell = p.z / 0.17;
    float open = 0.07 * (1.0 - 0.85 * fract(cell)) * max(0.0, 1.0 - q / 0.8) + 1e-4;
    float diamond = max(0.0, 1.0 - r / open) * step(0.5, cell) * (1.0 - fract(cell));
    return light + vec3(0.7, 0.84, 1.0) * diamond * 80.0 * max(0.0, 0.8 - q);
  }

  void main() {
    vec3 ray = normalize(vPoint - vEye);
    float flicker = mix(texture2D(uNoise, vec2(uNow * 1.7, vSeed + 0.4)).g, 0.5, uCalm);
    float size = ${LONG.toFixed(2)} * uBurn * (0.55 + 0.55 * flicker);
    // The part of the ray that is inside the round space of the flame
    float a = max(dot(ray.xy, ray.xy), 1e-5);
    float b = dot(vEye.xy, ray.xy);
    float h = b * b - a * (dot(vEye.xy, vEye.xy) - ${(WIDE * WIDE).toFixed(4)});
    if (h <= 0.0) discard;
    h = sqrt(h);
    vec2 cap = (vec2(0.0, size) - vEye.z) / ray.z;
    float from = max(max((-b - h) / a, min(cap.x, cap.y)), 0.0);
    float to = min((-b + h) / a, max(cap.x, cap.y));
    if (to <= from) discard;
    float stride = (to - from) / float(STEPS);
    float shift = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))));
    vec3 light = vec3(0.0);
    for (int i = 0; i < STEPS; i++)
      light += burning(vEye + ray * (from + (float(i) + shift) * stride), size) * stride;
    gl_FragColor = vec4(light * smoothstep(0.0, 0.15, uBurn), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const haloVertex = /* glsl */ `
  ${ROAD_SPACE}
  attribute vec4 aPipe;
  uniform float uBurn, uBeat, uPlayerX;
  varying vec2 vAt;
  varying vec3 vColor;
  void main() {
    vAt = vec2(position.x, position.y * 2.0 - 1.0);
    vec4 view;
    if (aPipe.w < 0.0) {
      // Light on the road behind the car
      vec2 size = vec2(1.9, 2.6);
      view = viewMatrix * vec4(toWorld(vec3(uPlayerX + vAt.x * size.x, 0.05,
        aPipe.z - 1.2 + vAt.y * size.y)), 1.0);
      vColor = vec3(0.42, 0.2, 1.0) * 0.55;
    } else {
      view = modelViewMatrix * vec4(aPipe.xyz + vec3(0.0, 0.0, 0.18), 1.0);
      view.xyz *= 1.0 - 0.25 / length(view.xyz);
      view.xy += vAt * 0.85 * (0.75 + 0.25 * uBurn);
      vColor = vec3(0.36, 0.3, 1.0) * 0.42;
    }
    vColor *= uBurn * uBeat;
    gl_Position = projectionMatrix * view;
  }
`

const haloFragment = /* glsl */ `
  varying vec2 vAt;
  varying vec3 vColor;
  void main() {
    float edge = max(0.0, 1.0 - length(vAt));
    gl_FragColor = vec4(vColor * edge * edge * (0.3 + 0.7 * edge * edge), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const EMBER = new Color('#7f6bff')
const WARM = new Color('#ff8a3c')
const POP = new Color('#ff9a4a')

/** Fire out of the exhausts while the nitro burns, and a few bangs when it stops. */
export class Nitro {
  readonly group = new Group()
  /** How much is burning; follows the engine without jumps. */
  burn = 0
  private readonly pipes: InstancedBufferAttribute
  private readonly spots: InstancedBufferAttribute
  private readonly flames
  private readonly halos
  private readonly uniforms
  private readonly piece = new Piece()
  private readonly place = new Vector3()
  private car: CarModel | undefined
  private pops = 0
  private wait = 0
  private rest = 0

  constructor(
    private readonly space: Space,
    noise: Texture,
    private readonly lights: Lights,
    private readonly smoke: Smoke,
    private readonly options: { phone: boolean; calm: boolean },
    playerX: { value: number },
  ) {
    this.uniforms = {
      ...space.uniforms,
      uNoise: { value: noise },
      uBurn: { value: 0 },
      uBeat: { value: 1 },
      uCalm: { value: options.calm ? 1 : 0 },
      uPlayerX: playerX,
    }
    const box = new BoxGeometry(WIDE * 2, WIDE * 2, LONG).translate(0, 0, LONG / 2)
    const flames = new InstancedBufferGeometry()
    flames.setIndex(box.index)
    flames.setAttribute('position', box.getAttribute('position'))
    this.pipes = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4)
    flames.setAttribute('aPipe', this.pipes)
    const quad = createBand(1)
    const halos = new InstancedBufferGeometry()
    halos.setIndex(quad.index)
    halos.setAttribute('position', quad.getAttribute('position'))
    this.spots = new InstancedBufferAttribute(new Float32Array((MOST + 1) * 4), 4)
    halos.setAttribute('aPipe', this.spots)

    this.flames = effectMesh(
      flames,
      effectMaterial({
        ...LIGHT,
        name: 'Flames',
        fog: false,
        defines: { STEPS: options.phone ? 9 : 16 },
        vertexShader: flameVertex,
        fragmentShader: flameFragment,
        uniforms: this.uniforms,
      }),
      ORDER.flames,
    )
    this.halos = effectMesh(
      halos,
      effectMaterial({
        ...LIGHT,
        name: 'FlameLight',
        fog: false,
        vertexShader: haloVertex,
        fragmentShader: haloFragment,
        uniforms: this.uniforms,
      }),
      ORDER.flames,
    )
    for (const mesh of [this.flames, this.halos]) {
      mesh.matrixWorldAutoUpdate = false
      // Right before drawing, so that the fire never lags behind the car
      mesh.onBeforeRender = () => {
        if (this.car) mesh.matrixWorld.copy(this.car.body.matrixWorld)
      }
    }
    this.group.add(this.flames, this.halos)
  }

  attach(car: CarModel) {
    this.car = car
    const count = Math.min(MOST, car.exhausts.length)
    for (let i = 0; i < count; i++) {
      const { x, y, z } = car.exhausts[i]!
      this.pipes.setXYZW(i, x, y, z, (i * 0.37) % 1)
      this.spots.setXYZW(i + 1, x, y, z, 1)
    }
    this.spots.setXYZW(0, 0, 0, -car.size.length / 2, -1)
    this.pipes.needsUpdate = this.spots.needsUpdate = true
    ;(this.flames.geometry as InstancedBufferGeometry).instanceCount = count
    ;(this.halos.geometry as InstancedBufferGeometry).instanceCount = count + 1
  }

  update({ dt, boost, time }: Frame, show: boolean) {
    const { car, uniforms, options } = this
    if (!car) {
      this.group.visible = false
      return
    }
    const before = this.burn
    this.burn += (boost - before) * (1 - Math.exp(-dt * (boost > before ? 14 : 22)))
    if (this.burn < 0.01) this.burn = 0
    uniforms.uBurn.value = this.burn
    const beat = Math.sin(time * 61) * Math.sin(time * 37)
    uniforms.uBeat.value = options.calm ? 0.9 : 0.9 + 0.16 * beat
    this.group.visible = this.burn > 0 || show

    // The engine spits a few times when the gas is cut
    if (!options.calm && before > 0.35 && this.burn <= 0.35 && boost < 0.35) this.pops = 3
    this.wait -= dt
    if (this.pops > 0 && this.wait <= 0) {
      this.pops--
      this.wait = MathUtils.randFloat(0.07, 0.2)
      this.pop(car.exhausts[Math.floor(Math.random() * car.exhausts.length)])
    }
    if (this.burn > 0.3 && dt) this.embers(car, dt)
  }

  /** Where a point of the car's body is on the road. */
  private onRoad(point: Vector3): Vector3 {
    this.car!.body.updateWorldMatrix(true, false)
    return this.space.enter(
      this.place.copy(point).applyMatrix4(this.car!.body.matrixWorld),
      this.place,
    )
  }

  /** Glowing bits that stay behind in the air. */
  private embers(car: CarModel, dt: number) {
    this.rest += dt * 55 * this.burn * (this.options.phone || this.options.calm ? 0.4 : 1)
    const { piece } = this
    for (; this.rest >= 1; this.rest--) {
      const pipe = car.exhausts[Math.floor(Math.random() * car.exhausts.length)]
      if (!pipe) return
      piece.place.copy(this.onRoad(pipe))
      piece.place.z -= Math.random() * 0.9
      piece.speed.set(
        MathUtils.randFloatSpread(2.6),
        MathUtils.randFloat(-0.4, 2.2),
        MathUtils.randFloat(-9, 1),
      )
      piece.carry = MathUtils.randFloat(0.86, 1)
      piece.drag = 0.8
      piece.gravity = 1.5
      piece.life = MathUtils.randFloat(0.25, 0.6)
      const color = Math.random() < 0.6 ? EMBER : WARM
      this.lights.add(piece, KIND.streak, color, 3.5, 0.011, 0.035, TINT.light)
    }
  }

  private pop(pipe: Vector3 | undefined) {
    if (!pipe) return
    const { piece, lights } = this
    const place = this.onRoad(pipe)
    this.smoke.fire(place, MathUtils.randFloat(0.8, 1.3))
    piece.place.copy(place)
    piece.place.z -= 0.3
    piece.speed.set(0, 0, 0)
    piece.carry = 1
    piece.drag = 0.1
    piece.gravity = 0
    piece.life = 0.16
    lights.add(piece, KIND.glow, POP, 1.6, 0.5, 1.1, TINT.metal)
    lights.add(piece, KIND.pool, POP, 0.8, 1.2, 2, TINT.metal)
    for (let i = 0; i < 9; i++) {
      piece.place.copy(place)
      piece.speed.set(
        MathUtils.randFloatSpread(5),
        MathUtils.randFloat(-1, 3),
        MathUtils.randFloat(-10, -2),
      )
      piece.gravity = 7
      piece.drag = 1
      piece.life = MathUtils.randFloat(0.2, 0.45)
      lights.add(piece, KIND.streak, POP, 4, 0.011, 0.03, TINT.metal)
    }
  }

  reset() {
    this.burn = this.pops = this.rest = 0
  }
}
