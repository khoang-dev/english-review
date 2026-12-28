import { DoubleSide, InstancedMesh, Matrix4, MeshLambertMaterial, Vector3 } from 'three'
import { shared } from '../../shared'
import { between, random, Sketch } from './kit'
import { spotAt } from './land'
import { extend } from './materials'
import { paint } from './shapes'

/** Gulls gliding in circles over the edge of the cliff; now and then they beat their wings. */
export function createGulls(count: number): InstancedMesh {
  const sketch = new Sketch()
  const up = new Vector3(0, 1, 0)
  const white = paint('#fffaf0')
  const at = (x: number, y: number, z: number, color = white) =>
    sketch.point(new Vector3(x, y, z), up, color)
  const [nose, tail] = [at(0, 0.02, -0.36), at(0, 0.02, 0.4)]
  const [left, right] = [at(-0.09, 0, -0.02), at(0.09, 0, -0.02)]
  sketch.face(nose, left, right)
  sketch.face(left, tail, right)
  for (const side of [-1, 1]) {
    const grey = paint('#b9bcc0')
    const a = at(side * 0.05, 0.03, -0.14)
    const b = at(side * 0.05, 0.03, 0.12)
    const c = at(side * 0.5, 0.1, -0.2, grey)
    const d = at(side * 0.5, 0.1, 0.04, grey)
    const e = at(side * 1.05, 0.02, 0.12, paint('#4a4644'))
    sketch.face(a, c, b)
    sketch.face(b, c, d)
    sketch.face(c, e, d)
  }
  const material = extend(
    new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }),
    'coast-gulls',
    { uTime: shared.uTime },
    {
      common: '#include <common>\nuniform float uTime;',
      project_vertex: /* glsl */ `
        vec4 mvPosition = vec4(transformed, 1.0);
        vec3 root = instanceMatrix[3].xyz;
        float ring = instanceMatrix[0].x;
        float turn = uTime * 7.0 / ring + root.z;
        float beat = smoothstep(0.55, 0.8, sin(uTime * 0.7 + root.z * 0.37));
        vec3 bird = position * 1.25;
        bird.y += abs(bird.x) * (0.12 + beat * 0.55 * sin(uTime * 10.0 + root.x));
        // Leaning into the turn, looking along the circle
        bird.y += bird.x * 0.35;
        vec2 ahead = vec2(cos(turn), sin(turn));
        vec3 place = root + vec3(ahead.y * ring, sin(uTime * 0.4 + root.x) * 1.5, -ahead.x * ring);
        place += vec3(-ahead.y, 0.0, ahead.x) * bird.x + vec3(0.0, bird.y, 0.0)
          - vec3(ahead.x, 0.0, ahead.y) * bird.z;
        mvPosition = modelViewMatrix * vec4(place, 1.0);
        gl_Position = projectionMatrix * mvPosition;`,
    },
    {},
  )
  const mesh = new InstancedMesh(sketch.geometry(), material, count)
  const chance = random(77)
  const matrix = new Matrix4()
  for (let i = 0; i < count; i++) {
    const s = 60 + (i / count) * 1480 + between(chance, -25, 25)
    // The matrix only carries the size of the circle and its centre
    matrix.makeScale(between(chance, 9, 26), 1, 1)
    matrix.setPosition(spotAt(s, between(chance, -75, -22), between(chance, 17, 33)))
    mesh.setMatrixAt(i, matrix)
  }
  mesh.frustumCulled = false
  return mesh
}
