<script setup lang="ts">
import { computed, ref } from 'vue'
import { CheckCircleFilled, InfoCircleFilled, SoundOutlined } from '@ant-design/icons-vue'
import { useProgress } from '@/composables/useProgress'
import { useSpeech } from '@/composables/useSpeech'
import { compareWords } from '@/utils/text'
import ProgressHeader from './ProgressHeader.vue'
import type { DictationExercise } from '@/types/exercise'

/** Listen to a sentence read by the browser and type it; missed words are marked after checking. */
const props = defineProps<{ items: DictationExercise[] }>()

const { record, stat } = useProgress()
const { speak, speaking } = useSpeech()

const index = ref(0)
const answer = ref('')
const checked = ref(false)

// `index` always stays within 0..total-1
const item = computed(() => props.items[index.value]!)
const total = computed(() => props.items.length)
const knownCount = computed(() => props.items.filter((i) => stat(i.id)?.known).length)

const result = computed(() => compareWords(item.value.text, answer.value))
const perfect = computed(
  () => result.value.extra === 0 && result.value.words.every((word) => word.ok),
)
const missed = computed(() => result.value.words.filter((word) => !word.ok).length)

function play(rate: number) {
  // Same text twice would stop it (speak toggles): stop first, then read again
  if (speaking.value === item.value.text) speak(item.value.text, rate)
  speak(item.value.text, rate)
}

function check() {
  if (!answer.value.trim()) return
  checked.value = true
  record(item.value.id, perfect.value)
}

function go(step: -1 | 1) {
  index.value = (index.value + step + total.value) % total.value
  answer.value = ''
  checked.value = false
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <ProgressHeader :index="index" :total="total" :done="knownCount" done-label="right" />

    <div class="flex flex-col gap-3 rounded-2xl bg-slate-50 p-4">
      <p class="text-sm font-medium text-slate-500">Listen, then type what you hear</p>
      <div class="grid grid-cols-2 gap-2">
        <a-button type="primary" size="large" block @click="play(0.9)">
          <template #icon><SoundOutlined /></template>
          Play
        </a-button>
        <a-button size="large" block @click="play(0.6)">Slower</a-button>
      </div>
    </div>

    <a-textarea
      v-model:value="answer"
      :auto-size="{ minRows: 3, maxRows: 6 }"
      placeholder="Type the sentence…"
      :disabled="checked"
      autocomplete="off"
      autocorrect="off"
      spellcheck="false"
      class="text-base!"
      @press-enter.prevent="check"
    />

    <div v-if="!checked" class="grid grid-cols-2 gap-2">
      <a-button size="large" block @click="checked = true">Show sentence</a-button>
      <a-button type="primary" size="large" block :disabled="!answer.trim()" @click="check">
        Check
      </a-button>
    </div>

    <div v-else class="flex flex-col gap-3">
      <p
        v-if="answer.trim() && perfect"
        class="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800"
      >
        <CheckCircleFilled class="text-emerald-500!" /> Perfect — every word right.
      </p>
      <p
        v-else-if="answer.trim()"
        class="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-800"
      >
        <InfoCircleFilled class="text-amber-500!" />
        {{ missed }} {{ missed === 1 ? 'word' : 'words' }} missed<template v-if="result.extra">
          · {{ result.extra }} extra</template
        >
        — red below.
      </p>

      <div class="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
        <p class="text-[15px] leading-relaxed">
          <template v-for="(word, i) in result.words" :key="i">
            <span
              :class="
                word.ok || !answer.trim()
                  ? 'text-slate-800'
                  : 'rounded bg-red-50 px-0.5 font-semibold text-red-600'
              "
              >{{ word.word }}</span
            >{{ ' ' }}
          </template>
        </p>
        <p v-if="item.note" class="mt-2 text-sm text-slate-500">{{ item.note }}</p>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-2 border-t border-slate-100 pt-4">
      <a-button size="large" block @click="go(-1)">Previous</a-button>
      <a-button size="large" block type="primary" ghost @click="go(1)">Next</a-button>
    </div>
  </div>
</template>
