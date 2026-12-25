<script setup lang="ts">
import { computed, ref } from 'vue'
import { getExercises } from '@/data/exercises'
import KnowledgeSummary from './KnowledgeSummary.vue'
import LessonHeader from './review/LessonHeader.vue'
import PracticeModes from './review/PracticeModes.vue'
import RuleCard from './review/RuleCard.vue'
import SentenceList from './review/SentenceList.vue'
import StrengthsCard from './review/StrengthsCard.vue'
import SegmentedTabs from './ui/SegmentedTabs.vue'
import type { Lesson } from '@/types/lesson'
import type { ExerciseSet, PracticeTab } from '@/types/exercise'

/** A corrected piece of writing: what it is, ways to practise it, and its parts in tabs. */
const props = defineProps<{ lesson: Lesson }>()

const emit = defineEmits<{ practice: [set: ExerciseSet, tab?: PracticeTab] }>()

const exercises = computed(() => getExercises(props.lesson))

type Part = 'rules' | 'sentences' | 'progress'
const part = ref<Part>('rules')
const parts = computed<{ value: Part; label: string; count?: number }[]>(() => [
  { value: 'rules', label: 'Rules', count: props.lesson.focusPoints.length },
  { value: 'sentences', label: 'Sentences', count: props.lesson.sentences.length },
  { value: 'progress', label: 'Progress' },
])
</script>

<template>
  <article class="flex flex-col gap-4">
    <LessonHeader :lesson="lesson" />
    <PracticeModes :exercises="exercises" @practice="(set, tab) => emit('practice', set, tab)" />

    <SegmentedTabs v-model="part" :options="parts" label="Parts of this lesson" />

    <div v-if="part === 'rules'" class="grid gap-3 md:grid-cols-2">
      <RuleCard v-for="rule in lesson.focusPoints" :key="rule.title" :rule="rule" />
    </div>

    <!-- v-show keeps the corrections you opened when you look at another part -->
    <SentenceList v-show="part === 'sentences'" :sentences="lesson.sentences" />

    <template v-if="part === 'progress'">
      <KnowledgeSummary
        :lessons="[lesson]"
        title="Your progress"
        compact
        bars-only
        @practice="emit('practice', $event)"
      />
      <StrengthsCard :items="lesson.strengths" />
    </template>
  </article>
</template>
