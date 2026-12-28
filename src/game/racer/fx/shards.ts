import { Color, MathUtils } from 'three'
import type { Vector3 } from 'three'
import type { Lights } from './lights'
import { KIND, TINT } from './lights'
import { createBand, effectMaterial, effectMesh, FLIGHT, ORDER, Piece, Pool } from './pool'
import { ROAD_SPACE } from './space'
import type { Space } from './space'

const vertexShader = /* glsl */ `
  ${ROAD_SPACE}
  ${FLIGHT}
  varying vec2 vAt;
  varying vec4 vLight;
  varying float vGlint;
  flat varying float vSeed;
  vec3 turned(vec3 v, vec3 axis, float angle) {
    float c = cos(angle);
    return v * c + cross(axis, v) * sin(angle) + axis * dot(axis, v) * (1.0 - c);
  }
  void main() {
    float age = uNow - aStart.w;
    float k = age / aMove.w;
    gl_Position = NOWHERE;
    if (k < 0.0 || k >= 1.0) return;
    vSeed = aMore.x;
    vAt = vec2(position.x, position.y * 2.0 - 1.0);
    vec3 axis = normalize(vec3(hash(vSeed), hash(vSeed + 1.7), hash(vSeed + 3.1)) - 0.5);
    // Flat like the panel at first, then tumbling
    float angle = aMore.y * (1.0 - exp(-1.2 * age));
    float size = aLook.w * (1.0 - smoothstep(0.55, 1.0, k) * 0.6);
    vec3 corner = turned(vec3(vAt, 0.0) * size, axis, angle);
    vec3 normal = turned(vec3(0.0, 0.0, 1.0), axis, angle);
    vec3 p = placeAt(age, age);
    p.y = max(p.y, 0.1);
    vec3 view = toView(p + corner);
    vec3 facing = normalize(uSide * normal.x + uUp * normal.y + uAhead * normal.z);
    vec3 eye = normalize(toWorld(p) - cameraPosition);
    vGlint = pow(abs(dot(reflect(eye, facing), normalize(vec3(0.3, 0.85, 0.4)))), 14.0);
    float fade = (1.0 - k * k * k) * smoothstep(2.0, 5.5, -view.z);
    vLight = vec4(mix(vec3(1.0), aLook.rgb, smoothstep(0.0, 0.25, k)), fade);
    gl_Position = projectionMatrix * vec4(view, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  uniform float uCalm;
  varying vec2 vAt;
  varying vec4 vLight;
  varying float vGlint;
  flat varying float vSeed;
  float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  void main() {
    // A piece of glass with three to five uneven sides
    float sides = 3.0 + floor(hash(vSeed + 9.0) * 2.6);
    float out0 = -1.0;
    for (float i = 0.0; i < sides; i++) {
      float angle = (i + 0.7 * hash(vSeed + i * 2.3)) / sides * 6.2832;
      out0 = max(out0, dot(vAt, vec2(cos(angle), sin(angle))) - 0.42 - 0.12 * hash(vSeed + i));
    }
    float soft = fwidth(out0) * 1.2;
    float inside = smoothstep(soft, -soft, out0);
    if (inside < 0.01) discard;
    float rim = smoothstep(-0.15 - soft, -0.02, out0);
    float lines = 0.75 + 0.25 * sin(vAt.y * 38.0 + vSeed * 9.0);
    float glint = vGlint * (1.0 - 0.7 * uCalm);
    vec3 color = vLight.rgb * (0.3 * lines + rim * rim * 3.4) + mix(vLight.rgb, vec3(1.0), 0.7) * glint * 4.5;
    float solid = inside * vLight.a;
    // Light with a little body, so it also shows against a bright sky
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * solid, solid * (0.22 + 0.45 * rim));
  }
`

const WHITE = new Color('#ffffff')

/** The panel of the right word breaks into glowing glass when the car drives through it. */
export class Shards {
  readonly mesh
  private readonly pool: Pool
  private readonly piece = new Piece()
  private readonly count: number

  constructor(
    space: Space,
    private readonly lights: Lights,
    amount: number,
    private readonly calm: boolean,
  ) {
    this.count = Math.round(190 * amount * (calm ? 0.5 : 1))
    this.pool = new Pool(createBand(1), space, this.count * 2)
    this.mesh = effectMesh(
      this.pool.geometry,
      effectMaterial({
        name: 'Shards',
        fog: false,
        premultipliedAlpha: true,
        side: 2,
        vertexShader,
        fragmentShader,
        uniforms: { ...space.uniforms, uCalm: { value: calm ? 1 : 0 } },
      }),
      ORDER.shards,
    )
  }

  /** `centre` is the middle of the panel in road space. */
  burst(centre: Vector3, color: Color) {
    const { piece, lights, count, calm } = this
    // Pieces start all over the panel; it breaks where the car hits it, low in the middle
    const start = (spread: number) => {
      const x = MathUtils.randFloatSpread(3.5)
      const y = MathUtils.randFloatSpread(2.7)
      piece.place.set(centre.x + x, Math.max(0.15, centre.y + y), centre.z)
      const away = Math.hypot(x, y + 1) + 0.4
      const push = (spread * MathUtils.randFloat(0.5, 1.2)) / away
      piece.speed.set(x * push, (y + 1.1) * push + 0.6, MathUtils.randFloat(-1, 5))
      piece.delay = 0
    }
    for (let i = 0; i < count; i++) {
      start(4.2)
      // Most of them fly along for a moment, then the car leaves them behind
      piece.carry = MathUtils.lerp(0.62, 1, Math.random() ** 0.7)
      piece.drag = MathUtils.randFloat(0.3, 0.6)
      piece.gravity = 2.2
      piece.life = MathUtils.randFloat(0.75, 1.2)
      const size = 0.09 + 0.36 * Math.random() ** 3.2
      piece.look.set(color.r * 1.5, color.g * 1.5, color.b * 1.5, size)
      if (Math.random() < 0.28) piece.look.set(1.3, 1.35, 1.4, size)
      piece.more.set(Math.random() * 60, MathUtils.randFloatSpread(calm ? 8 : 22), 0, 0)
      this.pool.add(piece)
    }
    for (let i = 0; i < count * 0.42; i++) {
      start(11)
      piece.carry = MathUtils.randFloat(0.8, 1.02)
      piece.drag = 1.1
      piece.gravity = 1.5
      piece.life = MathUtils.randFloat(0.35, 0.8)
      lights.add(piece, KIND.streak, Math.random() < 0.3 ? WHITE : color, 6, 0.024, 0.085)
    }
    for (let i = 0; i < count * 0.35; i++) {
      start(3)
      piece.carry = MathUtils.randFloat(0.75, 1.02)
      piece.drag = 0.4
      piece.gravity = 0.8
      piece.life = MathUtils.randFloat(0.6, 1.2)
      const size = MathUtils.randFloat(0.14, 0.34)
      lights.add(piece, KIND.star, Math.random() < 0.4 ? WHITE : color, 4, size, size * 0.6)
    }
    // Waves of light around the car and over the road
    piece.place.copy(centre)
    piece.speed.set(0, 0, 0)
    piece.gravity = 0
    piece.drag = 0.25
    piece.carry = 0.97
    piece.life = 0.6
    lights.add(piece, KIND.ring, color, 1.5, 0.5, 7)
    piece.delay = 0.07
    piece.life = 0.55
    lights.add(piece, KIND.ring, WHITE, 0.6, 0.3, 4.4)
    piece.delay = 0
    piece.life = 0.75
    lights.add(piece, KIND.groundRing, color, 1.1, 1, 10)
    lights.add(piece, KIND.pool, color, 0.9, 3, 5)
    if (calm) return
    piece.life = 0.28
    lights.add(piece, KIND.glow, color, 0.8, 2.4, 4.2)
  }

  /** Metal on metal: `direction` is where the sparks are thrown, in road space. */
  sparks(place: Vector3, direction: Vector3) {
    const { piece, lights, calm } = this
    const count = Math.round((calm ? 16 : 80) * (this.count / 190))
    for (let i = 0; i < count; i++) {
      piece.place.copy(place)
      // A fan along the side of the cars: up, back and only partly towards `direction`
      const speed = 1.5 + 8 * Math.random() ** 1.6
      const wild = () => MathUtils.randFloatSpread(2)
      piece.speed
        .set(direction.x * 0.5 + wild(), direction.y * 0.5 + 0.55 + wild() * 0.45, wild() - 0.4)
        .multiplyScalar(speed)
      piece.place.z += MathUtils.randFloatSpread(2)
      piece.delay = Math.random() * 0.14
      piece.carry = MathUtils.randFloat(0.72, 0.98)
      piece.drag = MathUtils.randFloat(0.4, 0.9)
      piece.gravity = 14
      piece.life = MathUtils.randFloat(0.3, 0.9)
      lights.add(piece, KIND.streak, SPARK, 9, 0.011 + 0.011 * Math.random(), 0.05, TINT.metal)
    }
    piece.place.copy(place)
    piece.speed.set(0, 0, 0)
    piece.delay = piece.gravity = 0
    piece.carry = 0.98
    piece.drag = 0.2
    piece.life = 0.4
    lights.add(piece, KIND.pool, SPARK, 1.1, 1.4, 3, TINT.metal)
    if (!calm) lights.add(piece, KIND.glow, SPARK, 2, 0.4, 1.2, TINT.metal)
  }

  update(show: boolean) {
    this.mesh.visible = this.pool.flush() || show
  }

  reset() {
    this.pool.clear()
  }
}

const SPARK = new Color('#ffd38a')
