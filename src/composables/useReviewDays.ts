import { computed } from 'vue'
import { getLessonsByDate, lessons } from '@/data/lessons'
import { getVocabExercises, getVocabularyByDate, vocabulary } from '@/data/vocabulary'
import { getExercises, mergeExercises } from '@/data/exercises'
import { useProgress } from '@/composables/useProgress'
import type { ExerciseSet } from '@/types/exercise'

/**
 * Where you are in the daily review: for each day that has a lesson or words, how many of its
 * exercises you have practised and whether you marked the day as studied.
 */

export type ReviewStatus = 'done' | 'started' | 'new'

export interface ReviewDayInfo {
  date: string
  status: ReviewStatus
  /** Exercises of the day practised at least once. */
  practised: number
  total: number
  /** Everything there is to practise that day. */
  exercises: ExerciseSet
  /** Day key the day was marked as studied on. */
  doneOn?: string
}

function dayExercises(date: string): ExerciseSet {
  const vocab = getVocabularyByDate(date)
  return mergeExercises([
    ...getLessonsByDate(date).map(getExercises),
    ...(vocab ? [getVocabExercises(vocab)] : []),
  ])
}

function ids(set: ExerciseSet): string[] {
  return [
    ...set.flashcards,
    ...set.quiz,
    ...set.blanks,
    ...set.rewrite,
    ...set.dictation,
    ...set.speaking,
  ].map((exercise) => exercise.id)
}

export function useReviewDays() {
  const { state, reviewedDays } = useProgress()

  // Exercises (and their ids) per review day; rebuilt only when lessons / words change
  const dayContent = computed(() => {
    const dates = [...new Set([...lessons.map((l) => l.date), ...vocabulary.map((d) => d.date)])]
    return new Map(
      dates.sort().map((date) => {
        const exercises = dayExercises(date)
        return [date, { exercises, dayIds: ids(exercises) }]
      }),
    )
  })

  /** Every review day, oldest first. */
  const days = computed<ReviewDayInfo[]>(() =>
    [...dayContent.value].map(([date, { exercises, dayIds }]) => {
      const practised = dayIds.filter((id) => state.items[id]).length
      const doneOn = reviewedDays.value.get(date)
      const status: ReviewStatus = doneOn ? 'done' : practised ? 'started' : 'new'
      return {
        date,
        status,
        practised,
        total: dayIds.length,
        exercises,
        ...(doneOn ? { doneOn } : {}),
      }
    }),
  )

  const byDate = computed(() => new Map(days.value.map((day) => [day.date, day])))

  return { days, byDate }
}
