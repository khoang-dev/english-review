import { MathUtils, Vector3 } from 'three'
import type { Texture } from 'three'
import { createBand, effectMaterial, effectMesh, FLIGHT, ORDER, Piece, Pool, scatter } from './pool'
import { ROAD_SPACE, SURROUNDINGS } from './space'
import type { Space } from './space'

/** Reads the puffs of textures.ts, lit from where the light comes. */
const PUFF = /* glsl */ `
  uniform sampler2D uPuffs, uNoise;
  varying vec2 vAt;
  varying vec4 vTurn;
  varying vec3 vSun, vAround;
  varying vec4 vBody;
  flat varying vec4 vPick;
  /** Light and thickness of the puff here; it slowly turns into another one while it ages. */
  vec4 puff() {
    vec2 at = mat2(vTurn.x, vTurn.y, -vTurn.y, vTurn.x) * vAt;
    vec2 stir = texture2D(uNoise, at * 0.16 + vPick.w).rg - 0.45;
    at = clamp(at + stir * vPick.z, -0.97, 0.97);
    vec2 uv = (at * 0.5 + 0.5) * 0.5;
    vec4 a = texture2D(uPuffs, uv + vec2(step(0.5, vPick.x), 0.0));
    vec4 b = texture2D(uPuffs, uv.yx + vec2(step(0.5, vPick.x), 0.5)).grba;
    return mix(a, b, vPick.y);
  }
  /** Brightness when lit from a direction in the picture; z is towards the camera. */
  float litFrom(vec3 from, vec4 cloud) {
    vec2 way = mat2(vTurn.x, vTurn.y, -vTurn.y, vTurn.x) * from.xy;
    float below = max(0.0, cloud.r + cloud.g - cloud.b);
    float side = max(way.x, 0.0) * cloud.r + max(-way.x, 0.0) * cloud.g
      + max(way.y, 0.0) * cloud.b + max(-way.y, 0.0) * below;
    float thin = (1.0 - cloud.a) * (1.0 - cloud.a);
    return side + max(from.z, 0.0) * 0.8 + max(-from.z, 0.0) * (0.12 + 1.5 * thin);
  }
`

const PUFF_VERTEX = /* glsl */ `
  varying vec2 vAt;
  varying vec4 vTurn;
  varying vec3 vSun, vAround;
  varying vec4 vBody;
  flat varying vec4 vPick;
  /** Put a corner of a puff that is round in the picture; gives its height above the road. */
  float corner(inout vec3 view, float high, vec2 size) {
    vAt = vec2(position.x, position.y * 2.0 - 1.0);
    view.xy += vAt * size;
    vec3 side = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    return high + dot(side * vAt.x * size.x + up * vAt.y * size.y, uUp);
  }
`

const smokeVertex = /* glsl */ `
  ${ROAD_SPACE}
  ${SURROUNDINGS}
  ${FLIGHT}
  ${PUFF_VERTEX}
  #include <fog_pars_vertex>
  uniform float uPlayerX, uTail;
  void main() {
    float age = uNow - aStart.w;
    float k = age / aMove.w;
    gl_Position = NOWHERE;
    if (k < 0.0 || k >= 1.0) return;
    float seed = aMore.x;
    float size = mix(aLook.z, aLook.w, 1.0 - pow(1.0 - k, 2.4));
    vec3 p = placeAt(age, age);
    p.x += sin(uNow * 1.3 + seed * 30.0) * 0.25 * k;
    p.y = max(p.y, size * 0.42);
    vec3 mvPosition = toView(p);
    float near = -mvPosition.z;
    float high = corner(mvPosition, p.y, vec2(size));

    float angle = seed * 6.28 + aMore.y * age;
    vTurn = vec4(cos(angle), sin(angle), 0.0, 0.0);
    vPick = vec4(fract(seed * 7.0) * 1.0, smoothstep(0.1, 0.9, k), 0.25 + 0.5 * k, seed);
    vSun = normalize((viewMatrix * vec4(uSunDirection, 0.0)).xyz);
    // At night: lamps, signs, the sky, and the red of the tail lights next to the car
    vec3 tail = p - vec3(uPlayerX, 0.7, uTail);
    vec3 signs = neonAt(p);
    vAround = lampsAt(p) * 1.6 + mix(vec3(dot(signs, vec3(0.33))), signs, 0.6) * 0.32
      + mix(uZenith, uHorizon, 0.5) * 0.75
      + vec3(1.0, 0.08, 0.05) * uNight * 0.4 / (1.0 + dot(tail, tail) * 1.6);
    float fade = smoothstep(0.0, 0.06, k) * pow(1.0 - k, 1.6) * smoothstep(0.9, 4.5, near);
    vBody = vec4(aLook.x * fade, high, aLook.y * pow(1.0 - k, 4.0), k);
    if (fade < 0.004) return;
    gl_Position = projectionMatrix * vec4(mvPosition, 1.0);
    #include <fog_vertex>
  }
`

const smokeFragment = /* glsl */ `
  uniform vec3 uSunColor;
  ${PUFF}
  #include <fog_pars_fragment>
  void main() {
    vec4 cloud = puff();
    // Wisps: the noise eats into thin parts, more of them as it ages
    float eaten = texture2D(uNoise, vAt * 0.42 + vPick.w * 3.0).b;
    float solid = smoothstep(0.02, 1.0, cloud.a - eaten * mix(0.25, 0.8, vBody.w));
    solid *= vBody.x * smoothstep(0.0, 0.45, vBody.y);
    if (solid < 0.002) discard;
    vec3 sun = mix(uSunColor, vec3(dot(uSunColor, vec3(0.36))), 0.35);
    vec3 color = sun * (0.2 + litFrom(vSun, cloud) * 0.75) + vAround * (0.55 + 0.45 * cloud.b);
    // Burning gas: bright yellow inside, red outside
    float heat = vBody.z * cloud.a * cloud.a;
    color = mix(color, vec3(5.0, 2.0, 0.45) * heat * heat + vec3(2.4, 0.35, 0.05) * heat,
      min(1.0, vBody.z * 1.5));
    gl_FragColor = vec4(color, solid);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
    #include <premultiplied_alpha_fragment>
  }
`

const mistVertex = /* glsl */ `
  ${ROAD_SPACE}
  ${SURROUNDINGS}
  ${PUFF_VERTEX}
  attribute vec4 aSeed;
  uniform float uMist;
  void main() {
    vec3 p;
    p.z = mod(aSeed.z * 110.0 - uDriven, 110.0) + 2.0;
    p.x = (aSeed.x * 2.0 - 1.0) * 15.0 + sin(uNow * 0.12 + aSeed.w * 9.0) * 1.5;
    p.y = 0.6 + aSeed.y * 3.2;
    vec2 size = vec2(9.0, 2.6) * (0.8 + 0.7 * aSeed.w);
    vec3 view = toView(p);
    float near = -view.z;
    float high = corner(view, p.y, size);
    float angle = step(0.5, aSeed.w) * 3.14 + 0.25 * sin(uNow * 0.1 + aSeed.w * 20.0);
    vTurn = vec4(cos(angle), sin(angle), 0.0, 0.0);
    vPick = vec4(aSeed.x, 0.5 + 0.5 * sin(uNow * 0.2 + aSeed.y * 9.0), 0.4, aSeed.z);
    vSun = vec3(0.0, 1.0, 0.0);
    vec3 signs = neonAt(p);
    vAround = mix(vec3(dot(signs, vec3(0.33))), signs, 0.65) * 0.7 + lampsAt(p) * 0.5
      + uHorizon * 0.3;
    float fade = uMist * smoothstep(9.0, 24.0, near) * smoothstep(112.0, 70.0, p.z);
    vBody = vec4(fade, high, 0.0, 0.0);
    gl_Position = fade > 0.004 ? projectionMatrix * vec4(view, 1.0) : NOWHERE;
  }
`

const mistFragment = /* glsl */ `
  ${PUFF}
  void main() {
    vec4 cloud = puff();
    float solid = cloud.a * cloud.a * smoothstep(0.0, 1.6, vBody.y) * vBody.x;
    gl_FragColor = vec4(vAround * (0.4 + 0.6 * cloud.b), solid * 0.16);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <premultiplied_alpha_fragment>
  }
`

/** Smoke of sliding tyres and of flames that went out, and mist between the neon signs. */
export class Smoke {
  readonly mesh
  readonly mist
  readonly uniforms
  private readonly pool: Pool
  private readonly piece = new Piece()
  private rest = 0
  private last = -1

  constructor(
    private readonly space: Space,
    puffs: Texture,
    noise: Texture,
    private readonly amount: number,
    playerX: { value: number },
  ) {
    this.uniforms = {
      ...space.uniforms,
      uPuffs: { value: puffs },
      uNoise: { value: noise },
      uPlayerX: playerX,
      /** Where the tail lights are, ahead of the player. */
      uTail: { value: -2.2 },
      uMist: { value: 0 },
    }
    this.pool = new Pool(createBand(1), space, Math.round(300 * amount))
    const material = { uniforms: this.uniforms, premultipliedAlpha: true }
    this.mesh = effectMesh(
      this.pool.geometry,
      effectMaterial({
        ...material,
        name: 'Smoke',
        vertexShader: smokeVertex,
        fragmentShader: smokeFragment,
      }),
      ORDER.smoke,
    )
    this.mist = effectMesh(
      scatter(createBand(1), Math.round(18 * amount)),
      effectMaterial({
        ...material,
        name: 'Mist',
        fog: false,
        vertexShader: mistVertex,
        fragmentShader: mistFragment,
      }),
      ORDER.mist,
    )
  }

  /** Smoke from a tyre at a place in road space, for the `dt` seconds since the last picture. */
  tyre(place: Vector3, amount: number, dt: number) {
    const now = this.space.uniforms.uNow.value
    // The first moment of a slide makes a cloud, then it streams
    const fresh = now - this.last > 0.2 ? 5 : 0
    this.last = now
    this.rest += 75 * this.amount * Math.min(dt, 0.05) * amount
    const { piece } = this
    const count = fresh + Math.floor(this.rest)
    this.rest -= Math.floor(this.rest)
    for (let i = 0; i < count; i++) {
      piece.place.copy(place)
      piece.place.x += MathUtils.randFloatSpread(0.3)
      piece.place.z -= Math.random() * this.space.uniforms.uPace.value * dt * 0.3
      piece.speed.set(
        MathUtils.randFloatSpread(3.2),
        MathUtils.randFloat(0.5, 2.4),
        MathUtils.randFloatSpread(3),
      )
      piece.carry = MathUtils.randFloat(0.66, 0.92)
      piece.drag = MathUtils.randFloat(0.9, 1.5)
      piece.gravity = -0.9
      piece.life = MathUtils.randFloat(0.9, 1.7) * (0.6 + 0.4 * amount)
      const size = MathUtils.randFloat(0.8, 1.25)
      piece.look.set(
        MathUtils.randFloat(0.26, 0.5) * (0.4 + 0.6 * amount),
        0,
        0.3 * size,
        2.5 * size,
      )
      this.puff()
    }
  }

  /** A ball of burning gas that turns into a little smoke. */
  fire(place: Vector3, size: number) {
    const { piece } = this
    for (let i = 0; i < 3; i++) {
      piece.place.copy(place)
      piece.speed.set(
        MathUtils.randFloatSpread(1.2),
        MathUtils.randFloat(0, 1),
        MathUtils.randFloat(-7, -2),
      )
      piece.carry = 1
      piece.drag = 2.2
      piece.gravity = -1
      piece.life = MathUtils.randFloat(0.22, 0.42)
      piece.look.set(0.95, 1.5, 0.1 * size, MathUtils.randFloat(0.35, 0.6) * size)
      this.puff()
    }
  }

  private puff() {
    this.piece.more.set(Math.random(), MathUtils.randFloatSpread(2.4), 0, 0)
    this.pool.add(this.piece)
  }

  /** `mist` 0 to 1 is how far the player is in the city. */
  update(mist: number, show: boolean) {
    this.mesh.visible = this.pool.flush() || show
    this.uniforms.uMist.value = mist
    this.mist.visible = mist > 0 || show
  }

  reset() {
    this.pool.clear()
    this.rest = 0
  }
}
