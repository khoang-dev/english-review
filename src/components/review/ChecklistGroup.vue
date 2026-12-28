<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  CheckCircleFilled,
  DownOutlined,
  ExclamationCircleFilled,
  RightOutlined,
} from '@ant-design/icons-vue'
import CategoryPill from '../CategoryPill.vue'
import ProgressBar from '../ui/ProgressBar.vue'
import { canPractise } from '../practice/modes'
import type { PracticeMode } from '../practice/modes'
import { describeExercise } from './describeExercise'
import type { Exercise } from '@/types/exercise'

export type ItemState = 'new' | 'wrong' | 'known'

/** One kind of practice in the day's checklist: how much is left, and every exercise by name. */
const props = defineProps<{
  mode: PracticeMode
  /** Exercises still to do first. */
  items: { exercise: Exercise; state: ItemState }[]
  startOpen?: boolean
}>()

const emit = defineEmits<{ practice: [exercises: Exercise[]] }>()

const open = ref(props.startOpen)
const showDone = ref(false)

const playable = computed(() => canPractise(props.mode.tab))
const fresh = computed(() => props.items.filter((item) => item.state === 'new'))
const wrong = computed(() => props.items.filter((item) => item.state === 'wrong'))
const known = computed(() => props.items.filter((item) => item.state === 'known'))
const visible = computed(() =>
  showDone.value ? props.items : props.items.filter((item) => item.state !== 'known'),
)
const practised = computed(() => props.items.length - fresh.value.length)

const summary = computed(() => {
  const parts = [
    fresh.value.length && `${fresh.value.length} to do`,
    wrong.value.length && `${wrong.value.length} to try again`,
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : 'All done'
})

const stateLabel: Record<ItemState, string> = {
  new: 'Not done yet',
  wrong: 'Wrong last time',
  known: 'Done',
}

const practiseLabel = computed(() => {
  const left = fresh.value.length || wrong.value.length
  const which = left === 1 ? 'this one' : `these ${left}`
  return fresh.value.length ? `Practise ${which}` : `Try ${which} again`
})

function practiseLeft() {
  const left = fresh.value.length ? fresh.value : wrong.value
  emit(
    'practice',
    left.map((item) => item.exercise),
  )
}
</script>

<template>
  <li class="flex min-w-0 flex-col rounded-2xl bg-canvas">
    <button
      type="button"
      class="flex min-h-16 w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left active:bg-brand-100"
      :aria-expanded="open"
      @click="open = !open"
    >
      <span
        :class="[
          'grid size-10 shrink-0 place-items-center rounded-xl bg-white text-xl',
          fresh.length || wrong.length ? 'text-brand-600' : 'text-emerald-600',
        ]"
      >
        <component :is="mode.icon" v-if="fresh.length || wrong.length" />
        <CheckCircleFilled v-else />
      </span>
      <span class="flex min-w-0 flex-1 flex-col gap-1.5">
        <span class="flex flex-wrap items-baseline justify-between gap-x-3">
          <span class="font-extrabold text-slate-900">{{ mode.label }}</span>
          <span
            :class="[
              'text-sm font-semibold',
              fresh.length || wrong.length ? 'text-slate-600' : 'text-emerald-700',
            ]"
          >
            {{ summary }}
          </span>
        </span>
        <ProgressBar
          :percent="(practised / items.length) * 100"
          :label="`${mode.label}: ${practised} of ${items.length} practised`"
          :tone="fresh.length ? 'brand' : 'success'"
          size="sm"
          class="bg-white!"
        />
      </span>
      <DownOutlined
        :class="['shrink-0 text-xs text-slate-600 transition-transform', open && 'rotate-180']"
      />
    </button>

    <div v-if="open" class="flex flex-col gap-2 px-3 pb-3">
      <p v-if="!playable" class="text-sm text-slate-600">
        This browser can't read aloud, so {{ mode.label.toLowerCase() }} needs another browser.
      </p>
      <a-button v-else-if="fresh.length || wrong.length" size="large" block @click="practiseLeft">
        {{ practiseLabel }}
      </a-button>

      <ul v-if="visible.length" class="flex flex-col gap-1">
        <li v-for="{ exercise, state } in visible" :key="exercise.id">
          <button
            type="button"
            :disabled="!playable"
            class="flex min-h-12 w-full items-start gap-2.5 rounded-xl bg-white px-3 py-2.5 text-left enabled:hover:bg-brand-50 enabled:active:bg-brand-100"
            @click="emit('practice', [exercise])"
          >
            <span class="mt-0.5 flex size-5 shrink-0 items-center justify-center">
              <CheckCircleFilled v-if="state === 'known'" class="text-lg text-emerald-500!" />
              <ExclamationCircleFilled
                v-else-if="state === 'wrong'"
                class="text-lg text-amber-500!"
              />
              <span v-else class="size-4.5 rounded-full border-2 border-slate-300" />
            </span>
            <span class="flex min-w-0 flex-1 flex-col items-start gap-1">
              <span
                :class="[
                  'max-w-full text-sm leading-snug font-semibold break-words',
                  state === 'known' ? 'text-slate-600' : 'text-slate-900',
                ]"
              >
                {{ describeExercise(exercise).title }}
              </span>
              <span
                v-if="describeExercise(exercise).detail"
                class="max-w-full text-sm leading-snug break-words text-slate-600"
              >
                {{ describeExercise(exercise).detail }}
              </span>
              <span class="flex flex-wrap items-center gap-2">
                <CategoryPill v-if="exercise.category" :category="exercise.category" />
                <span
                  :class="[
                    'text-xs font-semibold',
                    state === 'wrong'
                      ? 'text-amber-800'
                      : state === 'known'
                        ? 'text-emerald-700'
                        : 'text-slate-600',
                  ]"
                >
                  {{ stateLabel[state] }}
                </span>
              </span>
            </span>
            <RightOutlined v-if="playable" class="mt-1 shrink-0 text-xs text-slate-500!" />
          </button>
        </li>
      </ul>
      <button
        v-if="known.length"
        type="button"
        class="min-h-11 rounded-xl text-sm font-bold text-brand-700 hover:bg-brand-100 active:bg-brand-200"
        :aria-expanded="showDone"
        @click="showDone = !showDone"
      >
        {{ showDone ? 'Hide' : 'Show' }} {{ known.length }} done
      </button>
    </div>
  </li>
</template>
