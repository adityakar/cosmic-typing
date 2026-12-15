async (page) => {
  // Observe the actual buffer starts, including an immediate power selection.
  const origin = await page.evaluate(() => location.origin)
  const results = []
  for (const track of [1, 2]) {
    const ctx = await page
      .context()
      .browser()
      .newContext({ viewport: { width: 1280, height: 780 } })
    const t = await ctx.newPage()
    const errors = []
    t.on('pageerror', (e) => errors.push(e.message))
    try {
      await t.goto(origin)
      await t.waitForSelector('#slide')
      await t.evaluate(async () => {
        const module = (name) =>
          import(
            performance.getEntriesByType('resource').find((e) => e.name.includes('/sky/' + name + '.js'))
              .name
          )
        const { Race } = await module('race')
        const { AudioTrack } = await module('sound')
        const original = Race.prototype.advance
        Race.prototype.advance = function (dt) {
          window.r = this
          original.call(this, dt)
        }
        const prepare = AudioTrack.prototype.prepareEngine
        AudioTrack.prototype.prepareEngine = function () {
          window.track = this
          prepare.call(this)
        }
        window.heard = []
        const start = AudioBufferSourceNode.prototype.start
        AudioBufferSourceNode.prototype.start = function (...args) {
          for (const name of ['mystery', 'ready'])
            if (this.buffer && this.buffer === window.track?.effects.get(name))
              window.heard.push([name, performance.now()])
          return start.apply(this, args)
        }
      })
      await t.click('#welcomeFull')
      await t.click('#slide')
      await t.waitForSelector('#welcome', { state: 'detached' })
      await t.click('#routes button:nth-child(' + (track + 1) + ')')
      await t.click('#play')
      await t.click('#skipSchool')
      await t.click('#startNow')
      await t.waitForSelector('#target')
      await t.keyboard.type('launch')
      await t.waitForFunction(() => window.r?.phase === 'race')
      for (let round = 0; round < 2; round++) {
        for (let n = 0; n < (track === 1 ? 2 : 3); n++) {
          await t.waitForSelector('#target')
          await t.keyboard.type(await t.evaluate(() => r.options[0].word))
        }
        await t.waitForFunction(() => r.choice || r.timed)
        await t.keyboard.press('ArrowLeft')
        if (track === 1) await t.keyboard.type(await t.evaluate(() => r.options[0].word))
        await t.waitForSelector('#item:enabled')
        await t.keyboard.press('Space')
      }
      const lines = await t.evaluate(() => heard.map(([name]) => name))
      if (lines.join() !== 'mystery,ready,mystery,ready' || errors.length)
        throw Error(JSON.stringify({ track, lines, errors }))
      results.push({ track, lines })
    } finally {
      await ctx.close()
    }
  }
  return results
}
