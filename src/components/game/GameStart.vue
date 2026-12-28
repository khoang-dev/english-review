<script setup lang="ts">
import { TrophyFilled } from '@ant-design/icons-vue'

/** Card before a game; the slot explains the controls. */
defineProps<{ title: string; text: string; best: number }>()
defineEmits<{ start: [] }>()
</script>

<template>
  <div
    class="pointer-events-auto flex w-full max-w-sm flex-col gap-4 rounded-3xl bg-white p-5 text-center sm:p-6"
  >
    <div class="flex flex-col gap-1.5">
      <h1 class="text-2xl font-extrabold text-slate-900">{{ title }}</h1>
      <p class="text-base text-slate-600">
        {{ text }}
      </p>
    </div>
    <p v-if="best" class="flex items-center justify-center gap-1.5 text-sm font-bold text-sun-700">
      <TrophyFilled /> Your best: {{ best }} points
    </p>
    <a-button type="primary" size="large" block @click="$emit('start')">Start</a-button>
    <p class="text-sm text-slate-600">
      <slot />
    </p>
  </div>
</template>
