import { badge } from './rewards.js'

const tips = [
  ['boost', 'Three words earn a power in Breezy Isles and Aurora Peaks.'],
  ['shield', 'A shield blocks one hit. Save it for a warning.'],
  ['rocket', 'Behind another plane? A Star Rocket chases the pilot ahead.'],
  ['boost', 'Type launch before green without a mistake for a flying start.'],
  ['cyclone', 'Cyclone spins all rivals, even the one behind you.'],
  ['boost', 'Look up after a word. Your plane glides by itself.'],
  ['shield', 'Watch the gold button. It holds your power until you use it.'],
  ['rocket', 'Three clean letters can dodge a Star Rocket once per lap.'],
  ['boost', 'Five clean words give you a burst of speed.'],
  ['cyclone', 'Glide over the water and look for your reflection.'],
  ['shield', 'No need to steer. Your pilot follows the golden gates.'],
  ['rocket', 'A rocket with nobody ahead turns into a speed boost.'],
  ['boost', 'You can keep typing even when your plane spins.'],
  ['shield', 'A balloon brings you back if your lift runs out.'],
  ['cyclone', 'Longer words earn stronger powers in Sunset Canyon.'],
  ['boost', 'Change the lap count on the home screen for a longer flight.'],
  ['rocket', 'Keep a power for later. You only have room for one.'],
  ['shield', 'Quick on the keys? Try the faster Racer class.'],
  ['boost', 'Type land on approach for a faster finish.'],
  ['cyclone', 'Stop for a look around in Practice. You can’t stall.'],
  ['shield', 'In Flight School a friendly pilot helps you try the shield.'],
  ['boost', 'Change your pilot or paint in the Hangar.'],
  ['rocket', 'A flashing warning means a rival is closing in.'],
  ['cyclone', 'Check your Word book in Settings to practise tricky spellings.'],
  ['boost', 'Speed counts when you type. Enjoy the whole glide.']
]
const first = [
  ['boost', 'Type three words. Pick a power. Use it when you’re ready.'],
  ['cyclone', 'Pick a card, then type its word to earn the power.'],
  ['shield', 'Listen and spell. After three words, choose a power.']
]
let index = 0
export function flightTip(id, keys, school) {
  let tip
  if (id === 3)
    tip = [
      'boost',
      keys
        ? 'Tap Space between words. Tap your gold item to use it.'
        : 'Space types a gap or uses your item. Enter always uses it.'
    ]
  else if (school) tip = ['shield', 'Follow your coach. No one can lose in Flight School.']
  else {
    try {
      index = Math.max(0, parseInt(localStorage.getItem('sky-tip-index'), 10) || 0)
    } catch {}
    const use = keys
      ? 'Tap your gold button to use a power.'
      : 'Press Space to use the power you collected.'
    tip = index === 0 ? first[id] : index === 1 ? ['boost', use] : tips[(index - 2) % tips.length]
    index++
    try {
      localStorage.setItem('sky-tip-index', String(index))
    } catch {}
  }
  return (
    '<div class="flightTip">' + badge(tip[0]) + '<div><b>Pilot tip</b><p>' + tip[1] + '</p></div></div>'
  )
}

export const wings =
  '<svg class="wings" aria-hidden="true" viewBox="0 0 150 66"><path fill="#ffe373" stroke="#a55308" stroke-width="2" d="M63 20 3 11q2 9 11 12l38 6-38-2q4 9 13 11l29 1-28 3q6 11 38 9h18q32 2 38-9l-28-3 29-1q9-2 13-11l-38 2 38-6q9-3 11-12l-60 9Z"/><circle cx="75" cy="34" r="29" fill="#faac17" stroke="#ffef96" stroke-width="4"/><circle cx="75" cy="34" r="22" fill="#1669d8" stroke="#973f09" stroke-width="2"/><path fill="#fff094" d="m75 14 6 13 14 2-10 10 2 14-12-7-12 7 2-14-10-10 14-2Z"/></svg>'
