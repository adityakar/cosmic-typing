import { test } from 'node:test'
import assert from 'node:assert/strict'
import { course, Flight, keyLetter, records, unlocked } from '../src/sky/flight.js'

test('three courses build up to a real program', () => {
  for (const id of [0, 1, 2]) {
    const words = course(id).map((g) => g.word)
    assert.equal(words.length, 15)
    assert.ok(words.every((w) => /^[a-z]+$/.test(w)))
    if (id < 2) assert.equal(new Set(words).size, 15)
    if (!id) assert.ok(words.every((w) => w.length <= 4))
    if (id === 1) assert.ok(words.every((w) => w.length >= 4))
  }
})
test('ignore held letters, composition, shortcuts and punctuation', () => {
  for (const flag of ['repeat', 'ctrlKey', 'metaKey', 'altKey', 'isComposing']) {
    assert.equal(keyLetter({ key: 's', [flag]: true }), '')
  }
  for (const key of [' ', 'Backspace', '1', '?', 'Enter']) assert.equal(keyLetter({ key }), '')
  assert.equal(keyLetter({ key: 'X', shiftKey: true }), 'x')
})
test('a miss preserves progress, breaks clean words and counts towards accuracy', () => {
  const f = new Flight(0)
  f.type('s', 10)
  assert.equal(f.type('x', 11), 'miss')
  assert.equal(f.offset, 1)
  assert.equal(f.hint, 'u')
  f.type('u', 12)
  assert.equal(f.hint, '')
  assert.equal(f.type('n', 13), 'gate')
  assert.equal(f.streak, 0)
  assert.equal(f.stats(13).accuracy, 75)
  for (let i = 0; i < 3; i++) for (const key of f.gate.word) f.type(key, 14)
  assert.equal(f.streak, 3)
})
test('paused and preflight time do not count, final stats freeze', () => {
  const f = new Flight(0)
  f.pause(1)
  f.resume(20)
  f.type('s', 1000)
  f.pause(2000)
  f.type('u', 3000)
  assert.equal(f.offset, 1)
  f.resume(62000)
  f.type('u', 63000)
  f.type('n', 64000)
  assert.equal(f.stats(64000).wpm, 12)
  while (!f.done) for (const k of f.gate.word) f.type(k, 69000)
  const end = f.stats(69000)
  f.type('x', 90000)
  assert.deepEqual(f.stats(100000), end)
  assert.equal(end.stars, 3)
  assert.deepEqual(records({ wpm: 999, accuracy: 80 }, end), {
    wpm: 999,
    accuracy: 100,
    stars: 3,
    score: end.score
  })
})
test('both branches execute, repeat rolls twice and orbit persists to finish', () => {
  const f = new Flight(2)
  const side = f.gate.star
  assert.ok(['left', 'right'].includes(side))
  const next = (word) => {
    assert.equal(f.gate.word, word)
    for (const key of word) f.type(key, 100)
  }
  const branch = () => 'if then left else right'.split(' ').forEach(next)
  branch()
  assert.equal(f.action, side)
  next('repeat')
  next('spin')
  assert.equal(f.action, 'double')
  next('clone')
  assert.equal(f.wingmen, true)
  next('forever')
  next('orbit')
  assert.equal(f.orbit, true)
  assert.notEqual(f.gate.star, side)
  branch()
  assert.ok(f.orbit && f.done)
  assert.equal(f.action, side === 'left' ? 'right' : 'left')
})

function typeGate(f, word = f.gate.word) {
  for (const letter of word) f.type(letter, 1000)
}

test('first letter steers forks and locks the choice until completion', () => {
  for (const id of [0, 1]) {
    const f = new Flight(id)
    while (!f.gate.options) typeGate(f)
    const [safe, risky] = f.gate.options
    assert.notEqual(safe.word[0], risky.word[0])
    f.type('x', 1000)
    assert.ok(f.choosing)
    f.type(risky.word[0], 1000)
    assert.ok(!f.choosing)
    assert.equal(f.gate.word, risky.word)
    typeGate(f, risky.word.slice(1))
    assert.equal(f.action, 'right')
    assert.equal(f.turbo, 3)
    const start = f.score
    typeGate(f)
    assert.equal(f.score - start, 2 * 110)
    typeGate(f)
    typeGate(f)
    assert.equal(f.turbo, 0)
  }
})
test('shield saves one streak but never hides errors in accuracy', () => {
  const f = new Flight(0)
  while (!f.choosing && !f.done) typeGate(f)
  typeGate(f)
  assert.equal(f.action, 'left')
  assert.equal(f.shield, true)
  f.type('!', 1000)
  assert.equal(f.shield, false)
  assert.equal(f.streak, 4)
  assert.ok(f.stats(1000).accuracy < 100)
  f.type('!', 1000)
  assert.equal(f.streak, 0)
})

test('Pip flies only in the canyon and matches recent typing speed with a head start for the child', () => {
  assert.equal(new Flight(0).rival, null)
  assert.equal(new Flight(2).rival, null)
  const f = new Flight(1, 20)
  assert.equal(f.rival.pace, 18)
  assert.equal(f.race(100000).pip, 0)
  f.type(f.gate.word[0], 100000)
  assert.equal(f.race(100000).lead, 1)
  f.pause(102000)
  assert.equal(f.race(200000).lead, -2)
  f.resume(202000)
  assert.equal(f.race(204000).lead, -5)
  while (!f.done) typeGateAt(f, 205000)
  assert.equal(f.race(999999).won, true)
  assert.equal(f.race(999999).player, 1)
})
function typeGateAt(f, now) {
  for (const letter of f.gate.word) f.type(letter, now)
}
test('a slower typist can still finish after Pip and cannot lose their stars', () => {
  const f = new Flight(1)
  typeGateAt(f, 1000)
  while (!f.done) typeGateAt(f, 600000)
  assert.equal(f.race(600000).won, false)
  assert.equal(f.stats().stars, 3)
})

test('finishing each route unlocks its own paint job even when played out of order', () => {
  const best = [null, { stars: 3 }, { stars: 2 }]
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
