import { computed, reactive, watch } from 'vue'
import { todayKey } from '@/utils/date'
import { DAILY_GOAL } from '@/utils/goal'
import { isDue, schedule } from '@/utils/srs'
import type { ItemStat, ProgressState } from '@/types/progress'

/**
 * Practice progress shared by every exercise and the knowledge summary, saved in
 * localStorage and synced across devices when a sync key is set (src/composables/useSync.ts).
 * Each exercise is tracked by its stable id (src/data/exercises.ts).
 */

const STORAGE_KEY = 'english-review:progress:v1'

function load(): ProgressState {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as ProgressState | null
    if (saved?.items && Array.isArray(saved.practiceDays)) return saved
  } catch {
    // Corrupt or unavailable storage: start fresh
  }
  return { items: {}, practiceDays: [] }
}

const state = reactive<ProgressState>(load())

watch(
  state,
  (value) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    } catch {
      // Storage unavailable (e.g. private mode): progress just won't persist
    }
  },
  { deep: true },
)

function markPracticedToday() {
  const today = todayKey()
  if (!state.practiceDays.includes(today)) state.practiceDays.push(today)
  checkGoal()
}

/** Different exercises answered today; the same one again doesn't add up. */
const doneToday = computed(() => {
  const today = todayKey()
  return Object.values(state.items).filter((item) => item.last === today).length
})

/** Note the day once its goal is reached, since an item only remembers its last day. */
function checkGoal() {
  const today = todayKey()
  if (doneToday.value >= DAILY_GOAL && !state.goalDays?.includes(today))
    state.goalDays = [...(state.goalDays ?? []), today]
}

/** Record one attempt at an exercise. */
function record(id: string, correct: boolean) {
  const today = todayKey()
  const stat = schedule(
    state.items[id] ?? { right: 0, wrong: 0, last: '', known: false },
    correct,
    today,
  )
  state.items[id] = {
    ...stat,
    right: stat.right + (correct ? 1 : 0),
    wrong: stat.wrong + (correct ? 0 : 1),
    last: today,
    known: correct,
    updatedAt: Date.now(),
  }
  markPracticedToday()
}

/** Mark an item as known / not known without counting an attempt (e.g. rewrite "mastered"). */
function setKnown(id: string, known: boolean) {
  const today = todayKey()
  const stat = schedule(state.items[id] ?? { right: 0, wrong: 0, last: today, known }, known, today)
  state.items[id] = { ...stat, known, updatedAt: Date.now() }
  markPracticedToday()
}

function stat(id: string): ItemStat | undefined {
  return state.items[id]
}

/** Never practised, or the last attempt was wrong. */
function needsReview(id: string): boolean {
  return !state.items[id]?.known
}

/** Practised before and due for review today (or overdue); see src/utils/srs.ts. */
function isDueToday(id: string): boolean {
  return isDue(state.items[id], todayKey())
}

/** Mark a daily-review day as studied, or undo it. */
function setReviewed(day: string, done: boolean) {
  state.reviewed = {
    ...state.reviewed,
    [day]: { done, on: todayKey(), updatedAt: Date.now() },
  }
}

function reset() {
  state.items = {}
  state.practiceDays = []
  state.goalDays = []
  state.reviewed = {}
}

const practiceDays = computed(() => new Set(state.practiceDays))
/** Days on which the daily goal was reached. */
const goalDays = computed(() => new Set(state.goalDays))
/** Daily-review days marked as studied, with the day they were marked on. */
const reviewedDays = computed(
  () =>
    new Map(
      Object.entries(state.reviewed ?? {})
        .filter(([, mark]) => mark.done)
        .map(([day, mark]) => [day, mark.on]),
    ),
)

export function useProgress() {
  return {
    state,
    practiceDays,
    goalDays,
    doneToday,
    checkGoal,
    reviewedDays,
    record,
    setKnown,
    setReviewed,
    stat,
    needsReview,
    isDueToday,
    reset,
  }
}
