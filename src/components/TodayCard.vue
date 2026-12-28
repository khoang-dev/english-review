<script setup lang="ts">
import { computed, ref } from 'vue'
import { BellOutlined } from '@ant-design/icons-vue'
import { message } from 'ant-design-vue'
import { dailyCourseGoal, nextPart } from '@/data/courses'
import { useProgress } from '@/composables/useProgress'
import { useReviewDays } from '@/composables/useReviewDays'
import { partKey, useCourses } from '@/composables/useCourses'
import { todayKey } from '@/utils/date'
import { PLAN_END } from '@/utils/plan'
import { DAILY_GOAL } from '@/utils/goal'
import AppCard from '@/components/ui/AppCard.vue'
import ReviewBacklog from '@/components/plan/ReviewBacklog.vue'
import ReminderModal from '@/components/plan/ReminderModal.vue'
import TodayTask from '@/components/plan/TodayTask.vue'
import { dayLabel, dayRoute } from '@/components/plan/dayLabel'
import { useSessionPlan } from '@/components/practice/useSessionPlan'
import type { Exercise } from '@/types/exercise'

/**
 * What to do today, in one place: a session of due and new exercises, one daily-review day,
 * and enough course parts to finish the current course by the deadline. The first step not done yet is the current one and
 * gets the only primary button.
 */
const emit = defineEmits<{ session: [exercises: Exercise[]] }>()

const today = todayKey()
const { doneToday, reviewedDays } = useProgress()
const { days } = useReviewDays()
const { state: courses, saving, canEdit, setPart } = useCourses()

/* ---------- 1. Session ---------- */
const { plan, start } = useSessionPlan()
const goalMet = computed(() => doneToday.value >= DAILY_GOAL)
const hasMore = computed(() => plan.value.due.length + plan.value.fresh.length > 0)
const sessionDetail = computed(() => {
  const { due, fresh } = plan.value
  const parts = [due.length && `${due.length} to review`, fresh.length && `${fresh.length} new`]
  return hasMore.value ? parts.filter(Boolean).join(', ') : 'Everything is practised for now'
})

/* ---------- 2. Daily review ---------- */
const pastDays = computed(() => days.value.filter((day) => day.date <= today))
const reviewedCount = computed(() => pastDays.value.filter((d) => d.status === 'done').length)
// Oldest first: work through the backlog in order
const todo = computed(() => pastDays.value.filter((d) => d.status !== 'done'))
const nextDay = computed(() => todo.value[0])
/** One day a day is enough; the rest of the backlog stays listed. */
const reviewedToday = computed(() => [...reviewedDays.value.values()].includes(today))

/* ---------- 3. Course ---------- */
const next = computed(() => nextPart(courses.courses))
const courseGoal = computed(() => dailyCourseGoal(courses.courses, today, PLAN_END))
const markingNext = computed(() => !!next.value && saving.value.has(partKey(next.value)))

async function markNextDone() {
  const part = next.value
  if (!part) return
  try {
    await setPart({ ...part, completed: true })
    message.success(`${part.label} done`)
  } catch {
    message.error('Could not save — check your connection and sync key')
  }
}

/* ---------- The checklist ---------- */
type StepKey = 'session' | 'day' | 'course'

const steps = computed(() => {
  const list: { key: StepKey; title: string; detail: string; done: boolean }[] = [
    {
      key: 'session',
      title: `Today's session: ${Math.min(doneToday.value, DAILY_GOAL)} of ${DAILY_GOAL}`,
      detail: `${goalMet.value ? 'Goal reached. Want more? ' : ''}${sessionDetail.value}.`,
      done: goalMet.value || !hasMore.value,
    },
    {
      key: 'day',
      title: nextDay.value
        ? `Daily review: ${dayLabel(nextDay.value.date)}`
        : 'Daily review up to date',
      detail: nextDay.value
        ? `${nextDay.value.practised} of ${nextDay.value.total} exercises practised. ${reviewedCount.value} of ${pastDays.value.length} days reviewed.`
        : `All ${pastDays.value.length} days reviewed.`,
      done: !nextDay.value || reviewedToday.value,
    },
    {
      key: 'course',
      title: courseGoal.value
        ? `${courseGoal.value.course}: ${courseGoal.value.doneToday} of ${courseGoal.value.perDay} ${courseGoal.value.perDay === 1 ? 'part' : 'parts'} today`
        : 'All course parts done',
      detail: next.value
        ? `Next: ${next.value.label}`
        : 'You finished the whole course. Well done!',
      done: !courseGoal.value || courseGoal.value.doneToday >= courseGoal.value.perDay,
    },
  ]
  const current = list.find((step) => !step.done)
  return list.map((step) => ({
    ...step,
    state: step.done
      ? ('done' as const)
      : step === current
        ? ('current' as const)
        : ('later' as const),
  }))
})

const reminderOpen = ref(false)

const doneCount = computed(() => steps.value.filter((step) => step.done).length)
</script>

<template>
  <AppCard title="Today">
    <template #action>
      <span class="text-sm font-bold text-slate-600">{{ doneCount }} of 3 done</span>
    </template>

    <ol class="-mx-1 flex flex-col gap-1 sm:-mx-2">
      <TodayTask
        v-for="(step, i) in steps"
        :key="step.key"
        :step="i + 1"
        :title="step.title"
        :detail="step.detail"
        :state="step.state"
      >
        <template v-if="!step.done && (step.key !== 'course' || canEdit)" #action>
          <a-button
            v-if="step.key === 'session'"
            type="primary"
            size="large"
            block
            @click="emit('session', start())"
          >
            {{ doneToday ? 'Continue' : 'Start' }}
          </a-button>
          <RouterLink
            v-else-if="step.key === 'day' && nextDay"
            :to="dayRoute(nextDay.date)"
            :class="[
              'flex h-12 items-center justify-center rounded-xl px-4 transition-colors',
              step.state === 'current'
                ? 'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800'
                : 'border border-slate-300 bg-white text-slate-800 hover:border-brand-500 hover:text-brand-600 active:bg-brand-50',
            ]"
          >
            {{ step.state === 'current' ? `Review ${dayLabel(nextDay.date)}` : 'Open' }}
          </RouterLink>
          <a-button
            v-else
            :type="step.state === 'current' ? 'primary' : 'default'"
            size="large"
            block
            :loading="markingNext"
            @click="markNextDone"
          >
            Mark done
          </a-button>
        </template>

        <a-button
          v-if="step.key === 'session' && goalMet && hasMore"
          size="large"
          block
          @click="emit('session', start())"
        >
          Another session
        </a-button>
        <ReviewBacklog v-if="step.key === 'day' && todo.length > 1" :days="todo" />
        <p v-if="step.key === 'course' && next && !canEdit" class="ps-12 text-sm text-slate-600">
          Enter the sync key (cloud button) to tick parts here.
        </p>
      </TodayTask>
    </ol>

    <button
      type="button"
      class="-my-1 flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold text-brand-700 hover:bg-brand-50 active:bg-brand-100"
      @click="reminderOpen = true"
    >
      <BellOutlined /> Set a daily reminder
    </button>
    <ReminderModal v-model:open="reminderOpen" />
  </AppCard>
</template>
