<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { CheckOutlined, LeftOutlined, RightOutlined } from '@ant-design/icons-vue'
import type { ReviewStatus } from '@/composables/useReviewDays'
import { dayOfMonth, formatShortDate, todayKey, weekdayShort } from '@/utils/date'

const props = defineProps<{
  /** Day keys, newest (today) first. */
  days: string[]
  /** Day keys that have a review. */
  reviewDays: Set<string>
  /** How far each review day is studied: done shows a tick, started an amber dot. */
  statuses?: Map<string, ReviewStatus>
}>()

const active = defineModel<string>({ required: true })

const today = todayKey()
const scroller = ref<HTMLElement>()
const chips = ref<HTMLButtonElement[]>([])

function step(direction: -1 | 1) {
  const day = props.days[props.days.indexOf(active.value) + direction]
  if (day) active.value = day
}

// Keep the active chip centred in the strip without scrolling the page
function centerActiveChip(behavior: ScrollBehavior = 'smooth') {
  const chip = chips.value[props.days.indexOf(active.value)]
  if (!chip || !scroller.value) return
  const left = chip.offsetLeft - (scroller.value.clientWidth - chip.offsetWidth) / 2
  scroller.value.scrollTo({ left, behavior })
}

watch(active, () => nextTick(() => centerActiveChip()))
onMounted(() => centerActiveChip('instant'))
</script>

<template>
  <div class="flex flex-col gap-1">
    <!-- Day label, the day's review status (slot) and arrows (arrows from sm up; swipe on phones) -->
    <div class="flex min-h-11 items-center justify-between gap-2 px-4">
      <p class="min-w-0 truncate text-sm font-semibold text-slate-900">
        {{ active === today ? 'Today' : weekdayShort(active) }}, {{ formatShortDate(active) }}
      </p>
      <div class="flex items-center gap-1">
        <slot name="status" />
        <button
          v-if="active !== today"
          type="button"
          class="hidden h-11 rounded-lg px-3 text-sm font-medium text-indigo-600 hover:bg-indigo-50 sm:block"
          @click="active = today"
        >
          Today
        </button>
        <button
          type="button"
          class="hidden size-11 place-items-center rounded-lg text-slate-600 hover:bg-slate-200/70 disabled:opacity-30 disabled:hover:bg-transparent sm:grid"
          :disabled="active === days[0]"
          aria-label="Newer day"
          @click="step(-1)"
        >
          <LeftOutlined />
        </button>
        <button
          type="button"
          class="hidden size-11 place-items-center rounded-lg text-slate-600 hover:bg-slate-200/70 disabled:opacity-30 disabled:hover:bg-transparent sm:grid"
          :disabled="active === days[days.length - 1]"
          aria-label="Older day"
          @click="step(1)"
        >
          <RightOutlined />
        </button>
      </div>
    </div>

    <div
      ref="scroller"
      class="flex gap-2 overflow-x-auto scroll-px-4 px-4 pb-1 [scrollbar-width:none]"
      role="tablist"
      aria-label="Choose a day"
    >
      <button
        v-for="day in days"
        :key="day"
        ref="chips"
        type="button"
        role="tab"
        :aria-selected="day === active"
        :class="[
          'relative flex h-14 w-12 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl text-center transition-colors',
          day === active
            ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
            : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100',
        ]"
        @click="active = day"
      >
        <span
          :class="[
            'text-[10px] font-medium uppercase',
            day === active ? 'text-indigo-100' : 'text-slate-400',
          ]"
        >
          {{ day === today ? 'Today' : weekdayShort(day) }}
        </span>
        <span class="text-base leading-none font-semibold">{{ dayOfMonth(day) }}</span>
        <CheckOutlined
          v-if="statuses?.get(day) === 'done'"
          :class="['text-[10px] leading-none', day === active ? 'text-white' : 'text-emerald-600']"
          aria-label="reviewed"
        />
        <span
          v-else
          :class="[
            'size-1.5 rounded-full',
            !reviewDays.has(day)
              ? 'bg-transparent'
              : day === active
                ? 'bg-white'
                : statuses?.get(day) === 'started'
                  ? 'bg-amber-500'
                  : 'bg-indigo-500',
          ]"
        />
      </button>
    </div>
  </div>
</template>
