import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Race } from '../src/sky/race.js'
import { bank, SpellingBee, readBook } from '../src/sky/spelling.js'

const type = (race, text) => {
  for (const c of text) race.type(c)
}
function begin(mode = 'rookie') {
  const r = new Race(2, mode, 'fox')
  r.advance(r.countdown)
  type(r, 'launch')
  return r
}

test('300 distinct clue and word pairs with 75 prompts per class', () => {
  assert.equal(bank.length, 300)
  assert.equal(new Set(bank.map((e) => e.word)).size, 300)
  for (const e of bank) {
    assert.match(e.word, /^[a-z]{3,12}$/)
    assert.ok(
      e.clue.length >= 5 &&
        !e.clue
          .toLowerCase()
          .split(/[^a-z]+/)
          .includes(e.word),
      e.word
    )
  }
  for (const mode of ['practice', 'rookie', 'racer', 'ace']) {
    const bee = new SpellingBee(mode)
    const words = Array.from({ length: 75 }, () => bee.next().word)
    assert.equal(new Set(words).size, 75)
  }
})
test('class masks hide at least one letter, a typo does not tell the child the answer', () => {
  for (const [i, mode] of ['practice', 'rookie', 'racer', 'ace'].entries()) {
    const r = begin(mode),
      bee = r.bee
    const mask = bee.mask(0, false)
    assert.ok(mask.includes('_'))
    assert.equal(mask.replaceAll('_', '').length, i === 0 ? Math.ceil(mask.length / 2) : 3 - i)
    assert.ok(bee.mask(0, true).includes('_'))
    const bad = r.options[0].word[0] === 'a' ? 'z' : 'a'
    r.type(bad)
    assert.equal(bee.mask(0, false), mask)
    r.type(bad)
    assert.equal(bee.offerHint, true)
    bee.hint(0)
    assert.ok(bee.mask(0, false).includes('_'))
  }
})
test('listening protects lift without freezing opponents, replay never resets the grace period', () => {
  const r = begin()
  r.lift = 0.87
  r.advance(0.75)
  assert.ok(r.lift >= 0.87)
  assert.ok(r.rivals.some((p) => p.distance > 0))
  for (let i = 0; i < 10; i++) {
    r.replay()
    r.advance(1)
  }
  assert.ok(r.rescues > 0)
})
test('mastery is per word, hints reset a run, mistakes get another chance', () => {
  const bee = new SpellingBee('racer')
  const w = bee.next().word
  bee.complete(false)
  assert.equal(bee.report.review.has(w), true)
  const next = new SpellingBee('racer', readBook(JSON.parse(JSON.stringify(bee.book))))
  const words = Array.from({ length: 6 }, () => next.next().word)
  assert.ok(words.includes(w))
  for (let i = 1; i <= 2; i++) {
    const round = new SpellingBee('racer', next.book)
    while (round.next().word !== w) {}
    round.complete(true)
    assert.equal(round.report.mastered, i === 2 ? 1 : 0)
  }
  assert.deepEqual(readBook({ unknown: 4000, broken: null }), {})
})

test('unavailable audio yields a usable clue and muted mask without exposing a complete word', async () => {
  const { AudioTrack } = await import('../src/sky/sound.js')
  const r = begin('ace')
  const audio = new AudioTrack()
  audio.pronounce(r.bee)
  assert.ok(r.bee.silent)
  assert.match(r.bee.mask(0), /^[a-z]_+/)
  assert.ok(r.bee.entry.clue)
})

test('a replay cancels its predecessor and cannot extend the listening window', async () => {
  const { AudioTrack } = await import('../src/sky/sound.js')
  const r = begin()
  const audio = new AudioTrack()
  const calls = []
  audio.enabled = true
  audio.ctx = {
    state: 'running',
    createBufferSource: () => ({
      start(...args) {
        calls.push(args)
      },
      stop() {
        calls.push('stop')
      },
      connect() {}
    })
  }
  audio.words = { level: 1, buffer: {} }
  audio.pronounce(r.bee)
  r.advance(0.25)
  const before = r.listening
  audio.pronounce(r.bee)
  assert.equal(calls[1], 'stop')
  assert.equal(calls[2][1], r.bee.entry.start / 1000)
  assert.equal(r.listening, before)
  audio.stop()
  assert.equal(calls.at(-1), 'stop')
})

test('requesting help with one blank gives just the missing letter, and spoils no keyboard keys', () => {
  const r = begin('practice')
  const bee = r.bee
  while (bee.mask(0).split('_').length > 2) bee.hint(0)
  const before = bee.mask(0)
  assert.equal(bee.hint(0), true)
  assert.equal(bee.extra, bee.entry.word[before.indexOf('_')])
  assert.equal(bee.mask(0), before)
})
test('an unfinished difficult word is kept for review at approach', () => {
  const r = begin()
  const word = r.bee.entry.word
  r.distance = r.length - 101
  r.speed = 22
  r.type(word[0] === 's' ? 'b' : 's')
  r.advance(0.4)
  assert.equal(r.phase, 'approach')
  assert.ok(r.bee.report.review.has(word))
  assert.equal(r.bee.book[word], 0)
  assert.equal(r.bee.report.completed, 0)
})
test('one replay while a pack loads works and a pause cancels pending speech', async () => {
  const { AudioTrack } = await import('../src/sky/sound.js')
  for (const pause of [false, true]) {
    const r = begin()
    const audio = new AudioTrack()
    let release,
      played = 0
    audio.enabled = true
    audio.ctx = {
      state: 'running',
      currentTime: 0,
      createBufferSource: () => ({
        start() {
          played++
        },
        connect() {}
      })
    }
    audio.words = {
      level: 1,
      ready: new Promise((resolve) => {
        release = resolve
      })
    }
    const pending = audio.pronounce(r.bee)
    if (pause) audio.stop()
    audio.words.buffer = {}
    release()
    await pending
    assert.equal(played, pause ? 0 : 1)
  }
})

test('a completed word is not immediately repeated even when the shuffled deck refills', () => {
  const bee = new SpellingBee('rookie')
  const last = bank[75]
  bee.deck = [last]
  bee.next()
  bee.complete(false)
  assert.equal(bee.lastWord, last.word)
  assert.notEqual(bee.next().word, last.word)
})

const spoken = (r) => r.events.filter((e) => e.name === 'speak')
const miss = (r) => r.type(r.bee.entry.word[r.offset] === 'a' ? 'x' : 'a')

test('a silent pause earns one automatic repeat, then manual replays only', () => {
  const r = begin()
  const original = r.bee.entry
  r.advance(r.listening + 2)
  r.paused = true
  r.advance(15)
  assert.equal(spoken(r).length, 1)
  r.paused = false
  r.advance(1.7)
  assert.deepEqual(
    spoken(r).map((e) => e.value),
    [original, original]
  )
  assert.equal(r.listening, 0)
  assert.equal(r.misses, 0)
  assert.equal(r.bee.assisted, false)
  r.advance(10)
  assert.equal(spoken(r).length, 2)
  r.replay()
  r.replay()
  assert.equal(spoken(r).length, 4)
})

test('two consecutive mistakes repeat the word after a beat without clearing correct letters', () => {
  const r = begin()
  r.advance(r.listening)
  const original = r.bee.entry
  miss(r)
  r.type(original.word[0])
  miss(r)
  r.advance(0.8)
  assert.equal(spoken(r).length, 1)
  miss(r)
  assert.equal(spoken(r).length, 1)
  r.advance(0.8)
  assert.equal(spoken(r).length, 2)
  assert.equal(r.offset, 1)
  assert.equal(r.misses, 3)
  miss(r)
  miss(r)
  r.advance(4)
  assert.equal(spoken(r).length, 2)
  type(r, original.word.slice(1))
  r.advance(r.glide + 0.05)
  assert.equal(spoken(r).length, 3)
  r.advance(r.listening + 3.7)
  assert.equal(spoken(r).length, 4)
})

test('correct progress cancels a pending mistake repeat and resets the idle wait', () => {
  const r = begin()
  const word = r.bee.entry.word
  r.advance(r.listening + 3)
  miss(r)
  miss(r)
  r.type(word[0])
  r.advance(3)
  assert.equal(spoken(r).length, 1)
  r.advance(0.7)
  assert.equal(spoken(r).length, 2)
})

test('manual replay, a muted game, and switching to approach do not cause a surprise echo', () => {
  for (const action of ['replay', 'mute', 'approach']) {
    const r = begin()
    r.advance(r.listening + 0.3)
    miss(r)
    miss(r)
    if (action === 'replay') r.replay()
    if (action === 'mute') r.bee.silent = true
    if (action === 'approach') {
      r.distance = r.length - 90
      r.speed = 24
    }
    r.advance(6)
    assert.equal(spoken(r).length, action === 'replay' ? 2 : 1)
  }
})
