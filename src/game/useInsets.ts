import { nextTick, onBeforeUnmount, onMounted, watch } from 'vue'
import type { Ref, WatchSource } from 'vue'

/** Pixels of a scene covered by text and buttons, from each side. */
export interface Insets {
  top: number
  bottom: number
  left: number
  right: number
}

/**
 * Tells a 3D scene which part of it is covered, so it can show what matters in the open part.
 * Elements say which side they cover with `data-covers`; on wide screens `data-covers-wide` takes
 * over. Measured when the canvas changes size and after `sources` change.
 */
export function useInsets(
  canvas: Ref<HTMLCanvasElement | null>,
  sources: WatchSource[],
  changed: (insets: Insets) => void,
) {
  function measure() {
    if (!canvas.value) return
    const box = canvas.value.getBoundingClientRect()
    const wide = window.matchMedia('(min-width: 48rem)').matches
    const insets: Insets = { top: 0, bottom: 0, left: 0, right: 0 }
    for (const element of document.querySelectorAll<HTMLElement>('[data-covers]')) {
      const { top, bottom, left, right } = element.getBoundingClientRect()
      const side = (wide && element.dataset.coversWide) || element.dataset.covers
      if (side === 'top') insets.top = Math.max(insets.top, bottom - box.top)
      if (side === 'bottom') insets.bottom = Math.max(insets.bottom, box.bottom - top)
      if (side === 'left') insets.left = Math.max(insets.left, right - box.left)
      if (side === 'right') insets.right = Math.max(insets.right, box.right - left)
    }
    changed(insets)
  }
  watch(sources, () => nextTick(measure))
  const observer = new ResizeObserver(measure)
  onMounted(() => canvas.value && observer.observe(canvas.value))
  onBeforeUnmount(() => observer.disconnect())
}
