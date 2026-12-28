<script setup lang="ts">
import { computed } from 'vue'
import { CheckCircleFilled, CheckOutlined } from '@ant-design/icons-vue'
import { useProgress } from '@/composables/useProgress'
import type { ReviewDayInfo } from '@/composables/useReviewDays'
import { exerciseCount, filterExercises } from '@/data/exercises'
import { formatLongDate } from '@/utils/date'
import type { Exercise, ExerciseSet, PracticeTab } from '@/types/exercise'
import { canPractise, modes } from './practice/modes'
import ChecklistGroup from './review/ChecklistGroup.vue'
import type { ItemState } from './review/ChecklistGroup.vue'
import AppCard from './ui/AppCard.vue'
import ProgressBar from './ui/ProgressBar.vue'

/** End of a daily-review day: exactly what is left to practise, and marking it as studied. */
const props = defineProps<{ info: ReviewDayInfo }>()

const emit = defineEmits<{ practice: [set: ExerciseSet, tab?: PracticeTab] }>()

const { setReviewed, stat } = useProgress()

const done = computed(() => props.info.status === 'done')
const percent = computed(() =>
  props.info.total ? (props.info.practised / props.info.total) * 100 : 0,
)

function stateOf(id: string): ItemState {
  const saved = stat(id)
  return !saved ? 'new' : saved.known ? 'known' : 'wrong'
}

const order: Record<ItemState, number> = { new: 0, wrong: 1, known: 2 }
const groups = computed(() =>
  modes
    .map((mode) => ({
      mode,
      items: props.info.exercises[mode.tab]
        .map((exercise: Exercise) => ({ exercise, state: stateOf(exercise.id) }))
        .sort((a, b) => order[a.state] - order[b.state]),
    }))
    .filter((group) => group.items.length),
)
/** The first kind with something not done yet (else something wrong) starts open. */
const firstLeft = computed(
  () =>
    (
      groups.value.find((group) => group.items[0]?.state === 'new') ??
      groups.value.find((group) => group.items[0]?.state === 'wrong')
    )?.mode.tab,
)

/** The day's exercises in `state` that can be practised in this browser. */
function inState(state: ItemState): ExerciseSet {
  const set = filterExercises(props.info.exercises, ({ id }) => stateOf(id) === state)
  return canPractise('dictation') ? set : { ...set, dictation: [], speaking: [] }
}
const fresh = computed(() => inState('new'))
const wrong = computed(() => inState('wrong'))
const freshCount = computed(() => exerciseCount(fresh.value))
const wrongCount = computed(() => exerciseCount(wrong.value))

function practiseSome(tab: PracticeTab, exercises: Exercise[]) {
  const wanted = new Set(exercises.map((exercise) => exercise.id))
  emit(
    'practice',
    filterExercises(props.info.exercises, ({ id }) => wanted.has(id)),
    tab,
  )
}

const title = computed(() => {
  if (done.value) return 'Day reviewed, nice work!'
  return freshCount.value ? 'What is left for this day' : 'You have practised everything!'
})
</script>

<template>
  <AppCard>
    <div class="flex items-start gap-3">
      <CheckCircleFilled v-if="done" class="text-3xl text-emerald-500!" />
      <div class="min-w-0">
        <h2 class="text-xl font-extrabold text-slate-900">{{ title }}</h2>
        <p class="mt-0.5 text-sm text-slate-600">
          <template v-if="done && info.doneOn">
            Marked on {{ formatLongDate(info.doneOn) }}.
          </template>
          {{ info.practised }} of {{ info.total }} exercises practised.
          <template v-if="wrongCount">
            {{ wrongCount }} {{ wrongCount === 1 ? 'was' : 'were' }} wrong last time.
          </template>
        </p>
      </div>
    </div>

    <ProgressBar
      :percent="percent"
      label="Exercises practised"
      :tone="done ? 'success' : 'brand'"
    />

    <ul class="flex flex-col gap-2">
      <ChecklistGroup
        v-for="group in groups"
        :key="group.mode.tab"
        :mode="group.mode"
        :items="group.items"
        :start-open="!done && group.mode.tab === firstLeft"
        @practice="practiseSome(group.mode.tab, $event)"
      />
    </ul>

    <div class="flex flex-col gap-2">
      <a-button
        v-if="freshCount"
        :type="done ? 'default' : 'primary'"
        size="large"
        block
        @click="emit('practice', fresh)"
      >
        Practise the {{ freshCount }} left
      </a-button>
      <a-button v-if="wrongCount" size="large" block @click="emit('practice', wrong)">
        {{ wrongCount === 1 ? 'Try the one you got wrong' : `Try the ${wrongCount} you got wrong` }}
        again
      </a-button>
      <a-button v-if="done" size="large" block @click="setReviewed(info.date, false)">
        Undo reviewed
      </a-button>
      <a-button
        v-else
        :type="freshCount ? 'default' : 'primary'"
        size="large"
        block
        class="flex! items-center justify-center"
        @click="setReviewed(info.date, true)"
      >
        <template #icon><CheckOutlined /></template>
        Mark as reviewed
      </a-button>
    </div>
  </AppCard>
</template>
