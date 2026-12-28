import {
  Color,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  MathUtils,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Vector3,
} from 'three'
import type { Texture, WebGLRenderer } from 'three'
import { disposeTree } from '../../dispose'
import { shared } from '../shared'
import { frameAt, newFrame, tunnelAt } from '../track'
import type { Atmosphere, Detail, Frame } from '../types'
import { createHorizon } from './horizon'
import { createSea } from './sea'
import { createAir, createSky, during, horizonColor, place, tune } from './sky'

const GOLDEN = new Color('#ffc98c')
const SUNSET = new Color('#ff8a4c')
const MOONLIGHT = new Color('#a9bcff')
/** What the lamps of the tunnel, the bridge and the city leave in the air. */
const LAMPLIGHT = new Color('#ffa95e')

/** Times of day that have their own reflections; the change between two hardly shows. */
const MIRRORS = [0, 0.09, 0.18, 0.27, 0.36, 0.57, 0.68, 0.8, 1]

/** Half the size of the box in which things throw shadows, as the light sees it. */
const SHADOW_WIDE = 58
const SHADOW_TALL = 28
/** How far towards the light something may stand and still throw its shadow here. */
const SHADOW_REACH = 220

export function createAtmosphere(renderer: WebGLRenderer, detail: Detail): Atmosphere {
  const group = new Group()
  const air = createAir(detail)
  const sky = createSky(air, detail)
  const sea = createSea(air, detail)
  group.add(sky.group, sea.sea, createHorizon(air, detail))

  const sun = new DirectionalLight()
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(detail.phone ? 1024 : 2048)
  Object.assign(sun.shadow.camera, {
    left: -SHADOW_WIDE,
    right: SHADOW_WIDE,
    top: SHADOW_TALL,
    bottom: -SHADOW_TALL,
    near: 1,
    far: SHADOW_REACH + 130,
  })
  sun.shadow.normalBias = 0.04
  sun.shadow.radius = 1.6
  const ambient = new HemisphereLight()
  group.add(sun, sun.target, ambient)

  const fog = new FogExp2(0, 0.0012)

  // Reflections are made once for each time of day and kept: the engine looks at the whole road
  // before the first race, so none have to be made while the player drives
  const pmrem = new PMREMGenerator(renderer)
  const mirror = new Scene()
  mirror.add(sky.mirrored)
  const mirrors = new Map<number, { texture: Texture; dispose: () => void }>()
  let environment: Texture
  function reflect(day: number) {
    const nearest = MIRRORS.reduce((a, b) => (Math.abs(b - day) < Math.abs(a - day) ? b : a))
    let target = mirrors.get(nearest)
    if (!target) mirrors.set(nearest, (target = pmrem.fromScene(mirror)))
    environment = target.texture
  }

  const road = newFrame()
  const town = frameAt(3600).position
  const light = new Vector3()
  const right = new Vector3()
  const up = new Vector3()
  const middle = new Vector3()
  const view = new Vector3()

  /** Shadows only around the player, moved in whole texels so that their edges stand still. */
  function aim(s: number) {
    frameAt(s, road)
    middle.copy(road.position).addScaledVector(road.forward, 22)
    right.set(0, 1, 0).cross(light).normalize()
    up.crossVectors(light, right)
    const { x, y } = sun.shadow.mapSize
    const across = (2 * SHADOW_WIDE) / x
    const down = (2 * SHADOW_TALL) / y
    const a = Math.round(middle.dot(right) / across) * across
    const b = Math.round(middle.dot(up) / down) * down
    sun.target.position
      .copy(light)
      .multiplyScalar(middle.dot(light))
      .addScaledVector(right, a)
      .addScaledVector(up, b)
    sun.position.copy(sun.target.position).addScaledVector(light, SHADOW_REACH)
  }

  let inside = 0
  function update({ s, day, camera }: Frame) {
    tune(air, day)
    inside = tunnelAt(s)
    const outside = 1 - inside

    // The sun goes down and the moon takes over while the player is in the tunnel
    const moonlit = day > 0.46
    const power = moonlit
      ? MathUtils.smoothstep(day, 0.46, 0.56) * 1.1
      : (1 - MathUtils.smoothstep(day, 0.38, 0.46)) * during([7.5, 7, 4.6, 4, 4, 4], day)
    // Both shine from a bit higher than they stand, or the road would get no light at all
    if (moonlit) place(-22, 42, light)
    else place(30, during([22, 18, 12, 12, 12, 12], day), light)
    if (moonlit) sun.color.copy(MOONLIGHT)
    else sun.color.copy(GOLDEN).lerp(SUNSET, Math.min(1, day / 0.33))
    sun.intensity = power * outside
    aim(s)

    ambient.color.copy(air.colors.upper).lerp(air.colors.low, moonlit ? 0.2 : 0.5)
    ambient.color.lerp(LAMPLIGHT, Math.max(inside, 0.22 * shared.uNight.value))
    ambient.groundColor.copy(moonlit ? air.colors.upper : air.colors.horizon).multiplyScalar(0.55)
    ambient.intensity = MathUtils.lerp(during([1.5, 1.5, 1.8, 2.4, 3.6, 4.6], day), 0.5, inside)

    camera.getWorldDirection(view)
    horizonColor(air, view, fog.color)
    fog.density = during([0.0009, 0.001, 0.0012, 0.0012, 0.0012, 0.0014], day)

    air.uniforms.uTownWay.value.set(town.x - camera.position.x, town.z - camera.position.z)
    const far = air.uniforms.uTownWay.value.length()
    air.uniforms.uTownWay.value.divideScalar(Math.max(1, far))
    air.uniforms.uTownFar.value = far
    air.uniforms.uGlint.value.copy(sun.color).multiplyScalar(power / 4)
    air.uniforms.uTownWide.value = MathUtils.smoothstep(s, 2800, 3500)

    shared.uSunDirection.value.copy(moonlit ? air.moon : air.sun)
    shared.uSunColor.value.copy(air.uniforms.uGlint.value).multiplyScalar(outside)
    shared.uZenith.value.copy(air.colors.zenith)
    shared.uHorizon.value.copy(fog.color)

    reflect(day)
  }

  update({ dt: 0, time: 0, s: 0, speed: 0, boost: 0, day: 0, camera: new PerspectiveCamera() })

  return {
    group,
    get environment() {
      return environment
    },
    get environmentIntensity() {
      return MathUtils.lerp(1, 0.08, inside)
    },
    fog,
    sun,
    update,
    dispose() {
      disposeTree(group)
      disposeTree(sky.mirrored)
      sea.dispose()
      air.uniforms.uNoise.value.dispose()
      sun.shadow.dispose()
      for (const target of mirrors.values()) target.dispose()
      pmrem.dispose()
    },
  }
}
