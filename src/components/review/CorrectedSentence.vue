<script setup lang="ts">
import HighlightText from '../HighlightText.vue'
import SpeakButton from '../SpeakButton.vue'
import type { Sentence } from '@/types/lesson'

/** The corrected sentence with its fixes marked, and a more natural wording if there is one. */
withDefaults(defineProps<{ sentence: Sentence; title?: string }>(), { title: 'Corrected' })
</script>

<template>
  <div class="flex flex-col gap-2 rounded-2xl bg-emerald-50 p-4">
    <div class="-my-2 flex items-center justify-between gap-2">
      <p class="text-sm font-bold text-emerald-800">{{ title }}</p>
      <SpeakButton
        :text="sentence.corrected"
        label="Listen to the corrected sentence"
        tone="emerald"
      />
    </div>
    <p class="text-base leading-relaxed font-semibold text-slate-900">
      <HighlightText :text="sentence.corrected" :phrases="sentence.fixes" variant="right" />
    </p>
    <p v-if="sentence.alternative" class="text-base leading-relaxed text-slate-700">
      <span class="font-bold">More natural:</span> {{ sentence.alternative }}
    </p>
  </div>
</template>
