import { onBeforeUnmount, ref } from 'vue'

/**
 * Turn speech into text with the browser's own recognition (Web Speech API). The browser usually
 * sends the voice to its maker's servers (Google, Apple), so it only runs when asked to.
 */

/** The parts of the API used here; TypeScript's DOM types don't include it. */
interface Recognition {
  lang: string
  maxAlternatives: number
  onresult: ((event: { results: SpeechRecognitionResultList }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type RecognitionClass = new () => Recognition

const Recogniser =
  typeof window === 'undefined'
    ? undefined
    : ((
        window as {
          SpeechRecognition?: RecognitionClass
          webkitSpeechRecognition?: RecognitionClass
        }
      ).SpeechRecognition ??
      (window as { webkitSpeechRecognition?: RecognitionClass }).webkitSpeechRecognition)

export const recognitionSupported = !!Recogniser

/** Some browsers offer the API but never answer. */
const MAX_MS = 30_000

export type RecognitionProblem = 'silent' | 'blocked' | 'unavailable'

export function useRecognition() {
  const listening = ref(false)
  const problem = ref<RecognitionProblem>()
  /** What was heard, best guess first; undefined until there is a result. */
  const heard = ref<string[]>()

  let current: Recognition | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  /** Forget the result and anything still being heard. */
  function clear() {
    const old = current
    current = undefined
    clearTimeout(timer)
    old?.abort()
    listening.value = false
    problem.value = undefined
    heard.value = undefined
  }

  function finish(failure?: RecognitionProblem) {
    current = undefined
    clearTimeout(timer)
    listening.value = false
    if (!heard.value) problem.value = failure ?? 'silent'
  }

  function start() {
    if (!Recogniser) return
    clear()
    const recognition = new Recogniser()
    recognition.lang = 'en-US'
    recognition.maxAlternatives = 5
    let failure: RecognitionProblem | undefined
    recognition.onresult = ({ results }) => {
      if (recognition !== current) return
      // A long sentence can come in several pieces, each with its own guesses
      const pieces = Array.from(results)
      const guesses = Math.max(...pieces.map((piece) => piece.length))
      heard.value = Array.from({ length: guesses }, (_, i) =>
        pieces.map((piece) => (piece[i] ?? piece[0])?.transcript ?? '').join(' '),
      ).filter((text) => text.trim())
      if (!heard.value.length) heard.value = undefined
    }
    recognition.onerror = ({ error }) => {
      failure =
        error === 'no-speech' || error === 'aborted'
          ? 'silent'
          : error === 'not-allowed'
            ? 'blocked'
            : 'unavailable'
    }
    recognition.onend = () => {
      if (recognition === current) finish(failure)
    }
    current = recognition
    listening.value = true
    timer = setTimeout(() => {
      if (recognition !== current) return
      finish('unavailable')
      recognition.abort()
    }, MAX_MS)
    try {
      recognition.start()
    } catch {
      finish('unavailable')
    }
  }

  /** Stop listening and use what was heard so far. */
  function stop() {
    current?.stop()
  }

  onBeforeUnmount(clear)

  return { listening, problem, heard, start, stop, clear }
}
