import '@fontsource/fredoka/latin-700.css'
import '@fontsource/nunito/latin-900.css'
import './style.css'
import { readBook } from './spelling.js'
import './race.css'
import './briefing.css'
import './bee.css'
import './welcome.css'
import { welcome } from './welcome.js'
import { classPicker, briefing } from './briefing.js'
import { Race, items, classes } from './race.js'
import { instruments as makeHud } from './instruments.js'
import {
  importRecords,
  pilots,
  canFly,
  rivalFor,
  paints,
  unlocked,
  routes,
  keyLetter,
  raceRecord
} from './flight.js'
import { icon, stars } from './icons.js'
import { canExpand, toggleDisplay, displayHelp } from './screen.js'
import { AudioTrack } from './sound.js'

const $ = (id) => document.getElementById(id)
const home = $('home'),
  panel = $('panel'),
  game = $('game')
let id = 0
let prefs = {
  mode: 'rookie',
  laps: 2,
  cinematic: true,
  quality: 'auto',
  sound: true,
  fullscreen: true,
  voice: true,
  music: 0.8,
  effects: 0.9,
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  keys: matchMedia('(pointer:coarse)').matches
}
const overridden = new Set()
let book = {},
  best = [],
  paint = 0,
  pilot = 'fox'
try {
  const saved = JSON.parse(localStorage.getItem('sky-sprint-v1'))
  if (saved) {
    for (const key of Object.keys(prefs)) {
      const value = saved.prefs?.[key]
      if (typeof prefs[key] === 'boolean' && typeof value === 'boolean') {
        overridden.add(key)
        prefs[key] = value
      }
      if (typeof prefs[key] === 'number' && value >= 0 && value <= 1 && typeof value === 'number')
        prefs[key] = value
    }
    if (Number.isInteger(saved.prefs?.laps) && saved.prefs.laps >= 1 && saved.prefs.laps <= 5)
      prefs.laps = saved.prefs.laps
    if (Object.hasOwn(classes, saved.prefs?.mode)) prefs.mode = saved.prefs.mode
    if (['auto', 'low', 'high', 'ultra'].includes(saved.prefs?.quality))
      prefs.quality = saved.prefs.quality
    book = readBook(saved.book)
    best = importRecords(saved)
    if (typeof saved.pilot === 'string' && canFly(saved.pilot, best)) pilot = saved.pilot
    if (Number.isInteger(saved.paint) && unlocked(saved.paint, best)) paint = saved.paint
  }
} catch {}
function save() {
  const savedPrefs = { ...prefs }
  for (const key of ['motion', 'keys']) if (!overridden.has(key)) delete savedPrefs[key]
  try {
    localStorage.setItem(
      'sky-sprint-v1',
      JSON.stringify({ version: 2, prefs: savedPrefs, best, paint, pilot, book })
    )
  } catch {}
}
const screenButton = $('expand')
function displayControl() {
  const full = !!document.fullscreenElement
  const installed =
    navigator.standalone || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches
  screenButton.hidden = !full && (installed || (home.hidden && !canExpand(document)))
  const label = full
    ? 'Exit full screen'
    : canExpand(document)
      ? 'Full screen'
      : 'How to play full screen'
  screenButton.title = label
  screenButton.setAttribute('aria-label', label)
  screenButton.innerHTML = icon(full ? 'contract' : 'expand')
}
let exitingByButton = false
document.addEventListener('fullscreenchange', () => {
  displayControl()
  if (!document.fullscreenElement && !exitingByButton) pause()
  exitingByButton = false
})
screenButton.onclick = async () => {
  screenButton.blur()
  exitingByButton = !!document.fullscreenElement
  const result = await toggleDisplay(document)
  displayControl()
  if (result === 'entered' || result === 'exited') return
  exitingByButton = false
  const help = displayHelp(result)
  if (flight) {
    pause()
    if ($('resume')) panel.querySelector('p').textContent = help
  } else {
    panel.innerHTML = `<h2 id="heading">Full screen</h2><p>${help}</p><button class="gold" id="gotIt">Got it</button>`
    $('gotIt').onclick = () => panel.close()
    panel.showModal()
  }
}
function controls() {
  displayControl()
  document.body.classList.toggle('still', !prefs.motion)
  $('hangar').hidden = home.hidden
  $('sound').innerHTML = icon(prefs.sound ? 'sound' : 'mute')
  $('sound').setAttribute('aria-pressed', String(prefs.sound))
  $('options').innerHTML = icon(home.hidden ? 'pause' : 'settings')
  $('options').setAttribute('aria-label', home.hidden ? 'Pause' : 'Settings and instructions')
}
function select(next) {
  id = (next + routes.length) % routes.length
  Array.from($('routes').children).forEach((el, i) => el.setAttribute('aria-pressed', String(i === id)))
}
function menu() {
  home.hidden = false
  game.hidden = true
  $('routes').innerHTML = routes
    .map(
      ({ name, art, description }, i) =>
        `<button class="card" aria-label="${i + 1}. ${name}, ${i === 1 ? 'Race ' + pilots[rivalFor(pilot)].name : description}" style="background-image:url(/static/sky/${art}-card.webp)">
      <b>${i + 1}</b><span>${name}</span>${i === 2 ? '<em>Spelling Bee</em>' : ''}${stars(best[i]?.stars || 0)}
    </button>`
    )
    .join('')
  Array.from($('routes').children).forEach((el, i) => (el.onclick = () => select(i)))
  select(id)
  controls()
}

async function hangar() {
  menuSound()
  const { hangar: show } = await import('./hangar.js')
  if (flight || panel.open) return
  show(panel, { pilot, paint }, best, prefs, (key, n) => {
    if (key !== pilot || n !== paint) audio.note(n + 2)
    pilot = key
    paint = n
    save()
    select(id)
    $('routes').children[1].setAttribute(
      'aria-label',
      '2. Sunset Canyon, Race ' + pilots[rivalFor(pilot)].name
    )
  })
}
function notebook() {
  const words = Object.keys(book).sort()
  if (!words.length) return '<p>Fly Aurora Peaks to collect your first words.</p>'
  return [0, 1, 2]
    .map((level) => {
      const list = words.filter((word) => book[word] === level)
      if (!list.length) return ''
      return (
        '<h3>' +
        ['Practise again', 'One clean flight', 'Mastered'][level] +
        ' · ' +
        list.length +
        '</h3><div class="practiceList">' +
        list.map((w) => '<span>' + w + '</span>').join('') +
        '</div>'
      )
    })
    .join('')
}
function settings() {
  menuSound()
  panel.innerHTML = `<button class="round close" aria-label="Close">${icon('close')}</button>
    <h2 id="heading">Cockpit</h2>
    <nav class="tabs" aria-label="Pilot options">
      <button aria-pressed="true">Settings</button>
      <button aria-pressed="false">How to fly</button>
      <button aria-pressed="false">Word book</button>
    </nav>
    <section id="book" hidden><p>Spell a word without mistakes or hints on two flights to master it.</p>${notebook()}</section>
    <div id="guide" hidden>
    <img class="pilot" src="/static/sky/fox-front.webp" alt="">
    <p>Type the words to fly. Each letter adds thrust. Slow down for too long and a rescue balloon will take you back to a checkpoint.</p>
    <p>Beat the timer to pocket an item. Choose the first letter of either word at a fork. Longer words earn stronger powers. Press Space or tap the item to use it.</p>
    <p>Protect your lead with a shield or flares. A Star Rocket chases the pilot ahead. If you have no protection, type three clean letters for one emergency dodge per lap.</p>
    <p>Choose 1–5 laps. Type launch during the countdown. Get it right before GO without a mistake for a Perfect Launch boost! Type land on approach. Five clean words trigger overdrive. Practice has no rivals or stalls.</p>
    <p>In Aurora Peaks, listen and spell the whole word using Indian English spellings. Press ← to hear it again or → for a letter. After three clean spellings, earn a boost. Replay as often as you like.</p>
    <p>Use ← → to pick a course and Esc to pause.</p>
    </div>
    <div id="mix">
    <label>Graphics <select id="quality"><option value="auto">Auto</option><option value="low">Performance</option><option value="high">High</option><option value="ultra">Ultra</option></select></label>
    <label>Sound <input type="checkbox" name="sound"></label>
    <label>Music <input type="range" name="music" min="0" max="1" step="0.05"></label>
    <label>Sound effects <input type="range" name="effects" min="0" max="1" step="0.05"></label>
    <label>Pilot voices <input type="checkbox" name="voice"></label>
    <label>Cinematic spinouts <input type="checkbox" name="cinematic"></label>
    <label>Reduce motion <input type="checkbox" name="reduce"></label>
    <label>On-screen keyboard <input type="checkbox" name="keys"></label>
    </div>
`
  panel.querySelector('.close').onclick = () => panel.close()
  $('quality').value = prefs.quality
  $('quality').onchange = () => {
    prefs.quality = $('quality').value
    save()
  }
  const tabs = panel.querySelectorAll('.tabs button')
  tabs.forEach(
    (el, i) =>
      (el.onclick = () => {
        tabs.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
        $('mix').hidden = i !== 0
        $('guide').hidden = i !== 1
        $('book').hidden = i !== 2
        audio.note(i + 1)
      })
  )
  for (const input of panel.querySelectorAll('input')) {
    if (input.type === 'range') {
      input.value = prefs[input.name]
      input.oninput = () => {
        prefs[input.name] = input.valueAsNumber
        audio.configure(prefs)
        if (input.name === 'effects') audio.note(1)
        save()
      }
      continue
    }
    const reduce = input.name === 'reduce'
    input.checked = reduce ? !prefs.motion : prefs[input.name]
    input.onchange = () => {
      overridden.add(reduce ? 'motion' : input.name)
      if (reduce) prefs.motion = !input.checked
      else prefs[input.name] = input.checked
      controls()
      audio.configure(prefs)
      save()
    }
  }
  panel.showModal()
  panel.scrollTop = 0
}
$('sound').onclick = () => {
  prefs.sound = !prefs.sound
  save()
  controls()
}
window.addEventListener('keydown', (e) => {
  if (panel.open || e.ctrlKey || e.altKey || e.metaKey) return
  // Play receives focus after the reveal. Don't let a held start key activate it.
  if (e.repeat && !home.hidden && (e.key === 'Enter' || e.key === ' ')) e.preventDefault()
  if (home.inert || e.repeat) return
  if (
    home.hidden ||
    e.target.closest('select') ||
    (e.key === 'Enter' && e.target.closest('#mode,#laps'))
  )
    return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    select(id + (e.key === 'ArrowLeft' ? -1 : 1))
    $('routes').children[id].focus()
  }
  if (e.key === 'Enter' && !$('tools').contains(e.target)) {
    e.preventDefault()
    const focused = Array.from($('routes').children).indexOf(e.target)
    if (focused >= 0) select(focused)
    $('play').click()
  }
})
function lapLabel() {
  $('laps').firstElementChild.textContent = prefs.laps + ' ' + (prefs.laps === 1 ? 'lap' : 'laps')
}
lapLabel()
$('laps').onclick = () => {
  panel.innerHTML =
    '<button class="round close" aria-label="Close">' +
    icon('close') +
    '</button><h2 id="heading">How many laps?</h2><div class="lapChoices">' +
    [1, 2, 3, 4, 5]
      .map(
        (n) =>
          '<button data-laps="' + n + '" aria-pressed="' + (n === prefs.laps) + '">' + n + '</button>'
      )
      .join('') +
    '</div><p>Choose one for a quick flight or five for a marathon.</p>'
  const buttons = [...panel.querySelectorAll('[data-laps]')]
  buttons.forEach((b, i) => {
    b.onclick = () => {
      prefs.laps = i + 1
      save()
      lapLabel()
      panel.close()
      menuSound()
      $('play').focus({ preventScroll: true })
    }
    b.onkeydown = (e) => {
      if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
        e.preventDefault()
        buttons[(i + (e.key === 'ArrowRight' ? 1 : 4)) % 5].focus()
      }
    }
  })
  panel.querySelector('.close').onclick = () => panel.close()
  panel.showModal()
  buttons[prefs.laps - 1].focus()
}
classPicker($('mode'), panel, prefs, () => {
  save()
  menuSound()
})
menu()

const audio = new AudioTrack()
panel.addEventListener('beforetoggle', (e) => {
  if (!prefs.sound || !audio.enabled) return
  const cue = audio.play('open')
  if (cue) cue.playbackRate = e.newState === 'open' ? 1.1 : 0.8
})
welcome(prefs, save, () => {
  controls()
  audio.configure(prefs)
  audio.music('hangar')
  audio.play('swell')
})
function menuSound() {
  audio.configure(prefs)
  audio.music('hangar')
  audio.note(id)
}
$('routes').addEventListener('click', menuSound)
window.addEventListener('keydown', (e) => {
  if (!home.inert && !home.hidden && !panel.open && ['ArrowLeft', 'ArrowRight'].includes(e.key))
    menuSound()
})
let flight, world, instruments, frame, load
let previousTick = 0,
  idle = 0
async function launch() {
  cleanup()
  document.activeElement?.blur()
  const current = (flight = new Race(id, prefs.mode, pilot, best[id]?.recent, {
    book,
    laps: prefs.laps,
    cinematic: prefs.cinematic && prefs.motion
  }))
  home.hidden = true
  game.hidden = false
  instruments = makeHud(game, flight, prefs.keys, pilot, type, use, help)
  controls()
  audio.configure(prefs)
  audio.music(['soar', 'sunset', 'aurora'][id])
  if (flight.bee) audio.prepareWords(flight.bee.level)
  const intro = briefing(game, id, prefs.mode, flight.laps)
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  if (flight !== current) return
  const controller = (load = new AbortController())
  const fallback = $('standby')
  function lost() {
    if (controller.signal.aborted) return
    world?.dispose()
    world = null
    fallback.hidden = false
  }
  const timer = setTimeout(() => controller.abort(), 14000)
  try {
    const module = await Promise.race([
      import('./world.js'),
      new Promise((resolve) =>
        controller.signal.addEventListener('abort', () => resolve(null), { once: true })
      )
    ])
    const createWorld = module?.createWorld
    if (!controller.signal.aborted) {
      const next = await Promise.race([
        createWorld(
          $('scene'),
          current,
          routes[id].art,
          prefs.motion,
          pilot,
          paint,
          prefs.quality,
          controller.signal,
          lost,
          intro.progress
        ),
        new Promise((resolve) =>
          controller.signal.addEventListener('abort', () => resolve(null), { once: true })
        )
      ])
      if (next && !controller.signal.aborted) {
        world = next
        fallback.hidden = true
      } else next?.dispose()
    }
  } catch (error) {
    console.warn('3D unavailable', error)
  } finally {
    clearTimeout(timer)
  }
  if (current !== flight) return
  intro.close()
  previousTick = performance.now()
  if (!flight.paused) {
    audio.play('start')
    audio.say('launch')
  }
  frame = requestAnimationFrame(tick)
}
function tick(now) {
  const dt = Math.min(1, Math.max(0, (now - previousTick) / 1000))
  previousTick = now
  if (!flight.paused) {
    const count = Math.ceil(flight.countdown)
    flight.advance(dt)
    if (count !== Math.ceil(flight.countdown)) audio.note(count === 1 ? 5 : 1)
    react()
    instruments.draw()
    world?.draw(dt)
    audio.engine(flight)
    if (flight.done) {
      finish()
      return
    }
    idle += dt
    if (idle > 30) pause()
  }
  frame = requestAnimationFrame(tick)
}
function type(letter) {
  if (!flight?.active || $('loading')) return
  idle = 0
  flight.type(letter)
  react()
  instruments.draw()
}
function help(action) {
  if (!flight?.active || !flight.bee?.entry) return
  idle = 0
  if (action === 'listen') {
    if (!prefs.sound) $('sound').click()
    else {
      audio.prepareWords(flight.bee.level)
      audio.ctx?.resume().catch(() => {})
      flight.replay()
    }
  } else if (flight.bee.hint(flight.offset)) audio.note(3)
  react()
  instruments.draw()
}
function use() {
  if (flight?.use()) {
    react()
    instruments.draw()
  }
}
function react() {
  const feedback = []
  for (const { name, value } of flight.events) {
    world?.react(name, value)
    const notice = instruments.notice
    switch (name) {
      case 'hit':
        audio.note(value)
        break
      case 'miss':
        audio.note(-1)
        break
      case 'speak':
        if (value === flight.bee.entry) audio.pronounce(flight.bee)
        break
      case 'spelled':
        audio.endWord()
        save()
        break
      case 'spellingStreak':
        notice(value + ' clean spellings!', 1.15)
        break
      case 'word':
        audio.play('pass')
        break
      case 'starter':
        audio.play({ 1: 'crank', 4: 'cough', 6: 'rev' }[value])
        break
      case 'perfect':
        notice('Perfect Launch!', 1.3)
        break
      case 'takeoff':
        audio.play('lift')
        break
      case 'line':
        storeFinish()
        break
      case 'approach':
        audio.endWord()
        audio.say('landing', true)
        break
      case 'touchdown':
        audio.play('touchdown')
        break
      case 'highlight':
        audio.play('rush')
        break
      case 'ignite':
        if (value.source === pilot || value.target === pilot) audio.play('ignition')
        break
      case 'go':
        if (flight.phase !== 'launch') notice('GO!', 0.65)
        break
      case 'offer':
        if (value === 2 && flight.bonusIndex === 1) audio.say('fork')
        break
      case 'earned':
        audio.play('ready')
        if (flight.pickups === 1) audio.say(prefs.keys ? 'tap' : 'pickup')
        notice(items[value].name + ' ready!')
        break
      case 'use':
        if (value !== 'rocket' && value !== 'flares') audio.play(value === 'freeze' ? 'frost' : value)
        notice(items[value].name + '!')
        break
      case 'launch':
        if (value.source === pilot) audio.play('latch')
        if (value.target === pilot) audio.say('rocket', true)
        break
      case 'impact':
      case 'absorb':
      case 'decoy': {
        const self = value.target === pilot
        if (name === 'decoy' && self) audio.say('decoy', true)
        if (name === 'impact') audio.play(value.kind === 'rocket' ? 'hit' : 'burst')
        else audio.play(name === 'absorb' ? 'repel' : 'flares')
        if (!self)
          feedback.push(
            pilots[value.target].name +
              (name === 'absorb'
                ? ' blocked'
                : name === 'decoy'
                  ? ' dodged'
                  : value.kind === 'freeze'
                    ? ' frozen'
                    : ' spun out')
          )
        else if (name === 'decoy') notice('Rocket dodged!')
        break
      }
      case 'flares':
        if (value === pilot) audio.play('flares')
        break
      case 'chain':
        audio.play('combo')
        notice('Overdrive!')
        break
      case 'warning':
        audio.play('stall')
        audio.say('danger')
        break
      case 'attack':
        audio.note(-1)
        audio.note(0, 0.15)
        audio.say('incoming', true)
        break
      case 'block':
        notice(value === 'rocket' ? 'Rocket blocked!' : 'Gust blocked!')
        break
      case 'tumble':
        audio.play('spin')
        notice(value === 'rocket' ? 'Rocket hit!' : 'Caught in a gust!')
        break
      case 'rescue':
        audio.play('rescue')
        break
      case 'saved':
        notice('Back in the air!')
        break
      case 'lap':
        audio.play('stars')
        if (flight.lap === flight.laps) audio.say('lastlap')
        notice(flight.lap === flight.laps ? 'Final lap!' : 'Lap ' + flight.lap, 2)
        break
    }
  }
  if (feedback.length) instruments.notice(feedback.join(' · ') + '!')
  flight.events.length = 0
}
function cleanup() {
  cancelAnimationFrame(frame)
  panel.close()
  // Preserve the content while the native closing animation runs.
  const oldPanel = panel.firstElementChild
  setTimeout(() => {
    if (!panel.open && panel.firstElementChild === oldPanel) panel.replaceChildren()
  }, 175)
  load?.abort()
  world?.dispose()
  world = null
  flight = null
  idle = 0
  audio.stop()
  game.replaceChildren()
}
function back() {
  cleanup()
  menu()
  menuSound()
}
function pause() {
  if (!flight || flight.done || panel.open) return
  flight.paused = true
  flight.highlight = null
  audio.stop()
  panel.innerHTML = `<h2 id="heading">Race paused</h2><p>${routes[id].name} · Lap ${flight.lap} of ${flight.laps}</p>
 <img class="pilot" src="/static/sky/${pilot}-front.webp" alt="">
 <p>${flight.bee ? 'Listen and spell the whole word. Replay the sound or use Hint for help.' : 'Type to keep your lift. Beat the timer to earn an item. Tap it or press Space to use it.'}</p>
 <button class="gold" id="resume">Resume</button><button class="blue" id="restart">Start over</button>
 <button class="blue homeKey" id="homeBtn">${icon('home')} Home</button>`
  $('resume').onclick = resume
  $('restart').onclick = launch
  $('homeBtn').onclick = back
  panel.showModal()
}
function resume() {
  panel.close()
  idle = 0
  previousTick = performance.now()
  flight.paused = false
  audio.configure(prefs)
  audio.music(['soar', 'sunset', 'aurora'][id])
  if (flight.bee?.entry) audio.pronounce(flight.bee)
  document.activeElement?.blur()
}
function storeFinish() {
  const score = flight.stats()
  const old = best[id]
  const previous = old?.byLaps?.[flight.laps] ?? (!old?.byLaps && flight.laps === 2 ? old : null)
  flight.result = { score, newPaint: !unlocked(id + 1, best), isBest: score.wpm > (previous?.wpm ?? 0) }
  best[id] = raceRecord(old, score, flight.laps)
  save()
}
function reportCard(bee) {
  const { completed, clean, mastered, review } = bee.report
  const practice = [...review]
  return (
    '<section class="report"><h3>' +
    icon('book') +
    ' Spelling report</h3>' +
    '<div class="score"><b>' +
    completed +
    '<small>Spelled</small></b><b>' +
    clean +
    '<small>No hints or errors</small></b><b>' +
    mastered +
    '<small>Newly mastered</small></b></div>' +
    (practice.length
      ? '<p>Practise again</p><div class="practiceList">' +
        practice.map((word) => '<span>' + word + '</span>').join('') +
        '</div>'
      : '<p>All clear for this flight!</p>') +
    '<small>Spell a word cleanly on two flights to master it.</small></section>'
  )
}

function finish() {
  audio.stop()
  audio.play('win')
  const { score, newPaint, isBest } = flight.result
  const personal = best[id].byLaps[flight.laps]
  const current = flight
  let last = performance.now()
  function celebrate(now) {
    if (flight !== current || panel.open) return
    world?.draw((now - last) / 1000)
    last = now
    frame = requestAnimationFrame(celebrate)
  }
  if (prefs.motion) frame = requestAnimationFrame(celebrate)
  setTimeout(
    () => {
      if (flight !== current) return
      const title = flight.practice
        ? 'Practice complete!'
        : ['', 'First place!', 'Second place!', 'Third place!'][flight.place]
      panel.innerHTML = `
      <div class="awards">${stars(score.stars)}</div>
      <h2 id="heading">${title}</h2>
      <div class="finalScore">${score.score.toLocaleString('en')} pts</div>
      <div class="score"><b>${score.wpm}<small>WPM</small></b><b>${score.accuracy}%<small>Accuracy</small></b><b>${flight.bestStreak}<small>Best streak</small></b></div>
      ${flight.bee ? reportCard(flight.bee) : ''}
      <p>${isBest ? 'New speed record! ' : ''}${routes[id].name}<br>${flight.laps}-lap best · ${personal.score} pts · ${personal.wpm} WPM · ${personal.accuracy}%</p>
      ${newPaint && id > 0 ? '<p>' + pilots[id === 1 ? 'pip' : 'luna'].name + ' joined your hangar!</p>' : ''}
      ${newPaint ? `<button id="wear" aria-pressed="false">Unlocked! Fly in ${paints[id + 1].name}</button>` : ''}
      <button class="gold" id="next" autofocus>${id === 2 ? icon('home') + ' Home' : 'Next flight →'}</button>
      <button class="blue" id="again">Fly again</button>
      ${id === 2 ? '' : '<button class="blue homeKey" id="homeBtn">' + icon('home') + ' Home</button>'}`
      if (newPaint)
        $('wear').onclick = () => {
          pilot = 'fox'
          paint = id + 1
          $('wear').textContent = paints[paint].name + ' equipped!'
          $('wear').setAttribute('aria-pressed', 'true')
          audio.note(4)
          save()
        }
      if (!document.hidden) audio.say('finish')
      $('next').onclick =
        id === 2
          ? back
          : () => {
              id++
              launch()
            }
      $('again').onclick = launch
      if ($('homeBtn')) $('homeBtn').onclick = back
      panel.showModal()
      panel.scrollTop = 0
      if (prefs.motion) [0, 2, 4].forEach((n, i) => audio.note(n, i * 0.16))
    },
    prefs.motion ? 650 : 300
  )
}

$('sound').addEventListener('click', () => {
  if (!home.hidden) menuSound()
  else {
    audio.configure(prefs)
    if (flight?.bee) {
      audio.prepareWords(flight.bee.level)
      if (flight.bee.entry) audio.pronounce(flight.bee)
    }
    $('sound').blur()
  }
})
$('options').onclick = () => (flight ? pause() : settings())
$('play').onclick = launch
$('hangar').onclick = hangar
function loseFocus() {
  pause()
  audio.stop()
}
window.addEventListener('blur', loseFocus)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) loseFocus()
})
panel.addEventListener('close', () => {
  if (!flight && !panel.open && $('tools').contains(document.activeElement)) {
    $('play').focus({ preventScroll: true })
  }
})
panel.addEventListener('cancel', (e) => {
  if (!flight) return
  e.preventDefault()
  if (flight.done) back()
  else resume()
})
window.addEventListener('keydown', (e) => {
  if (!flight || panel.open || flight.done) return
  if (e.key === 'Escape' && !e.repeat) {
    e.preventDefault()
    pause()
  }
  if (flight.bee?.entry && !e.repeat && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault()
    help(e.key === 'ArrowLeft' ? 'listen' : 'clue')
    return
  }
  if (e.code === 'Space' && !e.repeat) {
    e.preventDefault()
    use()
  }
  const letter = keyLetter(e)
  if (letter) {
    e.preventDefault()
    type(letter)
  }
})
