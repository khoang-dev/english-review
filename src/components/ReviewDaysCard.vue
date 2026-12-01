<script setup lang="ts">
import { computed } from 'vue'
import { CalendarOutlined, RightOutlined } from '@ant-design/icons-vue'
import { useReviewDays } from '@/composables/useReviewDays'
import { reviewRoute } from '@/router/tabs'
import { formatShortDate, relativeDayLabel, todayKey } from '@/utils/date'

/** How far through the daily-review days you are, and the next one to study. */
const { days } = useReviewDays()
const today = todayKey()

const pastDays = computed(() => days.value.filter((day) => day.date <= today))
const done = computed(() => pastDays.value.filter((day) => day.status === 'done').length)
const started = computed(() => pastDays.value.filter((day) => day.status === 'started'))
// Oldest first: work through the backlog in order
const todo = computed(() => pastDays.value.filter((day) => day.status !== 'done'))
const next = computed(() => todo.value[0])

// Width is a runtime percentage (see :style below)
const percent = computed(() =>
  pastDays.value.length ? Math.round((done.value / pastDays.value.length) * 100) : 0,
)

const statusClass = {
  started: 'bg-amber-50 text-amber-800 ring-amber-200 active:bg-amber-100',
  new: 'bg-white text-slate-700 ring-slate-200 active:bg-slate-100',
  done: '',
}

function dayLabel(date: string) {
  const relative = relativeDayLabel(date)
  return ['Today', 'Yesterday'].includes(relative) ? relative : formatShortDate(date)
}
</script>

<template>
  <section
    v-if="pastDays.length"
    class="flex flex-col gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5"
  >
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="text-xs font-semibold tracking-wider text-slate-500 uppercase">Daily review</p>
        <h2 class="mt-1 text-2xl font-bold text-slate-900">
          {{ done }} <span class="text-slate-400">of {{ pastDays.length }} days reviewed</span>
        </h2>
        <p v-if="started.length" class="mt-0.5 text-sm text-slate-500">
          {{ started.length }} started, not marked done yet
        </p>
      </div>
      <span
        class="grid size-12 shrink-0 place-items-center rounded-2xl bg-emerald-50 text-xl text-emerald-600"
      >
        <CalendarOutlined />
      </span>
    </div>

    <div class="flex items-center gap-3">
      <div class="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
        <div class="h-full rounded-full bg-emerald-500" :style="{ width: `${percent}%` }" />
      </div>
      <span class="text-sm font-semibold text-emerald-600">{{ percent }}%</span>
    </div>

    <template v-if="next">
      <RouterLink
        :to="reviewRoute(next.date === today ? undefined : next.date)"
        class="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 font-semibold text-white transition-colors hover:bg-indigo-700 active:bg-indigo-800"
      >
        Continue with {{ dayLabel(next.date) }} <RightOutlined />
      </RouterLink>

      <div class="flex flex-col gap-1.5">
        <p class="text-xs font-semibold tracking-wider text-slate-500 uppercase">
          Not reviewed yet ({{ todo.length }})
        </p>
        <!-- Scrolls inside its own row when there are many days -->
        <div class="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          <RouterLink
            v-for="day in todo"
            :key="day.date"
            :to="reviewRoute(day.date === today ? undefined : day.date)"
            :class="[
              'flex min-h-11 shrink-0 flex-col items-center justify-center rounded-xl px-3 text-sm font-semibold ring-1 ring-inset',
              statusClass[day.status],
            ]"
          >
            {{ dayLabel(day.date) }}
            <span class="text-[11px] font-normal opacity-80">
              {{ day.practised }}/{{ day.total }}
            </span>
          </RouterLink>
        </div>
      </div>
    </template>
    <p v-else class="text-sm text-slate-500">Every day so far is reviewed 🎉</p>
  </section>
</template>
