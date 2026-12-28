<script setup lang="ts">
import { computed } from 'vue'
import { AudioOutlined, CheckOutlined, RedoOutlined } from '@ant-design/icons-vue'
import { useProgress } from '@/composables/useProgress'
import { useRecorder } from '@/composables/useRecorder'
import { useSpeech } from '@/composables/useSpeech'
import { shuffle } from '@/utils/text'
import SpeakButton from '../SpeakButton.vue'
import ExerciseShell from './ExerciseShell.vue'
import ProgressHeader from './ProgressHeader.vue'
import RoundNav from './RoundNav.vue'
import RoundResult from './RoundResult.vue'
import { useRound } from './useRound'
import type { SpeakingExercise } from '@/types/exercise'

/** Listen to a sentence, say it, then compare your recording with the model and judge it. */
const props = defineProps<{ items: SpeakingExercise[] }>()

const { record } = useProgress()
const { stop: stopReading } = useSpeech()
const recorder = useRecorder()
const { state, url } = recorder
const round = useRound(props.items)
const { index, total, item, score, missed, canGoBack } = round

const recording = computed(() => state.value === 'recording')
/** Without a microphone you can still say it aloud and judge that. */
const canJudge = computed(() => !recording.value && (!!url.value || state.value === 'failed'))

function toggleRecording() {
  if (recording.value) return recorder.stop()
  // Otherwise the model sentence ends up in the recording
  stopReading()
  void recorder.start()
}

function go(move: () => void) {
  recorder.clear()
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
  <ExerciseShell v-if="item" :revealed="!!url">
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
        :disabled="state === 'starting'"
        :class="[
          'grid size-20 place-items-center rounded-full text-4xl text-white transition-colors',
          recording
            ? 'animate-pulse bg-rose-600 hover:bg-rose-700 motion-reduce:animate-none'
            : 'bg-brand-600 hover:bg-brand-700 active:bg-brand-800',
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
        :src="url"
        controls
        data-answer
        class="w-full scroll-mb-36"
        aria-label="Your recording"
      />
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
