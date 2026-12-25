import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
} from 'three'
import { GlowPoints, glowUniforms } from './glow'

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
`

export interface Sky {
  group: Group
  /** Strength of the northern lights, 0–1. */
  aurora: { value: number }
  moon: Group
}

/** Night sky: gradient, stars, northern lights and the moon. */
export function createSky(): Sky {
  const group = new Group()

  const dome = new Mesh(
    new SphereGeometry(190, 32, 20),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vDirection;
        void main() {
          vDirection = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vDirection;
        void main() {
          float h = vDirection.y;
          vec3 low = vec3(0.27, 0.22, 0.46);
          vec3 middle = vec3(0.055, 0.085, 0.29);
          vec3 high = vec3(0.008, 0.017, 0.08);
          vec3 color = mix(low, middle, smoothstep(-0.02, 0.17, h));
          color = mix(color, high, smoothstep(0.15, 0.5, h));
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }
      `,
    }),
  )
  dome.renderOrder = -3
  group.add(dome)

  const stars = new GlowPoints(320, { twinkle: 1 })
  for (let i = 0; i < stars.count; i++) {
    const angle = (Math.random() - 0.5) * 2.6
    const height = 6 + Math.random() ** 0.8 * 95
    stars.set(i, {
      position: [Math.sin(angle) * 150, height, -Math.cos(angle) * 150],
      color: ['#ffffff', '#cfe0ff', '#ffe9c2'][i % 3]!,
      size: 0.7 + Math.random() ** 4 * 2.6,
      on: 0.5 + Math.random() * 0.6,
    })
  }
  stars.points.renderOrder = -2
  group.add(stars.points)

  const aurora = { value: 0.35 }
  const curtain = new Mesh(
    new PlaneGeometry(260, 70),
    new ShaderMaterial({
      uniforms: { uTime: glowUniforms.uTime, uStrength: aurora },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uStrength;
        varying vec2 vUv;
        ${NOISE}
        vec3 band(float seed, float height, vec3 low, vec3 high) {
          float wave = noise(vec2(vUv.x * 7.0 + seed + uTime * 0.05, uTime * 0.06 + seed));
          float base = height + (wave - 0.5) * 0.34;
          float up = vUv.y - base;
          float rays = 0.45 + 0.55 * noise(vec2(vUv.x * 90.0 + wave * 9.0, uTime * 0.22 + seed));
          float light = smoothstep(0.0, 0.13, up) * exp(-up * 5.5) * rays;
          return mix(low, high, clamp(up * 3.2, 0.0, 1.0)) * light;
        }
        void main() {
          vec3 color = band(0.0, 0.3, vec3(0.1, 0.95, 0.5), vec3(0.45, 0.2, 0.8));
          color += 0.7 * band(5.3, 0.46, vec3(0.1, 0.8, 0.5), vec3(0.8, 0.25, 0.7));
          float edge = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
          gl_FragColor = vec4(color * edge * smoothstep(1.0, 0.75, vUv.y) * uStrength, 1.0);
          #include <colorspace_fragment>
        }
      `,
    }),
  )
  curtain.position.set(0, 42, -135)
  curtain.renderOrder = -2
  group.add(curtain)

  const moon = new Group()
  const disc = new Mesh(
    new PlaneGeometry(13, 13),
    new MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      map: paintMoon(),
    }),
  )
  disc.renderOrder = -1
  const halo = new GlowPoints(1)
  halo.set(0, { position: [0, 0, -1], color: '#8fb0ff', size: 34, on: 0.5 })
  halo.points.renderOrder = -2
  moon.add(halo.points, disc)
  group.add(moon)

  return { group, aurora, moon }
}

function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function paintMoon() {
  return canvasTexture(256, 256, (ctx) => {
    const light = ctx.createRadialGradient(105, 100, 10, 128, 128, 118)
    light.addColorStop(0, '#fffdf2')
    light.addColorStop(0.75, '#f3ead0')
    light.addColorStop(1, '#d9cfc4')
    ctx.fillStyle = light
    ctx.beginPath()
    ctx.arc(128, 128, 118, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(176,164,160,0.28)'
    for (const [x, y, r] of [
      [90, 84, 22],
      [158, 104, 15],
      [122, 160, 27],
      [184, 158, 12],
      [70, 140, 11],
      [150, 60, 9],
    ] as const) {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

/** Falling snow in a box around the tree; all movement happens on the graphics card. */
export function createSnowfall(count: number): Points {
  const geometry = new BufferGeometry()
  const position = new Float32Array(count * 3)
  const seed = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    position[i * 3] = (Math.random() - 0.5) * 46
    position[i * 3 + 1] = Math.random() * 24
    position[i * 3 + 2] = -18 + Math.random() * 44
    seed[i] = Math.random()
  }
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('aSeed', new BufferAttribute(seed, 1))
  const snow = new Points(
    geometry,
    new ShaderMaterial({
      uniforms: { ...glowUniforms },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime;
        uniform float uScale;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.y = mod(p.y - uTime * (0.7 + aSeed * 0.9), 24.0);
          p.x += sin(uTime * 0.5 + aSeed * 40.0) * 0.8;
          p.z += cos(uTime * 0.4 + aSeed * 60.0) * 0.6;
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = clamp((0.09 + aSeed * 0.13) * uScale / -view.z, 1.5, 26.0);
          vAlpha = (0.45 + aSeed * 0.5) * smoothstep(0.0, 1.5, p.y);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(0.93, 0.96, 1.0, smoothstep(1.0, 0.25, d) * vAlpha);
        }
      `,
    }),
  )
  snow.frustumCulled = false
  return snow
}

/** Santa's sleigh with four reindeer, flying to the right, as a golden cut-out. */
export function createSleigh(): Mesh {
  const texture = canvasTexture(1024, 256, (ctx) => {
    ctx.fillStyle = ctx.strokeStyle = '#ffe3a6'
    ctx.lineCap = ctx.lineJoin = 'round'
    const stroke = (width: number, points: readonly (readonly [number, number])[]) => {
      ctx.lineWidth = width
      ctx.beginPath()
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.stroke()
    }
    const ellipse = (x: number, y: number, rx: number, ry: number, turn = 0) => {
      ctx.beginPath()
      ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2)
      ctx.fill()
    }

    const deer = (x: number, y: number, kick: number) => {
      ellipse(x, y, 36, 15, -0.12)
      // Neck, head, ear
      stroke(13, [
        [x + 28, y - 6],
        [x + 46, y - 34],
      ])
      ellipse(x + 55, y - 39, 15, 8, 0.25)
      stroke(4, [
        [x + 44, y - 42],
        [x + 34, y - 48],
      ])
      // Antlers
      stroke(4, [
        [x + 49, y - 45],
        [x + 44, y - 64],
        [x + 34, y - 78],
      ])
      stroke(3.5, [
        [x + 44, y - 62],
        [x + 56, y - 78],
      ])
      stroke(3.5, [
        [x + 40, y - 70],
        [x + 28, y - 68],
      ])
      // Galloping legs and tail
      stroke(6, [
        [x + 26, y + 6],
        [x + 50 + kick, y + 16],
        [x + 62 + kick, y + 32],
      ])
      stroke(6, [
        [x + 20, y + 8],
        [x + 34 - kick, y + 28],
        [x + 50 - kick, y + 40],
      ])
      stroke(6, [
        [x - 26, y + 6],
        [x - 42 - kick, y + 24],
        [x - 62 - kick, y + 30],
      ])
      stroke(6, [
        [x - 20, y + 8],
        [x - 26 + kick, y + 30],
        [x - 44 + kick, y + 42],
      ])
      stroke(6, [
        [x - 34, y - 4],
        [x - 44, y - 12],
      ])
    }
    const at = [
      [420, 142, 4],
      [560, 128, -5],
      [700, 114, 5],
      [840, 98, -3],
    ] as const
    // Reins behind the deer
    stroke(2.5, [[196, 128], ...at.map(([x, y]) => [x + 30, y - 12] as const)])
    for (const [x, y, kick] of at) deer(x, y, kick)

    // Sleigh body with its curled front, and runners
    ctx.beginPath()
    ctx.moveTo(40, 96)
    ctx.quadraticCurveTo(44, 186, 100, 190)
    ctx.lineTo(214, 190)
    ctx.quadraticCurveTo(268, 184, 262, 134)
    ctx.quadraticCurveTo(240, 168, 196, 154)
    ctx.quadraticCurveTo(110, 156, 84, 92)
    ctx.closePath()
    ctx.fill()
    stroke(6, [
      [96, 190],
      [90, 212],
    ])
    stroke(6, [
      [206, 190],
      [212, 212],
    ])
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.moveTo(40, 208)
    ctx.quadraticCurveTo(60, 214, 90, 214)
    ctx.lineTo(236, 214)
    ctx.quadraticCurveTo(278, 210, 276, 182)
    ctx.stroke()
    // Sack, Santa and his hat
    ellipse(100, 104, 42, 46)
    ellipse(94, 60, 13, 12)
    ellipse(168, 126, 31, 36)
    ellipse(174, 82, 19, 19)
    ctx.beginPath()
    ctx.moveTo(156, 72)
    ctx.quadraticCurveTo(164, 38, 134, 34)
    ctx.quadraticCurveTo(178, 26, 194, 70)
    ctx.closePath()
    ctx.fill()
    ellipse(132, 36, 8, 8)
    stroke(13, [
      [178, 112],
      [208, 124],
    ])
  })
  const sleigh = new Mesh(
    new PlaneGeometry(14, 3.5),
    new MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      fog: false,
      toneMapped: false,
    }),
  )
  sleigh.visible = false
  return sleigh
}
