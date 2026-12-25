<script setup lang="ts">
import { computed } from 'vue'
import { CheckCircleFilled, CheckOutlined } from '@ant-design/icons-vue'
import { useProgress } from '@/composables/useProgress'
import type { ReviewDayInfo } from '@/composables/useReviewDays'
import { formatLongDate } from '@/utils/date'
import AppCard from './ui/AppCard.vue'
import ProgressBar from './ui/ProgressBar.vue'

/** End of a daily-review day: how much of it you practised, and marking it as studied. */
const props = defineProps<{ info: ReviewDayInfo }>()

const { setReviewed } = useProgress()

const done = computed(() => props.info.status === 'done')
const percent = computed(() =>
  props.info.total ? (props.info.practised / props.info.total) * 100 : 0,
)
</script>

<template>
  <AppCard>
    <div class="flex items-start gap-3">
      <CheckCircleFilled v-if="done" class="text-3xl text-emerald-500!" />
      <div class="min-w-0">
        <h2 class="text-xl font-extrabold text-slate-900">
          {{ done ? 'Day reviewed, nice work!' : 'Finished with this day?' }}
        </h2>
        <p class="mt-0.5 text-sm text-slate-600">
          <template v-if="done && info.doneOn">
            Marked on {{ formatLongDate(info.doneOn) }}.
          </template>
          {{ info.practised }} of {{ info.total }} exercises practised.
        </p>
      </div>
    </div>

    <ProgressBar
      :percent="percent"
      label="Exercises practised"
      :tone="done ? 'success' : 'brand'"
    />

    <a-button v-if="done" size="large" block @click="setReviewed(info.date, false)">
      Undo reviewed
    </a-button>
    <a-button
      v-else
      type="primary"
      size="large"
      block
      class="flex! items-center justify-center"
      @click="setReviewed(info.date, true)"
    >
      <template #icon><CheckOutlined /></template>
      Mark as reviewed
    </a-button>
  </AppCard>
</template>
