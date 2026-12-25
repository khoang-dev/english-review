<script setup lang="ts">
import { formatShortDate } from '@/utils/date'
import type { DailyChange } from '@/utils/pace'
import { signed, signedPercent } from './format'

/** Every logged day as a table, newest first; closed until opened. */
defineProps<{ days: DailyChange[] }>()
</script>

<template>
  <details class="rounded-2xl bg-canvas px-3 py-1 text-sm">
    <summary class="flex min-h-11 cursor-pointer items-center font-bold text-slate-700">
      Daily log ({{ days.length }} {{ days.length === 1 ? 'day' : 'days' }})
    </summary>
    <table class="mb-2 w-full text-right tabular-nums">
      <thead class="text-xs text-slate-600">
        <tr>
          <th class="py-1 text-left font-semibold">Date</th>
          <th class="py-1 font-semibold">Completed</th>
          <th class="py-1 font-semibold">Parts</th>
          <th class="py-1 font-semibold">Increase</th>
        </tr>
      </thead>
      <tbody class="text-slate-700">
        <tr v-for="day in [...days].reverse()" :key="day.date" class="border-t border-slate-200">
          <td class="py-2 text-left">{{ formatShortDate(day.date) }}</td>
          <td class="py-2 font-bold">{{ day.completed }}</td>
          <td class="py-2">{{ day.parts === undefined ? '—' : signed(day.parts) }}</td>
          <td class="py-2">{{ day.percent === undefined ? '—' : signedPercent(day.percent) }}</td>
        </tr>
      </tbody>
    </table>
  </details>
</template>
