<script setup lang="ts">
import { computed } from 'vue'
import { CheckCircleFilled } from '@ant-design/icons-vue'
import { useProgress } from '@/composables/useProgress'
import type { ReviewDayInfo } from '@/composables/useReviewDays'
import { formatLongDate } from '@/utils/date'

/** End of a daily-review day: how much of it you practised, and marking it as studied. */
const props = defineProps<{ info: ReviewDayInfo }>()

const { setReviewed } = useProgress()

// Width is a runtime percentage (see :style below)
const percent = computed(() =>
  props.info.total ? Math.round((props.info.practised / props.info.total) * 100) : 0,
)
</script>

<template>
  <section
    :class="[
      'flex flex-col gap-3 rounded-3xl p-4 ring-1 sm:p-5',
      info.status === 'done' ? 'bg-emerald-50 ring-emerald-200' : 'bg-white ring-slate-200',
    ]"
  >
    <div class="flex items-center justify-between gap-3 text-sm">
      <span class="font-semibold text-slate-800">
        <template v-if="info.status === 'done'">
          <CheckCircleFilled class="text-emerald-500!" /> Reviewed
          <span v-if="info.doneOn" class="font-normal text-slate-600">
            on {{ formatLongDate(info.doneOn) }}
          </span>
        </template>
        <template v-else>Finished this day?</template>
      </span>
      <span class="shrink-0 text-xs text-slate-500">
        {{ info.practised }}/{{ info.total }} exercises practised
      </span>
    </div>

    <div class="h-1.5 overflow-hidden rounded-full bg-slate-200/70">
      <div
        :class="[
          'h-full rounded-full',
          info.status === 'done' ? 'bg-emerald-500' : 'bg-indigo-500',
        ]"
        :style="{ width: `${percent}%` }"
      />
    </div>

    <a-button
      v-if="info.status !== 'done'"
      type="primary"
      size="large"
      block
      @click="setReviewed(info.date, true)"
    >
      Mark this day as reviewed
    </a-button>
    <a-button v-else size="large" block @click="setReviewed(info.date, false)">
      Not done — undo
    </a-button>
  </section>
</template>
