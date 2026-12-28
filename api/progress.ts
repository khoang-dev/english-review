import { mergeProgress } from '../src/utils/progressMerge.js'
import type { ProgressState } from '../src/types/progress.js'
import { checkAuth, corsHeaders, isRecord, json, readJson } from './_lib/http.js'
import { ConflictError, getJson, updateJson } from './_lib/redis.js'
import { KEYS } from './_lib/keys.js'

/**
 * Vercel function: stores the practice progress (`ProgressState` in src/types/progress.ts) as
 * one JSON value in Upstash Redis, so every device sees the same progress.
 *
 * - GET /api/progress → the saved progress, or null
 * - PUT /api/progress → merge the body into the saved progress (newer copy of each item wins,
 *   practised days are combined) and return the result. The merge and the write happen as one
 *   compare-and-set, so two devices saving at the same time can't overwrite each other.
 *
 * Needs `SYNC_TOKEN` (the sync key typed into the app, sent as `Authorization: Bearer …`) and the
 * Redis env vars (see api/_lib/redis.ts).
 */

const STORAGE_KEY = KEYS.progress
const MAX_BYTES = 2_000_000
const CORS = corsHeaders('GET, PUT')

function isProgress(value: unknown): value is ProgressState {
  if (!isRecord(value) || !isRecord(value.items) || !Array.isArray(value.practiceDays)) return false
  if (!value.practiceDays.every((day) => typeof day === 'string')) return false
  if (
    value.goalDays !== undefined &&
    !(Array.isArray(value.goalDays) && value.goalDays.every((day) => typeof day === 'string'))
  )
    return false
  if (
    value.reviewed !== undefined &&
    !(
      isRecord(value.reviewed) &&
      Object.values(value.reviewed).every(
        (mark) =>
          isRecord(mark) &&
          typeof mark.done === 'boolean' &&
          typeof mark.on === 'string' &&
          typeof mark.updatedAt === 'number',
      )
    )
  )
    return false
  return Object.values(value.items).every(
    (item) =>
      isRecord(item) &&
      typeof item.right === 'number' &&
      typeof item.wrong === 'number' &&
      typeof item.last === 'string' &&
      typeof item.known === 'boolean' &&
      (item.updatedAt === undefined || typeof item.updatedAt === 'number'),
  )
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS })
}

export async function GET(request: Request): Promise<Response> {
  const denied = checkAuth(request, CORS)
  if (denied) return denied
  try {
    return json(await getJson<ProgressState>(STORAGE_KEY), 200, CORS)
  } catch (error) {
    console.error(error)
    return json({ error: 'Could not read progress' }, 502, CORS)
  }
}

export async function PUT(request: Request): Promise<Response> {
  const denied = checkAuth(request, CORS)
  if (denied) return denied
  const read = await readJson(request, MAX_BYTES, CORS)
  if (read instanceof Response) return read
  const incoming = read.body
  if (!isProgress(incoming)) return json({ error: 'Body is not a progress object' }, 400, CORS)
  try {
    const merged = await updateJson<ProgressState>(STORAGE_KEY, (saved) =>
      saved && isProgress(saved) ? mergeProgress(saved, incoming) : incoming,
    )
    return json(merged, 200, CORS)
  } catch (error) {
    console.error(error)
    if (error instanceof ConflictError) return json({ error: 'Busy, try again' }, 409, CORS)
    return json({ error: 'Could not save progress' }, 502, CORS)
  }
}
