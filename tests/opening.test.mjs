import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Race } from '../src/sky/race.js'

function grid(word) {
  const r = new Race(0, 'rookie', 'fox')
  for (const k of word) r.type(k)
  return r
}

test('a clean launch revs in stages and only boosts after the fixed green light', () => {
  const r = grid('launch')
  assert.deepEqual(
    r.events.filter((e) => e.name === 'starter').map((e) => e.value),
    [1, 4, 6]
  )
  assert.equal(r.ready, true)
  assert.equal(r.boost, 0)
  r.paused = true
  r.advance(12)
  assert.equal(r.countdown, 7)
  r.paused = false
  r.advance(6.9)
  assert.equal(r.distance, 0)
  r.advance(0.2)
  assert.ok(r.boost > 1 && r.boost < 1.2)
  assert.equal(r.events.filter((e) => e.name === 'perfect').length, 1)
  r.advance(1.2)
  assert.equal(r.boost, 0)
})

test('a corrected or late word starts the plane normally with no bonus', () => {
  for (const r of [grid('lxaunch'), grid('laun')]) {
    r.advance(8)
    if (!r.distance) for (const k of 'ch') r.type(k)
    assert.equal(r.phase, 'race')
    assert.equal(r.boost, 0)
    assert.equal(
      r.events.some((e) => e.name === 'perfect'),
      false
    )
    assert.equal(r.events.filter((e) => e.name === 'starter' && e.value === 6).length, 1)
    assert.equal(r.misses, 0)
    assert.equal(r.dirty, false)
  }
})

test('a tap or committed slide starts, a partial or reversed drag stays put', async () => {
  const { commitSlide } = await import('../src/sky/welcome.js')
  assert.ok(commitSlide(0, 2))
  assert.ok(!commitSlide(0, 2, true))
  assert.ok(!commitSlide(0.6, 140, true))
  assert.ok(commitSlide(0.94, 195, true))
  assert.ok(commitSlide(0.81, 210))
  assert.ok(!commitSlide(0.62, 140))
  assert.ok(!commitSlide(0, 72))
})

test('the glass enlarges the label, with stronger bending at the rim and no displacement outside', async () => {
  const { lensPower } = await import('../src/sky/welcome.js')
  assert.ok(lensPower(0) > 0)
  assert.ok(0.82 * lensPower(0.82) > 0.2 * lensPower(0.2))
  assert.equal(lensPower(1), 0)
  assert.equal(lensPower(1.1), 0)
})
