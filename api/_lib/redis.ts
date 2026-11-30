/**
 * Minimal Upstash Redis REST client. Uses the env vars that the Upstash integration on Vercel
 * adds (KV_REST_API_URL / KV_REST_API_TOKEN, or UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN).
 */

export async function redis(command: string[]): Promise<unknown> {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN
  if (!url || !token) throw new Error('Redis is not configured')
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  })
  const data = (await response.json()) as { result?: unknown; error?: string }
  if (!response.ok || data.error) throw new Error(`Redis: ${data.error ?? response.status}`)
  return data.result
}

/** The raw string stored at `key`, or null when there is none. */
export async function getRaw(key: string): Promise<string | null> {
  const value = await redis(['GET', key])
  return typeof value === 'string' ? value : null
}

export async function getJson<T>(key: string): Promise<T | null> {
  const raw = await getRaw(key)
  return raw === null ? null : (JSON.parse(raw) as T)
}

// Sets KEYS[1] to ARGV[2] only if it still holds ARGV[1] ('' meaning "no value yet")
const COMPARE_AND_SET = `
local current = redis.call('GET', KEYS[1])
if (current == false and ARGV[1] == '') or current == ARGV[1] then
  redis.call('SET', KEYS[1], ARGV[2])
  return 1
end
return 0`

export class ConflictError extends Error {}

/**
 * Read-modify-write of one JSON value without losing concurrent writes: `change` gets the
 * current value and returns the new one, which is saved only if nobody wrote in between;
 * otherwise it runs again on the newer value.
 */
export async function updateJson<T>(
  key: string,
  change: (current: T | null) => T,
  attempts = 5,
): Promise<T> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const raw = await getRaw(key)
    const next = change(raw === null ? null : (JSON.parse(raw) as T))
    const nextRaw = JSON.stringify(next)
    if (nextRaw === raw) return next
    const saved = await redis(['EVAL', COMPARE_AND_SET, '1', key, raw ?? '', nextRaw])
    if (saved === 1) return next
  }
  throw new ConflictError(`Too many concurrent writes to ${key}`)
}
