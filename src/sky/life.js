import * as T from 'three/webgpu'
import { mesh } from './effects.js'

// Keep flight paths clear. All silhouettes outside the course share geometry.
export function life(scene, path, id, box, trunk) {
  const flock = new T.Group()
  const birds = []
  const mills = []
  const boats = []
  const tau = Math.PI * 2
  const white = new T.MeshStandardMaterial({ color: 0xfff5df })
  const paint = new T.MeshStandardMaterial({ color: 0xf64622 })
  const blade = new T.BoxGeometry(1.25, 5.1, 0.26).translate(0, 3.7, 0)
  const cap = new T.ConeGeometry(3.4, 4.2, 8)
  const hub = new T.SphereGeometry(0.95, 12, 8)
  if (id === 0) {
    for (const d of [127, 510, 818]) {
      const side = d === 510 ? -1 : 1
      const p = path.at(d, side * 20, 19)
      trunk.add(p, 2.6, 9, 2.6, 0xfff0cd)
      mesh(scene, cap, paint, p.x, p.y + 6, p.z)
      const rotor = new T.Group()
      const dir = path.tangent(d)
      rotor.position.copy(p).addScaledVector(dir, -3.3)
      rotor.position.y += 2.5
      rotor.rotation.order = 'YXZ'
      rotor.rotation.y = Math.atan2(-dir.x, -dir.z)
      mesh(rotor, hub, paint)
      for (let i = 0; i < 4; i++) mesh(rotor, blade, white).rotation.z = (tau * i) / 4
      scene.add(rotor)
      mills.push(rotor)
    }
  }
  if (id < 2) {
    const wing = new T.BufferGeometry()
    wing.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [
          0, 0, 0.22, 0.82, 0.12, -0.15, 0, 0, -0.24, 0.82, 0.12, -0.15, 1.52, -0.03, 0.26, 0.63, 0.1,
          0.13, 0, 0, 0.22, 0.82, 0.12, -0.15, 0.63, 0.1, 0.13
        ],
        3
      )
    )
    const wings = new T.MeshBasicMaterial({ color: id ? 0x6e3851 : 0xfffdf9, side: T.DoubleSide })
    for (let i = 0; i < 7; i++) {
      const bird = new T.Group()
      for (const sign of [-1, 1]) mesh(bird, wing, wings).scale.x = sign
      bird.position.set((i % 2 ? 1 : -1) * Math.ceil(i / 2) * 3, i % 3, Math.ceil(i / 2) * 3.4)
      birds.push(bird)
      flock.add(bird)
    }
    scene.add(flock)
    const hull = new T.CylinderGeometry(1.1, 0.7, 1, 8)
    const sail = new T.ConeGeometry(1.9, 6, 3)
    for (const d of [352, 375, 429]) {
      const boat = new T.Group()
      const side = d === 375 ? -1 : 1
      boat.position.copy(path.at(d, side * 13)).setY(0)
      mesh(boat, hull, paint).scale.z = 2.3
      mesh(boat, sail, white, 0, 3.3).scale.x = 0.12
      boat.rotation.order = 'YXZ'
      boat.rotation.y = d
      boats.push(boat)
      scene.add(boat)
    }
  }
  // A handful of warm cabin windows in the coldest part of the route.
  if (id === 2) {
    for (const d of [130, 334, 457, 644, 819]) {
      for (let k = 0; k < 4; k++) {
        const point = path.at(d + k * 6, 20 + (k % 2) * 2).setY(1.8)
        box.add(point, 4.5, 4, 4.5, 0x60283c)
        box.add(point.clone().setY(4.4), 5.1, 1.6, 5.1, 0xf0fcff)
        for (let n = 0; n < 4; n++) {
          const a = (n * tau) / 4
          box.add(
            point.clone().add(new T.Vector3(Math.cos(a) * 2.22, 0.3, Math.sin(a) * 2.22)),
            1.44,
            1.48,
            1.44,
            0xffaa27
          )
        }
      }
    }
  }
  let snow
  if (id === 2) {
    snow = new T.InstancedMesh(
      new T.OctahedronGeometry(0.053),
      new T.MeshBasicMaterial({ color: 0xffffff }),
      550
    )
    const m = new T.Matrix4()
    for (let n = 0; n < snow.count; n++)
      snow.setMatrixAt(
        n,
        m.makeTranslation(Math.sin(n * 191) * 29, Math.sin(n * 174) * 24, Math.cos(n * 399) * 29)
      )
    scene.add(snow)
  }
  const heading = new T.Vector3()
  return (time, eye, quality) => {
    for (const mill of mills) {
      mill.visible = eye.distanceToSquared(mill.position) < 40000
      mill.rotation.z = time * 1.2
    }
    for (const boat of boats) {
      boat.visible = eye.distanceToSquared(boat.position) < 22500
      boat.position.y = 0.18 + 0.15 * Math.sin(time * 2 + boat.rotation.y)
      boat.rotation.z = 0.08 * Math.sin(time * 1.6 + boat.rotation.y)
    }
    if (snow) {
      snow.visible = quality > 0
      snow.position.set(eye.x, eye.y - 4 * Math.sin(time * 0.23), eye.z)
      snow.rotation.y = time * 0.024
    }
    if (!birds.length) return
    const phase = time * 7 + 93
    flock.position.copy(path.at(phase, 14 * Math.cos(time * 0.2), 11))
    flock.visible = quality > 0 && flock.position.distanceToSquared(eye) < 30000
    if (!flock.visible) return
    heading.copy(path.tangent(phase))
    flock.rotation.y = Math.atan2(-heading.x, -heading.z)
    birds.forEach((b, i) => {
      const flap = 0.18 + 0.38 * Math.sin(time * 5 + i * 0.98)
      b.children[0].rotation.z = -flap
      b.children[1].rotation.z = flap
    })
  }
}
