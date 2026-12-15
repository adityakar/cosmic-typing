import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Race, offer, LAP, classes } from '../src/sky/race.js'
import { readCup, qualify, chapter, moves } from '../src/sky/cup.js'
import { canFly, unlocked, routes } from '../src/sky/flight.js'
import { coursePath } from '../src/sky/track.js'

const type = (r, s) => {
  for (const k of s) r.type(k)
}
function grid(pilot = 'fox', mode = 'rookie', laps = 2) {
  const r = new Race(3, mode, pilot, null, { laps })
  type(r, 'launch')
  r.advance(r.countLength)
  return r
}
test('medals require ordered finishes, retain best placing and award the cup only for winning the final', () => {
  const cup = readCup([3, '1', -1, 1])
  assert.deepEqual(cup, [3])
  qualify(cup, 3, 1)
  assert.equal(chapter(cup), 1)
  qualify(cup, 1, 3)
  qualify(cup, 2, 2)
  qualify(cup, 1, 1)
  qualify(cup, 1, 2)
  assert.deepEqual(cup, [3, 1, 2])
  qualify(cup, 3, 1)
  assert.equal(cup.length, 3)
  qualify(cup, 0, 1)
  qualify(cup, 2, 1)
  qualify(cup, 3, 4)
  assert.equal(chapter(cup), 3)
  const best = [null, null, null, { stars: 3 }]
  assert.ok(!canFly('blaze', best) && !unlocked(4, best))
  qualify(cup, 3, 1)
  qualify(cup, 3, 3)
  assert.deepEqual(readCup(cup), [1, 1, 1, 1])
  best[3].cup = cup[3] === 1
  assert.ok(canFly('blaze', best) && unlocked(4, best))
})
test('four pilots, separate lanes and a complete championship class on every track', () => {
  assert.equal(routes.length, 4)
  assert.equal(classes.champion.pace > classes.ace.pace, true)
  assert.ok(offer(4, 0).length)
  for (const id of [0, 1, 2, 3]) {
    assert.ok(Number.isFinite(coursePath(id).at(388).x))
    for (const key of ['fox', 'pip', 'luna', 'blaze']) {
      const r = new Race(id, 'champion', key)
      type(r, 'launch')
      r.advance(6)
      assert.equal(new Set([key, ...r.rivals.map((x) => x.key)]).size, id === 3 ? 4 : 3)
      assert.equal(new Set(r.rivals.map((x) => x.lane)).size, r.rivals.length)
      assert.ok(r.rivals.every((x) => Number.isFinite(x.speed)))
      if (id >= 2) assert.equal(r.bee.level, 3)
    }
  }
})
test('a typed space never consumes a held power. A phrase triggers its own reward', () => {
  const r = grid()
  assert.equal(r.options[0].word, 'go')
  type(r, 'go')
  r.advance(r.glide + 0.05)
  r.award('shield')
  type(r, 'full ')
  assert.equal(r.held, 'shield')
  assert.equal(r.offset, 5)
  type(r, 'speed')
  assert.ok(r.boost > 0 && r.held === 'shield')
  assert.equal(r.misses, 0)
  assert.ok(r.use() && r.shield)
  assert.ok(r.events.some((e) => e.name === 'move' && e.value === 'full speed'))
})
test('a final lap mixes plain typing, phrases and radio with no stale spelling entry', () => {
  const r = grid('pip', 'rookie', 1)
  const seen = new Set()
  for (let n = 0; n < 120 && r.phase === 'race'; n++) {
    if (r.glide) r.advance(r.glide + 0.02)
    else if (r.choice) r.choose(0)
    else {
      const word = r.options[0].word
      seen.add(r.bee.entry ? 'radio' : word.includes(' ') ? 'move' : 'plain')
      type(r, word)
      assert.equal(r.bee.entry, null)
    }
  }
  assert.equal(seen.size, 3)
  assert.ok(r.phase !== 'race' && r.distance <= LAP)
  assert.equal(Object.keys(moves).length, 5)
})
test('a fourth place finish has a positive award and Rookie can win', () => {
  const r = grid()
  r.placement = 4
  assert.ok(r.stats().stars >= 1)
  const win = grid()
  for (let n = 0; n < 2500 && !win.done; n++) {
    if (win.choice) win.choose(0)
    if (win.held) win.use()
    if (win.options.length && !win.ready) win.type(win.options[0].word[win.offset])
    win.advance(0.19)
  }
  assert.ok(win.done)
  assert.equal(win.place, 1)
})

test('the floating source leaves room above the whole flight path and warms on the first cube pass', async () => {
  const T = await import('three/webgpu')
  const { cascades } = await import('../src/sky/cascade.js')
  const source = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial())
  source.name = 'source'
  for (const id of [0, 3]) {
    const path = coursePath(id)
    const falls = cascades(
      new T.Scene(),
      path,
      new T.Data3DTexture(new Uint8Array(8), 2, 2, 2),
      id === 3,
      source
    )
    const portal = falls.add(394, 0, path.at(394).y + 13, 22, true)
    assert.ok(portal.group.visible)
    for (let d = 300; d <= 740; d += 4) {
      portal.place(d)
      const bounds = new T.Box3().setFromObject(portal.group.getObjectByName('source'))
      for (let ahead = 0; ahead <= 18; ahead += 2) assert.ok(bounds.min.y - path.at(d + ahead).y > 8)
    }
  }
})
