import { dueDate } from './srs'
import { shuffle } from './text'
import type { Exercise, ExerciseKind } from '@/types/exercise'
import type { ItemStat } from '@/types/progress'

/** Exercises in one daily session. */
export const SESSION_SIZE = 20

/** An exercise and the day of the lesson or words it belongs to. */
export interface DatedExercise {
  exercise: Exercise
  date: string
}

export interface SessionPlan {
  /** Practised before and due today or overdue, longest overdue first. */
  due: Exercise[]
  /** Never practised, filling the rest of the session. */
  fresh: Exercise[]
}

/** Recognising first, then producing: how hard each kind is for the same sentence or word. */
const LADDER: Record<ExerciseKind, number> = {
  flashcard: 0,
  quiz: 1,
  speaking: 2,
  blank: 3,
  dictation: 4,
  rewrite: 5,
}

/** The sentence or word an exercise is about: its id without the kind. */
function subject({ id, lessonId }: Exercise): string {
  const rest = id.slice(lessonId.length + 1)
  return `${lessonId}:${rest.slice(rest.indexOf(':') + 1)}`
}

/**
 * What to practise today: everything due first, then new exercises from the oldest day on. A
 * harder kind of a sentence or word only comes up once its easier kinds are known, new
 * exercises take turns between the kinds, and each is about something else.
 */
export function planSession(
  all: DatedExercise[],
  items: Record<string, ItemStat>,
  today: string,
  size: number = SESSION_SIZE,
): SessionPlan {
  const dueOn = ({ id }: Exercise) => (items[id] && dueDate(items[id])) || ''
  const due = all
    .map(({ exercise }) => exercise)
    .filter((exercise) => dueOn(exercise) && dueOn(exercise) <= today)
    .sort((a, b) => dueOn(a).localeCompare(dueOn(b)))
    .slice(0, size)

  // The easiest kind not known yet, per subject
  const step = new Map<string, number>()
  for (const { exercise } of all) {
    if (items[exercise.id]?.known) continue
    const key = subject(exercise)
    step.set(key, Math.min(step.get(key) ?? Infinity, LADDER[exercise.kind]))
  }

  const used = new Set(due.map(subject))
  const byKind = new Map<ExerciseKind, Exercise[]>()
  for (const { exercise } of [...all].sort((a, b) => a.date.localeCompare(b.date))) {
    const key = subject(exercise)
    if (items[exercise.id] || used.has(key) || step.get(key) !== LADDER[exercise.kind]) continue
    used.add(key)
    byKind.set(exercise.kind, [...(byKind.get(exercise.kind) ?? []), exercise])
  }
  const fresh: Exercise[] = []
  const queues = [...byKind.values()]
  while (due.length + fresh.length < size && queues.some((queue) => queue.length))
    for (const queue of queues) {
      const next = queue.shift()
      if (next && due.length + fresh.length < size) fresh.push(next)
    }
  return { due, fresh }
}

/** Shuffled so that the same kind rarely comes twice in a row. */
export function interleave(exercises: Exercise[]): Exercise[] {
  const groups = new Map<ExerciseKind, Exercise[]>()
  for (const exercise of shuffle(exercises))
    groups.set(exercise.kind, [...(groups.get(exercise.kind) ?? []), exercise])
  const result: Exercise[] = []
  while (result.length < exercises.length) {
    const last = result.at(-1)?.kind
    const [first, second] = [...groups.values()].sort((a, b) => b.length - a.length)
    const pick = first?.[0]?.kind === last && second?.length ? second : first
    result.push(pick!.shift()!)
  }
  return result
}
