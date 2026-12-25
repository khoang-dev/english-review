<script setup lang="ts">
import { computed } from 'vue'
import { CheckCircleFilled } from '@ant-design/icons-vue'
import ProgressBar from '@/components/ui/ProgressBar.vue'

const props = defineProps<{
  /** 0-based position in the round. */
  index: number
  total: number
  /** Items right so far. */
  score: number
  scoreLabel?: string
  /** The current item is answered, so the bar moves on. */
  answered?: boolean
}>()

const position = computed(() => Math.min(props.index + 1, props.total))
const percent = computed(() =>
  props.total ? ((props.index + (props.answered ? 1 : 0)) / props.total) * 100 : 0,
)
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex items-center justify-between gap-2 text-sm font-bold">
      <span class="text-slate-700">{{ position }} of {{ total }}</span>
      <span class="flex items-center gap-1.5 text-emerald-700">
        <CheckCircleFilled /> {{ score }} {{ scoreLabel ?? 'correct' }}
      </span>
    </div>
    <ProgressBar :percent="percent" label="Progress in this round" />
  </div>
</template>
