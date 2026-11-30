import Anthropic from '@anthropic-ai/sdk'
import { CATEGORY_KEYS, ISSUE_TYPES } from '../src/types/lesson.js'
import type { Issue, Lesson, Sentence } from '../src/types/lesson.js'
import type { VocabDay, VocabWord } from '../src/types/vocabulary.js'
import { isLesson, isVocabDay } from '../src/utils/content.js'
import { checkAuth, corsHeaders, isRecord, json, readJson } from './_lib/http.js'

/**
 * Vercel function: drafts a lesson or a vocabulary day with Claude, for the app to preview and
 * then save through api/content.ts. Nothing is stored here.
 *
 * - POST /api/generate { kind: 'lesson', text, date, title? } → Lesson (writing corrections)
 * - POST /api/generate { kind: 'vocab', words, date, title?, context? } → VocabDay
 *
 * Needs `SYNC_TOKEN` (as the other functions) and `ANTHROPIC_API_KEY`.
 */

const CORS = corsHeaders('POST')
const MODEL = 'claude-sonnet-5-5'
const MAX_TEXT = 8000
const MAX_WORDS = 40
const DATE = /^\d{4}-\d{2}-\d{2}$/

/* ---------- Output schemas (structured outputs) ---------- */

const str = { type: 'string' }
const strings = { type: 'array', items: str }
const category = { type: 'string', enum: [...CATEGORY_KEYS] }

const LESSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'score', 'overview', 'strengths', 'focusPoints', 'sentences'],
  properties: {
    title: str,
    score: { type: 'number' },
    overview: str,
    strengths: strings,
    focusPoints: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['category', 'title', 'rule', 'examples'],
        properties: {
          category,
          title: str,
          rule: str,
          examples: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['wrong', 'right'],
              properties: { wrong: str, right: str },
            },
          },
        },
      },
    },
    sentences: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['original', 'highlights', 'issues', 'corrected', 'fixes'],
        properties: {
          original: str,
          highlights: strings,
          issues: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['type', 'text'],
              properties: {
                type: { type: 'string', enum: [...ISSUE_TYPES] },
                category,
                phrase: str,
                text: str,
              },
            },
          },
          corrected: str,
          fixes: strings,
          alternative: str,
        },
      },
    },
  },
}

const wordForm = {
  type: 'object',
  additionalProperties: false,
  required: ['word', 'pos'],
  properties: { word: str, pos: str, meaning: str },
}

const VOCAB_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'words', 'blanks'],
  properties: {
    title: str,
    words: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['word', 'pos', 'meaning', 'ipa'],
        properties: {
          word: str,
          pos: str,
          meaning: str,
          focus: str,
          ipa: str,
          family: { type: 'array', items: wordForm },
          example: str,
          note: str,
        },
      },
    },
    blanks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['text', 'hint'],
        properties: { text: str, hint: str },
      },
    },
  },
}

/* ---------- Prompts ---------- */

const LESSON_SYSTEM = `You are an English writing tutor for a Vietnamese adult learner (around IELTS band 5.5–6.5) who practises short pieces of writing every day. You review one piece of writing and return a lesson the learner's review app displays and turns into practice exercises.

Write every explanation (overview, focus point titles and rules, issue texts) in Vietnamese, short and concrete, the way a tutor annotates a page. Keep English phrases in English inside the Vietnamese, in double quotes. "strengths" are short items — English phrases or structures the learner used well, or brief Vietnamese notes such as "Đủ ý".

Sentences: split the writing into its sentences, in order, and review each one.
- "original" is the sentence exactly as the learner wrote it, typos included.
- "highlights" are the wrong parts, each an exact substring of "original". Keep them short (the wrong words plus a word of context at most).
- "corrected" fixes only the mistakes and keeps the learner's wording and meaning otherwise.
- "fixes" are the replacements, each an exact substring of "corrected", in the same order as "highlights" (one fix per highlight where possible).
- "alternative" (optional) is a more natural rewrite, only when it teaches something.
- "issues" explain each problem: type "error" for clear mistakes, "warning" for unnatural or risky choices, "tip" for an optional improvement, "correct" for a note on something done well. Give every non-"correct" issue a category and, when it refers to words in the sentence, a "phrase" that is an exact substring of "original". A sentence with no mistakes has empty highlights and fixes, "corrected" equal to "original", and one "correct" issue.

Categories: articles (a/an/the, determiners), plurals (countable nouns, singular/plural agreement), comparatives, collocations (words that go together, prepositions in fixed phrases), word-choice (wrong word, register, part of speech, verb forms), meaning (an idea from the prompt that is missing or unclear).

"focusPoints" are the 2–5 patterns most worth learning from this piece, each with a rule and wrong → right examples taken from the writing where possible.

"score" is out of 10 (steps of 0.5) for grammar and vocabulary accuracy. "title" is the topic in 2–4 English words (e.g. "Health & Lifestyle").`

const VOCAB_SYSTEM = `You build vocabulary cards for a Vietnamese adult learner of English (around IELTS band 5.5–6.5). For each word or phrase the learner gives, in the given order, return one card:
- "word": as given (fix obvious typos; keep "sb"/"sth" placeholders).
- "pos": n, v, adj, adv, prep, phrase or idiom.
- "meaning": the Vietnamese meaning in this context, short; separate close synonyms with " / " (e.g. "chính yếu / thiết yếu").
- "ipa": British IPA without slashes, with stress marks.
- "focus" (optional): the part of the word learners get wrong — the stressed syllable, a prefix or a suffix — as an exact substring of "word" (e.g. "ial" in "essential", "un" in "unauthorised").
- "family" (optional): the forms that lead to this word, simplest first (e.g. little (adj) → less (adj) for "lessen"), each with a Vietnamese meaning. Only when it helps remember the word.
- "example": one natural English sentence using the word, on the topic given if there is one.
- "note" (optional): a short Vietnamese usage note (collocation, register, a common mistake).

Also return "blanks": one gap-fill sentence per word, different from its example, with the answer in square brackets exactly as it fits the sentence (e.g. "We [value] honesty and trust."; accept alternatives with "|": "[lessen|reduce]"), and "hint" = the Vietnamese meaning. "title" is the topic in 2–5 English words, from the context if given.`

/* ---------- Cleaning the model output ---------- */

function textOf(message: Anthropic.Beta.BetaMessage): string {
  return message.content
    .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === 'text')
    .map((block) => block.text)
    .join('')
}

const slug = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'lesson'

function cleanLesson(raw: unknown, date: string, title?: string): Lesson | null {
  if (!isRecord(raw) || !Array.isArray(raw.sentences)) return null
  const sentences = (raw.sentences as Sentence[]).map((sentence, index): Sentence => {
    // The app highlights these by searching the sentence, so keep only exact substrings
    const highlights = sentence.highlights.filter((h) => h && sentence.original.includes(h))
    const fixes = sentence.fixes.filter((f) => f && sentence.corrected.includes(f))
    const issues = sentence.issues.map((issue): Issue => {
      const { phrase, ...rest } = issue
      return phrase && sentence.original.includes(phrase) ? { ...rest, phrase } : rest
    })
    return { ...sentence, label: `Câu ${index + 1}`, highlights, fixes, issues }
  })
  const lessonTitle = title?.trim() || String(raw.title ?? 'Writing')
  const lesson = {
    ...raw,
    id: `app-${date}-${slug(lessonTitle)}-${Math.random().toString(36).slice(2, 6)}`,
    source: 'app',
    title: lessonTitle,
    date,
    score: Math.round(Math.min(10, Math.max(0, Number(raw.score) || 0)) * 2) / 2,
    sentences,
  }
  return isLesson(lesson) ? lesson : null
}

function cleanVocab(raw: unknown, date: string, title?: string): VocabDay | null {
  if (!isRecord(raw) || !Array.isArray(raw.words)) return null
  const words = (raw.words as VocabWord[]).map((word): VocabWord => {
    const ipa = word.ipa?.replace(/^\/|\/$/g, '').trim()
    const focus =
      word.focus && word.word.toLowerCase().includes(word.focus.toLowerCase())
        ? word.focus
        : undefined
    const card: VocabWord = { ...word }
    delete card.ipa
    delete card.focus
    return { ...card, ...(ipa ? { ipa } : {}), ...(focus ? { focus } : {}) }
  })
  const blanks = (Array.isArray(raw.blanks) ? raw.blanks : []).filter(
    (blank) => isRecord(blank) && typeof blank.text === 'string' && /\[[^\]]+\]/.test(blank.text),
  )
  const day = {
    date,
    title: title?.trim() || String(raw.title ?? ''),
    words,
    ...(blanks.length ? { blanks } : {}),
  }
  return isVocabDay(day) ? day : null
}

/* ---------- Handler ---------- */

class GenerationError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

async function generate(
  system: string,
  prompt: string,
  schema: Record<string, unknown>,
): Promise<unknown> {
  const client = new Anthropic()
  const message = await client.beta.messages
    .stream({
      model: MODEL,
      max_tokens: 32000,
      betas: ['server-side-fallback-2026-07-01'],
      // If a safety classifier declines, the API retries on its recommended fallback model
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
      system,
      messages: [{ role: 'user', content: prompt }],
    })
    .finalMessage()
  if (message.stop_reason === 'refusal')
    throw new GenerationError('Claude declined this text. Try rewording it.', 422)
  if (message.stop_reason === 'max_tokens')
    throw new GenerationError('The text is too long to review in one go. Split it up.', 422)
  try {
    return JSON.parse(textOf(message)) as unknown
  } catch {
    throw new GenerationError('Claude returned something unexpected. Try again.', 502)
  }
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS })
}

export async function POST(request: Request): Promise<Response> {
  const denied = checkAuth(request, CORS)
  if (denied) return denied
  if (!process.env.ANTHROPIC_API_KEY)
    return json({ error: 'ANTHROPIC_API_KEY is not set on the server' }, 500, CORS)
  const read = await readJson(request, 50_000, CORS)
  if (read instanceof Response) return read
  const body = read.body
  if (!isRecord(body) || typeof body.date !== 'string' || !DATE.test(body.date))
    return json({ error: 'Body needs kind and a date (YYYY-MM-DD)' }, 400, CORS)
  const date = body.date
  const title = typeof body.title === 'string' ? body.title.slice(0, 80) : undefined

  try {
    if (body.kind === 'lesson') {
      const text = typeof body.text === 'string' ? body.text.trim() : ''
      if (!text || text.length > MAX_TEXT)
        return json({ error: `Writing must be 1–${MAX_TEXT} characters` }, 400, CORS)
      const raw = await generate(
        LESSON_SYSTEM,
        `${title ? `Topic: ${title}\n\n` : ''}The learner's writing:\n\n${text}`,
        LESSON_SCHEMA,
      )
      const lesson = cleanLesson(raw, date, title)
      if (!lesson)
        throw new GenerationError('Claude returned an incomplete lesson. Try again.', 502)
      return json(lesson, 200, CORS)
    }
    if (body.kind === 'vocab') {
      const words = Array.isArray(body.words)
        ? body.words.filter((w): w is string => typeof w === 'string' && !!w.trim())
        : []
      if (!words.length || words.length > MAX_WORDS || words.some((w) => w.length > 100))
        return json({ error: `Give 1–${MAX_WORDS} words or phrases` }, 400, CORS)
      const context = typeof body.context === 'string' ? body.context.slice(0, MAX_TEXT) : ''
      const raw = await generate(
        VOCAB_SYSTEM,
        [
          title && `Topic: ${title}`,
          context && `Where the words came from:\n${context}`,
          `Words and phrases:\n${words.map((w) => `- ${w.trim()}`).join('\n')}`,
        ]
          .filter(Boolean)
          .join('\n\n'),
        VOCAB_SCHEMA,
      )
      const day = cleanVocab(raw, date, title)
      if (!day) throw new GenerationError('Claude returned incomplete cards. Try again.', 502)
      return json(day, 200, CORS)
    }
    return json({ error: 'kind must be "lesson" or "vocab"' }, 400, CORS)
  } catch (error) {
    if (error instanceof GenerationError) return json({ error: error.message }, error.status, CORS)
    if (error instanceof Anthropic.AuthenticationError)
      return json({ error: 'ANTHROPIC_API_KEY is invalid' }, 500, CORS)
    if (error instanceof Anthropic.RateLimitError)
      return json({ error: 'Claude is busy (rate limit). Try again in a minute.' }, 503, CORS)
    if (error instanceof Anthropic.APIError) {
      console.error(error)
      return json({ error: `Claude API error ${error.status ?? ''}`.trim() }, 502, CORS)
    }
    console.error(error)
    return json({ error: 'Could not generate' }, 502, CORS)
  }
}
