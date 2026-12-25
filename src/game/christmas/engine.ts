import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  MathUtils,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { disposeTree } from '../dispose'
import { glowUniforms, Sparks } from './glow'
import { createSky, createSleigh, createSnowfall } from './sky'
import { createTree, radiusAt, rowHeight, TREE_CENTER, TREE_ROWS } from './tree'
import type { Hanging } from './tree'
import { createVillage } from './village'

/** The Christmas scene of Light the Tree. The rules are in useChristmas.ts. */

const FOV = 38
const FLIGHT = 0.75
const FINALE = 8.2
const FIREWORKS = ['#ff5a6e', '#ffd257', '#58e0a8', '#7db4ff', '#ff9be0', '#fff1c9'] as const

/** Pixels of the canvas covered by text and buttons; the tree is shown in what is left. */
export interface Insets {
  top: number
  bottom: number
  left: number
}

export interface ChristmasEngine {
  /** Take everything off the tree again. */
  reset: () => void
  /** Look at one row, or at the whole tree. */
  look: (row: number | null) => void
  setInsets: (insets: Insets) => void
  /** Fly letter `index` of `count` from a point on the page to its place in `row`. */
  hang: (
    letter: string,
    place: { row: number; index: number; count: number },
    from: { x: number; y: number },
  ) => void
  lightRow: (row: number, brightness: number) => void
  /** Star, fireworks and Santa; `done` when the show is over. */
  finale: (done: () => void) => void
  /** Like setTimeout, but stands still while the game is paused. */
  after: (seconds: number, callback: () => void) => void
  setRunning: (running: boolean) => void
  dispose: () => void
}

interface Flight extends Hanging {
  from: Vector3
  middle: Vector3
  time: number
}

interface Fade {
  light: number
  delay: number
  to: number
}

export function createChristmasEngine(canvas: HTMLCanvasElement): ChristmasEngine {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.25
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const scene = new Scene()
  scene.background = new Color('#070d24')
  scene.fog = new FogExp2('#2b2a58', 0.0125)
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const reflections = pmrem.fromScene(room, 0.04)
  room.dispose()
  pmrem.dispose()
  scene.environment = reflections.texture
  scene.environmentIntensity = 0.2

  const camera = new PerspectiveCamera(FOV, 1, 0.1, 420)

  const moonlight = new DirectionalLight('#a9c1ff', 1.7)
  moonlight.position.set(12, 20, 14)
  moonlight.target.position.set(0, 3, 0)
  moonlight.castShadow = true
  moonlight.shadow.mapSize.set(2048, 2048)
  moonlight.shadow.camera.left = moonlight.shadow.camera.bottom = -15
  moonlight.shadow.camera.right = moonlight.shadow.camera.top = 15
  moonlight.shadow.camera.far = 60
  moonlight.shadow.normalBias = 0.05
  scene.add(moonlight, moonlight.target, new HemisphereLight('#7f95e6', '#5a4a7d', 1.1))
  // The tree lights up its surroundings, more with every string of lights
  const warmFront = new PointLight('#ffb765', 0, 26, 1.7)
  warmFront.position.set(-1.5, 3.4, 6.6)
  const warmTop = new PointLight('#ffc66b', 0, 22, 1.7)
  warmTop.position.set(1.2, 11, 3.4)
  scene.add(warmFront, warmTop)

  const sky = createSky()
  sky.moon.position.set(18, 25, -95)
  const village = createVillage()
  const tree = createTree()
  const snowfall = createSnowfall(window.innerWidth < 768 ? 700 : 1300)
  const sleigh = createSleigh()
  const sparks = new Sparks()
  scene.add(sky.group, village.group, tree.group, snowfall, sleigh, sparks.glow.points)

  let baubles: Hanging[] = []
  let flights: Flight[] = []
  let fades: Fade[] = []
  let timers: { left: number; callback: () => void }[] = []
  const brightness = new Float32Array(tree.lights.count)
  let warmth = 0
  let warmthGoal = 0.12
  let starGoal = 0
  let star = 0
  /** Seconds left of the finale, 0 when there is none. */
  let show = 0
  let nextRocket = 0

  // ——— Camera ———
  let width = 1
  let height = 1
  let row: number | null = null
  let insets: Insets = { top: 0, bottom: 0, left: 0 }
  const view = { y: TREE_CENTER, eye: 4, distance: 34, shiftX: 0, shiftY: 0 }
  let jump = true

  function updateCamera(dt: number, time: number) {
    const freeHeight = Math.max(120, height - insets.top - insets.bottom)
    const freeWidth = Math.max(160, width - insets.left)
    const y = row === null ? TREE_CENTER : rowHeight(row) - 0.25
    // World units that must fit in the free part of the canvas
    const tall = row === null ? 14.4 : 2.7
    const wide = row === null ? 8.6 : radiusAt(rowHeight(row)) * 2 + 0.9
    // On big screens not so close that you lose sight of the tree
    const perUnit = Math.min(freeHeight / tall, freeWidth / wide, 88)
    const goal = {
      y,
      eye: row === null ? 3.4 : y + 0.7,
      distance:
        height / perUnit / (2 * Math.tan(MathUtils.degToRad(FOV / 2))) +
        (row === null ? 0 : radiusAt(y)),
      shiftX: insets.left / 2,
      shiftY: (insets.top - insets.bottom) / 2,
    }
    const ease = jump ? 1 : 1 - Math.exp(-dt * 2.6)
    jump = false
    for (const key of Object.keys(goal) as (keyof typeof goal)[])
      view[key] = MathUtils.lerp(view[key], goal[key], ease)

    const sway = calm ? 0 : Math.sin(time * 0.22) * (row === null ? 0.16 : 0.07)
    camera.position.set(Math.sin(sway) * view.distance, view.eye, Math.cos(sway) * view.distance)
    camera.lookAt(0, view.y, 0)
    camera.setViewOffset(width, height, -view.shiftX, -view.shiftY, width, height)
  }

  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    glowUniforms.uScale.value =
      renderer.domElement.height / (2 * Math.tan(MathUtils.degToRad(FOV / 2)))
    if (!running) render(0)
  }

  // ——— Santa ———
  let santa = calm ? Infinity : -3.5
  const santaTrail = new Vector3()
  function updateSanta(dt: number) {
    santa += dt
    const t = santa / 6.5
    sleigh.visible = t > 0 && t < 1
    if (sleigh.visible) {
      // Wide enough to start and end outside the picture
      const reach = 16 + 17 * camera.aspect
      const x = MathUtils.lerp(-reach, reach, t)
      sleigh.position.set(x, 14.6 + Math.sin(t * Math.PI) * 3 + Math.sin(santa * 2.4) * 0.25, -16)
      sleigh.rotation.z = Math.cos(t * Math.PI) * 0.16
      santaTrail.copy(sleigh.position)
      santaTrail.x -= 6.2
      santaTrail.y -= 1.3
      sparks.emit(santaTrail, '#ffd98a', {
        count: 2,
        speed: 0.7,
        size: 0.5,
        life: 1.5,
        gravity: 0.5,
      })
    } else if (t >= 1 && santa > 30 && row === null) {
      santa = 0
    }
  }

  // ——— Baubles and lights ———
  const spot = new Vector3()
  function updateFlights(dt: number) {
    flights = flights.filter((flight) => {
      flight.time += dt
      const t = Math.min(1, flight.time / FLIGHT)
      const e = t * t * (3 - 2 * t)
      const { from, middle, target, group } = flight
      group.position
        .copy(from)
        .multiplyScalar((1 - e) ** 2)
        .addScaledVector(middle, 2 * e * (1 - e))
        .addScaledVector(target, e * e)
      group.rotation.y = flight.angle + (1 - e) * Math.PI * 2
      sparks.emit(group.position, '#ffdf9a', { speed: 0.5, size: 0.28, life: 0.6, gravity: 1 })
      if (t < 1) return true
      sparks.emit(target, '#fff0c2', { count: 12, speed: 2.4, size: 0.3, life: 0.6, gravity: 2 })
      return false
    })
  }

  function updateLights(dt: number, time: number) {
    fades = fades.filter((fade) => {
      fade.delay -= dt
      if (fade.delay > 0) return true
      const now = Math.min(fade.to, brightness[fade.light]! + dt * 3)
      brightness[fade.light] = now
      tree.lights.turnOn(fade.light, now)
      return now < fade.to
    })
    if (show) {
      // Waves of light run up the tree
      for (let i = 0; i < brightness.length; i++) {
        const y = tree.lights.points.geometry.getAttribute('position').getY(i)
        tree.lights.turnOn(i, 0.75 + 0.7 * Math.max(0, Math.sin(time * 5 - y * 1.1)))
      }
    }
    warmth = MathUtils.damp(warmth, warmthGoal, 2, dt)
    warmFront.intensity = warmth * 95
    warmTop.intensity = warmth * 30 + star * 28
    star = MathUtils.damp(star, starGoal, 2.2, dt)
    tree.star.material.emissiveIntensity = star * 0.55
    tree.starGlow.turnOn(0, star * (0.3 + Math.sin(time * 2.2) * 0.06))
    tree.starGlow.turnOn(1, star * 0.2)
    if (!calm) tree.star.rotation.y = Math.sin(time * 0.6) * 0.5
    sky.aurora.value = MathUtils.damp(sky.aurora.value, 0.4 + warmthGoal * 0.6, 1, dt)
  }

  function updateShow(dt: number) {
    if (!show) return
    show = Math.max(0, show - dt)
    nextRocket -= dt
    if (nextRocket <= 0 && show > 1.2) {
      nextRocket = calm ? 1.4 : MathUtils.randFloat(0.22, 0.5)
      const reach = Math.min(17, 5 + 9 * camera.aspect)
      spot.set(MathUtils.randFloatSpread(reach * 2), MathUtils.randFloat(9.5, 18), -14)
      const color = FIREWORKS[Math.floor(Math.random() * FIREWORKS.length)]!
      const look = { speed: MathUtils.randFloat(6, 9), size: 0.75, life: 1.5, gravity: 2.4 }
      sparks.emit(spot, color, { ...look, count: 46, round: true })
      sparks.emit(spot, '#ffffff', { ...look, count: 8, speed: 3 })
    }
  }

  // ——— Loop ———
  let running = false
  let frame = 0
  let last = 0
  let elapsed = 0

  function render(dt: number) {
    elapsed += dt
    glowUniforms.uTime.value = elapsed
    village.train.drive(elapsed * 0.32)
    updateFlights(dt)
    updateLights(dt, elapsed)
    updateShow(dt)
    updateCamera(dt, elapsed)
    updateSanta(dt)
    sparks.update(dt)
    renderer.render(scene, camera)
  }

  // Slow phones: fewer pixels first, then shadows that stand still
  let slowFrames = 0
  let savings = 0
  function keepSmooth(seconds: number) {
    slowFrames = Math.max(0, slowFrames + (seconds > 0.03 ? 1 : -1))
    if (slowFrames < 50 || savings > 1) return
    slowFrames = 0
    savings++
    if (savings === 1) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25))
      resize()
    } else {
      renderer.shadowMap.autoUpdate = false
    }
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick)
    const seconds = (now - last) / 1000
    last = now
    if (seconds < 0.25) keepSmooth(seconds)
    const dt = Math.min(0.06, Math.max(0, seconds))
    render(dt)
    const due = timers.filter((timer) => (timer.left -= dt) <= 0)
    timers = timers.filter((timer) => timer.left > 0)
    for (const timer of due) timer.callback()
  }

  function setRunning(next: boolean) {
    if (running === next) return
    running = next
    cancelAnimationFrame(frame)
    if (!running) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }

  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()

  return {
    reset() {
      for (const { group } of baubles) group.removeFromParent()
      baubles = []
      flights = []
      fades = []
      timers = []
      brightness.fill(0)
      for (let i = 0; i < tree.lights.count; i++) tree.lights.turnOn(i, 0)
      tree.lights.twinkle = 0.7
      warmthGoal = 0.12
      starGoal = show = 0
    },
    look(next) {
      row = next
    },
    setInsets(next) {
      insets = next
    },
    hang(letter, place, from) {
      const bauble = tree.bauble(letter, place.row, place.index, place.count)
      tree.group.add(bauble.group)
      baubles.push(bauble)
      // From the pressed button on the page to the same spot just in front of the camera
      const box = canvas.getBoundingClientRect()
      const start = new Vector3(
        ((from.x - box.left) / box.width) * 2 - 1,
        1 - ((from.y - box.top) / box.height) * 2,
        0.5,
      ).unproject(camera)
      const reach = camera.position.distanceTo(bauble.target) * 0.72
      start.sub(camera.position).setLength(reach).add(camera.position)
      const middle = start.clone().lerp(bauble.target, 0.45)
      middle.y += 0.9
      middle.z += 0.8
      bauble.group.position.copy(start)
      flights.push({ ...bauble, from: start, middle, time: 0 })
    },
    lightRow(target, to) {
      const lights = tree.rowLights(target)
      lights.forEach((light, i) => {
        // From the middle of the front to both sides
        const away = Math.min(i, lights.length - i) / lights.length
        fades.push({ light, to, delay: away * 1.5 })
      })
      warmthGoal = Math.min(1, warmthGoal + (0.88 / TREE_ROWS) * to)
      for (const bauble of baubles.slice(-12)) {
        if (Math.abs(bauble.target.y - rowHeight(target)) < 0.1)
          sparks.emit(bauble.target, bauble.color, { count: 7, speed: 3, size: 0.4, life: 0.9 })
      }
    },
    finale(done) {
      row = null
      show = FINALE
      nextRocket = 0.8
      starGoal = 1
      warmthGoal = 1
      santa = calm ? santa : -1.4
      timers.push({
        left: FINALE,
        callback() {
          brightness.forEach((on, i) => tree.lights.turnOn(i, Math.max(on, 0.6)))
          done()
        },
      })
    },
    after(seconds, callback) {
      timers.push({ left: seconds, callback })
    },
    setRunning,
    dispose() {
      setRunning(false)
      observer.disconnect()
      disposeTree(scene)
      tree.dispose()
      reflections.dispose()
      renderer.dispose()
    },
  }
}
