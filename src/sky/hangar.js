import { trailOptions } from './cup.js'
import { vec3, mix, step, uv } from 'three/tsl'
import * as T from 'three/webgpu'
import { viewport, model, environment, aircraft, release } from './graphics.js'
import { mesh } from './effects.js'
import { pilots, paints, canFly, unlocked, routes } from './flight.js'
import { icon } from './icons.js'

const metal = (color, gloss = 0.42) =>
  new T.MeshStandardMaterial({ color, metalness: gloss, roughness: 0.32 })
const light = (color) => new T.MeshBasicMaterial({ color })
const tau = Math.PI * 2
function workshop(scene) {
  const navy = metal(0x143259),
    gold = metal(0xffab17),
    aluminum = metal(0x9fbad0)
  const glass = new T.MeshBasicNodeMaterial()
  glass.colorNode = mix(vec3(0.98, 0.95, 0.7), vec3(0.12, 0.55, 1), uv().y.pow(0.7)).add(
    step(0.88, uv().x.add(uv().y.mul(0.4)).fract()).mul(0.14)
  )
  const fluorescent = light(0xfff9ce),
    floor = metal(0x3b6086)
  const unit = new T.BoxGeometry(1, 1, 1)
  function block(x, y, z, w, h, l, material) {
    const o = mesh(scene, unit, material, x, y, z)
    o.scale.set(w, h, l)
    o.receiveShadow = true
    return o
  }
  block(0, -0.55, 0, 36, 0.5, 36, floor)
  for (let i = -6; i <= 6; i++) {
    block(0, -0.29, i * 2, 30, 0.01, 0.022, navy)
    block(i * 2, -0.29, 0, 0.022, 0.01, 30, navy)
  }
  for (let i = -3; i <= 3; i++) {
    const x = i * 3.7
    block(x, 2, -9, 3.68, 8, 0.4, navy)
    block(x, 3, -8.72, 3.4, 4, 0.15, glass)
    block(x, 3, -8.56, 3.44, 0.09, 0.16, aluminum)
    block(x, 3, -8.55, 0.1, 4, 0.16, aluminum)
    block(x, 1, -8.4, 3.5, 0.14, 0.7, gold)
    block(x, 6, -8, 2.8, 0.09, 0.25, fluorescent)
    block(x, 5.3, -8.4, 3.8, 0.16, 0.44, aluminum)
    block(x + 1.82, 2, -8.2, 0.22, 10, 0.48, aluminum)
    block(x, 6, -8.4, 0.21, 6, 0.25, navy).rotation.z = 0.8
  }
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 7; i++)
      block(sign * (3.7 + i * 0.58), -0.27, 2.8, 0.29, 0.02, 1.4, gold).rotation.y = 0.48
    block(sign * 6.5, 1.25, -4.8, 2.3, 3.1, 1.6, navy)
    for (let j = 0; j < 5; j++)
      block(sign * 6.5, j * 0.46 + 0.25, -3.97, 2, 0.36, 0.2, sign === 1 ? aluminum : gold)
    for (let j = 0; j < 5; j++) block(sign * 6.5, j * 0.46 + 0.29, -3.83, 0.68, 0.085, 0.12, navy)
    block(sign * 5.7, 1.2, -6, 0.45, 9, 0.5, navy)
    block(sign * 5.7, 2.3, -5.72, 0.2, 5, 0.08, fluorescent)
  }
  const turntable = mesh(scene, new T.CylinderGeometry(3.86, 4, 0.47, 96), metal(0x1b385d), 0, -0.08)
  turntable.receiveShadow = true
  const top = mesh(scene, new T.CylinderGeometry(3.69, 3.69, 0.075, 96), metal(0x6485a5, 0.22), 0, 0.18)
  top.receiveShadow = true
  for (const [r, y, mat] of [
    [3.92, -0.05, glass],
    [3.75, 0.16, gold],
    [3.33, 0.222, fluorescent],
    [2.95, 0.218, aluminum]
  ]) {
    mesh(scene, new T.TorusGeometry(r, 0.027, 8, 96), mat, 0, y).rotation.x = Math.PI / 2
  }
  for (let i = 0; i < 48; i++) {
    const a = (tau * i) / 48
    block(
      Math.sin(a) * 3.51,
      0.224,
      Math.cos(a) * 3.51,
      0.085,
      0.015,
      i % 4 ? 0.14 : 0.29,
      i % 4 ? navy : gold
    ).rotation.y = a
  }
}

export async function hangar(panel, initial, best, prefs, change) {
  let { pilot, paint, club } = initial
  let trail = club.trail
  let viewing = false,
    dead = false,
    revision = 0,
    frame,
    object,
    reflection,
    loop
  let yaw = 0,
    pitch = 0.23,
    distance = 9.8,
    grab = null
  panel.innerHTML = `<button class="round close" aria-label="Close">${icon('close')}</button>
 <div class="bay">
 <div id="turntable"><div class="tabs"><button aria-pressed="true">Aircraft</button><button aria-pressed="false">Pilot</button></div>
 <div class="turntip">Drag to turn · Scroll to zoom</div><img id="standin" alt=""></div>
 <div id="roster"><h2 id="heading">Your hangar</h2>
 <div class="fleet">${Object.entries(pilots)
   .map(
     ([key, p]) => `
 <button data-pilot="${key}" aria-label="${p.name}, ${p.vehicle}">
 <img src="/static/sky/${key}-front.webp" alt="">
 <span>${p.name}<small>${p.vehicle}</small></span>
 <em>${canFly(key, best) ? 'Select' : key === 'blaze' ? 'Win the Grand Prix' : 'Finish ' + routes[p.course].name}</em></button>`
   )
   .join('')}</div>
 <div id="perk"></div><section id="paint"><div class="swatches">${paints.map(({ name, color }, n) => `<button style="--paint:${color}" aria-label="${name}" ${unlocked(n, best) ? '' : 'disabled'}></button>`).join('')}</div>
 <p id="paintName"></p></section>
 <div class="trailLocker"><strong>Wing trails</strong><div class="trailChoices">${trailOptions.map(({ name, color, at }, i) => `<button aria-label="${name}" data-trail="${i}" style="--trail:${color}" ${club.races < at ? 'disabled' : ''}><i></i>${club.races < at ? at + ' races' : name}</button>`).join('')}</div></div>
 <button class="gold" id="ready">Ready</button></div></div>`
  const root = panel.querySelector('#turntable')
  const tabs = root.querySelectorAll('button'),
    fallback = root.querySelector('img'),
    fleet = panel.querySelectorAll('.fleet button')
  const swatches = panel.querySelectorAll('.swatches button')
  const ready = panel.querySelector('#ready')
  const tracks = panel.querySelectorAll('[data-trail]')
  const selectTrail = () =>
    tracks.forEach((el, n) => el.setAttribute('aria-pressed', String(n === trail)))
  selectTrail()
  tracks.forEach(
    (el, i) =>
      (el.onclick = () => {
        trail = i
        selectTrail()
        change(canFly(pilot, best) ? pilot : initial.pilot, paint, trail)
      })
  )
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(42, 1, 0.1, 85)
  scene.background = new T.Color(0x225989)
  scene.fog = new T.Fog(0x4074a5, 13, 29)
  scene.add(new T.HemisphereLight(0xfffaff, 0xa1b6db, 1.6))
  const sun = new T.DirectionalLight(0xffedda, 2.5)
  sun.position.set(4, 9, 6)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(1024)
  sun.shadow.normalBias = 0.01
  const fill = new T.DirectionalLight(0x76eaff, 3.6)
  fill.position.set(-5, 4, -5)
  scene.add(sun, fill)
  workshop(scene)
  function close() {
    dead = true
    revision++
    cancelAnimationFrame(loop)
    reflection?.dispose()
    frame?.dispose()
  }
  function leave() {
    panel.close()
    document.getElementById('play').focus({ preventScroll: true })
  }
  panel.addEventListener('close', close, { once: true })
  panel.querySelector('.close').onclick = leave
  ready.onclick = leave
  panel.showModal()
  const target = new T.Vector3(0, 1.61, 0)
  function pose() {
    const zoom = Math.max(1, 1.04 / camera.aspect) * distance
    camera.position.set(0, Math.sin(pitch) * zoom, Math.cos(pitch) * zoom).add(target)
    camera.lookAt(target)
  }
  function render(now) {
    if (dead) return
    if (object)
      object.rotation.y = yaw + (prefs.motion && !grab?.active ? Math.sin(now * 0.00058) * 0.22 : 0)
    pose()
    frame.renderer.render(scene, camera)
    loop = requestAnimationFrame(render)
  }
  root.onpointerdown = (e) => {
    if (e.target.tagName !== 'CANVAS') return
    root.setPointerCapture(e.pointerId)
    grab = { active: true, x: e.clientX, y: e.clientY, angle: yaw, tilt: pitch }
  }
  root.onpointermove = (e) => {
    if (!grab?.active) return
    yaw = grab.angle + (e.clientX - grab.x) * 0.013
    pitch = T.MathUtils.clamp(grab.tilt + (e.clientY - grab.y) * 0.005, 0.03, 0.89)
  }
  root.onlostpointercapture = () => (grab = null)
  root.onwheel = (e) => {
    e.preventDefault()
    distance = T.MathUtils.clamp(distance + e.deltaY * 0.007, 5.5, 13)
  }
  async function refresh() {
    const version = ++revision
    tabs.forEach((b, n) => b.setAttribute('aria-pressed', String(viewing === !!n)))
    swatches.forEach((b, n) => b.setAttribute('aria-pressed', String(n === paint)))
    const allowed = canFly(pilot, best)
    const selected = pilots[pilot]
    panel.querySelector('#perk').innerHTML =
      '<strong>' + selected.perk + '</strong><p>' + selected.detail + '</p>'
    ready.textContent = allowed ? 'Ready' : 'Back'
    panel.querySelector('#paint').hidden = pilot !== 'fox' || viewing
    panel.querySelector('#paintName').textContent = paints[paint].name
    fleet.forEach((b) => {
      const key = b.dataset.pilot
      b.setAttribute('aria-pressed', String(key === pilot))
      if (canFly(key, best)) b.querySelector('em').textContent = key === pilot ? 'Flying' : 'Select'
      if (key === 'fox') b.querySelector('img').src = '/static/sky/fox-front' + (paint || '') + '.webp'
    })
    if (allowed) {
      initial.pilot = pilot
      change(pilot, paint, trail)
    }
    fallback.src = '/static/sky/' + pilot + '-front' + (pilot === 'fox' && paint ? paint : '') + '.webp'
    if (!frame) return
    try {
      const asset = viewing
        ? await model({ fox: 'kit', pip: 'robot', luna: 'owl', blaze: 'panda' }[pilot])
        : (await aircraft(pilot, paint)).obj
      if (dead || version !== revision) {
        release(asset)
        return
      }
      if (object) {
        scene.remove(object)
        release(object)
      }
      object = asset
      const dimensions = new T.Box3().setFromObject(object).getSize(new T.Vector3())
      const scale = viewing ? 3.65 / dimensions.y : 5.65 / Math.max(dimensions.x, dimensions.z)
      object.scale.setScalar(scale)
      object.position.y = 0.23 + dimensions.y * scale * 0.5
      yaw = viewing ? -1.66 : -2.18
      pitch = viewing ? 0.11 : 0.24
      target.y = viewing ? 1.97 : 1.47
      scene.add(object)
      fallback.hidden = true
    } catch {
      fallback.hidden = false
    }
  }
  fleet.forEach(
    (b) =>
      (b.onclick = () => {
        pilot = b.dataset.pilot
        refresh()
      })
  )
  tabs.forEach(
    (b, n) =>
      (b.onclick = () => {
        viewing = !!n
        refresh()
      })
  )
  swatches.forEach(
    (b, n) =>
      (b.onclick = () => {
        paint = n
        refresh()
      })
  )
  try {
    frame = await viewport(root, scene, camera, prefs.quality, () => {
      fallback.hidden = false
    })
    if (dead) {
      frame.dispose()
      return
    }
    reflection = environment(frame.renderer, scene, target, frame.quality)
    scene.environmentIntensity = 0.6
    render(0)
  } catch {
    fallback.hidden = false
  }
  refresh()
}
