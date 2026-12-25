<script setup lang="ts">
import { TrophyFilled } from '@ant-design/icons-vue'

defineProps<{ best: number }>()
defineEmits<{ start: [] }>()
</script>

<template>
  <div class="flex w-full max-w-sm flex-col gap-4 rounded-3xl bg-white p-5 text-center sm:p-6">
    <div class="flex flex-col gap-1.5">
      <h1 class="text-2xl font-extrabold text-slate-900">Word Run</h1>
      <p class="text-base text-slate-600">
        Read the meaning, then run through the gate with the right English word.
      </p>
    </div>
    <p v-if="best" class="flex items-center justify-center gap-1.5 text-sm font-bold text-sun-700">
      <TrophyFilled /> Your best: {{ best }} points
    </p>
    <a-button type="primary" size="large" block @click="$emit('start')">Start running</a-button>
    <p class="text-sm text-slate-600">
      <span class="md:hidden">Tap a word to change lane. Tap it again to speed up.</span>
      <span class="hidden md:inline">Use ← → to change lane and ↑ to speed up.</span>
    </p>
  </div>
</template>
