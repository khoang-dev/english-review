import { formatShortDate, relativeDayLabel, todayKey } from '@/utils/date'
import { reviewRoute } from '@/router/tabs'

/** 'Today', 'Yesterday', or a short date such as '3 Oct'. */
export function dayLabel(date: string): string {
  const relative = relativeDayLabel(date)
  return ['Today', 'Yesterday'].includes(relative) ? relative : formatShortDate(date)
}

/** The review page on `date`; today is the page's default, so it needs no date in the URL. */
export function dayRoute(date: string) {
  return reviewRoute(date === todayKey() ? undefined : date)
}
