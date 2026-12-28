import { Group, MathUtils, Mesh, Sphere, Vector3 } from 'three'
import type { BufferGeometry, Material } from 'three'
import { disposeTree } from '../../dispose'
import { LANES } from '../../rounds'
import { shared } from '../shared'
import { FINISH, GATES, laneX, matrixAt, put, zoneAt } from '../track'
import type { Detail, Frame, Gates } from '../types'
import { createCarpetGeometry, createCarpetMaterial } from './gates/carpet'
import {
  createCurtainGeometry,
  createCurtainMaterial,
  createPillarGeometry,
  createPillarMaterial,
} from './gates/curtains'
import { createFinish } from './gates/finish'
import { createGantryGeometry, createGantryMaterial, createStripMaterial } from './gates/gantry'
import { createGateState } from './gates/light'
import { Marks } from './gates/marks'
import { createPanelGeometry, createPanelMaterial } from './gates/panels'
import { START_GANTRY, createStart } from './gates/start'
import { WordSheet, createDigits } from './gates/words'

/** So many gates can be seen at once: they are 430 m apart, and hidden beyond `AHEAD`. */
const POOL = 3
const AHEAD = 850
const BEHIND = 45
/** From here on the words light up, one lane after the other, until they are all there. */
const WAKE = { from: 330, to: 275 }

/** The words float larger than life down to this distance, then sink into their lanes. */
const NEAR = 14
const FAR = 88

export function createGates(detail: Detail): Gates {
  const group = new Group()
  const words: (string[] | undefined)[] = []
  const answers: ({ chosen: number; answer: number; since: number } | undefined)[] = []

  const gantry = createGantryGeometry()
  const steel = createGantryMaterial()
  const panels = createPanelGeometry()
  const curtains = createCurtainGeometry()
  const pillars = createPillarGeometry()
  const digits = createDigits()
  // Their corners are placed by the shader, so three.js can't know where they are
  for (const geometry of [panels, curtains, pillars])
    geometry.boundingSphere = new Sphere(new Vector3(0, 40, 0), 60)
  const carpets = GATES.map((s) => createCarpetGeometry(s, matrixAt(s).invert()))

  const sets = Array.from({ length: POOL }, () => {
    const state = createGateState()
    const sheet = new WordSheet()
    const add = (geometry: BufferGeometry, material: Material) => {
      const mesh = new Mesh(geometry, material)
      stand.add(mesh)
      return mesh
    }
    const stand = new Group()
    stand.visible = false
    add(gantry.structure, steel).castShadow = true
    add(gantry.strips, createStripMaterial(state))
    const carpet = add(carpets[0]!, createCarpetMaterial(state, detail.calm))
    add(curtains, createCurtainMaterial(state, detail.calm))
    const far = { value: 0 }
    const pillar = add(pillars, createPillarMaterial(state, far))
    add(panels, createPanelMaterial(state, sheet.texture, digits, detail.calm))
    group.add(stand)
    return {
      state,
      sheet,
      stand,
      carpet,
      pillar,
      far,
      index: -1,
      opened: 0,
      drawn: undefined as unknown,
    }
  })
  type Set = (typeof sets)[number]

  const marks = new Marks(detail.calm)
  const start = createStart(steel, detail.calm)
  const finish = createFinish(steel, detail.calm)
  group.add(marks.group, start.group, finish)

  function updateSet(set: Set, first: number, { s, dt, camera }: Frame) {
    let index = first
    while (index < GATES.length && GATES[index]! < s - BEHIND) index += POOL
    const distance = (GATES[index] ?? Infinity) - s
    set.stand.visible = distance < AHEAD
    if (!set.stand.visible) return
    const fresh = set.index !== index
    if (fresh) {
      set.index = index
      put(set.stand, GATES[index]!)
      set.carpet.geometry = carpets[index]!
      set.opened = 0
    }
    const own = words[index]
    if (own && set.drawn !== own) {
      set.sheet.draw(own)
      if (set.drawn && !fresh) set.opened = 0
      set.drawn = own
    }

    // The lanes light up one after the other; words that come late still take their time
    const wake = own ? MathUtils.clamp((WAKE.from - distance) / (WAKE.from - WAKE.to), 0, 1) : 0
    set.opened = fresh ? wake : set.opened + MathUtils.clamp(wake - set.opened, -dt * 1.6, dt * 1.6)
    const { uOpen, uFocus, uMark, uSince, uGrow, uLift } = set.state
    const answer = answers[index]
    if (answer) answer.since += dt
    uSince.value = answer?.since ?? 0
    for (let lane = 0; lane < LANES; lane++) {
      uOpen.value.setComponent(lane, MathUtils.clamp(set.opened * 1.6 - lane * 0.3, 0, 1))
      const near = MathUtils.clamp(1.25 - Math.abs(shared.uPlayerX.value - laneX(lane)) / 2.2, 0, 1)
      const focus = near * MathUtils.smoothstep(150 - distance, 0, 60)
      const before = uFocus.value.getComponent(lane)
      uFocus.value.setComponent(lane, fresh ? focus : MathUtils.damp(before, focus, 9, dt))
      uMark.value.setComponent(
        lane,
        !answer ? 0 : lane === answer.answer ? 1 : lane === answer.chosen ? 2 : 3,
      )
    }

    const tunnel = zoneAt(GATES[index]!) === 'tunnel'
    const most = tunnel ? 1.3 : camera.aspect < 1 ? 2.9 : 2.6
    uGrow.value = 1 + (most - 1) * MathUtils.smoothstep(distance, NEAR, FAR)
    set.far.value = tunnel ? 0 : set.opened * MathUtils.smoothstep(distance, 70, 190)
    set.pillar.visible = set.far.value > 0
    uLift.value = tunnel ? 0 : (uGrow.value - 1) * 2.4
  }

  return {
    group,
    show(index, next) {
      words[index] = [...next]
      answers[index] = undefined
    },
    result(index, chosen, answer) {
      answers[index] = { chosen, answer, since: 0 }
      marks.start(GATES[index]!, chosen, answer)
    },
    lights: start.setStage,
    reset() {
      words.length = answers.length = 0
      marks.clear()
      start.setStage(0)
      for (const set of sets) {
        set.index = -1
        set.drawn = undefined
      }
    },
    update(frame) {
      sets.forEach((set, i) => updateSet(set, i, frame))
      marks.update(frame.dt, frame.speed)
      start.group.visible = frame.s < START_GANTRY + BEHIND
      finish.visible = frame.s > FINISH - 1200
    },
    dispose() {
      disposeTree(group)
      for (const carpet of carpets) carpet.dispose()
      for (const { sheet } of sets) sheet.dispose()
      digits.dispose()
    },
  }
}
