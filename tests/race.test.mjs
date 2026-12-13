import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Race, LAP, items, classes } from '../src/sky/race.js'

function race(mode = 'rookie', course = 0) {
  const r = new Race(course, mode, 'fox')
  r.advance(r.countdown)
  if (r.phase === 'launch') for (const key of 'launch') r.type(key)
  return r
}
function word(r, index = 0) {
  const w = r.options[index].word
  for (const letter of w.slice(r.offset)) r.type(letter)
  if (r.glide) r.advance(r.glide + 0.01)
}
test('countdown, pause and an inactive tab do not spend a pickup clock', () => {
  const r = new Race(1, 'rookie', 'fox')
  r.type('s')
  assert.equal(r.hits, 0)
  r.advance(r.countdown)
  if (r.phase === 'launch') for (const key of 'launch') r.type(key)
  word(r)
  word(r)
  assert.equal(r.options.length, 2)
  const time = r.remaining
  r.paused = true
  r.advance(20)
  r.type(r.options[0].word[0])
  assert.equal(r.remaining, time)
  assert.equal(r.offset, 0)
})
test('short and long routes share one deadline, stronger item takes more typing', () => {
  const rewards = []
  for (const i of [0, 1]) {
    const r = race('rookie', 1)
    word(r)
    word(r)
    const [a, b] = r.options
    assert.notEqual(a.word[0], b.word[0])
    assert.ok(b.word.length > a.word.length)
    const picked = r.options[i]
    r.type(picked.word[0])
    assert.equal(r.options.length, 1)
    r.advance(0.75)
    word(r)
    assert.equal(r.held, picked.item)
    rewards.push(items[r.held].power)
    assert.ok(r.use())
    assert.ok(!r.use())
  }
  assert.ok(rewards[1] > rewards[0])
})
test('losing the timer keeps partial progress and denies the bonus', () => {
  const r = race('rookie', 1)
  word(r)
  word(r)
  r.type(r.options[1].word[0])
  r.advance(r.remaining + 0.03)
  assert.equal(r.offset, 1)
  word(r)
  assert.equal(r.held, null)
  assert.equal(r.words, 3)
})
test('holding a power never silently replaces it, shield blocks one rocket', () => {
  const r = race()
  r.held = 'shield'
  word(r)
  word(r)
  assert.ok(!r.options[0].item)
  r.use()
  r.impact(r, 'rocket')
  assert.equal(r.spin, 0)
  assert.equal(r.shield, 0)
})
test('cruising idly cannot finish. Stall warns first, costs time, then needs input', () => {
  const r = race()
  r.advance(6)
  assert.ok(r.warning)
  r.advance(7)
  assert.equal(r.rescues, 1)
  const progress = r.distance
  r.advance(50)
  assert.equal(r.distance, progress)
  assert.ok(!r.done)
  r.type('s')
  r.advance(1)
  assert.ok(r.distance > progress)
  assert.equal(r.place, 3)
})
test('practice never stalls and does not race', () => {
  const r = race('practice')
  r.advance(15)
  assert.equal(r.rescues, 0)
  assert.equal(r.rivals.length, 0)
  assert.ok(!r.done)
})
function drive(mode, wpm) {
  const r = race(mode)
  while (!r.done && r.time < 180) {
    if (r.phase === 'rollout') {
      r.advance(3)
      break
    }
    if (r.choice) r.choose(1)
    else if (!r.glide) r.type(r.options.at(-1).word[r.offset])
    r.use()
    r.advance(12 / wpm)
  }
  return r
}
test('a competitive player can win, a slow player loses, results freeze', () => {
  const fast = drive('racer', 33),
    slow = drive('racer', 10)
  assert.equal(fast.place, 1)
  assert.equal(slow.place, 3)
  for (const r of [fast, slow]) {
    assert.ok(r.done)
    assert.equal(r.distance, 2 * LAP)
    const stats = r.stats()
    r.advance(10)
    r.type('x')
    assert.deepEqual(stats, r.stats())
  }
  assert.ok(fast.time < slow.time)
  assert.ok(fast.stats().stars > slow.stats().stars)
})
test('pace increases with class and does not scale to an impossible old record', () => {
  assert.ok(classes.rookie.pace < classes.racer.pace && classes.racer.pace < classes.ace.pace)
  const r = new Race(1, 'rookie', 'fox', 400)
  assert.ok(r.pace < 17)
})
test('independent of animation frame rate', () => {
  const a = race(),
    b = race()
  for (let i = 0; i < 20; i++) {
    for (const [r, n] of [
      [a, 15],
      [b, 60]
    ]) {
      if (r.choice) r.choose(0)
      else if (!r.glide) r.type(r.options[0].word[r.offset])
      for (let j = 0; j < n; j++) r.advance(0.5 / n)
    }
  }
  assert.ok(Math.abs(a.distance - b.distance) < 0.01)
})

test('opponents stay within sight during most of a competitive first lap', () => {
  const r = race('racer')
  let visible = 0,
    total = 0
  while (r.lap === 1 && r.time < 100) {
    if (r.choice) r.choose(0)
    else if (!r.glide) r.type(r.options[0].word[r.offset])
    r.advance(12 / 19)
    if (r.rivals.some((o) => o.distance >= r.distance - 2 && o.distance < r.distance + 55)) visible++
    total++
  }
  assert.ok(visible / total > 0.48, 'fraction alongside ' + visible / total)
})

test('rescuing the player never discards the remaining letters of a word', () => {
  const r = race()
  r.type('s')
  r.advance(8.5)
  assert.ok(r.recovering > 0)
  r.type('u')
  r.type('n')
  r.advance(r.countdown)
  if (r.phase === 'launch') for (const key of 'launch') r.type(key)
  assert.equal(r.words, 1)
  assert.ok(!r.waiting)
})
test('one word of assisted input drives the same distance at phone and desktop rates', () => {
  const driveFrames = (hz) => {
    const r = race()
    word(r)
    for (let i = 0; i < hz * 3; i++) r.advance(1 / hz)
    return r.distance
  }
  assert.equal(driveFrames(30), driveFrames(120))
})
test('Aurora alternates masked words and visible powers with a spelling streak reward', () => {
  const r = race('racer', 2)
  for (let i = 0; i < 3; i++) {
    assert.equal(r.bee.entry.word, r.options[0].word)
    word(r)
  }
  assert.ok(r.boost > 0)
  assert.equal(r.bee.entry, null)
  assert.equal(r.choice.length, 2)
  assert.ok(!r.timed)
  r.choose(1)
  r.advance(1)
  assert.equal(r.bee.report.completed, 3)
  assert.ok(r.held)
  assert.ok(r.bee.entry)
})
test('race rewards should not import speed and scores from old untimed flights', async () => {
  const { importRecords, canFly } = await import('../src/sky/flight.js')
  const best = importRecords({ best: [null, { stars: 3, wpm: 300, score: 7000 }] })
  assert.ok(canFly('pip', best))
  assert.equal(best[1].stars, 0)
  assert.equal(best[1].wpm, 0)
  assert.equal(best[1].score, 0)
})
test('a correct key during a nose dive gives an immediate recovery', () => {
  const r = race()
  while (r.lift > 0.085 && !r.rescues) r.advance(1 / 60)
  r.type('s')
  r.advance(0.5)
  assert.equal(r.rescues, 0)
  assert.ok(r.lift > 0.1)
})
test('the three aircraft have distinct handling perks', () => {
  const pilots = ['fox', 'pip', 'luna'].map((name) => {
    const race = new Race(0, 'rookie', name)
    race.advance(race.countdown)
    for (const key of 'launch') race.type(key)
    race.held = 'boost'
    race.use()
    return race
  })
  const [kit, pip, luna] = pilots
  assert.ok(pip.boost > kit.boost)
  for (const race of pilots) {
    race.impact(race, 'rocket')
    race.advance(0.15)
  }
  assert.ok(luna.spin < kit.spin)
  assert.ok(kit.rescueTime < pip.rescueTime)
})
test('in practice speed settles at zero with the plane and resumes on input', () => {
  const r = race('practice')
  r.advance(15)
  assert.ok(r.speed < 0.01)
  r.type('s')
  r.advance(0.5)
  assert.ok(r.speed > 2)
})

test('retry a network interruption once without hiding a bad model', async () => {
  const { loadAsset } = await import('../src/sky/graphics.js')
  let requests = 0
  assert.equal(
    await loadAsset(async () => {
      if (!requests++) throw new TypeError('fetch failed')
      return 'model'
    }),
    'model'
  )
  assert.equal(requests, 2)
  requests = 0
  await assert.rejects(
    loadAsset(async () => {
      requests++
      throw Error('bad GLB')
    }),
    /bad GLB/
  )
  assert.equal(requests, 1)
})
