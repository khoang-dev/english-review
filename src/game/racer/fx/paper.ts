import { BufferAttribute, DoubleSide, Group, MathUtils, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { pointAt, RAIL_X } from '../track'
import { createBand, effectMaterial, effectMesh, FLIGHT, ORDER, Piece, Pool, scatter } from './pool'
import { ROAD_SPACE, SURROUNDINGS } from './space'
import type { Space } from './space'

/** Small thin things that turn over in the air: petals on the coast, confetti at the finish. */
const FLUTTER = /* glsl */ `
  varying vec3 vPaper;
  varying vec3 vNormal2;
  varying vec3 vWorld;
  vec3 turned(vec3 v, vec3 axis, float angle) {
    float c = cos(angle);
    return v * c + cross(axis, v) * sin(angle) + axis * dot(axis, v) * (1.0 - c);
  }
  /** Turn a bent piece of paper over; fills in its normal. */
  vec3 flutter(float size, float seed, float spin, vec3 flat0) {
    vec3 axis = normalize(vec3(hash(seed), hash(seed + 1.7) * 0.6, hash(seed + 3.1)) - vec3(0.5, 0.3, 0.5));
    float angle = seed * 40.0 + spin;
    vec3 corner = vec3(position.xy, position.z);
    vec3 normal = normalize(vec3(-position.x * 0.9, -position.y * 0.5, 1.0));
    corner = mix(turned(corner, axis, angle), corner.xzy, flat0.x);
    vNormal2 = normalize(mix(turned(normal, axis, angle), normal.xzy, flat0.x));
    return corner * size;
  }
`

const paperFragment = /* glsl */ `
  uniform vec3 uSunColor, uSunDirection, uZenith, uHorizon;
  uniform float uNight, uFoil;
  varying vec3 vPaper;
  varying vec3 vNormal2;
  varying vec3 vWorld;
  varying vec3 vShine;
  #include <fog_pars_fragment>
  void main() {
    vec3 normal = normalize(vNormal2);
    vec3 eye = normalize(vWorld - cameraPosition);
    if (dot(normal, eye) > 0.0) normal = -normal;
    float front = max(dot(normal, uSunDirection), 0.0);
    float through = max(-dot(normal, uSunDirection), 0.0);
    vec3 sky = mix(uHorizon, uZenith, 0.5 + 0.5 * normal.y);
    vec3 color = vPaper * (uSunColor * (front * 0.55 + through * 0.5 * (1.0 - uFoil)) + sky * 0.6
      + vShine * (0.35 + 0.4 * max(normal.y, 0.0)));
    // Foil flashes when it mirrors a lamp
    vec3 mirrored = reflect(eye, normal);
    float glint = pow(max(dot(mirrored, normalize(vec3(0.25, 0.9, 0.3))), 0.0), 10.0)
      + pow(max(dot(mirrored, normalize(vec3(-0.8, 0.45, -0.3))), 0.0), 14.0);
    color += mix(vPaper, vec3(1.0), 0.35) * glint * uFoil * (1.0 + 1.6 * uNight);
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

const petalVertex = /* glsl */ `
  ${ROAD_SPACE}
  ${SURROUNDINGS}
  ${FLUTTER}
  attribute vec4 aSeed;
  varying vec3 vShine;
  uniform float uPetals;
  #include <fog_pars_vertex>
  void main() {
    gl_Position = NOWHERE;
    if (aSeed.w > uPetals) return;
    float time = uNow + aSeed.w * 50.0;
    vec3 p;
    p.z = mod(aSeed.z * 64.0 - uDriven, 64.0) - 6.0;
    p.x = (aSeed.x * 2.0 - 1.0) * 10.0 + sin(time * 0.9) * 0.8;
    p.y = 0.3 + mod(aSeed.y * 6.5 - uNow * 0.5, 6.5) + sin(time * 2.1) * 0.2;
    float near = -toView(p).z;
    vec3 way = flutter((0.05 + 0.04 * aSeed.w) * smoothstep(5.0, 12.0, near), aSeed.w * 7.0 + aSeed.x, time * 3.2, vec3(0.0));
    vNormal2 = uSide * vNormal2.x + uUp * vNormal2.y + uAhead * vNormal2.z;
    vec3 pink = mix(vec3(0.95, 0.12, 0.36), vec3(1.0, 0.45, 0.5), hash(aSeed.x));
    vPaper = mix(pink, vec3(1.0, 0.75, 0.62), step(0.8, hash(aSeed.y))) * 0.9;
    vShine = vec3(0.0);
    vWorld = toWorld(p + way);
    vec4 mvPosition = viewMatrix * vec4(vWorld, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

/** Confetti: a shot from the cannons, or (RAIN) a gentle fall around the camera. */
const confettiVertex = /* glsl */ `
  ${ROAD_SPACE}
  ${SURROUNDINGS}
  ${FLUTTER}
  varying vec3 vShine;
  #include <fog_pars_vertex>
  vec3 paperColor(float n) {
    if (n < 0.34) return vec3(1.0, 0.56, 0.09);
    if (n < 0.6) return vec3(1.0, 0.07, 0.38);
    if (n < 0.84) return vec3(0.04, 0.62, 1.0);
    return vec3(1.0, 0.95, 0.88);
  }
  #ifdef RAIN
    attribute vec4 aSeed;
    uniform vec2 uRain;
    void main() {
      float seed = aSeed.w * 7.0 + aSeed.x;
      float strength = smoothstep(uRain.x, uRain.x + 1.0, uNow) * smoothstep(uRain.y, uRain.y - 3.0, uNow);
      gl_Position = NOWHERE;
      if (aSeed.w >= strength) return;
      vec3 room = vec3(21.0, 10.0, 20.0);
      vec3 middle = cameraPosition - vec3(viewMatrix[0][2], 0.0, viewMatrix[2][2]) * 13.0 + vec3(0.0, 2.6, 0.0);
      vec3 p = aSeed.xyz * room - vec3(0.0, uNow * (1.3 + aSeed.w), 0.0);
      p.xz += vec2(sin(uNow * 1.4 + seed * 9.0), cos(uNow * 1.1 + seed * 13.0)) * 0.5;
      p = mod(p - middle, room) - room * 0.5 + middle;
      float still = 0.0, spin = uNow * (3.0 + 4.0 * aSeed.w);
      float ground = uRoad.y + 0.03;
      if (p.y < ground) return;
  #else
    ${FLIGHT}
    void main() {
      float age = uNow - aStart.w, k = age / aMove.w;
      gl_Position = NOWHERE;
      if (k < 0.0 || k >= 1.0) return;
      float seed = aMore.x;
      vec3 p = placeAt(age, age);
      float loose = smoothstep(0.4, 1.6, age);
      p.xz += vec2(sin(age * 2.6 + seed * 9.0), cos(age * 2.1 + seed * 13.0)) * 0.45 * loose;
      float ground = aLook.w + 0.03;
      float still = smoothstep(0.35, 0.0, p.y - ground);
      p.y = max(p.y, ground + 0.02 * hash(seed));
      float spin = (4.0 + 6.0 * hash(seed + 5.0)) * age * (1.0 - still);
  #endif
    vPaper = paperColor(hash(seed + 11.0));
    float depth = -(viewMatrix * vec4(p, 1.0)).z;
    float size = (SIZE + 0.05 * hash(seed + 2.0)) * smoothstep(5.0, 8.5, depth);
    vWorld = p + flutter(size, seed, spin, vec3(still));
    vec3 near = vec3(dot(p - uRoad, uSide), p.y - uRoad.y, dot(p - uRoad, uAhead));
    vShine = lampsAt(near) + neonAt(near) * 0.8 + vec3(0.55);
    vec4 mvPosition = viewMatrix * vec4(vWorld, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

/** A bent leaf: `shape` gives half its width at each height from -1 to 1. */
function createLeaf(shape: (y: number) => number, steps: number): BufferGeometry {
  const leaf = createBand(steps)
  const position = leaf.getAttribute('position') as BufferAttribute
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) * 2 - 1
    const x = position.getX(i) * shape(y)
    position.setXYZ(i, x, y, (x * x + y * y) * 0.35)
  }
  return leaf
}

/** Pairs of cannons along the road, and when they fire: just before the car gets there. */
export const CANNONS = [
  { ahead: -38, at: 0.1 },
  { ahead: -8, at: 0.6 },
  { ahead: 28, at: 1.3 },
  { ahead: 68, at: 2.4 },
  { ahead: 112, at: 3.9 },
  { ahead: 155, at: 6 },
]

export class Paper {
  readonly group = new Group()
  private readonly uniforms
  private readonly petals
  private readonly rain
  private readonly shot
  private readonly pool: Pool
  private readonly piece = new Piece()
  private readonly place = new Vector3()

  constructor(
    private readonly space: Space,
    private readonly amount: number,
    calm: boolean,
  ) {
    this.uniforms = {
      ...space.uniforms,
      uFoil: { value: 1 },
      uPetals: { value: 0 },
      /** When the confetti rain begins and ends. */
      uRain: { value: [-20, -10] },
    }
    const material = {
      transparent: false,
      depthWrite: true,
      side: DoubleSide,
      fragmentShader: paperFragment,
      uniforms: this.uniforms,
    }
    this.petals = effectMesh(
      scatter(
        createLeaf((y) => 0.72 * Math.cos((y * 0.86 - 0.12) * 1.45) ** 0.7, 5),
        Math.round(64 * amount * (calm ? 0.4 : 1)),
      ),
      effectMaterial({
        ...material,
        name: 'Petals',
        vertexShader: petalVertex,
        uniforms: { ...this.uniforms, uFoil: { value: 0 } },
      }),
      ORDER.paper,
    )
    const strip = createLeaf(() => 0.62, 2)
    this.rain = effectMesh(
      scatter(strip, Math.round(860 * amount * (calm ? 0.4 : 1))),
      effectMaterial({
        ...material,
        name: 'ConfettiRain',
        defines: { RAIN: '', SIZE: '0.06' },
        vertexShader: confettiVertex,
      }),
      ORDER.paper,
    )
    this.pool = new Pool(strip, space, Math.round(3400 * amount * (calm ? 0.4 : 1)))
    this.shot = effectMesh(
      this.pool.geometry,
      effectMaterial({
        ...material,
        name: 'Confetti',
        defines: { WORLD: '', SIZE: '0.11' },
        vertexShader: confettiVertex,
      }),
      ORDER.paper,
    )
    this.group.add(this.petals, this.rain, this.shot)
  }

  /** Cannons on both sides of the road around `s` go off, and confetti falls for a while. */
  celebrate(s: number) {
    const { piece, place, pool } = this
    const now = this.space.uniforms.uNow.value
    this.uniforms.uRain.value = [now + 0.3, now + 17]
    const each = Math.floor(pool.size / (CANNONS.length * 2))
    for (let i = 0; i < CANNONS.length * 2; i++) {
      const side = i % 2 ? 1 : -1
      const cannon = CANNONS[Math.floor(i / 2)]!
      const at = s + cannon.ahead
      pointAt(at, side * (RAIL_X + 0.4), 0.8, place)
      const ground = pointAt(at, 0, 0, piece.place).y
      const inward = pointAt(at, 0, 0.8, new Vector3()).sub(place).normalize()
      for (let n = 0; n < each; n++) {
        piece.place.copy(place)
        const force = 13 + 21 * Math.random() ** 0.6
        piece.speed
          .set(
            MathUtils.randFloatSpread(0.6),
            MathUtils.randFloat(0.8, 1.5),
            MathUtils.randFloatSpread(0.5),
          )
          .addScaledVector(inward, MathUtils.randFloat(0.15, 0.8))
          .normalize()
          .multiplyScalar(force)
        piece.delay = cannon.at + Math.random() * 0.25
        piece.drag = MathUtils.randFloat(1.5, 2.6)
        // Paper soon falls at an even speed: gravity divided by drag
        piece.gravity = piece.drag * MathUtils.randFloat(1.1, 2.1)
        piece.life = MathUtils.randFloat(8, 13)
        piece.look.set(0, 0, 0, ground)
        piece.more.set(Math.random() * 90, 0, 0, 0)
        pool.add(piece)
      }
    }
  }

  /** `coast` 0 to 1 is how far the player is at the coast. */
  update(coast: number, show: boolean) {
    const { uNow } = this.space.uniforms
    this.uniforms.uPetals.value = coast
    this.petals.visible = coast > 0 || show
    this.rain.visible = uNow.value < this.uniforms.uRain.value[1]! || show
    this.shot.visible = this.pool.flush() || show
  }

  reset() {
    this.uniforms.uRain.value = [-20, -10]
    this.pool.clear()
  }
}
