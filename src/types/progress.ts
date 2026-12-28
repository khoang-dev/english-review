/** Practice result for one exercise, keyed by its stable id (src/data/exercises.ts). */
export interface ItemStat {
  right: number
  wrong: number
  /** Day key of the last attempt. */
  last: string
  /** The last attempt was right (or the item was marked as known). */
  known: boolean
  /** Right answers in a row; sets how far away the next review is (src/utils/srs.ts). */
  streak?: number
  /** Day key the item should be reviewed again on. */
  due?: string
  /** Time of the last change (ms since epoch), used to pick the newer copy when syncing. */
  updatedAt?: number
}

/** Whether a daily-review day (the day a lesson / words belong to) has been studied. */
export interface ReviewMark {
  /** false after "undo", kept so the undo also syncs. */
  done: boolean
  /** Day key it was marked on. */
  on: string
  /** Time of the change (ms since epoch); the newer mark wins when syncing. */
  updatedAt: number
}

export interface ProgressState {
  items: Record<string, ItemStat>
  /** Day keys on which something was practised. */
  practiceDays: string[]
  /** Day keys on which the daily goal was reached (src/utils/goal.ts). */
  goalDays?: string[]
  /** Daily-review days marked as studied, by the review day's key. */
  reviewed?: Record<string, ReviewMark>
}
