import { BufferAttribute, BufferGeometry, Color, MeshStandardMaterial, Vector3 } from 'three'
import type { Texture } from 'three'
import { shared } from '../../shared'

/** Rock with grass on its ledges, and the net of points that it is made from. */

const glsl = (color: string) =>
  `vec3(${new Color(color)
    .toArray()
    .map((value) => value.toFixed(4))
    .join(', ')})`

/**
 * Colours come from the place in the world: layers that dip towards the sea, cracks, and green
 * where it is flat enough. The attribute `soil` holds how open a point is to the sky, and how
 * much may grow there.
 */
export function createRock(grain: Texture): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 0.92 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrain = { value: grain }
    shader.uniforms.uHorizon = shared.uHorizon
    shader.uniforms.uNight = shared.uNight
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 soil;
        varying vec2 vSoil;
        varying vec3 vPlace;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vSoil = soil;
        vPlace = position;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uGrain;
        uniform vec3 uHorizon;
        uniform float uNight;
        varying vec2 vSoil;
        varying vec3 vPlace;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        vec3 world = transformNormalByInverseViewMatrix(normal, viewMatrix);
        vec3 facet = normalize(cross(dFdx(vPlace), dFdy(vPlace)));
        world = normalize(mix(world, facet, 0.45));
        vec3 side = pow(abs(world), vec3(5.0));
        side /= side.x + side.y + side.z;
        float away = length(vViewPosition);
        float close = 1.0 - smoothstep(60.0, 220.0, away);
        // The same cracks twice: great blocks, and up close the small ones
        vec4 wide = texture2D(uGrain, vPlace.zy * vec2(0.021, 0.034)) * side.x
          + texture2D(uGrain, vPlace.xz * 0.027) * side.y
          + texture2D(uGrain, vPlace.xy * vec2(0.021, 0.034)) * side.z;
        vec4 fine = texture2D(uGrain, vPlace.zy * vec2(0.11, 0.17)) * side.x
          + texture2D(uGrain, vPlace.xz * 0.15) * side.y
          + texture2D(uGrain, vPlace.xy * vec2(0.11, 0.17)) * side.z;
        float broad = texture2D(uGrain, vPlace.xz * 0.0045).r;
        float layer = vPlace.y + vPlace.x * 0.1 + (wide.r - 0.5) * 9.0;
        float bands = texture2D(uGrain, vec2(layer * 0.0085, 0.31)).r;
        float thin = texture2D(uGrain, vec2(layer * 0.06, 0.77)).r;
        vec3 stone = mix(${glsl('#6a4a3c')}, ${glsl('#cda682')}, smoothstep(0.28, 0.72, bands * 0.6 + thin * 0.4));
        stone = mix(stone, ${glsl('#b0683f')}, smoothstep(0.42, 0.7, broad * 0.5 + wide.r * 0.5) * 0.65);
        stone = mix(stone, ${glsl('#8b827c')}, smoothstep(0.55, 0.75, wide.g) * 0.25);
        stone *= 0.62 + 0.66 * wide.g;
        stone *= mix(1.0, 0.5 + 0.95 * fine.g, 0.35 + 0.65 * close);
        // Thin beds of stone between the layers
        stone *= 0.8 + 0.3 * smoothstep(0.35, 0.6, thin);
        // Wet and dark where the sea reaches
        stone *= mix(0.4, 1.0, smoothstep(0.5, 5.0, vPlace.y + wide.r * 4.0));
        float shrub = smoothstep(0.5, 0.6, texture2D(uGrain, vPlace.xz * 0.034).r * 0.6 + fine.r * 0.4);
        vec3 meadow = mix(${glsl('#a48d4a')}, ${glsl('#5f6d33')}, smoothstep(0.35, 0.6, wide.r));
        meadow = mix(meadow, ${glsl('#33421f')}, shrub * 0.85) * (0.55 + 0.8 * fine.r);
        float green = smoothstep(0.5, 0.72, world.y + (wide.r - 0.5) * 0.7 + (fine.r - 0.5) * 0.3);
        green *= vSoil.y * smoothstep(5.0, 12.0, vPlace.y);
        diffuseColor.rgb *= mix(stone, meadow, green) * vSoil.x;
        vec2 big = wide.ba - 0.5;
        vec2 small = (fine.ba - 0.5) * (0.4 + 0.6 * close);
        vec2 bump = (big * 1.5 + small * 1.1) * (1.0 - green * 0.6);
        world += side.x * vec3(0.0, bump.y, bump.x) + side.y * vec3(bump.x, 0.0, bump.y)
          + side.z * vec3(bump.x, bump.y, 0.0);
        world = normalize(world);
        normal = normalize((viewMatrix * vec4(world, 0.0)).xyz);
        // Glow of the evening sky over the sea, which gives the shaded side its shape
        float seaward = pow2(saturate(dot(world, vec3(-0.78, 0.35, 0.52))));
        vec3 evening = mix(uHorizon, vec3(dot(uHorizon, vec3(0.3, 0.5, 0.2))), 0.45);
        totalEmissiveRadiance += diffuseColor.rgb * evening * (0.12 + 1.35 * seaward) * (1.0 - 0.6 * uNight);
        `,
      )
  }
  material.customProgramCacheKey = () => 'rock'
  return material
}

/** A net of points, `columns` wide, that becomes a surface. */
export class Net {
  readonly points: Vector3[] = []
  private readonly soil: number[] = []

  constructor(private readonly columns: number) {}

  /** `open` is how much light reaches the point, `green` whether grass can grow. */
  add(point: Vector3, open = 1, green = 1) {
    this.points.push(point)
    this.soil.push(open, green)
  }

  build(flip = false): BufferGeometry {
    const { points, columns } = this
    const position = new Float32Array(points.length * 3)
    points.forEach((point, i) => point.toArray(position, i * 3))
    const index: number[] = []
    for (let a = 0; a + columns < points.length; a++) {
      if ((a + 1) % columns === 0) continue
      const [b, c, d] = [a + 1, a + columns, a + columns + 1]
      // Turn every other pair of triangles, so that no direction stands out
      const faces = (a + Math.floor(a / columns)) % 2 ? [a, b, c, b, d, c] : [a, b, d, a, d, c]
      index.push(...(flip ? faces.reverse() : faces))
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(position, 3))
    geometry.setAttribute('soil', new BufferAttribute(new Float32Array(this.soil), 2))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    return geometry
  }
}
