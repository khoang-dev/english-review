import { FINISH, GATES, gridPlace, LANE_WIDTH, RIVALS, ROAD_HALF, START_LINE } from '../../track'
import { f } from './glsl'

/** Edge lines run just outside the outer lanes. */
const EDGE = LANE_WIDTH * 1.5 + 0.13
const DASH = { period: 12, on: 4.5 }
/** Cat's eyes sit in the gaps of the dashed lines and beside the edge lines. */
export const STUDS = { spacing: DASH.period, offset: 8.25, edge: EDGE + 0.24 }
/** The first gate and the way from one to the next. */
const [GATE, NEXT] = [GATES[0]!, GATES[1]! - GATES[0]!]
/** Arrows are painted this far before a gate. */
const ARROWS = 60
/** The middle of the zebra crossings, between gates and lamps. */
export const CROSSINGS = [3336, 3588, 3736, 4040, 4176, 4486, 4860]

const first = gridPlace(RIVALS)
const last = gridPlace(1)

/**
 * All that is painted onto the road, as a share of 0 to 1 of every pixel. Lines are worked out,
 * not drawn from a picture: sharp from near, calm from far.
 */
export const MARKINGS = /* glsl */ `
  #ifdef ROAD_COAST
    uniform sampler2D uNumbers;
  #endif

  float span(float v, float a, float b, float w);
  float bands(float v, float period, float on, float w);

  /** Black and white squares, size metres wide. */
  float checks(vec2 p, float size, vec2 px) {
    vec2 wave = vec2(bands(p.x, 2.0 * size, size, px.x), bands(p.y, 2.0 * size, size, px.y)) * 2.0 - 1.0;
    return 0.5 - 0.5 * wave.x * wave.y;
  }

  /** The little housings of the cat's eyes. */
  float studs(vec2 p, vec2 px) {
    float across = min(abs(abs(p.x) - ${f(LANE_WIDTH / 2)}), abs(abs(p.x) - ${f(STUDS.edge)}));
    float along = mod(p.y - ${f(STUDS.offset)} + 6.0, ${f(STUDS.spacing)}) - 6.0;
    return span(across, -0.06, 0.06, px.x) * span(along, -0.055, 0.055, px.y);
  }

  float markings(vec2 p, float s, vec2 px) {
    float x = p.x;
    float side = abs(x);
    float within = 1.0 - smoothstep(${f(ROAD_HALF - 0.2)}, ${f(ROAD_HALF - 0.1)}, side);

    float dashes = span(side, ${f(LANE_WIDTH / 2 - 0.08)}, ${f(LANE_WIDTH / 2 + 0.08)}, px.x);
    dashes *= bands(p.y, ${f(DASH.period)}, ${f(DASH.on)}, px.y);
    float edges = span(side, ${f(EDGE - 0.09)}, ${f(EDGE + 0.09)}, px.x);
    float paint = max(dashes, edges);

    float lane = clamp(floor(x / ${f(LANE_WIDTH)} + 0.5), -1.0, 1.0);
    float u = x - lane * ${f(LANE_WIDTH)};

    // Arrows before every gate: time to choose a lane
    float gate = clamp(floor((s - ${f(GATE - ARROWS)}) / ${f(NEXT)} + 0.5), 0.0, ${f(GATES.length - 1)});
    float along = s - ${f(GATE - ARROWS)} - gate * ${f(NEXT)};
    if (abs(along) < 7.0) {
      float shaft = span(abs(u), -0.14, 0.14, px.x) * span(along, -4.0, 1.2, px.y);
      float tip = max(0.0, 3.8 - along) * 0.22;
      float head = clamp((tip - abs(u)) / px.x + 0.5, 0.0, 1.0) * span(along, 0.7, 3.8, px.y);
      paint = max(paint, max(shaft, head));
    }

    // Start and finish: black and white squares between two lines
    float flag = abs(s - ${f(START_LINE)}) < abs(s - ${f(FINISH)}) ? s - ${f(START_LINE)} : s - ${f(FINISH)};
    if (abs(flag) < 3.0 + px.y) {
      float band = span(flag, -1.5, 1.5, px.y) * within;
      paint = mix(paint, checks(vec2(x, flag + 1.5), 0.75, px), band);
      paint = max(paint, (span(flag, -1.8, -1.5, px.y) + span(flag, 1.5, 1.8, px.y)) * within);
    }

    #ifdef ROAD_COAST
      if (s > ${f(gridPlace(RIVALS + 1).s - 4)} && s < ${f(last.s + 12)}) {
        // Boxes of the starting grid with their numbers. The player starts last, in the middle
        bool player = abs(lane) < 0.5;
        float gap = player ? 1000.0 : ${f(((first.s - last.s) / (1 - RIVALS)) * 2)};
        float from = player ? ${f(gridPlace(RIVALS + 1).s)} : lane < 0.0 ? ${f(first.s)} : ${f(gridPlace(RIVALS - 1).s)};
        float row = clamp(floor((s - from) / gap + 0.5), 0.0, lane < 0.0 ? 3.0 : 2.0);
        float at = s - from - row * gap;
        float number = player ? 8.0 : (lane < 0.0 ? 7.0 : 6.0) - 2.0 * row;
        float front = span(at, 2.75, 2.97, px.y) * span(abs(u), -1.0, 1.35, px.x);
        float sides = span(at, 1.3, 2.97, px.y) * span(abs(u), 1.2, 1.35, px.x);
        paint = max(paint, max(front, sides));
        vec2 cell = vec2((u + 0.7) / 1.4, (at - 3.5) / 2.7);
        if (cell.x > 0.0 && cell.x < 1.0 && cell.y > 0.0 && cell.y < 1.0) {
          vec2 size = vec2(${f(1 / (RIVALS + 1))}, 1.0);
          vec2 ddx = dFdx(p) / vec2(1.4, 2.7) * size;
          vec2 ddy = dFdy(p) / vec2(1.4, 2.7) * size;
          float ink = textureGrad(uNumbers, (cell + vec2(number - 1.0, 0.0)) * size, ddx, ddy).r;
          paint = max(paint, smoothstep(0.35, 0.65, ink));
        }
      }
    #endif

    #ifdef ROAD_WET
      // Zebra crossings in the city, each with a line where cars wait
      float zebra = 1000.0;
      ${CROSSINGS.map((s) => `zebra = abs(s - ${f(s)}) < abs(zebra) ? s - ${f(s)} : zebra;`).join('\n      ')}
      if (abs(zebra) < 7.0 + px.y) {
        float clear = span(zebra, -5.2, 2.6, px.y);
        paint = mix(paint, edges, clear);
        float stripes = bands(x + 0.27, 1.08, 0.54, px.x) * span(zebra, -2.0, 2.0, px.y);
        float stop = span(zebra, -4.1, -3.7, px.y) * span(side, -1.0, ${f(EDGE)}, px.x);
        paint = max(paint, max(stripes * within, stop));
      }
    #endif

    return paint * within;
  }
`
