<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useProgress } from '@/composables/useProgress'
import { normalize, shuffle } from '@/utils/text'
import CategoryPill from '../CategoryPill.vue'
import SpeakButton from '../SpeakButton.vue'
import ExerciseShell from './ExerciseShell.vue'
import ProgressHeader from './ProgressHeader.vue'
import RoundResult from './RoundResult.vue'
import { useRound } from './useRound'
import type { BlankExercise } from '@/types/exercise'

const props = defineProps<{ items: BlankExercise[] }>()

const { record } = useProgress()
const round = useRound(props.items)
const { index, total, item, isLast, score, missed } = round

const inputs = ref<string[]>([])
const checked = ref(false)
const sentenceEl = ref<HTMLElement>()

// Parts with the running blank number, so each input binds to its own answer slot
const parts = computed(() => {
  let blank = 0
  return (item.value?.parts ?? []).map((part, i) =>
    'answers' in part
      ? { key: `${index.value}-${i}`, blank: blank++, answers: part.answers, text: '' }
      : { key: `${index.value}-${i}`, blank: -1, answers: [], text: part.text },
  )
})
/** The full sentence with the first accepted answer in each blank, for listening. */
const fullSentence = computed(() =>
  parts.value.map((p) => (p.blank < 0 ? p.text : (p.answers[0] ?? ''))).join(''),
)
const blankCount = computed(() => parts.value.filter((p) => p.blank >= 0).length)

const results = computed(() =>
  parts.value
    .filter((p) => p.blank >= 0)
    .map((p) => p.answers.some((a) => normalize(a) === normalize(inputs.value[p.blank] ?? ''))),
)
const allRight = computed(() => checked.value && results.value.every(Boolean))
const anyFilled = computed(() => inputs.value.some((value) => value?.trim()))

/** Input width follows the answer length (runtime value → documented :style exception). */
function widthFor(answers: string[]): string {
  const longest = Math.max(...answers.map((a) => a.length))
  return `${Math.max(5, longest + 3)}ch`
}

function focusBlank(i: number) {
  sentenceEl.value?.querySelectorAll<HTMLInputElement>('input')[i]?.focus()
}

function onEnter(blank: number) {
  if (blank < blankCount.value - 1) focusBlank(blank + 1)
  else check()
}

/** Also behind "Show answer": empty blanks count as a miss. */
function check() {
  if (checked.value || !item.value) return
  checked.value = true
  const right = results.value.every(Boolean)
  record(item.value.id, right)
  round.answer(right)
}

function retry() {
  checked.value = false
  nextTick(() => focusBlank(results.value.findIndex((r) => !r)))
}

function clear() {
  inputs.value = []
  checked.value = false
}

function next() {
  clear()
  round.next()
}

function restart(items: BlankExercise[]) {
  clear()
  round.restart(items)
}
</script>

<template>
  <ExerciseShell
    v-if="item"
    :revealed="checked"
    :verdict="checked ? (allRight ? 'right' : 'wrong') : null"
    :message="
      allRight
        ? 'All correct, well done!'
        : anyFilled
          ? 'Not quite. Check the answer above.'
          : 'Here is the answer.'
    "
  >
    <ProgressHeader :index="index" :total="total" :score="score" :answered="checked" />

    <div class="flex flex-col items-start gap-2">
      <CategoryPill v-if="item.category" :category="item.category" />
      <h3 class="text-xl font-extrabold text-slate-900">Fill in the missing words</h3>
    </div>

    <div v-if="item.hint" class="flex flex-col gap-1 rounded-2xl bg-canvas p-4">
      <p class="text-sm font-bold text-slate-600">{{ item.hintLabel ?? 'Hint' }}</p>
      <p class="text-base leading-relaxed text-slate-800">{{ item.hint }}</p>
    </div>

    <p
      ref="sentenceEl"
      class="text-lg leading-[2.8] font-semibold break-words text-slate-900 sm:text-xl sm:leading-[2.6]"
    >
      <template v-for="part in parts" :key="part.key">
        <template v-if="part.blank < 0">{{ part.text }}</template>
        <a-input
          v-else
          v-model:value="inputs[part.blank]"
          size="large"
          :readonly="checked"
          :status="checked && !results[part.blank] ? 'error' : undefined"
          :class="[
            'mx-0.5 inline-flex max-w-full align-baseline text-base! font-bold!',
            checked && results[part.blank] && 'bg-emerald-100! text-emerald-900!',
            checked && !results[part.blank] && 'bg-rose-50! text-rose-900!',
          ]"
          :style="{ width: widthFor(part.answers) }"
          :aria-label="`Blank ${part.blank + 1}`"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          @press-enter="onEnter(part.blank)"
        />
      </template>
    </p>

    <template v-if="checked">
      <div
        v-if="!allRight"
        data-answer
        class="scroll-mb-36 flex flex-col gap-1 rounded-2xl bg-emerald-50 p-4"
      >
        <p class="text-sm font-bold text-emerald-800">Answer</p>
        <p class="text-base leading-relaxed text-slate-800">
          <template v-for="part in parts" :key="part.key">
            <template v-if="part.blank < 0">{{ part.text }}</template>
            <strong v-else class="font-extrabold text-emerald-800">{{
              part.answers.join(' / ')
            }}</strong>
          </template>
        </p>
      </div>
      <div class="-my-2 flex items-center gap-1 text-sm font-semibold text-slate-600">
        <SpeakButton :text="fullSentence" label="Listen to the sentence" />
        Listen to the sentence
      </div>
    </template>

    <template #actions>
      <div v-if="checked" :class="['grid gap-2', !allRight && 'grid-cols-2']">
        <a-button v-if="!allRight" size="large" block @click="retry">Try again</a-button>
        <a-button type="primary" size="large" block @click="next">
          {{ isLast ? 'See results' : 'Next' }}
        </a-button>
      </div>
      <div v-else class="grid grid-cols-2 gap-2">
        <a-button size="large" block @click="check">Show answer</a-button>
        <a-button type="primary" size="large" block :disabled="!anyFilled" @click="check">
          Check
        </a-button>
      </div>
    </template>
  </ExerciseShell>

  <RoundResult
    v-else
    :score="score"
    :total="total"
    :missed="missed.length"
    @retry="restart(missed)"
    @restart="restart(shuffle(items))"
  />
</template>
