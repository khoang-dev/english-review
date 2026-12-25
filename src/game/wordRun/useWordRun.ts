import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { Ref } from 'vue'
import { createWordRunEngine } from './engine'
import type { WordRunEngine } from './engine'
import { LANES } from '../rounds'
import { loadSignFont, useGameSession } from '../useGameSession'

const WORDS = 10
/** Seconds to read and choose: relaxed for the first gate, a bit quicker towards the end. */
const FIRST_GATE = 8
const LAST_GATE = 5.5
/** Seconds the answer stays on screen (longer after a mistake, to read the right word). */
const PAUSE_RIGHT = 1.3
const PAUSE_WRONG = 3

type Phase = 'ready' | 'running' | 'feedback' | 'over'

/** Rules and state of Word Run; the 3D scene on `canvas` is engine.ts. */
export function useWordRun(canvas: Ref<HTMLCanvasElement | null>) {
  const session = useGameSession('english-review:word-run:best', WORDS)
  const { round, progress } = session

  const phase = ref<Phase>('ready')
  const paused = ref(false)
  const unsupported = ref(false)
  const lane = ref(Math.floor(LANES / 2))
  const chosen = ref<number | null>(null)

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
    const seconds = FIRST_GATE + (LAST_GATE - FIRST_GATE) * progress.value
    engine?.showGates(round.value.options, seconds)
  }

  function answer(picked: number) {
    const current = round.value
    if (!current || phase.value !== 'running') return
    phase.value = 'feedback'
    chosen.value = picked
    const correct = picked === current.answer
    engine?.showResult(picked, current.answer)
    session.settle(correct)
    wait = (correct ? PAUSE_RIGHT : PAUSE_WRONG) * 1000
    startWait()
  }

  function next() {
    if (session.advance()) return showRound()
    phase.value = 'over'
    engine?.setRunning(false)
  }

  function start() {
    clearTimeout(timer)
    session.begin()
    paused.value = false
    setLane(Math.floor(LANES / 2))
    engine?.setRunning(true)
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
    await loadSignFont()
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
    ...session,
    phase,
    paused,
    playing,
    unsupported,
    lane,
    chosen,
    start,
    choose,
    setLane,
    setPaused,
  }
}
