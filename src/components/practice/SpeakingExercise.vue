<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { AudioOutlined, CheckOutlined, RedoOutlined } from '@ant-design/icons-vue'
import { useProgress } from '@/composables/useProgress'
import { useRecorder } from '@/composables/useRecorder'
import { recognitionSupported, useRecognition } from '@/composables/useRecognition'
import type { RecognitionProblem } from '@/composables/useRecognition'
import { useSpeech } from '@/composables/useSpeech'
import { compareWords, shuffle } from '@/utils/text'
import SpeakButton from '../SpeakButton.vue'
import ExerciseShell from './ExerciseShell.vue'
import ProgressHeader from './ProgressHeader.vue'
import RoundNav from './RoundNav.vue'
import RoundResult from './RoundResult.vue'
import { useRound } from './useRound'
import type { SpeakingExercise } from '@/types/exercise'

/**
 * Listen to a sentence and say it: record yourself to compare with the model, or let the browser
 * check which words it understands. How it went is your own judgement.
 */
const props = defineProps<{ items: SpeakingExercise[] }>()

const { record } = useProgress()
const { stop: stopReading } = useSpeech()
const recorder = useRecorder()
const { state, url } = recorder
const round = useRound(props.items)
const { index, total, item, score, missed, canGoBack } = round

/* ---------- Pronunciation check ---------- */
const recognition = useRecognition()
const { listening, problem, heard } = recognition

/** The guess closest to the sentence: the browser's first one can be an unlucky homophone. */
const check = computed(() => {
  const text = item.value?.text
  if (!text || !heard.value) return undefined
  const guesses = heard.value.map((guess) => {
    const { words } = compareWords(text, guess)
    return { guess, words, missed: words.filter((word) => !word.ok).length }
  })
  return guesses.reduce((best, guess) => (guess.missed < best.missed ? guess : best))
})

const problemText: Record<RecognitionProblem, string> = {
  silent: 'Nothing was heard. Try again, a little louder.',
  blocked: 'The microphone is blocked. Allow it for this site in your browser.',
  unavailable: "The check doesn't work in this browser right now. Record yourself instead.",
}

function toggleCheck() {
  if (listening.value) return recognition.stop()
  // Phones give the microphone to one of the two at a time
  stopReading()
  recorder.stop()
  recognition.start()
}

/* ---------- Recording ---------- */
const recording = computed(() => state.value === 'recording')
/** Without a microphone you can still say it aloud and judge that. */
const canJudge = computed(
  () =>
    !recording.value &&
    !listening.value &&
    (!!url.value || !!check.value || state.value === 'failed'),
)

// Bring a new recording or result above the bar with the buttons
const player = ref<HTMLElement>()
const result = ref<HTMLElement>()
async function show(element: typeof player) {
  await nextTick()
  element.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}
watch(url, () => show(player))
watch(check, () => show(result))

function toggleRecording() {
  if (recording.value) return recorder.stop()
  // Otherwise the model sentence ends up in the recording
  stopReading()
  void recorder.start()
}

function go(move: () => void) {
  recorder.clear()
  recognition.clear()
  move()
}

function judge(good: boolean) {
  if (!item.value) return
  record(item.value.id, good)
  round.answer(good)
  go(round.next)
}
</script>

<template>
  <ExerciseShell v-if="item">
    <ProgressHeader :index="index" :total="total" :score="score" score-label="said well" />

    <h3 class="text-xl font-extrabold text-slate-900">Listen, then say it aloud</h3>
    <div class="flex items-start gap-2 rounded-3xl bg-brand-50 p-4">
      <div class="min-w-0 flex-1">
        <p class="text-xl leading-relaxed font-semibold break-words text-slate-900">
          {{ item.text }}
        </p>
        <p v-if="item.note" class="mt-1 text-sm text-slate-600">{{ item.note }}</p>
      </div>
      <SpeakButton :text="item.text" label="Listen to the sentence" />
    </div>

    <div class="flex flex-col items-center gap-3 text-center">
      <button
        type="button"
        :aria-label="recording ? 'Stop recording' : url ? 'Record again' : 'Record yourself'"
        :disabled="state === 'starting' || listening"
        :class="[
          'grid size-20 place-items-center rounded-full text-4xl text-white transition-colors',
          recording
            ? 'animate-pulse bg-rose-600 hover:bg-rose-700 motion-reduce:animate-none'
            : 'bg-brand-600 enabled:hover:bg-brand-700 enabled:active:bg-brand-800 disabled:opacity-40',
        ]"
        @click="toggleRecording"
      >
        <span v-if="recording" class="size-7 rounded-md bg-white" />
        <AudioOutlined v-else />
      </button>
      <p role="status" class="text-sm font-semibold text-slate-600">
        <template v-if="recording">Recording. Tap to stop.</template>
        <template v-else-if="state === 'failed'">
          The microphone isn't available. Say it aloud anyway, then judge how it went.
        </template>
        <template v-else-if="url">Compare it with the model, or tap to record again.</template>
        <template v-else>Tap to record yourself. It stays on this device.</template>
      </p>
      <audio
        v-if="url"
        ref="player"
        :src="url"
        controls
        class="w-full scroll-mb-36"
        aria-label="Your recording"
      />
    </div>

    <div v-if="recognitionSupported" class="flex flex-col gap-2">
      <a-button
        size="large"
        block
        :disabled="state === 'starting' || recording"
        :danger="listening"
        @click="toggleCheck"
      >
        {{ listening ? 'Listening. Tap when done' : 'Check my pronunciation' }}
      </a-button>
      <p v-if="problem" role="status" class="text-sm font-semibold text-amber-900">
        {{ problemText[problem] }}
      </p>
      <p v-if="!check" class="text-sm text-slate-600">
        For this check your browser may send your voice to its maker, such as Google or Apple.
      </p>
      <div
        v-else
        ref="result"
        role="status"
        class="flex scroll-mb-36 flex-col gap-2 rounded-2xl bg-canvas p-4"
      >
        <p :class="['font-bold', check.missed ? 'text-amber-900' : 'text-emerald-800']">
          {{
            check.missed
              ? `${check.missed} ${check.missed === 1 ? 'word' : 'words'} not recognised`
              : 'Every word was recognised!'
          }}
        </p>
        <p class="text-lg leading-relaxed font-semibold break-words text-slate-900">
          <template v-for="(word, i) in check.words" :key="i">
            <span
              :class="
                !word.ok &&
                'rounded bg-rose-100 px-1 text-rose-800 underline decoration-2 underline-offset-4'
              "
              >{{ word.word }}</span
            >{{ ' ' }}
          </template>
        </p>
        <p v-if="check.missed" class="text-sm break-words text-slate-600">
          Heard: "{{ check.guess }}". Listen to the marked words and try again. The browser can
          mishear too.
        </p>
      </div>
    </div>

    <RoundNav
      :can-go-back="canGoBack"
      can-skip
      @previous="go(round.previous)"
      @skip="go(round.skip)"
    />

    <template v-if="canJudge" #actions>
      <p class="text-center text-sm font-semibold text-slate-600">
        Every word clear, and as smooth as the model?
      </p>
      <div class="grid grid-cols-2 gap-2">
        <a-button
          size="large"
          block
          class="flex! items-center justify-center"
          @click="judge(false)"
        >
          <template #icon><RedoOutlined /></template>
          Not yet
        </a-button>
        <a-button
          size="large"
          type="primary"
          block
          class="flex! items-center justify-center"
          @click="judge(true)"
        >
          <template #icon><CheckOutlined /></template>
          Sounds good
        </a-button>
      </div>
    </template>
  </ExerciseShell>

  <RoundResult
    v-else
    :score="score"
    :total="total"
    :missed="missed.length"
    noun="said well"
    @retry="round.restart(missed)"
    @restart="round.restart(shuffle(items))"
  />
</template>
