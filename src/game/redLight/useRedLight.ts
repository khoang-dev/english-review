import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Ref } from 'vue'
import { loadSignFont, useGameSession } from '../useGameSession'
import { createRedLightEngine } from './engine'
import type { Light, Outcome, RedLightEngine } from './engine'
import { GameSounds } from './sounds'

const WORDS = 8
/** Seconds for a word (about 4 are spent running): less towards the end. */
const FIRST_LIMIT = 18
const LAST_LIMIT = 14
/** Seconds the answer stays on screen (longer after a shot, to read the right word). */
const PAUSE_RIGHT = 1.8
const PAUSE_SHOT = 3.6

type Phase = 'ready' | 'running' | 'feedback' | 'over'

/** Rules and state of Red Light, Green Light; the 3D scene on `canvas` is engine.ts. */
export function useRedLight(canvas: Ref<HTMLCanvasElement | null>) {
  const session = useGameSession('english-review:red-light:best', WORDS)
  const { round, rounds, index, progress, sound } = session
  const sounds = new GameSounds()
  watch(sound, (on) => (sounds.enabled = on), { immediate: true })

  const phase = ref<Phase>('ready')
  const paused = ref(false)
  const unsupported = ref(false)
  const light = ref<Light>('green')
  /** Share of the word's time left, 1 → 0. */
  const timeLeft = ref(1)
  /** The answer you are running to right now. */
  const lane = ref<number | null>(null)
  const outcome = ref<Outcome | null>(null)
  /** Goes up with every shot, to replay the flash. */
  const shots = ref(0)

  const playing = computed(() => phase.value === 'running' || phase.value === 'feedback')
  /** For the prompt and buttons: null while running, -1 when no answer was reached. */
  const chosen = computed(() => {
    if (!outcome.value) return null
    return outcome.value.kind === 'reached' ? outcome.value.lane : -1
  })

  let engine: RedLightEngine | undefined

  function showRound() {
    if (!round.value) return
    phase.value = 'running'
    outcome.value = null
    lane.value = null
    timeLeft.value = 1
    const seconds = FIRST_LIMIT + (LAST_LIMIT - FIRST_LIMIT) * progress.value
    engine?.startWord(round.value.options, seconds, rounds.value.length - 1 - index.value)
  }

  function onOutcome(result: Outcome) {
    if (!round.value || phase.value !== 'running') return
    phase.value = 'feedback'
    outcome.value = result
    lane.value = null
    const { answer } = round.value
    const reached = result.kind === 'reached' ? result.lane : null
    const correct = reached === answer
    session.settle(correct)
    engine?.showResult(answer, reached, correct ? PAUSE_RIGHT : PAUSE_SHOT)
  }

  function onDone() {
    if (session.advance()) return showRound()
    phase.value = 'over'
    engine?.setRunning(false)
  }

  function start() {
    sounds.unlock()
    session.begin()
    paused.value = false
    engine?.setRunning(true)
    showRound()
  }

  /** Run to an answer for as long as it is held. */
  function hold(next: number) {
    if (phase.value !== 'running' || paused.value) return
    lane.value = next
    engine?.run(next)
  }
  function release() {
    lane.value = null
    engine?.run(null)
  }

  function setPaused(value: boolean) {
    if (!playing.value || paused.value === value) return
    release()
    paused.value = value
    engine?.setRunning(!value)
  }

  function onKeydown(event: KeyboardEvent) {
    if (!playing.value || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === 'Escape' || event.key === 'p') return setPaused(!paused.value)
    if (!/^[1-3]$/.test(event.key)) return
    event.preventDefault()
    if (!event.repeat) hold(Number(event.key) - 1)
  }
  function onKeyup(event: KeyboardEvent) {
    // Letting go of another key than the one you run with changes nothing
    if (lane.value !== null && event.key === String(lane.value + 1)) release()
  }
  function onVisibility() {
    if (document.hidden) setPaused(true)
  }

  let unmounted = false
  onMounted(async () => {
    window.addEventListener('keydown', onKeydown)
    window.addEventListener('keyup', onKeyup)
    window.addEventListener('blur', release)
    document.addEventListener('visibilitychange', onVisibility)
    await loadSignFont()
    if (unmounted || !canvas.value) return
    try {
      engine = createRedLightEngine(canvas.value, sounds, {
        onLight: (next) => (light.value = next),
        onTime: (left) => (timeLeft.value = left),
        onShot: () => shots.value++,
        onOutcome,
        onDone,
      })
      engine.setRunning(phase.value !== 'over')
      if (phase.value === 'running') showRound()
    } catch {
      unsupported.value = true
    }
  })
  onBeforeUnmount(() => {
    unmounted = true
    window.removeEventListener('keydown', onKeydown)
    window.removeEventListener('keyup', onKeyup)
    window.removeEventListener('blur', release)
    document.removeEventListener('visibilitychange', onVisibility)
    engine?.dispose()
    sounds.dispose()
  })

  return {
    ...session,
    phase,
    paused,
    playing,
    unsupported,
    light,
    timeLeft,
    lane,
    outcome,
    chosen,
    shots,
    start,
    hold,
    release,
    setPaused,
  }
}
