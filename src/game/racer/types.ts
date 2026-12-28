import type {
  DirectionalLight,
  FogExp2,
  Group,
  PerspectiveCamera,
  Scene,
  Texture,
  Vector3,
} from 'three'

/**
 * What the parts of Sunset Racer promise each other. Units are metres and seconds; y is up. A car
 * or prop that isn't turned looks towards -z and has its right side at +x, like a camera.
 */

/** One picture of the running game, handed to every part. */
export interface Frame {
  /** Seconds since the last picture. */
  dt: number
  /** Seconds since the scene was made; stands still while the game is paused. */
  time: number
  /** The player's distance along the track (track.ts). */
  s: number
  /** Metres per second. */
  speed: number
  /** How much nitro is burning, 0 to 1. */
  boost: number
  /** Time of day: 0 golden hour, 0.35 sunset, 0.6 dusk, 1 night (`dayAt` in track.ts). */
  day: number
  camera: PerspectiveCamera
}

/** What the device can take. */
export interface Detail {
  phone: boolean
  /** Multiply the number of small props with this: 1, or less on phones. */
  density: number
  /** The player asked for less motion: no shaking, flashing or warping. */
  calm: boolean
}

export interface WorldPart {
  group: Group
  update: (frame: Frame) => void
  dispose: () => void
}

export interface Atmosphere extends WorldPart {
  /** Reflections for `scene.environment`; becomes another texture a few times per race. */
  readonly environment: Texture
  readonly environmentIntensity: number
  /** For `scene.fog`; its colour and density follow the time of day. */
  readonly fog: FogExp2
  /** Sun by day, moon by night; casts the shadows around the player. */
  readonly sun: DirectionalLight
}

export interface Gates extends WorldPart {
  /** Put the words of a question on gate `index` (GATES in track.ts), one per lane. */
  show: (index: number, words: string[]) => void
  /** Light up the right lane and, after a mistake, the chosen one in red. */
  result: (index: number, chosen: number, answer: number) => void
  /** Start lights: 0 is off, 1 to 3 are that many red lights, 4 is green. */
  lights: (stage: number) => void
  /** Take all words off for a new race. */
  reset: () => void
}

export interface Effects extends WorldPart {
  /** The car whose exhausts spit fire while `frame.boost` is up. */
  attach: (car: CarModel) => void
  /** Bright pieces fly off the gate of the right word. */
  burst: (position: Vector3, color: string) => void
  /** Metal on metal, thrown towards `direction`. */
  sparks: (position: Vector3, direction: Vector3) => void
  /** Tyre smoke; `amount` 0 to 1. */
  smoke: (position: Vector3, amount: number) => void
  /** Confetti and fireworks around distance `s`. */
  celebrate: (s: number) => void
  /** Stop everything at once for a new race. */
  reset: () => void
}

/** Draws the scene in high dynamic range and turns it into the picture on the screen. */
export interface Post {
  render: (scene: Scene, camera: PerspectiveCamera, frame: Frame) => void
  setSize: (width: number, height: number, pixelRatio: number) => void
  /** Tint the whole picture for a moment; `strength` 0 to 1. */
  flash: (color: string, strength: number) => void
  /** The last picture, small and soft, in linear HDR colours: the wet road mirrors it. */
  readonly history: Texture
  /** 0 is everything, 1 leaves out what costs most, 2 is the bare minimum. */
  setSavings: (level: number) => void
  dispose: () => void
}

// ——— Cars ———

export interface CarWheel {
  /** Turns left and right around y; its origin is the centre of the wheel. */
  steer: Group
  /** Rolls around x, forwards when `rotation.x` goes down; a child of `steer`. */
  spin: Group
  front: boolean
  radius: number
}

export interface CarModel {
  /** Origin on the ground in the middle of the car, nose towards -z. */
  group: Group
  /** All but the wheels: leans and dives on its suspension. A child of `group`. */
  body: Group
  wheels: CarWheel[]
  /** Ends of the exhaust pipes in `body` space; fire comes out towards +z. */
  exhausts: Vector3[]
  /** Outer tail lights in `body` space, for light trails. */
  tailLights: [left: Vector3, right: Vector3]
  size: { length: number; width: number; height: number }
  setPaint: (paint: Paint) => void
  /** Head and tail lights: 0 by day, 1 at night. */
  setLights: (on: number) => void
  setBrake: (on: boolean) => void
  dispose: () => void
}

export interface Paint {
  /** English name, shown in the garage. */
  name: string
  color: string
  finish: 'gloss' | 'metallic' | 'pearl' | 'matte'
  /** Second colour, where the car has stripes or two tones. */
  accent?: string
}

/** How the engine sounds (audio.ts). */
export interface EngineSound {
  /** Pitch of the idling engine in Hz. */
  idle: number
  /** Pitch at top speed in Hz. */
  top: number
  /** 0 smooth like a turbine, 1 rough like a big old V8. */
  growl: number
  gears: number
}

/** 1 to 5; they change how the car drives a little, never the points. */
export interface CarStats {
  speed: number
  boost: number
  handling: number
}

export type CarId = 'supercar' | 'muscle' | 'convertible' | 'offroader' | 'formula' | 'camper'

export interface CarSpec {
  id: CarId
  /** English word for this kind of car: the garage teaches it. */
  name: string
  ipa: string
  /** In Vietnamese. */
  meaning: string
  stats: CarStats
  sound: EngineSound
  /** The first one is the default. */
  paints: Paint[]
  create: (paint: Paint) => CarModel
}
