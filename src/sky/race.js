import { pilots } from './flight.js'

export const LAP = 960
export const classes = {
  practice: { name: 'Practice', pace: 10, idle: Infinity },
  rookie: { name: 'Rookie', pace: 11, idle: 4.5 },
  racer: { name: 'Racer', pace: 18, idle: 3.35 },
  ace: { name: 'Ace', pace: 26, idle: 2.7 }
}

export const items = {
  boost: { name: 'Boost', power: 1, description: 'A burst of speed' },
  shield: { name: 'Shield', power: 1, description: 'Block a gust' },
  gust: { name: 'Gust', power: 1, description: 'Spin one rival' },
  cyclone: { name: 'Cyclone', power: 2, description: 'Spin both rivals' },
  comet: { name: 'Comet', power: 2, description: 'Long boost + shield' },
  freeze: { name: 'Frost', power: 2, description: 'Slow both rivals' }
}

const forks = [
  [
    ['zip', 'boost'],
    ['comet', 'comet']
  ],
  [
    ['safe', 'shield'],
    ['freeze', 'freeze']
  ],
  [
    ['puff', 'gust'],
    ['cyclone', 'cyclone']
  ],
  [
    ['dash', 'boost'],
    ['blizzard', 'freeze']
  ],
  [
    ['guard', 'shield'],
    ['rainbow', 'comet']
  ]
]
const single = [
  ['gust', 'gust'],
  ['jet', 'boost'],
  ['bubble', 'shield']
]
const sets = [
  'air fox cat jet hop sky red sun hot map run bee fun sea fly fin owl',
  'kite bird wind peak blue rain hill soar mist wing arch moon plum sand',
  'drift cloud mango eagle storm glide pilot flame spark river swoop',
  'valley canyon flight orange breeze comet forest splash island rainbow feather'
].map((s) => s.split(' '))

const code = ['if', 'then', 'left', 'else', 'right', 'repeat', 'spin', 'clone', 'forever', 'orbit']
const step = 1 / 60
const bound = (x, min, max) => Math.max(min, Math.min(x, max))
const damp = (a, b, rate) => a + (b - a) * (1 - Math.exp(-rate * step))

export class Race {
  time = 0
  countdown = 3
  accumulator = 0
  paused = false
  done = false
  distance = 0
  speed = 0
  lift = 1
  vertical = 0
  cruise = 25
  power = 1
  lastHit = 0
  warning = false
  rescues = 0
  recovering = 0
  waiting = false
  offset = 0
  hits = 0
  misses = 0
  words = 0
  streak = 0
  bestStreak = 0
  dirty = false
  hint = false
  held = null
  incoming = 0
  shield = 0
  boost = 0
  spin = 0
  lane = 0
  pickups = 0
  bonusIndex = 0
  codeIndex = 0
  wingmen = false
  orbit = false
  events = []

  constructor(id, mode, pilot, recent) {
    this.id = id
    this.mode = mode
    this.pilot = pilot
    this.rescueTime = pilot === 'fox' ? 1.85 : 2.4
    this.practice = mode === 'practice'
    const base = classes[mode].pace
    this.pace = bound(recent || base, base * 0.84, base * 1.24)
    this.rivals = this.practice
      ? []
      : Object.keys(pilots)
          .filter((k) => k !== pilot)
          .map((key, i) => ({
            key,
            distance: 0,
            speed: 0,
            lane: i ? 1 : -1,
            spin: 0,
            freeze: 0,
            boost: 0,
            shield: 0,
            nextMove: 9 + i * 6,
            move: 0,
            finished: false
          }))
    this.next()
  }

  get lap() {
    return this.distance >= LAP ? 2 : 1
  }
  get place() {
    return 1 + this.rivals.filter((r) => r.distance > this.distance || r.finished).length
  }
  get remaining() {
    return Math.max(0, this.deadline - this.time)
  }
  get timed() {
    return !!this.options[0].item
  }
  get active() {
    return !this.paused && !this.done && this.countdown <= 0
  }
  emit(name, value) {
    this.events.push({ name, value })
  }

  next() {
    this.offset = 0
    this.dirty = false
    this.hint = false
    this.duration = 0
    this.deadline = 0
    this.command = null
    const interval = this.id === 2 ? 4 : 3
    if (!this.held && this.words % interval === interval - 1) {
      const i = this.bonusIndex++
      const pair =
        i % 3 === 1
          ? [single[Math.floor(i / 3) % single.length]]
          : forks[(i - Math.floor((i + 1) / 3)) % forks.length]
      this.options = pair.map(([word, item], j) => ({
        word,
        item,
        lane: pair.length === 1 ? 0 : j ? 1 : -1
      }))
      this.duration =
        1.3 + (((pair.at(-1)[0].length - 0.45) * 12) / this.pace) * (this.lap === 2 ? 0.89 : 1)
      this.deadline = this.time + this.duration
      this.emit('offer', this.options.length)
    } else if (this.id === 2) {
      const index = this.codeIndex % code.length
      const word = code[index]
      if (index === 0) this.star = this.codeIndex % 20 ? 'right' : 'left'
      this.command = { index, word, star: index < 5 ? this.star : null }
      this.options = [{ word }]
    } else {
      const difficulty = Number(this.lap === 2) + Number(this.mode === 'ace') + this.id
      const bag = sets[Math.min(3, difficulty + Number(this.words % 5 === 3))]
      let word = this.words === 0 && this.id === 0 ? 'sun' : bag[Math.floor(Math.random() * bag.length)]
      if (word === this.options?.[0]?.word) word = bag[(bag.indexOf(word) + 1) % bag.length]
      this.options = [{ word }]
    }
  }

  type(key) {
    if (!this.active) return
    const selected = this.options.find((o) => o.word[this.offset] === key)
    if (!selected) {
      this.misses++
      this.streak = 0
      this.dirty = true
      this.power = Math.max(0, this.power - 0.14)
      this.hint = true
      this.emit('miss')
      return
    }
    this.hint = false
    this.waiting = false
    if (this.options.length > 1) {
      this.options = [selected]
      this.lane = selected.lane
    }
    this.lastHit = this.time
    if (this.warning) {
      this.vertical = Math.max(0, this.vertical)
      this.emit('saved')
    }
    this.warning = false
    this.hits++
    this.power = Math.min(1.32, this.power + 12 / (2.65 * this.pace))
    this.emit('hit', this.offset)
    if (++this.offset < selected.word.length) return
    this.words++
    if (!this.dirty) this.streak++
    this.bestStreak = Math.max(this.streak, this.bestStreak)
    this.emit('word', this.streak)
    if (this.streak > 0 && this.streak % 5 === 0) {
      this.boost = Math.max(this.boost, 1.4)
      this.emit('chain')
    }
    if (this.timed && this.remaining > 0) {
      this.held = selected.item
      this.pickups++
      this.emit('earned', this.held)
    }
    if (this.command) {
      const { word, index } = this.command
      this.codeIndex++
      if (word === 'clone') {
        this.wingmen = true
        this.emit('clone')
      }
      if (word === 'orbit') this.orbit = true
      if (index === 4) {
        this.lane = this.star === 'left' ? -1 : 1
        this.emit('bank', this.star)
      }
      if (word === 'spin') this.emit('roll')
    }
    this.next()
  }

  use() {
    if (!this.active || !this.held || this.recovering) return false
    const item = this.held
    this.held = null
    if (item === 'boost' || item === 'comet')
      this.boost = (item === 'comet' ? 5.5 : 3.2) + (this.pilot === 'pip' ? 0.9 : 0)
    if (item === 'shield' || item === 'comet') this.shield = item === 'comet' ? 7 : 14
    if (item === 'gust' || item === 'freeze' || item === 'cyclone') {
      const targets = this.rivals.filter((r) => !r.finished).sort((a, b) => b.distance - a.distance)
      if (!targets.length) this.boost = 2
      for (const r of item === 'gust' ? targets.slice(0, 1) : targets) {
        if (r.shield) r.shield = 0
        else if (item === 'freeze') r.freeze = 4
        else r.spin = item === 'gust' ? 1.85 : 2.5
      }
    }
    this.emit('use', item)
    return true
  }

  advance(dt) {
    if (this.paused || this.done) return
    this.accumulator += dt
    while (this.accumulator + 1e-9 >= step && !this.done) {
      this.accumulator -= step
      if (this.countdown > 0) {
        this.countdown = Math.max(0, this.countdown - step)
        if (this.countdown < 1e-8) {
          this.countdown = 0
          this.emit('go')
        }
      } else this.tick()
    }
  }

  tick() {
    this.time += step
    if (this.timed && this.deadline && !this.remaining) {
      this.deadline = 0
      this.emit('expired')
    }
    for (const key of ['boost', 'spin', 'shield']) this[key] = Math.max(0, this[key] - step)
    this.cruise = damp(this.cruise, this.speed, 0.42)
    this.moveRivals()
    const idle = this.time - this.lastHit
    if (this.recovering > 0) {
      this.recovering = Math.max(0, this.recovering - step)
      this.lift = 1 - this.recovering / this.rescueTime
      if (!this.recovering) this.waiting = idle > this.rescueTime
      return
    }
    if (this.waiting) return

    const grace = classes[this.mode].idle
    this.power *= Math.exp(-step / 2.65)
    const thrust = Math.min(this.power, 1.1)
    const target =
      idle > grace || (this.practice && idle > 3)
        ? 0
        : 8 + 20 * thrust + Number(this.boost > 0) * 12 + Math.min(this.streak, 5) * 0.42
    this.speed = damp(this.speed, target * (this.spin ? 0.26 : 1), this.spin ? 3 : 1.45)
    this.lane = damp(this.lane, 0, 0.62)
    if (!this.practice && idle > grace - 1.4 && !this.warning) {
      this.warning = true
      this.emit('warning')
    }
    const wanted = this.practice ? 1 : idle > grace ? -0.6 : 0.37 + 0.68 * thrust
    this.vertical += step * ((wanted - this.lift) * 4 - 3.4 * this.vertical)
    this.lift = Math.min(1.15, this.lift + this.vertical * step)
    if (this.lift < 0.025) {
      this.lift = 0
      this.vertical = 0
      this.rescues++
      this.recovering = this.rescueTime
      this.speed = 0
      this.power = 0.45
      this.streak = 0
      this.distance = Math.floor(this.distance / (LAP / 12)) * (LAP / 12)
      this.emit('rescue')
      return
    }
    const previous = this.lap
    this.distance = Math.min(LAP * 2, this.distance + this.speed * step)
    if (this.lap !== previous) this.emit('lap')
    if (this.distance >= LAP * 2) {
      this.done = true
      this.emit('finish')
    }
  }

  moveRivals() {
    if (this.incoming > 0) {
      this.incoming = Math.max(0, this.incoming - step)
      if (!this.incoming) {
        if (this.shield) {
          this.shield = 0
          this.emit('block')
        } else {
          this.spin = this.pilot === 'luna' ? 0.58 : 1.15
          this.emit('tumble')
        }
      }
    }
    this.rivals.forEach((r, i) => {
      if (r.finished) return
      for (const key of ['spin', 'boost', 'shield', 'freeze']) r[key] = Math.max(0, r[key] - step)
      if (this.time >= r.nextMove) {
        const move = (r.move++ + i) % 3
        r.nextMove += this.mode === 'ace' ? 9 : 14
        if (move === 0) r.boost = 2.35
        else if (move === 1 && Math.abs(r.distance - this.distance) < 110 && !this.incoming) {
          this.incoming = 2.4
          this.emit('attack', r.key)
        } else r.shield = 4
      }
      const turn = Math.sin((r.distance / LAP) * 8 * Math.PI + i * 2)
      // Hold a pack on lap one. Release the pace assist before the last bends.
      const goal = { rookie: 26, racer: 29, ace: 31 }[this.mode] + this.id * 0.45 + i * 0.85
      const assist = bound((1.72 - r.distance / LAP) * 1.65, 0, 1)
      const gap = this.distance - r.distance
      const following = bound(this.cruise + 0.42 * (gap + (i ? 11 : 4)), goal - 8, goal + 9)
      const pace = following * assist + (goal + bound(gap * 0.018, -1, 1)) * (1 - assist)
      const target = (pace + turn * 2.3 + (r.boost ? 8 : 0)) * (r.spin ? 0.18 : r.freeze ? 0.48 : 1)
      r.speed = damp(r.speed, target, 1.7)
      r.distance += r.speed * step
      r.lane = (i ? 1 : -1) * (0.77 + turn * 0.24)
      if (r.distance >= 2 * LAP) {
        r.distance = 2 * LAP
        r.finished = true
      }
    })
  }

  stats() {
    return {
      wpm: Math.round((this.hits * 12) / Math.max(1, this.time)),
      accuracy: Math.round((100 * this.hits) / (this.hits + this.misses || 1)),
      stars: this.practice ? 1 : 4 - this.place,
      score: Math.max(
        0,
        this.words * 100 +
          this.pickups * 200 +
          this.bestStreak * 30 +
          (this.practice ? 0 : (3 - this.place) * 500) -
          this.rescues * 100
      )
    }
  }
}
