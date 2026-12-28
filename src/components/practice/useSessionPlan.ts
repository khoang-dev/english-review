import { computed } from 'vue'
import { getExercises } from '@/data/exercises'
import { lessons } from '@/data/lessons'
import { getVocabExercises, vocabulary } from '@/data/vocabulary'
import { useProgress } from '@/composables/useProgress'
import { todayKey } from '@/utils/date'
import { interleave, planSession } from '@/utils/session'
import type { DatedExercise } from '@/utils/session'
import type { Exercise, ExerciseSet } from '@/types/exercise'
import { availableModes } from './modes'

/** Today's session out of every lesson and word up to today. */
export function useSessionPlan() {
  const { state } = useProgress()

  const all = computed<DatedExercise[]>(() => {
    const today = todayKey()
    const dated = (date: string, set: ExerciseSet) =>
      availableModes(set).flatMap(({ tab }) =>
        set[tab].map((exercise: Exercise) => ({ exercise, date })),
      )
    return [
      ...lessons.flatMap((lesson) => dated(lesson.date, getExercises(lesson))),
      ...vocabulary.flatMap((day) => dated(day.date, getVocabExercises(day))),
    ].filter(({ date }) => date <= today)
  })

  const plan = computed(() => planSession(all.value, state.items, todayKey()))

  /** The exercises of a new session, in the order to do them. */
  function start(): Exercise[] {
    return interleave([...plan.value.due, ...plan.value.fresh])
  }

  return { all, plan, start }
}
