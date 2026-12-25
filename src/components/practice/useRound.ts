import { computed, ref, shallowRef } from 'vue'

/**
 * One round through a list of exercises: where you are, what you got right and what to retry.
 * The first answer to an item counts, so trying again after a miss doesn't change the score.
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

  function previous() {
    if (index.value > 0) index.value--
  }

  function restart(again: readonly T[]) {
    queue.value = [...again]
    index.value = 0
    outcomes.value = new Map()
  }

  return { index, total, item, isLast, score, missed, answer, next, previous, restart }
}
