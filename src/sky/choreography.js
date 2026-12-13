import { Vector3, MathUtils } from 'three/webgpu'

import { IGNITION } from './race.js'
// Keyframed in the moving race frame. The artist's local +Y is the nose.
export function starFlight(from, to, right, age, duration) {
  const drop = MathUtils.smoothstep(age, 0.14, IGNITION)
  const t = MathUtils.clamp((age - IGNITION) / (duration - IGNITION), 0, 1)
  const arc = Math.sin(t * Math.PI)
  const p = new Vector3().lerpVectors(from, to, t * t * (2 - t))
  p.addScaledVector(right, (0.16 + 1.52 * drop) * (1 - t) + 2.15 * arc)
  p.y = Math.max(0.7, p.y - (0.48 + 1.02 * drop) * (1 - t) + 2.85 * arc)
  return p
}
