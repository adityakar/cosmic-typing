import * as T from 'three'
import { gust, balloon, particles, star, trail, slipstream } from './effects.js'
import { aircraft, model, environment, viewport, release } from './graphics.js'
import { powerEffects } from './power-effects.js'
import { atmosphere } from './atmosphere.js'
import { coursePath, buildCourse, routeMap } from './track.js'

const idForLand = (art) =>
  art === 'isle' ? ['cliff', 'jungle', 'grove'] : art === 'mesa' ? ['butte'] : ['pines', 'summit']
const tau = Math.PI * 2
const smooth = (t) => T.MathUtils.smoothstep(t, 0, 1)

export async function createWorld(
  root,
  race,
  art,
  motion,
  pilot,
  paint,
  quality,
  signal,
  onLost,
  progress
) {
  const total = 2 + idForLand(art).length + race.rivals.length
  let ready = 0
  const track = async (promise) => {
    const asset = await promise
    progress?.((++ready / total) * 0.86)
    return asset
  }
  const [player, land, scenery, ...others] = await Promise.all([
    track(aircraft(pilot, paint)),
    track(model(art)),
    Promise.all(idForLand(art).map((name) => track(model(name)))),
    ...race.rivals.map((r) => track(aircraft(r.key)))
  ])
  if (signal.aborted) return
  if (!document.hidden)
    await new Promise((resolve) => {
      const timeout = setTimeout(resolve, 100)
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          clearTimeout(timeout)
          resolve()
        })
      )
    })
  if (signal.aborted) return
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(58, 1, 0.15, 1020)
  const id = race.id,
    night = id === 2,
    dusk = id === 1
  scene.background = new T.Color([0x97e1ff, 0xffbf82, 0x283876][id])
  scene.fog = new T.FogExp2(scene.background, 0.0061)
  scene.add(new T.HemisphereLight(night ? 0xc3cbff : 0xfffcf4, night ? 0x8071d5 : 0x98b6ee, 1.12))
  const sun = new T.DirectionalLight([0xfff3cd, 0xffcb86, 0xaccaff][id], night ? 1.7 : 2.52)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -63, right: 63, bottom: -63, top: 63, near: 1, far: 255 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.08
  sun.shadow.bias = -0.00019
  sun.shadow.mapSize.setScalar(quality === 'ultra' ? 2048 : 1024)
  const rim = new T.DirectionalLight(night ? 0x39faff : 0xffe4ba, 1.3)
  rim.position.set(8, 1, 3)
  scene.add(sun, sun.target, rim, camera)
  const path = coursePath(id)
  const sky = atmosphere(scene, id, path, camera)
  const course = buildCourse(scene, path, id, land, scenery)
  const frame = viewport(root, scene, camera, quality, onLost)
  const { renderer } = frame
  const here = path.at(0)
  sun.position.copy(here).add(new T.Vector3(-85, 88, -55))
  sun.target.position.copy(here)
  const reflection = environment(renderer, scene, here, frame.quality)
  scene.environmentIntensity = 0.39
  const plane = player.obj
  scene.add(plane)
  const twins = [plane.clone(), plane.clone()]
  scene.add(...twins)
  const fx = powerEffects(scene, camera, race, plane, others, motion)
  const wings = { fox: [0.13, -0.04, 0.636], pip: [-0.066, 0.005, 0.48], luna: [-0.31, 0.268, 0.486] }[
    pilot
  ]
  const trails = [-1, 1].map((side) => trail(scene, side, wings))
  const wave = gust(scene)
  const chart = race.practice ? null : routeMap(root, path, race)
  const wind = slipstream(camera)
  const spray = particles(camera)
  const prize = star()
  const rescue = balloon()
  scene.add(prize, rescue)
  others.forEach((r) => {
    scene.add(r.obj)
  })
  let time = 0,
    passing = -4,
    rollStart = -5,
    rolls = 1,
    bank = 0,
    side = 0,
    miss = -2,
    discharge = -5
  let waveAt = -4,
    waveKind,
    rotor = 0,
    finishTime = 0
  const sunOffset = new T.Vector3(-85, 88, -55)
  function react(name, value) {
    fx.react(name, value)
    if (name === 'word' || name === 'earned') passing = time
    if (name === 'finish') {
      finishTime = time
      rolls = 1
      rollStart = time
      passing = discharge = time
    }
    if (name === 'miss') miss = time
    if (name === 'roll' || name === 'tumble' || name === 'chain') {
      rolls = name === 'roll' ? 2 : 1
      rollStart = time
    }
    if (name === 'use' && value === 'comet') discharge = time
    if (name === 'use' && ['gust', 'freeze', 'cyclone'].includes(value)) {
      waveAt = time
      waveKind = value
    }
  }
  function orient(object, d, angle = 0, pitch = 0) {
    const v = path.tangent(d)
    const yaw = Math.atan2(-v.x, -v.z)
    object.rotation.set(pitch + Math.asin(v.y), yaw, angle, 'YXZ')
    object.rotateY(Math.PI / 2)
  }
  function draw(dt) {
    if (signal.aborted) return
    frame.measure(dt)
    sun.castShadow = frame.quality > 0
    time += Math.min(dt, 0.08)
    const flyout = race.done && motion ? time - finishTime : 0
    const d = race.distance + flyout * 13,
      aspect = camera.aspect
    const scale = Math.min(1, aspect * 1.16)
    const boost = race.boost ? 1 : 0
    const speed = race.speed / 32
    const height = (race.lift - 1) * 9
    const takeoff = motion ? Math.max(smooth((race.countdown - 1.2) / 1.8), smooth(flyout / 1.65)) : 0
    const roll = motion ? tau * rolls * smooth((time - rollStart) / (0.65 * rolls + 0.44)) : 0
    const wobble = motion ? Math.sin((time - miss) * 23) * Math.max(0, 1 - (time - miss) * 3) : 0
    side = T.MathUtils.damp(side, race.lane * 3, 6, dt)
    bank = T.MathUtils.damp(bank, path.bank(d) * speed - 0.33 * (race.lane - side / 3), 5, dt)
    plane.scale.setScalar(4.1 * scale)
    plane.position.copy(path.at(d, side, height))
    orient(plane, d, roll + (motion ? bank + wobble * 0.17 : bank * 0.42), 0.09 + race.vertical * 0.28)
    rotor += dt * (race.waiting ? 0.1 : 0.5 + speed * 0.65)
    player.spin?.(rotor)
    chart?.()
    wave(motion ? time - waveAt : 4, waveKind, d, path)

    rescue.visible = !!race.recovering || race.waiting
    rescue.position.copy(plane.position)
    rescue.position.y += 3.6
    rescue.scale.setScalar(1.84)
    prize.visible = !!race.command?.star
    if (prize.visible) {
      prize.position.copy(path.at(d + 9, race.star === 'left' ? -4 * scale : 4 * scale, height + 1))
      prize.lookAt(camera.position)
      if (motion) prize.rotateY(0.42 * Math.sin(time * 1.9))
      prize.scale.setScalar(0.55)
    }
    twins.forEach((o, i) => {
      o.visible = race.wingmen
      const a = (motion && race.orbit ? time * 2 : 0) + i * Math.PI
      const delta = motion ? Math.sin(a) : 0
      o.position.copy(path.at(d + 1 + delta, side + Math.cos(a) * 3.7 * scale, height + delta * 1.3))
      o.scale.setScalar(1.5 * scale)
      o.quaternion.copy(plane.quaternion)
    })
    others.forEach(({ obj, spin }, i) => {
      const r = race.rivals[i]
      const s = r.distance
      obj.visible = !r.finished && Math.abs(d - s) < 210
      obj.position.copy(path.at(s, r.lane * 4.2, 0.45 + Math.sin(time + i) * 0.48))
      obj.scale.setScalar(3.25 * scale)
      orient(obj, s, path.bank(s) + (motion ? r.spin * 4 : 0), 0.06)
      spin?.(time)
    })
    const follow = path.at(d - 9.6, side * 0.38, 4.1 + height * 0.69)
    const target = path.at(d + 12, side * 0.46, 1.05 + height * 0.46)
    camera.position.copy(follow)
    if (takeoff > 0) {
      const angle = takeoff * 2.4
      camera.position.copy(path.at(d - 9 * Math.cos(angle), 7 * Math.sin(angle), 3.8))
      target.lerp(plane.position, smooth(takeoff * 4))
    }
    camera.fov = T.MathUtils.damp(camera.fov, 57 + (motion ? speed * 4 + boost * 6 : 0), 4, dt)
    camera.updateProjectionMatrix()
    camera.lookAt(target)
    if (motion) camera.rotateZ(bank * 0.24)
    sky.draw(motion ? time : 0, frame.quality)
    course(time, d, frame.quality)
    sun.target.position.copy(plane.position)
    sun.position.copy(plane.position).add(sunOffset)
    wind(d, motion ? 0.2 * speed + 0.6 * boost : 0, aspect)
    spray(motion ? time - Math.max(discharge, passing) : 4, time - discharge < 1.45)
    if (motion && !takeoff)
      trails.forEach((update) => update(plane, dt, speed, race.streak >= 3 || boost, time))
    fx.draw(time)
    renderer.render(scene, camera)
  }
  function dispose() {
    root.querySelector('#map')?.remove()
    reflection.dispose()
    sky.dispose()
    frame.dispose()
  }
  try {
    draw(0)
    return { draw, react, dispose }
  } catch (error) {
    dispose()
    throw error
  }
}
