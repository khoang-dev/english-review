<script setup lang="ts">
import { HeartFilled, HeartOutlined, PauseOutlined, SoundOutlined } from '@ant-design/icons-vue'
import { speechSupported } from '@/composables/useSpeech'
import { MAX_HEARTS } from '@/game/useGameSession'

/** Top row of the game: hearts, points and which word you're at, plus sound and pause. */
defineProps<{ hearts: number; points: number; position: number; total: number; sound: boolean }>()
defineEmits<{ toggleSound: []; pause: [] }>()

const buttonClass =
  'grid size-11 place-items-center rounded-full bg-white text-lg text-slate-700 active:bg-brand-100'
</script>

<template>
  <div class="flex items-center justify-between gap-2">
    <div class="flex h-11 items-center gap-3 rounded-full bg-white px-4 text-sm font-bold">
      <span class="flex gap-1 text-base" role="img" :aria-label="`${hearts} hearts left`">
        <template v-for="n in MAX_HEARTS" :key="n">
          <HeartFilled v-if="n <= hearts" class="text-rose-500!" />
          <HeartOutlined v-else class="text-slate-400!" />
        </template>
      </span>
      <span class="text-slate-900 tabular-nums">{{ points }} pts</span>
      <span class="text-slate-600 tabular-nums" :aria-label="`Word ${position} of ${total}`">
        {{ position }}/{{ total }}
      </span>
    </div>
    <div class="flex gap-2">
      <button
        v-if="speechSupported"
        type="button"
        :class="buttonClass"
        :aria-label="sound ? 'Turn sound off' : 'Turn sound on'"
        @click="$emit('toggleSound')"
      >
        <span class="relative grid place-items-center">
          <SoundOutlined />
          <!-- Struck through when off -->
          <span v-if="!sound" class="absolute h-0.5 w-6 rotate-45 rounded-full bg-rose-600" />
        </span>
      </button>
      <button type="button" :class="buttonClass" aria-label="Pause" @click="$emit('pause')">
        <PauseOutlined />
      </button>
    </div>
  </div>
</template>
