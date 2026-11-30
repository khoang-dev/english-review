import data from './courses.json'
import log from './progress-log.json'
import type { Course, CoursePart, CourseSection, CourseState } from '@/types/course'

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

export interface PartRef {
  course: string
  week: number
  section: CourseSection
  part: string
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
            label: `${course.name} · Week ${week.week} · ${section === 'platform' ? 'Platform' : 'Doc'} ${part.name}`,
          }
      }
    }
  }
  return undefined
}
