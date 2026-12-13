import test from 'node:test'
import assert from 'node:assert/strict'
import { Race, LAP, items, offer } from '../src/sky/race.js'

function start(mode = 'rookie') {
  const r = new Race(0, mode, 'fox')
  r.advance(r.countdown)
  if (r.phase === 'launch') for (const key of 'launch') r.type(key)
  return r
}
test('trailing racers get more attacks, leaders get more defenses, and every fork has distinct initials', () => {
  const deck = (place) => Array.from({ length: 30 }, (_, i) => offer(place, i)).flat()
  for (const p of [0, 1, 2, 3]) {
    for (let i = 0; i < 30; i++) {
      const [a, b] = offer(p, i)
      if (b) {
        assert.notEqual(a[0][0], b[0][0])
        assert.ok(a[0].length < b[0].length)
        assert.ok(items[b[1]].power > items[a[1]].power)
      }
    }
  }
  const count = (p, which) => deck(p).filter(([, it]) => which.includes(it)).length
  assert.ok(count(1, ['flares', 'shield']) > count(3, ['flares', 'shield']))
  assert.ok(
    count(3, ['rocket', 'cyclone', 'freeze', 'gust']) > count(1, ['rocket', 'cyclone', 'freeze', 'gust'])
  )
  assert.equal(count(0, ['rocket', 'flares', 'gust', 'cyclone', 'freeze']), 0)
})
test('a rocket chases the next racer, pauses midflight, then spins once', () => {
  const r = start()
  const [a, b] = r.rivals
  a.distance = 16
  b.distance = 33
  r.held = 'rocket'
  assert.ok(r.use())
  assert.equal(r.shots[0].target, a.key)
  r.advance(0.5)
  assert.equal(a.spin, 0)
  const seconds = r.shots[0].left
  r.paused = true
  r.advance(5)
  assert.equal(r.shots[0].left, seconds)
  r.paused = false
  r.advance(seconds + 0.04)
  assert.ok(a.spin > 0)
  assert.equal(b.spin, 0)
  assert.equal(r.shots.length, 0)
  assert.ok(r.events.some((e) => e.name === 'impact' && e.value.target === a.key))
})
test('rockets can be blocked by a shield or sent away by flares, on either side', () => {
  for (const who of ['human', 'cpu'])
    for (const defense of ['shield', 'flares']) {
      const r = start(),
        cpu = r.rivals[0]
      const [source, target] = who === 'human' ? [cpu, r] : [r, cpu]
      target.distance = 9
      r.fire(source, target)
      if (target === r) {
        r.held = defense
        r.use()
      } else r.protect(cpu, defense)
      r.advance(3.6)
      assert.equal(target.spin, 0)
      assert.equal(r.shots.length, 0)
      assert.ok(r.events.some((e) => e.name === (defense === 'shield' ? 'absorb' : 'decoy')))
    }
})
test('CPU can fire, player can keep typing during impact, no chained hits', () => {
  const r = start()
  r.distance = 24
  const cpu = r.rivals[0]
  r.fire(cpu, r)
  assert.ok(r.threat?.left >= 3)
  r.advance(r.threat.left + 0.04)
  assert.ok(r.spin > 0)
  r.type('s')
  assert.equal(r.offset, 1)
  r.fire(cpu, r)
  assert.equal(r.shots.length, 0)
})
test('no target converts a held rocket into speed and finished racers cannot be hit', () => {
  const r = start()
  r.distance = 10
  r.held = 'rocket'
  r.use()
  assert.equal(r.shots.length, 0)
  assert.ok(r.boost > 0)
  r.distance = LAP * 2 - 1
  r.fire(r.rivals[0], r)
  assert.equal(r.shots.length, 0)
})

test('three clean letters earn one emergency dodge per lap, keeping the current word', () => {
  const r = start()
  const cpu = r.rivals[0]
  r.distance = 12
  r.fire(cpu, r)
  assert.equal(r.threat.dodge, 3)
  r.type('s')
  r.type('x')
  assert.equal(r.threat.dodge, 3)
  r.type('u')
  r.type('n')
  const letter = r.options[0].word[0]
  r.type(letter)
  r.advance(0.02)
  assert.equal(r.threat, undefined)
  assert.equal(r.offset, 1)
  assert.ok(r.events.some((e) => e.name === 'decoy'))
  r.advance(2.1)
  cpu.distance = r.distance - 10
  assert.ok(r.fire(cpu, r))
  assert.equal(r.threat.dodge, undefined)
})
test('a trailing AI can launch and leading AI can save a counter', () => {
  const r = start()
  const [a, b] = r.rivals
  r.distance = 45
  a.distance = 60
  b.distance = 30
  a.move = 1
  a.reaction = b.reaction = 0
  a.nextMove = b.nextMove = 0
  r.advance(0.05)
  assert.equal(r.threat.source, b.key)
  assert.equal(a.counter, 'flares')
  r.held = 'rocket'
  r.use()
  r.advance(1.5)
  assert.ok(r.events.some((e) => e.name === 'decoy' && e.value.target === a.key))
})

test('a fading shield still allows the emergency dodge', () => {
  const r = start()
  r.distance = 8
  r.shield = 0.3
  r.fire(r.rivals[0], r)
  assert.equal(r.threat.dodge, 3)
})
test('an immune pack grants a boost rather than wasting an item', () => {
  const r = start()
  r.rivals.forEach((c) => (c.immune = 1))
  r.held = 'freeze'
  r.use()
  assert.ok(r.boost > 0)
})
test('the racer receives the result after the activation event', () => {
  const r = start()
  r.held = 'gust'
  r.use()
  assert.deepEqual(
    r.events.slice(-2).map((e) => e.name),
    ['use', 'impact']
  )
})
