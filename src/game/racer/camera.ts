import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import type { Insets } from '../useInsets'
import type { Driver } from './race'
import { frameAt, headingAt, newFrame, pointAt } from './track'

interface Pose {
  eye: Vector3
  target: Vector3
  up: Vector3
  fov: number
}

const newPose = (): Pose => ({
  eye: new Vector3(),
  target: new Vector3(),
  up: new Vector3(0, 1, 0),
  fov: 40,
})

/** Half a car with some air around it, in metres: what the round view has to fit. */
const FIT = 2.75
const SHOW_FOV = 34
/** Radians per second the round view turns by itself. */
const TURN = 0.13

const smooth = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)

/**
 * The camera of Sunset Racer. `show` circles the car (garage, after the finish), `chase` follows
 * it down the road; changing between them is a flight.
 */
export class CameraRig {
  readonly camera = new PerspectiveCamera(60, 1, 0.3, 9000)

  private readonly show = newPose()
  private readonly chase = newPose()
  private readonly road = newFrame()

  /** 0 is all `show`, 1 all `chase`. */
  private blend = 0
  private goal = 0
  private flight = 1
  private angle = 0
  private height = 1.25
  private held = false
  /** Seconds the round view still looks up to the fireworks. */
  private fireworks = 0
  private lift = 0

  private side = 0
  private back = 0
  private shake = 0
  private time = 0

  private width = 1
  private canvasHeight = 1
  /** The car is shown in what these leave open. */
  private insets: Insets = { top: 0, bottom: 0, left: 0, right: 0 }
  private readonly shift = { x: 0, y: 0 }

  constructor(private readonly calm: boolean) {}

  resize(width: number, height: number) {
    this.width = Math.max(1, width)
    this.canvasHeight = Math.max(1, height)
    this.camera.aspect = this.width / this.canvasHeight
  }

  setInsets(insets: Insets) {
    this.insets = insets
  }

  /** Circle the car, starting at `angle`: 0 is behind it, half a turn in front. */
  startShow(angle: number, height: number, seconds: number, fireworks = 0) {
    this.fireworks = fireworks
    this.angle = angle
    this.height = height
    this.fly(0, seconds)
  }

  startChase(seconds: number) {
    this.fireworks = 0
    this.fly(1, seconds)
  }

  private fly(goal: number, seconds: number) {
    this.goal = goal
    this.flight = seconds
    if (!seconds) this.blend = goal
  }

  /** Turn the car by dragging; `null` lets go of it. */
  drag(movement: { x: number; y: number } | null) {
    this.held = movement !== null
    if (!movement) return
    this.angle -= movement.x * 0.008
    this.height = MathUtils.clamp(this.height + movement.y * 0.008, 0.45, 3.4)
  }

  jolt(strength: number) {
    if (!this.calm) this.shake = Math.max(this.shake, strength)
  }

  /** `speed` and `boost` are 0 to 1. */
  update(dt: number, driver: Driver, speed: number, boost: number) {
    this.time += dt
    if (this.flight > 0) {
      const step = dt / this.flight
      this.blend = MathUtils.clamp(this.blend + (this.goal ? step : -step), 0, 1)
    }
    this.poseShow(dt, driver)
    this.poseChase(dt, driver, speed, boost)

    const t = MathUtils.smootherstep(this.blend, 0, 1)
    const { camera, show, chase } = this
    camera.position.lerpVectors(show.eye, chase.eye, t)
    // Fly around the car, not through it
    camera.position.y += Math.sin(t * Math.PI) * 1.1
    camera.up.lerpVectors(show.up, chase.up, t).normalize()
    look.lerpVectors(show.target, chase.target, t)
    camera.lookAt(look)
    camera.fov = MathUtils.lerp(show.fov, chase.fov, t)
    this.frameOpenPart(dt)
  }

  /** Keep the car in the middle of what isn't covered. */
  private frameOpenPart(dt: number) {
    const { insets, shift, camera, width, canvasHeight } = this
    const ease = smooth(6, dt)
    shift.x += ((insets.right - insets.left) / 2 - shift.x) * ease
    shift.y += ((insets.bottom - insets.top) / 2 - shift.y) * ease
    camera.setViewOffset(width, canvasHeight, shift.x, shift.y, width, canvasHeight)
  }

  private poseShow(dt: number, driver: Driver) {
    if (!this.held && !this.calm) this.angle += TURN * dt
    const { show, insets, width, canvasHeight } = this
    // Far enough away to fit the car into the open part
    const perPixel = Math.tan(MathUtils.degToRad(SHOW_FOV / 2)) / (canvasHeight / 2)
    const openWidth = Math.max(140, width - insets.left - insets.right)
    const openHeight = Math.max(140, canvasHeight - insets.top - insets.bottom)
    const sideways = FIT / (openWidth * 0.5 * perPixel)
    const upwards = (FIT * 0.5) / (openHeight * 0.5 * perPixel)
    const distance = MathUtils.clamp(Math.max(sideways, upwards) + 1.2, 5.6, 16)

    const turn = headingAt(driver.s) + this.angle
    pointAt(driver.s, driver.x, 0.62, show.target)
    show.eye.set(Math.sin(turn), 0, Math.cos(turn)).multiplyScalar(distance).add(show.target)
    show.eye.y += this.height * (distance / 7) - 0.3
    this.fireworks -= dt
    this.lift += ((this.fireworks > 0 ? distance * 0.16 : 0) - this.lift) * smooth(0.9, dt)
    show.target.y += this.lift
    show.fov = SHOW_FOV
  }

  private poseChase(dt: number, driver: Driver, speed: number, boost: number) {
    const { chase, road, camera } = this
    this.side += (driver.x * 0.8 - this.side) * smooth(5, dt)
    // Falls behind under nitro, comes closer when braking
    const wanted = 7.3 + speed * 0.6 + boost * 1.5
    this.back += (wanted - this.back) * smooth(3.2, dt)
    this.shake = Math.max(0, this.shake - dt * 1.6)

    const s = driver.s - this.back
    pointAt(s, this.side, 2.6 - boost * 0.3, chase.eye)
    pointAt(driver.s + 13, this.side * 0.72 + driver.x * 0.1, 0.35, chase.target)
    frameAt(s, road)
    chase.up.copy(road.up)
    chase.up.addScaledVector(road.right, MathUtils.clamp(driver.sideways * 0.004, -0.045, 0.045))

    if (!this.calm) {
      const tremble = this.shake * 0.11 + boost * 0.012 + speed * speed * 0.004
      const wave = (rate: number, phase: number) =>
        Math.sin(this.time * rate + phase) * 0.6 +
        Math.sin(this.time * rate * 1.71 + phase * 2) * 0.4
      chase.eye.addScaledVector(road.right, wave(37, 0) * tremble)
      chase.eye.addScaledVector(road.up, wave(43, 1.3) * tremble)
    }

    // Upright phones see less to the sides, so they get a taller view
    const across = 62 + (this.calm ? 0 : speed * 6 + boost * 11)
    const tall = 2 * Math.atan(Math.tan(MathUtils.degToRad(across / 2)) / camera.aspect)
    const fov = MathUtils.clamp(MathUtils.radToDeg(tall), 51 + (this.calm ? 0 : boost * 7), 74)
    chase.fov += (fov - chase.fov) * (chase.fov === 40 ? 1 : smooth(5, dt))
  }

  /** Jump to where the car is now, after it was put somewhere else. */
  snap(driver: Driver) {
    this.side = driver.x * 0.8
    this.back = 7.3
    this.shake = 0
  }
}

const look = new Vector3()
