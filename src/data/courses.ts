import data from './courses.json'
import log from './progress-log.json'
import { needsRedo } from '@/utils/courseState'
import { diffDays } from '@/utils/date'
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

/** The first course not finished yet: the one to aim for before the next. */
export function currentCourse(courses: Course[]): Course | undefined {
  return courses.find((course) => courseProgress(course).done < courseProgress(course).total)
}

export interface DailyCourseGoal {
  course: string
  /** Parts ticked today, in any course. */
  doneToday: number
  /** Parts a day that finish the current course by the deadline. */
  perDay: number
}

/** Today's share of the current course; it doesn't shrink while you tick parts today. */
export function dailyCourseGoal(
  courses: Course[],
  today: string,
  deadline: string,
): DailyCourseGoal | undefined {
  const course = currentCourse(courses)
  if (!course) return undefined
  const { done, total } = courseProgress(course)
  const tickedToday = (parts: CoursePart[]) =>
    parts.filter((part) => part.completed && part.doneOn === today).length
  const daysLeft = Math.max(1, diffDays(deadline, today) + 1)
  return {
    course: course.name,
    doneToday: tickedToday(courses.flatMap(courseParts)),
    perDay: Math.ceil((total - done + tickedToday(courseParts(course))) / daysLeft),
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
