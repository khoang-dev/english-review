import {
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from 'three'
import { COLORS, Gate, createChick, createCloud, createTree } from './models'
import { disposeTree } from '../dispose'
import { LANES } from '../rounds'

const LANE_WIDTH = 2.4
const GATE_START = -58
/** The answer counts just before the gates, so their colours can be seen while running through. */
const GATE_DECIDE = -5
/** Where the scenery starts over once it is behind the camera. */
const FAR = -90
const NEAR = 12
const CAMERA = { y: 4.6, z: 7.5 }
/** Running speed on the start screen, and slower while the answer is shown. */
const IDLE_SPEED = 7
const RESULT_SPEED = 4
const DASH_SPEED = 55

const laneX = (lane: number) => (lane - (LANES - 1) / 2) * LANE_WIDTH

export interface WordRunEngine {
  /** Put up the next gates; the player reaches them after `seconds`. */
  showGates: (words: string[], seconds: number) => void
  /** Colour the gates after an answer and let the chick react. */
  showResult: (chosen: number, answer: number) => void
  setLane: (lane: number) => void
  /** Rush to the gates without waiting. */
  dash: () => void
  setRunning: (running: boolean) => void
  dispose: () => void
}

/**
 * The 3D side of Word Run: draws the road and reports which lane went through a gate. The rules
 * (words, hearts, score) are in useWordRun.ts. Throws when the browser has no WebGL.
 */
export function createWordRunEngine(
  canvas: HTMLCanvasElement,
  onGate: (lane: number) => void,
): WordRunEngine {
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const scene = new Scene()
  scene.background = new Color(COLORS.sky)
  scene.fog = new Fog(COLORS.sky, 35, 88)
  const camera = new PerspectiveCamera(50, 1, 0.1, 140)

  const sun = new DirectionalLight('#fff4d6', 2.2)
  sun.position.set(5, 10, 8)
  scene.add(new HemisphereLight('#ffffff', '#a7d8a9', 2), sun)

  // World: grass, road and what scrolls past
  const world = new Group()
  scene.add(world)
  const flat = (width: number, length: number, color: string, y: number) => {
    const mesh = new Mesh(new PlaneGeometry(width, length), new MeshLambertMaterial({ color }))
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(0, y, -40)
    return mesh
  }
  world.add(flat(160, 130, COLORS.grass, 0), flat(LANES * LANE_WIDTH + 0.5, 130, COLORS.road, 0.01))

  const scrolling: Group[] = []
  const addScrolling = (object: Group, x: number, z: number) => {
    object.position.set(x, 0, z)
    scrolling.push(object)
    world.add(object)
  }
  const span = NEAR - FAR
  for (let i = 0; i < 17; i++) {
    const dashes = new Group()
    for (let line = 1; line < LANES; line++) {
      const dash = new Mesh(
        new PlaneGeometry(0.12, 2.4),
        new MeshBasicMaterial({ color: COLORS.line }),
      )
      dash.rotation.x = -Math.PI / 2
      dash.position.set(laneX(line) - LANE_WIDTH / 2, 0.02, 0)
      dashes.add(dash)
    }
    addScrolling(dashes, 0, FAR + (span / 17) * i)
  }
  for (let i = 0; i < 26; i++) {
    const tree = createTree()
    tree.scale.setScalar(MathUtils.randFloat(0.8, 1.5))
    const side = i % 2 ? 1 : -1
    addScrolling(tree, side * MathUtils.randFloat(6, 16), FAR + (span / 26) * i)
  }
  for (const [x, y, z] of [
    [-38, 9, -75],
    [-66, 13, -85],
    [40, 11, -80],
  ] as const) {
    const cloud = createCloud()
    cloud.position.set(x, y, z)
    cloud.scale.setScalar(2)
    world.add(cloud)
  }

  const chick = createChick()
  world.add(chick.group)

  let lane = Math.floor(LANES / 2)
  let gates: Gate[] = []
  /** Answered gates still on their way out of view. */
  let passed: Gate[] = []
  let answered = true
  let speed = IDLE_SPEED
  let dashing = false
  /** Seconds left of the reaction to an answer. */
  let reaction = 0
  let happy = true

  function remove(gate: Gate) {
    world.remove(gate.group)
    gate.dispose()
  }

  function update(dt: number, time: number) {
    const current = dashing ? DASH_SPEED : speed
    const move = current * dt

    for (const object of scrolling) {
      object.position.z += move
      if (object.position.z > NEAR) object.position.z -= span
    }

    for (const gate of [...gates, ...passed]) gate.group.position.z += move
    passed = passed.filter((gate) => {
      if (gate.group.position.z < NEAR) return true
      remove(gate)
      return false
    })
    if (!answered && gates[0] && gates[0].group.position.z >= GATE_DECIDE) {
      answered = true
      dashing = false
      speed = RESULT_SPEED
      onGate(lane)
    }

    // Slide to the lane, leaning into the turn
    const { group, body, wings, feet } = chick
    const gap = laneX(lane) - group.position.x
    group.position.x += gap * Math.min(1, dt * 12)
    group.rotation.z = calm ? 0 : -gap * 0.12

    reaction = Math.max(0, reaction - dt)
    const step = time * 14
    const flap = reaction && happy ? 1.3 : 0.25
    body.position.y = calm ? 0 : Math.abs(Math.sin(step)) * 0.12
    group.position.y = !calm && reaction && happy ? Math.sin((reaction / 0.7) * Math.PI) * 1.1 : 0
    body.rotation.z = !calm && reaction && !happy ? Math.sin(reaction * 30) * 0.22 : 0
    wings[0].rotation.z = -flap * (0.6 + Math.sin(step) * 0.4)
    wings[1].rotation.z = flap * (0.6 + Math.sin(step) * 0.4)
    feet[0].rotation.x = Math.sin(step) * 0.9
    feet[1].rotation.x = -Math.sin(step) * 0.9
  }

  function resize() {
    const { clientWidth, clientHeight } = canvas
    if (!clientWidth || !clientHeight) return
    renderer.setSize(clientWidth, clientHeight, false)
    camera.aspect = clientWidth / clientHeight
    // Tall phone screens need a wider angle so that all lanes stay in view
    const half = (LANES * LANE_WIDTH) / 2 + 0.5
    const needed = 2 * Math.atan(half / (CAMERA.z * camera.aspect))
    camera.fov = MathUtils.clamp(MathUtils.radToDeg(needed), 58, 85)
    camera.position.set(0, CAMERA.y, CAMERA.z)
    // On wide screens look further down, so the word buttons don't cover the chick
    camera.lookAt(0, camera.aspect > 1 ? 0.2 : 2, -8)
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()

  let frame = 0
  let last = 0
  let elapsed = 0
  function loop(now: number) {
    frame = requestAnimationFrame(loop)
    // A long gap (tab in the background, slow frame) must not skip through a gate
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    elapsed += dt
    update(dt, elapsed)
    renderer.render(scene, camera)
  }

  return {
    showGates(words, seconds) {
      // After a restart the old gates may still be far away: drop those, let answered ones pass
      if (answered) passed.push(...gates)
      else gates.forEach(remove)
      gates = words.map((word, i) => {
        const gate = new Gate(word, LANE_WIDTH - 0.12)
        gate.group.position.set(laneX(i), 0, GATE_START)
        world.add(gate.group)
        return gate
      })
      answered = false
      dashing = false
      speed = (GATE_DECIDE - GATE_START) / seconds
    },
    showResult(chosen, answer) {
      gates[answer]?.draw('right')
      if (chosen !== answer) gates[chosen]?.draw('wrong')
      happy = chosen === answer
      reaction = 0.7
    },
    setLane(next) {
      lane = MathUtils.clamp(next, 0, LANES - 1)
    },
    dash() {
      if (!answered) dashing = true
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
      for (const gate of [...gates, ...passed]) remove(gate)
      disposeTree(world)
      renderer.dispose()
    },
  }
}
