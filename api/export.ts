import { checkAuth, corsHeaders, json } from './_lib/http.js'
import { KEYS } from './_lib/keys.js'
import { getJson } from './_lib/redis.js'

/**
 * Vercel function: everything the server keeps, as one JSON backup.
 *
 * - GET /api/export → { app, version, exportedAt, progress, courses, content }
 *
 * `progress`, `courses` and `content` are the raw saved values (null when nothing was saved yet;
 * courses then still come from src/data/courses.json). Same auth (`SYNC_TOKEN`) as the other
 * functions.
 */

const CORS = corsHeaders('GET')

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS })
}

export async function GET(request: Request): Promise<Response> {
  const denied = checkAuth(request, CORS)
  if (denied) return denied
  try {
    const [progress, courses, content] = await Promise.all([
      getJson<unknown>(KEYS.progress),
      getJson<unknown>(KEYS.courses),
      getJson<unknown>(KEYS.content),
    ])
    return json(
      {
        app: 'english-review',
        version: 1,
        exportedAt: new Date().toISOString(),
        progress,
        courses,
        content,
      },
      200,
      CORS,
    )
  } catch (error) {
    console.error(error)
    return json({ error: 'Could not read the saved data' }, 502, CORS)
  }
}
