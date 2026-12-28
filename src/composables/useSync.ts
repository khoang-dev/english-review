import { ref, watch } from 'vue'
import { useProgress } from '@/composables/useProgress'
import { mergeProgress, sameProgress } from '@/utils/progressMerge'
import type { ProgressState } from '@/types/progress'
import { api, AuthError, saveSyncKey, syncKey } from '@/utils/api'
import { refreshCourses } from '@/composables/useCourses'
import { refreshContent } from '@/composables/useContent'

/**
 * Syncs practice progress with the Vercel function in api/progress.ts, then reloads course
 * progress (api/courses.ts) and the lessons / words added in the app (api/content.ts). Each sync
 * downloads the saved progress, merges it into this device's (newer copy of each item wins), and
 * uploads the result if it changed; the server merges it once more with anything saved in
 * between and returns the result. Runs on start, after practising (debounced), when the tab
 * comes back into view, and when the device comes back online. Off until a sync key
 * (SYNC_TOKEN) is entered.
 */

export type SyncStatus = 'off' | 'syncing' | 'synced' | 'offline' | 'unauthorized' | 'error'

const DEBOUNCE_MS = 2000

const status = ref<SyncStatus>(syncKey.value ? 'syncing' : 'off')
const lastSyncedAt = ref<number | null>(null)

let running: Promise<void> | null = null
let runAgain = false
let started = false

function copy(state: ProgressState): ProgressState {
  return {
    items: { ...state.items },
    practiceDays: [...state.practiceDays],
    ...(state.goalDays ? { goalDays: [...state.goalDays] } : {}),
    ...(state.reviewed ? { reviewed: { ...state.reviewed } } : {}),
  }
}

async function runSync() {
  const { state, checkGoal } = useProgress()
  status.value = 'syncing'
  try {
    const remote = await api<ProgressState | null>('progress', 'GET')
    const local: ProgressState = copy(state)
    let merged = remote ? mergeProgress(local, remote) : local
    // The server merges again with whatever was saved meanwhile and returns the result
    if (!remote || !sameProgress(merged, remote))
      merged = await api<ProgressState>('progress', 'PUT', merged)
    // Merge into the current state, not `local`: an exercise may have been done meanwhile
    const current: ProgressState = copy(state)
    const result = mergeProgress(current, merged)
    if (!sameProgress(result, current)) {
      state.items = result.items
      state.practiceDays = result.practiceDays
      state.goalDays = result.goalDays
      state.reviewed = result.reviewed
      // Practice on two devices can add up to the goal
      checkGoal()
    }
    await Promise.all([refreshCourses(), refreshContent()])
    status.value = 'synced'
    lastSyncedAt.value = Date.now()
  } catch (error) {
    if (error instanceof AuthError) status.value = 'unauthorized'
    else status.value = navigator.onLine ? 'error' : 'offline'
  }
}

/** Sync now; a request made while a sync runs is queued as one more sync. */
function syncNow(): Promise<void> {
  if (!syncKey.value) return Promise.resolve()
  if (running) {
    runAgain = true
    return running
  }
  running = runSync().finally(() => {
    running = null
    if (runAgain) {
      runAgain = false
      void syncNow()
    }
  })
  return running
}

function setSyncKey(value: string) {
  saveSyncKey(value)
  status.value = syncKey.value ? 'syncing' : 'off'
  lastSyncedAt.value = null
  void syncNow()
}

/** Call once at app start. */
function startSync() {
  if (started) return
  started = true
  const { state } = useProgress()
  let timer: ReturnType<typeof setTimeout> | undefined
  watch(
    state,
    () => {
      clearTimeout(timer)
      timer = setTimeout(() => void syncNow(), DEBOUNCE_MS)
    },
    { deep: true },
  )
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow()
  })
  window.addEventListener('online', () => void syncNow())
  void syncNow()
}

export function useSync() {
  return { syncKey, status, lastSyncedAt, syncNow, setSyncKey, startSync }
}
