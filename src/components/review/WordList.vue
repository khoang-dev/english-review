<script setup lang="ts">
import { computed, ref } from 'vue'
import { EyeInvisibleOutlined, EyeOutlined } from '@ant-design/icons-vue'
import WordCard from './WordCard.vue'
import type { VocabWord } from '@/types/vocabulary'

/** The day's words, a few at a time, with a self-test that covers the meanings. */
const props = defineProps<{ words: VocabWord[] }>()

const PAGE = 6
const showAll = ref(false)
const visible = computed(() =>
  // Don't hide just one or two behind a button
  showAll.value || props.words.length <= PAGE + 2 ? props.words : props.words.slice(0, PAGE),
)

const covered = ref(false)
const revealed = ref(new Set<string>())

function toggleCovered() {
  covered.value = !covered.value
  revealed.value = new Set()
}

function reveal(word: string) {
  revealed.value = new Set(revealed.value).add(word)
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex items-center justify-between gap-3 pl-1">
      <h3 class="text-lg font-extrabold text-slate-900">
        {{ words.length }} {{ words.length === 1 ? 'word' : 'words' }}
      </h3>
      <button
        type="button"
        class="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-bold text-brand-700 hover:bg-brand-100 active:bg-brand-200"
        :aria-pressed="covered"
        @click="toggleCovered"
      >
        <component :is="covered ? EyeOutlined : EyeInvisibleOutlined" />
        {{ covered ? 'Show meanings' : 'Test yourself' }}
      </button>
    </div>

    <ul class="grid gap-3 md:grid-cols-2">
      <WordCard
        v-for="word in visible"
        :key="word.word"
        :word="word"
        :covered="covered && !revealed.has(word.word)"
        @reveal="reveal(word.word)"
      />
    </ul>

    <a-button v-if="visible.length < words.length" size="large" block @click="showAll = true">
      Show {{ words.length - visible.length }} more words
    </a-button>
  </div>
</template>
