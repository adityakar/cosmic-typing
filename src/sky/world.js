import { rivalFor } from './flight.js'
import { preparePlane } from './airframe.js'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { balloon, hoop, particles, star, trail, shield, slipstream } from './effects.js'

const tau = Math.PI * 2
const clamp = (n) => Math.max(0, Math.min(1, n))
const smooth = (n) => clamp(n) ** 2 * (3 - 2 * clamp(n))
const dir = (side) => (side === 'left' ? -1 : side === 'right' ? 1 : 0)

function release(scene) {
  const resources = new Set()
  scene.traverse((o) => {
    if (o.geometry) resources.add(o.geometry)
    if (!o.material) return
    resources.add(o.material)
    for (const value of Object.values(o.material)) if (value?.isTexture) resources.add(value)
  })
  for (const item of resources) item.dispose()
}

async function model(name) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const gltf = await loader.loadAsync('/static/sky/' + name + '.glb')
  const group = new T.Group()
  const center = new T.Box3().setFromObject(gltf.scene).getCenter(new T.Vector3())
  gltf.scene.position.sub(center)
  group.add(gltf.scene)
  return group
}

export async function createWorld(root, flight, art, motion, pilot, paint, signal, onLost) {
  const [plane, land, cloudMap, sky, pip] = await Promise.all([
    model(pilot),
    model(art),
    new T.TextureLoader().loadAsync('/static/sky/cloud.webp'),
    new T.TextureLoader().loadAsync('/static/sky/' + art + '.webp'),
    flight.rival ? model(rivalFor(pilot)) : null
  ])
  if (signal.aborted) return
  const spinProp = pilot === 'fox' ? preparePlane(plane, paint) : null
  const spinRival = pip && rivalFor(pilot) === 'fox' ? preparePlane(pip, 0) : null
  const wing = { fox: [0.13, -0.04, 0.636], pip: [-0.066, 0.005, 0.48], luna: [-0.31, 0.268, 0.486] }[pilot]
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(53, 1, 0.1, 165)
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')
  canvas.addEventListener('webglcontextlost', onLost, { once: true })
  const night = art === 'peak',
    dusk = art === 'mesa'
  cloudMap.colorSpace = sky.colorSpace = T.SRGBColorSpace
  sky.mapping = T.EquirectangularReflectionMapping
  scene.environment = sky
  scene.environmentIntensity = 0.75
  scene.fog = new T.Fog(night ? 0x2546a1 : dusk ? 0xffb898 : 0x80bfec, 24, 118)
  scene.add(new T.HemisphereLight(0xfffaff, night ? 0x84a3ff : 0xccc5ff, 1.55))
  const sun = new T.DirectionalLight(dusk ? 0xffdfae : 0xfff4df, 2.3)
  sun.position.set(dusk ? -5 : 4, 6, 2)
  const edge = new T.DirectionalLight(night ? 0x42fafa : 0xfff3bc, 3.3)
  edge.position.set(-3, 2, -4)
  scene.add(sun, edge, plane)
  const twins = [plane.clone(), plane.clone()]
  scene.add(...twins)
  const bubble = shield(plane)
  const wind = slipstream(scene)
  if (pip) scene.add(pip)
  const trails = [trail(scene, -1, wing), trail(scene, 1, wing)]
  const main = hoop(),
    flash = main.clone(),
    other = main.clone(),
    bonus = star()
  scene.add(other)
  scene.add(main, flash, bonus)
  const burst = particles(scene)
  let scale = 1
  function resize() {
    const w = root.clientWidth,
      h = root.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(2, devicePixelRatio, Math.sqrt(4600000 / (w * h))))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    scale = Math.min(1, camera.aspect * 1.45)
    plane.scale.setScalar(2.94 * scale)
    twins.forEach((o) => o.scale.setScalar(1.16 * scale))
  }
  resize()

  const islands = Array.from({ length: 8 }, (_, i) => {
    const obj = land.clone()
    obj.rotation.y = i * 1.62
    obj.scale.setScalar([12, 19, 14, 16][i % 4])
    scene.add(obj)
    return obj
  })
  const balloons = night ? [] : [balloon()]
  if (!night) balloons.push(balloons[0].clone())
  if (balloons.length) scene.add(...balloons)
  const clouds = Array.from({ length: 16 }, (_, i) => {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: cloudMap,
        transparent: true,
        depthWrite: false,
        fog: false,
        color: night ? 0x5375d8 : dusk ? 0xffb68c : 0xffffff
      })
    )
    scene.add(sprite)
    const size = 14 + (i % 5) * 4
    sprite.scale.set(size, size * 0.5625, 1)
    return sprite
  })

  function rival(now) {
    // Positive lead brings Pip back alongside the pilot. If he wins, let him
    // pass out of sight while the child finishes the course.
    const { pip: progress, lead } = flight.race(now)
    const gap = Math.tanh(-lead / 5)
    const z = 8.5 + gap * 3.1
    pip.visible = progress < 1
    pip.scale.setScalar(1.86 * scale)
    pip.position.set(
      camera.aspect * z * (0.31 + Math.sin(time * 0.9) * 0.016),
      -z * 0.136 + 0.16 * Math.cos(time * 1.7),
      -z
    )
    pip.rotation.set(
      0.2,
      Math.PI / 2 + 0.25 + Math.sin(time * 0.73) * 0.2,
      0.12 * Math.sin(time * 1.4),
      'ZXY'
    )
  }
  let distance = 0,
    time = 0,
    boost = 0,
    miss = -2,
    passed = -4,
    progress = 0,
    rollAt = -5,
    rolls = 0
  let lane = 0,
    bankAt = -4,
    aim = 0
  function react(kind) {
    if (kind === 'miss') miss = time
    else boost = kind === 'gate' ? 1 : Math.min(1, boost + 0.5)
    if (kind !== 'gate') return
    passed = time
    progress = 0
    if (flight.action === 'double' || (!flight.action && flight.index % 5 === 0)) {
      rollAt = time
      rolls = flight.action === 'double' ? 2 : 1
    }
    if (dir(flight.action)) {
      bankAt = time
      lane = dir(flight.action)
    }
  }

  function landscape() {
    const aspect = Math.min(2, Math.max(0.8, camera.aspect))
    for (const [i, obj] of islands.entries()) {
      const z = 94 - ((distance + i * 11 + 7) % 88)
      const x = (i % 2 ? -1 : 1) * (14 + (i % 3) * 3) * aspect
      obj.position.set(x, -7 + (i % 4) * 2.7 + Math.sin(time * 0.55 + i) * 0.8, -z)
      obj.scale.setScalar((10 + (i % 3) * 4) * Math.min(1, aspect) * smooth((94 - z) / 14))
    }
    for (const [i, obj] of clouds.entries()) {
      const z = 86 - ((distance * 1.2 + i * 5) % 84)
      obj.position.set(
        (i % 2 ? -1 : 1) * aspect * (6 + (i % 6) * 2),
        i % 7 === 0 ? 22 : -10 - (i % 4) * 2,
        -z
      )
      obj.material.opacity = smooth((86 - z) / 12) * smooth((z - 4) / 9) * (i % 7 === 0 ? 0.43 : 0.84)
    }
    for (const [i, obj] of balloons.entries()) {
      const z = 76 - ((distance * 0.65 + i * 34 + 19) % 68)
      obj.scale.setScalar((1.8 + i * 0.6) * smooth((76 - z) / 12))
      obj.position.set((i ? -1 : 1) * aspect * (9 + i * 6), 6 + i * 3 + Math.sin(time + i), -z)
      obj.rotation.z = 0.1 * Math.sin(time * 0.55 + i)
    }
  }

  function aircraft() {
    spinProp?.(time)
    spinRival?.(time)
    const takeoff = motion ? 1 - smooth(time / 2.35) : 0
    const banking = Math.sin(Math.PI * clamp((time - bankAt) / 1.62)) * lane
    const steer = aim + banking * 0.7
    const roll = tau * rolls * smooth((time - rollAt) / (0.74 * rolls + 0.3))
    const wobble = Math.sin((time - miss) * 27) * clamp(1 - (time - miss) * 2.5)
    const drift = Math.sin(time * 0.95) * 0.33 + Math.cos(time * 0.54) * 0.23
    const flourish = motion && flight.done && !dir(flight.action) ? smooth((time - passed) / 1.6) : 0
    bubble.visible = flight.shield
    plane.position.set(
      (drift + steer * 1.6 - takeoff * 1.5) * scale,
      -1.63 - takeoff * 0.23 + Math.sin(time * 1.4) * 0.072 + boost * 0.18 + flourish * 0.65,
      -6.6
    )
    plane.rotation.set(
      0.22 + 0.065 * boost - takeoff * 0.25,
      Math.PI / 2 - 0.22 * Math.cos(time) - steer * 0.29 + flourish * 3.8 - 2.22 * takeoff,
      drift * 0.24 + takeoff * 0.25 + roll + wobble * 0.19 - steer * 0.42 + 0.08,
      'ZXY'
    )
    for (const [i, twin] of twins.entries()) {
      twin.visible = flight.wingmen
      const theta = (flight.orbit ? time * 2.4 : 0) + i * Math.PI
      twin.position.copy(plane.position)
      twin.position.x += Math.cos(theta) * 2.85 * scale
      twin.position.y += Math.sin(theta) * 0.69
      twin.position.z += Math.sin(theta) * 1.4
      twin.rotation.copy(plane.rotation)
      twin.rotation.z += Math.sin(theta) * 0.45
    }
  }

  function rings(dt) {
    const age = time - passed
    const target = flight.done ? 0 : flight.offset / flight.gate.word.length
    progress = T.MathUtils.damp(progress, target, 10, dt)
    const choice = flight.id !== 2 ? dir(flight.gate?.action) : 0
    aim = motion ? T.MathUtils.damp(aim, choice, 6, dt) : choice
    const fork = flight.choosing || choice
    const z = 19 - progress * 5
    const r = 3.6 * Math.min(1, camera.aspect * 2)
    main.visible = !flight.done
    const x = (flight.choosing ? -1 : choice) * z * camera.aspect * 0.18
    main.position.set(x, 0.11 * z, -z)
    main.scale.setScalar(
      r *
        (motion ? 0.84 + 0.16 * smooth(age / 0.55) : 1) *
        (fork ? Math.min(0.88, camera.aspect * 0.83) : 1)
    )
    main.rotation.z = time * 0.24
    other.visible = flight.choosing
    other.position.set(-x, 0.11 * z, -z)
    other.rotation.z = -main.rotation.z
    other.scale.copy(main.scale)
    flash.visible = motion && age < 0.54
    if (flash.visible) {
      const v = age / 0.54
      flash.position.set(aim * 1.9, 1.6 - 4 * smooth(v), -14 + 15 * v)
      flash.scale.setScalar(r)
      flash.rotation.z = main.rotation.z
    }
    const starSide = dir(flight.gate?.star)
    bonus.visible = !!starSide || (!flight.done && flight.index % 5 === 4)
    bonus.position.set(starSide * Math.min(camera.aspect * 5, 4.6), starSide ? 0.55 : 3.75, -13)
    bonus.rotation.set(0.1, Math.sin(time * 2) * 0.68, 0.17 * Math.sin(time * 3))
    bonus.scale.setScalar(0.48 * scale)
    burst(age, flight.index % 5 === 0 || flight.streak === 3)
  }

  let last = performance.now(),
    frame
  function animate(now) {
    const dt = Math.min(0.05, (now - last) * 0.001)
    last = now
    frame = requestAnimationFrame(animate)
    if ((flight.paused !== null || (motion && flight.done && time - passed > 2.5)) && canvas.isConnected)
      return
    if (motion) {
      time += dt
      distance += dt * (3.5 + boost * 18 + Math.min(flight.streak, 6) * 0.39)
      boost *= Math.exp(-dt * 2.8)
    } else {
      distance = flight.index * 3
      boost = 0
      passed = miss = rollAt = bankAt = -5
    }
    landscape()
    aircraft()
    if (pip) rival(now)
    wind(distance, boost + (flight.turbo && motion ? 0.42 : 0), camera.aspect)
    rings(dt)
    if (motion) trails.forEach((update) => update(plane, dt, boost, flight.streak >= 3, time))
    renderer.render(scene, camera)
  }
  const observer = new ResizeObserver(() => {
    resize()
    renderer.render(scene, camera)
  })
  observer.observe(root)
  function dispose() {
    cancelAnimationFrame(frame)
    observer.disconnect()
    canvas.removeEventListener('webglcontextlost', onLost)
    canvas.remove()
    release(scene)
    sky.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
  try {
    animate(last)
    root.prepend(canvas)
    return { react, dispose }
  } catch (error) {
    dispose()
    throw error
  }
}
