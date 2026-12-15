async (page) => {
  const origin = await page.evaluate(() => location.origin)
  const ctx = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true })
  const t = await ctx.newPage()
  const check = (ok, msg) => {
    if (!ok) throw Error(msg)
  }
  const issues = []
  t.on('pageerror', (e) => issues.push(e.message))
  try {
    await t.addInitScript(() => {
      const play = HTMLMediaElement.prototype.play
      let first = true
      window.lines = []
      HTMLMediaElement.prototype.play = function (...args) {
        if (this instanceof HTMLVideoElement && first) {
          first = false
          return Promise.reject(new DOMException('Gesture required', 'NotAllowedError'))
        }
        if (this.src.endsWith('/moons.mp3')) window.lines.push(this)
        return play.apply(this, args)
      }
    })
    await t.goto(origin)
    const { x, y, width, height } = await t.locator('#slide').boundingBox()
    await t.mouse.move(x + height / 2, y + height / 2)
    await t.mouse.down()
    await t.mouse.move(x + width - height / 2, y + height / 2, { steps: 14 })
    await t.mouse.up()
    await t.waitForSelector('#welcome', { state: 'detached' })
    await t.tap('#story')
    await t.tap('#continueCup')
    await t.tap('#skipSchool')
    await t.waitForSelector('#playFilm', { timeout: 2200 })
    check(await t.evaluate(() => !window.lines.length), 'voice started despite blocked autoplay')
    await t.tap('#playFilm')
    await t.waitForFunction(
      () => document.querySelector('#movie video')?.currentTime > 0.5 && window.lines.length === 1
    )
    await t.evaluate(() => document.querySelector('#movie video').pause())
    await t.waitForTimeout(520)
    check(await t.evaluate(() => window.lines[0].paused), 'voice continued while stalled')
    await t.evaluate(() => document.querySelector('#movie video').play())
    await t.waitForFunction(() => !window.lines[0].paused, null, { timeout: 2500 })
    const video = await t.locator('#movie video').elementHandle()
    await t.tap('#skipFilm')
    await t.waitForSelector('#loading')
    check(
      await video.evaluate((v) => !v.isConnected && !v.hasAttribute('src') && v.paused),
      'video resource left active'
    )
    check(
      await t.evaluate(() => window.lines.every((a) => a.paused && !a.hasAttribute('src'))),
      'voice resource left active'
    )
    check(!issues.length, issues.join(' '))
    return 'autoplay recovery, mid-shot stall, voice resume and skip cleanup passed'
  } finally {
    await ctx.close()
  }
}
