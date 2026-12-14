async (page) => {
  const check = (ok, message) => {
    if (!ok) throw new Error(message)
  }
  // Observe the real decoded spelling segments, not just the UI indicator.
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start
    window.readings = []
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.duration > 30 && args.length === 3) window.readings.push(args.slice(1))
      return start.apply(this, args)
    }
  })
  await page.reload()
  await page.click('#welcomeFull')
  await page.click('#slide')
  await page.waitForSelector('#welcome', { state: 'detached' })
  check(await page.locator('img[alt="Krishvik.com"]').count(), 'home logo missing')
  await page.click('#routes button:nth-child(3)')
  await page.click('#options')
  await page.check('input[name="keys"]')
  await page.click('.close')
  await page.click('#play')
  await page.click('#skipSchool')
  await page.click('#startNow')
  await page.waitForSelector('#target')
  check(!(await page.locator('#deck .mark').count()), 'revealed launch key')
  await page.keyboard.type('launch')
  await page.waitForSelector('#instructions.bee')
  const initial = await page.locator('#target').textContent()
  check(initial.includes('_'), 'spelling exposed')
  check(!(await page.locator('#deck .mark').count()), 'revealed spelling key')
  await page.waitForFunction(() => window.readings.length === 2, null, { timeout: 6500 })
  const reads = await page.evaluate(() => window.readings)
  check(JSON.stringify(reads[0]) === JSON.stringify(reads[1]), 'automatically repeated a different word')
  const wrong = initial[0] === 'a' ? 'z' : 'a'
  await page.keyboard.type(wrong + wrong)
  check(await page.locator('#clue.offer').count(), 'no help after two errors')
  await page.waitForTimeout(870)
  check(await page.evaluate(() => window.readings.length === 2), 'repeated more than once')
  await page.click('#listen')
  await page.waitForFunction(() => window.readings.length === 3, null, { timeout: 1800 })
  await page.click('#clue')
  check(initial !== (await page.locator('#target').textContent()), 'hint did not help')
  await page.click('#sound')
  check(await page.locator('#context').isVisible(), 'muted without clue')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await page.waitForSelector('#play')
  return 'Bee controls, hints, mute, pause and home passed'
}
