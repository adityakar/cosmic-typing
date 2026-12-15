import CloudBaker from './density.worker.js?worker&inline'
import * as T from 'three/webgpu'
import { bake } from './density.js'

// One seamless, tileable density field for the sky and the close mist banks.
// Three octaves are baked once, so even on a phone the shader needs few samples.
let fieldData

let baking
export function prepareClouds() {
  baking ??= new Promise((resolve, reject) => {
    const worker = new CloudBaker()
    worker.onmessage = ({ data }) => {
      fieldData = data
      worker.terminate()
      resolve()
    }
    worker.onerror = () => {
      worker.terminate()
      reject(new Error('Cloud worker unavailable'))
    }
  }).catch(() => {
    fieldData = bake(64)
  })
  return baking
}
function densityTexture() {
  const n = 64
  fieldData ??= bake(n)
  const t = new T.Data3DTexture(fieldData, n, n, n)
  t.format = T.RedFormat
  t.minFilter = t.magFilter = T.LinearFilter
  t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping
  t.needsUpdate = true
  return t
}

const palettes = [
  ['#035ac3', '#8addff', '#547fb8', '#fffbed', '#087dac', '#0bd7c6'],
  ['#7752a7', '#ffbd86', '#b14a65', '#ffe5a7', '#593567', '#fd8760'],
  ['#090a49', '#546dc8', '#352279', '#90cffa', '#113486', '#19c3f7'],
  ['#060327', '#7020a3', '#22116c', '#988fe1', '#080953', '#3d2286']
]
import {
  Fn,
  If,
  Loop,
  Break,
  Discard,
  vec2,
  vec3,
  vec4,
  float,
  uniform,
  select,
  mix,
  reflect,
  reflector,
  screenCoordinate,
  texture3D,
  texture,
  color,
  cameraPosition,
  modelPosition,
  modelScale,
  positionWorld
} from 'three/tsl'
const fieldSample = (volume, clock) => (p) =>
  texture3D(volume, p.mul(0.0039).add(vec3(clock.mul(0.0009), 0, 0))).level(0).r
const ramp = (from, to, t) => mix(from, to, t.clamp())

export function atmosphere(scene, id, path, camera, sunOffset) {
  const data = densityTexture()
  const clock = uniform(0),
    quality = uniform(1)
  const field = fieldSample(data, clock)
  const [zenith, horizon, shade, light, deep, shallow] = palettes[id].map((x) => color(x))
  const sun = vec3(sunOffset).normalize()
  const skyColor = (direction) => {
    const d = direction.dot(sun).max(0)
    const base = ramp(horizon, zenith, direction.y.mul(1.75).clamp().pow(0.38))
    if (id >= 2) return base
    return base.add(
      light.mul(d.pow(9).mul(0.23).add(d.pow(110).mul(0.72)).add(d.smoothstep(0.9978, 0.9996).mul(2)))
    )
  }

  const lunar = id >= 2 ? new T.TextureLoader().load('/static/sky/moon.webp') : null
  if (lunar) lunar.colorSpace = T.SRGBColorSpace
  const moon = vec3(-1, 0.224, id === 3 ? -0.24 : 0.22).normalize()
  const radiusMoon = id === 3 ? 0.188 : 0.127
  const mat = new T.MeshBasicNodeMaterial({ side: T.BackSide, depthWrite: false, fog: false })
  mat.outputNode = Fn(() => {
    const ray = positionWorld.sub(cameraPosition).normalize().toVar()
    const rgb = skyColor(ray).toVar()
    if (id === 3) {
      const cell = ray.mul(340).floor()
      const stars = cell
        .dot(vec3(0.06711056, 0.00583715, 0.0341))
        .fract()
        .mul(52.9829189)
        .fract()
      rgb.addAssign(stars.smoothstep(0.996, 1).mul(ray.y.smoothstep(0.02, 0.28)))
    }
    if (id === 2) {
      const uv = ray.xz.div(ray.y.max(0).add(0.28))
      const curtain = field(vec3(uv.mul(66), clock.mul(0.9)))
      rgb.addAssign(
        vec3(0.025, 0.55, 0.44)
          .mul(curtain.sub(0.5).abs().mul(3).oneMinus().max(0).pow(4))
          .mul(ray.y.smoothstep(0, 0.29))
      )
      rgb.addAssign(hash(uv.mul(240).floor()).step(0.9983).mul(ray.y.smoothstep(0.02, 0.4)))
    }
    if (id !== 3)
      If(ray.y.greaterThan(0.025).and(cameraPosition.y.greaterThan(0)), () => {
        const start = cameraPosition.y.negate().add(68).div(ray.y).max(0).toVar()
        const total = float(65).div(ray.y).min(410)
        const samples = select(quality.greaterThan(1.5), 34, select(quality.greaterThan(0.5), 21, 10))
        const ds = total.div(samples).toVar()
        const opacity = float(0).toVar(),
          tint = vec3(0).toVar()
        const jitter = hash(screenCoordinate.xy).toVar()
        Loop(34, ({ i }) => {
          If(float(i).greaterThanEqual(samples).or(opacity.greaterThan(0.985)), () => {
            Break()
          })
          const p = cameraPosition.add(ray.mul(start.add(ds.mul(float(i).add(jitter))))).toVar()
          const shape = p.y.sub(98).abs().div(34)
          const base = field(p).toVar()
          // The two finer octaves together can add at most 0.38.
          If(base.greaterThan(shape.mul(0.34).add(0.35)), () => {
            const f = base
              .add(field(p.mul(2.35)).mul(0.26))
              .add(field(p.mul(5.2)).mul(0.12))
              .sub(0.73)
              .sub(shape.mul(0.34))
              .toVar()
            If(f.greaterThan(0), () => {
              const a = f.mul(ds).mul(-0.29).exp().oneMinus().mul(opacity.oneMinus()).toVar()
              const lit = p.y
                .sub(86)
                .mul(0.008)
                .add(0.61)
                .add(base.sub(field(p.add(sun.mul(14)))).mul(1.85))
                .clamp(0.08, 1)
              tint.addAssign(mix(shade, light, lit).mul(a))
              opacity.addAssign(a)
            })
          })
        })
        rgb.assign(mix(rgb, rgb.mul(opacity.oneMinus()).add(tint), ray.y.smoothstep(0.025, 0.17)))
      })
    if (lunar) {
      // A distant disk fixed in world space, sampled by the same reflected
      // camera as the airplanes. Only fetch the crater map inside its limb.
      const dist = ray.distance(moon).div(radiusMoon)
      const glow = dist.sub(1).abs().mul(-5).exp().mul(0.5).add(dist.mul(-1.5).exp().mul(0.5))
      rgb.addAssign(vec3(1, 0.082, 0.025).mul(glow))
      If(dist.lessThan(1.01), () => {
        const right = moon.cross(vec3(0, 1, 0)).normalize()
        const up = right.cross(moon)
        const xy = vec2(ray.dot(right), ray.dot(up))
          .mul(0.481 / radiusMoon)
          .add(vec2(0.486, 0.515))
        const face = texture(lunar, xy)
          .level(0)
          .rgb.mul(vec3(1.72, 1.18, 1.1))
        const rim = dist.smoothstep(0.96, 1)
        rgb.assign(mix(face.add(vec3(1.9, 0.27, 0.045).mul(rim)), rgb, dist.smoothstep(0.996, 1.006)))
      })
    }
    return vec4(rgb, 1)
  })()
  const sky = new T.Mesh(new T.SphereGeometry(720, 32, 20), mat)
  sky.renderOrder = 10

  const water = new T.MeshBasicNodeMaterial({ fog: false })
  const mirror = reflector({ resolutionScale: 0.5, bounces: false, samples: 0 })
  // Cache the mirror camera before the main camera enables the lens layer.
  mirror.reflector.getVirtualCamera(camera).layers.disable(4)
  const sea = new T.Mesh(new T.PlaneGeometry(2200, 2200), water)
  sea.rotation.x = -Math.PI / 2
  sea.add(mirror.target)
  const p = positionWorld.mul(0.066)
  const wave = texture3D(data, p.add(vec3(clock.mul(0.024), 0, clock.mul(0.008)))).r
  const ripple = texture3D(data, p.mul(3.7).sub(vec3(0, clock.mul(0.028), clock.mul(0.016)))).r
  // Attenuate subpixel wavelets in the distance. A pair of curved crests
  // spreads behind each low aircraft in its own local heading.
  const wakes = Array.from({ length: id === 3 ? 4 : 3 }, () => uniform(new T.Vector4()))
  const close = positionWorld.distance(cameraPosition).smoothstep(11, 56).oneMinus()
  const xz = positionWorld.xz
  const fine = xz.dot(vec2(0.9, 5.9)).add(clock.mul(2.8)).add(ripple.mul(5)).sin()
  const cross = xz.dot(vec2(4.2, -2.7)).sub(clock.mul(3.6)).add(wave.mul(6)).sin()
  const wake = Fn(() => {
    const result = vec3(0).toVar()
    for (const source of wakes) {
      const strength = source.zw.length()
      If(strength.greaterThan(0.01), () => {
        const forward = source.zw.div(strength)
        const lateral = vec2(forward.y.negate(), forward.x)
        const delta = xz.sub(source.xy)
        If(delta.dot(delta).lessThan(260), () => {
          const aft = delta.dot(forward).negate()
          const across = delta.dot(lateral)
          const edge = across.abs().sub(aft.max(0).mul(0.38)).sub(0.68)
          const mask = aft
            .smoothstep(-1, 1)
            .mul(aft.smoothstep(2, 14).oneMinus())
            .mul(edge.abs().smoothstep(0, 1.8).oneMinus())
            .mul(strength)
          const phase = edge.mul(9).add(ripple.mul(3.5)).sub(clock.mul(3))
          const gradient = lateral.mul(across.sign()).sub(forward.mul(0.38)).mul(phase.cos()).mul(mask)
          result.addAssign(vec3(gradient, phase.sin().max(0).pow(4).mul(mask)))
        })
      })
    }
    return result
  })()
  const chop = vec2(wave.sub(0.5), ripple.sub(0.5).mul(close.mul(0.72).add(0.28)))
    .add(vec2(cross, fine).mul(0.11).mul(close))
    .add(wake.xy.mul(0.45))
  const high = cameraPosition.y.smoothstep(3, 32)
  mirror.uvNode = mirror.uvNode.add(chop.mul(vec2(0.014, 0.034)).mul(high.mul(0.48).add(0.52)))
  const waterColorNode = (reflectScene) =>
    Fn(() => {
      const delta = positionWorld.sub(cameraPosition)
      const ray = delta.normalize()
      const normal = vec3(chop.x.mul(0.32), 1, chop.y.mul(0.26)).normalize()
      const reflected = reflect(ray, normal)
      const fresnel = ray.negate().dot(normal).max(0).oneMinus().pow(3)
      const depth = texture3D(data, p.mul(0.32)).r
      const waterColor = mix(deep, shallow, depth.mul(0.7).add(0.12).add(ripple.mul(0.13)))
      const image = reflectScene ? mirror.rgb : skyColor(reflected)
      const result = mix(
        waterColor,
        image,
        fresnel.mul(0.52).add(0.24).add(high.oneMinus().mul(0.13))
      ).toVar()
      result.addAssign(vec3(0.49, 0.81, 0.91).mul(wake.z).mul(0.55))
      if (lunar) {
        const glitter = moon.dot(reflected).max(0).pow(82).mul(wave.mul(0.9).add(0.31))
        result.addAssign(vec3(1, 0.074, 0.01).mul(glitter))
      } else result.addAssign(light.mul(sun.dot(reflected).max(0).pow(360)).mul(2))
      result.addAssign(
        vec3(0.48, 0.68, 0.7).mul(wave.mul(0.6).add(ripple.mul(0.4)).smoothstep(0.865, 0.95))
      )
      return vec4(mix(result, horizon, delta.length().smoothstep(115, 440)), 1)
    })()
  const simple = new T.MeshBasicNodeMaterial({ fog: false })
  simple.outputNode = waterColorNode(false)
  water.outputNode = waterColorNode(true)
  scene.add(sky, sea)
  const clouds = []
  const shell = new T.SphereGeometry(1, 20, 14)
  const m = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: T.BackSide,
    fog: false
  })
  const center = modelPosition,
    radius = modelScale
  m.outputNode = Fn(() => {
    If(cameraPosition.y.lessThan(0), () => {
      Discard()
    })
    const dir = positionWorld.sub(cameraPosition).div(radius).normalize().toVar()
    const end = positionWorld.sub(center).div(radius).toVar()
    const len = dir.dot(end).mul(2).min(positionWorld.sub(cameraPosition).div(radius).length())
    const n = select(quality.greaterThan(1.5), 20, 11)
    const stride = len.div(n).toVar()
    const jitter = hash(screenCoordinate.xy)
    const total = float(0).toVar(),
      illum = float(0).toVar()
    Loop(20, ({ i }) => {
      If(float(i).greaterThanEqual(n).or(total.greaterThan(0.98)), () => {
        Break()
      })
      const x = end.sub(dir.mul(len.sub(stride.mul(float(i).add(jitter))))).toVar()
      const q = x.mul(radius).add(center).mul(5).toVar()
      const base = field(q).toVar()
      If(base.greaterThan(x.dot(x).mul(0.72).sub(0.07)), () => {
        const density = base
          .add(field(q.mul(2.7)).mul(0.22))
          .sub(0.15)
          .sub(x.dot(x).mul(0.72))
        If(density.greaterThan(0), () => {
          const alpha = total.oneMinus().mul(density.max(0).mul(stride).mul(-8).exp().oneMinus()).toVar()
          const lit = x.y
            .mul(0.44)
            .add(0.63)
            .add(base.sub(field(q.add(sun.mul(17)))).mul(1.4))
            .clamp(0.08, 1)
          illum.addAssign(alpha.mul(lit))
          total.addAssign(alpha)
        })
      })
    })
    const range = cameraPosition.sub(center).length()
    const fog = range.smoothstep(16, 51).mul(range.smoothstep(125, 205).oneMinus())
    return vec4(mix(shade, light, illum.div(total.max(0.001))), total.mul(fog).mul(0.91))
  })()
  for (let i = 0; i < 16; i++) {
    const scale = new T.Vector3(32 + (i % 3) * 7, 12 + (i % 5) * 2, 39)
    const anchor = path.at(
      i * 60 + 23,
      (i % 2 ? 1 : -1) * (i % 4 === 0 ? 31 : 51),
      i % 3 === 0 ? -14 : 21
    )
    const o = new T.Mesh(shell, m)
    o.position.copy(anchor)
    o.scale.copy(scale)
    scene.add(o)
    o.visible = false
    clouds.push(o)
  }
  const heading = new T.Vector3()
  return {
    sea,
    volume: data,
    draw(t, q, flyers) {
      for (let i = 0; i < wakes.length; i++) {
        const w = wakes[i].value,
          obj = flyers[i]
        if (!obj?.visible || obj.position.y >= 6.5) {
          w.set(0, 0, 0, 0)
          continue
        }
        heading.set(1, 0, 0).applyQuaternion(obj.quaternion)
        const intensity = 1 - T.MathUtils.smoothstep(obj.position.y, 2.2, 6.5)
        w.set(obj.position.x, obj.position.z, heading.x * intensity, heading.z * intensity)
      }
      clock.value = t
      quality.value = q
      sea.material = q === 0 ? simple : water
      mirror.reflector.resolutionScale = [0.17, 0.38, 0.58][q]
      for (const o of clouds)
        o.visible = q > 0 && camera.position.distanceToSquared(o.position) < 205 * 205
    },
    dispose() {
      water.dispose()
      simple.dispose()
      mirror.dispose()
      lunar?.dispose()
      data.dispose()
    }
  }
}
function hash(p) {
  return p.dot(vec2(0.06711056, 0.00583715)).fract().mul(52.9829189).fract()
}
