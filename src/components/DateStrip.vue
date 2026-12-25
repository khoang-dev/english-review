<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { CheckOutlined, LeftOutlined, RightOutlined } from '@ant-design/icons-vue'
import type { ReviewStatus } from '@/composables/useReviewDays'
import { dayOfMonth, formatLongDate, formatShortDate, todayKey, weekdayShort } from '@/utils/date'

const props = defineProps<{
  /** Day keys, newest (today) first. */
  days: string[]
  /** Day keys that have a review. */
  reviewDays: Set<string>
  /** How far each review day is studied. */
  statuses?: Map<string, ReviewStatus>
  /** Short line under the date, e.g. how much of the day is practised. */
  note?: string
}>()

const active = defineModel<string>({ required: true })

const today = todayKey()

type ChipState = ReviewStatus | 'empty'

function chipState(day: string): ChipState {
  return props.reviewDays.has(day) ? (props.statuses?.get(day) ?? 'new') : 'empty'
}

const chipClass: Record<ChipState, string> = {
  empty: 'text-slate-600 hover:bg-white',
  new: 'bg-white text-slate-900 hover:bg-brand-100',
  started: 'bg-sun-100 text-sun-900 hover:bg-sun-200',
  done: 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200',
}
const stateLabel: Record<ChipState, string> = {
  empty: 'nothing to review',
  new: 'not started',
  started: 'started',
  done: 'reviewed',
}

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

// Glide to a neighbour, jump to a distant day
watch(active, (day, previous) => {
  const distance = Math.abs(props.days.indexOf(day) - props.days.indexOf(previous))
  nextTick(() => centerActiveChip(distance > 7 ? 'instant' : 'smooth'))
})
onMounted(() => centerActiveChip('instant'))
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <!-- Day label, the day's review status (slot) and arrows (arrows from sm up; swipe on phones) -->
    <div class="flex min-h-12 items-center justify-between gap-2 px-4">
      <div class="min-w-0">
        <p class="truncate text-lg leading-tight font-extrabold text-slate-900">
          {{ active === today ? 'Today' : weekdayShort(active) }}, {{ formatShortDate(active) }}
        </p>
        <p v-if="note" class="truncate text-xs font-semibold text-slate-600">{{ note }}</p>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        <button
          v-if="active !== today"
          type="button"
          class="h-11 rounded-full px-3 text-sm font-bold text-brand-700 hover:bg-brand-100 active:bg-brand-200"
          @click="active = today"
        >
          Today
        </button>
        <slot name="status" />
        <button
          type="button"
          class="hidden size-11 place-items-center rounded-full text-slate-700 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent sm:grid"
          :disabled="active === days[0]"
          aria-label="Newer day"
          @click="step(-1)"
        >
          <LeftOutlined />
        </button>
        <button
          type="button"
          class="hidden size-11 place-items-center rounded-full text-slate-700 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent sm:grid"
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
      class="relative flex gap-1.5 overflow-x-auto scroll-px-4 px-4 [scrollbar-width:none]"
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
        :aria-label="`${formatLongDate(day)}, ${stateLabel[chipState(day)]}`"
        :class="[
          'flex h-16 w-13 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl transition-colors',
          day === active ? 'bg-brand-600 text-white' : chipClass[chipState(day)],
        ]"
        @click="active = day"
      >
        <span class="text-xs font-semibold">
          {{ day === today ? 'Today' : weekdayShort(day) }}
        </span>
        <span class="text-lg leading-none font-extrabold">{{ dayOfMonth(day) }}</span>
        <!-- Tick = reviewed, yellow bar = started, dot = something to review -->
        <span class="grid h-3 place-items-center" aria-hidden="true">
          <CheckOutlined v-if="chipState(day) === 'done'" class="text-xs leading-none" />
          <span
            v-else-if="chipState(day) === 'started'"
            class="h-1.5 w-4 rounded-full bg-sun-400"
          />
          <span
            v-else-if="chipState(day) === 'new'"
            :class="['size-1.5 rounded-full', day === active ? 'bg-white' : 'bg-brand-500']"
          />
        </span>
      </button>
    </div>
  </div>
</template>
