<script setup lang="ts">
import { CheckCircleFilled, CheckCircleOutlined } from '@ant-design/icons-vue'
import { useProgress } from '@/composables/useProgress'
import type { ReviewDayInfo } from '@/composables/useReviewDays'

/** Compact "reviewed?" toggle for the sticky date bar. */
defineProps<{ info: ReviewDayInfo }>()

const { setReviewed } = useProgress()
</script>

<template>
  <button
    type="button"
    :aria-pressed="info.status === 'done'"
    :title="info.status === 'done' ? 'Reviewed. Tap to undo' : 'Mark this day as reviewed'"
    :class="[
      'flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-bold transition-colors',
      info.status === 'done'
        ? 'bg-emerald-100 text-emerald-800 active:bg-emerald-200'
        : 'bg-white text-brand-700 hover:bg-brand-100 active:bg-brand-200',
    ]"
    @click="setReviewed(info.date, info.status !== 'done')"
  >
    <CheckCircleFilled v-if="info.status === 'done'" />
    <CheckCircleOutlined v-else />
    {{ info.status === 'done' ? 'Reviewed' : 'Mark reviewed' }}
  </button>
</template>
