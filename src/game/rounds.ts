import type { VocabDay, VocabWord } from '@/types/vocabulary'
import { shuffle } from '@/utils/text'

/** One question of a game: a Vietnamese meaning and three English words, one per lane. */
export interface GameRound {
  /** Progress id of the word (the same as its vocabulary quiz question, so results are shared). */
  id: string
  word: VocabWord
  options: string[]
  /** Index of the right word in `options`. */
  answer: number
}

export const LANES = 3

interface Entry {
  id: string
  word: VocabWord
}

function allWords(days: VocabDay[]): Entry[] {
  const seen = new Set<string>()
  return days.flatMap((day) =>
    day.words.flatMap((word) => {
      const key = word.word.toLowerCase()
      if (seen.has(key)) return []
      seen.add(key)
      // Days with fewer than 4 words have no quiz (see getVocabExercises)
      const kind = day.words.length < 4 ? 'card' : 'quiz'
      return [{ id: `vocab:${day.date}:${kind}:${word.word}`, word }]
    }),
  )
}

/**
 * Words for one game: due for review first, then not known yet, then the rest. Wrong options are
 * preferably the same part of speech, so the answer can't be guessed from the word type.
 */
export function buildRounds(
  days: VocabDay[],
  progress: { isDue: (id: string) => boolean; needsReview: (id: string) => boolean },
  count: number,
  /** Leaves out words the game can't use. */
  accept: (word: VocabWord) => boolean = () => true,
): GameRound[] {
  const pool = allWords(days).filter((entry) => accept(entry.word))
  if (pool.length < LANES) return []

  const priority = (id: string) => (progress.isDue(id) ? 0 : progress.needsReview(id) ? 1 : 2)
  const picked = shuffle(pool)
    .sort((a, b) => priority(a.id) - priority(b.id))
    .slice(0, count)

  return picked.map(({ id, word }) => {
    const others = shuffle(
      pool.map((entry) => entry.word).filter((other) => other.meaning !== word.meaning),
    ).sort((a, b) => Number(b.pos === word.pos) - Number(a.pos === word.pos))
    const options = shuffle([word, ...others.slice(0, LANES - 1)].map((w) => w.word))
    return { id, word, options, answer: options.indexOf(word.word) }
  })
}
