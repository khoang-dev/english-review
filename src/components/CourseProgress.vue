<script setup lang="ts">
import { computed, ref } from 'vue'
import { EditOutlined } from '@ant-design/icons-vue'
import { courseProgress, currentCourse, overallProgress, partsToRedo } from '@/data/courses'
import { useCourses } from '@/composables/useCourses'
import { todayKey } from '@/utils/date'
import { dailyChanges, fillGaps, paceSummary, withToday } from '@/utils/pace'
import { PLAN_END } from '@/utils/plan'
import AppCard from '@/components/ui/AppCard.vue'
import ProgressBar from '@/components/ui/ProgressBar.vue'
import SegmentedTabs from '@/components/ui/SegmentedTabs.vue'
import CourseCharts from '@/components/plan/CourseCharts.vue'
import CoursePace from '@/components/plan/CoursePace.vue'
import RedoList from '@/components/plan/RedoList.vue'
import CoursePartsDrawer from '@/components/CoursePartsDrawer.vue'
import PartDetailModal from '@/components/PartDetailModal.vue'
import { useSavedChoice } from '@/components/plan/useSavedChoice'
import type { PartId } from '@/types/course'

/** Completed course parts out of all parts across ROOT, TRUNK and BULK, with the pace that finishes the current course by the deadline. */
const today = todayKey()
const { state, canEdit } = useCourses()
const overall = computed(() => overallProgress(state.courses))
const rows = computed(() =>
  state.courses.map((course) => ({ name: course.name, ...courseProgress(course) })),
)
const toRedo = computed(() => partsToRedo(state.courses))

const editing = ref(false)
const detailOpen = ref(false)
const detail = ref<PartId | null>(null)
function openPart(id: PartId) {
  detail.value = { course: id.course, week: id.week, section: id.section, part: id.part }
  detailOpen.value = true
}

// The log plus today's live count; days missing from the log reuse the previous day
const series = computed(() =>
  fillGaps(withToday(state.snapshots, { date: today, completed: overall.value.done }), today),
)
// The pace is for one course at a time: all three at once is too much to aim for
const goal = computed(() => currentCourse(state.courses))
const pace = computed(() => {
  if (!goal.value) return paceSummary(series.value, overall.value.total, PLAN_END, today)
  const { done, total } = courseProgress(goal.value)
  // The log only has totals, and courses are done in order: take off what the others make up
  const others = overall.value.done - done
  const own = series.value.map((day) => ({
    date: day.date,
    completed: Math.max(0, day.completed - others),
  }))
  return paceSummary(own, total, PLAN_END, today)
})
const days = computed(() => dailyChanges(series.value, today))

const modes = [
  { value: 'current' as const, label: 'By course' },
  { value: 'chart' as const, label: 'By day' },
]
const mode = useSavedChoice('course-progress-mode', ['current', 'chart'], 'current')
</script>

<template>
  <AppCard :title="`${overall.done} of ${overall.total} parts`">
    <template v-if="canEdit" #action>
      <a-button size="large" @click="editing = true">
        <template #icon><EditOutlined /></template>
        Edit parts
      </a-button>
    </template>

    <div class="flex items-center gap-3">
      <ProgressBar :percent="overall.percent" label="Course progress" />
      <span class="text-sm font-bold text-brand-700 tabular-nums">{{ overall.percent }}%</span>
    </div>

    <CoursePace :pace="pace" :course="goal?.name" />

    <SegmentedTabs v-model="mode" :options="modes" label="Course progress view" />

    <template v-if="mode === 'current'">
      <ul class="flex flex-col gap-3">
        <li v-for="row in rows" :key="row.name" class="flex flex-col gap-1.5">
          <div class="flex items-baseline justify-between gap-2 text-sm">
            <span class="font-bold text-slate-800">{{ row.name }}</span>
            <span class="text-slate-600 tabular-nums">
              {{ row.done }} of {{ row.total }} ·
              <strong class="font-bold text-slate-800">{{ row.percent }}%</strong>
            </span>
          </div>
          <ProgressBar :percent="row.percent" :label="row.name" tone="success" size="sm" />
        </li>
      </ul>
      <p v-if="!canEdit" class="text-sm text-slate-600">
        Enter the sync key (cloud button) to tick parts and add notes.
      </p>
      <RedoList v-if="toRedo.length" :items="toRedo" @open="openPart" />
    </template>
    <CourseCharts v-else :days="days" :total="overall.total" :pace="pace" />

    <CoursePartsDrawer v-model:open="editing" />
    <PartDetailModal :id="detail" v-model:open="detailOpen" />
  </AppCard>
</template>
