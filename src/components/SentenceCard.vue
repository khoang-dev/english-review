<script setup lang="ts">
import { computed } from 'vue'
import { DownOutlined } from '@ant-design/icons-vue'
import AppCard from './ui/AppCard.vue'
import CategoryPill from './CategoryPill.vue'
import HighlightText from './HighlightText.vue'
import IssueList from './IssueList.vue'
import CorrectedSentence from './review/CorrectedSentence.vue'
import type { CategoryKey, Sentence } from '@/types/lesson'

const props = defineProps<{ sentence: Sentence }>()

const open = defineModel<boolean>('open', { default: false })

const sentenceCategories = computed(() => [
  ...new Set(
    props.sentence.issues.flatMap((i): CategoryKey[] =>
      i.category && i.type !== 'correct' ? [i.category] : [],
    ),
  ),
])
</script>

<template>
  <AppCard as="article">
    <div class="flex flex-col gap-2">
      <div class="flex flex-wrap items-center gap-1.5">
        <h4 class="mr-1 text-sm font-extrabold text-slate-600">{{ sentence.label }}</h4>
        <CategoryPill v-for="key in sentenceCategories" :key="key" :category="key" />
      </div>
      <p class="text-lg leading-relaxed font-semibold text-slate-900">
        <HighlightText :text="sentence.original" :phrases="sentence.highlights" />
      </p>
    </div>

    <template v-if="open">
      <CorrectedSentence :sentence="sentence" />
      <IssueList :issues="sentence.issues" />
    </template>

    <button
      type="button"
      class="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-50 px-3 text-sm font-bold text-brand-700 transition-colors hover:bg-brand-100 active:bg-brand-200"
      :aria-expanded="open"
      @click="open = !open"
    >
      {{ open ? 'Hide correction' : 'Show correction' }}
      <DownOutlined :class="['text-xs transition-transform', open && 'rotate-180']" />
    </button>
  </AppCard>
</template>
