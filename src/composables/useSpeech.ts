import { ref } from 'vue'

/**
 * Read English aloud with the browser's built-in speech (Web Speech API, no server). Prefers a
 * US English voice, falls back to any English one. `supported` is false where the browser has none.
 */

export const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window

/** The text being read right now, if any. */
const speaking = ref<string | null>(null)

function englishVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices()
  return (
    // Some Android browsers report 'en_US' instead of 'en-US'
    voices.find((v) => v.lang.replace('_', '-') === 'en-US') ??
    voices.find((v) => v.lang.replace('_', '-').startsWith('en-US')) ??
    voices.find((v) => v.lang.startsWith('en'))
  )
}

/** Only the English to read: drops notes in brackets and marks like ✓ or →. */
export function speakable(text: string): string {
  return text
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[✓✗→←…]/g, ' ')
    .replace(/\b(sb|sth)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Read `text`; reading the same text again stops it. `rate` < 1 is slower (dictation). */
function speak(text: string, rate = 0.95) {
  if (!speechSupported) return
  const synth = window.speechSynthesis
  const wasSame = speaking.value === text
  synth.cancel()
  speaking.value = null
  if (wasSame) return
  const utterance = new SpeechSynthesisUtterance(text)
  const voice = englishVoice()
  if (voice) utterance.voice = voice
  utterance.lang = voice?.lang ?? 'en-US'
  utterance.rate = rate
  utterance.onend = utterance.onerror = () => {
    if (speaking.value === text) speaking.value = null
  }
  speaking.value = text
  synth.speak(utterance)
}

function stop() {
  if (!speechSupported) return
  window.speechSynthesis.cancel()
  speaking.value = null
}

export function useSpeech() {
  return { supported: speechSupported, speaking, speak, stop }
}
