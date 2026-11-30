export interface Segment {
  text: string
  mark: boolean
}

/** Split `text` into plain and marked segments (first match of each phrase, no overlaps). */
export function splitPhrases(text: string, phrases: string[]): Segment[] {
  const ranges = phrases
    .map((phrase) => ({ start: phrase ? text.indexOf(phrase) : -1, length: phrase.length }))
    .filter((r) => r.start !== -1)
    .sort((a, b) => a.start - b.start)

  const result: Segment[] = []
  let cursor = 0
  for (const { start, length } of ranges) {
    if (start < cursor) continue
    if (start > cursor) result.push({ text: text.slice(cursor, start), mark: false })
    result.push({ text: text.slice(start, start + length), mark: true })
    cursor = start + length
  }
  if (cursor < text.length) result.push({ text: text.slice(cursor), mark: false })
  return result
}

/** Lower-case, unify apostrophes, drop punctuation and extra spaces — for comparing answers. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9' ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length
}

/** Fisher–Yates shuffle into a new array. */
export function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j]!, result[i]!]
  }
  return result
}

export interface WordCheck {
  word: string
  /** Typed correctly (in order). */
  ok: boolean
}

/**
 * Words of `expected` marked as typed or missed, comparing normalised words in order (longest
 * common subsequence), plus how many typed words weren't in `expected`.
 */
export function compareWords(
  expected: string,
  typed: string,
): { words: WordCheck[]; extra: number } {
  const want = expected.split(/\s+/).filter(Boolean)
  const wantNorm = want.map(normalize)
  const got = normalize(typed).split(' ').filter(Boolean)
  // lcs[i][j]: longest common run of wantNorm[i..] and got[j..]
  const lcs = Array.from({ length: want.length + 1 }, () =>
    new Array<number>(got.length + 1).fill(0),
  )
  for (let i = want.length - 1; i >= 0; i--)
    for (let j = got.length - 1; j >= 0; j--)
      lcs[i]![j] =
        wantNorm[i] === got[j]
          ? lcs[i + 1]![j + 1]! + 1
          : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!)
  const words: WordCheck[] = []
  let i = 0
  let j = 0
  while (i < want.length) {
    if (j < got.length && wantNorm[i] === got[j]) {
      words.push({ word: want[i]!, ok: true })
      i++
      j++
    } else if (j < got.length && lcs[i]![j + 1]! >= lcs[i + 1]![j]!) {
      j++
    } else {
      // An empty normalised word (e.g. a lone dash) needs no typing
      words.push({ word: want[i]!, ok: !wantNorm[i] })
      i++
    }
  }
  return { words, extra: got.length - lcs[0]![0]! }
}
