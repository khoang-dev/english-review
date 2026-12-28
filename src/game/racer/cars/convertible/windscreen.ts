import { MathUtils, Vector3 } from 'three'
import { softBox } from '../../kit/geometry'
import type { Body } from './body'
import type { Materials } from './materials'
import { bar, panel, vec } from './shapes'
import type { Parts } from './shapes'
import { oval, sweep } from './surface'
import type { Station } from './surface'

/** The raked windscreen in its chrome frame, with a small fixed window behind each pillar. */
export function buildWindscreen(parts: Parts, { hull }: Body, { chrome, glass, gloss }: Materials) {
  const base = (t: number) => {
    const z = -0.51 + 0.255 * t * t
    return vec(0.662 * t, hull.top(z, Math.max(1e-4, Math.abs(0.662 * t))).at.y + 0.006, z)
  }
  const head = (t: number) => vec(0.565 * t, 1.166 - 0.028 * t * t, -0.165 + 0.125 * t * t)
  const at = (t: number, s: number): Vector3 => {
    const point = base(t).lerp(head(t), s)
    // Bent glass bulges forwards and up a little
    const bulge = 0.02 * 4 * s * (1 - s)
    return point.add(vec(0, bulge * 0.7, -bulge))
  }

  // Once around the frame, with round upper corners
  const outline: [t: number, s: number][] = []
  for (let i = 0; i <= 20; i++) outline.push([MathUtils.lerp(-1, 1, i / 20), 0])
  for (let i = 1; i <= 5; i++) outline.push([1, (i / 6) * 0.93])
  for (let i = 1; i <= 4; i++) {
    const angle = (i / 4) * (Math.PI / 2)
    outline.push([0.93 + 0.07 * Math.cos(angle), 0.87 + 0.13 * Math.sin(angle)])
  }
  for (let i = 1; i < 16; i++) outline.push([MathUtils.lerp(0.93, -0.93, i / 16), 1])
  for (let i = 4; i >= 1; i--) {
    const angle = (i / 4) * (Math.PI / 2)
    outline.push([-0.93 - 0.07 * Math.cos(angle), 0.87 + 0.13 * Math.sin(angle)])
  }
  for (let i = 5; i >= 1; i--) outline.push([-1, (i / 6) * 0.93])
  const line = outline.map(([t, s]) => at(t, s))
  const count = line.length
  const frame = line.map((point, i): Station => {
    const [t, s] = outline[i]!
    const across = at(t + 0.01, s).sub(at(t - 0.01, s))
    const upwards = at(t, s + 0.01).sub(at(t, s - 0.01))
    const up = across.cross(upwards).normalize()
    if (up.z > 0) up.negate()
    const onwards = new Vector3().subVectors(line[(i + 1) % count]!, line[(i + count - 1) % count]!)
    return { at: point, side: onwards.cross(up).normalize(), up }
  })
  parts.add(chrome, sweep(frame, oval(0.021, 0.024, 6), { closed: true, loop: true }))
  const panes = Array.from({ length: 6 }, (_, j) =>
    Array.from({ length: 21 }, (_, i) => {
      const s = (j / 5) * 0.985
      const narrow = s > 0.87 ? 1 - 0.05 * ((s - 0.87) / 0.13) ** 2 : 1
      return at(MathUtils.lerp(-1, 1, i / 20) * narrow, s)
    }),
  )
  parts.add(glass, panel(panes, vec(0, 1, -3)))

  // Quarter windows
  const low = at(1, 0.03)
  const high = at(1, 0.9)
  const rear = hull.top(0.075, 0.676).at.add(vec(0, 0.012, 0))
  const peak = high.clone().add(vec(0.006, 0.004, 0.045))
  const strut = (points: Vector3[], width: number) =>
    bar(
      points.map((point) => [point.x, point.y, point.z] as const),
      width,
      width,
      { steps: (points.length - 1) * 3, sides: 6, reference: vec(1, 0.2, 0) },
    )
  parts.both(
    chrome,
    strut([low, low.clone().lerp(rear, 0.5), rear], 0.012),
    strut([rear, rear.clone().lerp(peak, 0.5), peak, high], 0.013),
  )
  parts.both(
    glass,
    panel(
      [
        [low, rear],
        [low.clone().lerp(high, 0.5), rear.clone().lerp(peak, 0.5)],
        [high, peak],
      ],
      vec(3, 1, 0),
    ),
  )

  // Mirror under the header, and two wipers
  const stem = at(0, 0.96)
  parts.add(
    chrome,
    softBox(0.17, 0.046, 0.022, 0.011, 2)
      .rotateX(-0.12)
      .translate(stem.x, stem.y - 0.05, stem.z + 0.045),
    bar(
      [
        [0, stem.y, stem.z],
        [0, stem.y - 0.04, stem.z + 0.035],
      ],
      0.009,
      0.009,
      { steps: 1, sides: 6 },
    ),
  )
  parts.add(
    chrome,
    softBox(0.158, 0.036, 0.004, 0.002, 1)
      .rotateX(-0.12)
      .translate(stem.x, stem.y - 0.0512, stem.z + 0.0555),
  )
  for (const t of [-0.08, 0.5]) {
    const lift = vec(0, 0.012, -0.014)
    const [from, to, end] = [at(t, 0.02), at(t - 0.33, 0.13), at(t - 0.62, 0.2)].map((p) =>
      p.add(lift),
    ) as [Vector3, Vector3, Vector3]
    parts.add(
      chrome,
      bar(
        [from, to].map((p) => [p.x, p.y, p.z] as const),
        0.008,
        0.006,
        { steps: 2, sides: 5 },
      ),
    )
    parts.add(
      gloss,
      bar(
        [at(t - 0.04, 0.09).add(lift), to, end].map((p) => [p.x, p.y, p.z] as const),
        0.007,
        0.01,
        { steps: 6, sides: 5 },
      ),
    )
  }
}
