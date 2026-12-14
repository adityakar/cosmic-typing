import { bank } from './word-bank.js'
export { bank }
const modes = ['practice', 'rookie', 'racer', 'ace']

// Save only the vocabulary and a small mastery level. Never store keystrokes.
export function readBook(raw) {
  return Object.fromEntries(
    bank.filter(({ word }) => [0, 1, 2].includes(raw?.[word])).map(({ word }) => [word, raw[word]])
  )
}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

export class SpellingBee {
  report = { completed: 0, clean: 0, mastered: 0, review: new Set() }
  deck = []
  tried = new Set()
  streak = 0
  silent = false
  entry = null

  constructor(mode, book = {}) {
    this.level = mode === 'champion' ? 3 : modes.indexOf(mode)
    this.book = book
  }

  next() {
    if (!this.deck.length) {
      const pool = shuffle(bank.slice(this.level * 75, (this.level + 1) * 75))
      // Revisit difficult words, spaced among new ones instead of a wall of retries.
      const retry = pool.filter((e) => this.book[e.word] === 0)
      const rest = pool.filter((e) => this.book[e.word] !== 0)
      for (let i = 0; i < 75; i++) {
        this.deck.push((i % 4 === 1 && retry.length ? retry.shift() : rest.shift()) ?? retry.shift())
      }
      if (this.lastWord === this.deck[0].word) this.deck.push(this.deck.shift())
    }
    this.entry = this.deck.shift()
    this.lastWord = this.entry.word
    this.shown = new Set()
    this.errors = 0
    this.repeated = false
    this.progress()
    this.extra = ''
    this.assisted = false
    this.offerHint = false
    return this.entry
  }

  mask(offset, silent = this.silent) {
    const word = this.entry.word
    const n = word.length
    const base = [Math.ceil(n / 2), 2, 1, 0][this.level]
    const visible = Math.min(n - 1, base + (silent ? 1 : 0))
    return [...word]
      .map((c, i) =>
        i < offset ||
        this.shown.has(i) ||
        (visible > 0 && i === 0) ||
        (visible > 1 && i === n - 1) ||
        (i > 0 && i < visible - 1)
          ? c
          : '_'
      )
      .join('')
  }

  // Count the thinking pause after the first reading or the last right key.
  // A manual replay fulfils the reminder too. Neither kind restarts lift or WPM.
  progress() {
    this.stalled = 0
    this.consecutiveMisses = 0
  }

  needsRepeat(step, grace) {
    if (!this.entry || this.silent || this.repeated) return false
    this.stalled += step
    const delay = this.consecutiveMisses >= 2 ? 0.55 : Math.min(3.5, Math.max(1.5, grace - 2.5))
    return this.stalled >= delay
  }

  mistake() {
    if (++this.consecutiveMisses === 2) this.stalled = 0
    this.errors++
    this.offerHint = this.errors >= 2
  }

  hint(offset) {
    const mask = this.mask(offset)
    const i = mask.indexOf('_')
    if (i < 0) return false
    if (i === mask.lastIndexOf('_')) this.extra = this.entry.word[i]
    else this.shown.add(i)
    this.offerHint = false
    this.assisted = true
    return true
  }

  review() {
    const { word } = this.entry
    this.report.review.add(word)
    this.book[word] = 0
  }

  complete(correct) {
    const { word } = this.entry
    const report = this.report
    report.completed++
    const clean = correct && !this.assisted
    if (clean) {
      report.clean++
      this.streak++
      // At most one successful review per word per race.
      if (!this.tried.has(word) && this.book[word] !== 2) {
        this.book[word] = (this.book[word] || 0) + 1
        if (this.book[word] === 2) report.mastered++
      }
    } else {
      this.streak = 0
      this.review()
    }
    this.tried.add(word)
    this.entry = null
    return clean
  }
}
