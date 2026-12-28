<script setup lang="ts">
import { computed, ref } from 'vue'
import { SoundFilled } from '@ant-design/icons-vue'
import { useProgress } from '@/composables/useProgress'
import { useSpeech } from '@/composables/useSpeech'
import { compareWords, shuffle } from '@/utils/text'
import ExerciseShell from './ExerciseShell.vue'
import ProgressHeader from './ProgressHeader.vue'
import RoundNav from './RoundNav.vue'
import RoundResult from './RoundResult.vue'
import { useRound } from './useRound'
import type { DictationExercise } from '@/types/exercise'

/** Listen to a sentence read by the browser and type it; missed words are marked after checking. */
const props = defineProps<{ items: DictationExercise[] }>()

const { record } = useProgress()
const { speak, speaking } = useSpeech()
const round = useRound(props.items)
const { index, total, item, isLast, score, missed, canGoBack } = round

const typed = ref('')
const checked = ref(false)

const hasTyped = computed(() => !!typed.value.trim())
const result = computed(() => compareWords(item.value?.text ?? '', typed.value))
const missedWords = computed(() => result.value.words.filter((word) => !word.ok).length)
const perfect = computed(() => result.value.extra === 0 && missedWords.value === 0)

const message = computed(() => {
  if (perfect.value) return 'Perfect, every word is right!'
  const words = (n: number) => `${n} ${n === 1 ? 'word' : 'words'}`
  const { extra } = result.value
  if (!missedWords.value) return `Nearly! You typed ${words(extra)} too many.`
  return `${words(missedWords.value)} missed${extra ? `, ${extra} extra` : ''}. See them above.`
})

function play(rate: number) {
  if (!item.value) return
  // Same text twice would stop it (speak toggles): stop first, then read again
  if (speaking.value === item.value.text) speak(item.value.text, rate)
  speak(item.value.text, rate)
}

function check() {
  if (!hasTyped.value || !item.value || checked.value) return
  checked.value = true
  record(item.value.id, perfect.value)
  round.answer(perfect.value)
}

function go(move: () => void) {
  typed.value = ''
  checked.value = false
  move()
}
</script>

<template>
  <ExerciseShell
    v-if="item"
    :verdict="checked && hasTyped ? (perfect ? 'right' : 'wrong') : null"
    :message="message"
    :revealed="checked"
  >
    <ProgressHeader :index="index" :total="total" :score="score" :answered="checked" />

    <div class="flex flex-col items-center gap-4 rounded-3xl bg-brand-50 p-5 text-center">
      <h3 class="text-xl font-extrabold text-slate-900">Listen, then type what you hear</h3>
      <button
        type="button"
        aria-label="Play the sentence"
        class="grid size-20 place-items-center rounded-full bg-brand-600 text-4xl text-white transition-colors hover:bg-brand-700 active:bg-brand-800"
        @click="play(0.9)"
      >
        <SoundFilled />
      </button>
      <a-button size="large" @click="play(0.6)">Play slower</a-button>
    </div>

    <a-textarea
      v-model:value="typed"
      :auto-size="{ minRows: 3, maxRows: 6 }"
      placeholder="Type the sentence…"
      aria-label="What you hear"
      :readonly="checked"
      autocomplete="off"
      autocorrect="off"
      spellcheck="false"
      class="text-base!"
      @press-enter.prevent="check"
    />

    <div
      v-if="checked"
      data-answer
      class="scroll-mb-36 flex flex-col gap-2 rounded-2xl bg-canvas p-4"
    >
      <p class="text-sm font-bold text-slate-600">The sentence</p>
      <p class="text-lg leading-relaxed font-semibold text-slate-900">
        <template v-for="(word, i) in result.words" :key="i">
          <span
            :class="
              !word.ok &&
              hasTyped &&
              'rounded bg-rose-100 px-1 text-rose-800 underline decoration-2 underline-offset-4'
            "
            >{{ word.word }}</span
          >{{ ' ' }}
        </template>
      </p>
      <p v-if="item.note" class="text-sm text-slate-600">{{ item.note }}</p>
    </div>

    <RoundNav
      :can-go-back="canGoBack"
      :can-skip="!checked"
      @previous="go(round.previous)"
      @skip="go(round.skip)"
    />

    <template #actions>
      <a-button v-if="checked" type="primary" size="large" block @click="go(round.next)">
        {{ isLast ? 'See results' : 'Next sentence' }}
      </a-button>
      <div v-else class="grid grid-cols-2 gap-2">
        <a-button size="large" block @click="checked = true">Show sentence</a-button>
        <a-button type="primary" size="large" block :disabled="!hasTyped" @click="check">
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
