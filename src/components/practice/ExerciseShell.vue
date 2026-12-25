<script lang="ts">
/** How an answer went; `close` = differs from the model answer but isn't plainly wrong. */
export type Verdict = 'right' | 'wrong' | 'close'
</script>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import type { Component } from 'vue'
import { CheckCircleFilled, CloseCircleFilled, InfoCircleFilled } from '@ant-design/icons-vue'

/**
 * Layout of one exercise: content on top, and the verdict with the main buttons in a bar that
 * stays at the bottom of the drawer, within thumb reach. Slots: default and `actions`.
 */
const props = defineProps<{
  verdict?: Verdict | null
  message?: string
  /** The answer is showing: scroll to the element marked `data-answer` if it is out of view. */
  revealed?: boolean
}>()

const root = ref<HTMLElement>()
watch(
  () => props.revealed,
  async (revealed) => {
    if (!revealed) return
    await nextTick()
    root.value
      ?.querySelector('[data-answer]')
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  },
)

const tones: Record<Verdict, { icon: Component; bar: string; text: string }> = {
  right: { icon: CheckCircleFilled, bar: 'bg-emerald-100', text: 'text-emerald-900' },
  wrong: { icon: CloseCircleFilled, bar: 'bg-rose-100', text: 'text-rose-900' },
  close: { icon: InfoCircleFilled, bar: 'bg-sun-100', text: 'text-sun-900' },
}
</script>

<template>
  <div ref="root" class="flex grow flex-col gap-5">
    <slot />
    <!-- Negative offsets reach the edges of the drawer body (24px padding) -->
    <div
      :class="[
        'sticky -bottom-6 z-10 -mx-6 mt-auto -mb-6 flex flex-col gap-3 px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]',
        verdict ? tones[verdict].bar : 'bg-white',
      ]"
    >
      <div role="status">
        <p
          v-if="verdict"
          :class="['flex items-center gap-2 text-base font-extrabold', tones[verdict].text]"
        >
          <component :is="tones[verdict].icon" class="text-2xl" />
          <span class="min-w-0">{{ message }}</span>
        </p>
      </div>
      <slot name="actions" />
    </div>
  </div>
</template>
