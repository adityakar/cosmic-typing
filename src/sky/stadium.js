import * as T from 'three/webgpu'
import { positionLocal, positionGeometry, instanceIndex, float, uniform, vec3 } from 'three/tsl'
import { mesh } from './effects.js'
import { pilots } from './flight.js'

// One batch per material for the stands, spectators, glow sticks and tunnel.
export function stadium(scene, path, race) {
  const clock = uniform(0)
  const colors = [0xff35ca, 0x25eeff, 0xffb629, 0x9762ff]
  const helper = new T.Object3D()
  const ink = new T.Color()
  function batches(geometry, mat) {
    const matrices = [],
      tints = []
    return {
      add(p, w, h, l, color, turn = 0, roll = 0) {
        helper.position.copy(p)
        helper.scale.set(w, h, l)
        helper.rotation.set(0, turn, roll, 'YXZ')
        helper.updateMatrix()
        matrices.push(helper.matrix.clone())
        tints.push(color)
      },
      finish() {
        const obj = new T.InstancedMesh(geometry, mat, matrices.length)
        matrices.forEach((m, i) => {
          obj.setMatrixAt(i, m)
          obj.setColorAt(i, ink.set(tints[i]))
        })
        obj.computeBoundingSphere()
        scene.add(obj)
        return obj
      }
    }
  }
  const concrete = batches(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({ metalness: 0.38, roughness: 0.29 })
  )
  const neon = batches(new T.BoxGeometry(), new T.MeshBasicMaterial({ color: new T.Color(2, 2, 2) }))
  const fans = batches(new T.IcosahedronGeometry(0.5, 0), new T.MeshLambertMaterial())
  const wave = new T.MeshBasicNodeMaterial({ color: new T.Color(3, 3, 3) })
  wave.positionNode = positionLocal.add(
    vec3(
      clock.mul(5).add(float(instanceIndex).mul(1.31)).sin().mul(0.44).mul(positionGeometry.y.add(0.5)),
      0,
      0
    )
  )
  const sticks = batches(new T.BoxGeometry(), wave)
  const frame = (d) => Math.atan2(-path.tangent(d).x, -path.tangent(d).z)
  for (const d of [-23, 0, 23, 180, 204, 565, 589, 739, 885]) {
    const turn = frame(d)
    for (const side of [-1, 1]) {
      const anchor = path.at(d)
      const local = (x, y, z = 0) =>
        new T.Vector3(x * side, y, z).applyAxisAngle(new T.Vector3(0, 1, 0), turn).add(anchor)
      for (let tier = 0; tier < 3; tier++) {
        const x = 26 + tier * 3,
          y = tier * 6 - 7
        concrete.add(local(x, y, 0), 8, 2.4, 22, 0x211749, turn)
        neon.add(local(x - 4.1, y + 0.55), 0.36, 0.46, 22, colors[tier], turn)
        neon.add(local(x - 4.1, y - 0.45), 0.34, 0.15, 22, 0xffffff, turn)
        for (let row = 0; row < 3; row++) {
          concrete.add(local(x - 2 + row * 2, y + 1 + row * 0.6), 2.4, 0.8, 22, 0x453f87, turn)
          for (let j = 0; j < 20; j++) {
            const z = j * 1.07 - 10,
              face = y + 2.17 + row * 0.66 + 0.13 * Math.sin(j * 57)
            const col = colors[(j * 7 + tier + row) % 4]
            fans.add(
              local(x - 2 + row * 2, face, z),
              0.94,
              1.52,
              0.96,
              j % 3 ? 0x644d95 : 0xf8a577,
              turn
            )
            sticks.add(
              local(x - 2.77 + row * 2, face + 1.1, z + 0.32),
              0.25,
              1.35,
              0.25,
              col,
              turn,
              0.32 * side
            )
          }
        }
      }
      concrete.add(local(33, -3), 3, 32, 4, 0x242957, turn)
      neon.add(local(31.4, 10), 0.6, 13, 0.68, 0x31fffd, turn)
    }
  }
  const rings = batches(
    new T.TorusGeometry(1, 0.023, 6, 48),
    new T.MeshBasicMaterial({ color: new T.Color(1.8, 1.8, 1.8) })
  )
  for (let i = 0; i < 18; i++) {
    const d = 253 + i * 5
    rings.add(path.at(d), 12, 12, 12, colors[Math.floor(i / 3) % 4], frame(d))
  }
  const tube = new T.CatmullRomCurve3(Array.from({ length: 18 }, (_, i) => path.at(253 + i * 5)))
  mesh(
    scene,
    new T.TubeGeometry(tube, 48, 12.8, 24, false),
    new T.MeshStandardMaterial({ side: T.DoubleSide, color: 0x301454, metalness: 0.7, roughness: 0.32 })
  )
  for (let d = 0; d < 960; d += 6) {
    for (const side of [-1, 1])
      neon.add(path.at(d, side * 9, -4.5), 0.23, 0.2, 5.4, side < 0 ? 0xff5485 : 0x29eaff, frame(d))
  }
  concrete.finish()
  neon.finish()
  rings.finish()
  const crowd = fans.finish(),
    lights = sticks.finish()

  const screen = document.createElement('canvas')
  screen.width = 1024
  screen.height = 160
  const ctx = screen.getContext('2d')
  const map = new T.CanvasTexture(screen)
  map.generateMipmaps = false
  map.minFilter = T.LinearFilter
  map.colorSpace = T.SRGBColorSpace
  const board = new T.MeshBasicMaterial({ map })
  for (const d of [79, 364, 648, 838]) {
    const o = mesh(scene, new T.PlaneGeometry(20, 3.125), board)
    o.position.copy(path.at(d, 16, 7))
    o.lookAt(path.at(d - 27, 0, 4))
  }
  let last = ''
  function standings() {
    const order = [race, ...race.rivals]
      .sort(
        (a, b) => b.distance - a.distance || (a.finishTime ?? race.time) - (b.finishTime ?? race.time)
      )
      .map((p) => p.key)
    if (order.join() === last) return
    last = order.join()
    ctx.fillStyle = '#1c1347'
    ctx.fillRect(0, 0, 1024, 160)
    ctx.fillStyle = '#34ecff'
    ctx.fillRect(0, 0, 1024, 7)
    ctx.fillStyle = '#ff5cf5'
    ctx.fillRect(0, 153, 1024, 7)
    ctx.font = 'bold 55px Fredoka, sans-serif'
    order.forEach((key, i) => {
      ctx.fillStyle = key === race.pilot ? '#ffdb4b' : 'white'
      ctx.fillText(i + 1 + ' ' + pilots[key].name, 25 + i * 250, 99)
    })
    map.needsUpdate = true
  }
  standings()
  const sparks = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({ color: new T.Color(2.5, 2.5, 2.5) }),
    288
  )
  sparks.setColorAt(0, ink)
  sparks.frustumCulled = false
  scene.add(sparks)
  const centers = Array.from({ length: 4 }, () => new T.Vector3())
  let previous = -1,
    lastBoard = -1
  return (t, d, q) => {
    clock.value = t
    crowd.visible = lights.visible = q > 0
    if (Math.floor(race.time * 5) !== lastBoard) {
      standings()
      lastBoard = Math.floor(race.time * 5)
    }
    sparks.visible = t > 0 && race.lap === race.laps
    if (!sparks.visible) return
    helper.rotation.set(0, 0, 0)
    if (previous > t) previous = -1
    for (let j = 0; j < 4; j++) {
      const phase = t * 0.68 + j * 0.25
      const u = phase % 1
      if (previous < 0 || Math.floor(phase) !== Math.floor(previous * 0.68 + j * 0.25)) {
        centers[j].copy(path.at(d + 65 + j * 12, (j % 2 ? -1 : 1) * (21 + j * 4), 28 + j * 3))
      }
      const radius = 17 * (1 - (1 - u) ** 4)
      for (let i = 0; i < 72; i++) {
        const k = j * 72 + i,
          h = 1 - (i + 0.5) / 36,
          a = i * 2.39996,
          r = radius * Math.sqrt(1 - h * h)
        helper.position.set(r * Math.cos(a), h * radius - 10 * u * u, r * Math.sin(a)).add(centers[j])
        helper.scale.setScalar(0.56 * (1 - u) * Math.min(1, u * 9))
        helper.updateMatrix()
        sparks.setMatrixAt(k, helper.matrix)
        if (previous < 0) sparks.setColorAt(k, ink.set(i % 5 ? colors[j] : 0xffffff))
      }
    }
    if (previous < 0) sparks.instanceColor.needsUpdate = true
    previous = t
    sparks.instanceMatrix.needsUpdate = true
  }
}
