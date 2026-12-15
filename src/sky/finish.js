import * as T from 'three/webgpu'
import { ROLL_SECONDS } from './race.js'

// Dolly toward the pilot only on the starting grid and the last approach.
// The narrow portrait view needs more space for both wing tips.
export function runwayCloseup(distance, length, aspect, orbit = 0) {
  const launch = 1 - T.MathUtils.smoothstep(distance, -6, 34)
  const arrival = T.MathUtils.smoothstep(distance - length, -68, -4)
  const wide = T.MathUtils.smoothstep(aspect, 0.64, 1.55)
  const amount = T.MathUtils.lerp(0.207, 0.29, wide)
  return amount * Math.max(launch * (1 - wide * T.MathUtils.smoothstep(orbit, 0.16, 1)), arrival)
}

// The race clock has stopped, but the last sparks and camera still move
// until the results card comes in. Never extend the plane's braking curve.
export function celebrationProgress(rollout, elapsed) {
  return rollout + elapsed / ROLL_SECONDS
}

// A last-second glide or close-up can end as the landing prompt appears.
// Keep the outgoing view relative to the plane while it flies on.
export function joinApproach(camera, plane) {
  const offset = camera.position.clone().sub(plane.position)
  const orientation = camera.quaternion.clone()
  const from = new T.Vector3()
  return (elapsed) => {
    const weight = 1 - T.MathUtils.smoothstep(elapsed, 0, 0.55)
    camera.position.lerp(from.copy(plane.position).add(offset), weight)
    camera.quaternion.slerp(orientation, weight)
    return weight > 0
  }
}

export function landingShot(style, distance, progress = 0) {
  const x = T.MathUtils.smoothstep(distance, -12, 35)
  const sign = style === 1 ? -1 : 1
  const tail = T.MathUtils.smoothstep(progress, 0.4, 1.32)
  const angle = [1.94, 1.58, 2.37][style] * x + 0.2 * tail
  return {
    side: sign * [8, 9.5, 10][style] * Math.sin(angle),
    along: -9.6 * Math.cos(angle),
    height: [2.05, 1.05, 3.2][style] + (1 - x) * 1.65
  }
}

// Golden-angle directions spread a burst over a sphere. Each spark slows
// in the air, then bends down with gravity. Seven samples leave a light trail.
const directions = Array.from({ length: 3 }, (_, style) =>
  Array.from({ length: 192 }, (_, i) => {
    const h = (2 * ((i % 48) + 0.5)) / 48 - 1
    const planar = Math.sqrt(1 - h * h)
    const angle = i * 2.399963 + style
    return {
      x: planar * Math.cos(angle),
      y: h,
      z: planar * Math.sin(angle),
      radius: 2.2 + 0.92 * Math.sin(i * 71)
    }
  })
)
export function sparkPose(i, progress, style, lag = 0, out = {}) {
  const burst = Math.floor(i / 48)
  const t = (progress - 0.125) * ROLL_SECONDS - burst * 0.39 - lag
  if (t < 0 || t > 1.3) return null
  const dir = directions[style][i]
  const radius = (1 - Math.exp(-t * 3.1)) * dir.radius
  const side = style === 1 ? -1 : 1
  out.x = side * (6 + dir.x * radius)
  out.y = 4.1 + (burst % 2) * 0.9 + dir.y * radius - 3.5 * t * t
  out.z = (burst === 0 ? 13 : burst === 1 ? 8 : burst === 2 ? 24 : 16) + dir.z * radius
  out.size = (0.075 + 0.053 * (0.5 + 0.5 * Math.sin(t * 31 + i))) * (1 - t / 1.3)
  return out.y > 0 ? out : null
}
export function fireworks(scene, style, camera) {
  // A single textured batch keeps all bursts and their tails in one draw.
  const image = document.createElement('canvas')
  image.width = image.height = 64
  const c = image.getContext('2d')
  const glow = c.createRadialGradient(32, 32, 1, 32, 32, 31)
  glow.addColorStop(0, '#fff')
  glow.addColorStop(0.18, '#ffffffed')
  glow.addColorStop(0.36, '#ffffff6b')
  glow.addColorStop(1, '#ffffff00')
  c.fillStyle = glow
  c.fillRect(0, 0, 64, 64)
  const sparks = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(image),
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false
    }),
    192 * 7
  )
  const palette = [0xff8626, 0x17baff, 0xff378b, 0xffbd17]
  const part = new T.Object3D(),
    tint = new T.Color(),
    scratch = {}
  sparks.setColorAt(0, tint)
  sparks.frustumCulled = false
  sparks.visible = false
  scene.add(sparks)
  return (progress, path, approach) => {
    sparks.visible = progress >= 0.125
    if (!sparks.visible) return
    // Place the spark fountains on the far shoulder of the runway.
    const at = 16 * approach
    sparks.position.copy(path.at(at, 0, -7))
    sparks.lookAt(path.at(at + 1, 0, -7))
    part.quaternion.copy(sparks.quaternion).invert().multiply(camera.quaternion)
    let k = 0
    for (let i = 0; i < 192; i++) {
      for (let n = 0; n < 7; n++) {
        const point = sparkPose(i, progress, style, n * 0.026, scratch)
        if (!point) continue
        part.position.set(point.x, point.y, point.z)
        part.scale.setScalar(point.size * (n === 0 ? 5.6 : 4.1 - n * 0.34))
        part.updateMatrix()
        sparks.setMatrixAt(k, part.matrix)
        sparks.setColorAt(
          k++,
          tint
            .set(n === 0 && i % 5 === 1 ? 0xfff8cd : palette[(Math.floor(i / 48) + style) % 4])
            .multiplyScalar(2.2 / (n + 1))
        )
      }
    }
    sparks.count = k
    sparks.instanceMatrix.needsUpdate = true
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true
  }
}
