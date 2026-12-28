import { AdditiveBlending, DoubleSide, Mesh, PlaneGeometry, Vector3 } from 'three'
import { landAt, ROAD_HALF } from '../../track'
import { Dice } from './dice'
import { groundAt } from './ground'
import type { Kit } from './houses'
import { cityMaterial } from './paint'
import { SIDES, standing, within } from './place'
import type { Place } from './place'
import type { Look } from './walls'

/** Where the bridge reaches the town: quay wall, harbour front with lamps and boats, Ferris wheel. */

/** The quay wall crosses under the road here. */
const EDGE = 3262
const QUAY = 1.9
const QUAY_WIDTH = 17
const ENDS = 1500

export function buildHarbour({ walls, shapes, glows, tubes }: Kit) {
  const dice = new Dice(9)
  const at = (x: number, y: number, ahead = 0) => {
    const point = landAt(EDGE, x, y)
    const back = landAt(EDGE - 1, x, y).sub(landAt(EDGE, x, y))
    return point.addScaledVector(back.setY(0).normalize(), ahead)
  }
  const arches: Look = {
    kind: 'rooms',
    bay: 6.5,
    floor: 11,
    pane: [0.2, 0.02, 0.62, 0.9],
    lit: 0.62,
    rooms: 'homes',
    tint: '#8d7f8e',
    accent: { kind: 'none', color: '#000', power: 0 },
  }
  for (const side of SIDES) {
    const cuts = [0, ROAD_HALF, 16, 45, 90, 140, 210, 300, 420, 600, 850, 1150, ENDS]
    cuts.slice(1).forEach((far, i) => {
      const near = cuts[i]!
      const [a, b] = side < 0 ? [-far, -near] : [near, far]
      const top = (x: number, inwards: number) => groundAt(EDGE, x + inwards * 0.1)
      const high = Math.max(top(a, 1), top(b, -1))
      const beside = { side, from: EDGE, to: EDGE, level: high }
      const one: Look = { ...arches, floor: high - QUAY }
      walls.add(at(a, 0), at(b, 0), QUAY, high, one, dice.next(), { beside })
      const low: Look = { ...arches, kind: 'plain', tint: '#5d5568', floor: 3 }
      walls.add(at(a, 0, QUAY_WIDTH), at(b, 0, QUAY_WIDTH), -1.5, QUAY, low, 0.4, { beside })
    })
    const front = standing(EDGE, 0)
    front.origin.y = 0
    front.side = side
    front.height = -9
    shapes.at(front).color('#4a4658')
    const [a, b] = side < 0 ? [-ENDS, 0] : [0, ENDS]
    shapes.quad([a, QUAY, QUAY_WIDTH], [b - a, 0, 0], [0, 0, -QUAY_WIDTH])
    // A railing with lamps on the wall, and lamps along the water
    for (let x = 11; x < 900; x += x < 200 ? 13 : 38) {
      const px = side * x
      const y = groundAt(EDGE, px)
      if (x < 200) {
        shapes.color('#1d2130').post(px, 0.2, y, y + 4.2, 0.09, 0.06, 5)
        shapes.color('#ffe0b0', 9).ball(px, y + 4.35, 0.2, 0.26, 1, 7, 5)
        shapes.color('#8f8aa0').box(px - 6.4, px + 6.4, y + 0.95, y + 1.05, 0.1, 0.2)
      }
      glows.add(at(px, y + 4.35, 0.4), '#ffcf96', x < 200 ? 4.5 : 9, 0.8, { soft: 0.6 })
      glows.add(
        at(px + 6, QUAY + 2.6, QUAY_WIDTH - 1),
        dice.pick(['#ffb868', '#ffd9a6', '#7fd8ff']),
        x < 200 ? 3 : 8,
        1,
        { soft: 0.5 },
      )
    }
    for (let i = 0; i < 7; i++)
      boat(
        within(
          front,
          side * (30 + i * 26 + dice.range(0, 9)),
          0.2,
          QUAY_WIDTH + dice.range(4, 16),
          dice.range(0.9, 2.1),
        ),
        dice,
        shapes,
        glows,
      )
  }
  const wheel = wheelPlace()
  shapes.at(wheel).color('#c8c4dc')
  for (const z of [-5.5, 5.5]) {
    for (const x of [-23, 23]) shapes.rod([x, 0, z * 1.7], [0, WHEEL.hub, z * 0.5], 0.75, 6)
    shapes.rod([-11, WHEEL.hub * 0.5, z * 1.1], [11, WHEEL.hub * 0.5, z * 1.1], 0.35, 5)
  }
  shapes.rod([0, WHEEL.hub, -4], [0, WHEEL.hub, 4], 2, 10)
  shapes.color('#6a5f86').box(-30, 30, -2, 2.4, -9, 9)
  shapes.color('#ff4fa8', 4).box(-29.5, 29.5, 2.4, 2.7, 9, 9.2)
  shapes.color('#3fd8ff', 4).box(-29.5, 29.5, 1.2, 1.5, 9, 9.2)
  tubes.add(
    wheel,
    [-9, 3.4, 9.6, 18, 4.5],
    { sheet: 'wide', name: 'luck' },
    ['#ff62b2', '#ffd27a', '#fff'],
    {
      blink: 'chase',
      power: 1.2,
    },
  )
  glows.add(within(wheel, 0, WHEEL.hub, 2).origin, '#ff5fb8', 150, 0.13, { soft: 1 })
  glows.add(within(wheel, 0, 6, 12).origin, '#6fc8ff', 70, 0.2, { soft: 1 })
}

function boat(at: Place, dice: Dice, shapes: Kit['shapes'], glows: Kit['glows']) {
  const l = dice.range(4, 7)
  shapes.at(at).color(dice.pick(['#e8e6f0', '#33507a', '#8a3040', '#d8d0c0']))
  shapes.hood([-1.6, 1.6, 0, 1.4, -l, l], [-0.35, -0.35, -0.3, -1])
  shapes.color('#f0ecf4').hood([-1.1, 1.1, 1.4, 3, -l * 0.3, l * 0.5], [0.2, 0.2, 0.2, 0.5])
  shapes.color('#ffd9a0', 2).box(-1.12, 1.12, 1.9, 2.5, -l * 0.15, l * 0.4)
  shapes.color('#d8d4e4').post(0, 0, 3, 7.5, 0.07, 0.04, 4)
  glows.add(within(at, 0, 7.6, 0).origin, dice.pick(['#ff4040', '#fff0d0', '#50ff90']), 1.2, 1.4)
}

const WHEEL = { x: -165, radius: 47, hub: 53 } as const

/** The wheel stands on the quay to the left of the bridge and looks at those who come over it. */
function wheelPlace(): Place {
  const place = standing(EDGE - 4, 0)
  const origin = landAt(EDGE - 12, WHEEL.x, QUAY)
  return within({ ...place, origin, side: -1, height: 0 }, 0, 0, 0, 0.24)
}

const WHEEL_VERTEX = /* glsl */ `
  varying vec2 vAt;
  #include <fog_pars_vertex>
  void main() {
    vAt = position.xy;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const WHEEL_FRAGMENT = /* glsl */ `
  varying vec2 vAt;
  uniform float uTime, uNight;
  #include <fog_pars_fragment>
  /** A line of a width in metres that stays visible from far away. */
  float line(float away, float width, float px) {
    return smoothstep(width + px, width, abs(away)) * min(1.0, width / px + 0.25);
  }
  void main() {
    float r = length(vAt);
    float px = max(fwidth(r), 1e-3);
    if (r > 52.0) discard;
    float turn = atan(vAt.x, vAt.y) / 6.2831 + uTime * 0.006;
    float spoke = (abs(fract(turn * 24.0) - 0.5) * r * 6.2831) / 24.0;
    float light = line(spoke, 0.22, px) * step(3.0, r) * step(r, 46.0);
    float rims = line(r - 46.0, 0.45, px) + line(r - 43.0, 0.2, px) + line(r - 24.0, 0.16, px);
    // Waves of colour run from the hub to the rim
    vec3 hue = 0.5 + 0.5 * cos(6.2831 * (r / 70.0 - uTime * 0.12 + vec3(0.9, 0.56, 0.3)));
    float wave = 0.45 + 0.55 * sin(r * 0.22 - uTime * 2.0 + floor(turn * 24.0) * 1.047);
    vec3 color = mix(vec3(1.0, 0.25, 0.65), hue, 0.7) * light * (0.6 + 1.6 * wave);
    color += mix(vec3(1.0, 0.8, 0.55), hue, 0.4) * rims * 2.2;
    // Cabins hang at the rim
    float cabin = floor(turn * 24.0) + 0.5;
    float angle = (cabin / 24.0 - uTime * 0.006) * 6.2831;
    vec2 at = vAt - vec2(sin(angle), cos(angle)) * 47.6;
    float box = max(abs(at.x) - 1.2, abs(at.y + 0.8) - 1.3);
    color += mix(vec3(0.4, 0.8, 1.0), vec3(1.0, 0.75, 0.4), step(0.5, fract(cabin * 0.5))) * smoothstep(px, -px, box) * 1.9;
    #ifdef USE_FOG
      color *= exp(-pow(fogDensity * vFogDepth * 0.5, 2.0));
    #endif
    gl_FragColor = vec4(color * uNight * 1.25, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Rim, spokes and cabins of the wheel are drawn as lines of light on a disc. */
export function createWheel(): Mesh {
  const size = WHEEL.radius * 2.25
  const wheel = new Mesh(
    new PlaneGeometry(size, size),
    cityMaterial(
      {},
      {
        vertexShader: WHEEL_VERTEX,
        fragmentShader: WHEEL_FRAGMENT,
        side: DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      },
    ),
  )
  const place = wheelPlace()
  wheel.position.copy(within(place, 0, WHEEL.hub, 0).origin)
  wheel.lookAt(wheel.position.clone().add(new Vector3().copy(place.z)))
  wheel.renderOrder = 4
  return wheel
}
