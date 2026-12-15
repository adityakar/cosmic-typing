async (page) => {
  // Run on the Vite dev origin, without other graphics tests in parallel.
  // Log real frame intervals, not simulation dt. A controlled fly-through
  // repeats the opening half of each course, not an entire competitive lap.
  const origin = await page.evaluate(() => location.origin)
  const results = []
  for (const id of [0, 3]) {
    const ctx = await page
      .context()
      .browser()
      .newContext({ viewport: { width: 1440, height: 880 }, deviceScaleFactor: 2 })
    const t = await ctx.newPage()
    const errors = []
    t.on('pageerror', (error) => errors.push(error.message))
    t.on('console', (msg) => {
      if (msg.type() === 'error' || msg.text().includes('unavailable'))
        errors.push(msg.text().slice(0, 240))
    })
    try {
      await t.addInitScript(() => {
        localStorage.setItem(
          'sky-sprint-v1',
          JSON.stringify({
            version: 2,
            prefs: { fullscreen: false, invited: true, quality: 'auto', laps: 3, sound: true }
          })
        )
      })
      await t.goto(origin)
      await t.waitForSelector('#slide')
      await t.evaluate(async () => {
        const { Race, LAP } = await import(
          performance.getEntriesByType('resource').find((e) => e.name.includes('/sky/race.js')).name
        )
        const advance = Race.prototype.advance
        const samples = (window.samples = [])
        let pipes = 0,
          last,
          position = -1,
          step = 0
        for (const name of ['createRenderPipeline', 'createRenderPipelineAsync']) {
          const create = window.GPUDevice?.prototype[name]
          if (create)
            GPUDevice.prototype[name] = function (...args) {
              pipes++
              return create.apply(this, args)
            }
        }
        Race.prototype.advance = function (dt) {
          const now = performance.now()
          const canvas = document.querySelector('#scene canvas')
          if (!canvas) throw Error('Missing race canvas')
          if (last)
            samples.push({
              ms: now - last,
              position,
              pipes,
              width: canvas.width,
              lighting: canvas.dataset.lighting
            })
          else
            window.preflight = {
              ms: Math.round(now - window.launch),
              pipes,
              backend: canvas.dataset.renderer
            }
          last = now
          pipes = 0
          advance.call(this, dt)
          if (this.phase !== 'race') return
          const lap = Math.floor(step / 575)
          position = (step++ % 575) * 0.8
          this.distance = lap * LAP + position
          this.lastHit = this.time
          this.speed = 22
          this.power = 1
          if (Math.floor(position) === 175 || Math.floor(position) === 347)
            this.glide = this.glideLength = 2.2
          if (position === 392 && !this.events.some((e) => e.name === 'mist')) this.emit('mist')
          for (const [i, p] of this.rivals.entries()) {
            p.distance = this.distance + 8 + i * 4
            p.nextMove = 999
          }
          // Reset the idle pause on slower test machines without completing a prompt.
          if (step % 400 === 0) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x' }))
          if (step >= 1150) window.finished = true
        }
      })
      await t.click('#slide')
      await t.waitForSelector('#welcome', { state: 'detached' })
      await t.click('#routes button:nth-child(' + (id + 1) + ')')
      await t.evaluate(() => (window.launch = performance.now()))
      await t.click('#play')
      await t.waitForFunction(
        () => {
          const button = document.querySelector('#startNow')
          if (button && !button.hidden) button.click()
          return !document.querySelector('#loading')
        },
        null,
        { timeout: 24000 }
      )
      await t.waitForSelector('#target')
      await t.keyboard.type('launch', { delay: 140 })
      await t.waitForFunction(() => window.finished, null, { timeout: 58000 })
      const stats = await t.evaluate(() => {
        const groups = {}
        let prev = -1,
          lap = 1
        for (const s of window.samples) {
          const d = s.position
          if (d < prev) lap++
          prev = d
          const name =
            d < 0
              ? 'countdown'
              : lap +
                ' · ' +
                (d < 80 ? 'takeoff' : d < 190 ? 'coast' : d < 340 ? 'tunnel sector' : 'waterfall sector')
          ;(groups[name] ??= []).push(s)
        }
        const data = {}
        for (const [name, frames] of Object.entries(groups)) {
          const times = frames.map((f) => f.ms).sort((a, b) => a - b)
          data[name] = {
            frames: times.length,
            p95: +times[Math.floor(times.length * 0.95)].toFixed(1),
            max: +times.at(-1).toFixed(1),
            over33: times.filter((t) => t > 33).length,
            pipelines: frames.reduce((n, f) => n + f.pipes, 0)
          }
        }
        return {
          preflight: window.preflight,
          settings: [...new Set(window.samples.map((s) => s.width + ' ' + s.lighting))],
          data
        }
      })
      if (errors.length) throw Error(errors[0])
      results.push({ id, ...stats })
    } finally {
      await ctx.close()
    }
  }
  return results
}
