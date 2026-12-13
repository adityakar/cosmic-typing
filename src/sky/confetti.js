import * as T from 'three/webgpu'

// Deterministic paper trajectories so touchdown can be replayed at any speed.
// Local X is across the strip. The paint sits up to 0.04 above the tarmac.
export function ribbonPose(i, seconds) {
  const side = i % 2 ? 1 : -1
  const start = (i % 23) * 0.012
  const t = Math.max(0, seconds - start)
  const flight = 1.15 + 0.63 * (0.5 + 0.5 * Math.sin(i * 91))
  const u = Math.min(1, t / flight)
  const flat = u >= 1
  const lift = 4 * u * (1 - u)
  return {
    visible: seconds >= start,
    flat,
    height: flat ? 0.045 : Math.max(0.18, 0.25 + lift * (2.5 + 2.7 * (0.5 + 0.5 * Math.sin(23 * i)))),
    across: side * (5.6 - u * (5 + 4 * Math.sin(13 * i)) + 0.5 * lift * Math.sin(i + 11 * t)),
    along: Math.cos(i * 37) * 4.4 + 3 * u,
    turn: i + u * (9 + 3 * Math.cos(i))
  }
}

export function confetti(scene) {
  const batch = new T.InstancedMesh(
    new T.BoxGeometry(0.105, 0.008, 0.205),
    new T.MeshBasicMaterial(),
    210
  )
  const part = new T.Object3D()
  const palette = [0xffd21a, 0xff476c, 0x36f1fd, 0x91fe56, 0xf59dff, 0xffffff]
  for (let i = 0; i < batch.count; i++) batch.setColorAt(i, new T.Color(palette[i % palette.length]))
  batch.frustumCulled = false
  batch.visible = false
  scene.add(batch)
  return (progress, path, approachTime) => {
    batch.visible = progress >= 0.125
    if (!batch.visible) return
    const center = 16 + 16 * approachTime
    batch.position.copy(path.at(center, 0, -7))
    batch.lookAt(path.at(center + 1, 0, -7))
    for (let i = 0; i < batch.count; i++) {
      const p = ribbonPose(i, (progress - 0.125) * 2.4)
      part.position.set(p.across, p.height, p.along)
      part.rotation.set(p.flat ? 0 : p.turn, p.turn, p.flat ? 0 : p.turn * 0.7)
      part.scale.setScalar(p.visible ? 1 : 0)
      part.updateMatrix()
      batch.setMatrixAt(i, part.matrix)
    }
    batch.instanceMatrix.needsUpdate = true
  }
}
