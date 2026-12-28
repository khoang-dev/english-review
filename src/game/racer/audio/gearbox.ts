/** Turns the speed of the car into the life of its engine: gears, revs and how hard it works. */

/** What the engine just did: changed gear, or the driver took the foot off after pushing hard. */
export type EngineEvent = 'up' | 'down' | 'lift'

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))
/** Part of the way to a goal in one step, however long the step is. */
const ease = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds)

export class Gearbox {
  gear = 0
  /** Pitch as part of the top pitch: 1 is at the limiter. */
  revs: number
  /** 0 foot off, 1 full throttle. */
  load = 0
  /** Seconds until the next gear is in. */
  private clutch = 0
  private sinceShift = 1
  private speed = 0
  private pull = 0
  private heat = 0
  /** Top speed of every gear. */
  private readonly tops: readonly number[]
  /** Racing gearboxes change gear at once, old vans take their time. */
  private readonly shiftTime: number

  constructor(
    /** Pitch of the idling engine as part of the top pitch. */
    private readonly idle: number,
    gears: number,
  ) {
    this.revs = idle
    // The last gear is only for cruising: top speed is reached in the one before
    const driving = gears - 1
    const first = 0.32 * (3 / driving) ** 0.75
    this.tops = Array.from({ length: gears }, (_, i) =>
      i < driving ? first ** (((driving - 1 - i) / (driving - 1)) ** 1.15) : 1.32,
    )
    this.shiftTime = mix(0.3, 0.08, clamp((gears - 4) / 3))
  }

  /** All 0 to 1; `throttle` revs the engine of a standing car. */
  step(dt: number, speed: number, boost: number, throttle: number): EngineEvent | undefined {
    if (dt <= 0) return
    this.pull += ((speed - this.speed) / dt - this.pull) * ease(dt, 0.12)
    this.speed = speed
    this.clutch -= dt
    this.sinceShift += dt

    const standing = speed < 0.01
    const working = standing ? 0.12 + throttle : 0.3 + this.pull * 6 + boost * 0.8
    const wanted = this.clutch > 0 ? 0.05 : clamp(working)
    this.load += (wanted - this.load) * ease(dt, wanted > this.load ? 0.07 : 0.1)
    const event = this.shift(boost)

    // At walking speed the clutch slips and the engine turns faster than the wheels
    const rolling = speed / this.tops[this.gear]!
    const slipping = this.idle + (0.5 - this.idle) * this.load * clamp(1 - speed * 9)
    const goal = standing
      ? this.idle + (0.8 - this.idle) * throttle
      : Math.min(1, Math.max(this.idle, slipping, rolling))
    // Without a gear the engine speeds up quickly and takes its time to calm down
    this.revs += (goal - this.revs) * ease(dt, standing ? (throttle ? 0.13 : 0.3) : 0.045)

    this.heat += (this.load - this.heat) * ease(dt, 0.7)
    const lifted = this.load < 0.2 && this.heat > 0.5 && this.sinceShift > 0.4
    if (!lifted || this.revs < 0.35) return event
    this.heat = 0
    return 'lift'
  }

  /** Change gear when the engine turns too fast or too slowly for the work it does. */
  private shift(boost: number): EngineEvent | undefined {
    if (this.sinceShift < 0.5) return
    const push = clamp(Math.max(this.load - 0.35, boost) / 0.45)
    const high = mix(0.62, 0.965, push)
    const revsIn = (gear: number) => this.speed / this.tops[gear]!
    const last = this.tops.length - (push > 0.5 ? 2 : 1)
    let gear = this.gear
    while (gear < last && revsIn(gear) > high) gear++
    while (gear > 0 && revsIn(gear - 1) < high - 0.12) gear--
    if (gear === this.gear) return
    const event = gear > this.gear ? 'up' : 'down'
    this.gear = gear
    this.clutch = this.shiftTime
    this.sinceShift = 0
    return event
  }
}
