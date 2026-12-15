// A contiguous list keeps a damaged or old save from skipping a qualifier.
export function readCup(raw) {
  const results = []
  if (Array.isArray(raw))
    for (const place of raw) {
      if (!Number.isInteger(place) || place < 1 || place > (results.length === 3 ? 4 : 3)) break
      results.push(place)
      if (results.length === 4) break
    }
  return results
}
export const wins = (cup) => cup.slice(0, 3).filter((place) => place === 1).length
// Preserve earlier rewards independently of the active qualifying run.
export const activeRun = (cup) => (wins(cup) === 3 ? cup.slice() : cup.slice(0, 3))
export const canEnter = (cup, id) =>
  Number.isInteger(id) && id >= 0 && (id === 3 ? wins(cup) === 3 : id < 3 && id <= cup.length)
export function chapter(cup) {
  if (cup.length < 3) return cup.length
  return wins(cup) === 3 ? 3 : cup.findIndex((place) => place !== 1)
}
export function qualify(cup, id, place) {
  if (canEnter(cup, id) && Number.isInteger(place) && place >= 1 && place <= (id === 3 ? 4 : 3))
    cup[id] = Math.min(cup[id] ?? 4, place)
}

const levels = ['rookie', 'racer', 'ace', 'champion']
export function nextClass(mode, champion) {
  const i = levels.indexOf(mode)
  return i < 0 || (i === 2 && !champion) ? null : (levels[i + 1] ?? null)
}
export const trailOptions = [
  { name: 'Sky white', at: 0, color: '#cefbff' },
  { name: 'Solar flare', at: 3, color: '#ffab27', hue: 0.07 },
  { name: 'Mint comet', at: 6, color: '#15f9bb', hue: 0.43 },
  { name: 'Supernova', at: 12, color: '#ff67de', hue: 0.86 }
]
export function restoreClub(raw, cup) {
  const safe = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : 0)
  const races = Math.max(safe(raw?.races), cup.length)
  const cups = Math.max(safe(raw?.cups), Number(cup[3] === 1))
  const trail = safe(raw?.trail)
  return {
    races,
    cups,
    landings: Math.max(races, safe(raw?.landings)),
    trail: trailOptions[trail]?.at <= races ? trail : 0,
    streak: Math.min(2, safe(raw?.streak)),
    last: levels.includes(raw?.last) ? raw.last : ''
  }
}
export function recordFlight(data, { id, place, mode, story }) {
  if (mode === 'practice') return { suggest: null }
  data.races++
  const unlockedTrail = trailOptions.find((t) => t.at === data.races)
  const victory = story && id === 3 && place === 1
  if (victory) data.cups++
  if (!story) {
    data.streak = place === 1 ? (mode === data.last ? data.streak + 1 : 1) : 0
    data.last = mode
  }
  const promote = victory || (!story && data.streak === 3)
  if (promote) data.streak = 0
  return { suggest: promote ? nextClass(mode, data.cups > 0) : null, unlockedTrail }
}
export const moves = {
  'full speed': 'Boost',
  'hold tight': 'Shield',
  'barrel roll': 'Dodge',
  'power surge': 'Super boost',
  'final push': 'Finish boost'
}
const commands = Object.keys(moves)
const singles = ['go', 'dash', 'moon', 'star', 'race', 'flash', 'drift', 'quick', 'shine', 'jet']
export function midnightPrompt(r) {
  const n = r.words
  if (!n) return 'go'
  if (n === 1) return commands[0]
  if (r.length - r.distance < 320 && !r.finalPush) return 'final push'
  if (r.lap === r.laps && n % 3 === 2) return null
  if (n % 3 === 0) return singles[(n / 3) % singles.length]
  return commands[1 + ((r.tricks - 1) % 3)]
}
