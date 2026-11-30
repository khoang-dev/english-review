import { createHash, timingSafeEqual } from 'node:crypto'

/** Shared helpers for the Vercel functions in api/ (files under `_lib` are not deployed as routes). */

export function corsHeaders(methods: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': `${methods}, OPTIONS`,
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
  }
}

export function json(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest()
}

/**
 * Checks `Authorization: Bearer <SYNC_TOKEN>`. Returns the error to send, or null when the
 * request may go on.
 */
export function checkAuth(request: Request, cors: Record<string, string>): Response | null {
  const expected = process.env.SYNC_TOKEN
  if (!expected) return json({ error: 'SYNC_TOKEN is not set on the server' }, 500, cors)
  const given = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  // Compare digests so the check takes the same time whatever the key's length
  if (!timingSafeEqual(sha256(given), sha256(expected)))
    return json({ error: 'Unauthorized' }, 401, cors)
  return null
}

/** Parses a JSON body of at most `maxBytes`, or returns the error response. */
export async function readJson(
  request: Request,
  maxBytes: number,
  cors: Record<string, string>,
): Promise<{ body: unknown } | Response> {
  const text = await request.text()
  if (text.length > maxBytes) return json({ error: 'Body is too large' }, 413, cors)
  try {
    return { body: JSON.parse(text) as unknown }
  } catch {
    return json({ error: 'Body must be JSON' }, 400, cors)
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
