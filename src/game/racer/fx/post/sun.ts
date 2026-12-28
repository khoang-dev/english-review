import { HalfFloatType, Vector2, Vector3, WebGLRenderTarget } from 'three'
import type { IUniform } from 'three'
import type { Painter } from './pass'
import { passMaterial } from './pass'

/**
 * What the low sun does in a lens: shafts of light around the things in front of it, a soft halo and
 * a few faint mirror images. All of it is soft, so it is drawn small.
 */

/** Smears the bright sky around the sun away from it, first in big steps, then in small ones. */
const SHAFTS = /* glsl */ `
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uBright;
uniform vec2 uSun;
uniform float uAspect;
void main() {
  vec2 stride = (uSun - vUv) / 12.0;
  vec3 color = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    vec2 at = vUv + stride * (float(i) + 0.5);
    float near = 1.0 - smoothstep(0.02, 0.2, length((at - uSun) * vec2(uAspect, 1.0)));
    // Only what is brighter than the sky around, or the whole picture would turn pale
    color += clamp(texture(uBright, at).rgb - 0.7, 0.0, 4.0) * near;
  }
  outColor = vec4(color / 12.0, 1.0);
}`

/** Looks once per picture how much of the sun can be seen, so nothing has to be read back. */
const SUN_VERTEX = /* glsl */ `
out vec2 vUv;
flat out float vSeen;
uniform sampler2D uBright;
uniform vec2 uSun;
uniform float uAspect;
void main() {
  float seen = 0.0;
  for (int i = 0; i < 16; i++) {
    float angle = float(i) * 2.4;
    float away = sqrt((float(i) + 0.5) / 16.0) * 0.024;
    vec2 at = uSun + vec2(cos(angle) / uAspect, sin(angle)) * away;
    vec3 color = textureLod(uBright, at, 0.0).rgb;
    vec2 inside = step(vec2(0.0), at) * step(at, vec2(1.0));
    seen += smoothstep(0.8, 2.4, max(color.r, max(color.g, color.b))) * inside.x * inside.y;
  }
  vSeen = seen / 16.0;
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

const SUN = /* glsl */ `
in vec2 vUv;
flat in float vSeen;
out vec4 outColor;
uniform sampler2D uShafts;
uniform float uShine;
uniform vec3 uColor;
uniform vec2 uSun;
uniform float uAspect;

// A mirror image: a faint disc with a brighter rim
float ghost(vec2 at, vec2 sun, float place, float size) {
  float away = length(at + sun * place) / size;
  return (0.35 + 0.65 * away * away) * smoothstep(1.0, 0.86, away);
}

void main() {
  vec2 shape = vec2(uAspect, 1.0);
  vec2 at = (vUv - 0.5) * shape;
  vec2 sun = (uSun - 0.5) * shape;
  float away = length(at - sun);
  vec3 color = vec3(0.0);
  if (uShine > 0.0) {
    vec2 stride = (uSun - vUv) / 144.0;
    for (int i = 0; i < 12; i++) color += texture(uShafts, vUv + stride * float(i)).rgb;
    // They fade on the way, so that shadows near the player stay deep
    color *= uShine * (0.3 + 0.7 * vSeen) / 12.0 * exp(-away * 4.0);
  }
  vec3 lens = vec3(0.75, 0.42, 0.15) * exp(-away * 15.0);
  vec3 ring = (vec3(0.42, 0.405, 0.39) - away) * 22.0;
  lens += vec3(0.022, 0.018, 0.017) * exp(-ring * ring);
  lens += vec3(0.03, 0.05, 0.03) * ghost(at, sun, 0.38, 0.05);
  lens += vec3(0.055, 0.03, 0.012) * ghost(at, sun, 0.62, 0.105);
  lens += vec3(0.02, 0.04, 0.055) * ghost(at, sun, 0.95, 0.036);
  lens += vec3(0.026, 0.015, 0.03) * ghost(at, sun, 1.3, 0.17);
  outColor = vec4((color + lens * vSeen) * uColor, 1.0);
}`

export function createSun(painter: Painter, uBright: IUniform) {
  const small = { type: HalfFloatType, depthBuffer: false }
  const shafts = new WebGLRenderTarget(1, 1, small)
  const target = new WebGLRenderTarget(1, 1, small)
  const uSun = { value: new Vector2() }
  const uAspect = { value: 1 }
  const uColor = { value: new Vector3() }
  const uShine = { value: 0 }
  const smear = passMaterial('PostShafts', { uBright, uSun, uAspect }, SHAFTS)
  const material = passMaterial(
    'PostSun',
    { uBright, uSun, uAspect, uColor, uShine, uShafts: { value: shafts.texture } },
    SUN,
    { vertexShader: SUN_VERTEX },
  )
  return {
    texture: target.texture,
    /** Where the sun is in the picture, from 0 to 1. */
    place: uSun.value,
    setSize(width: number, height: number) {
      const scale = 150 / Math.sqrt(width * height)
      for (const each of [shafts, target])
        each.setSize(Math.ceil(width * scale), Math.ceil(height * scale))
      uAspect.value = width / height
    },
    render(strength: number, withShafts: boolean) {
      uColor.value.set(1, 0.86, 0.66).multiplyScalar(strength)
      uShine.value = withShafts ? 0.2 : 0
      if (withShafts) painter.draw(smear, shafts)
      painter.draw(material, target)
    },
    dispose() {
      for (const each of [shafts, target, smear, material]) each.dispose()
    },
  }
}
