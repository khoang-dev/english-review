import { addDays, weekdayIndex } from './date'
import type { Exercise } from '@/types/exercise'
import type { ItemStat } from '@/types/progress'

/** The seven days (Monday first) of the week `day` is in. */
export function weekOf(day: string): string[] {
  const monday = addDays(day, -weekdayIndex(day))
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

/** Right answers in a row after which an item no longer counts as forgotten. */
const SOLID_STREAK = 3

export interface MissedItem {
  exercise: Exercise
  wrong: number
  tries: number
}

/** The exercises missed most often and not solid yet, worst first. */
export function mostForgotten(
  exercises: Exercise[],
  items: Record<string, ItemStat>,
  limit = 10,
): MissedItem[] {
  return exercises
    .flatMap((exercise): MissedItem[] => {
      const stat = items[exercise.id]
      if (!stat?.wrong || (stat.streak ?? 0) >= SOLID_STREAK) return []
      return [{ exercise, wrong: stat.wrong, tries: stat.right + stat.wrong }]
    })
    .sort((a, b) => b.wrong - a.wrong || b.wrong / b.tries - a.wrong / a.tries)
    .slice(0, limit)
}

export interface WrongType {
  /** Mistake type, or 'vocabulary' for exercises on words. */
  type: NonNullable<Exercise['category']> | 'vocabulary'
  wrong: number
  tries: number
}

/** Wrong answers per mistake type, most first. */
export function wrongByType(exercises: Exercise[], items: Record<string, ItemStat>): WrongType[] {
  const types = new Map<WrongType['type'], WrongType>()
  for (const { id, category, lessonId } of exercises) {
    const stat = items[id]
    const type = category ?? (lessonId.startsWith('vocab:') ? 'vocabulary' : undefined)
    if (!stat || !type) continue
    const row = types.get(type) ?? { type, wrong: 0, tries: 0 }
    row.wrong += stat.wrong
    row.tries += stat.right + stat.wrong
    types.set(type, row)
  }
  return [...types.values()].filter((row) => row.wrong).sort((a, b) => b.wrong - a.wrong)
}
