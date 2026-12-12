async (page) => {
  const check = (condition, failure) => {
    if (!condition) throw Error(failure)
  }
  const failures = []
  const origin = await page.evaluate(() => location.origin)
  page.on('pageerror', (error) => failures.push(error.message))
  page.on('response', (r) => {
    if (r.status() >= 400 || !r.url().replace('blob:', '').startsWith(origin))
      failures.push([r.url(), r.status()])
  })
  const press = (key) => page.keyboard.press(key)
  const word = () => page.locator('#target').textContent()
  const results = []
  await page.reload()
  await page.click('#hangar')
  await page.click('#ready')
  await press('Enter')
  await page.waitForSelector('#target',{timeout:2500})
  await press('Escape')
  await page.click('#homeBtn')
  await page.locator('#routes button').nth(1).focus()
  await press('Enter')
  await page.waitForSelector('canvas')
  check((await page.locator('#hud').innerText()).includes('Sunset Canyon'), 'focused course')
  await press('Escape')
  await page.click('#homeBtn')
  await press('ArrowLeft')
  await press('Enter')
  await page.waitForSelector('#target')
  check((await word()) === 'sun', 'first word')
  await press('x')
  check((await page.locator('#hint').textContent()).includes('s'), 'missing hint')
  await press('Escape')
  await press('s')
  check((await page.locator('.correct').count()) === 0, 'typed through pause')
  await press('Enter')
  for (let level = 0; level < 3; level++) {
    await page.waitForSelector('#scene canvas')
    for (let i = 0; i < 15; i++) {
      const prompt = i === 7 && level !== 2 ? await page.locator('#second').textContent() : await word()
      check(prompt.length > 0, 'empty gate ' + i)
      await page.keyboard.type(prompt, { delay: 35 })
      check((await page.locator('#count').innerText()) === i + 1 + ' / 15', 'stalled at ' + prompt)
    }
    await page.waitForSelector('#next')
    check(await page.locator('#next').evaluate((el) => el === document.activeElement), 'focus after flight')
    check((await page.locator('.awards .lit').count()) === 3, 'incomplete stars')
    results.push(await page.locator('dialog').innerText())
    if (level === 0 && (await page.locator('#wear').count())) {
      await page.click('#wear')
      await page.focus('#next')
    }
    await press('Enter')
  }
  await page.reload()
  await page.waitForSelector('#routes')
  check((await page.locator('#routes .lit').count()) === 9, 'stored progress')
  for (const pilot of ['pip', 'luna', 'fox']) {
    await page.click('#hangar')
    await page.click('[data-pilot="' + pilot + '"]')
    await page.click('#ready')
    await page.click('#routes button:nth-child(2)')
    await page.click('#play')
    await page.waitForSelector('#scene canvas')
    check((await page.locator('#pip').innerText()) === (pilot === 'pip' ? 'Kit' : 'Pip'), 'wrong rival')
    await press('Escape')
    await page.click('#homeBtn')
  }
  check(!failures.length, JSON.stringify(failures))
  await page.click('#options')
  await page.click('a[href*="classic"]')
  await page.waitForSelector('#game-canvas')
  check((await page.title()).includes('Space Typing Adventure'),'classic unavailable')
  return results
}
