import { CatmullRomCurve3, TubeGeometry, Vector3 } from 'three'
import type { BufferGeometry } from 'three'

/**
 * Handwriting for neon signs, as strokes that a glass tube can follow. Small letters are 1 high
 * and stand on y = 0; each begins and ends at a height of 0.2, so that the letters join up.
 */

type Stroke = readonly (readonly [x: number, y: number])[]

const LETTERS: Record<string, { width: number; strokes: Stroke[] }> = {
  S: {
    width: 1.35,
    strokes: [
      [
        [1.3, 1.7],
        [1.02, 2.12],
        [0.5, 2.08],
        [0.28, 1.62],
        [0.66, 1.2],
        [1.08, 0.78],
        [1.02, 0.22],
        [0.5, -0.02],
        [0.02, 0.16],
        [-0.12, 0.56],
      ],
      [
        [0.8, 0.02],
        [1.1, 0.04],
        [1.35, 0.2],
      ],
    ],
  },
  R: {
    width: 1.6,
    strokes: [
      [
        [0.46, 2.02],
        [0.4, 1],
        [0.16, -0.02],
      ],
      [
        [-0.16, 1.5],
        [0.04, 2],
        [0.62, 2.16],
        [1.16, 1.86],
        [1, 1.34],
        [0.42, 1.08],
      ],
      [
        [0.42, 1.08],
        [0.76, 0.74],
        [1, 0.18],
        [1.28, 0.02],
        [1.6, 0.2],
      ],
    ],
  },
  a: {
    width: 1.25,
    strokes: [
      [
        [0, 0.2],
        [0.22, 0.44],
      ],
      [
        [0.88, 0.84],
        [0.58, 1],
        [0.27, 0.76],
        [0.21, 0.3],
        [0.42, 0],
        [0.72, 0.26],
        [0.92, 0.98],
      ],
      [
        [0.92, 0.98],
        [0.86, 0.36],
        [0.99, 0.02],
        [1.25, 0.2],
      ],
    ],
  },
  c: {
    width: 0.98,
    strokes: [
      [
        [0, 0.2],
        [0.22, 0.44],
      ],
      [
        [0.8, 0.78],
        [0.57, 1],
        [0.28, 0.78],
        [0.2, 0.34],
        [0.45, 0],
        [0.75, 0.04],
        [0.98, 0.2],
      ],
    ],
  },
  e: {
    width: 1,
    strokes: [
      [
        [0, 0.2],
        [0.32, 0.4],
        [0.64, 0.66],
        [0.6, 0.95],
        [0.38, 1],
        [0.2, 0.7],
        [0.22, 0.26],
        [0.48, 0],
        [0.78, 0.05],
        [1, 0.2],
      ],
    ],
  },
  n: {
    width: 1.28,
    strokes: [
      [
        [0, 0.2],
        [0.14, 0.72],
        [0.3, 0.97],
        [0.4, 0.78],
        [0.35, 0.38],
        [0.3, 0],
      ],
      [
        [0.3, 0],
        [0.44, 0.62],
        [0.74, 0.98],
        [0.94, 0.76],
        [0.9, 0.3],
        [1.02, 0.02],
        [1.28, 0.2],
      ],
    ],
  },
  r: {
    width: 1.05,
    strokes: [
      [
        [0, 0.2],
        [0.2, 0.72],
        [0.28, 1.12],
        [0.42, 0.9],
        [0.7, 0.94],
      ],
      [
        [0.7, 0.94],
        [0.64, 0.4],
        [0.78, 0.03],
        [1.05, 0.2],
      ],
    ],
  },
  s: {
    width: 1.05,
    strokes: [
      [
        [0, 0.2],
        [0.3, 0.62],
        [0.48, 1.08],
      ],
      [
        [0.48, 1.08],
        [0.52, 0.76],
        [0.78, 0.44],
        [0.72, 0.1],
        [0.44, 0],
        [0.18, 0.14],
      ],
      [
        [0.56, 0],
        [0.84, 0.05],
        [1.05, 0.2],
      ],
    ],
  },
  t: {
    width: 0.86,
    strokes: [
      [
        [0, 0.2],
        [0.25, 0.7],
        [0.42, 1.62],
      ],
      [
        [0.42, 1.62],
        [0.32, 0.72],
        [0.36, 0.16],
        [0.56, 0.01],
        [0.86, 0.2],
      ],
      [
        [0.02, 1.13],
        [0.76, 1.2],
      ],
    ],
  },
  u: {
    width: 1.3,
    strokes: [
      [
        [0, 0.2],
        [0.2, 0.6],
        [0.3, 1],
      ],
      [
        [0.3, 1],
        [0.24, 0.4],
        [0.42, 0.02],
        [0.72, 0.22],
        [0.95, 1],
      ],
      [
        [0.95, 1],
        [0.9, 0.36],
        [1.04, 0.02],
        [1.3, 0.2],
      ],
    ],
  },
}

const SPACE = 0.55
const SLANT = 0.2

/** The strokes of a text, written around x = 0, with small letters `size` metres high. */
export function write(text: string, size: number): Vector3[][] {
  const lines: Vector3[][] = []
  let x = 0
  for (const letter of text) {
    const shape = LETTERS[letter]
    for (const stroke of shape?.strokes ?? [])
      lines.push(stroke.map(([px, py]) => new Vector3((x + px + py * SLANT) * size, py * size, 0)))
    x += shape?.width ?? SPACE
  }
  for (const line of lines) for (const point of line) point.x -= (x * size) / 2
  return lines
}

/** Glass tubes along strokes. */
export const tubes = (lines: Vector3[][], radius: number, sides = 6): BufferGeometry[] =>
  lines.map((line) => {
    const curve = new CatmullRomCurve3(line, false, 'centripetal')
    return new TubeGeometry(curve, line.length * 4, radius, sides)
  })
