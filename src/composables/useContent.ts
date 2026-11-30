import { computed, reactive } from 'vue'
import { bundledLessons, lessons } from '@/data/lessons'
import { bundledVocabulary, vocabulary } from '@/data/vocabulary'
import { api, syncKey } from '@/utils/api'
import { EMPTY_CONTENT, isSavedContent, mergeVocab } from '@/utils/content'
import type { SavedContent } from '@/utils/content'
import type { Lesson } from '@/types/lesson'
import type { VocabDay } from '@/types/vocabulary'

/**
 * Lessons and vocabulary added in the app: drafted by Claude (api/generate.ts), previewed, then
 * saved by api/content.ts. Cached on this device so they show at start, refreshed on each sync,
 * and merged into `lessons` / `vocabulary` from src/data/.
 */

const CACHE_KEY = 'english-review:content:v1'

function loadCache(): SavedContent {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as unknown
    if (isSavedContent(saved)) return saved
  } catch {
    // Corrupt or unavailable storage: start with nothing added
  }
  return EMPTY_CONTENT
}

const state = reactive<SavedContent>(loadCache())

function apply(content: SavedContent) {
  state.lessons = content.lessons
  state.vocab = content.vocab
  lessons.splice(0, lessons.length, ...bundledLessons, ...content.lessons)
  vocabulary.splice(0, vocabulary.length, ...mergeVocab(bundledVocabulary, content.vocab))
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(content))
  } catch {
    // Storage unavailable: reloaded from the server on the next sync
  }
}

apply(state)

/** Reload from the server; called by each sync (src/composables/useSync.ts). */
export async function refreshContent(): Promise<void> {
  if (!syncKey.value) return
  const remote = await api<SavedContent>('content', 'GET')
  if (isSavedContent(remote)) apply(remote)
}

function generateLesson(input: { text: string; date: string; title?: string }): Promise<Lesson> {
  return api<Lesson>('generate', 'POST', { kind: 'lesson', ...input })
}

function generateVocab(input: {
  words: string[]
  date: string
  title?: string
  context?: string
}): Promise<VocabDay> {
  return api<VocabDay>('generate', 'POST', { kind: 'vocab', ...input })
}

async function saveLesson(lesson: Lesson) {
  apply(await api<SavedContent>('content', 'POST', { kind: 'lesson', lesson }))
}

async function saveVocab(day: VocabDay) {
  apply(await api<SavedContent>('content', 'POST', { kind: 'vocab', day }))
}

async function removeLesson(id: string) {
  apply(await api<SavedContent>('content', 'DELETE', { kind: 'lesson', id }))
}

async function removeVocab(date: string, word?: string) {
  apply(await api<SavedContent>('content', 'DELETE', { kind: 'vocab', date, word }))
}

export function useContent() {
  return {
    added: state,
    canAdd: computed(() => !!syncKey.value),
    generateLesson,
    generateVocab,
    saveLesson,
    saveVocab,
    removeLesson,
    removeVocab,
  }
}
