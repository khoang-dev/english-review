import { computed, reactive, ref, watch } from 'vue'
import { seedCourseState } from '@/data/courses'
import { api, syncKey } from '@/utils/api'
import { applyPartChange, applyPartNote, isCourseState } from '@/utils/courseState'
import { todayKey } from '@/utils/date'
import { findPart } from '@/data/courses'
import type { CourseState, PartChange, PartId, PartNoteChange } from '@/types/course'

/**
 * Course progress (which parts are completed, and each day's completed total). Starts from the
 * last copy saved on this device, or the one committed in src/data/courses.json; with a sync key
 * it is loaded from and saved to api/courses.ts, so parts can be ticked in the app.
 */

const CACHE_KEY = 'english-review:courses:v1'

function loadCache(): CourseState {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as unknown
    if (isCourseState(saved)) return saved
  } catch {
    // Corrupt or unavailable storage: use the committed copy
  }
  return structuredClone(seedCourseState)
}

const state = reactive<CourseState>(loadCache())
/** Parts being saved, by `partKey`. */
const saving = ref(new Set<string>())

watch(
  state,
  (value) => {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(value))
    } catch {
      // Storage unavailable: the server copy is reloaded on the next start
    }
  },
  { deep: true },
)

function replace(next: CourseState) {
  state.courses = next.courses
  state.snapshots = next.snapshots
}

export function partKey(change: PartId): string {
  return `${change.course}/${change.week}/${change.section}/${change.part}`
}

/** Reload from the server; called by each sync (src/composables/useSync.ts). */
export async function refreshCourses(): Promise<void> {
  if (!syncKey.value || saving.value.size) return
  const remote = await api<CourseState>('courses', 'GET')
  if (isCourseState(remote) && !saving.value.size) replace(remote)
}

/** Tick or untick one part: shown at once, then saved; undone if saving fails. */
async function setPart(change: Omit<PartChange, 'date'>): Promise<void> {
  const full: PartChange = { ...change, date: todayKey() }
  const optimistic = applyPartChange(state, full)
  if (!optimistic) return
  const key = partKey(change)
  saving.value = new Set(saving.value).add(key)
  replace(optimistic)
  try {
    const saved = await api<CourseState>('courses', 'PATCH', full)
    if (isCourseState(saved)) replace(saved)
  } catch (error) {
    // Put the part back; other parts saved meanwhile keep their state
    const undone = applyPartChange(state, { ...full, completed: !change.completed })
    if (undone) replace(undone)
    throw error
  } finally {
    const next = new Set(saving.value)
    next.delete(key)
    saving.value = next
  }
}

/** Save a part's score, confidence and note: shown at once, put back if saving fails. */
async function setPartNote(change: PartNoteChange): Promise<void> {
  const before = findPart(state.courses, change)
  if (!before) return
  const previous: PartNoteChange = {
    ...change,
    score: before.score ?? '',
    confidence: before.confidence ?? null,
    note: before.note ?? '',
  }
  const optimistic = applyPartNote(state, change)
  if (!optimistic) return
  const key = partKey(change)
  saving.value = new Set(saving.value).add(key)
  replace(optimistic)
  try {
    const saved = await api<CourseState>('courses', 'PATCH', change)
    if (isCourseState(saved)) replace(saved)
  } catch (error) {
    const undone = applyPartNote(state, previous)
    if (undone) replace(undone)
    throw error
  } finally {
    const next = new Set(saving.value)
    next.delete(key)
    saving.value = next
  }
}

export function useCourses() {
  return {
    state,
    saving,
    /** Parts can be ticked only with a sync key, since the server keeps the shared copy. */
    canEdit: computed(() => !!syncKey.value),
    setPart,
    setPartNote,
  }
}
