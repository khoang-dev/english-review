<script setup lang="ts" generic="T extends string">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

/** Pill switcher that splits a page or card into parts; scrolls sideways when it doesn't fit. */
defineProps<{
  options: { value: T; label: string; count?: number }[]
  /** Names the group for screen readers. */
  label: string
}>()

const model = defineModel<T>({ required: true })

// Keep the chosen option visible in the scrolling row (without moving the page)
const row = ref<HTMLElement | null>(null)
async function showActive() {
  await nextTick()
  const active = row.value?.querySelector<HTMLElement>('[aria-pressed="true"]')
  if (!row.value || !active) return
  const left = active.offsetLeft - (row.value.clientWidth - active.offsetWidth) / 2
  row.value.scrollTo({ left })
}
// Also on resize: inside a drawer the row has no width yet when it mounts
const resize = new ResizeObserver(showActive)
onMounted(() => row.value && resize.observe(row.value))
onBeforeUnmount(() => resize.disconnect())
watch(model, showActive)
</script>

<template>
  <div
    ref="row"
    role="group"
    :aria-label="label"
    class="relative flex gap-1 overflow-x-auto rounded-2xl bg-brand-100/70 p-1 [scrollbar-width:none]"
  >
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :aria-pressed="model === option.value"
      :class="[
        'min-h-11 shrink-0 grow rounded-xl px-3 text-sm font-bold whitespace-nowrap transition-colors',
        model === option.value
          ? 'bg-white text-brand-700 shadow-sm'
          : 'text-slate-600 hover:text-slate-900 active:bg-brand-100',
      ]"
      @click="model = option.value"
    >
      {{ option.label }}
      <span v-if="option.count !== undefined" class="font-semibold opacity-70">{{
        option.count
      }}</span>
    </button>
  </div>
</template>
