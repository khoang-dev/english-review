import { addDays, diffDays, todayKey } from './date'

/** Different exercises to answer in a day for it to count towards the streak. */
export const DAILY_GOAL = 15

/** Before this day any activity counted, so streaks from then are kept. */
export const GOAL_FROM = '2026-12-28'

/** A missed day doesn't break the streak when the last one was at least this many days away. */
const REST_EVERY = 7

export interface Streak {
  /** Days that counted, rest days left out. */
  count: number
  /** Yesterday was missed and used up the rest day. */
  restedYesterday: boolean
}

/**
 * Days in a row that counted, ending today (or yesterday, if today isn't done yet). One missed
 * day in any 7 is a rest day: it isn't counted, but the streak goes on.
 */
export function countStreak(counted: Set<string>, today: string = todayKey()): Streak {
  const yesterday = addDays(today, -1)
  let day = counted.has(today) ? today : yesterday
  let count = 0
  let rest: string | undefined
  let restedYesterday = false
  for (;;) {
    if (counted.has(day)) count++
    else if (!rest || diffDays(rest, day) >= REST_EVERY) {
      rest = day
      if (day === yesterday) restedYesterday = true
    } else break
    day = addDays(day, -1)
  }
  return { count, restedYesterday: restedYesterday && count > 0 }
}
