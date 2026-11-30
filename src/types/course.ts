export interface CoursePart {
  name: string
  completed: boolean
  /** Local day 'YYYY-MM-DD' it was ticked in the app. */
  doneOn?: string
  /** How it went, as typed: '7/10', '80%', 'band 6'… */
  score?: string
  /** 1 (lost) – 5 (easy). */
  confidence?: number
  /** What to remember: question types got wrong, tips. */
  note?: string
}

export interface CourseWeek {
  week: number
  /** 12 parts: 1 speaking, 1 writing, 4 reading, 2 vocab, 4 listening. */
  platform: CoursePart[]
  /** 4 parts: writing, reading, listening, speaking. */
  doc: CoursePart[]
}

export interface Course {
  name: string
  weeks: CourseWeek[]
}

/** Completed-part count recorded on one day. */
export interface Snapshot {
  date: string
  completed: number
}

export type CourseSection = 'platform' | 'doc'

/** Course parts plus the daily completed counts, as saved by api/courses.ts. */
export interface CourseState {
  courses: Course[]
  snapshots: Snapshot[]
}

/** Which part a change is about. */
export interface PartId {
  course: string
  week: number
  section: CourseSection
  part: string
}

/** Notes on one part, sent to PATCH /api/courses; empty / null values clear the field. */
export interface PartNoteChange extends PartId {
  score: string
  confidence: number | null
  note: string
}

/** Ticking or unticking one part, sent to PATCH /api/courses. */
export interface PartChange {
  course: string
  week: number
  section: CourseSection
  part: string
  completed: boolean
  /** Local day 'YYYY-MM-DD' of the change; its snapshot gets the new completed total. */
  date: string
}
