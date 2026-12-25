import { ref, watch } from 'vue'
import type { Ref } from 'vue'

/** A choice (open tab, display mode…) remembered on this device. */
export function useSavedChoice<T extends string>(key: string, values: readonly T[], fallback: T) {
  const choice = ref(read()) as Ref<T>

  function read(): T {
    try {
      const saved = localStorage.getItem(key)
      return values.find((value) => value === saved) ?? fallback
    } catch {
      return fallback
    }
  }

  watch(choice, (value) => {
    try {
      localStorage.setItem(key, value)
    } catch {
      // Storage unavailable: the choice just isn't remembered
    }
  })

  return choice
}
