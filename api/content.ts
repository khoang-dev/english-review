import {
  EMPTY_CONTENT,
  addLesson,
  addVocab,
  isLesson,
  isSavedContent,
  isVocabDay,
  removeLesson,
  removeVocab,
} from '../src/utils/content.js'
import type { SavedContent } from '../src/utils/content.js'
import { checkAuth, corsHeaders, isRecord, json, readJson } from './_lib/http.js'
import { ConflictError, getJson, updateJson } from './_lib/redis.js'
import { KEYS } from './_lib/keys.js'

/**
 * Vercel function: lessons and vocabulary added in the app (usually drafted by
 * api/generate.ts), stored as one JSON value in Upstash Redis. The app shows them alongside the
 * ones committed in src/data/.
 *
 * - GET    /api/content → { lessons, vocab }
 * - POST   /api/content { kind: 'lesson', lesson } | { kind: 'vocab', day } → save, returns all
 * - DELETE /api/content { kind: 'lesson', id } | { kind: 'vocab', date, word? } → remove
 *
 * Same auth (`SYNC_TOKEN`) and Redis env vars as api/progress.ts.
 */

const STORAGE_KEY = KEYS.content
const CORS = corsHeaders('GET, POST, DELETE')
const MAX_BYTES = 500_000

async function load(): Promise<SavedContent> {
  const saved = await getJson<unknown>(STORAGE_KEY)
  return isSavedContent(saved) ? saved : EMPTY_CONTENT
}

async function save(change: (content: SavedContent) => SavedContent): Promise<Response> {
  try {
    const content = await updateJson<SavedContent>(STORAGE_KEY, (saved) =>
      change(isSavedContent(saved) ? saved : EMPTY_CONTENT),
    )
    return json(content, 200, CORS)
  } catch (error) {
    console.error(error)
    if (error instanceof ConflictError) return json({ error: 'Busy, try again' }, 409, CORS)
    return json({ error: 'Could not save' }, 502, CORS)
  }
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
    return json({ error: 'Could not read content' }, 502, CORS)
  }
}

export async function POST(request: Request): Promise<Response> {
  const denied = checkAuth(request, CORS)
  if (denied) return denied
  const read = await readJson(request, MAX_BYTES, CORS)
  if (read instanceof Response) return read
  const body = read.body
  if (isRecord(body) && body.kind === 'lesson' && isLesson(body.lesson)) {
    const lesson = body.lesson
    return save((content) => addLesson(content, lesson))
  }
  if (isRecord(body) && body.kind === 'vocab' && isVocabDay(body.day)) {
    const day = body.day
    return save((content) => addVocab(content, day))
  }
  return json(
    { error: 'Body must be { kind: "lesson", lesson } or { kind: "vocab", day }' },
    400,
    CORS,
  )
}

export async function DELETE(request: Request): Promise<Response> {
  const denied = checkAuth(request, CORS)
  if (denied) return denied
  const read = await readJson(request, 10_000, CORS)
  if (read instanceof Response) return read
  const body = read.body
  if (isRecord(body) && body.kind === 'lesson' && typeof body.id === 'string') {
    const id = body.id
    return save((content) => removeLesson(content, id))
  }
  if (
    isRecord(body) &&
    body.kind === 'vocab' &&
    typeof body.date === 'string' &&
    (body.word === undefined || typeof body.word === 'string')
  ) {
    const { date, word } = body
    return save((content) => removeVocab(content, date, word))
  }
  return json(
    { error: 'Body must be { kind: "lesson", id } or { kind: "vocab", date, word? }' },
    400,
    CORS,
  )
}
