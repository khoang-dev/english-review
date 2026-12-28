import { LAMPS } from '../../track'
import { f } from './glsl'

const { street, tunnel } = LAMPS

/**
 * Light on the road that no real light in the scene makes. Directions are given in the frame of
 * the road (right, up, ahead); on bends the lamps further on are moved aside with the road.
 */
export const LIGHT = /* glsl */ `
  uniform float uNight, uHeadlights, uBoost;

  vec3 toRoad(vec3 v, vec3 right, vec3 up, vec3 ahead) {
    return vec3(dot(v, right), dot(v, up), dot(v, ahead));
  }

  float roadOpen = 1.0;

  /**
   * The sun and the moon, but not inside the tunnel. A low sun also draws a long warm streak over
   * rough ground, narrow to the sides and stretched towards whoever looks at it.
   */
  void RE_Direct_Road(const in IncidentLight sun, const in vec3 place, const in vec3 normal, const in vec3 eye, const in vec3 coat, const in PhysicalMaterial material, inout ReflectedLight reflected) {
    IncidentLight light = sun;
    light.color *= roadOpen;
    RE_Direct_Physical(light, place, normal, eye, coat, material, reflected);
    vec3 up = normalize(vNormal);
    float rise = dot(eye, up);
    vec3 away = normalize(up * rise - eye);
    vec3 side = cross(away, up);
    vec3 ray = reflect(-eye, normal);
    float around = dot(light.direction, side) - dot(ray, side) * 0.45;
    float above = dot(light.direction, up) - dot(ray, up);
    float facing = smoothstep(-0.1, 0.6, dot(light.direction, away));
    float streak = exp(-pow2(around / 0.2) - pow2(above / 0.42)) + 0.45 * exp(-pow2(around / 0.62) - pow2(above / 0.6));
    float graze = 0.03 + 0.97 * pow3(1.0 - saturate(rise));
    float polish = pow2(1.25 - material.roughness) * 1.15;
    reflected.directSpecular += light.color * streak * graze * facing * polish * 0.42 * (1.0 - 0.9 * road.film);
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Road

  #ifdef ROAD_WET
    uniform sampler2D uHistory;
    uniform float uMirror;
    uniform mat4 projectionMatrix;

    /** Pools of light under the lamps beside the road. */
    float lampPools(float s, float x) {
      float near = s - floor(s / ${f(street.spacing)} + 0.5) * ${f(street.spacing)};
      vec2 along = vec2(near, ${f(street.spacing)} - abs(near));
      vec2 across = vec2(x - ${f(street.x)}, x + ${f(street.x)});
      const float h = ${f(street.height ** 2)};
      vec4 far = h + vec4(along.xxyy * along.xxyy) + across.xyxy * across.xyxy;
      vec4 light = h / far;
      return dot(light * light, vec4(1.0));
    }

    /** What a wet road shows of lamps far ahead: long streaks towards the eye. */
    float lampStreaks(vec3 eye, vec3 n, float s, float x, float turn, float rough) {
      vec3 ray = reflect(-eye, n);
      float hit = s + ray.z * ${f(street.height)} / max(ray.y, 0.03);
      float first = floor(min(hit, s + 260.0) / ${f(street.spacing)} + 0.5);
      float a = pow2(max(rough, 0.17)) * 0.7;
      float a2 = a * a;
      float shine = 0.0;
      for (int i = -1; i < ROAD_LAMPS; i++) {
        float ahead = (first + float(i)) * ${f(street.spacing)} - s;
        for (float side = -1.0; side < 2.0; side += 2.0) {
          vec3 lamp = vec3(side * ${f(street.x)} - x - turn * ahead * ahead * 0.5, ${f(street.height)}, ahead);
          float far = dot(lamp, lamp);
          vec3 l = lamp / sqrt(far);
          vec3 h = normalize(l + eye);
          float nh = saturate(dot(n, h));
          float d = a2 / (PI * pow2(nh * nh * (a2 - 1.0) + 1.0));
          float nl = max(l.y, 0.0);
          float v = 0.5 / (nl * (eye.y * (1.0 - a) + a) + eye.y * (nl * (1.0 - a) + a) + 1e-3);
          float fresnel = 0.03 + 0.97 * pow(1.0 - saturate(dot(eye, h)), 5.0);
          shine += min(d * v, 60.0) * fresnel * nl / far;
        }
      }
      return shine * ${f(street.height ** 2)};
    }

    /** Strips of lamps under the ceiling of the tunnel: what they throw onto the road. */
    float stripPools(float s, float x) {
      float wave = 0.5 + 0.5 * cos(s * ${f((Math.PI * 2) / tunnel.spacing)});
      vec2 across = vec2(x - ${f(tunnel.x)}, x + ${f(tunnel.x)});
      vec2 light = 1.0 / (1.0 + across * across / 26.0);
      return dot(light, light) * (0.42 + 0.58 * wave * wave);
    }

    /** The strips mirrored in the damp road. */
    float stripStreaks(vec3 ray, float s, float x, float turn, float rough) {
      float t = min(${f(tunnel.height)} / max(ray.y, 0.02), 160.0);
      float ahead = ray.z * t;
      float away = abs(x + ray.x * t + turn * ahead * ahead * 0.5) - ${f(tunnel.x)};
      float soft = 0.42 + t * rough * 0.05;
      float strip = exp(-pow2(away / soft)) * 0.42 / soft;
      float wave = 0.5 + 0.5 * cos((s + ahead) * ${f((Math.PI * 2) / tunnel.spacing)});
      float blur = exp(-pow2(t * rough * 0.12));
      return strip * mix(0.6, smoothstep(0.2, 0.55, wave), blur);
    }

    /** Colours of the signs at both sides, the same ones that pass over the cars. */
    vec3 signHue(float cell, float side) {
      float at = cell + (side > 0.0 ? 0.0 : 57.0);
      float n = fract(sin(at * 127.1) * 43758.5453);
      float on = step(0.3, fract(sin((at + 3.0) * 127.1) * 43758.5453));
      vec3 hue = 0.55 + 0.45 * cos(6.2831 * (n + vec3(0.0, 0.36, 0.62)));
      return hue * hue * (0.15 + 0.85 * on);
    }
    vec3 signs(float s, float side) {
      float at = s / 11.0 - 0.5;
      return mix(signHue(floor(at), side), signHue(floor(at) + 1.0, side), smoothstep(0.1, 0.9, fract(at)));
    }

    /**
     * The last picture, mirrored: follows the reflected ray to where walls or the sky can be
     * expected and looks there. Rough water spreads the ray up and down, which draws every light
     * out into a streak. Alpha is how much of it was inside the picture.
     */
    vec4 mirrorPicture(vec3 place, vec3 ray, vec3 right, vec3 up, float x, float spread) {
      float aside = dot(ray, right);
      float reach = min((17.0 - sign(aside) * x) / max(abs(aside), 0.02), 150.0);
      float shake = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec4 sum = vec4(0.0);
      float most = 0.0;
      for (int i = 0; i < ROAD_TAPS; i++) {
        float k = (float(i) + shake) / float(ROAD_TAPS);
        vec3 way = ray + up * (k * 1.35 - 0.35) * spread;
        way += up * max(0.0, 0.012 - dot(way, up));
        vec4 clip = projectionMatrix * vec4(place + way * reach, 1.0);
        vec2 at = clip.xy / clip.w * 0.5 + 0.5;
        vec2 border = smoothstep(vec2(0.0), vec2(0.07), at) * smoothstep(vec2(1.0), vec2(0.88), at);
        float weight = 1.1 - k * 0.8;
        most += weight;
        weight *= border.x * smoothstep(1.06, 0.9, at.y);
        sum += vec4(min(texture2D(uHistory, clamp(at, 0.003, 0.997)).rgb, 7.0), 1.0) * weight;
      }
      return vec4(sum.rgb / max(sum.a, 1e-3), sum.a / most);
    }

    /** Tail lights of cars stand low and near: look for red right above the road. */
    vec3 mirrorCars(vec3 place, vec3 ray, vec3 up) {
      vec3 sum = vec3(0.0);
      float rise = max(dot(ray, up), 0.02);
      float shake = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      for (int i = 0; i < ROAD_LOW_TAPS; i++) {
        float k = (float(i) + shake) / float(ROAD_LOW_TAPS);
        vec4 clip = projectionMatrix * vec4(place + ray * ((0.3 + 1.5 * k * k) / rise), 1.0);
        vec2 at = clip.xy / clip.w * 0.5 + 0.5;
        vec3 light = min(texture2D(uHistory, clamp(at, 0.003, 0.997)).rgb, 4.0);
        float red = max(light.r - max(light.g, light.b) * 1.6 - 0.1, 0.0);
        sum += light * red / (0.6 + red) * (1.0 - 0.6 * k);
      }
      return sum / float(ROAD_LOW_TAPS);
    }

    /** The beams of the player's car: two bright lanes with a soft end, a wide weak glow. */
    float headlights() {
      float ahead = vCar.x - 2.0;
      if (ahead < 0.0 || uHeadlights <= 0.0) return 0.0;
      vec2 angle = (vec2(vCar.y) + vec2(0.7, -0.7)) / (ahead + 2.4);
      vec2 beam = exp(-angle * angle * 34.0) + 0.24 * exp(-angle * angle * 4.0);
      // The beam on the side of the kerb reaches a little further
      float end = 47.0 + 11.0 * saturate(vCar.y / 8.0 + 0.4);
      float reach = smoothstep(0.0, 7.0, ahead) * (1.0 - smoothstep(end * 0.55, end * 1.25, ahead));
      return (beam.x + beam.y) * reach * (0.35 + 0.65 * exp(-ahead / 26.0)) * uHeadlights;
    }
  #endif

  /** Changes what the surroundings throw onto the road, before the material uses it. */
  void roadSurroundings(vec3 place, vec3 normal, vec3 eye, vec3 right, vec3 up, vec3 ahead, inout vec3 radiance, inout vec3 irradiance) {
    #ifdef ROAD_WET
      radiance *= roadOpen * (1.0 - 0.6 * road.film * (1.0 - road.pool));
      // Water swallows most of what would make the asphalt grey
      irradiance *= mix(0.12, 1.0, roadOpen) * (1.0 - 0.72 * road.film);
      float s = vRoad.x + uOrigin;
      vec3 ray = reflect(-eye, normal);
      vec3 flat_ = toRoad(ray, right, up, ahead);
      float covered = 1.0 - roadOpen;
      irradiance += covered * vec3(0.5, 0.24, 0.09);
      radiance += covered * vec3(1.0, 0.44, 0.13) * (0.1 + 7.5 * stripStreaks(flat_, s, vRoad.y, vRoad.w, road.rough));
      if (uMirror > 0.0 && road.film > 0.01) {
        float spread = mix(0.34, 0.035, road.pool);
        vec4 seen = mirrorPicture(place, ray, right, up, vRoad.y, spread);
        float share = seen.a * uMirror * road.film;
        radiance = mix(radiance, seen.rgb * mix(1.7, 1.25, road.pool), share);
        radiance += mirrorCars(place, ray, up) * uMirror * road.film * 5.0;
      }
    #endif
  }

  /** Light that is not part of the scene, already reflected by the road. */
  vec3 roadGlow(vec3 normal, vec3 eye, vec3 right, vec3 up, vec3 ahead) {
    vec3 glow = vec3(0.0);
    #ifdef ROAD_WET
      float s = vRoad.x + uOrigin;
      vec3 n = toRoad(normal, right, up, ahead);
      vec3 e = toRoad(eye, right, up, ahead);
      vec3 falling = vec3(1.0, 0.47, 0.15) * stripPools(s, vRoad.y) * 5.0 * (1.0 - roadOpen);

      float lit = smoothstep(2056.0, 2078.0, s) * uNight;
      if (lit > 0.0) {
        const vec3 LAMP = vec3(1.0, 0.72, 0.43);
        falling += LAMP * lampPools(s, vRoad.y) * 5.5 * lit;
        glow += LAMP * lampStreaks(e, n, s, vRoad.y, vRoad.w, road.rough) * 2.6 * lit;
      }
      if (vPlace.z > 0.0) {
        vec2 near = 1.0 / (1.0 + pow2(vec3(8.6 + vRoad.y, 8.6 - vRoad.y, 0.0) / 5.0).xy);
        falling += (signs(s, -1.0) * near.x + signs(s, 1.0) * near.y) * 3.4 * vPlace.z * uNight;
      }
      // Beams touch the ground at a flat angle: every stone gets a bright and a dark side
      float beam = headlights();
      if (beam > 0.0) {
        falling += vec3(0.86, 0.93, 1.0) * beam * 17.0 * max(0.0, 1.0 - road.slope.y * 1.6);
        glow += vec3(0.86, 0.93, 1.0) * beam * road.paint * 0.32;
      }
      glow += road.color * RECIPROCAL_PI * falling;
    #endif
    if (uBoost > 0.0) {
      vec2 fire = vec2(vCar.x + 3.6, vCar.y) / vec2(3.0, 2.1);
      glow += vec3(1.0, 0.36, 0.08) * uBoost * exp(-dot(fire, fire)) * (0.1 + road.color * 1.4);
    }
    return glow;
  }
`
