<script setup lang="ts">
import { CheckOutlined } from '@ant-design/icons-vue'

/**
 * One step of the Today checklist. The `action` slot sits full width under the text on the
 * current step and small at the end of the row on later ones; the default slot goes below both.
 */
defineProps<{
  step: number
  title: string
  detail: string
  state: 'done' | 'current' | 'later'
}>()

const badge = {
  done: 'bg-emerald-100 text-emerald-700',
  current: 'bg-brand-600 text-white',
  later: 'bg-slate-100 text-slate-600',
}
</script>

<template>
  <li
    :class="[
      'flex flex-col gap-3 rounded-2xl',
      state === 'current' ? 'bg-brand-50 p-3 sm:p-4' : 'px-3 py-2 sm:px-4',
    ]"
    :aria-current="state === 'current' ? 'step' : undefined"
  >
    <div class="flex items-center gap-3">
      <span
        :class="[
          'grid size-9 shrink-0 place-items-center self-start rounded-full text-base font-extrabold',
          badge[state],
        ]"
      >
        <CheckOutlined v-if="state === 'done'" aria-label="Done" />
        <template v-else>{{ step }}</template>
      </span>
      <div class="min-w-0 flex-1">
        <h3 :class="['font-bold', state === 'done' ? 'text-slate-600' : 'text-slate-900']">
          {{ title }}
        </h3>
        <p class="text-sm break-words text-slate-600">{{ detail }}</p>
      </div>
      <div v-if="state === 'later' && $slots.action" class="shrink-0"><slot name="action" /></div>
    </div>
    <slot v-if="state === 'current'" name="action" />
    <slot />
  </li>
</template>
