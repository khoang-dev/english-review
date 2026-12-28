import { Color, DoubleSide, Group, MathUtils, Mesh, PlaneGeometry } from 'three'
import { laneX, put } from '../../track'
import { RIGHT, TOOLS, WRONG, lightMaterial } from './light'

/** How long a mark is seen, in seconds. */
const SHOWN = 1.1

const ICON = /* glsl */ `
  ${TOOLS}
  uniform vec3 uColor;
  uniform float uSince, uKind;
  varying vec2 vUv;
  float segment(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
  }
  vec4 glow() {
    vec2 p = (vUv - 0.5) * 2.6;
    float px = fwidth(p.x);
    float draw = clamp(uSince / 0.16, 0.0, 1.0);
    float d;
    if (uKind < 0.5) {
      // A check mark, written like by hand
      vec2 a = vec2(-0.46, 0.02), b = vec2(-0.12, -0.34), c = vec2(0.5, 0.4);
      d = segment(p, a, mix(a, b, min(1.0, draw * 3.0)));
      if (draw > 0.33) d = min(d, segment(p, b, mix(b, c, draw * 1.5 - 0.5)));
    } else {
      vec2 a = vec2(0.36);
      d = segment(p, -a, mix(-a, a, min(1.0, draw * 2.0)));
      if (draw > 0.5) d = min(d, segment(p, vec2(a.x, -a.y), mix(vec2(a.x, -a.y), vec2(-a.x, a.y), draw * 2.0 - 1.0)));
    }
    float r = length(p);
    float fade = 1.0 - smoothstep(${(SHOWN * 0.55).toFixed(2)}, ${SHOWN.toFixed(2)}, uSince);
    float core = clamp((0.1 - d) / px + 0.5, 0.0, 1.0);
    float round = bar(r - 0.92, 0.035, px);
    vec3 light = mix(uColor, vec3(1.0), 0.45) * core * 1.9 + uColor * round * 2.2;
    light += uColor * (0.8 * exp(-max(0.0, d - 0.1) * 9.0) + 0.25 * exp(-abs(r - 0.92) * 9.0));
    light *= 1.0 - smoothstep(1.05, 1.3, r);
    float cover = (1.0 - smoothstep(0.9, 0.92 + px, r)) * 0.62;
    return vec4(light, max(cover, core)) * fade;
  }`

const RING = /* glsl */ `
  uniform vec3 uColor;
  uniform float uSince;
  varying vec2 vUv;
  vec4 glow() {
    float r = length(vUv - 0.5) * 2.0;
    float t = clamp(uSince / 0.5, 0.0, 1.0);
    float at = 0.08 + 0.86 * (1.0 - (1.0 - t) * (1.0 - t) * (1.0 - t));
    float width = mix(0.045, 0.012, t);
    float light = exp(-pow((r - at) / width, 2.0)) * 2.6;
    light += (1.0 - smoothstep(0.0, at, r)) * 0.3 * (1.0 - t);
    light += exp(-max(0.0, at - r) * 9.0) * step(r, at) * 0.7;
    return vec4(uColor * light * (1.0 - t) * step(r, 1.0), 0.0);
  }`

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  vec3 place() {
    vUv = uv;
    return position;
  }`

const light = (fragment: string, color: string, kind = 0) =>
  lightMaterial({
    side: DoubleSide,
    haze: 0.4,
    uniforms: {
      uColor: { value: new Color(color) },
      uSince: { value: 0 },
      uKind: { value: kind },
    },
    vertex: VERTEX,
    fragment,
  })

/** What an answer looks like: a check mark or a cross in the door, and a ring wave. */
export class Marks {
  readonly group = new Group()
  private readonly check = new Mesh(new PlaneGeometry(3.4, 3.4), light(ICON, RIGHT))
  private readonly cross = new Mesh(new PlaneGeometry(3.4, 3.4), light(ICON, WRONG, 1))
  private readonly ring = new Mesh(new PlaneGeometry(20, 20), light(RING, RIGHT))
  private since = Infinity
  private gate = 0
  private chosen = 0
  private answer = 0
  /** Metres that the mark of the chosen lane has flown on in front of the car. */
  private flown = 0

  constructor(private readonly calm: boolean) {
    this.group.add(this.ring, this.cross, this.check)
    // Over the light of the gate, even when they are behind it
    this.cross.renderOrder = this.check.renderOrder = 1
    this.group.visible = false
  }

  start(s: number, chosen: number, answer: number) {
    Object.assign(this, { since: 0, gate: s, chosen, answer, flown: 0 })
  }

  clear() {
    this.since = Infinity
    this.group.visible = false
  }

  update(dt: number, speed: number) {
    this.group.visible = this.since < SHOWN
    if (!this.group.visible) return
    this.since += dt
    // The mark of the chosen lane stays in front of the driver for a moment
    if (!this.calm && this.since > 0.12) this.flown += (speed * 0.72 + 6) * dt
    const right = this.chosen === this.answer
    this.stand(this.check, this.answer, right)
    this.cross.visible = !right
    if (!right) this.stand(this.cross, this.chosen, true)
    this.ring.visible = !this.calm
    put(this.ring, this.gate - 0.2, laneX(this.answer), 2.6)
    this.ring.material.uniforms.uSince!.value = this.since
  }

  private stand(icon: Mesh, lane: number, flies: boolean) {
    const flown = flies ? this.flown : 0
    put(icon, this.gate + 0.6 + flown, laneX(lane), 1.75 + Math.min(1.5, flown * 0.05))
    // It grows on the way, so that it doesn't seem to shrink
    const pop = this.calm ? 1 : 1 + 0.35 * Math.exp(-this.since * 14) + flown * 0.022
    icon.scale.setScalar(pop * MathUtils.smoothstep(this.since, -0.02, 0.05))
    ;(icon.material as typeof this.check.material).uniforms.uSince!.value = this.since
  }
}
