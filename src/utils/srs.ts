import { addDays } from './date'
import type { ItemStat } from '@/types/progress'

/**
 * Spaced repetition: when to see a practised item again. A wrong answer brings it back the next
 * day; each right answer in a row pushes it further out (1 → 3 → 7 → 14 → 30 → 60 days).
 */
export const INTERVALS = [1, 3, 7, 14, 30, 60]

/**
 * The item after one answer today. A right answer before the item is due (practising again the
 * same day) keeps the schedule, so a session can't skip the spacing.
 */
export function schedule(stat: ItemStat, correct: boolean, today: string): ItemStat {
  if (!correct) return { ...stat, streak: 0, due: addDays(today, 1) }
  const current = dueDate(stat)
  if (current && current > today && stat.streak !== undefined) return stat
  const streak = (stat.streak ?? 0) + 1
  const days = INTERVALS[Math.min(streak, INTERVALS.length) - 1] ?? 1
  return { ...stat, streak, due: addDays(today, days) }
}

/** When the item is due; items practised before scheduling existed get one from their last try. */
export function dueDate(stat: ItemStat): string | undefined {
  if (stat.due) return stat.due
  if (!stat.last) return undefined
  return addDays(stat.last, stat.known ? 3 : 1)
}

export function isDue(stat: ItemStat | undefined, today: string): boolean {
  if (!stat) return false
  const due = dueDate(stat)
  return !!due && due <= today
}
