import {
  BufferAttribute,
  CatmullRomCurve3,
  CylinderGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  TubeGeometry,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from 'three'
import type { BufferGeometry, MeshStandardMaterial } from 'three'
import { shared } from '../../shared'
import { LAMPS, matrixAt, pointAt, ROAD_HALF } from '../../track'
import { both, box, dressed, joined, lay, pillar, stepped, sweep } from './build'
import type { Outline } from './build'
import type { Glows } from './glow'
import { lampLight, lampRange, repeated } from './matter'
import {
  ANCHORS,
  BRIDGE_FROM,
  BRIDGE_TO,
  DECK_X,
  HANGER_GAP,
  PALE,
  TOWERS,
  VERMILION,
} from './plan'

/** Everything flat and long on the bridge: walkways, girders, the truss below, lamps. */

const RED = { color: VERMILION, rough: 0.5 }

/** From the asphalt over the kerb to the outer edge, for the right side. */
const WALKWAY: Outline = [
  [ROAD_HALF, -0.3],
  [ROAD_HALF, 0.14],
  [7.46, 0.18],
  [7.76, 0.18],
  [7.8, 0.07],
  [8.45, 0.07],
  [8.45, 0.3],
  [DECK_X - 0.35, 0.3],
]
const FASCIA: Outline = [
  [DECK_X - 0.35, 0.3],
  [DECK_X - 0.35, 0.46],
  [DECK_X, 0.46],
  [DECK_X, -0.4],
  [DECK_X - 0.12, -0.4],
  [DECK_X - 0.12, -1.9],
  [DECK_X + 0.15, -1.9],
  [DECK_X + 0.15, -2.05],
  [DECK_X - 0.5, -2.05],
]

/** The strip between road and edge over one stretch; its top is what the player sees. */
export function createDeck(from: number, to: number, matter: MeshStandardMaterial): Mesh {
  const length = to - from
  const strip = (outline: Outline) => both(sweep(outline, length, 8))
  const joints = [BRIDGE_FROM + 2, ...TOWERS.flatMap((s) => [s - 8, s + 8]), BRIDGE_TO - 2]
  const plates = joints
    .filter((s) => s >= from && s < to)
    .flatMap((s) => [
      dressed(box(ROAD_HALF * 2, 0.03, 0.75, 0, -0.018, from - s), {
        color: '#08080a',
        rough: 0.7,
      }),
      ...[-0.27, 0.27].map((z) =>
        dressed(box(ROAD_HALF * 2, 0.03, 0.2, 0, -0.01, from - s + z), {
          color: '#8d8a88',
          rough: 0.35,
          grain: 'metal',
        }),
      ),
    ])
  const parts = [
    ...strip(WALKWAY).map((part) => dressed(part, { color: PALE, rough: 0.7, grain: 'concrete' })),
    ...strip(FASCIA).map((part) => dressed(part, RED)),
    ...strip([
      [DECK_X + 0.03, -0.12],
      [DECK_X + 0.03, -0.24],
    ]).map((part) => dressed(part, { color: '#ffab5e', glow: 1.6 })),
    dressed(
      sweep(
        [
          [DECK_X, -2.04],
          [-DECK_X, -2.04],
        ],
        length,
        16,
      ),
      { color: '#3a1d1a', rough: 0.9 },
    ),
    ...plates,
  ]
  const mesh = new Mesh(joined(parts.map((part) => lay(part, from))), matter)
  mesh.receiveShadow = true
  return mesh
}

// ——— Truss and posts, the same every few metres ———

/** 8 m of the truss; every other one is turned round, so the diagonals zigzag. */
function bay(): BufferGeometry {
  const x = DECK_X - 0.7
  const drop = 5.6
  const diagonal = box(0.34, Math.hypot(HANGER_GAP, drop), 0.34)
    .translate(0, -Math.hypot(HANGER_GAP, drop) / 2, 0)
    .rotateX(Math.atan2(HANGER_GAP, drop))
    .translate(x, -4.9, 0)
  const parts = [
    ...both(diagonal),
    ...both(box(0.4, drop, 0.4, x, -7.7, -HANGER_GAP / 2)),
    ...both(box(0.6, 0.7, HANGER_GAP, x, -8.1)),
    box(x * 2, 1.2, 0.4, 0, -3.2, -HANGER_GAP / 2),
    box(x * 2, 0.4, 0.4, 0, -8, -HANGER_GAP / 2),
  ].map((part) => dressed(part, RED))
  return joined(parts)
}

/** What a hanger holds the deck with. */
const bracket = () =>
  joined(
    [box(0.95, 0.5, 0.55, 0.3, -1.1), box(0.4, 0.9, 0.7, 0.62, -0.9)].map((part) =>
      dressed(part, RED),
    ),
  )

/** A lamp post on the right side, its foot at the origin. */
function lampPost(): BufferGeometry {
  const { height, x } = LAMPS.street
  const reach = x - POST_X
  const arm = new TubeGeometry(
    new CatmullRomCurve3([
      new Vector3(0, height - 1.5, 0),
      new Vector3(-0.12, height - 0.4, 0),
      new Vector3(reach * 0.45, height + 0.28, 0),
      new Vector3(reach + 0.4, height + 0.2, 0),
    ]),
    10,
    0.065,
    6,
  )
  const iron = { color: '#7d2a1c', rough: 0.45 }
  return joined([
    dressed(pillar(stepped(0.62, 0.62, 0.1), 0, 0.5), iron),
    dressed(pillar(stepped(0.44, 0.44, 0.08), 0.5, 1.5), iron),
    dressed(
      new CylinderGeometry(0.07, 0.13, height - 1, 8).translate(0, height / 2 + 0.6, 0),
      iron,
    ),
    dressed(pillar(stepped(0.24, 0.24, 0.05), height + 0.05, height + 0.75, 0.3), iron),
    dressed(arm, iron),
    // A strut with a step, as on the towers
    dressed(box(0.9, 0.07, 0.07, -0.45, height - 0.75), iron),
    dressed(box(1.15, 0.12, 0.46, reach, height + 0.06), iron),
    dressed(box(0.98, 0.07, 0.36, reach, height), { color: '#ffd7a0', rough: 0.3, glow: 9 }),
  ])
}
const POST_X = 8.7

/** Post of the barrier beside the road. */
const barrierPost = () =>
  joined([
    dressed(box(0.1, 1, 0.16, 0.06, 0.05), RED),
    dressed(box(0.2, 0.1, 0.3, 0.06, 0.05), RED),
  ])

/** Notes the axis of a post, around which `thin` materials keep it a pixel wide. */
function upright(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute('position')
  const core = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) core[i * 3 + 1] = position.getY(i)
  return geometry.setAttribute('core', new BufferAttribute(core, 3))
}

const range = (from: number, to: number, step: number) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)

/** Things on both sides of the road; the left ones are turned round, so both look inwards. */
const pairs = (list: number[], x: number) =>
  list.flatMap((s) =>
    [1, -1].map((side) => ({
      matrix: matrixAt(s, side * x, 0, side < 0 ? Math.PI : 0),
      station: new Vector3(x, 0, s),
    })),
  )

export function createTruss(from: number, to: number, matter: MeshStandardMaterial): Mesh {
  const first = ANCHORS[0] + 8
  const places = range(first, ANCHORS[1] - 8, HANGER_GAP)
    .map((s, i) => ({ s, turn: i % 2 ? Math.PI : 0 }))
    .filter(({ s }) => s >= from && s < to)
    .map(({ s, turn }) => ({ matrix: matrixAt(s, 0, 0, turn), station: new Vector3(0, 0, s) }))
  return repeated(bay(), matter, places)
}

export function createPosts(
  from: number,
  to: number,
  thin: MeshStandardMaterial,
  hangers: number[],
): Mesh[] {
  const near = hangers.filter((s) => s >= from && s < to)
  return [
    repeated(upright(barrierPost()), thin, pairs(range(from + 2, to - 0.1, 4), 8.1)),
    repeated(upright(bracket()), thin, pairs(near, DECK_X)),
  ]
}

/** The lamps from the tunnel to the city, with their halos and beams. */
export function createStreetLamps(matter: MeshStandardMaterial, glows: Glows): Mesh {
  const { height, x } = LAMPS.street
  const list = lampRange('street', BRIDGE_TO)
  for (const s of list)
    for (const side of [-1, 1]) {
      const place = pointAt(s, side * x, height)
      glows.add(place, { color: '#ffcf94', strength: 1.5, size: 3.6, least: 3 })
      glows.add(place, { color: '#ffc27e', strength: 0.07, size: 8.3, beam: true })
    }
  return repeated(lampPost(), matter, pairs(list, POST_X))
}

// ——— The railing of the walkway ———

const FENCE_VERTEX = /* glsl */ `
  attribute vec3 track;
  varying vec3 vTrack;
  #include <fog_pars_vertex>
  void main() {
    vTrack = track;
    vec4 mvPosition = viewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FENCE_FRAGMENT = /* glsl */ `
  uniform float uNight;
  uniform vec3 uHorizon, uZenith;
  varying vec3 vTrack;
  #include <common>
  #include <fog_pars_fragment>
  ${lampLight('street')}
  /** Share of a pixel covered by bars of this width, repeated every 1: right at any distance. */
  float bars(float at, float width) {
    float size = max(fwidth(at), 1e-4);
    float a = at - size * 0.5 + width * 0.5;
    float b = at + size * 0.5 + width * 0.5;
    return saturate((floor(b) * width + min(fract(b), width) - floor(a) * width - min(fract(a), width)) / size);
  }
  void main() {
    float y = vTrack.y - 0.46;
    float post = bars(vTrack.z / 4.0 + 0.5, 0.045);
    float picket = bars(vTrack.z / 0.17, 0.2) * step(0.1, y) * step(y, 0.86);
    float soft = fwidth(y);
    float cross_ = 1.0 - smoothstep(0.03, 0.03 + soft, min(abs(y - 0.1), abs(y - 0.86)));
    float cover = max(max(post, picket), cross_);
    if (cover < 0.01) discard;
    vec3 n = normalize(vec3(-sign(vTrack.x), 0.25, 0.0));
    vec3 paint = vec3(${[0.55, 0.045, 0.018].join(', ')});
    vec3 light = LAMP_COLOR * lampsOn(vTrack, n, 0.3) * uNight + mix(uHorizon, uZenith, 0.6) * 0.45;
    gl_FragColor = vec4(paint * light, cover);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

/** Pickets and posts are drawn in the shader: real ones would flicker in the distance. */
export function createFence(from: number, to: number): Mesh {
  const length = to - from
  const steps = Math.round(length / 10)
  const side = (x: number) =>
    lay(
      new PlaneGeometry(length, 1.06, steps, 1)
        .rotateY(Math.PI / 2)
        .translate(x, 0.99, -length / 2),
      from,
    )
  const mesh = new Mesh(
    joined([side(DECK_X - 0.2), side(0.2 - DECK_X)]),
    new ShaderMaterial({
      uniforms: {
        ...UniformsUtils.clone(UniformsLib.fog),
        uNight: shared.uNight,
        uHorizon: shared.uHorizon,
        uZenith: shared.uZenith,
      },
      vertexShader: FENCE_VERTEX,
      fragmentShader: FENCE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: 2,
      fog: true,
    }),
  )
  mesh.renderOrder = 1
  return mesh
}
