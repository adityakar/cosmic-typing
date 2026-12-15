async (page) => {
  const origin = await page.evaluate(() => location.origin)
  const ctx = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1240, height: 780 } })
  const t = await ctx.newPage()
  const check = (ok, why) => {
    if (!ok) throw Error(why)
  }
  const issues = []
  t.on('pageerror', (e) => issues.push(e.message))
  try {
    await t.addInitScript(() => {
      if (!localStorage.getItem('sky-sprint-v1'))
        localStorage.setItem(
          'sky-sprint-v1',
          JSON.stringify({
            version: 2,
            prefs: { invited: true, mode: 'rookie', fullscreen: false, laps: 1 },
            club: { races: 2, streak: 2, last: 'rookie' }
          })
        )
    })
    await t.goto(origin)
    await t.waitForSelector('#slide')
    await t.click('#slide')
    await t.waitForSelector('#welcome', { state: 'detached' })
    await t.evaluate(async () => {
      const { Race } = await import(
        performance.getEntriesByType('resource').find((e) => e.name.includes('/sky/race.js')).name
      )
      const advance = Race.prototype.advance
      Race.prototype.advance = function (dt) {
        window.r = this
        advance.call(this, dt)
      }
    })
    await t.click('#play')
    await t.click('#startNow')
    await t.waitForSelector('#target')
    await t.keyboard.type('launch')
    await t.waitForFunction(() => window.r?.phase === 'race')
    // Set up a late cinematic and verify the resulting actual highlight reel.
    await t.evaluate(() => {
      r.distance = 400
      r.speed = 18
      r.lastHit = r.time
      r.rivals[0].distance = 407
      r.rivals[1].distance = 389
      r.award('rocket')
    })
    await t.keyboard.press('Space')
    await t.waitForFunction(() => r.highlights === 1, null, { timeout: 5500 })
    await t.waitForTimeout(2150)
    await t.evaluate(() => {
      r.distance = 821.99
      r.speed = 17
      r.lastHit = r.time
    })
    await t.waitForFunction(() => r.phase === 'approach')
    await t.keyboard.type('land')
    await t.waitForSelector('#promote', { timeout: 18000 })
    await t.click('#watch')
    await t.waitForFunction(
      () => document.querySelector('#replayStrip strong')?.textContent === 'Epic spinout',
      null,
      { timeout: 16000 }
    )
    await t.waitForTimeout(1400)
    await t.screenshot({ path: '.playwright-cli/club-action.jpg' })
    await t.waitForSelector('#replayStrip', { state: 'detached', timeout: 3500 })
    await t.click('#promote')
    await t.click('#homeBtn')
    await t.click('#hangar')
    await t.click('[data-trail="1"]')
    check(await t.isDisabled('[data-trail="2"]'), 'locked trail')
    await t.click('#ready')
    await t.reload()
    await t.click('#slide')
    await t.waitForSelector('#welcome', { state: 'detached' })
    check((await t.locator('#mode').textContent()).includes('Racer'), 'class invitation')
    await t.click('#hangar')
    check(
      (await t.getAttribute('[data-trail="1"]', 'aria-pressed')) === 'true',
      'trail selection did not persist'
    )
    check(!issues.length, issues.join(' '))
    return 'epic final replay, class promotion and trail lock and save passed'
  } finally {
    await ctx.close()
  }
}
