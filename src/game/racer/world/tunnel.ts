import { CylinderGeometry, Group, Mesh, ShaderMaterial, TorusGeometry, Vector3 } from 'three'
import type { BufferGeometry, MeshStandardMaterial, Texture } from 'three'
import { UniformsLib, UniformsUtils } from 'three'
import type { Stretches } from '../kit/stretches'
import { shared } from '../shared'
import { LAMPS, matrixAt, pointAt, ROAD_HALF, ZONES } from '../track'
import { both, box, dressed, Faces, joined, lay, sweep } from './bridge/build'
import type { Outline } from './bridge/build'
import type { Glows } from './bridge/glow'
import { lampLight, lampRange, repeated } from './bridge/matter'
import { createExitSigns } from './bridge/signs'

/**
 * The inside of the tunnel. Its walls work out the light of all lamps in the shader, with their
 * long mirror images in the tiles, so amber light races past the car without a single real lamp.
 */

const [FROM, TO] = ZONES.tunnel
const LENGTH = TO - FROM
/** Half the width between the walls, where the vault starts, and its highest point. */
export const WALL_X = 8.7
const SPRING = 3.5
const CROWN = 7.6
/** Metres from rib to rib; every third pair has a lamp in the middle. */
const RIB_GAP = 4
const RIB_DEEP = 0.17

/** Walkway and wall on the right side, from the asphalt up. */
const SIDE: Outline = [
  [ROAD_HALF, -0.12],
  [ROAD_HALF, 0.15],
  [ROAD_HALF + 0.06, 0.19],
  [8.36, 0.2],
  [8.44, 0.32],
  [8.58, 0.98],
  [WALL_X, 1.02],
  [WALL_X, 3.3],
  [8.52, 3.36],
  [8.52, SPRING],
  [WALL_X, SPRING + 0.02],
]

/** The vault from the right to the left, `inside` metres away from it. */
export function vault(inside = 0, steps = 22): [number, number][] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (i / steps) * Math.PI
    return [
      Math.cos(angle) * (WALL_X - inside),
      SPRING + Math.sin(angle) * (CROWN - SPRING - inside),
    ]
  })
}

/** A smooth band over the vault between two outlines at two distances (z). */
function band(faces: Faces, a: Outline, za: number, b: Outline, zb: number, along?: number) {
  const normal = ([x, y]: readonly [number, number]) =>
    along
      ? new Vector3(0, 0, along)
      : new Vector3(-x / WALL_X ** 2, -(y - SPRING) / (CROWN - SPRING) ** 2, 0).normalize()
  for (let i = 0; i + 1 < a.length; i++) {
    const [p, q, r, t] = [a[i]!, a[i + 1]!, b[i + 1]!, b[i]!]
    faces.quad(
      new Vector3(p[0], p[1], za),
      new Vector3(q[0], q[1], za),
      new Vector3(r[0], r[1], zb),
      new Vector3(t[0], t[1], zb),
      [normal(p), normal(q), normal(r), normal(t)],
    )
  }
}

function lining(): BufferGeometry {
  const ceiling = new Faces()
  const outer = vault()
  const inner = vault(RIB_DEEP)
  for (let s = 0; s < LENGTH; s += RIB_GAP) {
    band(ceiling, outer, -s, outer, -s - RIB_GAP)
    const [near, far] = [-s - RIB_GAP / 2 + 0.24, -s - RIB_GAP / 2 - 0.24]
    band(ceiling, outer, near + 0.05, inner, near, 1)
    band(ceiling, inner, near, inner, far)
    band(ceiling, inner, far, outer, far - 0.05, -1)
  }
  return joined(
    [ceiling.build(), ...both(sweep(SIDE, LENGTH, RIB_GAP))].map((part) => lay(part, FROM)),
  )
}

const VERTEX = /* glsl */ `
  attribute vec3 track, ahead;
  varying vec3 vTrack, vAhead, vFacing, vPlace;
  #include <fog_pars_vertex>
  void main() {
    vTrack = track;
    vAhead = ahead;
    vFacing = normal;
    vPlace = position;
    vec4 mvPosition = viewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAGMENT = /* glsl */ `
  uniform sampler2D uGrain;
  uniform vec3 uHorizon, uZenith, uPlayer, uForward;
  uniform float uNight, uTravel, uHeadlights;
  varying vec3 vTrack, vAhead, vFacing, vPlace;
  #include <common>
  #include <fog_pars_fragment>
  ${lampLight('tunnel')}
  /** How much of a pixel lies on lines of this width (0 to 0.5) between cells; calm far away. */
  float lines(float at, float width) {
    float size = fwidth(at);
    float wide = clamp(width, size, 0.5);
    float line = smoothstep(wide + size, wide - size, 0.5 - abs(fract(at) - 0.5));
    return mix(line * width / wide, width * 2.0, clamp(size * 2.0 - 1.0, 0.0, 1.0));
  }
  float edge(float y, float at) { float soft = fwidth(y); return smoothstep(at - soft, at + soft, y); }
  float strip(float y, float from, float to) { return edge(y, from) - edge(y, to); }
  void main() {
    vec3 ahead = normalize(vAhead);
    vec3 right = normalize(cross(ahead, vec3(0.0, 1.0, 0.0)));
    mat3 road = mat3(right, cross(right, ahead), ahead);
    vec3 view = cameraPosition - vPlace;
    float away = length(view);
    vec3 v = (view / away) * road;
    vec3 n = normalize(vFacing) * road;
    vec3 p = vTrack;
    vec4 fine = texture2D(uGrain, vec2(p.z * 0.13, (p.y + abs(p.x)) * 0.17));
    vec4 wide = texture2D(uGrain, vec2(p.z * 0.017, (p.y + p.x) * 0.05));

    // What the place is made of: vault, tiles, plinth or walkway
    vec3 paint = vec3(0.3, 0.27, 0.24) * (0.78 + 0.3 * wide.r + 0.14 * fine.r);
    float blur = 0.075;
    float shine = 1.7;
    float lean = 0.0;
    float own = 0.0;
    float fromRib = abs(fract(p.z / ${RIB_GAP.toFixed(1)}) - 0.5) * ${RIB_GAP.toFixed(1)};
    if (p.y > ${SPRING.toFixed(1)}) {
      float angle = atan(p.y - ${SPRING.toFixed(1)}, abs(p.x));
      paint *= 1.0 - 0.55 * lines(angle * 3.5, 0.012);
      // Dust gathers beside the ribs
      paint *= mix(0.6, 1.0, smoothstep(0.24, 0.75, fromRib)) + step(fromRib, 0.241) * 0.5;
    } else if (p.y > 1.03 && abs(n.x) > 0.9) {
      vec2 grid = vec2(p.z / 0.6, (p.y - 1.02) / 0.285);
      vec2 tile = floor(grid);
      float close = 1.0 - smoothstep(0.15, 0.6, fwidth(grid.x));
      float pick = fract(sin(dot(tile, vec2(12.99, 78.23))) * 43758.5);
      paint = vec3(0.56, 0.54, 0.5) * mix(0.94, 0.86 + 0.16 * pick, close);
      float stripe = strip(p.y, 1.59, 2.16);
      paint = mix(paint, vec3(0.012, 0.2, 0.25), stripe);
      paint = mix(paint, vec3(0.75, 0.13, 0.03), strip(p.y, 2.16, 2.445) * 0.95);
      paint = mix(paint, vec3(0.03, 0.05, 0.07), strip(p.y, 1.02, 1.3));
      // The stripe also throws back the cars' white light, so its colour survives the amber
      own = stripe * 0.13;
      float gap = max(lines(grid.x, 0.012), lines(grid.y, 0.022));
      float panel = lines(p.z / ${RIB_GAP.toFixed(1)}, 0.006);
      paint *= 1.0 - 0.5 * gap - 0.7 * panel;
      paint *= 0.9 + 0.16 * wide.r;
      blur = 0.045;
      shine = 2.4 * (1.0 - gap * 0.6 - panel * 0.8);
      // The driver would see the lamps in the tiles only if the wall leaned back a little
      lean = 0.1 + 0.16 * smoothstep(1.2, 3.2, p.y);
      // No tile sits quite straight, which breaks up the mirror images
      n = normalize(n + vec3(0.0, pick - 0.5, fract(pick * 7.3) - 0.5) * 0.009 * close);
    } else if (p.y > 0.21) {
      paint = vec3(0.17, 0.17, 0.18) * (0.75 + 0.5 * fine.r);
      if (p.y > 3.0) paint = vec3(0.3, 0.29, 0.28);
      blur = 0.12;
    } else {
      paint = vec3(0.34, 0.33, 0.31) * (0.7 + 0.6 * fine.r) * (1.0 - 0.6 * lines(p.z / 2.0, 0.008));
      // White and dark blocks along the kerb
      float block = 1.0 - smoothstep(0.5 - fwidth(p.z) * 0.25, 0.5 + fwidth(p.z) * 0.25, fract(p.z / 4.0));
      float kerb = 1.0 - smoothstep(7.5, 7.53, abs(p.x));
      paint = mix(paint, mix(vec3(0.03), vec3(0.85), mix(block, 0.5, smoothstep(0.5, 1.5, fwidth(p.z)))), kerb);
      blur = 0.25;
    }

    // Corners are dark
    float hidden = mix(0.45, 1.0, smoothstep(0.0, 0.9, p.y - 0.18 + max(0.0, 8.4 - abs(p.x))));
    hidden *= mix(0.55, 1.0, smoothstep(0.0, 0.5, abs(p.y - 3.36))) + step(3.361, p.y) * 0.25;
    vec3 light = LAMP_COLOR * (lampsOn(p, n, 0.08) + 0.03 + 0.025 * cos(p.z * PI2 / LAMP_GAP));
    vec3 color = paint * light * hidden;
    color += paint * own * vec3(0.5, 0.9, 1.0);

    // Mirror images of both rows of lamps
    n = normalize(n + vec3(0.0, lean, 0.0));
    vec3 ray = reflect(-v, n);
    float fresnel = 0.06 + 0.94 * pow(1.0 - saturate(dot(n, v)), 5.0);
    color += LAMP_COLOR * lampMirror(p, ray, blur) * fresnel * shine * 13.0;
    color += LAMP_COLOR * 0.1 * fresnel * shine;

    // The player's own headlights sweep over the walls
    vec3 from = vPlace - uPlayer;
    float front = dot(from, uForward);
    float beam = smoothstep(2.0, 14.0, front) * exp(-front / 26.0) * exp(-p.y * 0.5);
    color += paint * vec3(0.8, 0.9, 1.0) * beam * uHeadlights * 0.3;

    // Daylight comes in at both ends
    float mouth = exp(-(p.z - ${FROM.toFixed(1)}) / 9.0) + exp(-(${TO.toFixed(1)} - p.z) / 12.0);
    vec3 sky = mix(uHorizon, uZenith, 0.35) * mix(1.0, 0.55, uNight);
    color += paint * sky * mouth * (0.35 + 0.65 * abs(n.z) + 0.3 * n.y);
    color += sky * fresnel * mouth * shine * 0.8;

    // Air full of amber light, but the haze of outside only between the camera and the mouth
    color = mix(color, LAMP_COLOR * 0.2, 1.0 - exp(-max(0.0, away - max(0.0, ${FROM.toFixed(1)} - uTravel)) * 0.0028));
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #ifdef USE_FOG
      float outside = max(0.0, ${FROM.toFixed(1)} - uTravel);
      float haze = 1.0 - exp(-fogDensity * fogDensity * outside * outside);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, haze);
    #endif
  }
`

/** A lamp hanging from a rail under the ceiling. */
function lamp(): BufferGeometry {
  const { height } = LAMPS.tunnel
  const steel = { color: '#3b3a3c', rough: 0.45 }
  return joined([
    dressed(box(0.72, 0.16, 3.5, 0, 0.02), steel),
    dressed(box(0.6, 0.05, 3.2, 0, -0.04), { color: '#ffa04a', rough: 0.3, glow: 7.5 }),
    ...[-1.2, 1.2].map((z) => dressed(box(0.05, 7.2 - height, 0.05, 0, 0.18, z), steel)),
  ])
}

/** A jet fan: a drum with a dark mouth, silver lips and its hangers. */
function fan(): BufferGeometry {
  const drum = new CylinderGeometry(0.5, 0.5, 3.4, 20, 1, true).rotateX(Math.PI / 2)
  const lips = [-1.7, 1.7].map((z) => new TorusGeometry(0.5, 0.05, 6, 20).translate(0, 0, z))
  const mouths = [1, -1].map((side) =>
    new CylinderGeometry(0.47, 0.12, 0.5, 20, 1, true)
      .rotateX((side * Math.PI) / 2)
      .translate(0, 0, side * 1.45)
      .scale(-1, 1, 1),
  )
  const hub = new CylinderGeometry(0.17, 0.17, 3.3, 10).rotateX(Math.PI / 2)
  return joined([
    dressed(drum, { color: '#9a9ca2', rough: 0.38 }),
    ...lips.map((lip) => dressed(lip, { color: '#d9dade', rough: 0.3 })),
    ...mouths.map((mouth) => dressed(mouth, { color: '#141416', rough: 0.8 })),
    dressed(hub, { color: '#55575c', rough: 0.5 }),
    ...[-1.1, 1.1].map((z) => dressed(box(0.7, 0.5, 0.08, 0, 0.42, z), { color: '#4a4b50' })),
  ])
}

const FANS = [1636, 1684, 1804, 1852, 1912, 1972]

export function createTunnel(
  grain: Texture,
  matter: MeshStandardMaterial,
  stretches: Stretches,
  glows: Glows,
): Group {
  const group = new Group()
  const add = (mesh: Mesh) => {
    group.add(mesh)
    stretches.add(mesh, FROM, TO, 420)
    return mesh
  }

  const walls = new ShaderMaterial({
    uniforms: {
      ...UniformsUtils.clone(UniformsLib.fog),
      uGrain: { value: grain },
      uHorizon: shared.uHorizon,
      uZenith: shared.uZenith,
      uPlayer: shared.uPlayer,
      uForward: shared.uForward,
      uNight: shared.uNight,
      uTravel: shared.uTravel,
      uHeadlights: shared.uHeadlights,
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    fog: true,
  })
  add(new Mesh(lining(), walls))

  // Rails that the lamps hang from, all the way through
  const rail = both(
    sweep(
      [
        [3.24, 6.42],
        [3.24, 6.52],
        [3.56, 6.52],
        [3.56, 6.42],
        [3.24, 6.42],
      ],
      LENGTH,
      12,
    ),
  )
  const pipes = both(
    sweep(
      [
        [8.3, 4.1],
        [8.3, 4.22],
        [8.42, 4.22],
        [8.42, 4.1],
        [8.3, 4.1],
      ],
      LENGTH,
      12,
    ),
  )
  add(
    new Mesh(
      joined(
        [
          ...rail.map((part) => dressed(part, { color: '#59595c', rough: 0.45 })),
          ...pipes.map((part) => dressed(part, { color: '#8e3a22', rough: 0.4 })),
        ].map((part) => lay(part, FROM)),
      ),
      matter,
    ),
  )

  const { height, x } = LAMPS.tunnel
  const lamps = lampRange('tunnel', TO).flatMap((s) =>
    [-x, x].map((side) => ({ s, x: side, y: height })),
  )
  const fans = FANS.flatMap((s) => [-0.8, 0.8].map((side) => ({ s, x: side, y: 6.72 })))
  const placed = (list: { s: number; x: number; y: number }[]) =>
    list.map((at) => ({
      matrix: matrixAt(at.s, at.x, at.y),
      station: new Vector3(at.x, at.y, at.s),
    }))
  add(repeated(lamp(), matter, placed(lamps)))
  add(repeated(fan(), matter, placed(fans)))
  for (const at of lamps) {
    const place = pointAt(at.s, at.x, at.y - 0.05)
    glows.add(place, { color: '#ff9a45', strength: 0.5, size: 2.6, always: true })
    glows.add(place, { color: '#ff9a45', strength: 0.075, size: 5.4, always: true, beam: true })
  }
  for (const mesh of createExitSigns(matter, glows)) add(mesh)
  return group
}
