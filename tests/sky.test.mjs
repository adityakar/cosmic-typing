import { test } from 'node:test'
import assert from 'node:assert/strict'
import { keyLetter, records, unlocked } from '../src/sky/flight.js'

test('ignore held letters, composition, shortcuts and punctuation', () => {
  for (const flag of ['repeat', 'ctrlKey', 'metaKey', 'altKey', 'isComposing']) {
    assert.equal(keyLetter({ key: 's', [flag]: true }), '')
  }
  for (const key of [' ', 'Backspace', '1', '?', 'Enter']) assert.equal(keyLetter({ key }), '')
  assert.equal(keyLetter({ key: 'X', shiftKey: true }), 'x')
})
test('finishing each route unlocks its own paint job even when played out of order', () => {
  const best = [null, { stars: 3 }, { stars: 0 }]
  assert.ok(unlocked(0, best))
  assert.ok(!unlocked(1, best))
  assert.ok(unlocked(2, best))
  assert.ok(!unlocked(3, best))
  assert.ok(!unlocked(4, best))
})

test('the hangar keeps pilots locked until their own course is complete and avoids duplicate rivals', async () => {
  const { canFly, rivalFor } = await import('../src/sky/flight.js')
  assert.ok(canFly('fox', []))
  assert.ok(!canFly('pip', [{ stars: 3 }]))
  assert.ok(canFly('pip', [null, { stars: 3 }]))
  assert.ok(!canFly('unknown', []))
  assert.ok(canFly('luna', [null, null, { stars: 3 }]))
  assert.equal(rivalFor('pip'), 'fox')
  assert.equal(rivalFor('fox'), 'pip')
  assert.equal(rivalFor('luna'), 'pip')
})

test('fullscreen responds to a gesture, tracks exit, and handles policy refusal', async () => {
  const { toggleDisplay } = await import('../src/sky/screen.js')
  const doc = {
    fullscreenEnabled: true,
    documentElement: {
      async requestFullscreen(options) {
        assert.equal(options.navigationUI, 'hide')
        doc.fullscreenElement = this
      }
    },
    async exitFullscreen() {
      doc.fullscreenElement = null
    }
  }
  assert.equal(await toggleDisplay(doc), 'entered')
  assert.equal(await toggleDisplay(doc), 'exited')
  doc.documentElement.requestFullscreen = async () => {
    throw Error('denied')
  }
  assert.equal(await toggleDisplay(doc), 'denied')
  doc.fullscreenEnabled = false
  assert.equal(await toggleDisplay(doc), 'unavailable')
})
