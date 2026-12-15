async (page) => {
  const check = (ok, text) => {
    if (!ok) throw Error(text)
  }
  const failures = []
  const origin = await page.evaluate(() => location.origin)
  page.on('console', (msg) => {
    if (msg.type() === 'error') failures.push(msg.text())
  })
  page.on('pageerror', (error) => failures.push(error.message))
  page.on('response', (r) => {
    if (r.status() >= 400 || !r.url().replace('blob:', '').startsWith(origin))
      failures.push([r.url(), r.status()])
  })
  const press = (key) => page.keyboard.press(key)
  const prompt = () => page.locator('#target').textContent()
  const results = []
  // This Playwright check runs against the Vite development server.
  const dictionary = await page.evaluate(async () => {
    const { bank } = await import('/src/sky/word-bank.js')
    return Object.fromEntries(bank.map(({ word, clue }) => [clue, word]))
  })
  check(
    await page.evaluate(() => !localStorage.getItem('sky-sprint-v1')),
    'Use a fresh browser profile for this test'
  )
  await page.reload()
  await page.click('#welcomeFull')
  await page.click('#welcomeSound')
  await page.focus('#slide')
  await press('Enter')
  await page.waitForSelector('#welcome', { state: 'detached' })
  check(await page.evaluate(() => document.activeElement.id === 'play'), 'Play should receive focus')
  await page.getByRole('button', { name: 'Hangar', exact: true }).waitFor()
  await page.click('#laps')
  await page.click('[data-laps="3"]')
  check((await page.locator('#laps').innerText()) === '3 laps', 'laps chooser')
  await page.click('#mode')
  await press('ArrowDown')
  await press('Enter')
  check((await page.locator('#mode').textContent()).includes('Racer'), 'class selection')
  await page.reload()
  for (const choice of ['#welcomeSound', '#welcomeFull']) {
    check((await page.getAttribute(choice, 'aria-pressed')) === 'false', 'opening preferences')
  }
  await page.click('#welcomeSound')
  await page.click('#slide')
  await page.waitForSelector('#welcome', { state: 'detached' })
  check((await page.locator('#mode').textContent()).includes('Racer'), 'class persistence')
  await page.click('#mode')
  await page.click('[data-mode=rookie]')
  check((await page.locator('#laps').innerText()) === '3 laps', 'lap persistence')
  await page.click('#laps')
  await page.click('[data-laps="2"]')
  await page.click('#hangar')
  await page.waitForSelector('#turntable canvas')
  await page.click('#turntable .tabs button:last-child')
  await page.waitForSelector('#standin', { state: 'hidden' })
  await page.click('#ready')
  await press('Enter')
  await page.click('#skipSchool')
  await page.click('#startNow')
  await page.waitForSelector('#scene canvas')
  await page.waitForSelector('#target')
  check((await prompt()) === 'launch', 'unexpected first prompt')
  await press('Escape')
  await page.route(
    '**/isle.glb',
    async (route) => {
      await page.waitForTimeout(650)
      await route.continue()
    },
    { times: 1 }
  )
  await page.click('#restart')
  await page.waitForSelector('#loading img', { state: 'visible', timeout: 3000 })
  check(
    await page
      .locator('#loading')
      .innerText()
      .then((t) => t.includes('Breezy Isles')),
    'loading scene'
  )
  await page.waitForSelector('#scene canvas')
  await page.waitForSelector('#target')
  check(await page.locator('#start').isVisible(), 'word not visible during countdown')
  check((await page.innerText('#engine')).includes('Type now'), 'missing immediate typing cue')
  await page.keyboard.type('launch', { delay: 110 })
  check((await page.innerText('#engine')).includes('Engine ready'), 'missing readiness')
  check((await page.innerText('#hint')) === 'Takeoff in', 'missing wait instruction')
  await page.waitForFunction(() => document.querySelector('#target')?.textContent === 'sun')
  await page.waitForFunction(
    () => document.querySelector('#announcer').textContent.includes('Type to launch'),
    null,
    { timeout: 15000 }
  )
  check((await page.locator('#target').textContent()) === 'sun', 'rescue lost word')
  await press('x')
  check((await page.locator('#hint').textContent()).includes('s'), 'key hint')
  await press('Escape')
  await press('s')
  check((await page.locator('.correct').count()) === 0, 'typed through pause')
  await press('Enter')
  for (let level = 0; level < 3; level++) {
    await page.waitForSelector('#scene canvas')
    await page.waitForSelector('#target')
    if (level > 0) {
      await page.keyboard.type('launch', { delay: 180 })
      await page.waitForFunction(() => document.querySelector('#start')?.hidden)
    }
    let landed = false
    let awards = 0,
      choices = 0
    const limit = Date.now() + 240000
    while (!(await page.locator('#next').isVisible()) && Date.now() < limit) {
      if (await page.locator('#picks').isVisible()) {
        check(level !== 1, 'Unexpected free power in Canyon')
        if (choices++ % 2) await press('ArrowRight')
        else await page.click('.powerCard:first-child')
        continue
      }
      if (!(await page.locator('#target').count())) {
        await page.waitForTimeout(90)
        continue
      }
      if (await page.locator('#item').isEnabled()) {
        check((await page.locator('#item').innerText()).includes('READY!'), 'missing ready indicator')
        await press('Space')
        check(await page.locator('#item').isDisabled(), 'item was not spent')
        awards++
      }
      const fork = await page.locator('#second').count()
      if (fork) {
        check(level === 1, 'Unexpected typing fork')
        await page.click('[data-choice="' + (choices++ % 2) + '"]')
        check(await page.locator('#item').isDisabled(), 'Tapping gave an unearned power')
      }
      let word = await prompt()
      if (word.includes('_')) {
        check(level === 2, 'unexpected spelling prompt')
        word = dictionary[await page.locator('#context').textContent()]
        check(!!word, 'unknown spelling clue')
        await page.waitForTimeout(820)
      }
      if (word === 'land') {
        landed = true
        await page.keyboard.type(word, { delay: 225 })
        await page.waitForSelector('#next')
        break
      }
      check(word.length > 0, 'no prompt')
      await page.keyboard.type(word, { delay: 178 })
    }
    await page.waitForSelector('#next')
    check(landed, 'missing landing prompt')
    check(choices >= 1 && awards >= 1, 'no power-up collected')
    check(
      await page.locator('#next').evaluate((el) => el === document.activeElement),
      'incorrect result focus'
    )
    if (level === 2) {
      check(await page.locator('.report').isVisible(), 'missing spelling report')
      check((await page.locator('#next').innerText()).trim() === 'Home', 'last flight returns home')
      check(
        await page.evaluate(
          () => Object.keys(JSON.parse(localStorage.getItem('sky-sprint-v1')).book).length > 0
        ),
        'empty notebook'
      )
    } else check((await page.locator('#homeBtn').innerText()).trim() === 'Home', 'missing Home button')
    if (level === 0 && (await page.locator('#watch').count())) {
      await page.click('#watch')
      await page.waitForSelector('#replayStrip button')
      await page.waitForTimeout(1500)
      await press('Escape')
      await page.waitForTimeout(300)
      check(await page.locator('#next').isVisible(), 'Escape skipped results')
    }
    results.push({ awards, choices, text: await page.locator('dialog').innerText() })
    await press('Enter')
  }
  await page.reload()
  await press('Enter')
  await page.waitForSelector('#welcome', { state: 'detached' })
  await page.waitForSelector('#routes')
  check((await page.locator('#routes .lit').count()) >= 3, 'lost route awards')
  await page.click('#hangar')
  for (const pilot of ['pip', 'luna', 'fox']) {
    await page.click('[data-pilot="' + pilot + '"]')
    check((await page.locator('#ready').innerText()) === 'Ready', 'locked pilot ' + pilot)
  }
  check(!failures.length, JSON.stringify(failures))
  return results
}
