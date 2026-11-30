import type { LessonExercises } from './exercise.js'

export const CATEGORY_KEYS = [
  'articles',
  'plurals',
  'comparatives',
  'collocations',
  'word-choice',
  'meaning',
] as const

export type CategoryKey = (typeof CATEGORY_KEYS)[number]

export interface Category {
  label: string
  /** Full Tailwind class string for the category pill. */
  pill: string
}

export const ISSUE_TYPES = ['error', 'warning', 'tip', 'correct'] as const

export type IssueType = (typeof ISSUE_TYPES)[number]

export interface Issue {
  type: IssueType
  /** Omit for purely positive notes. */
  category?: CategoryKey
  /** The phrase in the original sentence this issue is about. */
  phrase?: string
  text: string
}

export interface Sentence {
  label: string
  original: string
  /** Phrases in `original` that were wrong (highlighted red). */
  highlights: string[]
  issues: Issue[]
  corrected: string
  /** Phrases in `corrected` that fixed them (highlighted green). */
  fixes: string[]
  /** A more natural rewrite, also accepted in practice mode. */
  alternative?: string
}

export interface FocusPoint {
  category: CategoryKey
  title: string
  rule: string
  examples: { wrong: string; right: string }[]
}

export interface Lesson {
  id: string
  /** 'app' for lessons generated and saved in the app (api/content.ts), not committed here. */
  source?: 'app'
  title: string
  /** Local day 'YYYY-MM-DD' the lesson shows up on in the daily review. */
  date: string
  score: number
  overview: string
  strengths: string[]
  focusPoints: FocusPoint[]
  sentences: Sentence[]
  /**
   * Extra hand-written practice. Flashcards, fill-in-the-blanks and quiz questions are also
   * generated from `focusPoints` and `sentences` automatically (src/data/exercises.ts).
   */
  exercises?: LessonExercises
}

export interface Mistake extends Issue {
  category: CategoryKey
  sentence: Sentence
  lesson: Lesson
}
