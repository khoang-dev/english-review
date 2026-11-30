import type {
  Course,
  CoursePart,
  CourseState,
  PartChange,
  PartId,
  PartNoteChange,
  Snapshot,
} from '../types/course.js'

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

function copyWithPart(
  state: CourseState,
  id: PartId,
): { courses: Course[]; part: CoursePart } | null {
  // JSON copy, not structuredClone: the app passes a Vue reactive proxy, which can't be cloned
  const courses = JSON.parse(JSON.stringify(state.courses)) as Course[]
  const week = courses
    .find((course) => course.name === id.course)
    ?.weeks.find((w) => w.week === id.week)
  const part = week?.[id.section].find((p) => p.name === id.part)
  return part ? { courses, part } : null
}

/**
 * The state with one part ticked or unticked and the change's day snapshot set to the new
 * completed total; null when the part doesn't exist. Doesn't modify `state`.
 */
export function applyPartChange(state: CourseState, change: PartChange): CourseState | null {
  const found = copyWithPart(state, change)
  if (!found) return null
  const { courses, part } = found
  part.completed = change.completed
  if (change.completed) part.doneOn = change.date
  else delete part.doneOn
  const snapshots: Snapshot[] = [
    ...state.snapshots.filter((s) => s.date !== change.date),
    { date: change.date, completed: completedCount(courses) },
  ].sort((a, b) => a.date.localeCompare(b.date))
  return { courses, snapshots }
}

export const MAX_NOTE = 2000
export const MAX_SCORE = 20

/** The state with one part's score, confidence and note replaced; null when it doesn't exist. */
export function applyPartNote(state: CourseState, change: PartNoteChange): CourseState | null {
  const found = copyWithPart(state, change)
  if (!found) return null
  const { courses, part } = found
  const score = change.score.trim()
  const note = change.note.trim()
  if (score) part.score = score
  else delete part.score
  if (note) part.note = note
  else delete part.note
  if (change.confidence) part.confidence = change.confidence
  else delete part.confidence
  return { courses, snapshots: state.snapshots }
}

/** A score typed as '7/10' or '70%', as 0–1; undefined for anything else (e.g. 'band 6'). */
export function scoreRatio(score: string | undefined): number | undefined {
  if (!score) return undefined
  const fraction = /^\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*$/.exec(score)
  if (fraction) {
    const total = Number(fraction[2])
    return total > 0 ? Number(fraction[1]) / total : undefined
  }
  const percent = /^\s*(\d+(?:\.\d+)?)\s*%\s*$/.exec(score)
  return percent ? Number(percent[1]) / 100 : undefined
}

/** Worth doing again: low confidence (1–2) or under 60% right. */
export function needsRedo(part: CoursePart): boolean {
  const ratio = scoreRatio(part.score)
  return (
    (part.confidence !== undefined && part.confidence <= 2) || (ratio !== undefined && ratio < 0.6)
  )
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const optionalString = (value: unknown) => value === undefined || typeof value === 'string'
const isConfidence = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5

function isParts(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (part) =>
        isRecord(part) &&
        typeof part.name === 'string' &&
        typeof part.completed === 'boolean' &&
        optionalString(part.doneOn) &&
        optionalString(part.score) &&
        optionalString(part.note) &&
        (part.confidence === undefined || isConfidence(part.confidence)),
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

function isPartId(value: unknown): value is Record<string, unknown> {
  return (
    isRecord(value) &&
    typeof value.course === 'string' &&
    typeof value.week === 'number' &&
    (value.section === 'platform' || value.section === 'doc') &&
    typeof value.part === 'string'
  )
}

export function isPartNoteChange(value: unknown): value is PartNoteChange {
  return (
    isPartId(value) &&
    typeof value.score === 'string' &&
    value.score.length <= MAX_SCORE &&
    typeof value.note === 'string' &&
    value.note.length <= MAX_NOTE &&
    (value.confidence === null || isConfidence(value.confidence))
  )
}

export function isPartChange(value: unknown): value is PartChange {
  return (
    isPartId(value) &&
    typeof value.completed === 'boolean' &&
    typeof value.date === 'string' &&
    DATE.test(value.date)
  )
}
