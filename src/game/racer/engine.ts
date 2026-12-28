import {
  Color,
  DataTexture,
  InstancedMesh,
  LinearFilter,
  MathUtils,
  Matrix4,
  MeshBasicMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import type { Insets } from '../useInsets'
import { RacerAudio } from './audio'
import { CameraRig } from './camera'
import { CARS } from './cars'
import { createEffects } from './fx/effects'
import { createPost } from './fx/post'
import { Race } from './race'
import type { Driver } from './race'
import { passLights, shared } from './shared'
import {
  dayAt,
  FINISH,
  frameAt,
  GATES,
  laneX,
  matrixAt,
  newFrame,
  nightAt,
  pointAt,
  RIVALS,
  tunnelAt,
} from './track'
import type { CarId, CarModel, CarSpec, Detail, Effects, Frame, Gates, WorldPart } from './types'
import { createAtmosphere } from './world/atmosphere'
import { createBridge } from './world/bridge'
import { createCity } from './world/city'
import { createCoast } from './world/coast'
import { createGates } from './world/gates'
import { createRoad } from './world/road'

/** The words over the three lanes of a gate, and which one is right. */
export interface Question {
  options: string[]
  answer: number
}

export interface RaceState {
  place: number
  /** Kilometres per hour. */
  speed: number
  /** Nitro, 0 to 1. */
  boost: number
  /** How far the player and the rivals have come, 0 to 1. */
  progress: number
  rivals: number[]
}

export interface RacerEvents {
  /** The garage can be seen. */
  visible: () => void
  /** Everything is built, races can start. */
  ready: () => void
  /** 1 to 3 are red lights, 4 is green, 0 is over. */
  countdown: (stage: number) => void
  gate: (lane: number) => void
  /** The answer has been shown, time for the next question. */
  next: () => void
  /** About ten times a second. */
  state: (state: RaceState) => void
  /** The player is over the line and has had a moment to enjoy it. */
  finish: (place: number) => void
}

export interface RacerEngine {
  audio: RacerAudio
  setCar: (id: CarId, paint: number) => void
  showGarage: () => void
  startRace: (questions: Question[]) => void
  steer: (lane: number) => void
  /** Nitro up to the next gate, for those who know the word already. */
  rush: () => void
  /** Turn the car in the garage by hand; `null` lets go. */
  drag: (movement: { x: number; y: number } | null) => void
  setInsets: (insets: Insets) => void
  setRunning: (running: boolean) => void
  dispose: () => void
}

/** Top speed with nitro, in metres per second: 1 for everything that grows with speed. */
const FASTEST = 84
/** When the lights change, in seconds after the start button. */
const LIGHTS = [1.5, 2.3, 3.1, 3.9]
/** Places the picture is warmed up at, so that nothing stutters when they come into view. */
const PREVIEW = [440, 1100, 1590, 1800, 2010, 2360, 3000, 3300, 3700, 4300, 4640]
/** Metres from which cars are drawn in less detail, on phones and on larger screens. */
const FAR = { phone: 24, screen: 45 }
const RIVAL_CARS: CarId[] = [
  'supercar',
  'muscle',
  'formula',
  'convertible',
  'offroader',
  'supercar',
  'camper',
]

const specOf = (id: CarId): CarSpec => CARS.find((car) => car.id === id) ?? CARS[0]!
const breathe = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))

/** A car model with the driver it belongs to. */
interface Entry {
  car: CarModel
  driver: Driver
  /** Far away: without brakes and shadow, which nobody sees there. */
  far?: boolean
}

/**
 * The 3D side of Sunset Racer: puts the parts together, runs the race and draws it. Throws when
 * the browser has no WebGL. The garage shows as soon as its surroundings are there; the rest of
 * the road is built while the player chooses a car.
 */
export function createRacerEngine(
  canvas: HTMLCanvasElement,
  first: { car: CarId; paint: number },
  events: RacerEvents,
): RacerEngine {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap

  const phone =
    window.matchMedia('(pointer: coarse)').matches &&
    Math.min(window.screen.width, window.screen.height) < 820
  const detail: Detail = {
    phone,
    density: phone ? 0.5 : 1,
    calm: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  }

  const scene = new Scene()
  const post = createPost(renderer, detail)
  const rig = new CameraRig(detail.calm)
  const audio = new RacerAudio()
  const parts: WorldPart[] = []
  let gates: Gates | undefined
  let effects: Effects | undefined
  let atmosphere: ReturnType<typeof createAtmosphere> | undefined

  const frame: Frame = {
    dt: 0,
    time: 0,
    s: 0,
    speed: 0,
    boost: 0,
    day: 0,
    camera: rig.camera,
  }

  // ——— Cars ———

  const garage = new Map<CarId, CarModel>()
  const rivals: Entry[] = []
  let chosen = first
  let car: CarModel | undefined
  /** Height from which a newly chosen car drops onto its wheels. */
  let drop = 0
  let dropSpeed = 0
  let litAt = -1

  function build(spec: CarSpec, paint: number): CarModel {
    const model = spec.create(spec.paints[paint] ?? spec.paints[0]!)
    model.group.traverse((object) => {
      object.castShadow = true
      object.receiveShadow = true
    })
    return model
  }

  function setCar(id: CarId, paint: number) {
    const spec = specOf(id)
    const changed = !car || id !== chosen.car
    chosen = { car: id, paint }
    race.setStats(spec.stats)
    audio.setCar(spec.sound)
    if (changed) {
      car?.group.removeFromParent()
      car = garage.get(id) ?? build(spec, paint)
      garage.set(id, car)
      scene.add(car.group)
      effects?.attach(car)
      litAt = -1
      drop = detail.calm ? 0 : 0.32
      dropSpeed = 0
    }
    car!.setPaint(spec.paints[paint] ?? spec.paints[0]!)
  }

  /** The rival with the player's model gets a colour that is easy to tell apart. */
  function paintRivals() {
    rivals.forEach(({ car: model }, i) => {
      const id = RIVAL_CARS[i]!
      const { paints } = specOf(id)
      let paint = (i * 2 + Math.floor(Math.random() * paints.length)) % paints.length
      if (id === chosen.car) paint = (chosen.paint + Math.ceil(paints.length / 2)) % paints.length
      model.setPaint(paints[paint]!)
    })
  }

  // Soft darkness under every car: keeps them on the ground where the sun doesn't reach
  const contact = createContactShadows(RIVALS + 1)
  scene.add(contact)
  const matrix = new Matrix4()

  function simplify(entry: Entry, far: boolean) {
    if ((entry.far ?? false) === far) return
    entry.far = far
    entry.car.group.traverse((object) => {
      object.castShadow = !far
    })
    for (const { steer, spin } of entry.car.wheels)
      for (const part of steer.children) if (part !== spin) part.visible = !far
  }

  function pose(entry: Entry, index: number, lift = 0) {
    const { car: model, driver } = entry
    const distance = Math.abs(driver.s - race.player.s)
    const near = distance < 420
    model.group.visible = near
    matrixAt(driver.s, driver.x, 0.02, driver.yaw, matrix)
    contact.setMatrixAt(
      index,
      near
        ? matrix.scale(scratch.set(model.size.width * 1.35, 1, model.size.length * 1.2))
        : hidden,
    )
    if (!near) return
    simplify(entry, distance > (detail.phone ? FAR.phone : FAR.screen))
    matrixAt(driver.s, driver.x, lift, driver.yaw, matrix)
    model.group.position.setFromMatrixPosition(matrix)
    model.group.quaternion.setFromRotationMatrix(matrix)
    model.body.rotation.set(driver.pitch, 0, driver.roll)
    // The road shakes the car a little
    const rough = detail.calm ? 0 : driver.speed * 0.00006
    model.body.position.y =
      Math.sin(driver.s * 0.9 + index) * rough + Math.sin(driver.s * 2.3) * rough * 0.6 - lift * 0.3
    for (const wheel of model.wheels) {
      wheel.spin.rotation.x = -driver.rolled / wheel.radius
      if (wheel.front) wheel.steer.rotation.y = driver.steer
    }
    model.setBrake(driver.braking)
  }

  // ——— Race ———

  type Mode = 'garage' | 'countdown' | 'race' | 'rollout'
  let mode: Mode = 'garage'
  let questions: Question[] = []
  let clock = 0
  let stage = 0
  let sinceTouch = 1
  let stateDue = 0
  let result = 0
  /** Right words in a row. */
  let streak = 0

  const race = new Race({
    gate(index, lane) {
      const question = questions[index]
      const right = lane === question?.answer
      race.settle(right)
      gates?.result(index, lane, question?.answer ?? lane)
      if (right) {
        // The car is about to drive through the panel
        effects?.burst(pointAt(GATES[index]!, laneX(lane), 1.9), '#3ee6a0')
        post.flash('#5dffc0', 0.25)
        audio.right(++streak)
        audio.nitro()
      } else {
        streak = 0
        post.flash('#ff4060', 0.3)
        rig.jolt(1)
        audio.wrong()
      }
      events.gate(lane)
      audio.duck(1.9)
    },
    next: () => events.next(),
    pass: (_up, side) => audio.pass(side),
    touch(rival) {
      if (sinceTouch < 0.12) return
      sinceTouch = 0
      const { player } = race
      const side = Math.sign(rival.x - player.x) || 1
      effects?.sparks(
        pointAt((player.s + rival.s) / 2, player.x + side, 0.55),
        frameAt(player.s, road).right.clone().multiplyScalar(-side),
      )
      rig.jolt(0.5)
    },
    finish(place) {
      result = place
      mode = 'rollout'
      clock = 0
      effects?.celebrate(FINISH + 70)
      audio.finish(place)
      rig.startShow(0.35, 0.75, detail.calm ? 0 : 3, 12)
    },
  })

  function runClock(dt: number) {
    clock += dt
    sinceTouch += dt
    if (mode === 'countdown') {
      const due = LIGHTS.filter((time) => clock >= time).length
      if (due !== stage) {
        stage = due
        gates?.lights(stage)
        events.countdown(stage)
        if (stage < LIGHTS.length) audio.countdown(stage)
        else {
          audio.go()
          race.go()
          mode = 'race'
        }
      }
    } else if (mode === 'race' && stage && clock > LIGHTS.at(-1)! + 1.1) {
      stage = 0
      events.countdown(0)
    } else if (mode === 'rollout' && result && clock > 2.6) {
      events.finish(result)
      result = 0
    }
  }

  // ——— Drawing ———

  const road = newFrame()
  const scratch = new Vector3()
  const tyre = new Vector3()

  function share() {
    const { player } = race
    const night = nightAt(frame.day)
    frameAt(player.s, road)
    shared.uTime.value = frame.time
    shared.uNight.value = night
    shared.uTravel.value = player.s
    shared.uSpeed.value = MathUtils.clamp(player.speed / FASTEST, 0, 1)
    shared.uBoost.value = race.boost
    pointAt(player.s, player.x, 0, shared.uPlayer.value)
    shared.uForward.value.copy(road.forward)
    shared.uRight.value.copy(road.right)
    shared.uPlayerX.value = player.x
    shared.uHeadlights.value = night
    shared.uHistory.value = post.history
    shared.uReflections.value = night
    passLights(player.s, night)
  }

  function light() {
    const night = nightAt(frame.day)
    if (Math.abs(night - litAt) < 0.03 && (night === litAt || (night > 0 && night < 1))) return
    litAt = night
    car?.setLights(night)
    for (const rival of rivals) rival.car.setLights(night)
  }

  function step(dt: number) {
    const { player } = race
    if (mode !== 'garage') race.step(dt)
    runClock(dt)

    if (drop > 0 || dropSpeed) {
      dropSpeed -= 9.8 * dt
      drop += dropSpeed * dt
      if (drop <= 0) {
        drop = 0
        dropSpeed = Math.abs(dropSpeed) > 0.6 ? -dropSpeed * 0.32 : 0
      }
    }
    if (race.sliding > 0.2 && car) {
      for (const wheel of car.wheels) {
        if (wheel.front) continue
        wheel.steer.getWorldPosition(tyre).y -= wheel.radius * 0.8
        effects?.smoke(tyre, Math.min(1, race.sliding) * 0.55)
      }
    }

    frame.dt = dt
    frame.time += dt
    frame.s = player.s
    frame.speed = player.speed
    frame.boost = race.boost
    frame.day = dayAt(player.s)
    rig.update(dt, player, MathUtils.clamp(player.speed / FASTEST, 0, 1), race.boost)
    audio.update({
      dt,
      speed: MathUtils.clamp(player.speed / FASTEST, 0, 1),
      boost: race.boost,
      tunnel: tunnelAt(player.s),
      idle: mode !== 'race',
      progress: race.progressOf(player),
    })
    stateDue -= dt
    if (mode !== 'garage' && stateDue <= 0) {
      stateDue = 0.1
      events.state({
        place: race.place,
        speed: Math.round(player.speed * 3.6),
        boost: race.boost,
        progress: race.progressOf(player),
        rivals: race.rivals.map((rival) => race.progressOf(rival)),
      })
    }
  }

  function draw() {
    if (!atmosphere) return
    if (car) pose({ car, driver: race.player }, 0, drop)
    rivals.forEach((rival, i) => pose(rival, i + 1))
    contact.instanceMatrix.needsUpdate = true
    share()
    light()
    for (const part of parts) part.update(frame)
    scene.environment = atmosphere.environment
    scene.environmentIntensity = atmosphere.environmentIntensity
    post.render(scene, rig.camera, frame)
  }

  /** Draw a place further on, unseen, so that its shaders and shapes are ready when it comes. */
  const scout = new PerspectiveCamera(60, 1.6, 0.3, 9000)
  function warmUp(s: number) {
    pointAt(s - 7, 0, 2.6, scout.position)
    scout.lookAt(pointAt(s + 14, 0, 1.4, scratch))
    const ahead: Frame = { ...frame, dt: 0, s, day: dayAt(s), camera: scout }
    for (const part of parts) part.update(ahead)
    post.render(scene, scout, ahead)
    draw()
  }

  // ——— Size and speed of the device ———

  let savings = 0
  let slow = 0
  const sharpness = () =>
    Math.min(window.devicePixelRatio, [phone ? 1.75 : 2, 1.5, 1.2, 1][savings] ?? 1)

  function resize() {
    const { clientWidth, clientHeight } = canvas
    if (!clientWidth || !clientHeight) return
    rig.resize(clientWidth, clientHeight)
    post.setSize(clientWidth, clientHeight, sharpness())
    shared.uResolution.value.set(clientWidth, clientHeight).multiplyScalar(sharpness())
    if (!running) draw()
  }

  /** Give up some beauty on devices that can't keep up. */
  function keepSmooth(seconds: number) {
    if (!loaded || savings > 2) return
    slow = Math.max(0, slow + (seconds > 0.024 ? 1 : -1.5))
    if (slow < 45) return
    slow = 0
    savings++
    post.setSavings([0, 1, 1, 2][savings]!)
    if (atmosphere) atmosphere.sun.castShadow = savings < 3
    resize()
  }

  let running = false
  let request = 0
  let last = 0
  function tick(now: number) {
    request = requestAnimationFrame(tick)
    const seconds = Math.max(0, (now - last) / 1000)
    last = now
    if (seconds < 0.2) keepSmooth(seconds)
    // Small steps, so that a slow picture doesn't change how the cars drive
    let rest = Math.min(0.25, seconds)
    while (rest > 0.001) {
      const dt = Math.min(1 / 40, rest)
      step(dt)
      rest -= dt
    }
    draw()
  }

  function music() {
    if (!running) audio.play('silence')
    else if (mode === 'garage') audio.play('menu')
    else audio.play(mode === 'rollout' ? 'finish' : 'race')
  }

  function setRunning(next: boolean) {
    if (running === next) return
    running = next
    cancelAnimationFrame(request)
    if (running) {
      last = performance.now()
      request = requestAnimationFrame(tick)
    }
    music()
  }

  // ——— Building ———

  let loaded = false
  let disposed = false

  function add<T extends WorldPart>(part: T): T {
    parts.push(part)
    scene.add(part.group)
    return part
  }

  async function load() {
    atmosphere = add(createAtmosphere(renderer, detail))
    scene.fog = atmosphere.fog
    add(createRoad(detail))
    await breathe()
    if (disposed) return
    add(createCoast(detail))
    setCar(chosen.car, chosen.paint)
    drop = 0
    rig.snap(race.player)
    draw()
    events.visible()

    const rest: (() => void)[] = [
      () => add(createBridge(detail)),
      () => add(createCity(detail)),
      () => (gates = add(createGates(detail))),
      () => {
        effects = add(createEffects(detail))
        if (car) effects.attach(car)
      },
      ...race.rivals.map((driver, i) => () => {
        const id = RIVAL_CARS[i]!
        const entry = { car: build(specOf(id), i % specOf(id).paints.length), driver }
        rivals.push(entry)
        scene.add(entry.car.group)
        litAt = -1
      }),
      ...PREVIEW.map((s) => () => warmUp(s)),
    ]
    for (const make of rest) {
      // Leaves time for the garage to be drawn in between
      await breathe(30)
      if (disposed) return
      make()
    }
    loaded = true
    events.ready()
  }

  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  rig.startShow(2.45, 0.95, 0)
  void load()

  return {
    audio,
    setCar,
    showGarage() {
      mode = 'garage'
      stage = 0
      race.reset()
      gates?.reset()
      gates?.lights(0)
      effects?.reset()
      rig.snap(race.player)
      rig.startShow(2.45, 0.95, 0)
      music()
    },
    startRace(next) {
      const again = mode === 'race' || mode === 'rollout'
      mode = 'countdown'
      questions = next
      clock = stage = result = streak = 0
      race.reset()
      paintRivals()
      gates?.reset()
      gates?.lights(0)
      questions.forEach(({ options }, i) => gates?.show(i, options))
      effects?.reset()
      drop = dropSpeed = 0
      rig.snap(race.player)
      if (again) rig.startShow(0.7, 1.6, 0)
      rig.startChase(detail.calm ? 0 : 1.7)
      music()
    },
    steer: (lane) => race.steer(lane),
    rush: () => race.rush(),
    drag: (movement) => rig.drag(movement),
    setInsets: (insets) => rig.setInsets(insets),
    setRunning,
    dispose() {
      disposed = true
      setRunning(false)
      observer.disconnect()
      audio.dispose()
      for (const part of parts) part.dispose()
      for (const model of garage.values()) model.dispose()
      for (const rival of rivals) rival.car.dispose()
      contact.geometry.dispose()
      contact.material.alphaMap?.dispose()
      contact.material.dispose()
      contact.dispose()
      post.dispose()
      renderer.dispose()
    },
  }
}

const hidden = new Matrix4().makeScale(0, 0, 0)

/** One dark, soft spot per car, lying on the road. */
function createContactShadows(count: number): InstancedMesh<PlaneGeometry, MeshBasicMaterial> {
  const [across, along] = [32, 64]
  const pixels = new Uint8Array(across * along * 4)
  for (let i = 0; i < across * along; i++) {
    const x = Math.abs(((i % across) + 0.5) / across - 0.5) * 2
    const z = Math.abs((Math.floor(i / across) + 0.5) / along - 0.5) * 2
    // Full under the car, soft towards the border of the picture
    const edge = Math.hypot(Math.max(0, x - 0.45) / 0.55, Math.max(0, z - 0.68) / 0.32)
    pixels.fill(Math.round(255 * (1 - MathUtils.smoothstep(edge, 0, 1))), i * 4, i * 4 + 4)
  }
  const alphaMap = new DataTexture(pixels, across, along)
  alphaMap.magFilter = LinearFilter
  alphaMap.needsUpdate = true
  const material = new MeshBasicMaterial({
    color: new Color('#04050a'),
    alphaMap,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, count)
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  return mesh
}
