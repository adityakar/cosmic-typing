// Draw only during the crossing. A pre-painted highlight and dark crescent
// give each bead a wet edge, while the centre stays clear for the pilot.
export function lensSpray(root) {
  const lens = document.createElement('canvas')
  lens.setAttribute('aria-hidden', 'true')
  lens.className = 'waterLens'
  lens.style.animation = 'none'
  lens.hidden = true
  const ctx = lens.getContext('2d')
  const bead = document.createElement('canvas')
  bead.width = bead.height = 80
  const c = bead.getContext('2d')
  const glass = c.createRadialGradient(40, 39, 2, 40, 39, 36)
  glass.addColorStop(0, '#ccf8ff18')
  glass.addColorStop(0.64, '#b8f4ff30')
  glass.addColorStop(0.83, '#09629772')
  glass.addColorStop(0.94, '#bcfcffb0')
  glass.addColorStop(1, '#b8f9ff00')
  c.fillStyle = glass
  c.fillRect(0, 0, 80, 80)
  c.lineCap = 'round'
  c.strokeStyle = '#ffffffdb'
  c.lineWidth = 6
  c.beginPath()
  c.arc(40, 40, 25, 3.8, 4.6)
  c.stroke()
  c.fillStyle = 'white'
  c.beginPath()
  c.arc(57, 57, 3, 0, Math.PI * 2)
  c.fill()
  const drops = Array.from({ length: 128 }, (_, i) => ({
    start: (i % 9) * 0.018,
    seed: 0.5 + 0.5 * Math.sin(i * 187),
    x: Math.sin(i * 2.4),
    y: Math.cos(i * 2.4),
    radius: 0.014 + 0.067 * (((i * 13) % 31) / 30) ** 3
  }))
  function draw(age) {
    if (age < 0 || age >= 1.46) {
      if (!lens.hidden) {
        lens.hidden = true
        lens.remove()
      }
      return
    }
    if (lens.hidden) {
      root.append(lens)
      const ratio = Math.min(1.25, 1280 / root.clientWidth)
      const w = Math.round(root.clientWidth * ratio),
        h = Math.round(root.clientHeight * ratio)
      if (lens.width !== w) lens.width = w
      if (lens.height !== h) lens.height = h
    }
    lens.hidden = false
    const w = lens.width,
      h = lens.height
    ctx.clearRect(0, 0, w, h)
    if (age < 0.333) {
      ctx.fillStyle = 'rgba(178,243,255,' + 0.29 * (1 - age * 3) + ')'
      ctx.fillRect(0, 0, w, h)
    }
    for (const drop of drops) {
      const t = age - drop.start
      const fade = 1.25 + drop.seed * 0.2 - t
      if (t < 0 || fade <= 0) continue
      const r = 0.22 + drop.seed * 0.35 + 0.22 * (1 - Math.exp(-t * 9))
      const x = w * (0.5 + drop.x * r)
      const y = h * (0.5 + drop.y * r * 0.85 + 0.24 * t * t)
      const size = Math.min(w, h) * drop.radius
      if (x < -size || x > w + size || y < -size * 2 || y > h + size) continue
      ctx.globalAlpha = Math.min(1, fade * 1.6)
      ctx.drawImage(bead, x - size * 0.5, y - size * 0.5, size, size * (1 + 0.64 * t))
    }
    ctx.globalAlpha = 1
  }
  draw.dispose = () => lens.remove()
  return draw
}
