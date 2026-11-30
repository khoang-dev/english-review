<script setup lang="ts">
import { computed } from 'vue'
import { PauseCircleOutlined, SoundOutlined } from '@ant-design/icons-vue'
import { useSpeech } from '@/composables/useSpeech'

/** Reads `text` aloud (browser speech); hidden where the browser can't speak. */
const props = withDefaults(defineProps<{ text: string; label?: string; rate?: number }>(), {
  label: 'Listen',
  rate: 0.95,
})

const { supported, speaking, speak } = useSpeech()
const active = computed(() => speaking.value === props.text)
</script>

<template>
  <button
    v-if="supported"
    type="button"
    :aria-label="`${active ? 'Stop' : label}: ${text}`"
    :title="active ? 'Stop' : label"
    :class="[
      'inline-grid size-11 shrink-0 place-items-center rounded-full text-lg transition-colors',
      active
        ? 'bg-indigo-600 text-white'
        : 'text-indigo-600 hover:bg-indigo-50 active:bg-indigo-100',
    ]"
    @click.stop="speak(text, rate)"
  >
    <PauseCircleOutlined v-if="active" />
    <SoundOutlined v-else />
  </button>
</template>
