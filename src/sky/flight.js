export const routes = [
  { name: 'Breezy Isles', art: 'isle', description: 'Short words' },
  { name: 'Sunset Canyon', art: 'mesa', description: 'Race Pip' },
  { name: 'Aurora Peaks', art: 'peak', description: 'Spelling Bee' },
  { name: 'Midnight Circuit', art: 'midnight', description: 'Phrase race' }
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
  { name: 'Nebula Violet', color: '#a448ff' },
  { name: 'Solar Gold', color: '#ffdf67' }
]
export function unlocked(index, best) {
  if (index === 4) return best[3]?.cup === true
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
    detail: 'Boost stays active for an extra beat.',
    vehicle: 'Blue Bolt',
    course: 1
  },
  luna: {
    name: 'Luna',
    perk: 'Steady wings',
    detail: 'Recover from a spin in half the time.',
    vehicle: 'Moon Glider',
    course: 2
  },
  blaze: {
    name: 'Blaze',
    perk: 'Hot start',
    detail: 'A perfect takeoff gives you an extra second of boost.',
    vehicle: 'Thunderbolt',
    course: 3
  }
}
export function canFly(pilot, best) {
  if (pilot === 'blaze') return best[3]?.cup === true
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
    if (saved.version === 2 && row.byLaps) {
      record.byLaps = {}
      for (let n = 1; n <= 5; n++) {
        const entry = row.byLaps[n]
        if (entry && ['stars', 'score', 'accuracy', 'wpm'].every((k) => Number.isFinite(entry[k])))
          record.byLaps[n] = records({}, entry)
      }
    }
    return record
  })
}

// Before lap selection, a stored race record always meant two laps.
export function raceRecord(best = {}, stats, laps) {
  const byLaps = { ...best?.byLaps }
  if (!best?.byLaps && best?.stars) byLaps[2] = records({}, best)
  byLaps[laps] = records(byLaps[laps] || {}, stats)
  return { ...records(best || {}, stats), recent: stats.wpm, byLaps }
}
