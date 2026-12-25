<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CheckOutlined, FormOutlined } from '@ant-design/icons-vue'
import { courseProgress, nextPart } from '@/data/courses'
import { partKey, useCourses } from '@/composables/useCourses'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { needsRedo } from '@/utils/courseState'
import SegmentedTabs from '@/components/ui/SegmentedTabs.vue'
import PartDetailModal from '@/components/PartDetailModal.vue'
import type { CoursePart, CourseSection, PartId } from '@/types/course'

/** Every course part by week; tap one to tick it and note how it went (PartDetailModal). */
const open = defineModel<boolean>('open', { required: true })

const { state, saving } = useCourses()
const isDesktop = useMediaQuery('(min-width: 768px)')

const courseName = ref('')
// Each time the drawer opens, start on the course of the next part to do
watch(
  open,
  (isOpen) => {
    if (isOpen) courseName.value = nextPart(state.courses)?.course ?? state.courses[0]?.name ?? ''
  },
  { immediate: true },
)

const courseOptions = computed(() => state.courses.map((c) => ({ value: c.name, label: c.name })))

const course = computed(() => state.courses.find((c) => c.name === courseName.value))
const courseCount = computed(() => (course.value ? courseProgress(course.value) : undefined))
const nextWeek = computed(() => {
  const next = nextPart(state.courses)
  return next?.course === courseName.value ? next.week : undefined
})

const sections: { key: CourseSection; label: string }[] = [
  { key: 'platform', label: 'Platform' },
  { key: 'doc', label: 'Doc' },
]

const weeks = computed(() =>
  (course.value?.weeks ?? []).map((week) => {
    const parts = [...week.platform, ...week.doc]
    const done = parts.filter((part) => part.completed).length
    return { ...week, done, total: parts.length }
  }),
)

function keyOf(week: number, section: CourseSection, part: CoursePart) {
  return partKey({ course: courseName.value, week, section, part: part.name })
}

const detailOpen = ref(false)
const detail = ref<PartId | null>(null)

function openPart(week: number, section: CourseSection, part: CoursePart) {
  detail.value = { course: courseName.value, week, section, part: part.name }
  detailOpen.value = true
}

const hasNotes = (part: CoursePart) => !!(part.note || part.score || part.confidence !== undefined)
</script>

<template>
  <a-drawer
    :open="open"
    :placement="isDesktop ? 'right' : 'bottom'"
    :width="480"
    height="85%"
    title="Course parts"
    @close="open = false"
  >
    <div class="flex flex-col gap-4 pb-[env(safe-area-inset-bottom)]">
      <SegmentedTabs v-model="courseName" :options="courseOptions" label="Course" />

      <p class="text-sm text-slate-600">
        <span v-if="courseCount" class="font-bold text-slate-800">
          {{ courseName }}: {{ courseCount.done }} of {{ courseCount.total }} done.
        </span>
        Tap a part to mark it done and note how it went. Amber parts are on your "To redo" list.
      </p>

      <details
        v-for="week in weeks"
        :key="`${courseName}-${week.week}`"
        :open="week.week === nextWeek"
        class="rounded-2xl bg-canvas px-3 py-1 sm:px-4"
      >
        <summary class="flex min-h-11 cursor-pointer items-center justify-between gap-2">
          <span class="flex items-center gap-2 font-bold text-slate-900">
            Week {{ week.week }}
            <CheckOutlined v-if="week.done === week.total" class="text-emerald-600" />
          </span>
          <span class="text-sm text-slate-600 tabular-nums"
            >{{ week.done }} of {{ week.total }}</span
          >
        </summary>

        <div class="flex flex-col gap-3 pt-1 pb-3">
          <div v-for="section in sections" :key="section.key" class="flex flex-col gap-1.5">
            <span class="text-sm font-bold text-slate-600">
              {{ section.label }}
            </span>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="part in week[section.key]"
                :key="part.name"
                type="button"
                :aria-label="`${part.name}: ${part.completed ? 'done' : 'not done'}${hasNotes(part) ? ', has notes' : ''}`"
                :disabled="saving.has(keyOf(week.week, section.key, part))"
                :class="[
                  'flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors disabled:opacity-60',
                  part.completed && needsRedo(part)
                    ? 'bg-amber-200 text-amber-950 active:bg-amber-300'
                    : part.completed
                      ? 'bg-emerald-200 text-emerald-950 active:bg-emerald-300'
                      : 'bg-white text-slate-700 hover:bg-brand-50 active:bg-brand-100',
                ]"
                @click="openPart(week.week, section.key, part)"
              >
                <CheckOutlined v-if="part.completed" />
                {{ part.name }}
                <FormOutlined v-if="hasNotes(part)" class="text-xs opacity-80" />
              </button>
            </div>
          </div>
        </div>
      </details>
    </div>

    <PartDetailModal :id="detail" v-model:open="detailOpen" />
  </a-drawer>
</template>
