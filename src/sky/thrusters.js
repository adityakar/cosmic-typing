import * as T from 'three/webgpu'
import {
  Fn,
  Loop,
  vec2,
  vec3,
  vec4,
  float,
  uniform,
  texture3D,
  modelWorldMatrixInverse,
  cameraPosition,
  positionGeometry,
  mix
} from 'three/tsl'
import { mesh } from './effects.js'

// A pair of short, camera-independent volumes. Share the sky's tiled noise
// field and sample only the pixels covered by each exhaust box.
export function thrusters(plane, volume) {
  const jets = new T.Group()
  plane.add(jets)
  jets.visible = false
  const clock = uniform(0),
    blue = uniform(0)
  const shape = new T.BoxGeometry()
  const rim = new T.TorusGeometry(0.078, 0.009, 8, 24)
  const trim = new T.MeshBasicMaterial({ color: 0xffdc86 })
  for (const sign of [-1, 1]) {
    const mat = new T.MeshBasicNodeMaterial({
      side: T.FrontSide,
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false
    })
    mat.outputNode = Fn(() => {
      const end = positionGeometry
      const eye = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz
      const ray = end.sub(eye).normalize().add(vec3(0.000001))
      const far = ray.sign().mul(0.5).sub(end).div(ray)
      const span = far.x.min(far.y).min(far.z).clamp(0, 1.74)
      const step = ray.mul(span.div(18)).toVar()
      const colour = vec3(0).toVar(),
        alpha = float(0).toVar()
      const flow = clock.mul(0.91).add(sign * 0.21)
      Loop(18, ({ i }) => {
        const p = end.add(step.mul(float(17.5).sub(float(i)))).toVar()
        const u = float(0.5).sub(p.x).clamp().toVar()
        const st = vec3(u.mul(0.76).sub(flow), p.yz.mul(0.47)).toVar()
        const coarse = texture3D(volume, st).level(0).r.sub(0.5)
        const fine = texture3D(volume, st.mul(2.48).add(clock.mul(0.24)))
          .level(0)
          .r.sub(0.5)
        const noise = coarse.add(fine.mul(0.46)).toVar()
        const flick = vec2(u.mul(8).sub(clock.mul(12)).sin(), u.mul(5).sub(clock.mul(9)).cos()).mul(
          u.mul(0.084)
        )
        const radius = p.yz.add(flick).length().mul(3.05)
        const heat = float(1.03)
          .sub(u.mul(0.98))
          .sub(radius)
          .add(noise.mul(u.mul(0.92).add(0.2)))
          .add(u.mul(4.4).sin().mul(0.14))
          .toVar()
        const density = heat.smoothstep(-0.13, 0.48).mul(u.smoothstep(0.73, 1).oneMinus())
        const a = density.mul(span).mul(0.57).clamp()
        const flame = mix(vec3(1.0, 0.018, 0.001), vec3(1.45, 0.39, 0.009), heat.smoothstep(0.06, 0.48))
        const core = heat.smoothstep(0.28, 0.69)
        const plasma = mix(flame, vec3(0.015, 0.51, 1.4), blue)
        const lit = mix(plasma, mix(vec3(2.25, 1.62, 0.83), vec3(0.64, 1.25, 1.6), blue), core)
        colour.assign(mix(colour, lit, a))
        alpha.addAssign(alpha.oneMinus().mul(a))
      })
      return vec4(colour.div(alpha.max(0.001)), alpha)
    })()
    const jet = mesh(jets, shape, mat, -0.77, -0.065, 0.22 * sign)
    jet.scale.set(1.18, 0.38, 0.38)
    jet.rotation.y = 0.065 * sign
    const edge = mesh(jets, rim, trim, -0.19, -0.065, 0.185 * sign)
    edge.rotation.y = Math.PI / 2
  }
  return (active, time, shielded) => {
    jets.visible = !!active
    clock.value = time
    blue.value = shielded ? 1 : 0
  }
}
