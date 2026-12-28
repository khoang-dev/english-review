<script setup lang="ts">
import { computed, ref } from 'vue'
import { CheckOutlined, UndoOutlined } from '@ant-design/icons-vue'
import { useProgress } from '@/composables/useProgress'
import { normalize, shuffle } from '@/utils/text'
import IssueList from '../IssueList.vue'
import CorrectedSentence from '../review/CorrectedSentence.vue'
import ExerciseShell from './ExerciseShell.vue'
import type { Verdict } from './ExerciseShell.vue'
import ProgressHeader from './ProgressHeader.vue'
import RoundNav from './RoundNav.vue'
import RoundResult from './RoundResult.vue'
import { useRound } from './useRound'
import type { RewriteExercise } from '@/types/exercise'

const props = defineProps<{ items: RewriteExercise[] }>()

const { record, setKnown, stat } = useProgress()
const round = useRound(props.items)
const { index, total, item, isLast, score, missed, canGoBack } = round

const text = ref('')
const revealed = ref(false)
const verdict = ref<Verdict | null>(null)

const isMastered = computed(() => !!item.value && !!stat(item.value.id)?.known)

function check() {
  if (!text.value.trim() || !item.value || revealed.value) return
  const { corrected, alternative } = item.value.sentence
  const matches = [corrected, alternative].some(
    (accepted) => accepted && normalize(accepted) === normalize(text.value),
  )
  record(item.value.id, matches)
  round.answer(matches)
  verdict.value = matches ? 'right' : 'close'
  revealed.value = true
}

/** Another wording can be right too, so you decide whether you know it. */
function toggleMastered() {
  if (!item.value) return
  const known = !isMastered.value
  setKnown(item.value.id, known)
  round.answer(known, true)
}

function clear() {
  text.value = ''
  revealed.value = false
  verdict.value = null
}

function go(move: () => void) {
  clear()
  move()
}
</script>

<template>
  <ExerciseShell
    v-if="item"
    :verdict="verdict"
    :revealed="revealed"
    :message="
      verdict === 'right'
        ? 'Correct, well done!'
        : 'Different from our answer. Compare the two sentences.'
    "
  >
    <ProgressHeader :index="index" :total="total" :score="score" :answered="revealed" />

    <h3 class="text-xl font-extrabold text-slate-900">Rewrite this sentence correctly</h3>
    <div class="flex flex-col gap-1 rounded-2xl bg-canvas p-4">
      <p class="text-sm font-bold text-slate-600">{{ item.sentence.label }}</p>
      <p class="text-lg leading-relaxed font-semibold text-slate-900">
        {{ item.sentence.original }}
      </p>
    </div>

    <a-textarea
      v-model:value="text"
      :auto-size="{ minRows: 3, maxRows: 6 }"
      placeholder="Type your corrected sentence…"
      aria-label="Your corrected sentence"
      :readonly="revealed"
      class="text-base!"
      @press-enter.prevent="check"
    />

    <template v-if="revealed">
      <CorrectedSentence
        data-answer
        class="scroll-mb-36"
        :sentence="item.sentence"
        title="Suggested answer"
      />
      <IssueList :issues="item.sentence.issues" />
      <a-button
        size="large"
        block
        class="flex! items-center justify-center"
        @click="toggleMastered"
      >
        <template #icon><UndoOutlined v-if="isMastered" /><CheckOutlined v-else /></template>
        {{ isMastered ? 'Mastered. Undo' : 'I know this now' }}
      </a-button>
    </template>

    <RoundNav
      :can-go-back="canGoBack"
      :can-skip="!revealed"
      @previous="go(round.previous)"
      @skip="go(round.skip)"
    />

    <template #actions>
      <a-button v-if="revealed" type="primary" size="large" block @click="go(round.next)">
        {{ isLast ? 'See results' : 'Next sentence' }}
      </a-button>
      <div v-else class="grid grid-cols-2 gap-2">
        <a-button size="large" block @click="revealed = true">Show answer</a-button>
        <a-button type="primary" size="large" block :disabled="!text.trim()" @click="check">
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
    @retry="round.restart(missed)"
    @restart="round.restart(shuffle(items))"
  />
</template>
