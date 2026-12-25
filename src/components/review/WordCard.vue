<script setup lang="ts">
import { computed } from 'vue'
import { ArrowRightOutlined, EyeOutlined } from '@ant-design/icons-vue'
import AppCard from '@/components/ui/AppCard.vue'
import SpeakButton from '../SpeakButton.vue'
import type { VocabWord } from '@/types/vocabulary'

const props = defineProps<{
  word: VocabWord
  /** Self-test: cover everything but the word. */
  covered?: boolean
}>()

defineEmits<{ reveal: [] }>()

/** The word split around its `focus` part (first match, case-insensitive). */
const parts = computed<{ text: string; focus: boolean }[]>(() => {
  const { word, focus } = props.word
  const at = focus ? word.toLowerCase().indexOf(focus.toLowerCase()) : -1
  if (!focus || at < 0) return [{ text: word, focus: false }]
  const end = at + focus.length
  return [
    { text: word.slice(0, at), focus: false },
    { text: word.slice(at, end), focus: true },
    { text: word.slice(end), focus: false },
  ].filter((part) => part.text)
})
</script>

<template>
  <AppCard as="li">
    <div class="flex items-start gap-2">
      <div class="min-w-0 flex-1">
        <h4 class="text-xl font-extrabold break-words text-slate-900">
          <template v-for="(part, i) in parts" :key="i">
            <span v-if="part.focus" class="text-brand-600 uppercase">{{ part.text }}</span>
            <template v-else>{{ part.text }}</template>
          </template>
        </h4>
        <p class="text-sm text-slate-600">
          {{ word.pos }}<template v-if="word.ipa"> · /{{ word.ipa }}/</template>
        </p>
      </div>
      <SpeakButton :text="word.word" label="Say" class="bg-brand-50" />
    </div>

    <button
      v-if="covered"
      type="button"
      class="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-brand-50 px-3 text-sm font-bold text-brand-700 hover:bg-brand-100 active:bg-brand-200"
      @click="$emit('reveal')"
    >
      <EyeOutlined /> Show the meaning
    </button>
    <template v-else>
      <p class="text-base font-bold text-slate-800">{{ word.meaning }}</p>

      <div v-if="word.example" class="flex items-center gap-1 rounded-2xl bg-canvas py-2 pr-1 pl-4">
        <p class="min-w-0 flex-1 text-base leading-relaxed text-slate-700">{{ word.example }}</p>
        <SpeakButton :text="word.example" label="Listen to the example" />
      </div>

      <ol
        v-if="word.family?.length"
        class="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-slate-600"
        aria-label="Word family"
      >
        <li v-for="form in word.family" :key="form.word" class="flex items-center gap-1.5">
          <span
            ><span class="font-bold text-slate-800">{{ form.word }}</span> ({{ form.pos }})<template
              v-if="form.meaning"
              >: {{ form.meaning }}</template
            ></span
          >
          <ArrowRightOutlined class="text-xs" />
        </li>
        <li class="font-bold text-brand-700">{{ word.word }}</li>
      </ol>
      <p v-if="word.note" class="text-sm leading-relaxed text-slate-600">{{ word.note }}</p>
    </template>
  </AppCard>
</template>
