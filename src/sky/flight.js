export const routes = [
  { name: 'Breezy Isles', art: 'isle', description: 'Short words' },
  { name: 'Sunset Canyon', art: 'mesa', description: 'Race Pip' },
  { name: 'Aurora Peaks', art: 'peak', description: 'Code flight' }
]

export function keyLetter(event) {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return ''
  return /^[a-z]$/i.test(event.key) ? event.key.toLowerCase() : ''
}

export function records(best, stats) {
  return {
    wpm: Math.max(best.wpm || 0, stats.wpm),
    accuracy: Math.max(best.accuracy || 0, stats.accuracy),
    stars: Math.max(best.stars || 0, stats.stars),
    score: Math.max(best.score || 0, stats.score)
  }
}

export const paints = [
  { name: 'Cherry Red', color: '#ff3022' },
  { name: 'Lagoon Blue', color: '#00b4ee' },
  { name: 'Sunbeam', color: '#ffb000' },
  { name: 'Nebula Violet', color: '#a448ff' }
]
export function unlocked(index, best) {
  return index === 0 || (index > 0 && index < paints.length && completed(best[index - 1]))
}

export const pilots = {
  fox: {
    name: 'Kit',
    perk: 'Quick rescue',
    detail: 'Your rescue balloon gets you back in the race half a second sooner.',
    vehicle: 'Star Racer',
    course: -1
  },
  pip: {
    name: 'Pip',
    perk: 'Long boost',
    detail: 'Boost and Comet stay active for an extra beat.',
    vehicle: 'Blue Bolt',
    course: 1
  },
  luna: {
    name: 'Luna',
    perk: 'Steady wings',
    detail: 'Recover from a gust in half the time.',
    vehicle: 'Moon Glider',
    course: 2
  }
}
export function canFly(pilot, best) {
  return pilot === 'fox' || (Object.hasOwn(pilots, pilot) && completed(best[pilots[pilot].course]))
}
export function rivalFor(pilot) {
  return pilot === 'pip' ? 'fox' : 'pip'
}

function completed(row) {
  return row?.earned === true || row?.stars >= 1
}

// Keep earned pilots and paint. Earlier untimed flights did not measure race placement.
export function importRecords(saved) {
  if (!Array.isArray(saved.best)) return []
  return saved.best.slice(0, routes.length).map((row) => {
    if (!row) return null
    const record = { earned: completed(row) }
    for (const key of ['stars', 'score', 'accuracy', 'wpm', 'recent']) {
      record[key] = saved.version === 2 && Number.isFinite(row[key]) ? row[key] : 0
    }
    return record
  })
}
