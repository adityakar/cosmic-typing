import { fireworks, landingShot, celebrationProgress, joinApproach, runwayCloseup } from './finish.js'
import { lensSpray } from './spray.js'
import { FlightTape } from './tape.js'
import { pickup } from './collectible.js'
import { LAP } from './race.js'
import * as T from 'three/webgpu'
import { gust, balloon, particles, trail, slipstream } from './effects.js'
import { aircraft, model, environment, viewport, warmScene, nextPaint } from './graphics.js'
import { powerEffects } from './power-effects.js'
import { atmosphere, prepareClouds } from './atmosphere.js'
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
  const [, nightCourse, lunar, player, land, scenery, ...others] = await Promise.all([
    prepareClouds(),
    race.id === 3 ? import('./stadium.js') : null,
    race.id >= 2 ? new T.TextureLoader().loadAsync('/static/sky/moon.webp').catch(() => null) : null,
    track(aircraft(pilot, paint)),
    track(model(art === 'midnight' ? 'peak' : art)),
    Promise.all(idForLand(art).map((name) => track(model(name)))),
    ...race.rivals.map((r) => track(aircraft(r.key)))
  ])
  if (signal.aborted) return
  if (await nextPaint(signal)) await nextPaint(signal)
  if (signal.aborted) return
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(58, 1, 0.15, 1020)
  const id = race.id,
    night = id >= 2,
    dusk = id === 1
  scene.background = new T.Color([0x97e1ff, 0xffbf82, 0x283876, 0x27175d][id])
  scene.fog = new T.FogExp2(scene.background, 0.0061)
  scene.add(new T.HemisphereLight(night ? 0xc3cbff : 0xfffcf4, night ? 0x8071d5 : 0x98b6ee, 1.12))
  const sun = new T.DirectionalLight([0xfff3cd, 0xffcb86, 0xaccaff, 0xffc4ff][id], night ? 1.7 : 2.52)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -63, right: 63, bottom: -63, top: 63, near: 1, far: 255 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.08
  sun.shadow.bias = -0.00019
  sun.shadow.mapSize.setScalar(quality === 'ultra' ? 2048 : 1024)
  const rim = new T.DirectionalLight(night ? 0x39faff : 0xffe4ba, 1.3)
  rim.position.set(8, 1, 3)
  scene.add(sun, sun.target, rim, camera)
  if (id === 3) {
    const key = new T.DirectionalLight(0xffdeb7, 2.6)
    key.position.set(1, 2, 1)
    scene.add(key)
  }
  const path = coursePath(id)
  const sunOffset = new T.Vector3(-0.72, dusk ? 0.21 : 0.54, -0.65).normalize().multiplyScalar(128)
  const sky = atmosphere(scene, id, path, camera, sunOffset, lunar)
  const arena = nightCourse?.stadium(scene, path, race)
  const course = buildCourse(scene, path, id, land, scenery, sky.volume, race)
  const frame = await viewport(root, scene, camera, quality, onLost)
  if (signal.aborted) {
    sky.dispose()
    frame.dispose()
    return
  }
  const { renderer } = frame
  const desktop = !frame.state.touch
  const device = desktop ? 'computer' : Math.min(screen.width, screen.height) < 600 ? 'phone' : 'device'
  const advanced = quality === 'ultra' || (quality === 'auto' && desktop)
  // Warm the actual renderer during the briefing. Coarse pointers still use
  // direct lighting in Auto, so there is no extra post-processing trial.
  const preflight = quality !== 'low' && (renderer.backend.isWebGPUBackend || !desktop)
  let post
  if (renderer.backend.isWebGPUBackend && advanced) {
    try {
      post = (await import('./lighting.js')).lighting(renderer, scene, camera)
    } catch (error) {
      console.warn('Direct lighting selected', error)
    }
  }
  if (signal.aborted) {
    post?.dispose()
    sky.dispose()
    frame.dispose()
    return
  }
  frame.state.post = !!post
  const here = path.at(0)
  sun.position.copy(here).add(sunOffset)
  sun.target.position.copy(here)
  const shadows = renderer.shadowMap.enabled
  renderer.shadowMap.enabled = false
  sky.sea.visible = false
  const reflection = environment(renderer, scene, here, frame.quality)
  sky.sea.visible = true
  renderer.shadowMap.enabled = shadows
  scene.environmentIntensity = 0.39
  const plane = player.obj
  const flyers = [plane, ...others.map((o) => o.obj)]
  scene.add(plane)
  const fx = powerEffects(scene, camera, race, plane, others, motion, sky.volume)
  const wings = {
    fox: [0.13, -0.04, 0.636],
    pip: [-0.01, -0.07, 0.602],
    blaze: [-0.12, -0.08, 0.62],
    luna: [-0.31, 0.268, 0.486]
  }[pilot]
  const trails = [-1, 1].map((side) => trail(scene, side, wings, race.trail))
  const wave = gust(scene)
  const box = pickup(scene)
  const tape = motion && race.cinematic && !race.school ? new FlightTape() : null
  let priorPlace = 1
  function projection() {
    const v = plane.position.clone().project(camera)
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 }
  }
  const chart = race.practice ? null : routeMap(root, path, race)
  const wind = slipstream(camera)
  const spray = particles(camera)
  const style = race.landingStyle ?? 0
  const celebrate = fireworks(scene, style, camera)
  const lens = motion && (id === 0 || id === 3) ? lensSpray(scene, camera) : null
  let crossing = -10
  const rescue = balloon()
  scene.add(rescue)
  others.forEach((r) => {
    scene.add(r.obj)
  })
  let contactHeight = 0,
    priorHeight = 0,
    rolled = false
  const groundHeight = -7
  const wheels = {
    fox: { base: 1.177, contact: [0.22, 0.157] },
    pip: { base: 1.66, contact: [0.13, 0.18] },
    blaze: { base: 1.005, contact: [0.09, 0.15] },
    luna: { base: 1.18, contact: [0.28, 0.03] }
  }
  let time = 0,
    passing = -4,
    rollStart = -5,
    bank = 0,
    climb = 0,
    side = 0,
    miss = -2,
    discharge = -5
  let waveAt = -4,
    waveKind,
    rotor = 0
  let approach, approachAt, finishAt
  function react(name, value) {
    if (motion && name === 'approach') {
      approachAt = time
      approach = joinApproach(camera, plane)
    }
    if (name === 'finish') finishAt = time

    fx.react(name, value)
    if (name === 'takeoff') tape?.mark('Lift-off')
    if (name === 'impact' && value.target !== pilot) {
      const index = race.rivals.findIndex((r) => r.key === value.target)
      if (index >= 0 && Math.abs(race.rivals[index].distance - race.distance) < 65)
        tape?.mark('Spinout', index + 1, 4)
    }
    if (name === 'highlight')
      tape?.mark(
        'Epic spinout',
        Math.max(
          0,
          race.racers.findIndex((r) => r.key === value)
        ),
        5
      )
    if (name === 'ignite' && value.source === pilot) tape?.mark('Star Rocket', 0, 3)
    if (name === 'use' && value === 'cyclone') tape?.mark(id === 2 ? 'Deep freeze' : 'Cyclone', 0, 3)
    if (name === 'block') tape?.mark('Perfect block', 0, 2)
    if (name === 'move') tape?.mark(value[0].toUpperCase() + value.slice(1), 0, 1)
    if (name === 'use' && value === 'boost') tape?.mark('Jet boost', 0, 1)
    if (name === 'mist') crossing = time
    if (name === 'word' || name === 'earned') passing = time
    if (name === 'miss') miss = time
    if (name === 'tumble' || name === 'chain' || (name === 'move' && value === 'barrel roll')) {
      rollStart = time
    }
    if (name === 'use' && value === 'boost') discharge = time
    if (name === 'use' && value === 'cyclone') {
      waveAt = time
      waveKind = id === 2 ? 'ice' : value
    }
  }
  function orient(object, d, angle = 0, pitch = 0) {
    const v = path.tangent(d)
    const yaw = Math.atan2(-v.x, -v.z)
    object.rotation.set(pitch + Math.asin(v.y), yaw, angle, 'YXZ')
    object.rotateY(Math.PI / 2)
  }
  function draw(dt, warm = false) {
    if (signal.aborted) return
    if (!frame.state.touch || race.phase === 'race') frame.measure(dt)
    sun.castShadow = frame.quality > 0
    // In the last lesson, reach Luna just as the sparks appear. Ordinary
    // races still wait for a confirmed spinout before moving the camera.
    const passingShot = race.school && race.cinematic && race.shots.find((s) => s.source === pilot)
    const leadTime = 0.4
    const focus =
      race.highlight ||
      (passingShot && passingShot.left < leadTime ? { key: passingShot.target, elapsed: 0 } : null)
    const simDt = dt * race.timeScale
    time += Math.min(simDt, 0.1)
    const starting = race.phase === 'launch',
      approaching = race.phase === 'approach',
      landing = race.phase === 'landing',
      rolling = race.phase === 'rollout'
    const rollPhase = rolling ? race.rollProgress : 0
    const progress = celebrationProgress(rollPhase, finishAt === undefined ? 0 : time - finishAt)
    if (rolling && !rolled) {
      contactHeight = priorHeight
      rolled = true
    }
    const d = starting
        ? -22.48
        : approaching || landing || rolling
          ? race.runwayDistance
          : race.distance - 22.48 * (1 - smooth(race.distance / 34)),
      aspect = camera.aspect
    const scale = Math.min(1, aspect * 1.16)
    const boost = race.boost ? 1 : 0
    const speed = race.speed / 32
    const nearStrip = Math.abs(d - Math.round(d / LAP) * LAP) < 53
    const heroScale = scale * (pilot === 'blaze' ? 1.12 : 1)
    const base = groundHeight + wheels[pilot].base * heroScale
    const altitude = Math.max((race.lift - 1) * 9, Math.max(1.35 - path.at(d).y, nearStrip ? base : -10))
    let height = starting
      ? base
      : rolling
        ? T.MathUtils.lerp(contactHeight, base, smooth(rollPhase / 0.125))
        : T.MathUtils.lerp(base, altitude, smooth(d / 32))
    if (approaching || landing)
      height = T.MathUtils.lerp(altitude, base + 0.63, smooth((d - race.length + 64) / 66))
    priorHeight = height
    const takeoff = motion ? smooth((race.countdown - race.countLength + 1.8) / 1.8) : 0
    const roll = motion ? tau * smooth((time - rollStart) / 1.09) : 0
    const wobble = motion ? Math.sin((time - miss) * 23) * Math.max(0, 1 - (time - miss) * 3) : 0
    side = T.MathUtils.damp(side, race.lane * 3, 6, simDt)
    bank = T.MathUtils.damp(
      bank,
      starting || landing || rolling ? 0 : path.bank(d) * speed - 0.33 * (race.lane - side / 3),
      5,
      simDt
    )
    climb = approaching ? T.MathUtils.damp(climb, 0, 9, simDt) : race.vertical
    plane.scale.setScalar(4.1 * heroScale)
    plane.position.copy(path.at(d, side, height))
    orient(
      plane,
      d,
      roll + (motion ? bank + wobble * 0.17 : bank * 0.42),
      starting || rolling || landing
        ? 0
        : (0.09 + climb * 0.28) * (approaching ? smooth((race.length - d) / 18) : 1)
    )
    if (nearStrip) plane.position.y = Math.max(plane.position.y, here.y + base)
    if (rolling && race.rollout >= 0.125 && motion)
      fx.contact(rollPhase, wheels[pilot].contact, here.y + groundHeight)
    const crank = starting ? [0, 0.045, 0.095, 0.14, 0.26, 0.36, 0.64][race.offset] : 0
    if (motion && crank) {
      plane.rotation.z += Math.sin(time * 68) * crank * 0.012
      plane.position.y += Math.abs(Math.sin(time * 51)) * crank * 0.034
    }
    rotor += simDt * (starting ? crank : race.waiting ? 0.1 : 0.5 + speed * 0.65)
    player.spin?.(rotor)
    chart?.()
    wave(motion ? time - waveAt : 4, waveKind, d, path)

    rescue.visible = !!race.recovering || race.waiting
    rescue.position.copy(plane.position)
    rescue.position.y += 3.6
    rescue.scale.setScalar(1.84)
    others.forEach(({ obj, spin }, i) => {
      const r = race.rivals[i]
      const size = r.key === 'blaze' ? 4.58 : 3.25
      const s =
        r.distance - (i === 2 ? 17.5 : i ? 26 : id === 3 ? 28 : 22) * (1 - smooth(r.distance / 35))
      obj.visible = !landing && !rolling && !r.finished && Math.abs(d - s) < 210
      obj.position.copy(
        path.at(
          s,
          r.lane * 4.8,
          T.MathUtils.lerp(
            -7 + (r.key === 'pip' ? 1.316 : r.key === 'blaze' ? 1.13 : 0.94) * scale,
            (i === 2 ? 3.6 : 0.45) + Math.sin(time + i) * 0.48,
            smooth((s + 3) / 32)
          )
        )
      )
      if (motion && race.school && r.spin) {
        obj.position.y += Math.sin((Math.PI * r.spin) / 1.85) * 1.75
      }
      obj.scale.setScalar(size * scale)
      orient(obj, s, path.bank(s) + (motion ? r.spin * 4 : 0), 0.06)
      spin?.(time)
    })
    const follow = path.at(d - 9.6, side * 0.38, 3.7 + height * 0.88)
    const target = path.at(d + 12, side * 0.46, 0.45 + height * 0.82)
    if (motion && race.glide && race.glideLength >= 0.9) {
      const pull = smooth(Math.sin((Math.PI * race.glide) / race.glideLength))
      follow.lerp(path.at(d - 12.6, side * 0.38 + 2.6, 4.7 + height * 0.88), pull)
      target.lerp(plane.position, pull * 0.32)
    }
    let shot = 0
    if (focus) {
      const t = focus.elapsed / 1.8
      const approach = race.school ? (passingShot ? 1 - passingShot.left / leadTime : 1) : t / 0.19
      shot = smooth(approach) * smooth((1 - t) / 0.26)
      const subject =
        focus.key === pilot ? plane : others[race.rivals.findIndex((r) => r.key === focus.key)].obj
      const at = subject.position
      const off = path.tangent(
        focus.key === pilot ? d : race.rivals.find((r) => r.key === focus.key).distance
      )
      const wing = off.clone().cross(new T.Vector3(0, 1, 0))
      const angle = T.MathUtils.lerp(-0.72, 0.76, t)
      // Luna flies the right lane. Shoot from inside the course so the
      // hoops and their outer posts never pass between her and the camera.
      const lateral = race.school ? -7.6 : 7.6
      const view = at
        .clone()
        .addScaledVector(wing, Math.cos(angle) * lateral)
        .addScaledVector(off, Math.sin(angle) * 7.6)
      view.y += 1.6 + Math.sin(t * Math.PI)
      follow.lerp(view, shot)
      target.lerp(at.clone().add(new T.Vector3(0, 0.83, 0)), shot)
    }

    if (motion && (approaching || landing || rolling) && d > race.length - 12) {
      const pastLine = d - race.length
      const orbit = landingShot(style, pastLine, progress)
      follow.lerp(
        path.at(d + orbit.along, orbit.side, height + orbit.height),
        smooth((pastLine + 12) / 12)
      )
      target.lerp(plane.position, smooth((pastLine + 10) / 20))
    }
    camera.position.copy(follow)
    if (takeoff > 0) {
      const angle = takeoff * 2.4
      camera.position.copy(path.at(d - 9 * Math.cos(angle), 7 * Math.sin(angle), 3.6 + height * 0.9))
      target.lerp(plane.position, smooth(takeoff * 4))
    }
    const closeup = runwayCloseup(d, race.length, aspect, takeoff) * (1 - shot)
    if (closeup) {
      camera.position.lerp(plane.position, closeup)
      target.lerp(plane.position, closeup * 1.68)
    }
    camera.fov = T.MathUtils.damp(
      camera.fov,
      (focus ? 47 : 57) + (motion ? speed * 4 + boost * 6 : 0),
      4,
      dt
    )
    camera.updateProjectionMatrix()
    camera.lookAt(target)
    if (motion) camera.rotateZ(bank * 0.24)
    if (approach && !approach(time - approachAt)) approach = null
    sky.draw(motion ? time : 0, frame.quality, flyers)
    course(motion ? time : 0, d, frame.quality)
    arena?.(motion ? time : 0, d, frame.quality)
    sun.target.position.copy(plane.position)
    sun.position.copy(plane.position).add(sunOffset)
    wind(d, motion ? 0.2 * speed + 0.6 * boost : 0, aspect)
    spray(
      motion && race.phase === 'race' ? time - Math.max(discharge, passing) : 4,
      time - discharge < 1.45
    )
    lens?.(time - crossing, frame.quality, warm)
    if (motion && rolling) celebrate(progress, path, race.approachTime)
    if (motion && !takeoff)
      trails.forEach((update) => update(plane, simDt, speed, race.streak >= 3 || boost, time))
    box(race, d, path, camera, time, motion)
    fx.draw(time)
    if (tape && !tape.finished) {
      if (race.phase === 'race' && d % LAP > 379 && d % LAP < 407) tape.mark('Water skim', 0, 1)
      if (priorPlace > race.place && race.phase === 'race' && d > 110) tape.mark('Overtake', 0, 2)
      priorPlace = race.place
      if (race.phase === 'race' || (race.phase === 'approach' && tape.pending))
        tape.record(dt, () => ({
          d,
          time,
          rotor,
          waveAt,
          waveKind,
          effects: fx.capture(),
          camera: focus ? { p: camera.position.clone(), q: camera.quaternion.clone() } : null,
          poses: flyers.map((o, i) => ({
            visible: o.visible,
            p: o.position.clone(),
            q: o.quaternion.clone(),
            boost: !!race.racers[i].boost,
            spin: race.racers[i].spin,
            shield: !!race.racers[i].shield
          }))
        }))
      if (race.done) tape.finish()
    }
    if (warm && preflight) {
      warmScene(scene, () => {
        renderFrame()
        // Direct uses a different target format when Auto drops post.
        if (post && quality === 'auto') renderer.render(scene, camera)
      })
    } else renderFrame()
  }
  function playback(seconds, shift = 0) {
    const shot = tape?.play(seconds)
    if (!shot) return
    spray(4, false)
    wind(0, 0, camera.aspect)
    const { a, b, mix, t, index, subject } = shot
    const lerp = (x, y) => T.MathUtils.lerp(x, y, mix)
    const d = lerp(a.d, b.d)
    const clock = lerp(a.time, b.time)
    flyers.forEach((obj, i) => {
      const u = a.poses[i],
        v = b.poses[i]
      obj.visible = u.visible
      obj.position.lerpVectors(u.p, v.p, mix)
      obj.quaternion.slerpQuaternions(u.q, v.q, mix)
    })
    player.spin?.(lerp(a.rotor, b.rotor))
    others.forEach((o) => o.spin?.(clock))
    const target = flyers[subject].visible ? flyers[subject] : plane
    const ahead = path.tangent(d)
    const side = new T.Vector3().crossVectors(ahead, new T.Vector3(0, 1, 0)).normalize()
    const angle = (index % 2 ? 1 : -1) * (0.86 + 1.38 * t)
    const radius = camera.aspect < 1 ? 9.4 : shift ? 9 : 8.4
    camera.position
      .copy(target.position)
      .addScaledVector(side, Math.sin(angle) * radius)
      .addScaledVector(ahead, Math.cos(angle) * radius)
    camera.position.y += 1.6 + Math.sin(t * Math.PI) * 1.3
    camera.fov = 48
    camera.clearViewOffset()
    camera.lookAt(target.position)
    if (shot.title === 'Epic spinout' && (a.camera || b.camera)) {
      const from = a.camera ?? b.camera,
        to = b.camera ?? a.camera
      const blend = smooth((t - 0.17) / 0.14) * (1 - smooth((t - 0.74) / 0.18))
      camera.position.lerp(from.p.clone().lerp(to.p, mix), blend)
      camera.quaternion.slerp(from.q.clone().slerp(to.q, mix), blend)
    }
    if (shift)
      camera.setViewOffset(
        renderer.domElement.width,
        renderer.domElement.height,
        renderer.domElement.width * shift,
        0,
        renderer.domElement.width,
        renderer.domElement.height
      )
    camera.updateProjectionMatrix()
    sky.draw(clock, frame.quality, flyers)
    course(clock, d, frame.quality, target.position)
    arena?.(clock, d, frame.quality)
    sun.target.position.copy(target.position)
    sun.position.copy(target.position).add(sunOffset)
    celebrate(0, path, 0)
    lens?.(-1)
    wave(clock - a.waveAt, a.waveKind, d, path)
    fx.playback(clock, a.poses, a.effects, b.effects, mix)
    renderFrame()
    return shot.title
  }
  function renderFrame() {
    const cinematicLight = post && frame.state.post && frame.quality > 0
    const mode = cinematicLight ? 'SSGI + SSR' : 'Direct'
    if (renderer.domElement.dataset.lighting !== mode) renderer.domElement.dataset.lighting = mode
    if (cinematicLight) {
      try {
        post.render()
        return
      } catch (error) {
        post.dispose()
        post = null
        frame.state.post = false
        console.warn('Switching to direct lighting', error)
      }
    }
    renderer.render(scene, camera)
  }
  function dispose() {
    lens?.dispose()
    root.querySelector('#map')?.remove()
    post?.dispose()
    reflection.dispose()
    sky.dispose()
    frame.dispose()
  }
  try {
    if (preflight) {
      progress?.(0.9)
      await frame.prepare((warm) => draw(0, warm), signal)
      progress?.(0.96)
    } else draw(0, true)
    if (!signal.aborted && lens && quality === 'auto') await lens.prepareFallback(renderer)
    lens?.(-1)
    if (preflight && (await nextPaint(signal))) {
      draw(0)
      await renderer.backend.device?.queue.onSubmittedWorkDone()
    }
    if (signal.aborted) {
      dispose()
      return
    }
    frame.onResize(renderFrame)
    return {
      draw,
      react,
      dispose,
      projection,
      playback: tape ? playback : null,
      get reducedFor() {
        return frame.state.reduced ? device : null
      }
    }
  } catch (error) {
    dispose()
    throw error
  }
}
