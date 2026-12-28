<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatLongDate } from '@/utils/date'
import { PLAN_END } from '@/utils/plan'
import { googleReminderUrl, reminderFile } from '@/utils/reminder'

/** Pick a study time and put it in the phone's calendar, which then does the reminding. */
const open = defineModel<boolean>('open', { required: true })

const time = ref('20:00')
const appUrl = window.location.origin
const googleUrl = computed(() => (time.value ? googleReminderUrl(time.value, appUrl) : undefined))

function download() {
  const url = URL.createObjectURL(
    new Blob([reminderFile(time.value, appUrl)], { type: 'text/calendar' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = 'english-review.ics'
  link.click()
  // Safari still reads the file after the click
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
</script>

<template>
  <a-modal :open="open" :footer="null" centered title="Daily reminder" @cancel="open = false">
    <div class="flex flex-col gap-4 pt-2">
      <p class="text-base text-slate-700">
        Choose a time you are usually free. Your calendar reminds you every day until
        {{ formatLongDate(PLAN_END) }}.
      </p>
      <label class="flex flex-col gap-1.5 text-sm font-bold text-slate-700">
        Time
        <a-input v-model:value="time" type="time" size="large" required class="text-base!" />
      </label>
      <div class="flex flex-col gap-2">
        <a-button
          type="primary"
          size="large"
          block
          :disabled="!time"
          :href="googleUrl"
          target="_blank"
          rel="noopener"
        >
          Add to Google Calendar
        </a-button>
        <a-button size="large" block :disabled="!time" @click="download">
          Calendar file (iPhone, Outlook)
        </a-button>
      </div>
      <p class="text-sm text-slate-600">
        Google Calendar alerts you as set for that calendar, often some minutes before. To change
        the time, delete the old event first.
      </p>
    </div>
  </a-modal>
</template>
