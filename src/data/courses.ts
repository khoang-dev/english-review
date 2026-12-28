import data from './courses.json'
import log from './progress-log.json'
import { needsRedo } from '@/utils/courseState'
import { diffDays } from '@/utils/date'
import { COURSE_TARGETS } from '@/utils/plan'
import type { Course, CoursePart, CourseSection, CourseState, PartId } from '@/types/course'

/**
 * ROOT, TRUNK and BULK — 9 weeks each — and the completed totals of previous days, as committed
 * in courses.json / progress-log.json. With a sync key, parts are ticked in the app instead and
 * saved by api/courses.ts (see src/composables/useCourses.ts); these files are then only the
 * starting point.
 */
export const seedCourseState: CourseState = { courses: data.courses, snapshots: log.snapshots }

export interface PartCount {
  done: number
  total: number
  percent: number
}

function count(parts: CoursePart[]): PartCount {
  const done = parts.filter((part) => part.completed).length
  const total = parts.length
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 }
}

function courseParts(course: Course): CoursePart[] {
  return course.weeks.flatMap((week) => [...week.platform, ...week.doc])
}

export function courseProgress(course: Course): PartCount {
  return count(courseParts(course))
}

export function overallProgress(courses: Course[]): PartCount {
  return count(courses.flatMap(courseParts))
}

/** Parts of a course the plan asks for (COURSE_TARGETS). */
function targetParts(course: Course): number {
  return Math.ceil((courseProgress(course).total * (COURSE_TARGETS[course.name] ?? 0)) / 100)
}

export interface CourseGoal {
  /** e.g. 'ROOT and 50% of TRUNK'. */
  label: string
  /** Parts done that count: beyond a course's target they don't make up for another course. */
  done: number
  total: number
}

/** What the plan asks for across the courses. */
export function courseGoal(courses: Course[]): CourseGoal {
  const targets = courses.filter((course) => targetParts(course) > 0)
  return {
    label: targets
      .map(({ name }) =>
        COURSE_TARGETS[name] === 100 ? name : `${COURSE_TARGETS[name]}% of ${name}`,
      )
      .join(' and '),
    done: targets.reduce(
      (sum, course) => sum + Math.min(targetParts(course), courseProgress(course).done),
      0,
    ),
    total: targets.reduce((sum, course) => sum + targetParts(course), 0),
  }
}

export interface DailyCourseGoal {
  /** Parts ticked today, in any course. */
  doneToday: number
  /** Parts a day that reach the goal by the deadline; 0 once it is reached. */
  perDay: number
}

/** Today's share of the goal; it doesn't shrink while you tick parts today. */
export function dailyCourseGoal(
  courses: Course[],
  today: string,
  deadline: string,
): DailyCourseGoal {
  const tickedToday = (part: CoursePart) => part.completed && part.doneOn === today
  const leftThisMorning = courses.reduce((sum, course) => {
    const before = courseParts(course).filter((p) => p.completed && !tickedToday(p)).length
    return sum + Math.max(0, targetParts(course) - before)
  }, 0)
  const daysLeft = Math.max(1, diffDays(deadline, today) + 1)
  return {
    doneToday: courses.flatMap(courseParts).filter(tickedToday).length,
    perDay: Math.ceil(leftThisMorning / daysLeft),
  }
}

export interface PartRef extends PartId {
  /** e.g. 'ROOT · Week 3 · Doc Reading'. */
  label: string
}

/** The first part not yet completed, in course → week → platform → doc order. */
export function nextPart(courses: Course[]): PartRef | undefined {
  for (const course of courses) {
    for (const week of course.weeks) {
      for (const section of ['platform', 'doc'] as const) {
        const part = week[section].find((p) => !p.completed)
        if (part)
          return {
            course: course.name,
            week: week.week,
            section,
            part: part.name,
            label: label(course.name, week.week, section, part.name),
          }
      }
    }
  }
  return undefined
}

const SECTION_LABEL: Record<CourseSection, string> = { platform: 'Platform', doc: 'Doc' }

function label(course: string, week: number, section: CourseSection, part: string): string {
  return `${course} · Week ${week} · ${SECTION_LABEL[section]} ${part}`
}

export function partLabel(id: PartId): string {
  return label(id.course, id.week, id.section, id.part)
}

export function findPart(courses: Course[], id: PartId): CoursePart | undefined {
  return courses
    .find((course) => course.name === id.course)
    ?.weeks.find((week) => week.week === id.week)
    ?.[id.section].find((part) => part.name === id.part)
}

/** Completed parts worth doing again (low confidence or score), in course order. */
export function partsToRedo(courses: Course[]): (PartRef & { data: CoursePart })[] {
  return courses.flatMap((course) =>
    course.weeks.flatMap((week) =>
      (['platform', 'doc'] as const).flatMap((section) =>
        week[section]
          .filter((part) => part.completed && needsRedo(part))
          .map((part) => ({
            course: course.name,
            week: week.week,
            section,
            part: part.name,
            label: label(course.name, week.week, section, part.name),
            data: part,
          })),
      ),
    ),
  )
}
