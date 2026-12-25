<script setup lang="ts">
import { computed, ref } from 'vue'
import SentenceCard from '../SentenceCard.vue'
import type { Sentence } from '@/types/lesson'

/** Your sentences with the corrections folded, so you can look for the mistakes first. */
const props = defineProps<{ sentences: Sentence[] }>()

const open = ref(new Set<string>())
const allOpen = computed(() => open.value.size === props.sentences.length)

function setOpen(label: string, value: boolean) {
  const next = new Set(open.value)
  if (value) next.add(label)
  else next.delete(label)
  open.value = next
}

function toggleAll() {
  open.value = allOpen.value ? new Set() : new Set(props.sentences.map((s) => s.label))
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex items-center justify-between gap-3 pl-1">
      <p class="text-sm text-slate-600">Can you spot the mistakes before you look?</p>
      <button
        type="button"
        class="min-h-11 shrink-0 rounded-xl px-3 text-sm font-bold text-brand-700 hover:bg-brand-100 active:bg-brand-200"
        @click="toggleAll"
      >
        {{ allOpen ? 'Hide all' : 'Show all' }}
      </button>
    </div>
    <SentenceCard
      v-for="sentence in sentences"
      :key="sentence.label"
      :sentence="sentence"
      :open="open.has(sentence.label)"
      @update:open="setOpen(sentence.label, $event)"
    />
  </div>
</template>
