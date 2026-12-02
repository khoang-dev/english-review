<script setup lang="ts">
import { computed } from 'vue'
import { PauseCircleOutlined, SoundOutlined } from '@ant-design/icons-vue'
import { speakable, useSpeech } from '@/composables/useSpeech'

/**
 * Reads `text` aloud (browser speech); hidden where the browser can't speak. Notes in brackets
 * are skipped. `sm` is for inline use next to phrases (still a 40px tap target).
 */
const props = withDefaults(
  defineProps<{
    text: string
    label?: string
    rate?: number
    size?: 'sm' | 'md'
    tone?: 'indigo' | 'emerald' | 'white'
  }>(),
  { label: 'Listen', rate: 0.95, size: 'md', tone: 'indigo' },
)

const { supported, speaking, speak } = useSpeech()
const spoken = computed(() => speakable(props.text))
const active = computed(() => speaking.value === spoken.value)

const sizeClass = { sm: 'size-10 text-base', md: 'size-11 text-lg' }
const toneClass = {
  indigo: 'text-indigo-600 hover:bg-indigo-50 active:bg-indigo-100',
  emerald: 'text-emerald-600 hover:bg-emerald-100/70 active:bg-emerald-100',
  white: 'text-white hover:bg-white/15 active:bg-white/25',
}
</script>

<template>
  <button
    v-if="supported && spoken"
    type="button"
    :aria-label="`${active ? 'Stop' : label}: ${spoken}`"
    :title="active ? 'Stop' : label"
    :class="[
      'inline-grid shrink-0 place-items-center rounded-full transition-colors',
      sizeClass[size],
      active ? 'bg-indigo-600 text-white' : toneClass[tone],
    ]"
    @click.stop="speak(spoken, rate)"
  >
    <PauseCircleOutlined v-if="active" />
    <SoundOutlined v-else />
  </button>
</template>
