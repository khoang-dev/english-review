import seedCourses from '../src/data/courses.json' with { type: 'json' }
import seedLog from '../src/data/progress-log.json' with { type: 'json' }
import {
  applyPartChange,
  applyPartNote,
  isCourseState,
  isPartChange,
  isPartNoteChange,
} from '../src/utils/courseState.js'
import type { CourseState } from '../src/types/course.js'
import { checkAuth, corsHeaders, json, readJson } from './_lib/http.js'
import { ConflictError, getJson, updateJson } from './_lib/redis.js'
import { KEYS } from './_lib/keys.js'

/**
 * Vercel function: course progress (which ROOT / TRUNK / BULK parts are completed) and the
 * completed total of each day, stored as one JSON value in Upstash Redis.
 *
 * - GET   /api/courses → the saved state; before the first change, the one committed in
 *   src/data/courses.json and src/data/progress-log.json
 * - PATCH /api/courses → either tick or untick one part (`PartChange` in src/types/course.ts;
 *   the day's snapshot is set to the new total), or set its score, confidence and note
 *   (`PartNoteChange`). Returns the new state.
 *
 * Same auth (`SYNC_TOKEN`) and Redis env vars as api/progress.ts.
 */

const STORAGE_KEY = KEYS.courses
const CORS = corsHeaders('GET, PATCH')

const SEED: CourseState = { courses: seedCourses.courses, snapshots: seedLog.snapshots }

class NotFoundError extends Error {}

async function load(): Promise<CourseState> {
  const saved = await getJson<unknown>(STORAGE_KEY)
  return isCourseState(saved) ? saved : SEED
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS })
}

export async function GET(request: Request): Promise<Response> {
  const denied = checkAuth(request, CORS)
  if (denied) return denied
  try {
    return json(await load(), 200, CORS)
  } catch (error) {
    console.error(error)
    return json({ error: 'Could not read courses' }, 502, CORS)
  }
}

export async function PATCH(request: Request): Promise<Response> {
  const denied = checkAuth(request, CORS)
  if (denied) return denied
  const read = await readJson(request, 20_000, CORS)
  if (read instanceof Response) return read
  const change = read.body
  let apply: (state: CourseState) => CourseState | null
  if (isPartChange(change)) apply = (state) => applyPartChange(state, change)
  else if (isPartNoteChange(change)) apply = (state) => applyPartNote(state, change)
  else return json({ error: 'Body is not a part change or part note' }, 400, CORS)
  try {
    const state = await updateJson<CourseState>(STORAGE_KEY, (saved) => {
      const next = apply(isCourseState(saved) ? saved : SEED)
      if (!next) throw new NotFoundError()
      return next
    })
    return json(state, 200, CORS)
  } catch (error) {
    if (error instanceof NotFoundError) return json({ error: 'No such part' }, 404, CORS)
    console.error(error)
    if (error instanceof ConflictError) return json({ error: 'Busy, try again' }, 409, CORS)
    return json({ error: 'Could not save courses' }, 502, CORS)
  }
}
