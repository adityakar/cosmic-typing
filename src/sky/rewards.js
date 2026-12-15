import { items } from './race.js'

// Each badge has a different silhouette as well as its own colour.
const art = {
  boost:
    '<path fill="#ff8c0c" d="M20 16 4 46h19L9 69l49-36H36L54 8Z"/><path fill="#fff899" d="M29 11 9 41h21L18 57l33-21H30l17-25Z"/><path fill="white" d="M33 15 19 34h7l13-19Z"/>',
  shield:
    '<path fill="#034788" d="M32 4 59 14Q59 49 32 62 5 48 5 14Z"/><path fill="#63fdff" d="M32 4 58 13Q58 46 32 58 6 46 6 13Z"/><path fill="#1497e2" d="M32 10 52 17Q50 41 32 51 14 41 12 17Z"/><path fill="#1961bb" d="M32 10 52 17Q50 41 32 51Z"/><path fill="white" d="m32 16 4 9 10 1-8 7 2 10-8-6-8 6 2-10-8-7 10-1Z"/>',
  rocket:
    '<path fill="#ff9b1d" d="M9 33Q30 43 30 55L4 62Z"/><path fill="#fff994" d="m13 41 9 9L8 57Z"/><path fill="#fa384a" d="M6 38Q2 24 31 19l14 14Q43 61 26 59l-2-15Z"/><path fill="#bde7ff" d="M12 34Q29 2 60 4 64 34 29 52Z"/><path fill="white" d="M12 34Q29 2 60 4L21 43Z"/><path fill="#ff3a50" d="M39 8Q47 4 60 4q2 10-4 22Z"/><circle fill="#184379" cx="35" cy="28" r="9"/><circle fill="#5deaff" cx="35" cy="28" r="6"/><circle fill="white" cx="33" cy="26" r="2.6"/>',
  cyclone:
    '<path fill="#65e4ff" d="M3 16 25 50l-9 11q28-9 44-45Z"/><path fill="#8750c5" d="m5 16 55-2-10 15-38-4zm11 15 30 1-10 11-13-2Z"/><g fill="#fff"><ellipse cx="32" cy="15" rx="30" ry="10"/><path d="M9 23q9 10 46 1-12 14-43 6Zm8 12q10 6 27 1-12 11-24 5Zm6 11 13-1-16 12Z"/></g><ellipse cx="33" cy="14" rx="20" ry="5" fill="#6243a7"/>'
}
export const badge = (k) =>
  '<svg class="rewardArt" aria-hidden="true" viewBox="0 0 64 64">' + art[k] + '</svg>'
export function card(k, index) {
  const a = items[k]
  return (
    '<button class="powerCard" data-choice="' +
    index +
    '" data-kind="' +
    k +
    '"><small>' +
    a.role +
    '</small>' +
    badge(k) +
    '<strong>' +
    a.name +
    '</strong><span>' +
    a.description +
    '</span></button>'
  )
}

export function flyToSlot(kind, fromSky) {
  const start = document.querySelector('[data-kind="' + kind + '"] .rewardArt, .ticket .rewardArt')
  const target = document.getElementById('item')
  if ((!start && !fromSky) || document.body.classList.contains('still')) return
  const sky = document.getElementById('scene').getBoundingClientRect()
  const from = start?.getBoundingClientRect() ?? {
    left: sky.x + sky.width * 0.5 - 36,
    top: sky.y + sky.height * 0.54 - 36,
    width: 72,
    height: 72
  }
  const holder = document.createElement('div')
  if (!start) holder.innerHTML = badge(kind)
  const copy = start?.cloneNode(true) ?? holder.firstElementChild
  copy.classList.add('travelling')
  const size = Math.max(44, from.width)
  const x = from.left + (from.width - size) / 2,
    y = from.top + (from.height - size) / 2
  Object.assign(copy.style, { left: x + 'px', top: y + 'px', width: size + 'px', height: size + 'px' })
  document.getElementById('scene').append(copy)
  requestAnimationFrame(() => {
    const dest =
      target.querySelector('.token')?.getBoundingClientRect() || target.getBoundingClientRect()
    const dx = dest.x + dest.width / 2 - size / 2 - x,
      dy = dest.y + dest.height / 2 - size / 2 - y
    const anim = copy.animate(
      [
        { transform: 'scale(1)' },
        { transform: 'translate(0,-22px) scale(1.24) rotate(-12deg)', offset: 0.26 },
        {
          transform: 'translate(' + dx * 0.7 + 'px,' + (dy * 0.32 - 35) + 'px) rotate(20deg)',
          offset: 0.61
        },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.52) rotate(360deg)' }
      ],
      { duration: 570, easing: 'ease-in-out' }
    )
    anim.onfinish = () => {
      copy.remove()
      if (target.isConnected) target.animate([{ scale: '1.15' }, { scale: '1' }], { duration: 210 })
    }
  })
}

// Keep one idle surface per flight. Overlapping showers can still render
// independently and removing the scene releases its backing store.
const idleShower = new WeakMap()

// Store glyph coordinates before the prompt leaves. Aim the shower at
// the live projection of the plane as it banks through the glide.
export function letterShower(word, project) {
  const scene = document.getElementById('scene')
  const node =
    [...scene.querySelectorAll('.ticket span')].find((n) => n.textContent === word) ||
    scene.querySelector('#target')
  if (!node || !word || document.body.classList.contains('still')) return
  const box = scene.getBoundingClientRect()
  const dots = []
  const letters = [...node.children]
  const size = Math.min(42, letters[0]?.offsetHeight || 24)
  for (const [i, c] of [...word].entries()) {
    const pos = letters[i]?.getBoundingClientRect()
    if (!pos) continue
    for (let j = 0; j < 9; j++)
      dots.push({
        x: pos.x + pos.width / 2 - box.x,
        y: pos.y + pos.height / 2 - box.y,
        drift: (Math.random() - 0.5) * size * 4,
        delay: Math.random() * 0.16,
        char: j === 0 ? c : null,
        fill: ['#fff', '#ffe538', '#65ffff'][j % 3]
      })
  }
  const canvas = idleShower.get(scene) ?? document.createElement('canvas')
  idleShower.delete(scene)
  canvas.className = 'shower'
  const scale = Math.min(devicePixelRatio, 1.5)
  const width = Math.floor(box.width * scale)
  const height = Math.floor(box.height * scale)
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, box.width, box.height)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  scene.append(canvas)
  const begin = performance.now()
  function draw(now) {
    const age = (now - begin) / 900
    if (age >= 1 || !canvas.isConnected) {
      canvas.remove()
      if (scene.isConnected) idleShower.set(scene, canvas)
      return
    }
    const dest = project?.() || { x: 0.5, y: 0.66 }
    ctx.clearRect(0, 0, box.width, box.height)
    for (const dot of dots) {
      const t = Math.max(0, (age - dot.delay) / 0.83)
      if (t >= 1) continue
      const ease = t * t * (3 - 2 * t)
      const x = dot.x * (1 - ease) + dest.x * box.width * ease + Math.sin(t * Math.PI) * dot.drift
      const y = dot.y * (1 - ease) + dest.y * box.height * ease - Math.sin(t * Math.PI) * size * 0.86
      ctx.fillStyle = dot.fill
      ctx.globalAlpha = Math.min(1, (1 - t) * 5)
      if (dot.char) {
        ctx.font = '700 ' + Math.max(3, size * (1 - t) * 0.9) + 'px Fredoka'
        ctx.fillText(dot.char, x, y)
      } else {
        const r = (1.6 + Math.sin(t * Math.PI) * 2.6) * Math.min(t * 7, 1)
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    requestAnimationFrame(draw)
  }
  requestAnimationFrame(draw)
}
