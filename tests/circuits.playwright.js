async (page) => {
  // Run on Vite, in isolation. Fly one real-time lap per track using DOM
  // keyboard events. Sample the actual camera in the dev response only.
  const origin = await page.evaluate(() => location.origin)
  const results = []
  for (let id = 0; id < 4; id++) {
    const ctx = await page
      .context()
      .browser()
      .newContext({ viewport: { width: 1440, height: 880 }, deviceScaleFactor: 2 })
    const t = await ctx.newPage()
    const errors = []
    t.on('pageerror', (e) => errors.push(e.message))
    t.on('console', (e) => {
      if (e.type() === 'error' || e.text().includes('unavailable')) errors.push(e.text().slice(0, 240))
    })
    try {
      await t.addInitScript(
        (id) =>
          localStorage.setItem(
            'sky-sprint-v1',
            JSON.stringify({
              version: 2,
              prefs: { fullscreen: false, sound: true, invited: true, quality: 'auto', laps: 1 },
              club: { landings: id % 3 }
            })
          ),
        id
      )
      await t.route(/\/src\/sky\/world\.js(\?.*)?$/, async (route) => {
        const response = await route.fetch()
        const source = await response.text()
        const mark = 'function renderFrame() {'
        await route.fulfill({
          response,
          body: source.replace(mark, mark + ' window.observeFlight(race, camera,renderer.domElement);')
        })
      })
      await t.goto(origin)
      await t.waitForSelector('#slide')
      await t.evaluate(() => {
        const samples = (window.samples = [])
        let previous
        window.observeFlight = (r, camera, canvas) => {
          window.r = r
          const now = performance.now()
          const phase = r.done
            ? document.getElementById('replayStrip')
              ? 'highlights'
              : 'celebration'
            : r.phase
          if (previous) {
            previous.ms = now - previous.start
            previous.turn =
              phase === previous.phase || phase === 'approach'
                ? (camera.quaternion.angleTo(previous.orientation) * 180) / Math.PI
                : 0
          }
          previous = {
            start: now,
            metres: Math.round(r.distance),
            orientation: camera.quaternion.clone(),
            phase,
            lighting: canvas.dataset.lighting,
            width: canvas.width
          }
          samples.push(previous)
        }
        const canvases = new Set()
        window.showerCount = () => canvases.size
        new MutationObserver((records) => {
          for (const record of records)
            for (const node of record.addedNodes)
              if (node.classList?.contains('shower')) canvases.add(node)
        }).observe(document.body, { childList: true, subtree: true })
      })
      await t.click('#slide')
      await t.waitForSelector('#welcome', { state: 'detached' })
      await t.click('#routes button:nth-child(' + (id + 1) + ')')
      await t.click('#play')
      await t.waitForFunction(
        () => {
          const b = document.querySelector('#startNow')
          if (b && !b.hidden) b.click()
          return window.r && !document.querySelector('#loading')
        },
        null,
        { timeout: 22000 }
      )
      await t.keyboard.type('launch', { delay: 35 })
      await t.evaluate(() => {
        window.samples.length = 0
        const typing = setInterval(() => {
          if (r.phase === 'approach' || r.done) {
            clearInterval(typing)
            return
          }
          if (r.phase !== 'race') return
          const key = r.choice
            ? 'ArrowLeft'
            : r.held
              ? 'Enter'
              : !r.resting
                ? r.options[0]?.word?.[r.offset]
                : null
          if (key) window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
        }, 140)
      })
      await t.waitForFunction(() => r.phase === 'approach', null, { timeout: 110000 })
      await t.keyboard.type('land', { delay: 120 })
      await t.waitForSelector('#replayStrip strong', { timeout: 20000 })
      await t.waitForTimeout(1750)
      const summary = await t.evaluate(() => {
        const phases = {}
        for (const s of window.samples.slice(0, -1)) (phases[s.phase] ??= []).push(s)
        const stats = {}
        for (const [phase, list] of Object.entries(phases)) {
          const times = list.map((s) => s.ms).sort((a, b) => a - b)
          stats[phase] = {
            frames: times.length,
            p95: +times[Math.floor(times.length * 0.95)].toFixed(1),
            max: +times.at(-1).toFixed(1),
            over33: times.filter((t) => t > 33).length,
            peakTurn: +Math.max(...list.map((s) => s.turn)).toFixed(2)
          }
        }
        return {
          slowFrames: window.samples
            .filter((s) => s.ms > 33)
            .slice(0, 10)
            .map((s) => [s.phase, s.metres, Math.round(s.ms)]),
          words: r.words,
          style: r.landingStyle,
          canvases: window.showerCount(),
          lighting: [...new Set(window.samples.map((s) => s.width + ' ' + s.lighting))],
          stats
        }
      })
      if (
        !summary.words ||
        !summary.canvases ||
        summary.canvases >= summary.words ||
        !summary.stats.celebration?.peakTurn ||
        !summary.stats.highlights ||
        errors.length
      )
        throw Error(JSON.stringify({ id, summary, errors }))
      results.push({ id, ...summary })
    } finally {
      await ctx.close()
    }
  }
  return results
}
