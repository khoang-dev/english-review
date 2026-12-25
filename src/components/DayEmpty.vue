<script setup lang="ts">
import { computed } from 'vue'
import { CoffeeOutlined, PlusOutlined } from '@ant-design/icons-vue'
import { useSync } from '@/composables/useSync'
import { tabRoute } from '@/router/tabs'
import { formatLongDate, formatShortDate, relativeDayLabel } from '@/utils/date'
import AppCard from './ui/AppCard.vue'

const props = defineProps<{
  day: string
  /** Nearest day that has a review, if any. */
  nearest: string | null
}>()

defineEmits<{ go: [day: string] }>()

// Adding needs the server, so it is offered only with a sync key
const { syncKey } = useSync()

const isToday = computed(() => relativeDayLabel(props.day) === 'Today')
const nearestLabel = computed(() => {
  if (!props.nearest) return ''
  const label = relativeDayLabel(props.nearest)
  return ['Today', 'Yesterday'].includes(label)
    ? label.toLowerCase()
    : formatShortDate(props.nearest)
})
</script>

<template>
  <AppCard>
    <div class="flex flex-col items-center gap-4 py-8 text-center">
      <span
        class="grid size-20 place-items-center rounded-full bg-sun-100 text-4xl text-sun-700"
        aria-hidden="true"
      >
        <CoffeeOutlined />
      </span>
      <div class="flex max-w-sm flex-col gap-1.5">
        <h2 class="text-xl font-extrabold text-slate-900">
          {{ isToday ? 'Nothing new to review today' : `Nothing for ${formatLongDate(day)}` }}
        </h2>
        <p class="text-base text-slate-600">
          <template v-if="syncKey">
            Paste something you wrote or a few new words, and Claude turns them into a review.
          </template>
          <template v-else-if="nearest">
            A good moment to go over an earlier day. Highlighted days in the bar above have
            something to review.
          </template>
          <template v-else>Your corrected writing and new words will show up here.</template>
        </p>
      </div>
      <div class="flex w-full max-w-xs flex-col gap-2">
        <a-button v-if="nearest" type="primary" size="large" block @click="$emit('go', nearest)">
          Review {{ nearestLabel }}
        </a-button>
        <RouterLink v-if="syncKey" :to="tabRoute('add', { date: day })">
          <a-button
            size="large"
            block
            :type="nearest ? 'default' : 'primary'"
            class="flex! items-center justify-center"
          >
            <template #icon><PlusOutlined /></template>
            Add with Claude
          </a-button>
        </RouterLink>
      </div>
    </div>
  </AppCard>
</template>
