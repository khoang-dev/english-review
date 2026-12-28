import { GRADE } from './grade'
import { CLEAN } from './pass'

/** The last pass: everything comes together, is developed like film and goes to the screen. */
export const FINAL = /* glsl */ `
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uPicture;
uniform sampler2D uBright;
uniform sampler2D uGlow;
uniform sampler2D uStreaks;
uniform sampler2D uSunlight;
uniform vec3 uGlowColor;
uniform float uTight;
uniform float uStreak;
uniform float uSunny;
// How much of the glow lies over dark things too: all at night, little by day
uniform float uVeil;
// Where the road runs to, how far things smear away from there, and how much their colours part
uniform vec2 uFocus;
uniform vec2 uMotion;
uniform vec2 uShape;
uniform float uGrain;
uniform float uSeed;
uniform vec4 uFlash;
${CLEAN}
${GRADE}

// Makes a small picture big without showing its dots: a cubic curve out of four samples
vec3 smoothly(sampler2D map) {
  vec2 size = vec2(textureSize(map, 0));
  vec2 at = vUv * size - 0.5;
  vec2 f = fract(at);
  vec2 cell = at - f + 0.5;
  vec2 g = 1.0 - f;
  vec2 a = g * g * g / 6.0;
  vec2 b = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 d = f * f * f / 6.0;
  vec2 low = a + b;
  vec2 high = 1.0 - low;
  vec2 from = (cell + b / low - 1.0) / size;
  vec2 to = (cell + d / high + 1.0) / size;
  return
    (texture(map, from).rgb * low.x + texture(map, vec2(to.x, from.y)).rgb * high.x) * low.y +
    (texture(map, vec2(from.x, to.y)).rgb * low.x + texture(map, to).rgb * high.x) * high.y;
}

// Even noise, so that neighbouring dots hide the steps of the speed blur together
float weave() {
  vec2 at = gl_FragCoord.xy + 5.588238 * uSeed;
  return fract(52.9829189 * fract(dot(at, vec2(0.06711056, 0.00583715))));
}

// Wild noise, without any pattern
float grain(float seed) {
  vec3 at = fract((gl_FragCoord.xyx + seed * 17.31) * 0.1031);
  at += dot(at, at.yzx + 33.33);
  return fract((at.x + at.y) * at.z);
}

vec3 scene(float border) {
  vec2 reach = (vUv - uFocus) * uMotion.x * smoothstep(0.35, 1.5, border);
  // Most of the picture stays sharp, and cheap
  if (dot(reach, reach) < 1e-7) return clean(texture(uPicture, vUv).rgb, 60.0);
  vec3 color = vec3(0.0);
  vec3 total = vec3(0.0);
  float start = weave();
  for (int i = 0; i < TAPS; i++) {
    float t = (float(i) + start) / float(TAPS);
    vec3 weight = mix(vec3(1.0), vec3(2.0 - 2.0 * t, 1.0, 2.0 * t), uMotion.y);
    color += clean(texture(uPicture, vUv - reach * t).rgb, 60.0) * weight;
    total += weight;
  }
  return color / total;
}

void main() {
  vec2 middle = vUv * 2.0 - 1.0;
  float corner = dot(middle, middle);
  middle *= uShape;
  vec3 color = scene(dot(middle, middle));
  // Things in front of a bright sky stay dark, above all the glass behind the words
  float open = smoothstep(0.18, 0.95, max(color.r, max(color.g, color.b)));
  vec3 glow = smoothly(uBright) * uTight + smoothly(uGlow);
  color += glow * uGlowColor * mix(uVeil, 1.0, open);
  if (uStreak > 0.0) color += smoothly(uStreaks) * vec3(0.4, 0.65, 1.0) * uStreak;
  if (uSunny > 0.0) color += smoothly(uSunlight) * mix(0.04, 1.0, open);
  color *= 1.0 - 0.28 * smoothstep(0.3, 2.2, corner);

  color = grade(color);
  // A glow from the borders; the words in the middle stay readable
  float flash = uFlash.a * (0.05 + smoothstep(0.15, 1.7, corner));
  color += (1.0 - color) * uFlash.rgb * min(flash, 0.9);
  // Film grain, and at least enough noise to hide the steps between the colours of a screen
  float light = max(color.r, max(color.g, color.b));
  float speck = grain(uSeed) + grain(uSeed + 71.0) - 1.0;
  outColor = vec4(color + speck * (1.0 / 255.0 + uGrain * (1.0 - 0.7 * light)), 1.0);
}`
