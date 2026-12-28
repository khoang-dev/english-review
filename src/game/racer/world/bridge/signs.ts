import { Mesh, MeshBasicMaterial, PlaneGeometry } from 'three'
import type { BufferGeometry, MeshStandardMaterial } from 'three'
import { pointAt } from '../../track'
import { both, box, dressed, joined, lay } from './build'
import type { Glows } from './glow'
import { createSign, SIGN_FONT } from './textures'

/** Lit signs, and the emergency exits of the tunnel. */

/** A sign that shines by itself; `power` above 1 blooms. */
export function litSign(
  geometry: BufferGeometry,
  size: [width: number, height: number],
  power: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): Mesh {
  const material = new MeshBasicMaterial({ map: createSign(...size, draw) })
  material.color.setScalar(power)
  return new Mesh(geometry, material)
}

/** Letters as wide as fit, in the middle of `width`. */
export function write(
  ctx: CanvasRenderingContext2D,
  text: string,
  [x, y]: [number, number],
  size: number,
  width: number,
  color: string,
) {
  ctx.font = `800 ${size}px ${SIGN_FONT}`
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y, width)
}

/** The running man, `size` pixels high. */
function runner(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 100, size / 100)
  ctx.strokeStyle = ctx.fillStyle = '#ffffff'
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.arc(12, -40, 9, 0, 7)
  ctx.fill()
  const limb = (width: number, ...points: number[]) => {
    ctx.lineWidth = width
    ctx.beginPath()
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!)
    ctx.stroke()
  }
  limb(15, 5, -22, -4, 6)
  limb(9, 6, -24, 24, -12, 34, -20)
  limb(9, 3, -24, -18, -20, -26, -4)
  limb(10, -3, 8, 16, 18, 10, 42)
  limb(10, -5, 8, -14, 28, -38, 30)
  ctx.restore()
}

const EXITS = [
  { s: 1662, side: 1 },
  { s: 1716, side: -1 },
  { s: 1786, side: 1 },
  { s: 1842, side: -1 },
  { s: 1894, side: 1 },
  { s: 1950, side: -1 },
] as const

export function createExitSigns(matter: MeshStandardMaterial, glows: Glows): Mesh[] {
  const frames: BufferGeometry[] = []
  const panels: BufferGeometry[] = []
  const doors: BufferGeometry[] = []
  for (const { s, side } of EXITS) {
    const x = side * 8.62
    const green = { color: '#1fd07c', rough: 0.4, glow: 1.5 }
    frames.push(
      ...[
        dressed(box(0.14, 2.75, 0.14, x, 0.2, -0.85), green),
        dressed(box(0.14, 2.75, 0.14, x, 0.2, 0.85), green),
        dressed(box(0.14, 0.14, 1.84, x, 2.9), green),
        dressed(box(0.1, 0.16, 1.1, x - side * 0.02, 3.18), { color: '#e6fff0', glow: 2.4 }),
        // A box that stands out into the tunnel, for the sign
        dressed(box(1.3, 0.72, 0.16, side * 8, 3.42), { color: '#26282b', rough: 0.5 }),
        dressed(box(0.4, 0.5, 0.5, side * 8.5, 1.3, 2.2), {
          color: '#f07a1a',
          rough: 0.4,
          glow: 0.7,
        }),
      ].map((part) => lay(part, s)),
    )
    panels.push(lay(new PlaneGeometry(1.2, 0.62).translate(side * 8, 3.78, 0.09), s))
    doors.push(
      lay(
        new PlaneGeometry(1.56, 2.7).rotateY((-side * Math.PI) / 2).translate(side * 8.66, 1.55, 0),
        s,
      ),
    )
    glows.add(pointAt(s - 0.4, side * 8, 3.78), {
      color: '#25e08a',
      strength: 0.55,
      size: 2,
      always: true,
    })
  }
  const sign = litSign(joined(panels), [256, 132], 2.1, (ctx) => {
    ctx.fillStyle = '#04a35c'
    ctx.fillRect(0, 0, 256, 132)
    ctx.strokeStyle = '#d9ffe9'
    ctx.lineWidth = 6
    ctx.strokeRect(7, 7, 242, 118)
    runner(ctx, 76, 70, 92)
    write(ctx, 'EXIT', [178, 70], 50, 118, '#ffffff')
  })
  const door = litSign(joined(doors), [128, 222], 0.55, (ctx) => {
    ctx.fillStyle = '#0c7a4c'
    ctx.fillRect(0, 0, 128, 222)
    ctx.fillStyle = '#0a6942'
    ctx.fillRect(10, 10, 108, 202)
    ctx.fillStyle = '#dff5e9'
    ctx.fillRect(18, 112, 92, 9)
    ctx.fillStyle = '#ffd9a0'
    ctx.fillRect(38, 26, 52, 44)
    runner(ctx, 64, 170, 62)
  })
  return [new Mesh(joined(frames), matter), sign, door]
}

/** A flat sign over the road that looks towards the player. */
export function board(width: number, height: number, x: number, y: number, s: number, z = 0) {
  return lay(new PlaneGeometry(width, height).translate(x, y, z), s, true)
}

/** Two of the same, left and right. */
export const twins = (geometry: BufferGeometry) => joined(both(geometry))
