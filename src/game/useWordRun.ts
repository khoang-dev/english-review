import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import type { Ref } from 'vue'
import { vocabulary } from '@/data/vocabulary'
import { useProgress } from '@/composables/useProgress'
import { useSpeech, speakable } from '@/composables/useSpeech'
import { createWordRunEngine } from './engine'
import type { WordRunEngine } from './engine'
import { LANES, buildRounds } from './rounds'
import type { GameRound } from './rounds'

export const MAX_HEARTS = 3
/** Seconds to read and choose: relaxed for the first gate, a bit quicker towards the end. */
const FIRST_GATE = 8
const LAST_GATE = 5.5
/** Seconds the answer stays on screen (longer after a mistake, to read the right word). */
const PAUSE_RIGHT = 1.3
const PAUSE_WRONG = 3

const BEST_KEY = 'english-review:word-run:best'
const SOUND_KEY = 'english-review:word-run:sound'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage unavailable: just not remembered
  }
}

type Phase = 'ready' | 'running' | 'feedback' | 'over'

/** Rules and state of Word Run; the 3D scene on `canvas` is engine.ts. */
export function useWordRun(canvas: Ref<HTMLCanvasElement | null>) {
  const { record, isDueToday, needsReview } = useProgress()
  const { speak } = useSpeech()

  const phase = ref<Phase>('ready')
  const paused = ref(false)
  const unsupported = ref(false)
  const rounds = shallowRef<GameRound[]>([])
  const index = ref(0)
  const lane = ref(Math.floor(LANES / 2))
  const chosen = ref<number | null>(null)
  const hearts = ref(MAX_HEARTS)
  const points = ref(0)
  const combo = ref(0)
  const right = ref(0)
  const missed = shallowRef<GameRound[]>([])
  const best = ref(Number(read(BEST_KEY)) || 0)
  const newBest = ref(false)
  const sound = ref(read(SOUND_KEY) !== 'off')

  const round = computed(() => rounds.value[index.value])
  const playing = computed(() => phase.value === 'running' || phase.value === 'feedback')

  let engine: WordRunEngine | undefined

  // The wait after an answer stops while the game is paused
  let timer: ReturnType<typeof setTimeout> | undefined
  let wait = 0
  let waitStarted = 0
  function startWait() {
    waitStarted = performance.now()
    timer = setTimeout(next, wait)
  }

  function showRound() {
    if (!round.value) return
    phase.value = 'running'
    chosen.value = null
    const t = rounds.value.length > 1 ? index.value / (rounds.value.length - 1) : 0
    engine?.showGates(round.value.options, FIRST_GATE + (LAST_GATE - FIRST_GATE) * t)
  }

  function answer(picked: number) {
    const current = round.value
    if (!current || phase.value !== 'running') return
    phase.value = 'feedback'
    chosen.value = picked
    const correct = picked === current.answer
    engine?.showResult(picked, current.answer)
    record(current.id, correct)
    if (correct) {
      right.value++
      combo.value++
      // 10 a word, plus 5 for each right answer in a row before it (at most 20 extra)
      points.value += 10 + Math.min(4, combo.value - 1) * 5
    } else {
      combo.value = 0
      hearts.value--
      missed.value = [...missed.value, current]
    }
    if (sound.value) speak(speakable(current.word.word))
    wait = (correct ? PAUSE_RIGHT : PAUSE_WRONG) * 1000
    startWait()
  }

  function next() {
    if (!hearts.value || index.value + 1 >= rounds.value.length) {
      phase.value = 'over'
      newBest.value = points.value > best.value
      if (newBest.value) {
        best.value = points.value
        write(BEST_KEY, String(points.value))
      }
      engine?.setRunning(false)
      return
    }
    index.value++
    showRound()
  }

  function start() {
    clearTimeout(timer)
    rounds.value = buildRounds(vocabulary, { isDue: isDueToday, needsReview })
    index.value = 0
    hearts.value = MAX_HEARTS
    points.value = combo.value = right.value = 0
    missed.value = []
    newBest.value = false
    paused.value = false
    setLane(Math.floor(LANES / 2))
    engine?.setRunning(true)
    // Phones only allow speech later on if it was first used in a tap
    if (sound.value) speak('Ready? Go!')
    showRound()
  }

  /** Move to a lane; choosing the lane you're in rushes to the gate. */
  function setLane(value: number) {
    const target = Math.min(LANES - 1, Math.max(0, value))
    lane.value = target
    engine?.setLane(target)
  }
  function choose(value: number) {
    if (phase.value !== 'running' || paused.value) return
    if (value === lane.value) engine?.dash()
    else setLane(value)
  }

  function setPaused(value: boolean) {
    if (!playing.value || paused.value === value) return
    paused.value = value
    engine?.setRunning(!value)
    if (phase.value !== 'feedback') return
    if (value) {
      clearTimeout(timer)
      wait = Math.max(300, wait - (performance.now() - waitStarted))
    } else startWait()
  }

  function toggleSound() {
    sound.value = !sound.value
    write(SOUND_KEY, sound.value ? 'on' : 'off')
    if (!sound.value && 'speechSynthesis' in window) window.speechSynthesis.cancel()
  }

  function onKeydown(event: KeyboardEvent) {
    if (!playing.value || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === 'Escape' || event.key === 'p') return setPaused(!paused.value)
    if (paused.value || phase.value !== 'running') return
    if (event.key === 'ArrowLeft') setLane(lane.value - 1)
    else if (event.key === 'ArrowRight') setLane(lane.value + 1)
    else if (event.key === 'ArrowUp') engine?.dash()
    else if (/^[1-3]$/.test(event.key)) setLane(Number(event.key) - 1)
    else return
    event.preventDefault()
  }
  function onVisibility() {
    if (document.hidden) setPaused(true)
  }

  let unmounted = false
  onMounted(async () => {
    window.addEventListener('keydown', onKeydown)
    document.addEventListener('visibilitychange', onVisibility)
    // The signs are drawn on a canvas, which doesn't wait for web fonts by itself
    await document.fonts?.load("800 64px 'Nunito Variable'", 'ab').catch(() => undefined)
    if (unmounted || !canvas.value) return
    try {
      engine = createWordRunEngine(canvas.value, answer)
      engine.setRunning(phase.value !== 'over')
      if (phase.value === 'running') showRound()
    } catch {
      unsupported.value = true
    }
  })
  onBeforeUnmount(() => {
    unmounted = true
    clearTimeout(timer)
    window.removeEventListener('keydown', onKeydown)
    document.removeEventListener('visibilitychange', onVisibility)
    engine?.dispose()
  })

  return {
    phase,
    paused,
    playing,
    unsupported,
    rounds,
    round,
    index,
    lane,
    chosen,
    hearts,
    points,
    combo,
    right,
    missed,
    best,
    newBest,
    sound,
    start,
    choose,
    setLane,
    setPaused,
    toggleSound,
  }
}
