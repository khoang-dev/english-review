import { MathUtils } from 'three'
import { LANES } from '../rounds'
import { FINISH, GATES, gridPlace, LANE_WIDTH, laneX, newFrame, frameAt, RIVALS } from './track'
import type { CarStats } from './types'

/**
 * Who drives where in Sunset Racer; nothing in here is drawn. The player moves freely, the rivals
 * keep to places relative to the player: a right word takes you past one of them, a wrong one lets
 * one by. So the place at the finish says how many words were right.
 */

/** Metres per second at the first word and at the last. */
const CRUISE = [46, 55] as const
const BOOST_SPEED = 27
/** Seconds of nitro for a right word, of sliding after a wrong one. */
const BOOST_TIME = 1.7
const SLIDE_TIME = 1.7
const SLIDE_SPEED = 21
/** Seconds until the next question: longer after a mistake, to read the right word. */
const PAUSE_RIGHT = 1.4
const PAUSE_WRONG = 3.2

/** Metres to the cars ahead of the player and behind, nearest first. */
const AHEAD = [19, 36, 58, 84, 116, 152, 196]
const BEHIND = [15, 29, 47, 69, 95, 126, 160]

/** Metres before a gate at which the lane counts, so that the answer lights up in front of you. */
const DECISION = 10

const CAR_LENGTH = 4.8
const CAR_WIDTH = 1.95

const damped = { value: 0, speed: 0 }

/** Move `value` towards `target` like a spring that doesn't swing over; `time` in seconds. */
function damp(value: number, speed: number, target: number, time: number, dt: number) {
  const omega = 2 / time
  const x = omega * dt
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
  const change = value - target
  const rest = (speed + omega * change) * dt
  damped.value = target + (change + rest) * decay
  damped.speed = (speed - omega * rest) * decay
  return damped
}

const road = newFrame()

/** One car on the road and how it leans. */
export class Driver {
  s = 0
  x = 0
  lane = 1
  /** Metres per second along the road and to the right. */
  speed = 0
  sideways = 0
  /** Turns in radians: to the left, to the left side, nose up; and of the front wheels. */
  yaw = 0
  roll = 0
  pitch = 0
  steer = 0
  braking = false
  /** Metres driven, for the wheels. */
  rolled = 0

  place({ s, x }: { s: number; x: number }) {
    this.s = s
    this.x = x
    this.lane = Math.round(x / LANE_WIDTH) + 1
    this.speed = this.sideways = this.rolled = 0
    this.yaw = this.roll = this.pitch = this.steer = 0
    this.braking = false
  }

  /** `steering` is how many seconds a change of lane takes to settle, `slide` an extra turn. */
  move(dt: number, acceleration: number, steering: number, slide = 0) {
    this.speed = Math.max(0, this.speed + acceleration * dt)
    this.s += this.speed * dt
    this.rolled += this.speed * dt
    const before = this.sideways
    const { value, speed } = damp(this.x, this.sideways, laneX(this.lane), steering, dt)
    // A car that stands can't move sideways
    const grip = MathUtils.clamp(this.speed / 12, 0, 1)
    this.x += (value - this.x) * grip
    this.sideways = speed * grip

    const push = (this.sideways - before) / dt
    const { curve } = frameAt(this.s, road)
    const ease = 1 - Math.exp(-dt * 9)
    const heading = -Math.atan2(this.sideways, Math.max(14, this.speed)) * 1.35
    this.yaw += (heading + slide - this.yaw) * (slide ? 1 - Math.exp(-dt * 16) : ease)
    // Leans out of the bend and away from where it steers
    const lean = MathUtils.clamp(
      push * 0.0017 + curve * this.speed * this.speed * 0.0042,
      -0.075,
      0.075,
    )
    this.roll += (lean - this.roll) * ease
    const dive = MathUtils.clamp(acceleration * 0.0016, -0.04, 0.032)
    this.pitch += (dive - this.pitch) * ease
    const wheels = heading * 0.9 + curve * 3.2 + push * -0.003 - slide * 0.7
    this.steer += (MathUtils.clamp(wheels, -0.5, 0.5) - this.steer) * ease
    this.braking = acceleration < -5
  }
}

class Rival extends Driver {
  /** Order among the rivals, 1 leads. */
  rank = 0
  /** Seconds after the green light until it moves, and until it thinks about its lane again. */
  delay = 0
  think = 0
  /** Which side of the player it is on: -1 behind, 1 ahead. */
  side = 1
}

export interface RaceEvents {
  /** The player drives through a gate; answer with `settle`. */
  gate: (index: number, lane: number) => void
  /** Time for the next question. */
  next: () => void
  /** A rival is passed (`up`) or passes, on `side` -1 left to 1 right. */
  pass: (up: boolean, side: number) => void
  /** Two cars touch. */
  touch: (rival: Driver) => void
  finish: (place: number) => void
}

export class Race {
  readonly player = new Driver()
  readonly rivals: Rival[] = Array.from({ length: RIVALS }, () => new Rival())
  /**
   * Counts the player's place: one less for a right word, one more for a wrong one. Below 1 it is
   * a lead that forgives a later mistake.
   */
  private standing = RIVALS + 1
  /** Nitro, 0 to 1. */
  boost = 0
  /** Seconds left of the slide after a mistake. */
  sliding = 0
  /** The next gate. */
  gate = 0
  phase: 'grid' | 'racing' | 'finished' = 'grid'

  private stats: CarStats = { speed: 3, boost: 3, handling: 3 }
  private time = 0
  private burning = 0
  private rushing = false
  private pause = 0
  private slideSide = 1

  /** 1 is in the lead. */
  get place(): number {
    return Math.max(1, this.standing)
  }

  constructor(
    private readonly events: RaceEvents,
    private readonly random: () => number = Math.random,
  ) {
    this.reset()
  }

  setStats(stats: CarStats) {
    this.stats = stats
  }

  /** Back to the grid. */
  reset() {
    this.phase = 'grid'
    this.standing = RIVALS + 1
    this.time = this.boost = this.burning = this.sliding = this.gate = this.pause = 0
    this.rushing = false
    this.player.place(gridPlace(this.place))
    this.rivals.forEach((rival, i) => {
      rival.rank = i + 1
      rival.place(gridPlace(rival.rank))
      rival.delay = 0.1 + this.random() * 0.35
      rival.think = 2 + this.random() * 3
      rival.side = 1
    })
  }

  go() {
    this.phase = 'racing'
    this.time = 0
  }

  steer(lane: number) {
    this.player.lane = MathUtils.clamp(lane, 0, LANES - 1)
  }

  /** Sure of the answer: hurry to the next gate. */
  rush() {
    if (this.phase === 'racing' && !this.pause && this.gate < GATES.length) this.rushing = true
  }

  /** What the answer at the last gate does to the race. */
  settle(right: boolean) {
    this.pause = right ? PAUSE_RIGHT : PAUSE_WRONG
    if (right) {
      this.burning = BOOST_TIME + this.stats.boost * 0.08
      this.standing--
    } else {
      this.sliding = SLIDE_TIME
      this.slideSide = this.player.x > 0 ? 1 : -1
      this.standing = Math.min(RIVALS + 1, this.standing + 1)
    }
  }

  /** How far the race has gone, 0 to 1. */
  progressOf(driver: Driver): number {
    const from = gridPlace(RIVALS + 1).s
    return MathUtils.clamp((driver.s - from) / (FINISH - from), 0, 1)
  }

  private cruise(): number {
    const t = MathUtils.clamp(this.gate / (GATES.length - 1), 0, 1)
    return MathUtils.lerp(...CRUISE, t) + (this.stats.speed - 3) * 1.1
  }

  step(dt: number) {
    if (this.phase === 'grid') return
    this.time += dt
    this.stepPlayer(dt)
    for (const rival of this.rivals) this.stepRival(rival, dt)
    this.keepApart()
    this.checkGate()

    if (this.pause > 0) {
      this.pause -= dt
      if (this.pause <= 0) {
        this.pause = 0
        this.events.next()
      }
    }
  }

  private stepPlayer(dt: number) {
    const { player } = this
    this.burning = Math.max(0, this.burning - dt)
    const wanted = this.burning > 0.35 ? 1 : this.rushing ? 0.6 : 0
    this.boost += (wanted - this.boost) * (1 - Math.exp(-dt * (wanted ? 14 : 4)))
    if (this.boost < 0.01 && !wanted) this.boost = 0

    let target = this.cruise() + this.boost * (BOOST_SPEED + this.stats.boost * 1.5)
    let slide = 0
    if (this.sliding > 0) {
      this.sliding = Math.max(0, this.sliding - dt)
      const t = SLIDE_TIME - this.sliding
      slide = Math.sin(t * 5.2) * Math.exp(-t * 1.15) * 0.85 * this.slideSide
      target = SLIDE_SPEED
    }
    // After the line the car rolls out until it stands
    if (this.phase === 'finished') target = Math.max(0, (FINISH + 290 - player.s) * 0.22)

    const strongest = this.boost > 0.3 ? 34 : 13 + this.stats.speed * 0.5
    const acceleration = MathUtils.clamp((target - player.speed) * 1.7, -30, strongest)
    player.move(dt, acceleration, 0.36 - this.stats.handling * 0.026, slide)
  }

  /** Metres from the player where a rival wants to be: ahead or behind, by the places. */
  private gapFor(rival: Rival): number {
    const ahead = this.place - rival.rank
    const index = ahead > 0 ? ahead - 1 : rival.rank - this.place
    const gap = (ahead > 0 ? AHEAD : BEHIND)[Math.min(index, RIVALS - 1)]!
    const breath = Math.sin(this.time * (0.31 + rival.rank * 0.043) + rival.rank * 2.1) * gap * 0.1
    return (gap + breath) * (ahead > 0 ? 1 : -1)
  }

  private stepRival(rival: Rival, dt: number) {
    const { player } = this
    const gap = rival.s - player.s
    const wanted = this.gapFor(rival)
    const cruise = this.cruise()

    let target = cruise + MathUtils.clamp((wanted - gap) * 0.75, -13, 20)
    // Only the one whose turn it is may pass; the others stay behind, or ahead
    if (wanted < 0 && gap < 0 && gap > wanted)
      target = Math.min(target, player.speed + (wanted - gap) * 0.9)
    if (wanted > 0 && gap > 0 && gap < wanted)
      target = Math.max(target, player.speed + (wanted - gap) * 0.9)
    // Nor drive into the car in front
    for (const other of [player, ...this.rivals]) {
      const room = other.s - rival.s
      if (room > 0 && room < 12 && Math.abs(other.x - rival.x) < CAR_WIDTH + 0.2)
        target = Math.min(target, other.speed + (room - 9) * 2.2)
    }
    if (this.time < rival.delay) target = 0
    if (this.phase === 'finished' && rival.s > FINISH)
      target = Math.max(0, (FINISH + 290 + wanted * 0.8 - rival.s) * 0.22)

    const side = gap < 0 ? -1 : 1
    if (side !== rival.side && Math.abs(gap) < 30)
      this.events.pass(side < 0, Math.sign(rival.x - player.x) || 1)
    rival.side = side

    this.chooseLane(rival, dt)
    const acceleration = MathUtils.clamp((target - rival.speed) * 1.8, -24, this.time < 6 ? 17 : 26)
    rival.move(dt, acceleration, 0.42)
  }

  /** Rivals make way for the player and for each other, and change lane now and then. */
  private chooseLane(rival: Rival, dt: number) {
    rival.think -= dt
    if (this.time < 1.4) return
    const taken = Array.from({ length: LANES }, () => 0)
    const gap = rival.s - this.player.s
    if (gap > -20 && gap < 34) taken[this.player.lane]! += 10
    for (const other of this.rivals)
      if (other !== rival && Math.abs(other.s - rival.s) < 13) taken[other.lane]! += 4
    const crowded = taken[rival.lane]! > 0
    if (!crowded && rival.think > 0) return

    const near = (lane: number) => Math.abs(lane - rival.lane)
    // Not straight across the player's lane while side by side
    const across = (lane: number) =>
      Math.abs(gap) < 9 && (lane - this.player.lane) * (rival.lane - this.player.lane) < 0 ? 20 : 0
    const costs = taken.map(
      (cost, lane) => cost + across(lane) + near(lane) * 0.5 + (crowded ? 0 : this.random() * 2),
    )
    rival.lane = costs.indexOf(Math.min(...costs))
    if (rival.think <= 0) rival.think = 3 + this.random() * 4
  }

  /** Cars that touch push each other aside. */
  private keepApart() {
    const { player, rivals } = this
    const overlap = (a: Driver, b: Driver) =>
      Math.abs(a.s - b.s) < CAR_LENGTH * 0.92 ? CAR_WIDTH - Math.abs(a.x - b.x) : 0

    rivals.forEach((rival, i) => {
      const missing = overlap(rival, player)
      if (missing > 0) {
        const push = Math.sign(rival.x - player.x) || 1
        rival.x += push * missing * 0.7
        rival.sideways += push * 2.5
        player.x -= push * missing * 0.3
        this.events.touch(rival)
      }
      for (const other of rivals.slice(i + 1)) {
        const push = Math.max(0, overlap(rival, other)) * 0.12 * (Math.sign(rival.x - other.x) || 1)
        rival.x += push
        other.x -= push
      }
    })
  }

  private checkGate() {
    const { player } = this
    const front = player.s + CAR_LENGTH * 0.4
    const at = GATES[this.gate]
    if (at !== undefined && front >= at - DECISION) {
      // On the way into a lane counts as being there
      const arrived = Math.abs(player.x - laneX(player.lane)) < LANE_WIDTH * 0.8
      const lane = arrived ? player.lane : Math.round(player.x / LANE_WIDTH) + 1
      this.rushing = false
      this.events.gate(this.gate++, MathUtils.clamp(lane, 0, LANES - 1))
    }
    if (this.phase === 'racing' && front >= FINISH) {
      this.phase = 'finished'
      this.events.finish(this.place)
    }
  }
}
