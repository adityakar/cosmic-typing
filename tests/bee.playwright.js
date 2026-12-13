async (page) => {
  const check = (ok, message) => {
    if (!ok) throw new Error(message)
  }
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
  await page.waitForSelector('#target')
  check(!(await page.locator('#deck .mark').count()), 'revealed launch key')
  await page.keyboard.type('launch')
  await page.waitForSelector('#instructions.bee')
  const initial = await page.locator('#target').textContent()
  check(initial.includes('_'), 'spelling exposed')
  check(!(await page.locator('#deck .mark').count()), 'revealed spelling key')
  await page.click('#listen')
  const wrong = initial[0] === 'a' ? 'z' : 'a'
  await page.keyboard.type(wrong + wrong)
  check(await page.locator('#clue.offer').count(), 'no help after two errors')
  await page.click('#clue')
  check(initial !== (await page.locator('#target').textContent()), 'hint did not help')
  await page.click('#sound')
  check(await page.locator('#context').isVisible(), 'muted without clue')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await page.waitForSelector('#play')
  return 'Bee controls, hints, mute, pause and home passed'
}
