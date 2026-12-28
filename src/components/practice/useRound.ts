import { computed, ref, shallowRef } from 'vue'
import { useSessionStep } from './useSession'

/**
 * One round through a list of exercises: where you are, what you got right and what to retry.
 * The first answer to an item counts, so trying again after a miss doesn't change the score.
 * Inside a session (useSession.ts) `items` is its current exercise and the session keeps count.
 */
export function useRound<T extends object>(items: readonly T[]) {
  const queue = shallowRef<T[]>([...items])
  const index = ref(0)
  const outcomes = shallowRef(new Map<T, boolean>())

  const total = computed(() => queue.value.length)
  /** The current item; undefined once the round is finished. */
  const item = computed<T | undefined>(() => queue.value[index.value])
  const isLast = computed(() => index.value === total.value - 1)
  const score = computed(() => queue.value.filter((i) => outcomes.value.get(i)).length)
  /** Wrong, revealed or skipped. */
  const missed = computed(() => queue.value.filter((i) => !outcomes.value.get(i)))

  function answer(right: boolean, overwrite = false) {
    if (!item.value || (outcomes.value.has(item.value) && !overwrite)) return
    outcomes.value = new Map(outcomes.value).set(item.value, right)
  }

  function next() {
    index.value++
  }

  /** Go on without answering. */
  const skip = next

  function previous() {
    if (index.value > 0) index.value--
  }

  function restart(again: readonly T[]) {
    queue.value = [...again]
    index.value = 0
    outcomes.value = new Map()
  }

  const canGoBack = computed(() => index.value > 0)

  const round = {
    index,
    total,
    item,
    isLast,
    score,
    missed,
    canGoBack,
    answer,
    next,
    skip,
    previous,
    restart,
  }
  const session = useSessionStep()
  return session ? { ...round, ...session, canGoBack: computed(() => false) } : round
}
