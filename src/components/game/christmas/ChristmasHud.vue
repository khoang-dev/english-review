<script setup lang="ts">
import { PauseOutlined, SoundOutlined } from '@ant-design/icons-vue'
import LightGarland from './LightGarland.vue'

/** Top row while playing: a light per word, points, sound and pause. */
defineProps<{ total: number; results: boolean[]; points: number; sound: boolean }>()
defineEmits<{ toggleSound: []; pause: [] }>()

const buttonClass =
  'grid size-11 shrink-0 place-items-center rounded-full bg-night-900/75 text-lg text-white ring-1 ring-white/15 backdrop-blur-md active:bg-night-700'
</script>

<template>
  <div class="flex items-center justify-between gap-2">
    <div
      class="flex h-11 min-w-0 items-center gap-3 rounded-full bg-night-900/75 px-4 ring-1 ring-white/15 backdrop-blur-md"
    >
      <LightGarland :total="total" :results="results" />
      <span class="text-sm font-bold whitespace-nowrap text-sun-200 tabular-nums">
        {{ points }} pts
      </span>
    </div>
    <div class="flex gap-2">
      <button
        type="button"
        :class="buttonClass"
        :aria-label="sound ? 'Turn sound off' : 'Turn sound on'"
        @click="$emit('toggleSound')"
      >
        <span class="relative grid place-items-center">
          <SoundOutlined />
          <!-- Struck through when off -->
          <span v-if="!sound" class="absolute h-0.5 w-6 rotate-45 rounded-full bg-rose-400" />
        </span>
      </button>
      <button type="button" :class="buttonClass" aria-label="Pause" @click="$emit('pause')">
        <PauseOutlined />
      </button>
    </div>
  </div>
</template>
