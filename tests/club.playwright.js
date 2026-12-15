async (page) => {
  const origin = await page.evaluate(() => location.origin)
  const c = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1280, height: 790 } })
  const t = await c.newPage(),
    issues = []
  const check = (ok, msg) => {
    if (!ok) throw Error(msg)
  }
  t.on('pageerror', (e) => issues.push(e.message))
  try {
    await t.addInitScript(() => {
      if (!localStorage.getItem('sky-sprint-v1'))
        localStorage.setItem(
          'sky-sprint-v1',
          JSON.stringify({
            prefs: { invited: true, fullscreen: false, mode: 'rookie' },
            cup: [2, 1, 1],
            club: { races: 5 },
            version: 2
          })
        )
    })
    await t.goto(origin)
    await t.click('#slide')
    await t.waitForSelector('#welcome', { state: 'detached' })
    await t.click('#story')
    check(await t.isDisabled('[data-chapter="3"]'), 'missing gold did not lock Blaze')
    check(await t.isEnabled('[data-chapter="2"]'), 'earned chapter lost')
    await t.click('[data-chapter="1"]')
    await t.waitForSelector('#movie video')
    await t.waitForSelector('#loading')
    const overlap = await t.evaluate(
      () => !!document.querySelector('#movie.departing') && !!document.querySelector('#loading img')
    )
    check(overlap, 'no overlap while the movie hands off to loading')
    await t.waitForSelector('#movie', { state: 'detached' })
    await t.click('#startNow')
    await t.waitForSelector('#target')
    await t.keyboard.press('Escape')
    await t.click('#homeBtn')
    await t.click('#routes button:last-child')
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
    await t.keyboard.type('go')
    await t.waitForFunction(() => window.r?.options[0]?.word === 'full speed')
    await t.evaluate(() => r.award('shield'))
    await t.keyboard.type('full')
    await t.keyboard.press('Space')
    check(await t.evaluate(() => r.offset === 5 && r.held === 'shield'), 'gap consumed shield')
    await t.keyboard.press('Space')
    check(await t.evaluate(() => r.held === 'shield'), 'double Space consumed shield')
    await t.waitForTimeout(320)
    await t.keyboard.press('Space')
    check(await t.evaluate(() => !r.held && r.shield > 0 && r.misses === 0), 'Space did not activate')
    await t.keyboard.type('speed')
    await t.evaluate(() => r.award('boost'))
    await t.keyboard.press('Enter')
    check(await t.evaluate(() => !r.held && r.boost > 0), 'Enter on glide')
    check(!issues.length, issues.join(','))
    return 'gold locks, Quick Race, movie handoff and contextual Space passed'
  } finally {
    await c.close()
  }
}
