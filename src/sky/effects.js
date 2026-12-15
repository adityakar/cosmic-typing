import * as T from 'three/webgpu'

const tau = Math.PI * 2
const basic = (color) => new T.MeshBasicMaterial({ color })
const lacquer = (color) => new T.MeshStandardMaterial({ color, metalness: 0.37, roughness: 0.27 })

export function mesh(parent, shape, material, x = 0, y = 0, z = 0) {
  const obj = new T.Mesh(shape, material)
  obj.position.set(x, y, z)
  parent.add(obj)
  return obj
}

// Gold hoops use separate raised bands and luminous insets, so they still
// catch the light when the camera passes through at a shallow angle.
export function hoop() {
  const group = new T.Group()
  const gold = lacquer(0xffac0b)
  gold.emissive.set(0x8f3600)
  const light = basic(0xfffee0)
  const rim = basic(0xffdd44)
  mesh(group, new T.TorusGeometry(1, 0.061, 16, 100), gold)
  mesh(group, new T.TorusGeometry(0.948, 0.013, 8, 96), light, 0, 0, 0.034)
  mesh(group, new T.TorusGeometry(1.052, 0.013, 8, 96), rim, 0, 0, 0.034)
  for (let i = 0; i < 8; i++) {
    const angle = (i * tau) / 8
    const stripe = mesh(group, new T.TorusGeometry(1, 0.064, 12, 6, 0.09), light)
    stripe.rotation.z = angle - 0.045
    const gem = mesh(group, new T.OctahedronGeometry(0.11), rim, Math.cos(angle), Math.sin(angle), 0.095)
    gem.rotation.z = angle
    gem.scale.set(1.3, 0.8, 0.75)
  }
  return group
}

export function star() {
  const shape = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10
    const r = i % 2 ? 0.52 : 1
    const x = Math.sin(a) * r,
      y = Math.cos(a) * r
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  const geo = new T.ExtrudeGeometry(shape, {
    depth: 0.15,
    bevelSegments: 4,
    bevelSize: 0.09,
    bevelThickness: 0.12
  })
  geo.center()
  const material = lacquer(0xffbc00)
  material.emissive.set(0xc35100)
  return new T.Mesh(geo, material)
}

export function balloon() {
  const group = new T.Group()
  const fabric = [lacquer(0xf64b2c), lacquer(0xffdf93)]
  for (let i = 0; i < 12; i++) {
    const panel = mesh(group, new T.SphereGeometry(1, 5, 24, (i * tau) / 12, tau / 12), fabric[i % 2])
    panel.scale.y = 1.2
    const pos = panel.geometry.attributes.position
    for (let j = 0; j < pos.count; j++) {
      const s = (1 + 0.21 * pos.getY(j)) * (1 + 0.04 * Math.sin(((j % 6) * Math.PI) / 5))
      pos.setXYZ(j, pos.getX(j) * s, pos.getY(j), pos.getZ(j) * s)
    }
    panel.geometry.computeVertexNormals()
  }
  const wood = lacquer(0x9d4a19)
  mesh(group, new T.CylinderGeometry(0.24, 0.18, 0.32, 12), wood, 0, -1.65)
  mesh(group, new T.CylinderGeometry(0.28, 0.2, 0.16, 12), fabric[0], 0, -1.16)
  for (const x of [-0.18, 0.18]) mesh(group, new T.CylinderGeometry(0.014, 0.014, 0.4), wood, x, -1.35)
  return group
}

// History of each wing tip, advected back along the flight path.
export function trail(scene, side, wing, style) {
  const count = 34
  const points = Array.from({ length: count }, () => new T.Vector3())
  const geo = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(count * 6), 3)
  const colors = new T.BufferAttribute(new Float32Array(count * 8), 4)
  const index = []
  for (let i = 0; i < count - 1; i++) {
    const n = 2 * i
    index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3)
  }
  geo.setIndex(index)
  geo.setAttribute('position', position)
  geo.setAttribute('color', colors)
  const ribbon = mesh(
    scene,
    geo,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true
    })
  )
  ribbon.frustumCulled = false
  ribbon.visible = false
  let length = 0,
    sampleAge = 0
  const color = new T.Color()
  return (plane, dt, power, lit, time) => {
    sampleAge += dt
    if (sampleAge >= 1 / 60 || !length) {
      sampleAge %= 1 / 60
      length = Math.min(count, length + 1)
      points.unshift(points.pop())
    }
    plane.updateMatrixWorld()
    points[0].set(wing[0], wing[1], side * wing[2]).applyMatrix4(plane.matrixWorld)
    for (let i = 0; i < length; i++) {
      const p = points[i],
        t = i / count
      if (i > 0 && p.distanceToSquared(points[i - 1]) > 64) p.copy(points[i - 1])
      const width = (0.015 + t * 0.09) * (lit ? 2 : 1)
      if (style?.hue != null)
        color.setHSL(
          (style.hue + t * 0.09 + 0.024 * Math.sin(time * 5 + i * 0.4)) % 1,
          1,
          lit ? 0.63 : 0.74
        )
      else if (lit) color.setHSL((time * 0.45 + t * 0.7 + side * 0.07) % 1, 1, 0.62)
      else color.setRGB(0.72, 0.96, 1)
      for (let k = 0; k < 2; k++) {
        position.setXYZ(i * 2 + k, p.x + (k ? width : -width), p.y, p.z)
        colors.setXYZW(i * 2 + k, color.r, color.g, color.b, (1 - t) ** 2 * (lit ? 1 : 0.6))
      }
    }
    ribbon.visible = length > 1
    geo.setDrawRange(0, (length - 1) * 6)
    position.needsUpdate = colors.needsUpdate = true
  }
}

export function particles(scene) {
  const count = 240
  const shard = new T.OctahedronGeometry(1)
  const burst = new T.InstancedMesh(shard, basic(0xffffff), count)
  burst.frustumCulled = false
  scene.add(burst)
  const body = new T.Object3D()
  const color = new T.Color()
  burst.setColorAt(0, color)
  const sparks = Array.from({ length: count }, () => ({
    angle: Math.random() * tau,
    speed: 1 + Math.random() * 5,
    life: 0.6 + Math.random() * 0.85
  }))
  return (age, celebrate) => {
    burst.visible = age < 1.45
    if (!burst.visible) return
    burst.count = celebrate ? count : 85
    sparks.forEach(({ angle, speed, life }, i) => {
      if (i >= burst.count) return
      const r = 0.8 + age * speed
      body.position.set(
        Math.cos(angle) * r,
        Math.sin(angle) * r - 0.6 - age * age,
        -7.5 + age * speed * 0.6
      )
      const s = Math.max(0, 1 - age / life) * (0.02 + speed * 0.009)
      body.scale.set(s, 2 * s, s)
      body.rotation.set(angle + age * 5, angle, age * 8)
      body.updateMatrix()
      burst.setMatrixAt(i, body.matrix)
      burst.setColorAt(i, color.setHSL(celebrate ? i / count : 0.08 + (i % 5) * 0.023, 1, 0.6))
    })
    burst.instanceMatrix.needsUpdate = true
    burst.instanceColor.needsUpdate = true
  }
}

export function slipstream(scene) {
  const n = 150
  const data = new T.BufferAttribute(new Float32Array(n * 6), 3)
  const lines = new T.BufferGeometry().setAttribute('position', data)
  const material = new T.LineBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })
  const wind = new T.LineSegments(lines, material)
  wind.frustumCulled = false
  scene.add(wind)
  const paths = Array.from({ length: n }, () => {
    const angle = Math.random() * tau
    const r = 2 + Math.random() * 8
    return [Math.cos(angle) * r, Math.sin(angle) * r, Math.random() * 18]
  })
  return (distance, speed, aspect) => {
    material.opacity = 0.18 * speed
    wind.visible = speed > 0.08
    if (!wind.visible) return
    for (let i = 0; i < n; i++) {
      const [x, y, start] = paths[i]
      const z = ((distance * 1.5 + start) % 18) - 18
      data.setXYZ(i * 2, x * aspect, y, z)
      data.setXYZ(i * 2 + 1, x * aspect, y, z - 0.4 - speed * 0.95)
    }
    data.needsUpdate = true
  }
}

// A gust propagates through the pack as three concentric pressure fronts.
export function gust(scene) {
  const base = new T.TorusGeometry(1, 0.028, 8, 64)
  const fronts = Array.from({ length: 3 }, () =>
    mesh(
      scene,
      base,
      new T.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide
      })
    )
  )
  const crystals = new T.InstancedMesh(
    new T.OctahedronGeometry(0.34),
    new T.MeshStandardMaterial({ color: 0x96faff, emissive: 0x117ea9, flatShading: true }),
    48
  )
  crystals.frustumCulled = false
  scene.add(crystals)
  const bit = new T.Object3D()
  return (age, kind, d, path) => {
    crystals.visible = kind === 'ice' && age >= 0 && age < 1.6
    if (crystals.visible) {
      const t = age / 1.6
      const center = path.at(d + t * 23)
      const radius = 1 + Math.sin(t * 2.8) * 5
      for (let i = 0; i < 48; i++) {
        const theta = age * 6 + i * 2.41
        bit.position.copy(center)
        bit.position.x += Math.cos(theta) * radius
        bit.position.z += Math.sin(theta) * radius
        bit.position.y += (i / 48 - 0.5) * 9 * t + 2
        bit.rotation.set(theta, t * 3, theta * 0.7)
        bit.scale.setScalar(Math.sin(t * Math.PI))
        bit.scale.y *= 2.8
        bit.updateMatrix()
        crystals.setMatrixAt(i, bit.matrix)
      }
      crystals.instanceMatrix.needsUpdate = true
    }
    fronts.forEach((o, i) => {
      const t = (age - i * 0.125) * 0.95
      o.visible = t >= 0 && t < 1
      if (!o.visible) return
      const s = d + t * 39
      o.material.color.set(kind === 'ice' ? 0xaaffff : 0xffc4ff)
      o.material.opacity = (1 - t) ** 1.25
      o.position.copy(path.at(s))
      o.lookAt(path.at(s + 1))
      o.scale.setScalar(0.5 + 7 * Math.sin(t * 1.8))
    })
  }
}
