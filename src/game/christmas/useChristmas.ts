import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Ref } from 'vue'
import type { VocabWord } from '@/types/vocabulary'
import { shuffle } from '@/utils/text'
import { loadSignFont, useGameSession } from '../useGameSession'
import { createChristmasEngine } from './engine'
import type { ChristmasEngine } from './engine'
import { JingleSounds } from './sounds'
import { TREE_ROWS } from './tree'

/** Wrong letters (or hints) until the word is spelled for you. */
export const TRIES = 3
const DECOYS = 2
/** Seconds a finished word stays on screen. */
const PAUSE_RIGHT = 2.6
const PAUSE_MISSED = 3.6

type Phase = 'ready' | 'spelling' | 'solved' | 'finale' | 'over'

export interface LetterTile {
  id: number
  letter: string
  used: boolean
}

/** What you spell: the word without "sb/sth", or '' when it isn't one word that fits the tree. */
export function spelling(word: VocabWord): string {
  const text = word.word.replace(/\b(sb|sth)\b/g, '').replace(/[\s/]+$/, '')
  return /^[a-z]{3,10}$/i.test(text) ? text.toLowerCase() : ''
}

/** Rules and state of Light the Tree; the 3D scene on `canvas` is engine.ts. */
export function useChristmas(canvas: Ref<HTMLCanvasElement | null>) {
  const session = useGameSession('english-review:christmas:best', TREE_ROWS, {
    lives: Infinity,
    accept: (word) => !!spelling(word),
  })
  const { round, rounds, index, sound } = session
  const sounds = new JingleSounds()
  watch(sound, (on) => (sounds.enabled = on), { immediate: true })

  const phase = ref<Phase>('ready')
  /** The scene is there and the game can start. */
  const loaded = ref(false)
  const paused = ref(false)
  const unsupported = ref(false)
  const tiles = ref<LetterTile[]>([])
  /** Letters already on the tree. */
  const filled = ref(0)
  const triesLeft = ref(TRIES)
  /** The tile that was just wrong, to shake it. */
  const wrongTile = ref<number | null>(null)
  /** Per word: true when spelled, false when it had to be shown. */
  const results = ref<boolean[]>([])

  const playing = computed(() => ['spelling', 'solved', 'finale'].includes(phase.value))
  const letters = computed(() => (round.value ? [...spelling(round.value.word)] : []))

  let engine: ChristmasEngine | undefined

  function dealTiles() {
    const word = letters.value.join('')
    const others = shuffle([...'abcdefghiklmnoprstuwy'].filter((letter) => !word.includes(letter)))
    let mixed = [...letters.value, ...others.slice(0, DECOYS)]
    do mixed = shuffle(mixed)
    while (mixed.join('').includes(word))
    // Ids are new for every word, so no button carries over the look of an old one
    tiles.value = mixed.map((letter, i) => ({ id: index.value * 100 + i, letter, used: false }))
  }

  function showRound() {
    phase.value = 'spelling'
    filled.value = 0
    triesLeft.value = TRIES
    wrongTile.value = null
    dealTiles()
    engine?.look(index.value)
  }

  function start() {
    sounds.unlock()
    session.begin()
    // Short words first: the tree is narrow at the top
    rounds.value = [...rounds.value].sort(
      (a, b) => spelling(a.word).length - spelling(b.word).length,
    )
    results.value = []
    paused.value = false
    engine?.reset()
    engine?.setRunning(true)
    showRound()
  }

  /** Put the next letter on the tree, flying from its tile. */
  function place(tile: LetterTile) {
    const element = document.querySelector(`[data-tile="${tile.id}"]`)
    const box = (element ?? canvas.value)?.getBoundingClientRect()
    tile.used = true
    wrongTile.value = null
    engine?.hang(
      tile.letter,
      { row: index.value, index: filled.value, count: letters.value.length },
      { x: box ? box.left + box.width / 2 : 0, y: box ? box.top + box.height / 2 : 0 },
    )
    filled.value++
    sounds.letter()
  }

  const nextTile = () =>
    tiles.value.find((tile) => !tile.used && tile.letter === letters.value[filled.value])

  function finish(correct: boolean) {
    phase.value = 'solved'
    // Not before the last bauble has landed
    engine?.after(0.7, () => {
      session.settle(correct)
      results.value = [...results.value, correct]
      engine?.lightRow(index.value, correct ? 1 : 0.4)
      if (correct) sounds.word()
      engine?.after(correct ? PAUSE_RIGHT : PAUSE_MISSED, next)
    })
  }

  function next() {
    if (session.advance()) return showRound()
    phase.value = 'finale'
    sounds.finale()
    engine?.finale(() => (phase.value = 'over'))
  }

  /** Out of tries: the rest of the word flies up by itself. */
  function reveal() {
    phase.value = 'solved'
    const step = () => {
      const tile = nextTile()
      if (!tile) return finish(false)
      place(tile)
      engine?.after(0.22, step)
    }
    engine?.after(0.5, step)
  }

  const canSpell = () => phase.value === 'spelling' && !paused.value

  function press(tile: LetterTile) {
    if (!canSpell() || tile.used) return
    if (tile.letter === letters.value[filled.value]) {
      place(tile)
      if (filled.value === letters.value.length) finish(true)
      return
    }
    triesLeft.value--
    wrongTile.value = tile.id
    sounds.wrong()
    if (!triesLeft.value) reveal()
  }

  /** Place the next letter for you, for the price of one try. */
  function hint() {
    const tile = nextTile()
    if (!canSpell() || !tile) return
    triesLeft.value--
    place(tile)
    if (filled.value === letters.value.length) finish(triesLeft.value > 0)
    else if (!triesLeft.value) reveal()
  }

  function setPaused(value: boolean) {
    if (!playing.value || paused.value === value) return
    paused.value = value
    engine?.setRunning(!value)
  }

  function onKeydown(event: KeyboardEvent) {
    if (!playing.value || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === 'Escape') return setPaused(!paused.value)
    if (event.repeat || !/^[a-z]$/i.test(event.key)) return
    const letter = event.key.toLowerCase()
    const tile = tiles.value.find((other) => !other.used && other.letter === letter)
    if (tile) press(tile)
  }

  let unmounted = false
  onMounted(async () => {
    window.addEventListener('keydown', onKeydown)
    await loadSignFont()
    if (unmounted || !canvas.value) return
    try {
      engine = createChristmasEngine(canvas.value)
      engine.look(null)
      engine.setRunning(true)
      loaded.value = true
    } catch {
      unsupported.value = true
    }
  })
  onBeforeUnmount(() => {
    unmounted = true
    window.removeEventListener('keydown', onKeydown)
    engine?.dispose()
    sounds.dispose()
  })

  return {
    ...session,
    phase,
    loaded,
    paused,
    playing,
    unsupported,
    letters,
    tiles,
    filled,
    triesLeft,
    wrongTile,
    results,
    start,
    press,
    hint,
    setPaused,
    setInsets: (insets: Parameters<ChristmasEngine['setInsets']>[0]) => engine?.setInsets(insets),
  }
}
