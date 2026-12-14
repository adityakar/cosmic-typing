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
export const chapter = (cup) => Math.min(3, cup.length)
export function qualify(cup, id, place) {
  if (id >= 0 && id <= chapter(cup)) cup[id] = Math.min(cup[id] ?? 4, place)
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
