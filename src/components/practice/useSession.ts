import { computed, inject, provide, ref, shallowRef } from 'vue'
import type { ComputedRef, InjectionKey, Ref } from 'vue'
import type { Exercise } from '@/types/exercise'

/** What useRound needs from the session an exercise is part of. */
export interface SessionStep {
  index: Ref<number>
  total: ComputedRef<number>
  score: ComputedRef<number>
  isLast: ComputedRef<boolean>
  answer: (right: boolean, overwrite?: boolean) => void
  next: () => void
  skip: () => void
}

const key: InjectionKey<SessionStep> = Symbol('practice session')

/** The session around this exercise, if it isn't practised on its own. */
export function useSessionStep(): SessionStep | null {
  return inject(key, null)
}

/** How many other exercises come before a missed one returns. */
const GAP = 4
/** Times one exercise is shown at most, so a hard one can't hold up the session. */
const MAX_SHOWN = 3

/**
 * A mixed session: one exercise after another, whatever its kind. One you miss comes back a few
 * exercises later until you get it right. The score counts first tries only.
 */
export function useSession(exercises: Exercise[]) {
  const queue = shallowRef([...exercises])
  const index = ref(0)
  const firstTry = shallowRef(new Map<string, boolean>())
  const shown = new Map<string, number>()
  /** How the current showing went; undefined until answered. */
  const outcome = ref<boolean>()

  const current = computed<Exercise | undefined>(() => queue.value[index.value])
  const isRepeat = computed(
    () => queue.value.findIndex((e) => e.id === current.value?.id) < index.value,
  )
  const total = computed(() => queue.value.length)
  const score = computed(() => [...firstTry.value.values()].filter(Boolean).length)

  function comesBack(): boolean {
    return (
      !!current.value &&
      outcome.value !== true &&
      (shown.get(current.value.id) ?? 0) + 1 < MAX_SHOWN
    )
  }
  const isLast = computed(() => index.value === total.value - 1 && !comesBack())

  function answer(right: boolean, overwrite = false) {
    if (!current.value || (outcome.value !== undefined && !overwrite)) return
    outcome.value = right
    if (!isRepeat.value) firstTry.value = new Map(firstTry.value).set(current.value.id, right)
  }

  function advance() {
    outcome.value = undefined
    index.value++
  }

  /** Go on; a wrong or revealed exercise is put back into the queue. */
  function next() {
    const exercise = current.value
    if (!exercise) return
    if (comesBack()) {
      const at = Math.min(index.value + 1 + GAP, queue.value.length)
      queue.value = [...queue.value.slice(0, at), exercise, ...queue.value.slice(at)]
    }
    shown.set(exercise.id, (shown.get(exercise.id) ?? 0) + 1)
    advance()
  }

  provide(key, { index, total, score, isLast, answer, next, skip: advance })

  return { current, index, isRepeat, score, firstTry }
}
