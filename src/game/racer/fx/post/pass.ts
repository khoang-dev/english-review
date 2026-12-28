import {
  BufferAttribute,
  BufferGeometry,
  GLSL3,
  Mesh,
  NoBlending,
  OrthographicCamera,
  ShaderMaterial,
} from 'three'
import type { IUniform, ShaderMaterialParameters, WebGLRenderer, WebGLRenderTarget } from 'three'

/** One triangle that covers the whole picture: cheaper than two, and without a seam. */
const VERTEX = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

/**
 * Shader code: `clean(color, most)` for whatever is read from the scene. One dot with a broken or
 * endless number would spread over the whole picture with the glow. All bits of the exponent are
 * set in both; compilers may skip a comparison like `x != x`, but not this.
 */
export const CLEAN = /* glsl */ `
vec3 clean(vec3 color, float most) {
  uvec3 bits = floatBitsToUint(color) & 0x7f800000u;
  if (any(equal(bits, uvec3(0x7f800000u)))) return vec3(0.0);
  return clamp(color, 0.0, most);
}`

/** A shader that fills a picture. */
export function passMaterial(
  name: string,
  uniforms: Record<string, IUniform>,
  fragmentShader: string,
  options: ShaderMaterialParameters = {},
): ShaderMaterial {
  return new ShaderMaterial({
    name,
    glslVersion: GLSL3,
    vertexShader: VERTEX,
    fragmentShader,
    uniforms,
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    ...options,
  })
}

/** Draws passes one after the other. */
export function createPainter(renderer: WebGLRenderer) {
  const geometry = new BufferGeometry()
  const corners = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0])
  geometry.setAttribute('position', new BufferAttribute(corners, 3))
  const mesh = new Mesh(geometry)
  mesh.frustumCulled = false
  const camera = new OrthographicCamera()
  return {
    /** `onTop` blends with what is in the target; otherwise it is cleared, which phones like. */
    draw(material: ShaderMaterial, target: WebGLRenderTarget | null, onTop = false) {
      mesh.material = material
      renderer.autoClear = !onTop
      renderer.setRenderTarget(target)
      renderer.render(mesh, camera)
    },
    dispose: () => geometry.dispose(),
  }
}

export type Painter = ReturnType<typeof createPainter>
