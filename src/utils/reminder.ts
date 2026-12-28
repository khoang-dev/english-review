import dayjs from 'dayjs'
import { DAILY_GOAL } from './goal'
import { PLAN_END } from './plan'

/** A daily calendar event as study reminder: the phone's calendar rings, no server is needed. */

const TITLE = 'English: today\u2019s session'
const MINUTES = 20
const STAMP = 'YYYYMMDD[T]HHmmss'

/** The first reminder: today at `time` ('HH:mm'), or tomorrow when that has passed. */
function firstAt(time: string, now: dayjs.Dayjs) {
  const [hour = 20, minute = 0] = time.split(':').map(Number)
  const at = now.hour(hour).minute(minute).second(0).millisecond(0)
  return at.isAfter(now) ? at : at.add(1, 'day')
}

const details = (url: string) => `${DAILY_GOAL} exercises keep the streak going. ${url}`

/** Calendar file for iPhone, Mac and Outlook, with an alert at the time itself. */
export function reminderFile(time: string, url: string, now = dayjs()): string {
  const start = firstAt(time, now)
  // Times without a zone mean local time wherever the phone is
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//English Review//Reminder//EN',
    'BEGIN:VEVENT',
    'UID:daily-session@english-review',
    `DTSTAMP:${now
      .toDate()
      .toISOString()
      .replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART:${start.format(STAMP)}`,
    `DTEND:${start.add(MINUTES, 'minute').format(STAMP)}`,
    `RRULE:FREQ=DAILY;UNTIL=${dayjs(PLAN_END).endOf('day').format(STAMP)}`,
    `SUMMARY:${TITLE}`,
    `DESCRIPTION:${details(url)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${TITLE}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

/** Opens Google Calendar with the event filled in; it alerts as set in that calendar. */
export function googleReminderUrl(time: string, url: string, now = dayjs()): string {
  const start = firstAt(time, now)
  const until = dayjs(PLAN_END).endOf('day').toDate().toISOString()
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: TITLE,
    details: details(url),
    dates: `${start.format(STAMP)}/${start.add(MINUTES, 'minute').format(STAMP)}`,
    ctz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    recur: `RRULE:FREQ=DAILY;UNTIL=${until.replace(/[-:]|\.\d+/g, '')}`,
  })
  return `https://calendar.google.com/calendar/render?${params}`
}
