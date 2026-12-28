import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import { LANES } from '../rounds'
import { loadSignFont, useGameSession } from '../useGameSession'
import type { Insets } from '../useInsets'
import { CARS } from './cars'
import { createRacerEngine } from './engine'
import type { RacerEngine, RaceState } from './engine'
import { GATES, RIVALS } from './track'
import type { CarId } from './types'

const CAR_KEY = 'english-review:racer:car'

type Phase = 'garage' | 'race' | 'over'

const AT_THE_START: RaceState = {
  place: RIVALS + 1,
  speed: 0,
  boost: 0,
  progress: 0,
  rivals: [],
}

/** The car of the last visit. */
function savedCar(): { car: CarId; paint: number } {
  try {
    const { car, paint } = JSON.parse(localStorage.getItem(CAR_KEY) ?? '{}')
    const spec = CARS.find(({ id }) => id === car)
    if (spec) return { car: spec.id, paint: spec.paints[paint] ? paint : 0 }
  } catch {
    // Nothing saved, or storage unavailable
  }
  return { car: CARS[0]!.id, paint: 0 }
}

/** Rules and state of Sunset Racer; the 3D scene on `canvas` is engine.ts. */
export function useRacer(canvas: Ref<HTMLCanvasElement | null>) {
  const session = useGameSession('english-review:racer:best', GATES.length, {
    lives: Infinity,
    greeting: 'Start your engines!',
  })

  const phase = ref<Phase>('garage')
  /** The whole road is built. */
  const loaded = ref(false)
  const paused = ref(false)
  const unsupported = ref(false)
  /** Covers the picture for a moment while the car is moved somewhere else. */
  const veiled = ref(true)

  const saved = savedCar()
  const car = ref(saved.car)
  const paint = ref(saved.paint)

  const lane = ref(1)
  const chosen = ref<number | null>(null)
  /** Is there a question on the screen? */
  const asking = ref(false)
  const countdown = ref(0)
  const place = ref(RIVALS + 1)
  const race = shallowRef(AT_THE_START)

  const playing = computed(() => phase.value === 'race')

  let engine: RacerEngine | undefined

  watch([car, paint], () => {
    engine?.setCar(car.value, paint.value)
    try {
      localStorage.setItem(CAR_KEY, JSON.stringify({ car: car.value, paint: paint.value }))
    } catch {
      // Storage unavailable: just not remembered
    }
  })
  function chooseCar(id: CarId) {
    car.value = id
    paint.value = 0
  }

  watch(session.sound, (on) => {
    if (engine) engine.audio.enabled = on
  })

  /** Do something behind a dark screen. */
  let veil: ReturnType<typeof setTimeout> | undefined
  function behindVeil(change: () => void) {
    veiled.value = true
    clearTimeout(veil)
    veil = setTimeout(() => {
      change()
      veiled.value = false
    }, 350)
  }

  function start() {
    if (!engine || !loaded.value) return
    engine.audio.unlock()
    session.begin()
    const again = phase.value !== 'garage'
    const go = () => {
      paused.value = false
      lane.value = 1
      chosen.value = null
      asking.value = false
      countdown.value = 0
      race.value = AT_THE_START
      phase.value = 'race'
      engine?.startRace(session.rounds.value)
      engine?.setRunning(true)
    }
    // From the garage the camera flies behind the car; otherwise the car is far down the road
    if (again) behindVeil(go)
    else go()
  }

  function openGarage() {
    behindVeil(() => {
      phase.value = 'garage'
      engine?.showGarage()
    })
  }

  function onGate(picked: number) {
    chosen.value = lane.value = picked
    session.settle(picked === session.round.value?.answer)
  }
  function onNext() {
    chosen.value = null
    asking.value = session.advance()
  }

  function setLane(value: number) {
    const target = Math.min(LANES - 1, Math.max(0, value))
    lane.value = target
    engine?.steer(target)
  }
  /** Tap on a word: go to its lane, or hurry when already there. */
  function choose(value: number) {
    if (phase.value !== 'race' || paused.value || chosen.value !== null) return
    if (value === lane.value) engine?.rush()
    else setLane(value)
  }

  function setPaused(value: boolean) {
    if (!playing.value || paused.value === value) return
    paused.value = value
    engine?.setRunning(!value)
  }

  function onKeydown(event: KeyboardEvent) {
    if (!playing.value || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === 'Escape' || event.key === 'p') return setPaused(!paused.value)
    if (paused.value) return
    if (event.key === 'ArrowLeft') setLane(lane.value - 1)
    else if (event.key === 'ArrowRight') setLane(lane.value + 1)
    else if (event.key === 'ArrowUp') engine?.rush()
    else if (/^[1-3]$/.test(event.key)) setLane(Number(event.key) - 1)
    else return
    event.preventDefault()
  }
  function onVisibility() {
    if (playing.value && document.hidden) setPaused(true)
    else if (!playing.value) engine?.setRunning(!document.hidden)
  }

  let unmounted = false
  onMounted(async () => {
    window.addEventListener('keydown', onKeydown)
    document.addEventListener('visibilitychange', onVisibility)
    await loadSignFont()
    if (unmounted || !canvas.value) return
    try {
      engine = createRacerEngine(
        canvas.value,
        { car: car.value, paint: paint.value },
        {
          visible: () => (veiled.value = false),
          ready: () => (loaded.value = true),
          countdown(stage) {
            countdown.value = stage
            if (stage === 4) asking.value = true
          },
          gate: onGate,
          next: onNext,
          state: (state) => (race.value = state),
          finish(at) {
            place.value = at
            phase.value = 'over'
          },
        },
      )
      engine.audio.enabled = session.sound.value
      engine.setRunning(!document.hidden)
    } catch {
      unsupported.value = true
    }
  })
  onBeforeUnmount(() => {
    unmounted = true
    clearTimeout(veil)
    window.removeEventListener('keydown', onKeydown)
    document.removeEventListener('visibilitychange', onVisibility)
    engine?.dispose()
  })

  return {
    ...session,
    phase,
    loaded,
    paused,
    playing,
    unsupported,
    veiled,
    car,
    paint,
    chooseCar,
    lane,
    chosen,
    asking,
    countdown,
    place,
    race,
    start,
    openGarage,
    choose,
    setLane,
    setPaused,
    setInsets: (insets: Insets) => engine?.setInsets(insets),
    drag: (movement: { x: number; y: number } | null) => engine?.drag(movement),
    /** Phones keep sound locked until the first tap. */
    unlockSound: () => engine?.audio.unlock(),
  }
}
