async (page) => {
  // Use a fresh profile. Complete the lesson with only the touch keyboard.
  const check = (ok, message) => {
    if (!ok) throw Error(message)
  }
  const phone = await page
    .context()
    .browser()
    .newContext({
      viewport: { width: 873, height: 393 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce'
    })
  try {
    const tab = await phone.newPage()
    const errors = []
    tab.on('pageerror', (error) => errors.push(error.message))
    await tab.goto(page.url())
    await tab.tap('#welcomeSound')
    const { x, y, width, height } = await tab.locator('#slide').boundingBox()
    await tab.mouse.move(x + height / 2, y + height / 2)
    await tab.mouse.down()
    await tab.mouse.move(x + width - height / 2, y + height / 2, { steps: 10 })
    await tab.mouse.up()
    await tab.waitForSelector('#welcome', { state: 'detached' })
    await tab.tap('#story')
    await tab.tap('#continueCup')
    await tab.tap('#lesson')
    await tab.tap('#startNow')
    const type = async (word) => {
      for (const letter of word) await tab.tap('[data-key=' + letter + ']')
    }
    await tab.waitForSelector('#target')
    await type('launch')
    await tab.waitForFunction(() => document.querySelector('#target')?.textContent === 'sun')
    const used = []
    const start = Date.now()
    while (Date.now() - start < 110000) {
      await tab.waitForSelector('#startRace,#target,#item:enabled,#picks button')
      if (await tab.locator('#startRace').count()) break
      if (await tab.locator('#picks button').count()) {
        await tab.tap('[data-kind=shield]')
      } else if (await tab.locator('#item').isEnabled()) {
        used.push(await tab.locator('#item').getAttribute('data-power'))
        await tab.tap('#item')
      } else {
        const word = await tab.locator('#target').textContent()
        await type(word)
        if (word === 'land') {
          await tab.waitForSelector('#startRace')
          break
        }
      }
    }
    check(used.join(',') === 'shield,boost,rocket', 'three powers in the chosen order')
    check(await tab.locator('#startRace').isVisible(), 'graduation')
    const saved = await tab.evaluate(() => JSON.parse(localStorage.getItem('sky-sprint-v1')))
    check(saved.prefs.wings && !saved.best.length, 'school award or record isolation')
    check((await tab.locator('#startRace').textContent()).includes('Story'), 'missing story return')
    await tab.tap('#startRace')
    await tab.waitForSelector('#movie .picture[data-shot=champ]')
    await tab.tap('#skipFilm')
    await tab.tap('#startNow')
    await tab.waitForSelector('#target')
    await tab.tap('#options')
    await tab.tap('#homeBtn')
    await tab.waitForSelector('#school.graduate')
    check(!errors.length, errors.join(','))
    return { used, graduated: saved.prefs.wings }
  } finally {
    await phone.close()
  }
}
