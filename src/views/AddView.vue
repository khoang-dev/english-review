<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { message } from 'ant-design-vue'
import { DeleteOutlined, ExperimentOutlined, SaveOutlined } from '@ant-design/icons-vue'
import { useContent } from '@/composables/useContent'
import { ApiError, AuthError } from '@/utils/api'
import { formatLongDate, formatShortDate, todayKey } from '@/utils/date'
import { reviewRoute } from '@/router/tabs'
import LessonReview from '@/components/LessonReview.vue'
import VocabularyReview from '@/components/VocabularyReview.vue'
import AppCard from '@/components/ui/AppCard.vue'
import SegmentedTabs from '@/components/ui/SegmentedTabs.vue'
import PracticeDrawer from '@/components/practice/PracticeDrawer.vue'
import type { ExerciseSet, PracticeTab } from '@/types/exercise'
import type { Lesson } from '@/types/lesson'
import type { VocabDay } from '@/types/vocabulary'

/**
 * Add a writing correction or new words: Claude drafts them (api/generate.ts), you check the
 * preview, then save (api/content.ts) and they show in the daily review like committed ones.
 */
const {
  added,
  canAdd,
  generateLesson,
  generateVocab,
  saveLesson,
  saveVocab,
  removeLesson,
  removeVocab,
} = useContent()

type Kind = 'lesson' | 'vocab'
const kinds: { value: Kind; label: string }[] = [
  { value: 'lesson', label: 'Writing' },
  { value: 'vocab', label: 'Vocabulary' },
]
const kind = ref<Kind>('lesson')

// The daily review links here with the day you were looking at
const route = useRoute()
const queryDate = route.query.date
const date = ref(
  typeof queryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(queryDate) ? queryDate : todayKey(),
)
const title = ref('')
const text = ref('')
const wordsText = ref('')
const context = ref('')

const words = computed(() =>
  wordsText.value
    .split(/\n|;/)
    .map((w) => w.trim())
    .filter(Boolean),
)

const generating = ref(false)
const saving = ref(false)
const error = ref('')
const lessonDraft = ref<Lesson | null>(null)
const vocabDraft = ref<VocabDay | null>(null)

const canGenerate = computed(
  () =>
    canAdd.value &&
    !!date.value &&
    (kind.value === 'lesson' ? !!text.value.trim() : words.value.length > 0),
)

function describe(e: unknown): string {
  if (e instanceof AuthError) return 'Wrong sync key. Check it in the cloud button.'
  if (e instanceof ApiError) return e.message
  return navigator.onLine ? 'Something went wrong. Try again.' : 'You are offline.'
}

async function generate() {
  error.value = ''
  generating.value = true
  try {
    const titleValue = title.value.trim() || undefined
    if (kind.value === 'lesson') {
      lessonDraft.value = await generateLesson({
        text: text.value,
        date: date.value,
        title: titleValue,
      })
      vocabDraft.value = null
    } else {
      vocabDraft.value = await generateVocab({
        words: words.value,
        date: date.value,
        title: titleValue,
        context: context.value.trim() || undefined,
      })
      lessonDraft.value = null
    }
  } catch (e) {
    error.value = describe(e)
  } finally {
    generating.value = false
  }
}

function discard() {
  lessonDraft.value = null
  vocabDraft.value = null
}

async function save() {
  saving.value = true
  try {
    if (lessonDraft.value) {
      await saveLesson(lessonDraft.value)
      text.value = ''
    } else if (vocabDraft.value) {
      await saveVocab(vocabDraft.value)
      wordsText.value = ''
      context.value = ''
    }
    message.success('Saved. It now shows in the daily review')
    title.value = ''
    discard()
  } catch (e) {
    message.error(describe(e))
  } finally {
    saving.value = false
  }
}

async function remove(action: () => Promise<void>) {
  try {
    await action()
    message.success('Removed')
  } catch (e) {
    message.error(describe(e))
  }
}

const drawer = ref<{ open: boolean; title: string; set: ExerciseSet | null; tab?: PracticeTab }>({
  open: false,
  title: '',
  set: null,
})
function practice(set: ExerciseSet, tab?: PracticeTab) {
  drawer.value = { open: true, title: 'Practice · preview', set, tab }
}

const sortedLessons = computed(() =>
  [...added.lessons].sort((a, b) => b.date.localeCompare(a.date)),
)
const sortedVocab = computed(() => [...added.vocab].sort((a, b) => b.date.localeCompare(a.date)))
</script>

<template>
  <div class="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4">
    <div>
      <h1 class="text-2xl font-extrabold text-slate-900">Add with Claude</h1>
      <p class="mt-1 text-base text-slate-600">
        Paste a piece of writing to get corrections, or a list of words to get cards. Check the
        preview, then save it to the day you pick.
      </p>
    </div>

    <a-alert
      v-if="!canAdd"
      type="info"
      show-icon
      message="Enter the sync key first (cloud button at the top). Drafts are made and saved on the server."
    />

    <AppCard>
      <SegmentedTabs v-model="kind" :options="kinds" label="What to add" />

      <div class="grid gap-3 sm:grid-cols-2">
        <label class="flex flex-col gap-1.5 text-sm font-bold text-slate-700">
          Day
          <a-input v-model:value="date" type="date" size="large" class="font-normal text-base!" />
        </label>
        <label class="flex flex-col gap-1.5 text-sm font-bold text-slate-700">
          Topic (optional)
          <a-input
            v-model:value="title"
            size="large"
            :maxlength="80"
            placeholder="e.g. Health & Lifestyle"
            class="font-normal text-base!"
          />
        </label>
      </div>

      <label
        v-if="kind === 'lesson'"
        class="flex flex-col gap-1.5 text-sm font-bold text-slate-700"
      >
        Your writing
        <a-textarea
          v-model:value="text"
          :auto-size="{ minRows: 6, maxRows: 16 }"
          :maxlength="8000"
          placeholder="Paste the paragraph or essay you wrote…"
          class="font-normal text-base!"
        />
      </label>

      <template v-else>
        <label class="flex flex-col gap-1.5 text-sm font-bold text-slate-700">
          Words and phrases ({{ words.length }})
          <a-textarea
            v-model:value="wordsText"
            :auto-size="{ minRows: 5, maxRows: 14 }"
            placeholder="One per line, e.g.&#10;scam&#10;fall victim to sth&#10;unauthorised"
            class="font-normal text-base!"
          />
        </label>
        <label class="flex flex-col gap-1.5 text-sm font-bold text-slate-700">
          Where they came from (optional)
          <a-textarea
            v-model:value="context"
            :auto-size="{ minRows: 2, maxRows: 8 }"
            placeholder="The reading or sentences, so meanings and examples fit"
            class="font-normal text-base!"
          />
        </label>
      </template>

      <a-button
        type="primary"
        size="large"
        block
        :loading="generating"
        :disabled="!canGenerate"
        class="flex! items-center justify-center"
        @click="generate"
      >
        <template #icon><ExperimentOutlined /></template>
        {{ generating ? 'Claude is working… (up to a minute or two)' : 'Generate with Claude' }}
      </a-button>

      <a-alert v-if="error" type="error" show-icon :message="error" />
    </AppCard>

    <section v-if="lessonDraft || vocabDraft" class="flex flex-col gap-4">
      <div
        class="sticky top-14 z-10 -mx-4 flex flex-wrap items-center justify-between gap-2 bg-canvas/90 px-4 py-2 backdrop-blur-md"
      >
        <span class="text-base font-extrabold text-slate-900">
          Preview · {{ formatShortDate((lessonDraft ?? vocabDraft)!.date) }}
        </span>
        <div class="flex gap-2">
          <a-button size="large" @click="discard">Discard</a-button>
          <a-button
            type="primary"
            size="large"
            :loading="saving"
            class="flex! items-center justify-center"
            @click="save"
          >
            <template #icon><SaveOutlined /></template>
            Save
          </a-button>
        </div>
      </div>
      <LessonReview v-if="lessonDraft" :lesson="lessonDraft" @practice="practice" />
      <VocabularyReview v-if="vocabDraft" :day="vocabDraft" @practice="practice" />
    </section>

    <AppCard v-if="sortedLessons.length || sortedVocab.length" title="Added in the app">
      <ul class="flex flex-col divide-y divide-slate-100">
        <li
          v-for="lesson in sortedLessons"
          :key="lesson.id"
          class="flex items-center justify-between gap-3 py-2"
        >
          <RouterLink :to="reviewRoute(lesson.date)" class="min-w-0 py-1">
            <span class="block truncate font-bold text-slate-900">{{ lesson.title }}</span>
            <span class="block text-sm text-slate-600">
              Writing · {{ formatLongDate(lesson.date) }} · {{ lesson.sentences.length }} sentences
            </span>
          </RouterLink>
          <a-popconfirm
            title="Remove this lesson?"
            ok-text="Remove"
            @confirm="remove(() => removeLesson(lesson.id))"
          >
            <a-button size="large" type="text" danger :aria-label="`Remove ${lesson.title}`">
              <template #icon><DeleteOutlined /></template>
            </a-button>
          </a-popconfirm>
        </li>
        <li
          v-for="day in sortedVocab"
          :key="day.date"
          class="flex items-center justify-between gap-3 py-2"
        >
          <RouterLink :to="reviewRoute(day.date)" class="min-w-0 py-1">
            <span class="block truncate font-bold text-slate-900">
              {{ day.title || 'Vocabulary' }}
            </span>
            <span class="block text-sm text-slate-600">
              {{ day.words.length }} words · {{ formatLongDate(day.date) }}
            </span>
          </RouterLink>
          <a-popconfirm
            title="Remove the words added for this day?"
            ok-text="Remove"
            @confirm="remove(() => removeVocab(day.date))"
          >
            <a-button
              size="large"
              type="text"
              danger
              :aria-label="`Remove words of ${formatShortDate(day.date)}`"
            >
              <template #icon><DeleteOutlined /></template>
            </a-button>
          </a-popconfirm>
        </li>
      </ul>
    </AppCard>

    <PracticeDrawer
      v-model:open="drawer.open"
      :title="drawer.title"
      :set="drawer.set"
      :initial-tab="drawer.tab"
    />
  </div>
</template>
