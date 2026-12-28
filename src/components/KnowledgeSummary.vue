<script setup lang="ts">
import { computed, ref } from 'vue'
import { DownOutlined } from '@ant-design/icons-vue'
import { categories, lessonMistakes } from '@/data/lessons'
import { exerciseCount, filterExercises, getExercises, mergeExercises } from '@/data/exercises'
import { useProgress } from '@/composables/useProgress'
import AppCard from '@/components/ui/AppCard.vue'
import MasteryRow from '@/components/plan/MasteryRow.vue'
import type { MasteryStatus } from '@/components/plan/MasteryRow.vue'
import PhraseList from '@/components/plan/PhraseList.vue'
import RuleCard from '@/components/plan/RuleCard.vue'
import type { CategoryKey, FocusPoint, Lesson } from '@/types/lesson'
import type { ExerciseSet } from '@/types/exercise'

/**
 * What still needs reviewing across `lessons`: mastery per mistake type (from practice
 * results), the rules behind the weakest types and the phrases not mastered yet.
 */
const props = withDefaults(
  defineProps<{
    lessons: Lesson[]
    title?: string
    compact?: boolean
    /** Hide key rules and phrases (when the page already shows them, e.g. inside a lesson). */
    barsOnly?: boolean
  }>(),
  { title: 'What to review', compact: false, barsOnly: false },
)

defineEmits<{ practice: [set: ExerciseSet] }>()

const { needsReview } = useProgress()

const exercises = computed(() => mergeExercises(props.lessons.map(getExercises)))
const allItems = computed(() => [
  ...exercises.value.flashcards,
  ...exercises.value.quiz,
  ...exercises.value.blanks,
  ...exercises.value.rewrite,
])

// Dictation and speaking are not mistakes to fix: they stay out of the mastery count
const toReview = computed(() => ({
  ...filterExercises(exercises.value, (e) => needsReview(e.id)),
  dictation: [],
  speaking: [],
}))
const toReviewCount = computed(() => exerciseCount(toReview.value))
const mastery = computed(() => {
  const total = allItems.value.length
  return total ? Math.round(((total - toReviewCount.value) / total) * 100) : 0
})

interface CategoryRow {
  key: CategoryKey
  mistakes: number
  items: number
  known: number
  percent: number
  status: MasteryStatus
}

const rows = computed<CategoryRow[]>(() => {
  const byKey = new Map<CategoryKey, CategoryRow>()
  const row = (key: CategoryKey) => {
    if (!byKey.has(key)) {
      byKey.set(key, { key, mistakes: 0, items: 0, known: 0, percent: 0, status: 'review' })
    }
    return byKey.get(key)!
  }
  for (const lesson of props.lessons) {
    for (const mistake of lessonMistakes(lesson)) row(mistake.category).mistakes++
  }
  for (const item of allItems.value) {
    if (!item.category) continue
    const r = row(item.category)
    r.items++
    if (!needsReview(item.id)) r.known++
  }
  for (const r of byKey.values()) {
    r.percent = r.items ? Math.round((r.known / r.items) * 100) : 0
    r.status = r.percent >= 85 ? 'solid' : r.percent >= 50 ? 'improving' : 'review'
  }
  // Weakest first, then the most frequent mistakes
  return [...byKey.values()].sort((a, b) => a.percent - b.percent || b.mistakes - a.mistakes)
})

// Say the status once when it's the same for every type
const sameStatus = computed(() => new Set(rows.value.map((r) => r.status)).size === 1)
const sameStatusText: Record<MasteryStatus, string> = {
  review: 'All of these need more practice.',
  improving: 'All of these are improving.',
  solid: 'All of these are solid.',
}

// The weakest types first; the rest open on request
const SHORT_LIST = 4
const showAll = ref(false)
const shownRows = computed(() => (showAll.value ? rows.value : rows.value.slice(0, SHORT_LIST)))

const weakKeys = computed(
  () => new Set(rows.value.filter((r) => r.status !== 'solid').map((r) => r.key)),
)

// Rules behind the weak mistake types, weakest type first
const rules = computed(() => {
  const order = rows.value.map((r) => r.key)
  const seen = new Set<string>()
  const result: FocusPoint[] = []
  for (const lesson of props.lessons) {
    for (const point of lesson.focusPoints) {
      if (weakKeys.value.has(point.category) && !seen.has(point.title)) {
        seen.add(point.title)
        result.push(point)
      }
    }
  }
  result.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category))
  return result.slice(0, props.compact ? 2 : 4)
})

// Flashcards not mastered yet = the phrases to remember
const phrases = computed(() => toReview.value.flashcards.slice(0, props.compact ? 4 : 8))
</script>

<template>
  <AppCard :title="title">
    <template v-if="allItems.length" #action>
      <p class="text-right">
        <span class="block text-xl leading-tight font-extrabold text-brand-700">
          {{ mastery }}%
        </span>
        <span class="text-xs text-slate-600">mastered</span>
      </p>
    </template>

    <p class="-mt-3 text-sm text-slate-600">
      <template v-if="toReviewCount">
        {{ toReviewCount }} of {{ allItems.length }} items still need practice.
      </template>
      <template v-else-if="allItems.length">Everything here is mastered. Great job!</template>
      <template v-else>Nothing to review yet.</template>
    </p>

    <!-- Outlined: the page's own main action stays the only solid button -->
    <a-button
      v-if="toReviewCount"
      type="primary"
      ghost
      size="large"
      block
      @click="$emit('practice', toReview)"
    >
      Practise {{ toReviewCount }} weak {{ toReviewCount === 1 ? 'item' : 'items' }}
    </a-button>

    <!-- Mastery per mistake type -->
    <div v-if="rows.length" class="flex flex-col gap-3">
      <div>
        <h3 class="font-bold text-slate-900">Mistake types</h3>
        <p v-if="sameStatus && rows.length > 1" class="text-sm text-slate-600">
          {{ sameStatusText[rows[0]!.status] }}
        </p>
      </div>
      <ul class="flex flex-col gap-3">
        <MasteryRow
          v-for="row in shownRows"
          :key="row.key"
          :label="categories[row.key].label"
          :mistakes="row.mistakes"
          :percent="row.percent"
          :status="row.status"
          :show-status="!sameStatus || rows.length === 1"
        />
      </ul>
      <button
        v-if="rows.length > SHORT_LIST"
        type="button"
        class="-my-1 flex min-h-11 items-center justify-center gap-1.5 text-sm font-bold text-brand-700"
        :aria-expanded="showAll"
        @click="showAll = !showAll"
      >
        {{ showAll ? 'Show fewer' : `Show all ${rows.length} types` }}
        <DownOutlined :class="['text-xs transition-transform', showAll && 'rotate-180']" />
      </button>
    </div>

    <div v-if="!barsOnly && rules.length" class="flex flex-col gap-2">
      <h3 class="font-bold text-slate-900">Key rules</h3>
      <ul class="flex flex-col gap-2">
        <RuleCard v-for="rule in rules" :key="rule.title" :rule="rule" />
      </ul>
    </div>

    <div v-if="!barsOnly && phrases.length" class="flex flex-col">
      <h3 class="font-bold text-slate-900">Phrases to remember</h3>
      <PhraseList :phrases="phrases" />
    </div>
  </AppCard>
</template>
