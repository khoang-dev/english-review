<script setup lang="ts">
import { ref } from 'vue'
import { DownOutlined } from '@ant-design/icons-vue'
import { dayLabel, dayRoute } from './dayLabel'

/** Opens to every daily-review day not reviewed yet, so any of them can be picked. */
defineProps<{ days: { date: string; status: string; practised: number; total: number }[] }>()

const open = ref(false)
</script>

<template>
  <div class="flex flex-col gap-2">
    <button
      type="button"
      class="-my-1 flex min-h-11 items-center justify-center gap-1.5 text-sm font-bold text-brand-700"
      :aria-expanded="open"
      @click="open = !open"
    >
      {{ open ? 'Hide the list' : `Choose from ${days.length} days to review` }}
      <DownOutlined :class="['text-xs transition-transform', open && 'rotate-180']" />
    </button>
    <div v-if="open" class="grid grid-cols-3 gap-2 sm:grid-cols-4">
      <RouterLink
        v-for="day in days"
        :key="day.date"
        :to="dayRoute(day.date)"
        :class="[
          'flex min-h-12 flex-col items-center justify-center rounded-xl text-sm font-bold transition-colors',
          day.status === 'started'
            ? 'bg-amber-100 text-amber-900 active:bg-amber-200'
            : 'bg-white text-slate-700 active:bg-brand-100',
        ]"
      >
        {{ dayLabel(day.date) }}
        <span class="text-xs font-medium">{{ day.practised }}/{{ day.total }} done</span>
      </RouterLink>
    </div>
  </div>
</template>
