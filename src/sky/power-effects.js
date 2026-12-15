import { thrusters } from './thrusters.js'
import { IGNITION } from './race.js'
import { starFlight } from './choreography.js'
import { If, texture3D } from 'three/tsl'
import {
  Fn,
  vec2,
  vec3,
  vec4,
  float,
  uniform,
  attribute,
  uv,
  mix,
  select,
  normalLocal,
  normalViewGeometry,
  positionViewDirection,
  positionGeometry,
  cameraProjectionMatrix,
  cameraViewMatrix,
  fwidth,
  smoothstep,
  max
} from 'three/tsl'
import * as T from 'three/webgpu'
import { mesh, star } from './effects.js'

const tau = Math.PI * 2
const clamp = (v) => Math.min(1, Math.max(0, v))
const flat = (color) => new T.MeshBasicMaterial({ color, toneMapped: false })
const colors = {
  cyclone: 0xef62ff,
  rocket: 0xff752f,
  absorb: 0x49efff,
  decoy: 0xffcb27
}

// Keep the center of the shell clear. Its cells illuminate as a wave sweeps
// from nose to tail, then light up together when it absorbs a hit.
function canopy(plane) {
  const uniforms = { clock: uniform(0), contact: uniform(0) }
  const glass = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false })
  glass.outputNode = Fn(() => {
    const rim = normalViewGeometry.dot(positionViewDirection).clamp().oneMinus().pow(1.7)
    const sweep = normalLocal.x.mul(6).add(uniforms.clock.mul(3)).cos().mul(0.5).add(0.5).pow(10)
    const p = normalLocal.zy.mul(5.6)
    const size = vec2(1, 1.73205)
    const a = p.div(size).fract().sub(0.5).mul(size),
      b = p.div(size).add(0.5).fract().sub(0.5).mul(size)
    const q = select(a.dot(a).lessThan(b.dot(b)), a, b).abs()
    const edge = max(q.dot(vec2(0.5, 0.866025)), q.x)
    const grid = smoothstep(float(0.46).sub(fwidth(edge)), 0.49, edge)
    const alpha = rim
      .mul(0.66)
      .add(0.12)
      .add(grid.mul(sweep.mul(0.42).add(0.19)))
      .add(sweep.mul(0.13))
      .add(uniforms.contact.mul(0.33))
    const blue = mix(vec3(0.01, 0.47, 1), vec3(0.15, 1, 0.95), sweep)
    const lit = blue.add(
      vec3(0.55, 0.86, 1).mul(rim.smoothstep(0.36, 0.95).add(grid.mul(0.31)).add(uniforms.contact))
    )
    return vec4(lit.pow(2.2), alpha.min(0.96))
  })()
  const bubble = mesh(plane, new T.SphereGeometry(0.745, 48, 32), glass)
  bubble.visible = false
  return (racer, clock, flash) => {
    bubble.visible = !!(racer.shield || flash > 0)
    if (!bubble.visible) return
    uniforms.clock.value = clock
    uniforms.contact.value = flash
    bubble.scale.set(0.9, 0.62, 1).multiplyScalar(1 + flash * 0.12)
  }
}

// One bounded buffer per scene. GPU-facing quads draw soft smoke, sparks,
// and four-point glints, including on devices with small GL point-size limits.
function motes(scene, volume) {
  const count = 1060
  const geo = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1))
  const centers = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3)
  const styles = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3)
  const colors = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3)
  geo.setAttribute('centerPos', centers)
  geo.setAttribute('style', styles)
  geo.setAttribute('tint', colors)

  const material = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false })
  const style = attribute('style', 'vec3')
  material.vertexNode = Fn(() => {
    const pos = cameraViewMatrix.mul(vec4(attribute('centerPos', 'vec3'), 1))
    return cameraProjectionMatrix.mul(pos.add(vec4(positionGeometry.xy.mul(style.x), 0, 0)))
  })()
  material.outputNode = Fn(() => {
    const q = uv().mul(2).sub(1).abs()
    const r = q.length()
    const sparkle = q.x.mul(q.y).add(r.mul(0.1)).smoothstep(0.05, 0.14).oneMinus()
    const glow = r.smoothstep(0, 1).oneMinus()
    const strength = select(
      style.z.lessThan(0.5),
      glow,
      select(style.z.lessThan(1.5), glow.mul(glow), sparkle)
    )

    const rgba = vec4(0).toVar()
    If(style.z.greaterThan(2.5), () => {
      const xy = uv().mul(2).sub(1)
      const depth = float(1).sub(xy.dot(xy)).max(0).sqrt()
      const density = float(0).toVar()
      const seed = attribute('centerPos', 'vec3').mul(0.046)
      // Integrate five slices of turbulent density through each expanding puff.
      for (let slice = -2; slice <= 2; slice++) {
        const z = depth.mul(slice * 0.4)
        const p = vec3(xy, z)
        const noise = texture3D(volume, seed.add(p.mul(0.32))).level(0).r
        density.addAssign(p.dot(p).oneMinus().max(0).mul(noise.smoothstep(0.14, 0.88)))
      }
      rgba.assign(
        vec4(
          attribute('tint', 'vec3').mul(xy.y.mul(0.23).add(0.87)),
          density.mul(depth).mul(-0.42).exp().oneMinus().mul(style.y)
        )
      )
    }).Else(() => {
      rgba.assign(
        vec4(mix(attribute('tint', 'vec3'), vec3(1), glow.mul(glow).mul(0.55)), strength.mul(style.y))
      )
    })
    return rgba
  })()
  const pool = mesh(scene, geo, material)
  pool.frustumCulled = false
  let n = 0
  const color = new T.Color()
  return {
    add(p, size, tint, opacity = 1, type = 1) {
      if (n >= count || opacity <= 0) return
      centers.setXYZ(n, p.x, p.y, p.z)
      color.set(tint)
      colors.setXYZ(n, color.r, color.g, color.b)
      styles.setXYZ(n, size, opacity, type)
      n++
    },
    flush() {
      pool.visible = n > 0
      if (!n) return
      geo.instanceCount = n
      for (const data of [centers, styles, colors]) data.addUpdateRange(0, n * 3)
      centers.needsUpdate = styles.needsUpdate = colors.needsUpdate = true
      n = 0
    }
  }
}

function firework(scene) {
  const sprite = new T.Group()

  const red = new T.MeshStandardMaterial({ color: 0xff1536, emissive: 0x5a1117, roughness: 0.26 })
  const body = mesh(sprite, new T.SphereGeometry(0.42, 20, 16), flat(0xfff8cf))
  body.scale.y = 1.7
  const cap = mesh(sprite, new T.SphereGeometry(0.43, 20, 12, 0, tau, 0, Math.PI / 2), red, 0, 0.17)
  cap.scale.y = 1.58
  for (const side of [-1, 1]) {
    const fin = mesh(sprite, new T.SphereGeometry(0.21, 12, 8), red, side * 0.44, -0.4)
    fin.scale.y = 2.2
    fin.rotation.z = side * 0.61
  }
  const gem = star()
  gem.scale.set(0.29, 0.29, 0.32)
  gem.position.set(0, -0.1, 0.41)
  sprite.add(gem)
  const flare = mesh(sprite, new T.ConeGeometry(0.23, 0.86, 14), flat(0xff8b00), 0, -0.91)
  flare.rotation.z = Math.PI
  const core = mesh(sprite, new T.ConeGeometry(0.125, 0.61, 12), flat(0xffff88), 0, -0.82, 0.12)
  core.rotation.z = Math.PI
  const exhaust = new T.Group()
  exhaust.position.y = -0.49
  exhaust.add(flare, core)
  flare.position.y = -0.47
  core.position.y = -0.37
  sprite.add(exhaust)
  sprite.userData.exhaust = exhaust
  scene.add(sprite)
  sprite.visible = false
  return sprite
}

const smooth = (t) => T.MathUtils.smoothstep(t, 0, 1)
function hatch(plane) {
  const pair = new T.Group()
  for (const sign of [-1, 1]) {
    const hinge = new T.Group()
    hinge.position.set(0.03, -0.157, 0.098 * sign)
    hinge.userData.sign = sign
    mesh(
      hinge,
      new T.BoxGeometry(0.42, 0.025, 0.101),
      new T.MeshStandardMaterial({ color: 0xd69530, roughness: 0.25, metalness: 0.45 }),
      0,
      0,
      -sign * 0.05
    )
    pair.add(hinge)
  }
  pair.visible = false
  plane.add(pair)
  return pair
}
export function powerEffects(scene, camera, race, plane, others, motion, volume) {
  const puffs = motes(scene, volume)
  const bodies = [plane, ...others.map((r) => r.obj)]
  const units = race.racers.map((r, i) => ({
    state: r,
    obj: bodies[i],
    hatch: hatch(bodies[i]),
    cover: canopy(bodies[i]),
    jets: thrusters(bodies[i], volume),
    spark: firework(scene),
    flash: -10,
    flare: -10,
    hit: -10,
    color: colors.rocket,
    shot: null,
    soot: [],
    trail: [],
    smoke: [[], []]
  }))
  const byKey = (key) => units.find((u) => u.state.key === key)
  const v = new T.Vector3()
  let now = 0,
    crankAt = -5
  function react(name, data) {
    if (name === 'starter' && data >= 4) crankAt = now
    if (!['impact', 'absorb', 'decoy'].includes(name)) return
    const u = byKey(data.target)
    u.damage = name === 'impact'
    u.hit = now
    u.color = colors[name] ?? colors[data.kind]
    if (name === 'absorb') u.flash = now
    if (name === 'decoy') u.flare = now
  }
  function plume(u) {
    const { obj, state } = u
    const shielded = state.shield > 0
    u.jets(state.boost, motion ? now : 0, shielded)
    if (!obj.visible || !motion) return
    obj.updateMatrixWorld()
    for (let k = 0; k < 2; k++) {
      const line = u.smoke[k]
      if (state.boost) {
        v.set(-0.87, -0.065, (k ? 1 : -1) * 0.23).applyMatrix4(obj.matrixWorld)
        puffs.add(v, 1.76, shielded ? 0x15e8ff : 0xff7005, 0.64)
        illuminate(v, 6 + 2 * Math.sin(now * 38), shielded ? 0x43deff : 0xff8b20)
        for (let i = 0; i < 9; i++) {
          const t = (i * 0.381 + now * 1.74) % 1
          const phase = i * 13 + k * 4 + t * 5
          v.set(
            -0.48 - t * 0.99,
            -0.065 + Math.sin(phase) * t * 0.14,
            (k ? 1 : -1) * 0.23 + Math.cos(phase) * t * 0.12
          ).applyMatrix4(obj.matrixWorld)
          puffs.add(
            v,
            0.09 + 0.065 * (1 - t),
            shielded ? 0x86faff : i % 3 ? 0xffbc46 : 0xff7126,
            1 - t,
            0
          )
        }
        v.set(-1.07, -0.065, (k ? 1 : -1) * 0.25).applyMatrix4(obj.matrixWorld)
        if (!line.length || now - line[0].born > 0.016)
          line.unshift({ born: now, p: v.clone(), phase: now * 23 + k })
      }
      while (line.length && now - line.at(-1).born > 0.47) line.pop()
      line.forEach(({ born, p, phase }) => {
        const age = (now - born) / 0.47
        v.copy(p)
        v.y += age * (0.33 + 0.19 * Math.sin(phase))
        v.x += age * 0.35 * Math.cos(phase)
        puffs.add(
          v,
          0.53 + age * 1.78,
          age < 0.09 ? (shielded ? 0x72ffff : 0xffd650) : 0xe3edf5,
          (1 - age) ** 1.7 * 0.52,
          3
        )
      })
    }
  }
  const up = new T.Vector3(0, 1, 0)
  const light = new T.PointLight(0xff8b24, 0, 11, 1.55)
  scene.add(light)
  function illuminate(p, strength, color = 0xff8c26) {
    if (strength <= light.intensity) return
    light.position.copy(p)
    light.color.setHex(color)
    light.intensity = strength
  }
  function launch(u, shots = race.shots) {
    const shot = shots.find((s) => s.target === u.state.key)
    const rocket = u.spark
    rocket.visible = !!shot
    if (shot) {
      const age = shot.duration - shot.left
      const source = byKey(shot.source)
      const right = new T.Vector3(0, 0, u.state.lane < 0 ? -1 : 1).applyQuaternion(source.obj.quaternion)
      const sample = (t) => starFlight(source.obj.position, u.obj.position, right, t, shot.duration)
      source.hatch.visible = motion && age < 1.23
      if (source.hatch.visible) {
        const angle = smooth(age / 0.32) * (1 - smooth((age - 0.89) / 0.34))
        for (const door of source.hatch.children) door.rotation.x = door.userData.sign * angle * 1.35
      }
      const burning = age >= IGNITION
      const local = sample(age)
      const forward = new T.Vector3(1, 0, 0).applyQuaternion(source.obj.quaternion)
      const tangent = sample(age + 0.012)
        .sub(sample(age - 0.012))
        .normalize()
      const turn = smooth((age - IGNITION + 0.12) / 0.28)
      const dir = forward.lerp(tangent, turn).normalize()
      const size = Math.min(1, camera.aspect * 1.4) * (0.53 + 0.37 * turn)
      rocket.scale.setScalar(size)
      rocket.position.copy(local)
      rocket.quaternion.setFromUnitVectors(up, dir)
      rocket.visible = age > 0.11
      rocket.userData.exhaust.visible = burning
      if (!motion) {
        rocket.position.copy(u.obj.position).y += 2
        rocket.quaternion.copy(camera.quaternion)
        return
      }
      if (!u.shot || u.shot.source !== shot.source || u.shot.left < shot.left) {
        u.shot = shot
        u.trail.length = 0
      }
      if (burning) {
        const flame = rocket.userData.exhaust
        flame.scale.y = 1.25 + 0.2 * Math.sin(now * 68)
        const tail = local.clone().addScaledVector(dir, -size * 1.03)
        const flash = clamp(1 - (age - IGNITION) * 4)
        illuminate(tail, 18 + 42 * flash)
        puffs.add(tail, 2.6 + flash * 2, 0xff8b23, 0.9)
        if (!u.trail.length || now - u.trail[0].born > 0.009) u.trail.unshift({ p: tail, born: now })
      }
    }
    if (!shot) u.shot = null
    while (u.trail.length && now - u.trail.at(-1).born > 0.99) u.trail.pop()
    for (const { born, p } of u.trail) {
      const t = now - born
      const heat = Math.exp(-10 * t)
      v.copy(p)
      v.y += t * 0.92
      puffs.add(v, 0.55 + 2.1 * t, heat > 0.34 ? 0xffbe44 : 0xb8c4d8, 0.83 * (1 - t) ** 2, 3)
      if (t < 0.33) {
        for (let i = 0; i < 3; i++) {
          const a = born * 492 + i * 2.1
          v.copy(p)
          v.x += Math.cos(a) * t * 3
          v.z += Math.sin(a) * t * 3
          v.y += t * (Math.cos(a * 7) * 4 - 4 * t)
          puffs.add(v, 0.19 + 0.15 * heat, i ? 0xff8a1a : 0xffed75, 1 - 3 * t, 2)
        }
      }
    }
  }
  // Ember streaks leave the motor as the plane rolls. Smoke stays in
  // world space so it separates from the aircraft even during the cut.
  const engine = new T.Vector3()
  function sputter(u, spinning) {
    const history = u.soot
    if (spinning) {
      engine.set(0.06, -0.055, 0.14).applyMatrix4(u.obj.matrixWorld)
      if (!history.length || now - history[0].born > 0.021)
        history.unshift({ p: engine.clone(), born: now })
      const flicker = 0.52 + 0.48 * Math.sin(now * 63)
      illuminate(engine, 10 + flicker * 17, 0xff6109)
      puffs.add(engine, 1 + flicker * 0.75, 0xff7218, 0.8, 1)
    }
    while (history.length && now - history.at(-1).born > 1.2) history.pop()
    for (const { born, p } of history) {
      const t = now - born,
        s = born * 193
      v.copy(p)
      v.y += t * (1.13 + 0.52 * Math.sin(s))
      v.x += Math.cos(s) * (0.12 + t * 0.76)
      v.z += Math.sin(s) * (0.11 + t * 0.72)
      puffs.add(v, 0.93 + t * 3.1, t < 0.034 ? 0x833012 : 0x1c1a23, 1.35 * (1 - t / 1.2) ** 1.25, 3)
      if (t < 0.28) {
        for (let k = 0; k < 3; k++) {
          const age = t + k * 0.007
          v.copy(p)
          v.x += Math.sin(s * 3) * age * 6
          v.y += age * (7 * Math.cos(s) - age * 16)
          v.z += Math.cos(s * 2) * age * 7
          puffs.add(v, 0.17 - k * 0.025, k ? 0xff6400 : 0xffef97, 1 - t / 0.28, 0)
        }
      }
    }
  }
  function splash(u, spin = u.state.spin) {
    if (!u.obj.visible) return
    if (!motion) {
      if (now - u.hit < 0.65 || now - u.flare < 0.7) {
        for (const sign of [-1, 1])
          puffs.add(
            v
              .set(sign * 1.6, 1.2, 0)
              .applyQuaternion(camera.quaternion)
              .add(u.obj.position),
            1.35,
            u.color,
            1,
            2
          )
      }
      return
    }
    sputter(u, spin)
    const age = (now - u.hit) / 0.88
    if (age < 1) {
      illuminate(u.obj.position, 56 * (1 - age) ** 3, u.color)
      if (u.damage) {
        for (let i = 0; i < 38; i++) {
          const a = i * 2.4
          const speed = 5.5 * (1 + 0.51 * Math.cos(i * 9))
          for (let k = 0; k < 5; k++) {
            const life = Math.max(0, age - k * 0.012)
            const radius = 0.28 + life * speed
            v.set(
              Math.cos(a) * radius,
              Math.sin(a) * radius - life * life * 5,
              Math.sin(i) * radius * 0.7
            ).add(u.obj.position)
            puffs.add(
              v,
              0.055 + (1 - life) * 0.145,
              k ? 0xff7908 : 0xffee86,
              (1 - life) * (1 - k * 0.14),
              0
            )
          }
        }
        puffs.add(u.obj.position, 4.3, 0xff8b14, clamp(1 - age * 4), 1)
        return
      }
      const radius = 1 + 4.8 * age
      for (let i = 0; i < 32; i++) {
        const a = (tau * i) / 32
        const r = radius * (0.76 + 0.16 * Math.cos(i * 13))
        v.set(Math.cos(a) * r, Math.sin(a) * r - age * age * 1.45, 0.3 + Math.sin(i * 7) * age)
          .applyQuaternion(camera.quaternion)
          .add(u.obj.position)
        puffs.add(v, (1 - age) * 1.3 + 0.23, i % 4 ? u.color : 0xfff3a1, 1 - age, i % 3 ? 2 : 1)
      }
    }
    const t = (now - u.flare) / 1.44
    if (t < 1) {
      for (const dir of [-1, 1])
        for (let i = 0; i < 3; i++) {
          for (let j = 0; j < 10; j++) {
            const a = Math.max(0, t - j * 0.027)
            v.set(dir * (1 + a * (4 + i * 0.91)), 0.3 + (2.9 - i * 2.6) * a - a * a, 1 + 1.8 * a)
              .applyQuaternion(camera.quaternion)
              .add(u.obj.position)
            puffs.add(
              v,
              j ? 0.66 : 2.1,
              j ? 0xff5c22 : 0xffec80,
              (1 - t * t) * (1 - j * 0.08),
              j > 5 ? 2 : 0
            )
          }
        }
    }
  }
  return {
    react,
    capture() {
      return {
        shots: race.shots.map((s) => ({ ...s })),
        units: units.map(({ hit, color, damage, flash, flare }) => ({
          hit,
          color,
          damage,
          flash,
          flare
        }))
      }
    },
    playback(clock, poses, effects, next, alpha) {
      const shots = effects.shots.map((shot) => {
        const other = next.shots.find((s) => s.source === shot.source && s.target === shot.target)
        return { ...shot, left: T.MathUtils.lerp(shot.left, other?.left ?? 0, alpha) }
      })
      light.intensity = 0
      const cut = clock < now || clock - now > 0.3
      now = clock
      for (const u of units) {
        if (cut) {
          u.soot.length = u.trail.length = 0
          u.shot = null
        }
        u.hatch.visible = false
        u.obj.updateMatrixWorld()
      }
      units.forEach((u, i) => {
        Object.assign(u, effects.units[i])
        u.cover(poses[i], clock, clamp(1 - (clock - u.flash) * 2.35))
        u.jets(poses[i].boost, clock, poses[i].shield)
        launch(u, shots)
        splash(u, poses[i].spin)
      })
      puffs.flush()
    },
    contact(progress, [forward, offset], deck) {
      // Each wheel leaves a separate, short-lived puff in world space.
      const age = (progress - 0.125) * 2.4
      if (age > 0.98) return
      plane.updateMatrixWorld()
      for (const side of [-1, 1]) {
        for (let i = 0; i < 18; i++) {
          const t = age - i * 0.012
          if (t < 0 || t > 0.76) continue
          v.set(forward - t * 2.8, 0, side * (offset + 0.025 + t * 0.35)).applyMatrix4(plane.matrixWorld)
          v.y = deck + 0.12 + t * (1 + 0.44 * Math.sin(i * 7))
          v.x += Math.cos(i * 3) * (0.15 + t * 0.36)
          puffs.add(v, 0.45 + 2.3 * t, 0xe1edff, 0.58 * (1 - t / 0.76), 3)
        }
      }
    },
    draw(time) {
      now = time
      light.intensity = 0
      if (motion && time - crankAt < 1) {
        plane.updateMatrixWorld()
        for (let i = 0; i < 24; i++) {
          const age = time - crankAt - (i % 12) * 0.021
          if (age < 0 || age > 0.75) continue
          const side = i < 12 ? -1 : 1
          v.set(0.28 - age * 0.85, 0.14 + age * 0.23, side * (0.14 + age * 0.6)).applyMatrix4(
            plane.matrixWorld
          )
          v.y += Math.sin(i * 16) * age * 0.25
          puffs.add(v, 0.25 + age * 1.55, 0xe0eaff, 0.54 * (1 - age / 0.75), 3)
        }
      }
      units.forEach((u) => {
        u.hatch.visible = false
      })
      for (const u of units) {
        u.cover(u.state, motion ? time : 0, motion ? clamp(1 - (time - u.flash) * 2.35) : 0)
        plume(u)
        launch(u)
        splash(u)
      }
      puffs.flush()
    }
  }
}
