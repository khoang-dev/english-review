<script setup lang="ts">
import { CheckOutlined } from '@ant-design/icons-vue'
import { useProgress } from '@/composables/useProgress'
import type { ReviewDayInfo } from '@/composables/useReviewDays'

/** Compact "reviewed?" toggle for the sticky date bar: how much is practised, tap to mark. */
defineProps<{ info: ReviewDayInfo }>()

const { setReviewed } = useProgress()
</script>

<template>
  <button
    type="button"
    :aria-pressed="info.status === 'done'"
    :title="info.status === 'done' ? 'Reviewed — tap to undo' : 'Mark this day as reviewed'"
    :class="[
      'flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ring-1 transition-colors ring-inset',
      info.status === 'done'
        ? 'bg-emerald-500 text-white ring-emerald-500 active:bg-emerald-600'
        : 'bg-white text-indigo-700 ring-indigo-200 active:bg-indigo-50',
    ]"
    @click="setReviewed(info.date, info.status !== 'done')"
  >
    <template v-if="info.status === 'done'"><CheckOutlined /> Reviewed</template>
    <template v-else>
      Mark reviewed
      <span class="font-normal text-slate-500">{{ info.practised }}/{{ info.total }}</span>
    </template>
  </button>
</template>
