import { icon } from './icons.js'
import { canExpand, toggleDisplay } from './screen.js'
import { pulse, warmPulse } from './pulse.js'

export const commitSlide = (progress, travel, slideOnly = false) =>
  progress >= 0.8 || (!slideOnly && travel < 9)

// Red and green encode the x and y offsets into the label. Generate the
// field once, then move only the SVG image as the thumb slides.
export const lensPower = (r) => 0.32 * Math.max(0, 1 - r ** 5)

function glass(button, lens) {
  const map = document.getElementById('curve')
  const displace = button.querySelector('feDisplacementMap')
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const image = ctx.createImageData(128, 128)
  for (let i = 0; i < 128 * 128; i++) {
    const x = ((i % 128) - 63.5) / 64,
      y = ((i >> 7) - 63.5) / 64
    const power = lensPower(Math.hypot(x, y))
    image.data[4 * i] = 127.5 - 150 * x * power
    image.data[4 * i + 1] = 127.5 - 150 * y * power
    image.data[4 * i + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  map.setAttribute('href', canvas.toDataURL())
  let raf
  function align() {
    const track = button.getBoundingClientRect()
    const circle = lens.getBoundingClientRect()
    map.setAttribute('x', circle.left - track.left - button.clientLeft)
    map.setAttribute('y', circle.top - track.top - button.clientTop)
    map.setAttribute('width', circle.width)
    map.setAttribute('height', circle.height)
    displace.setAttribute('scale', circle.width * 0.84)
    if (button.isConnected && button.classList.contains('dragging')) raf = requestAnimationFrame(align)
  }
  button.addEventListener('pointerdown', () => {
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(align)
  })
}

export function welcome(prefs, save, startAudio) {
  const $ = (id) => document.getElementById(id)
  const stage = $('welcome')
  const button = $('slide')
  const mobile = matchMedia('(pointer: coarse)')
  const lens = button.querySelector('.lens')
  try {
    glass(button, lens)
  } catch {
    button.classList.add('plainLens')
  }
  if (prefs.motion) warmPulse()
  const sound = $('welcomeSound')
  const full = $('welcomeFull')
  const installed =
    navigator.standalone || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches
  const canRequest = !installed && canExpand(document)
  full.hidden = installed || !!document.fullscreenElement
  if (!canRequest && !full.hidden) {
    full.removeAttribute('aria-pressed')
    full.innerHTML = icon('expand') + 'Full screen help'
    full.onclick = () => $('expand').click()
  }
  function choice(el, key, graphic) {
    el.firstElementChild.innerHTML = icon(graphic)
    el.setAttribute('aria-pressed', String(prefs[key]))
    el.onclick = () => {
      prefs[key] = !prefs[key]
      el.setAttribute('aria-pressed', String(prefs[key]))
      save()
    }
  }
  choice(sound, 'sound', 'sound')
  if (canRequest) choice(full, 'fullscreen', 'expand')

  let drag,
    opening = false
  function start() {
    if (opening || $('panel').open) return
    opening = true
    document.removeEventListener('keydown', enter)
    // Activation can expire while waiting for layout, an animation or a promise.
    startAudio()
    if (canRequest && prefs.fullscreen && !document.fullscreenElement) void toggleDisplay(document)
    stage.inert = true
    stage.classList.add('opening')
    button.style.setProperty('--slide', 1)
    function finish() {
      stage.remove()
      $('home').inert = $('tools').inert = false
      $('play').focus({ preventScroll: true })
    }
    if (!prefs.motion) {
      stage.style.opacity = 0
      setTimeout(finish, 140)
    } else {
      // Allow the thumb to settle while the browser changes display mode.
      setTimeout(() => pulse(stage, lens, finish), 260)
    }
  }
  function enter(e) {
    if (mobile.matches || e.repeat || e.ctrlKey || e.metaKey || e.altKey || $('panel').open) return
    if (e.target.closest('.switches')) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      start()
    }
  }
  document.addEventListener('keydown', enter)
  button.onclick = (e) => {
    if (e.detail === 0 && !mobile.matches) start()
  }
  button.onpointerdown = (e) => {
    if (opening || drag || e.button !== 0 || !e.isPrimary) return
    button.setPointerCapture(e.pointerId)
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      travel: 0,
      range: Math.max(1, button.clientWidth - lens.offsetWidth - 10)
    }
    button.classList.add('dragging')
  }
  function move(e) {
    if (drag?.id !== e.pointerId) return
    const dx = e.clientX - drag.x
    drag.travel = Math.max(drag.travel, Math.hypot(dx, e.clientY - drag.y))
    drag.progress = Math.min(1, Math.max(0, dx / drag.range))
    button.style.setProperty('--slide', drag.progress)
  }
  function release(e) {
    if (drag?.id !== e.pointerId) return
    button.classList.remove('dragging')
    if (e.type === 'pointerup') {
      move(e)
      if (commitSlide(drag.progress, drag.travel, mobile.matches || e.pointerType === 'touch')) start()
      else if (prefs.motion && drag.travel < 9)
        lens.animate([{ translate: '0' }, { translate: '35%' }, { translate: '0' }], {
          duration: 380,
          easing: 'ease-out'
        })
    }
    drag = null
    if (!opening) button.style.removeProperty('--slide')
  }
  button.onpointermove = move
  button.onpointerup = button.onpointercancel = button.onlostpointercapture = release
}
