import { ref } from 'vue'

/**
 * Calls to the Vercel functions in api/, authorised with the sync key (SYNC_TOKEN) the user
 * enters in the sync drawer. Same origin by default; set VITE_SYNC_API_URL to use a backend
 * deployed elsewhere.
 */

const KEY_STORAGE = 'english-review:sync-key'
const BASE = import.meta.env.VITE_SYNC_API_URL ?? ''

function readKey(): string {
  try {
    return localStorage.getItem(KEY_STORAGE) ?? ''
  } catch {
    return ''
  }
}

/** The sync key; empty when sync is off. */
export const syncKey = ref(readKey())

export function saveSyncKey(value: string) {
  syncKey.value = value.trim()
  try {
    if (syncKey.value) localStorage.setItem(KEY_STORAGE, syncKey.value)
    else localStorage.removeItem(KEY_STORAGE)
  } catch {
    // Storage unavailable: the key lasts until the page is closed
  }
}

export class AuthError extends Error {}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

/** JSON request to `/api/<path>`; throws AuthError on 401 and ApiError on other failures. */
export async function api<T>(
  path: string,
  method: 'GET' | 'PUT' | 'PATCH' | 'POST' | 'DELETE',
  body?: unknown,
): Promise<T> {
  const response = await fetch(`${BASE}/api/${path}`, {
    method,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${syncKey.value}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (response.status === 401) throw new AuthError()
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null
    throw new ApiError(data?.error ?? `${method} /api/${path}: ${response.status}`, response.status)
  }
  return (await response.json()) as T
}
