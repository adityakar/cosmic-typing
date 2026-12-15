// The CSS aperture always reveals the real course menu, including when
// graphics are disabled, a context is lost, or the lazy chunk is late.
let prepare
export function warmPulse() {
  if (navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2) return
  import('./refraction.js')
    .then((module) => {
      module.primeMenu()
      prepare = module.createLens
    })
    .catch(() => {})
}

export function pulse(stage, lens, finish) {
  let frame,
    timer,
    wave,
    reach,
    ended = false
  function done() {
    if (ended) return
    ended = true
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    window.removeEventListener('resize', resize)
    try {
      wave?.dispose()
    } finally {
      finish()
    }
  }
  function resize() {
    const { width, height } = stage.getBoundingClientRect()
    const rect = lens.getBoundingClientRect()
    const x = rect.left + rect.width / 2,
      y = rect.top + rect.height / 2
    reach = Math.hypot(Math.max(width - x, x), Math.max(height - y, y)) + 0.15 * Math.min(width, height)
    stage.style.setProperty('--center', x + 'px ' + y + 'px')
    // Fullscreen can resize after the first frame. Keep the clock and context,
    // but reframe the two snapshots relative to the new thumb position.
    try {
      wave?.resize(rect, width, height)
    } catch {
      wave?.dispose()
      wave = null
    }
    stage.classList.toggle('bending', !!wave)
  }
  try {
    wave = prepare?.(stage)
  } catch (e) {
    console.warn('Using simpler ripple', e)
  }
  resize()
  stage.classList.add('revealing')
  window.addEventListener('resize', resize)
  const start = performance.now()
  timer = setTimeout(done, 1320)
  function draw(now) {
    const t = Math.max(0, (now - start) / 1160)
    if (t >= 1) return done()
    const radius = wave ? wave.draw(t) : reach * (1 - (1 - t) ** 1.55)
    stage.style.setProperty('--radius', radius + 'px')
    frame = requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)
}
