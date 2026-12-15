import * as T from 'three/webgpu'
import { Fn, uniform, texture3D, uv, vec3, vec4, mix, positionWorld, cameraPosition } from 'three/tsl'
import { mesh } from './effects.js'

// Water spills over a rounded lip in overlapping ribbons. Stretch the shared
// cloud field along the fall so that the foam breaks into long strands.
export function cascades(scene, path, volume, night, land) {
  const clock = uniform(0)
  const curtains = []
  const material = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide
  })
  material.forceSinglePass = true
  material.outputNode = Fn(() => {
    const { x, y } = uv()
    const fall = y.oneMinus()
    const t = fall.add(0.06).sqrt().sub(clock.mul(0.36))
    const lace = texture3D(volume, vec3(x.mul(0.91), t.mul(0.36), clock.mul(0.041))).level(0).r
    const threads = texture3D(volume, vec3(x.mul(3.8), t.mul(0.64), lace.mul(0.2))).level(0).r
    const foam = lace.mul(0.6).add(threads.mul(0.48)).add(y.pow(13).mul(0.24)).add(fall.pow(4).mul(0.5))
    const edge = x.mul(x.oneMinus()).mul(19).clamp()
    const range = positionWorld.distance(cameraPosition)
    const mist = range.smoothstep(2, 14)
    const feather = y
      .smoothstep(0, 0.08)
      .mul(fall.smoothstep(0, 0.05))
      .mul(range.smoothstep(85, 145).oneMinus())
    const shade = night ? vec3(0.18, 0.06, 1.4) : vec3(0.015, 0.42, 0.68)
    const bright = night ? vec3(0.23, 1.2, 1.9) : vec3(0.94, 1.13, 1.18)
    return vec4(
      mix(shade, bright, foam.smoothstep(0.33, 0.79)),
      edge.mul(feather).mul(foam.smoothstep(0.25, 0.65)).mul(mist.mul(0.71).add(0.07))
    )
  })()
  const froth = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide })
  froth.forceSinglePass = true
  froth.outputNode = Fn(() => {
    const r = uv().sub(0.5).length().mul(2)
    const spray = texture3D(volume, positionWorld.mul(0.22).add(vec3(0, clock.mul(0.13), 0))).level(0).r
    const pulse = r.mul(36).add(spray.mul(9)).sub(clock.mul(7)).sin().mul(0.22).add(0.55)
    return vec4(
      vec3(0.71, 1, 1),
      pulse
        .mul(r.smoothstep(0.25, 1).oneMinus())
        .mul(positionWorld.distance(cameraPosition).smoothstep(75, 109).oneMinus())
    )
  })()
  const haze = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide })
  haze.forceSinglePass = true
  haze.outputNode = Fn(() => {
    const puff = texture3D(
      volume,
      positionWorld.mul(0.07).sub(vec3(clock.mul(0.05), clock.mul(0.12), 0))
    ).level(0).r
    return vec4(
      vec3(0.87, 1, 1),
      uv()
        .sub(0.5)
        .length()
        .mul(2)
        .oneMinus()
        .max(0)
        .mul(puff)
        .mul(1.45)
        .mul(positionWorld.distance(cameraPosition).smoothstep(65, 95).oneMinus())
    )
  })()
  function add(d, offset, top, width, portal = false) {
    const group = new T.Group()
    scene.add(group)
    const sheet = new T.PlaneGeometry(1, 1, 32, 22)
    const pos = sheet.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        drop = 0.5 - pos.getY(i)
      const groove = Math.sin(31 * x + d) + 0.47 * Math.sin(86 * x + d)
      pos.setXYZ(
        i,
        x * width * (1 + drop * 0.24),
        top * (1 - drop) + 0.13 * groove,
        (1 - Math.exp(-drop * 14)) * 1.55 + drop * drop * 1.7 + groove * (0.19 + drop * 0.48)
      )
    }
    const curtain = mesh(group, sheet, material)
    const pool = mesh(group, new T.PlaneGeometry(width * 2, 12), froth, 0, 0.09, 3.2)
    pool.rotation.x = -Math.PI / 2
    const mist = mesh(group, new T.PlaneGeometry(width * 1.8, 8), haze, 0, 1.2, 3.7)
    let lip, rainbow
    if (portal) {
      // Reuse the textured island already resident for this course.
      lip = land.clone()
      lip.scale.set(width * 1.6, 11, 19)
      lip.position.set(0, top - 1.2, -7.5)
      group.add(lip)
      const arc = new T.RingGeometry(width * 0.45, width * 0.55, 64, 8, 0, Math.PI)
      const colors = []
      const tint = new T.Color()
      for (let j = 0; j < arc.attributes.uv.count; j++) {
        const v = arc.attributes.position
        tint.setHSL((0.55 - Math.hypot(v.getX(j), v.getY(j)) / width) * 7.4, 1, 0.72)
        const radius = Math.hypot(v.getX(j), v.getY(j))
        tint.multiplyScalar(
          Math.max(0, Math.sin(Math.PI * (radius / width - 0.45) * 10)) * Math.max(0, v.getY(j) / radius)
        )
        colors.push(tint.r, tint.g, tint.b)
      }
      arc.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      rainbow = mesh(
        group,
        arc,
        new T.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.35,
          forceSinglePass: true,
          side: T.DoubleSide,
          depthWrite: false,
          blending: T.AdditiveBlending
        }),
        0,
        top - 18,
        5
      )
    }
    function place(distance) {
      group.position.copy(path.at(distance, offset)).setY(0)
      const front = portal ? path.at(distance - 4, offset) : path.at(distance)
      group.lookAt(front.setY(0))
      if (portal) {
        // Both source islands are centred and under one unit tall. Allow
        // for the camera and the high lane along the entire rising bank.
        let crest = path.at(distance).y
        for (let ahead = 2; ahead <= 18; ahead += 2) crest = Math.max(crest, path.at(distance + ahead).y)
        const height = crest + 16
        curtain.scale.y = height / top
        lip.position.y = height - 1.2
        rainbow.position.y = path.at(distance).y - 5
      }
    }
    place(d)
    // The initial environment cube sees the crossing once. The normal
    // distance and lesson visibility rules apply from the first race frame.
    group.visible = portal
    const entry = { group, mist, portal, place }
    curtains.push(entry)
    return entry
  }
  return {
    add,
    draw(t, eye, q) {
      clock.value = t
      for (const { group, mist, portal, hidden } of curtains) {
        if (hidden) {
          group.visible = false
          continue
        }
        const range = group.position.distanceToSquared(eye)
        group.visible = range < (portal || q ? 32400 : 12100)
        if (!group.visible) continue
        mist.visible = range < 10000
        if (mist.visible) mist.lookAt(eye.x, 1.2, eye.z)
      }
    }
  }
}
