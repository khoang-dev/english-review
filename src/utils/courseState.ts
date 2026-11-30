import type { Course, CourseState, PartChange, Snapshot } from '../types/course.js'

/**
 * Pure course-progress logic shared by the app (src/composables/useCourses.ts) and the Vercel
 * function (api/courses.ts). Relative `.js` imports so the function's NodeNext build resolves them.
 */

export function completedCount(courses: Course[]): number {
  return courses.reduce(
    (sum, course) =>
      sum +
      course.weeks.reduce(
        (weekSum, week) =>
          weekSum + [...week.platform, ...week.doc].filter((part) => part.completed).length,
        0,
      ),
    0,
  )
}

/**
 * The state with one part ticked or unticked and the change's day snapshot set to the new
 * completed total; null when the part doesn't exist. Doesn't modify `state`.
 */
export function applyPartChange(state: CourseState, change: PartChange): CourseState | null {
  // JSON copy, not structuredClone: the app passes a Vue reactive proxy, which can't be cloned
  const courses = JSON.parse(JSON.stringify(state.courses)) as Course[]
  const week = courses
    .find((course) => course.name === change.course)
    ?.weeks.find((w) => w.week === change.week)
  const part = week?.[change.section].find((p) => p.name === change.part)
  if (!part) return null
  part.completed = change.completed
  const snapshots: Snapshot[] = [
    ...state.snapshots.filter((s) => s.date !== change.date),
    { date: change.date, completed: completedCount(courses) },
  ].sort((a, b) => a.date.localeCompare(b.date))
  return { courses, snapshots }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isParts(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (part) =>
        isRecord(part) && typeof part.name === 'string' && typeof part.completed === 'boolean',
    )
  )
}

export function isCourseState(value: unknown): value is CourseState {
  if (!isRecord(value) || !Array.isArray(value.courses) || !Array.isArray(value.snapshots))
    return false
  const coursesOk = value.courses.every(
    (course) =>
      isRecord(course) &&
      typeof course.name === 'string' &&
      Array.isArray(course.weeks) &&
      course.weeks.every(
        (week) =>
          isRecord(week) &&
          typeof week.week === 'number' &&
          isParts(week.platform) &&
          isParts(week.doc),
      ),
  )
  const snapshotsOk = value.snapshots.every(
    (s) =>
      isRecord(s) &&
      typeof s.date === 'string' &&
      DATE.test(s.date) &&
      typeof s.completed === 'number',
  )
  return coursesOk && snapshotsOk
}

export function isPartChange(value: unknown): value is PartChange {
  return (
    isRecord(value) &&
    typeof value.course === 'string' &&
    typeof value.week === 'number' &&
    (value.section === 'platform' || value.section === 'doc') &&
    typeof value.part === 'string' &&
    typeof value.completed === 'boolean' &&
    typeof value.date === 'string' &&
    DATE.test(value.date)
  )
}
