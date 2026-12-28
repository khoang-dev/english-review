import { computed, ref, shallowRef } from 'vue'
import { vocabulary } from '@/data/vocabulary'
import { useProgress } from '@/composables/useProgress'
import { speakable, useSpeech } from '@/composables/useSpeech'
import { buildRounds } from './rounds'
import type { GameRound } from './rounds'
import type { VocabWord } from '@/types/vocabulary'

export const MAX_HEARTS = 3

const SOUND_KEY = 'english-review:game:sound'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage unavailable: just not remembered
  }
}

export interface SessionOptions {
  /** Mistakes until the game is over; `Infinity` for a game that always goes to the end. */
  lives?: number
  /** Leaves out words the game can't use. */
  accept?: (word: VocabWord) => boolean
  /** Read aloud when a game begins. */
  greeting?: string
}

/**
 * What every vocabulary game shares: the words of one game, hearts, points, the best score and
 * sound. Answers are saved as practice of the word. `bestKey` is where the best score is kept.
 */
export function useGameSession(
  bestKey: string,
  wordCount: number,
  { lives = MAX_HEARTS, accept, greeting = 'Ready? Go!' }: SessionOptions = {},
) {
  const { record, isDueToday, needsReview } = useProgress()
  const { speak } = useSpeech()

  const rounds = shallowRef<GameRound[]>([])
  const index = ref(0)
  const hearts = ref(lives)
  const points = ref(0)
  const combo = ref(0)
  const right = ref(0)
  const missed = shallowRef<GameRound[]>([])
  const best = ref(Number(read(bestKey)) || 0)
  const newBest = ref(false)
  const sound = ref(read(SOUND_KEY) !== 'off')

  const round = computed(() => rounds.value[index.value])
  /** 0 at the first word, 1 at the last: games get harder with it. */
  const progress = computed(() =>
    rounds.value.length > 1 ? index.value / (rounds.value.length - 1) : 0,
  )

  function begin() {
    rounds.value = buildRounds(vocabulary, { isDue: isDueToday, needsReview }, wordCount, accept)
    index.value = 0
    hearts.value = lives
    points.value = combo.value = right.value = 0
    missed.value = []
    newBest.value = false
    // Phones only allow speech later on if it was first used in a tap
    if (sound.value) speak(greeting)
  }

  /** Count the current word as right or wrong and read it aloud. */
  function settle(correct: boolean) {
    const current = round.value
    if (!current) return
    record(current.id, correct)
    if (correct) {
      right.value++
      combo.value++
      // 10 a word, plus 5 for each right answer in a row before it (at most 20 extra)
      points.value += 10 + Math.min(4, combo.value - 1) * 5
    } else {
      combo.value = 0
      hearts.value--
      missed.value = [...missed.value, current]
    }
    if (sound.value) speak(speakable(current.word.word))
  }

  /** Go to the next word; false when the game is over (and the best score is saved). */
  function advance(): boolean {
    if (hearts.value && index.value + 1 < rounds.value.length) {
      index.value++
      return true
    }
    newBest.value = points.value > best.value
    if (newBest.value) {
      best.value = points.value
      write(bestKey, String(points.value))
    }
    return false
  }

  function toggleSound() {
    sound.value = !sound.value
    write(SOUND_KEY, sound.value ? 'on' : 'off')
    if (!sound.value && 'speechSynthesis' in window) window.speechSynthesis.cancel()
  }

  return {
    rounds,
    round,
    index,
    progress,
    hearts,
    points,
    combo,
    right,
    missed,
    best,
    newBest,
    sound,
    begin,
    settle,
    advance,
    toggleSound,
  }
}

/** The signs are drawn on a canvas, which doesn't wait for web fonts by itself. */
export async function loadSignFont() {
  await document.fonts?.load("800 64px 'Nunito Variable'", 'ab').catch(() => undefined)
}
