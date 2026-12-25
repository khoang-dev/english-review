<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { CheckCircleFilled, CheckOutlined } from '@ant-design/icons-vue'
import { findPart, partLabel } from '@/data/courses'
import { partKey, useCourses } from '@/composables/useCourses'
import { MAX_NOTE, MAX_SCORE, needsRedo } from '@/utils/courseState'
import { formatLongDate } from '@/utils/date'
import type { PartId } from '@/types/course'

/** One course part: done or not, plus how it went (score, confidence, note) to review later. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ id: PartId | null }>()

const { state, saving, canEdit, setPart, setPartNote } = useCourses()

const part = computed(() => (props.id ? findPart(state.courses, props.id) : undefined))
const busy = computed(() => !!props.id && saving.value.has(partKey(props.id)))

const score = ref('')
const confidence = ref<number | null>(null)
const note = ref('')

// Fill the form from the saved part each time the modal opens on a part
watch(
  [open, () => props.id],
  () => {
    if (!open.value) return
    score.value = part.value?.score ?? ''
    confidence.value = part.value?.confidence ?? null
    note.value = part.value?.note ?? ''
  },
  { immediate: true },
)

const changed = computed(
  () =>
    score.value.trim() !== (part.value?.score ?? '') ||
    confidence.value !== (part.value?.confidence ?? null) ||
    note.value.trim() !== (part.value?.note ?? ''),
)

const levels = [
  { value: 1, label: 'Lost' },
  { value: 2, label: 'Shaky' },
  { value: 3, label: 'OK' },
  { value: 4, label: 'Good' },
  { value: 5, label: 'Easy' },
]

async function toggleDone() {
  if (!props.id || !part.value) return
  try {
    await setPart({ ...props.id, completed: !part.value.completed })
  } catch {
    message.error('Could not save — check your connection and sync key')
  }
}

async function save() {
  if (!props.id) return
  try {
    await setPartNote({
      ...props.id,
      score: score.value,
      confidence: confidence.value,
      note: note.value,
    })
    message.success('Notes saved')
    open.value = false
  } catch {
    message.error('Could not save — check your connection and sync key')
  }
}
</script>

<template>
  <a-modal :open="open" :footer="null" centered @cancel="open = false">
    <template #title>
      <span class="block pe-6 text-lg font-extrabold">{{ id ? partLabel(id) : '' }}</span>
    </template>
    <div v-if="part" class="flex flex-col gap-4 pt-2">
      <p v-if="!canEdit" class="rounded-2xl bg-brand-50 p-3 text-sm text-brand-900">
        Enter the sync key (cloud button) to change parts and notes.
      </p>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="flex items-center gap-2 font-bold text-slate-700">
          <CheckCircleFilled v-if="part.completed" class="text-emerald-600!" />
          <template v-if="part.completed">
            Done<template v-if="part.doneOn"> on {{ formatLongDate(part.doneOn) }}</template>
          </template>
          <template v-else>Not done yet</template>
        </span>
        <a-button
          size="large"
          :type="part.completed ? 'default' : 'primary'"
          :disabled="!canEdit"
          :loading="busy"
          @click="toggleDone"
        >
          <template v-if="!part.completed" #icon><CheckOutlined /></template>
          {{ part.completed ? 'Mark not done' : 'Mark done' }}
        </a-button>
      </div>

      <p v-if="needsRedo(part)" class="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
        On your "To redo" list. Do it again, then update the score or confidence.
      </p>

      <label class="flex flex-col gap-1.5 text-sm font-bold text-slate-700">
        Score (optional)
        <a-input
          v-model:value="score"
          size="large"
          :maxlength="MAX_SCORE"
          placeholder="e.g. 7/10, 80%, band 6"
          class="text-base! font-normal"
        />
      </label>

      <div class="flex flex-col gap-1.5">
        <span class="text-sm font-bold text-slate-700">How confident are you?</span>
        <div class="grid grid-cols-5 gap-1.5" role="group" aria-label="Confidence">
          <button
            v-for="level in levels"
            :key="level.value"
            type="button"
            :aria-pressed="confidence === level.value"
            :class="[
              'flex min-h-14 flex-col items-center justify-center rounded-2xl text-xs font-bold transition-colors',
              confidence === level.value
                ? 'bg-brand-600 text-white'
                : 'bg-canvas text-slate-700 hover:bg-brand-100 active:bg-brand-100',
            ]"
            @click="confidence = confidence === level.value ? null : level.value"
          >
            <span class="text-base">{{ level.value }}</span>
            {{ level.label }}
          </button>
        </div>
      </div>

      <label class="flex flex-col gap-1.5 text-sm font-bold text-slate-700">
        Notes (optional)
        <a-textarea
          v-model:value="note"
          :auto-size="{ minRows: 3, maxRows: 10 }"
          :maxlength="MAX_NOTE"
          placeholder="Question types you got wrong, tips, words to look up…"
          class="text-base! font-normal"
        />
      </label>

      <a-button
        type="primary"
        size="large"
        block
        :disabled="!changed || !canEdit"
        :loading="busy"
        @click="save"
      >
        Save notes
      </a-button>
    </div>
  </a-modal>
</template>
