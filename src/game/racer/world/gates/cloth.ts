import { BufferAttribute, DoubleSide, PlaneGeometry, Vector3 } from 'three'
import type { BufferGeometry, Matrix4 } from 'three'
import { shared } from '../../shared'
import { matrixAt } from '../../track'
import { TOOLS, lightMaterial } from './light'
import { mark, rod, tint } from './shapes'

/** Flags and banners that wave in the wind. */

export interface Flag {
  /** Distance along the road, and offset of the pole. */
  s: number
  x: number
  width: number
  height: number
  /** Lower edge of the cloth above the road. */
  y: number
  /** 0 sunset, 1 chequered, 2 stripes. */
  style: number
}

/** The cloth of a flag; it hangs away from the road. `inverse` leads from the world to the gate. */
export function clothOf(flag: Flag, inverse: Matrix4): BufferGeometry {
  const { s, x, width, height, y, style } = flag
  const geometry = new PlaneGeometry(width, height, 8, 18).translate(width / 2, height / 2, 0)
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const up = position.getY(i) / height
    // Rounded at the top, like a feather
    position.setX(i, position.getX(i) * Math.sign(x) * Math.sqrt(1 - 0.92 * up ** 9))
  }
  mark(geometry, 'style', style)
  mark(geometry, 'phase', s * 0.37 + x)
  const size = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) size.set([width, height], i * 2)
  geometry.setAttribute('size', new BufferAttribute(size, 2))
  return geometry.applyMatrix4(matrixAt(s, x, y).premultiply(inverse))
}

/** The pole of a flag, for the solid part of a gantry. */
export function poleOf({ s, x, y, height }: Flag, inverse: Matrix4): BufferGeometry {
  const pole = rod(new Vector3(0, -0.6, 0), new Vector3(0, y + height, 0), 0.045, 6)
  return tint(pole, '#c9ced8').applyMatrix4(matrixAt(s, x).premultiply(inverse))
}

export const createClothMaterial = (calm: boolean) =>
  lightMaterial({
    solid: true,
    side: DoubleSide,
    haze: 1,
    uniforms: {
      uSunColor: shared.uSunColor,
      uZenith: shared.uZenith,
      uHorizon: shared.uHorizon,
    },
    vertex: /* glsl */ `
      attribute float style, phase;
      attribute vec2 size;
      varying float vStyle, vFold;
      varying vec2 vUv, vSize;
      vec3 place() {
        vStyle = style;
        vUv = uv;
        vSize = size;
        // Waves run from the pole to the loose edge and grow on the way
        float along = uv.x * 5.0 - uv.y * 3.0 - uTime * ${calm ? '1.5' : '6.5'} + phase;
        float loose = uv.x * uv.x * size.x;
        vFold = cos(along) * min(1.0, uv.x * 2.0);
        return position + vec3(0.0, 0.0, sin(along) * 0.13 * loose);
      }`,
    fragment: /* glsl */ `
      ${TOOLS}
      uniform vec3 uSunColor, uZenith, uHorizon;
      varying float vStyle, vFold;
      varying vec2 vUv, vSize;
      vec4 glow() {
        vec2 p = vUv * vSize;
        float px = fwidth(p.y) + fwidth(p.x);
        vec3 pink = vec3(0.95, 0.07, 0.3), gold = vec3(1.0, 0.46, 0.06), night = vec3(0.05, 0.02, 0.13);
        vec3 dye;
        if (vStyle < 0.5) {
          // The sun of the title: a disc cut into stripes, before a purple sky
          dye = mix(pink, night, smoothstep(0.1, 0.75, vUv.y));
          vec2 q = p - vSize * vec2(0.5, 0.42);
          float disc = clamp((vSize.x * 0.42 - length(q)) / px + 0.5, 0.0, 1.0);
          float cut = clamp((abs(fract(q.y / 0.17) - 0.5) - max(0.0, -q.y) * 0.55) * 0.17 / px + 0.5, 0.0, 1.0);
          dye = mix(dye, mix(pink * 1.1, gold, smoothstep(-0.3, 0.4, q.y)), disc * (q.y > 0.0 ? 1.0 : cut));
        } else if (vStyle < 1.5) {
          vec2 cell = floor(p / (vSize.x / 4.0));
          float white = mod(cell.x + cell.y, 2.0);
          dye = mix(vec3(0.03), vec3(0.85), mix(white, 0.5, smoothstep(0.1, 0.4, px)));
        } else {
          float stripe = fract((p.y + p.x * 0.8) / 1.5);
          dye = stripe < 0.5 ? vec3(0.02, 0.42, 0.62) : stripe < 0.75 ? vec3(0.85) : pink;
        }
        // Sunlight shines through the cloth; at night lamps stand below it
        vec3 light = uHorizon * 0.45 + uZenith * 0.45 + uSunColor * (0.16 + 0.1 * vFold);
        light += uNight * vec3(1.0, 0.9, 0.85) * (0.5 + 0.2 * vFold) * (0.45 + exp(-p.y * 0.35));
        return vec4(dye * light, 1.0);
      }`,
  })
