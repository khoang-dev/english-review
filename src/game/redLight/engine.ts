import {
  CylinderGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { disposeTree } from '../dispose'
import { LANES } from '../rounds'
import { Confetti } from './confetti'
import {
  Goal,
  HAIR_COLORS,
  PALETTE,
  box,
  createBunting,
  createDoll,
  createGuard,
  createMural,
  createRunner,
  createSand,
  createSky,
  createTree,
} from './models'
import type { Runner } from './models'
import type { GameSounds } from './sounds'

export type Light = 'green' | 'turning' | 'red'
/** How a word ended: at an answer, caught moving on red, or out of time. */
export type Outcome = { kind: 'reached'; lane: number } | { kind: 'caught' } | { kind: 'timeout' }

const LANE_WIDTH = 2.5
/** Distance from the start line to the answers. The scenery repeats at this length. */
const FIELD = 18
/** Slow enough that one green light (at most 3.4 s, plus turning) never gets you all the way. */
const RUN_SPEED = 4.4
const WALL_X = 11
const WALL_HEIGHT = 8
/** Length of one picture on the walls. */
const MURAL = 44
const CAMERA = new Vector3(0, 5.2, 8)
/** Moving this long into a red light is still forgiven (seconds). */
const GRACE = 0.28
const TURN_TIME = 0.5
/** Seconds from the end of a word to the shot, so you can see it coming. */
const SHOT_DELAY = 0.35

const laneX = (lane: number) => (lane - (LANES - 1) / 2) * LANE_WIDTH

interface Extra {
  runner: Runner
  speed: number
  phase: number
  /** Seconds since it was caught moving; undefined while in the game. */
  fallen?: number
  careless: boolean
}

export interface RedLightEvents {
  onLight: (light: Light) => void
  /** Share of the time left, 1 → 0. */
  onTime: (left: number) => void
  onOutcome: (outcome: Outcome) => void
  /** The shot after a lost word. */
  onShot: () => void
  /** The result has been on screen long enough. */
  onDone: () => void
}

export interface RedLightEngine {
  /** Start a word: `wordsLeft` brings the doll closer as it gets smaller. */
  startWord: (options: string[], seconds: number, wordsLeft: number) => void
  /** Show the right answer after an outcome, then call `onDone` after `seconds`. */
  showResult: (answer: number, chosen: number | null, seconds: number) => void
  /** Run towards an answer, or stand still with `null`. */
  run: (lane: number | null) => void
  setRunning: (running: boolean) => void
  dispose: () => void
}

/**
 * The 3D side of Red Light, Green Light: the field, the light and who gets caught. Words, hearts
 * and points are in useRedLight.ts. Throws when the browser has no WebGL.
 */
export function createRedLightEngine(
  canvas: HTMLCanvasElement,
  sounds: GameSounds,
  events: RedLightEvents,
): RedLightEngine {
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const scene = new Scene()
  scene.background = createSky()
  scene.fog = new Fog('#ffe9cc', 45, 130)
  const camera = new PerspectiveCamera(60, 1, 0.1, 200)

  const sun = new DirectionalLight('#fff0cf', 2.6)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.normalBias = 0.04
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 26, bottom: -14, far: 70 })
  scene.add(new HemisphereLight('#ffffff', '#ffd9a8', 1.5), sun, sun.target)

  /* ---- Scenery ---- */

  const world = new Group()
  scene.add(world)
  const LENGTH = FIELD * 9

  const sand = createSand()
  sand.repeat.set(6, LENGTH / (FIELD / 4))
  const ground = new Mesh(
    new PlaneGeometry(WALL_X * 2 + 2, LENGTH),
    new MeshToonMaterial({ map: sand }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.z = -LENGTH / 2 + FIELD * 2
  ground.receiveShadow = true
  world.add(ground)

  const murals = [-1, 1].map((side) => {
    const mural = createMural()
    mural.repeat.x = LENGTH / MURAL
    const wall = new Mesh(
      new PlaneGeometry(LENGTH, WALL_HEIGHT),
      new MeshBasicMaterial({ map: mural }),
    )
    wall.rotation.y = (-side * Math.PI) / 2
    wall.position.set(side * WALL_X, WALL_HEIGHT / 2, ground.position.z)
    const ledge = box(0.6, 0.35, LENGTH, '#ffffff')
    ledge.castShadow = false
    ledge.position.set(side * WALL_X, WALL_HEIGHT, ground.position.z)
    const bunting = createBunting(FIELD * 6, WALL_HEIGHT - 0.5, FIELD / 3)
    bunting.position.set(side * (WALL_X - 0.3), 0, FIELD)
    world.add(wall, ledge, bunting)
    return { mural, side }
  })

  // Start line
  const startLine = new Mesh(
    new PlaneGeometry(WALL_X * 2, 0.35),
    new MeshBasicMaterial({ color: PALETTE.line }),
  )
  startLine.rotation.x = -Math.PI / 2
  startLine.position.set(0, 0.02, -0.9)
  world.add(startLine)

  // The far end moves closer with every word
  const end = new Group()
  const doll = createDoll()
  doll.group.scale.setScalar(1.35)
  const tree = createTree()
  tree.position.set(5.6, 0, -4.5)
  const endMural = createMural()
  endMural.repeat.x = 0.8
  const endWall = new Mesh(
    new PlaneGeometry(WALL_X * 2, WALL_HEIGHT + 0.2),
    new MeshBasicMaterial({ map: endMural }),
  )
  endWall.position.set(0, WALL_HEIGHT / 2, -8)
  end.add(doll.group, tree, endWall)
  for (const [i, letter] of ['A', 'B', 'C', 'D'].entries()) {
    const guard = createGuard(letter)
    guard.scale.setScalar(1.3)
    guard.position.set([-7.6, -4.4, 4.2, 7.8][i]!, 0, [1, 2.4, 2.4, 1][i]!)
    end.add(guard)
  }
  const endZ = (wordsLeft: number) => -(FIELD + 11 + wordsLeft * 3.5)
  let endTarget = endZ(8)
  end.position.z = endTarget
  world.add(end)

  /* ---- Players ---- */

  let number = 456
  const newNumber = () => MathUtils.randInt(1, 455)
  let player = createRunner(number)
  world.add(player.group)

  // Other players keep to the sides, out of the lanes
  const extras: Extra[] = Array.from({ length: 8 }, (_, i) => {
    const runner = createRunner(newNumber(), HAIR_COLORS[i % HAIR_COLORS.length])
    const side = i % 2 ? 1 : -1
    runner.group.position.set(side * (5.2 + (i % 4) * 1.15), 0, MathUtils.randFloat(-4, 1.5))
    world.add(runner.group)
    return { runner, speed: MathUtils.randFloat(1.6, 2.8), phase: i * 1.7, careless: false }
  })

  const confetti = new Confetti()
  world.add(confetti.mesh)

  // The shot: a beam of light from the doll's eyes that fades quickly
  const beamMaterial = new MeshBasicMaterial({
    color: '#ff3355',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  })
  const beam = new Mesh(new CylinderGeometry(0.13, 0.13, 1, 10).rotateX(Math.PI / 2), beamMaterial)
  const core = new Mesh(
    new CylinderGeometry(0.05, 0.05, 1, 8).rotateX(Math.PI / 2),
    new MeshBasicMaterial({ color: '#ffffff', transparent: true }),
  )
  beam.add(core)
  beam.visible = false
  world.add(beam)

  function shoot(target: Vector3) {
    const from = new Vector3(0, 9.7, 1.8).add(end.position)
    beam.position.lerpVectors(from, target, 0.5)
    beam.lookAt(target)
    beam.scale.z = from.distanceTo(target)
    beamMaterial.opacity = 1
    beam.visible = true
  }

  /* ---- Rules ---- */

  let goals: Goal[] = []
  /** Reached answers, until they are behind the camera. */
  let passed: Goal[] = []
  let mode: 'idle' | 'play' | 'result' = 'idle'
  let light: Light = 'green'
  let lightLeft = 0
  /** Seconds the light has been red. */
  let redFor = 0
  let beatIn = 0
  let limit = 1
  let timeLeft = 1
  let moving = false
  let held: number | null = null
  let lane = 1
  let resultLeft = 0
  let shotIn = 0
  /** Seconds since the player was hit. */
  let fallen: number | undefined
  let cheering = false
  let shake = 0
  let time = 0

  function setLight(next: Light) {
    light = next
    redFor = 0
    beatIn = 0
    if (next === 'green') lightLeft = MathUtils.randFloat(2, 3.4)
    else if (next === 'turning') lightLeft = TURN_TIME
    else lightLeft = MathUtils.randFloat(1.3, 2.2)
    if (next === 'turning' && mode === 'play') sounds.turn()
    // Now and then another player doesn't stop in time
    for (const extra of extras) extra.careless = next === 'red' && Math.random() < 0.06
    events.onLight(next)
  }

  function finish(outcome: Outcome) {
    mode = 'result'
    moving = false
    resultLeft = Infinity
    events.onOutcome(outcome)
  }

  function updateRules(dt: number) {
    lightLeft -= dt
    if (light === 'red') redFor += dt
    if (mode !== 'result' && lightLeft <= 0) {
      setLight(light === 'green' ? 'turning' : light === 'turning' ? 'red' : 'green')
    }

    if (mode === 'play') {
      if (light === 'green' && (beatIn -= dt) <= 0) {
        sounds.beat()
        beatIn = 0.27
      }
      moving = held !== null
      if (held !== null) lane = held
      const { position } = player.group
      if (moving) {
        position.z -= RUN_SPEED * dt
        position.x = MathUtils.damp(position.x, laneX(lane), 5, dt)
      }
      timeLeft -= dt
      events.onTime(Math.max(0, timeLeft / limit))
      if (moving && light === 'red' && redFor > GRACE) finish({ kind: 'caught' })
      else if (position.z <= -FIELD) finish({ kind: 'reached', lane })
      else if (timeLeft <= 0) finish({ kind: 'timeout' })
    } else if (mode === 'result') {
      if (shotIn > 0 && (shotIn -= dt) <= 0) {
        shoot(new Vector3(0, 1.3, 0).add(player.group.position))
        sounds.shot()
        fallen = 0
        shake = calm ? 0 : 0.45
        events.onShot()
      }
      resultLeft -= dt
      if (resultLeft <= 0) {
        resultLeft = Infinity
        events.onDone()
      }
    }
  }

  /* ---- Animation ---- */

  function pose({ body, arms, legs }: Runner, running: boolean, phase: number, dt: number) {
    const swing = running ? Math.sin(time * 13 + phase) : 0
    const ease = (from: number, to: number) => MathUtils.damp(from, to, running ? 30 : 14, dt)
    legs[0].rotation.x = ease(legs[0].rotation.x, swing * 0.95)
    legs[1].rotation.x = ease(legs[1].rotation.x, -swing * 0.95)
    arms[0].rotation.x = ease(arms[0].rotation.x, -swing * 0.9)
    arms[1].rotation.x = ease(arms[1].rotation.x, swing * 0.9)
    body.position.y = running && !calm ? Math.abs(swing) * 0.1 : ease(body.position.y, 0)
    body.rotation.x = ease(body.rotation.x, running ? -0.14 : 0)
  }

  /** Topple forwards after a hit. */
  function fall({ body, arms }: Runner, seconds: number) {
    const t = Math.min(1, seconds / 0.55)
    body.rotation.x = -(1 - (1 - t) ** 3) * (Math.PI / 2)
    body.position.y = Math.sin(t * Math.PI) * 0.5 + t * 0.32
    arms[0].rotation.x = arms[1].rotation.x = 2.6 * t
  }

  function updateExtras(dt: number) {
    for (const extra of extras) {
      const { group } = extra.runner
      if (extra.fallen !== undefined) {
        extra.fallen += dt
        fall(extra.runner, extra.fallen)
        continue
      }
      const caught = extra.careless && light === 'red' && redFor > 0.5
      if (caught && mode === 'play') {
        extra.fallen = 0
        shoot(new Vector3(0, 1.3, 0).add(group.position))
        continue
      }
      const running =
        group.position.z > -FIELD - 2 &&
        mode !== 'result' &&
        (light === 'green' || (light === 'turning' && lightLeft > 0.2) || extra.careless)
      if (running) group.position.z -= extra.speed * dt
      pose(extra.runner, running, extra.phase, dt)
    }
  }

  function updateView(dt: number) {
    const { group, body, arms } = player
    if (fallen !== undefined) {
      fallen += dt
      fall(player, fallen)
    } else if (cheering) {
      body.position.y = calm ? 0 : Math.abs(Math.sin(time * 8)) * 0.6
      body.rotation.x = 0
      arms[0].rotation.x = arms[1].rotation.x = Math.PI + Math.sin(time * 16) * 0.25
    } else {
      pose(player, moving, 0, dt)
    }
    const lean = moving ? (laneX(lane) - group.position.x) * -0.22 : 0
    group.rotation.y = MathUtils.damp(group.rotation.y, lean, 10, dt)
    group.scale.setScalar(MathUtils.damp(group.scale.x, 1, 9, dt))

    end.position.z = MathUtils.damp(end.position.z, endTarget, 3, dt)
    const watching = light !== 'green'
    doll.head.rotation.y = MathUtils.damp(doll.head.rotation.y, watching ? 0 : Math.PI, 11, dt)
    doll.eyes.color.set(light === 'red' ? '#ff2447' : '#23202b')

    beamMaterial.opacity = Math.max(0, beamMaterial.opacity - dt * 1.8)
    ;(core.material as MeshBasicMaterial).opacity = beamMaterial.opacity
    beam.visible = beamMaterial.opacity > 0
    confetti.update(dt)

    // Follow the player, a bit behind so running feels quick
    shake = Math.max(0, shake - dt)
    camera.position.x = MathUtils.damp(camera.position.x, group.position.x * 0.45, 5, dt)
    camera.position.z = MathUtils.damp(camera.position.z, group.position.z + CAMERA.z, 7, dt)
    camera.position.y = CAMERA.y + Math.sin(shake * 70) * shake * 0.5
    sun.position.set(-9, 17, camera.position.z + 2)
    sun.target.position.set(0, 0, camera.position.z - 14)
  }

  function render() {
    renderer.render(scene, camera)
  }

  function resize() {
    const { clientWidth, clientHeight } = canvas
    if (!clientWidth || !clientHeight) return
    renderer.setSize(clientWidth, clientHeight, false)
    camera.aspect = clientWidth / clientHeight
    // Tall phone screens need a wider angle so that all lanes stay in view
    const half = (LANES * LANE_WIDTH) / 2 + 0.9
    const needed = 2 * Math.atan(half / (CAMERA.z * camera.aspect))
    camera.fov = MathUtils.clamp(MathUtils.radToDeg(needed), 62, 82)
    // Look a little down; on wide screens more, so the buttons don't cover the player
    camera.rotation.x = camera.aspect > 1 ? -0.2 : -0.13
    camera.updateProjectionMatrix()
    render()
  }
  camera.position.copy(CAMERA)
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  updateView(0)
  resize()

  let frame = 0
  let last = 0
  function loop(now: number) {
    frame = requestAnimationFrame(loop)
    // A long gap (tab in the background, slow frame) must not skip through a light
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    time += dt
    updateRules(dt)
    updateExtras(dt)
    updateView(dt)
    for (const goal of passed.filter((g) => g.group.position.z > camera.position.z)) remove(goal)
    passed = passed.filter((g) => g.group.parent)
    render()
  }

  function remove(goal: Goal) {
    world.remove(goal.group)
    goal.dispose()
  }

  /** The player made it: move everything back one field, so the run seems to go on for ever. */
  function shiftBack() {
    for (const { group } of [player, ...extras.map((extra) => extra.runner)])
      group.position.z += FIELD
    for (const goal of goals) goal.group.position.z += FIELD
    startLine.position.z += FIELD
    // The walls stay put, so slide their pictures instead
    for (const { mural, side } of murals) mural.offset.x -= (side * FIELD) / MURAL
    camera.position.z += FIELD
    end.position.z += FIELD
    passed.push(...goals)
    goals = []
  }

  function replacePlayer() {
    world.remove(player.group)
    disposeTree(player.group)
    number = newNumber()
    player = createRunner(number)
    player.group.scale.setScalar(0.01)
    world.add(player.group)
  }

  return {
    startWord(options, seconds, wordsLeft) {
      if (player.group.position.z <= -FIELD && fallen === undefined) shiftBack()
      goals.forEach(remove)
      if (fallen !== undefined) {
        replacePlayer()
        lane = 1
      }
      goals = options.map((option, i) => {
        const goal = new Goal(option, i, LANE_WIDTH - 0.15)
        goal.group.position.set(laneX(i), 0, -FIELD)
        world.add(goal.group)
        return goal
      })
      // Bring the others back near the start; the ones who were shot come back as new players
      for (const extra of extras) {
        const { group } = extra.runner
        if (extra.fallen !== undefined || group.position.z > 4) {
          extra.fallen = undefined
          group.position.z = MathUtils.randFloat(3, 6)
        } else {
          group.position.z = Math.max(-4, group.position.z)
        }
      }
      fallen = undefined
      cheering = false
      held = null
      moving = false
      shotIn = 0
      limit = timeLeft = seconds
      endTarget = endZ(wordsLeft)
      mode = 'play'
      setLight('green')
      // Always enough time to read the words first
      lightLeft = Math.max(lightLeft, 3)
    },
    showResult(answer, chosen, seconds) {
      goals[answer]?.draw('right')
      if (chosen !== null && chosen !== answer) goals[chosen]?.draw('wrong')
      resultLeft = seconds
      if (chosen === answer) {
        cheering = true
        sounds.win()
        if (!calm) confetti.burst(new Vector3(0, 2, 0).add(player.group.position))
      } else {
        // The doll looks at you before it shoots
        if (light !== 'red') setLight('red')
        shotIn = SHOT_DELAY
      }
    },
    run(next) {
      held = next === null ? null : MathUtils.clamp(next, 0, LANES - 1)
    },
    setRunning(running) {
      cancelAnimationFrame(frame)
      if (!running) return
      last = performance.now()
      frame = requestAnimationFrame(loop)
    },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      disposeTree(world)
      for (const goal of [...goals, ...passed]) goal.dispose()
      if (scene.background && 'dispose' in scene.background) scene.background.dispose()
      sun.shadow.dispose()
      renderer.dispose()
    },
  }
}
