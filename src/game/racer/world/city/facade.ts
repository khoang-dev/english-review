import { AIR, cityMaterial, FOG } from './paint'
import type { CityUniforms } from './paint'

/** Draws windows with rooms behind them, shops, and lights on the walls collected in walls.ts. */

const VERTEX = /* glsl */ `
  attribute vec2 cell, street;
  attribute vec4 grid, pane, mood, accent;
  attribute vec3 tint;
  flat varying vec4 vGrid, vPane, vMood, vAccent;
  flat varying vec3 vTint, vFacing;
  varying vec2 vCell, vStreet;
  varying vec3 vPlace;
  #include <fog_pars_vertex>
  void main() {
    vGrid = grid;
    vPane = pane;
    vMood = mood;
    vAccent = accent;
    vTint = tint;
    vFacing = normal;
    vCell = cell;
    vStreet = street;
    vPlace = position;
    vec4 mvPosition = viewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAGMENT = /* glsl */ `
  flat varying vec4 vGrid, vPane, vMood, vAccent;
  flat varying vec3 vTint, vFacing;
  varying vec2 vCell, vStreet;
  varying vec3 vPlace;
  uniform sampler2D uRooms, uShops, uStreetLight;
  #include <fog_pars_fragment>
  ${AIR}

  /** Share of a pixel, w wide, that lies between a and b. */
  float band(float x, float a, float b, float w) {
    return clamp((min(x + 0.5 * w, b) - max(x - 0.5 * w, a)) / w, 0.0, 1.0);
  }

  /** Where the ray d ends that enters a room at p; w is 1 at the back, 2 above, 3 below, 4 beside. */
  vec4 inRoom(vec2 p, vec3 d, vec3 size) {
    vec3 ways = (step(0.0, d) * size - vec3(p, 0.0)) / d;
    float way = min(ways.x, min(ways.y, ways.z));
    float wall = way == ways.z ? 1.0 : way == ways.y ? (d.y > 0.0 ? 2.0 : 3.0) : 4.0;
    return vec4(vec3(p, 0.0) + d * way, wall);
  }

  /** A room with a lamp under its ceiling, sometimes a curtain or somebody at the window. */
  float roomLight(vec2 p, vec3 d, vec3 size, float dice) {
    vec4 end = inRoom(p, d, size);
    vec3 lamp = end.xyz - vec3(size.x * 0.5, size.y * 0.97, size.z * 0.36);
    float light = 0.16 + 1.5 / (0.7 + 0.9 * dot(lamp, lamp));
    light *= end.w == 2.0 ? 1.25 : end.w == 3.0 ? 0.3 : (end.w == 1.0 ? 0.8 : 0.5) * (0.35 + 0.75 * end.y / size.y);
    // Something hangs or stands at the back
    if (end.w == 1.0) {
      vec2 thing = abs(end.xy - vec2(size.x * (0.2 + 0.6 * dice), size.y * 0.5));
      light *= 1.0 - 0.5 * step(thing.x, size.x * 0.14) * step(thing.y, size.y * 0.16);
    }
    float drawn = fract(dice * 7.3);
    if (dice > 0.6) {
      float fold = (0.34 + 0.13 * sin(p.x * 21.0)) * (0.6 + 0.5 * p.y / size.y);
      float side = abs(p.x / size.x - 0.5) * 2.0;
      float cloth = dice > 0.8 ? step(1.0 - drawn * 0.8, p.y / size.y) : step(1.0 - drawn * 0.7, side);
      light = mix(light, fold, cloth);
    } else if (dice > 0.52) {
      vec2 at = p + d.xy / d.z * 0.7 - vec2(size.x * (0.3 + 0.4 * drawn), 0.0);
      float head = length((at - vec2(0.0, 1.62)) * vec2(1.0, 0.85)) - 0.13;
      float body = max(abs(at.x) - 0.24 + max(0.0, at.y - 1.2) * 0.3, at.y - 1.46);
      light *= 1.0 - 0.85 * smoothstep(0.03, -0.03, min(head, body));
    }
    return light;
  }

  void main() {
    vec3 facing = normalize(vFacing);
    vec3 ray = normalize(vPlace - cameraPosition);
    vec3 along = vec3(facing.z, 0.0, -facing.x);
    vec3 d = vec3(dot(ray, along), ray.y, max(-dot(ray, facing), 0.03));
    d.xy += vec2(lessThan(abs(d.xy), vec2(1e-4))) * 1e-4;

    vec2 dx = dFdx(vCell), dy = dFdy(vCell);
    vec2 wide = max(abs(dx) + abs(dy), 1e-4);
    vec2 blur = smoothstep(0.35, 1.0, wide);
    vec2 inCell = fract(vCell), id = floor(vCell);
    vec2 size = vGrid.zw;
    vec2 low = vPane.xy, high = vec2(1.0 - vPane.x, vPane.z);
    vec2 part = high - low;
    vec2 slide = d.xy / d.z * vPane.w / size;

    // Openings in the wall, and the glass that can be seen through them
    vec2 hole = mix(vec2(band(inCell.x, low.x, high.x, wide.x), band(inCell.y, low.y, high.y, wide.y)), part, blur);
    vec2 q = inCell + slide;
    vec2 pane = vec2(band(q.x, low.x, high.x, wide.x), band(q.y, low.y, high.y, wide.y));
    pane = mix(pane, clamp(part - abs(slide), 0.0, 1.0), blur);
    float inside = step(0.0, vCell.y);
    float opening = hole.x * hole.y * inside;
    float glass = min(pane.x * pane.y * inside, opening);

    #ifdef TOWERS
      vec3 street = mix(vec3(0.5, 0.12, 0.42), vec3(0.1, 0.16, 0.5), fract(vMood.x * 7.7)) * exp(-vCell.y * size.y / 28.0);
      street += vTint * 0.04;
    #else
      vec3 street = texture2D(uStreetLight, vStreet).rgb * 0.62;
    #endif
    vec3 light = nightAir(facing) + street * uNight;
    float metres = vCell.y * size.y;

    // Joints between floors, and rain that has washed the wall
    float joint = band(fract(inCell.y + 0.5), 0.485, 0.515, wide.y) * (1.0 - blur.y);
    float stains = texture2D(uRooms, vec2(vCell.x * size.x, metres * 0.12) / 90.0 + vMood.x).a;
    vec3 wall = vTint * (0.78 + 0.34 * stains) * (1.0 - 0.45 * joint);
    vec3 color = wall * light;

    vec2 row = vec2(id.x + 0.5 + floor(vMood.x * 977.0), mod(id.y + floor(vMood.x * 241.0), 64.0) + 0.5 + 64.0 * vMood.z);
    vec4 lamp = textureGrad(uRooms, row / 256.0, dx / 256.0, dy / 256.0);
    float distant = smoothstep(0.35, 1.1, max(wide.x, wide.y));
    float on = mix(step(lamp.a, vMood.y), clamp(vMood.y * (1.0 + (0.5 - lamp.a) * 2.4), 0.0, 1.0), distant);
    vec3 glow = lamp.rgb * uNight;

    if (vMood.w > 0.5 && vMood.w < 1.5) {
      #ifndef TOWERS
        // A shop: its back wall is a picture, floor and ceiling take their light from it
        // Two kinds of shops per house, and every other window front the other way round
        float dice = fract(sin((floor(id.x * 0.5) + vMood.x * 31.0) * 12.9898) * 43758.5453);
        float tile = dice < 0.5 ? floor(vMood.y) : floor(fract(vMood.y) * 8.0 + 0.5);
        vec3 room = vec3(size.x, size.y * 0.86, 4.0);
        vec4 end = inRoom(clamp(q, 0.0, 1.0) * size, d, room);
        // The picture goes on around the corner of the room
        float across = end.w == 4.0 ? end.z / room.z : end.x / room.x;
        across = fract(dice * 9.0) < 0.5 ? across : 1.0 - across;
        vec2 at = vec2(clamp(across, 0.01, 0.99), 1.0 - clamp(end.y / room.y, 0.01, 0.99));
        vec2 spot = (vec2(mod(tile, 4.0), floor(tile / 4.0)) + at) / vec2(4.0, 2.0);
        float level = log2(max(max(wide.x, wide.y) * 256.0, 1.0));
        vec3 goods = textureLod(uShops, spot, level).rgb;
        vec3 mood = textureLod(uShops, (vec2(mod(tile, 4.0), floor(tile / 4.0)) + 0.5) / vec2(4.0, 2.0), 6.0).rgb;
        if (end.w == 2.0) {
          vec2 spots = abs(fract(end.xz / vec2(1.3, 1.1)) - 0.5);
          goods = mood * 0.8 + vec3(2.6, 2.3, 1.9) * smoothstep(0.17, 0.1, length(spots));
        } else if (end.w == 3.0) goods = mood * (0.5 + 0.3 * end.z / room.z);
        
        // Posts of the window front, and a door in the middle of some
        float post = band(fract(inCell.x * 3.0 + 0.5), 0.47, 0.53, wide.x * 3.0) * (1.0 - blur.x);
        post = max(post, band(inCell.y, 0.665, 0.68, wide.y));
        goods = goods * (0.35 + goods) * (end.w == 4.0 ? 0.75 : 1.0);
        vec3 shown = goods * uNight * 1.5 * (1.0 - 0.8 * post);
        color = mix(wall * light * 0.6, mood * 0.3 * uNight + wall * light, opening * 0.7);
        color = mix(color, shown, glass);
      #endif
    } else if (vMood.w < 0.5 || vMood.w > 2.5) {
      bool sheer = vMood.w > 2.5;
      // Dark panes mirror the sky, and the signs of the other side of the street
      float graze = 0.08 + 0.92 * pow(1.0 - d.z, 4.0);
      vec3 mirror = mix(uHorizon, uZenith, clamp(0.25 + d.y * 0.9, 0.0, 1.0)) * 0.8;
      #ifndef TOWERS
        vec2 over = vec2(vStreet.x + d.x / d.z * 0.004, fract(vStreet.y + 0.5));
        mirror += texture2D(uStreetLight, over).rgb * 0.7;
      #endif
      vec3 dark = vTint * light * 0.12 + mirror * (sheer ? 0.16 + graze * 0.8 : 0.05 + graze * 0.6);
      float shine = 0.62;
      #ifdef ROOMS_INSIDE
        float near = 1.0 - smoothstep(0.1, 0.26, max(wide.x, wide.y));
        if (near > 0.0 && on > 0.0)
          shine = mix(shine, roomLight(clamp(q, 0.0, 1.0) * size, d, vec3(size, 3.6), fract(lamp.a * 37.7 + vMood.x)), near);
      #endif
      vec3 lit = glow * shine * BRIGHT;
      // A bar in the middle of each window
      float bar = band(q.x, 0.485, 0.515, wide.x) * (1.0 - blur.x) * (sheer ? 0.0 : 0.85);
      bar = max(bar, band(q.y, 0.66, 0.68, wide.y) * (1.0 - blur.y) * 0.75);
      vec3 seen = mix(dark, lit, on) * (1.0 - bar);
      vec3 reveal = wall * light * 0.55 + lit * on * 0.3;
      color = mix(color, reveal, opening);
      color = mix(color, seen, glass);
    }

    // Lines of light along edges and floors, and lit tops
    vec2 rest = (vGrid.xy - vCell) * size;
    if (vAccent.w > 0.5) {
      vec2 thin = wide * size;
      float shape = 0.0;
      if (vAccent.w < 1.5) {
        shape = band(vCell.x * size.x, 0.0, LINE, thin.x) + band(rest.x, 0.0, LINE, thin.x);
        shape += band(rest.y, 0.0, LINE, thin.y);
      } else if (vAccent.w < 2.5) {
        shape = exp(-rest.y / (4.0 + 0.1 * vGrid.y * size.y)) * (1.0 - 0.7 * opening) * 0.7;
        shape += band(rest.y, 0.0, LINE, thin.y);
      } else if (vAccent.w < 3.5) {
        shape = mix(band(inCell.y, 0.0, LINE / size.y, wide.y), LINE / size.y, blur.y) * 0.8;
      } else {
        float run = 0.55 + 0.45 * sin(metres * 0.12 - uTime * 1.6 + vMood.x * 40.0);
        shape = mix(band(inCell.x, 0.0, LINE / size.x, wide.x), LINE / size.x, blur.x) * run;
      }
      color += vAccent.rgb * min(shape, 1.0) * uNight * inside;
    }

    gl_FragColor = vec4(color, 1.0);
    #ifdef TOWERS
      #ifdef USE_FOG
        // Towers stand out of the haze, which glows with the lights of the streets below
        float thick = fogDensity * vFogDepth * 0.38;
        float ground = exp(-max(0.0, vPlace.y - 12.0) / 70.0);
        float haze = 1.0 - exp(-thick * thick - ground * min(1.0, vFogDepth / 900.0) * 0.42);
        vec3 air = fogColor * 0.8 + vec3(0.09, 0.02, 0.1) * ground * uNight;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, air, min(haze, 0.86));
      #endif
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    #else
      ${FOG}
    #endif
  }
`

/** `towers` are far away: no rooms, less fog. `plain` leaves out the rooms, for phones. */
export function createFacadeMaterial(uniforms: CityUniforms, kind: 'street' | 'plain' | 'towers') {
  const { uRooms, uShops, uStreetLight } = uniforms
  return cityMaterial(
    { uRooms, uShops, uStreetLight },
    {
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT.replace(/BRIGHT/g, kind === 'towers' ? '1.9' : '1.75').replace(
        /LINE/g,
        kind === 'towers' ? '1.1' : '0.22',
      ),
      defines: {
        ...(kind === 'towers' && { TOWERS: '' }),
        ...(kind === 'street' && { ROOMS_INSIDE: '' }),
      },
    },
  )
}
