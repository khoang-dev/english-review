import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector3 } from 'three'
import type { Texture } from 'three'
import { matrixAt } from '../track'
import type { CarModel, Frame } from '../types'
import { effectMaterial, effectMesh, HAZE, LIGHT, ORDER } from './pool'
import { ROAD_SPACE } from './space'
import type { Space } from './space'

/** Remembered places of the car, and the metres between them. */
const COUNT = 32
const SPACING = 0.9
/** Two ribbons for the tail lights, up to four for the exhausts. */
const RIBBONS = 6
const STEPS = 72

const vertexShader = /* glsl */ `
  ${ROAD_SPACE}
  ${HAZE}
  uniform vec3 uPlaces[COUNT];
  uniform vec4 uTurns[COUNT];
  uniform vec3 uSpots[RIBBONS];
  uniform float uFirst, uNight, uBurn;
  varying vec4 vAt;
  varying vec3 vColor;

  /** Metres from the car back to a remembered place. */
  float metres(int i) { return i == 0 ? 0.0 : uFirst + float(i - 1) * SPACING; }
  vec3 knot(int i, vec3 spot) {
    vec4 q = uTurns[i];
    return uPlaces[i] + spot + 2.0 * cross(q.xyz, cross(q.xyz, spot) + q.w * spot);
  }
  /** A smooth curve through the remembered places. */
  vec3 behind(float d, vec3 spot) {
    int i = d < uFirst ? 0 : min(1 + int((d - uFirst) / SPACING), COUNT - 2);
    int before = max(i - 1, 0), after = min(i + 2, COUNT - 1);
    float from = metres(i);
    float h = max(metres(i + 1) - from, 1e-3);
    vec3 b = knot(i, spot), c = knot(i + 1, spot);
    vec3 out0 = (c - knot(before, spot)) * h / max(metres(i + 1) - metres(before), 1e-3);
    vec3 out1 = (knot(after, spot) - b) * h / max(metres(after) - from, 1e-3);
    float t = clamp((d - from) / h, 0.0, 1.0), t2 = t * t, t3 = t2 * t;
    return (2.0 * t3 - 3.0 * t2 + 1.0) * b + (t3 - 2.0 * t2 + t) * out0
      + (3.0 * t2 - 2.0 * t3) * c + (t3 - t2) * out1;
  }

  void main() {
    int ribbon = int(position.z + 0.5);
    bool tail = ribbon < 2;
    float u = position.y;
    float far = tail
      ? uNight * smoothstep(8.0, 40.0, uPace) * (uPace * 0.24 + uBurn * 7.0)
      : uBurn * (3.0 + uPace * 0.16);
    far = min(far, uFirst + float(COUNT - 2) * SPACING);
    gl_Position = NOWHERE;
    vAt = vec4(0.0);
    vColor = vec3(0.0);
    if (far < 0.3) return;
    float d = u * far + (tail ? 0.0 : 0.25);
    vec3 at = behind(d, uSpots[ribbon]);
    // The air shakes it a little
    float seed = float(ribbon) * 2.1;
    float loose = min(d * 0.05, 1.0) * (tail ? 0.05 : 0.09);
    at += uSide * sin(d * 0.8 - uNow * 13.0 + seed) * loose;
    at += uUp * (sin(d * 1.3 - uNow * 17.0 + seed * 3.0) * loose + (tail ? 0.0 : u * 0.12));
    vec3 view = (viewMatrix * vec4(at, 1.0)).xyz;
    vec3 way = view - (viewMatrix * vec4(behind(d + 0.2, uSpots[ribbon]), 1.0)).xyz;
    vec3 side = normalize(cross(way, view));
    float width = tail ? mix(0.085, 0.05, u) : mix(0.09, 0.22, u);
    width = max(width, dotAt(-view.z) * 2.0);
    view += side * position.x * width;

    float fade = pow(1.0 - u, 2.0) * smoothstep(0.0, 0.03, u) * smoothstep(0.7, 2.4, -view.z);
    if (tail) {
      vColor = mix(vec3(1.0, 0.03, 0.025), vec3(1.0, 0.13, 0.05), uBurn * 0.8)
        * (1.4 + uBurn * 1.1) * smoothstep(0.0, 0.5, uNight);
    } else {
      vColor = mix(vec3(0.3, 0.34, 1.0), vec3(0.85, 0.2, 0.9), smoothstep(0.0, 0.35, u));
      vColor = mix(vColor, vec3(1.0, 0.4, 0.12), smoothstep(0.35, 0.9, u))
        * 0.6 * uBurn * smoothstep(0.0, 0.18, u);
    }
    vColor *= fade * through(-view.z);
    vAt = vec4(position.x, d, tail ? 0.0 : 1.0, seed);
    gl_Position = projectionMatrix * vec4(view, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  uniform sampler2D uNoise;
  uniform float uNow;
  varying vec4 vAt;
  varying vec3 vColor;
  void main() {
    float x = vAt.x;
    float soft = 1.0 - x * x;
    // A thin bright line in a wide glow; behind the exhausts it falls into threads
    float light = soft * soft * soft * 0.3 + exp(-x * x * 34.0);
    vec2 thread = texture2D(uNoise, vec2(x * 0.55 + vAt.w, vAt.y * 0.045 - uNow * 0.9)).ra;
    light = mix(light, soft * smoothstep(0.38, 0.7, thread.x) * (0.5 + thread.y), vAt.z);
    gl_FragColor = vec4(vColor * light, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Ribbons of light that the tail lights draw at night, and the exhausts under nitro. */
export class Trails {
  readonly mesh
  private readonly places = Array.from({ length: COUNT }, () => new Vector3())
  private readonly turns = Array.from({ length: COUNT }, () => new Quaternion())
  private readonly spots = Array.from({ length: RIBBONS }, () => new Vector3())
  private readonly uniforms
  private readonly place = new Vector3()
  private readonly turn = new Quaternion()
  private readonly scale = new Vector3()
  private car: CarModel | undefined
  /** Nothing is remembered yet. */
  private fresh = true

  constructor(space: Space, noise: Texture, playerNight: { value: number }) {
    this.uniforms = {
      ...space.uniforms,
      uNight: playerNight,
      uNoise: { value: noise },
      uPlaces: { value: this.places },
      uTurns: { value: this.turns },
      uSpots: { value: this.spots },
      uFirst: { value: 0 },
      uBurn: { value: 0 },
    }
    const position: number[] = []
    const index: number[] = []
    for (let ribbon = 0; ribbon < RIBBONS; ribbon++) {
      for (let i = 0; i <= STEPS; i++) {
        const a = position.length / 3
        position.push(-1, i / STEPS, ribbon, 1, i / STEPS, ribbon)
        if (i < STEPS) index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
      }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
    geometry.setIndex(index)
    this.mesh = effectMesh(
      geometry,
      effectMaterial({
        ...LIGHT,
        name: 'Trails',
        defines: { COUNT, RIBBONS, SPACING: SPACING.toFixed(2) },
        vertexShader,
        fragmentShader,
        uniforms: this.uniforms,
      }),
      ORDER.trails,
    )
    // The car may still move after our update
    this.mesh.onBeforeRender = () => this.follow()
  }

  attach(car: CarModel) {
    this.car = car
    this.fresh = true
    this.spots[0]!.copy(car.tailLights[0])
    this.spots[1]!.copy(car.tailLights[1])
    const exhausts = car.exhausts.slice(0, RIBBONS - 2)
    exhausts.forEach((exhaust, i) => this.spots[i + 2]!.copy(exhaust))
    this.mesh.geometry.setDrawRange(0, (2 + exhausts.length) * STEPS * 6)
  }

  update({ s, dt }: Frame, burn: number, show: boolean) {
    const { car, uniforms } = this
    uniforms.uBurn.value = burn
    this.mesh.visible = !!car && (uniforms.uNight.value > 0 || burn > 0 || show)
    if (!car || !dt) return
    if (this.fresh) this.imagine(car, s)
    else this.follow()
  }

  /** As if the car had come down the road until now. */
  private imagine(car: CarModel, s: number) {
    car.body.updateWorldMatrix(true, false)
    const toCar = matrixAt(s, 0, 0, 0, new Matrix4()).invert().multiply(car.body.matrixWorld)
    const then = new Matrix4()
    for (let i = 0; i < COUNT; i++)
      matrixAt(s - i * SPACING, 0, 0, 0, then)
        .multiply(toCar)
        .decompose(this.places[i]!, this.turns[i]!, this.scale)
    this.uniforms.uFirst.value = SPACING
    this.fresh = false
  }

  /** Remember where the car is, once per `SPACING` metres; the first place is always the car. */
  private follow() {
    const { car, places, turns, place, turn } = this
    if (!car || this.fresh) return
    car.body.updateWorldMatrix(true, false)
    car.body.matrixWorld.decompose(place, turn, this.scale)
    let away = place.distanceTo(places[1]!)
    if (away > 14) {
      this.fresh = true
      return
    }
    for (; away >= SPACING; away -= SPACING) {
      const oldest = places[COUNT - 1]!.lerpVectors(places[1]!, place, SPACING / away)
      const oldestTurn = turns[COUNT - 1]!.slerpQuaternions(turns[1]!, turn, SPACING / away)
      for (let i = COUNT - 1; i > 1; i--) {
        places[i] = places[i - 1]!
        turns[i] = turns[i - 1]!
      }
      places[1] = oldest
      turns[1] = oldestTurn
    }
    places[0]!.copy(place)
    turns[0]!.copy(turn)
    this.uniforms.uFirst.value = away
  }

  reset() {
    this.fresh = true
  }
}
