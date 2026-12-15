import { installation } from './install.js'
import { installFeedback } from './tactile.js'
import {
  readCup,
  qualify,
  moves,
  canEnter,
  activeRun,
  chapter,
  recordFlight,
  restoreClub,
  trailOptions
} from './cup.js'
import { grandPrix, shortFilm, storyMode } from './story.js'
import '@fontsource/fredoka/latin-700.css'
import '@fontsource/nunito/latin-900.css'
import './style.css'
import { readBook } from './spelling.js'
import './race.css'
import './briefing.css'
import './bee.css'
import './joy.css'
import { wings } from './lessons.js'
import { flyToSlot, letterShower } from './rewards.js'
import './welcome.css'
import './midnight.css'
import './club.css'
import './install.css'
import { welcome } from './welcome.js'
import { classPicker, briefing } from './briefing.js'
import { Race, items, classes, readDecks } from './race.js'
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

const installer = installation(window)
const $ = (id) => document.getElementById(id)
const home = $('home'),
  panel = $('panel'),
  game = $('game')
const music = ['soar', 'sunset', 'aurora', 'midnight']
let cup = [],
  story = false
let id = 0
let prefs = {
  mode: 'rookie',
  laps: 2,
  cinematic: true,
  invited: false,
  wings: false,
  quality: 'auto',
  sound: true,
  haptics: true,
  fullscreen: true,
  voice: true,
  music: 0.8,
  effects: 0.9,
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  keys: matchMedia('(pointer:coarse)').matches
}
const overridden = new Set()
const usedPowers = new Set()
let club = restoreClub({}, []),
  decks = {},
  book = {},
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
    if (Array.isArray(saved.usedPowers))
      for (const value of saved.usedPowers) if (Object.hasOwn(items, value)) usedPowers.add(value)
    best = importRecords(saved)
    const previous = readCup(saved.cup)
    club = restoreClub(saved.club, previous)
    cup = activeRun(previous)
    decks = readDecks(saved.decks)
    if (club.cups) best[3] = { ...best[3], cup: true }
    else if (prefs.mode === 'champion') prefs.mode = 'ace'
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
      JSON.stringify({
        version: 2,
        prefs: savedPrefs,
        best,
        cup,
        club,
        decks,
        paint,
        pilot,
        book,
        usedPowers: [...usedPowers]
      })
    )
  } catch {}
}
const screenButton = $('expand')
function displayControl() {
  const full = !!document.fullscreenElement
  home.classList.toggle('immersive', full)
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
  $('school').hidden = $('hangar').hidden = home.hidden
  const firstFlight = !prefs.invited && !best.some((row) => row?.stars)
  $('school').classList.toggle('firstFlight', firstFlight)
  $('school').innerHTML =
    wings + '<span>Flight School</span>' + (firstFlight ? '<b class="startHere">Start here</b>' : '')
  $('school').setAttribute('aria-label', firstFlight ? 'Flight School, start here' : 'Flight School')
  $('school').classList.toggle('graduate', prefs.wings)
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
  story = false
  $('story').querySelector('span').textContent = cup.length && cup[3] !== 1 ? 'Continue' : 'Story'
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
  show(panel, { pilot, paint, club }, best, prefs, (key, n, trail) => {
    club.trail = trail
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
    <p>Three words earn a power. Tap a card or press ← or →. In Sunset Canyon, pick a card and type its word before time runs out. Longer words earn stronger powers.</p>
    <p>Tap your gold button or press Space. Boost speeds you up. Shield blocks one hit. Star Rocket spins one pilot ahead. Cyclone spins all rivals. On Midnight Circuit, Space types a gap when you reach it. Otherwise it activates your item. Enter always activates it. If you have no protection, type three clean letters for one emergency dodge per lap.</p>
    <p>Choose 1–5 laps. Type launch during the countdown. Get it right before GO without a mistake for a Perfect Launch boost! Type land on approach. Five clean words trigger overdrive. Practice has no rivals or stalls.</p>
    <p>In Aurora Peaks, listen and spell the whole word using Indian English spellings. Press ← to hear it again or → for a letter. After three clean spellings, earn a boost. If you get stuck, you’ll hear the word again once. Replay as often as you like.</p>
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
    ${typeof navigator.vibrate === 'function' ? '<label>Touch vibration <input type="checkbox" name="haptics"></label>' : ''}
    <label>On-screen keyboard <input type="checkbox" name="keys"></label>
    </div>
`
  panel.querySelector('.close').onclick = () => panel.close()
  installer.attach($('mix'))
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
  if (e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target.closest('button')) {
    e.preventDefault()
    return
  }
  if (document.querySelector('dialog[open]') || e.ctrlKey || e.altKey || e.metaKey) return
  // Play receives focus after the reveal. Don't let a held start key activate it.
  if (e.repeat && !home.hidden && (e.key === 'Enter' || e.key === ' ')) e.preventDefault()
  if (home.inert || e.repeat) return
  if (
    home.hidden ||
    e.target.closest('select') ||
    (e.key === 'Enter' && e.target.closest('#mode,#laps,#story'))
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
const refreshClass = classPicker(
  $('mode'),
  panel,
  prefs,
  () => {
    save()
    menuSound()
  },
  () => club.cups > 0
)
menu()

const audio = new AudioTrack()
installFeedback(prefs, audio)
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
let afterSchool = null
function offerSchool(destination = null) {
  afterSchool = typeof destination === 'function' ? destination : null
  panel.innerHTML =
    '<button class="round close" aria-label="Close">' +
    icon('close') +
    '</button><div class="schoolIntro">' +
    '<div class="schoolPhoto"></div>' +
    wings +
    '<h2 id="heading">Flight School</h2><p>Try Boost and Shield, then send a Star Rocket after Luna!</p><p>One lap · No losing</p>' +
    '<button id="lesson" class="gold">Fly with Kit</button><button id="skipSchool" class="blue">Skip to race</button></div>'
  panel.querySelector('.close').onclick = () => panel.close()
  if (afterSchool) {
    $('skipSchool').textContent = 'Skip to Story'
    panel.querySelector('.schoolIntro p').textContent =
      'New pilot? Try one guided lap before starting your story with Kit.'
  }
  $('lesson').onclick = () => launch(true)
  $('skipSchool').onclick = () => (afterSchool ? afterSchool() : launch())
  panel.showModal()
}
$('school').onclick = offerSchool
function beginChapter(index) {
  if (!canEnter(cup, index)) return
  if (!prefs.invited && !prefs.wings && !cup.length && !best.some((row) => row?.stars)) {
    offerSchool(() => {
      prefs.invited = true
      beginChapter(index)
    })
    return
  }
  cleanup()
  story = true
  id = index
  prefs.invited = true
  save()
  shortFilm(index, audio, prefs, (blend) => launch(false, blend))
}
function replayStory() {
  cup = []
  save()
  beginChapter(0)
}
function invite(mode) {
  if (!mode) return
  const button = $('promote')
  button.onclick = () => {
    prefs.mode = mode
    refreshClass()
    save()
    audio.note(5)
    button.textContent = classes[mode].name + ' selected ✓'
    button.disabled = true
  }
}
function promotion(mode) {
  return mode ? '<button id="promote" class="blue">Try ' + classes[mode].name + ' class ↑</button>' : ''
}
$('story').onclick = () => {
  menuSound()
  grandPrix(cup, prefs, beginChapter, replayStory)
}
function play() {
  if (!prefs.invited && !best.some((row) => row?.stars)) offerSchool()
  else launch()
}
async function launch(lesson = false, blend = false) {
  const school = lesson === true
  prefs.invited = true
  save()
  cleanup()
  document.activeElement?.blur()
  const course = school ? 0 : id
  const avatar = school || story ? 'fox' : pilot
  const current = (flight = new Race(
    course,
    story ? storyMode(prefs) : prefs.mode,
    avatar,
    best[course]?.recent,
    {
      school,
      book,
      decks,
      laps: prefs.laps,
      cinematic: prefs.cinematic && prefs.motion
    }
  ))
  current.story = story
  current.trail = trailOptions[club.trail]
  current.landingStyle = club.landings % 3
  home.hidden = true
  game.hidden = false
  instruments = makeHud(game, flight, prefs.keys, avatar, type, use, help, choose)
  controls()
  audio.configure(prefs)
  audio.prepareEngine()
  audio.music(music[course])
  if (blend) audio.fadeScore(true)
  if (flight.bee) audio.prepareWords(flight.bee.level)
  const intro = briefing(game, course, flight.mode, flight.laps, prefs.keys, school, story, blend)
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
          routes[course].art,
          prefs.motion,
          avatar,
          school ? 0 : paint,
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
  await intro.wait(controller.signal)
  if (flight !== current) return
  intro.close()
  previousTick = performance.now()
  if (!flight.paused) {
    audio.play('start')
    audio.say(school ? 'school' : 'launch')
  }
  frame = requestAnimationFrame(tick)
}
function banter(key, action) {
  if (
    flight.school ||
    flight.bee?.entry ||
    flight.threat ||
    flight.phase !== 'race' ||
    flight.warning ||
    flight.time < 8
  )
    return
  audio.banter(key, action)
}
function tick(now) {
  const dt = Math.min(1, Math.max(0, (now - previousTick) / 1000))
  previousTick = now
  if (!flight.paused) {
    const count = Math.ceil(flight.countdown)
    flight.advance(dt)
    if (count !== Math.ceil(flight.countdown)) audio.note(count === 1 ? 5 : 1)
    react()
    instruments.draw(!!audio.wordSource, world?.reducedFor)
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
let gapAt = -Infinity
function type(letter) {
  if (!flight?.active || $('loading')) return
  if (letter === ' ' && !flight.options[0]?.word.includes(' ')) return
  idle = 0
  const last = flight.options[0]?.word
  const words = flight.words
  flight.type(letter)
  if (flight.words > words && last?.includes(' ')) gapAt = performance.now()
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
function choose(index) {
  if (flight?.choose(index)) {
    idle = 0
    react()
    instruments.draw()
  }
}
function use() {
  const used = flight?.held
  if (flight?.use()) {
    if (!usedPowers.has(used)) {
      usedPowers.add(used)
      save()
    }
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
      case 'mist':
        audio.effect('mist')
        break
      case 'miss':
        audio.note(-1)
        break
      case 'speak':
        if (value === flight.bee.entry) audio.pronounce(flight.bee)
        break
      case 'spelled':
        audio.endWord()
        if (flight.bee.streak && flight.bee.streak % 3 === 0 && flight.glide >= 1.2)
          audio.say(['lovely', 'well', 'great'][(flight.bee.streak / 3 - 1) % 3])
        save()
        break
      case 'spellingStreak':
        notice(value + ' clean spellings!', 1.15)
        break
      case 'move':
        notice(moves[value] + '!')
        audio.play(value === 'barrel roll' ? 'spin' : value === 'hold tight' ? 'shield' : 'boost')
        break
      case 'word':
        letterShower(flight.lastWord, world?.projection)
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
        audio.effect('touchdown')
        if (flight.school || flight.practice || flight.place === 1) audio.effect('victory')
        break
      case 'highlight':
        audio.play('rush')
        break
      case 'ignite':
        if (value.source === flight.pilot || value.target === flight.pilot) audio.play('ignition')
        break
      case 'go':
        if (flight.phase !== 'launch') notice('GO!', 0.65)
        break
      case 'pickup':
        audio.effect('mystery')
        break
      case 'offer':
        if (flight.bonusIndex === 1) audio.say(prefs.keys ? 'forktap' : 'forkkey')
        break
      case 'coach':
        audio.say(value, true)
        break
      case 'choice':
        if (flight.school || flight.bonusIndex === 1)
          audio.say(flight.school ? 'choose' : prefs.keys ? 'choosetap' : 'choosekey', true)
        break
      case 'remind':
        audio.say(value + (prefs.keys ? 'tap' : 'key'), true)
        break
      case 'earned':
        audio.effect('ready')
        flyToSlot(value, flight.school)
        if (flight.id !== 3 && !flight.cueDelay && (flight.school || !usedPowers.has(value))) {
          audio.say(value + (prefs.keys ? 'tap' : 'key'), true)
          if (!flight.school && flight.mode === 'rookie') flight.rest(Math.max(flight.glide, 3.5))
        }
        notice(items[value].name + ' ready!')
        break
      case 'use':
        if (value !== 'rocket') audio.play(value)
        notice(items[value].name + '!')
        break
      case 'launch':
        if (value.source === flight.pilot) audio.play('latch')
        if (value.target === flight.pilot && !flight.school) audio.say('rocket', true)
        break
      case 'overtake':
        banter(value, 'pass')
        break
      case 'impact':
      case 'absorb':
      case 'decoy': {
        const self = value.target === flight.pilot
        if (name !== 'decoy') banter(value.target, name === 'impact' ? 'hit' : 'block')
        if (name === 'decoy' && self) audio.say('decoy', true)
        if (name === 'impact') {
          audio.play(value.kind === 'rocket' ? 'hit' : 'burst')
          if (flight.school && !self) audio.say('great', true)
        } else audio.play(name === 'absorb' ? 'repel' : 'flares')
        if (!self)
          feedback.push(
            pilots[value.target].name +
              (name === 'absorb' ? ' blocked' : name === 'decoy' ? ' dodged' : ' spun out')
          )
        else if (name === 'decoy') notice('3 clean letters · Dodged!')
        break
      }
      case 'chain':
        audio.play('combo')
        notice('Overdrive!')
        break
      case 'warning':
        audio.play('stall')
        audio.say('danger')
        break
      case 'block':
        if (flight.school) audio.say('guarded', true)
        notice('Rocket blocked!')
        break
      case 'tumble':
        audio.play('spin')
        notice('Spinout!')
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
let showing = false
function resetReplay() {
  showing = false
  panel.classList.remove('cinema')
  game.classList.remove('recap')
  $('replayStrip')?.remove()
}
function highlights(full, after) {
  if (!world?.playback || !flight?.done) return after?.()
  cancelAnimationFrame(frame)
  resetReplay()
  showing = full
  if (full) panel.close()
  else panel.classList.add('cinema')
  game.classList.add('recap')
  const strip = document.createElement('div')
  strip.id = 'replayStrip'
  strip.innerHTML = '<strong></strong>' + (full ? '<button class="gold">Results</button>' : '')
  game.append(strip)
  const current = flight
  function end() {
    if (current !== flight || !strip.isConnected) return
    cancelAnimationFrame(frame)
    resetReplay()
    if (after) return after()
    if (full && !panel.open) {
      panel.showModal()
      panel.scrollTop = 0
    }
  }
  if (full) strip.querySelector('button').onclick = end
  const start = performance.now()
  function update(now) {
    if (flight !== current) return
    let title
    try {
      title = world?.playback?.(Math.max(0, now - start) / 1000, full ? 0 : 0.21)
    } catch (error) {
      // A lost graphics context must not trap a pilot in the replay.
      console.warn('Replay interrupted', error)
      if (world) world.playback = null
      $('watch')?.remove()
    }
    if (!title) {
      end()
      return
    }
    if (strip.firstChild.textContent !== title) strip.firstChild.textContent = title
    frame = requestAnimationFrame(update)
  }
  // Automatic results already run inside a frame. Draw the first shot now
  // so opening the card doesn't hold the last runway frame for another tick.
  if (full) frame = requestAnimationFrame(update)
  else update(start)
}
function cleanup() {
  resetReplay()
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
  if (flight) save()
  cleanup()
  menu()
  menuSound()
}
function pause() {
  if (!flight || flight.done || panel.open) return
  flight.paused = true
  // Keep an in-progress camera shot at its current frame until resume.
  flight.resumeWord = !!flight.bee?.entry && !!audio.wordSource
  audio.stop()
  panel.innerHTML = `<div class="pauseHeader" style="--course-art:url('/static/sky/${routes[flight.id].art}-card.webp')"><img src="/static/sky/${flight.pilot}-front.webp" alt=""></div><h2 id="heading">${flight.school ? 'Flight School' : 'Race paused'}</h2><p>${routes[flight.id].name} · Lap ${flight.lap} of ${flight.laps}</p>

 <p>${flight.id === 3 ? 'Use Space for a gap or your item. Enter always uses the item. Listen for spelling on the final lap.' : flight.bee ? 'Listen and spell the whole word. Replay the sound or use Hint for help.' : 'Type to keep your lift. Choose a power, then tap the gold button or press Space.'}</p>
 <button class="gold" id="resume">Resume</button><button class="blue" id="restart">Start over</button>
 <button class="blue homeKey" id="homeBtn">${icon('home')} Home</button>`
  $('resume').onclick = resume
  $('restart').onclick = () => launch(flight.school)
  $('homeBtn').onclick = back
  panel.showModal()
}
function resume() {
  panel.close()
  idle = 0
  previousTick = performance.now()
  flight.paused = false
  audio.configure(prefs)
  audio.music(music[flight.id])
  if (flight.resumeWord && flight.bee?.entry) audio.pronounce(flight.bee)
  if (flight.school && flight.held && !flight.cueDelay)
    audio.say(flight.held + (prefs.keys ? 'tap' : 'key'), true)
  document.activeElement?.blur()
}
const scoreFormat = new Intl.NumberFormat('en')
function storeFinish() {
  club.landings++
  if (flight.school) return
  const score = flight.stats()
  const old = best[id]
  const previous = old?.byLaps?.[flight.laps] ?? (!old?.byLaps && flight.laps === 2 ? old : null)
  flight.result = {
    score,
    newPaint: id < 3 && !unlocked(id + 1, best),
    isBest: score.wpm > (previous?.wpm ?? 0)
  }
  best[id] = raceRecord(old, score, flight.laps)
  if (story) qualify(cup, id, flight.place)
  Object.assign(flight.result, recordFlight(club, flight))
  if (club.cups && best[3]) best[3].cup = true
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
  let shown = false,
    fallback
  audio.stop()
  const current = flight
  const winner = story && !flight.school && id === 3 && flight.place === 1
  if (winner) {
    // The result is already saved. Keep the race and its tape alive until
    // the player leaves the final card, including when the film is skipped.
    shortFilm(4, audio, prefs, () => {
      if (flight !== current) return
      resumeScore()
      if (!document.hidden) audio.say('finish')
      highlights(true, showStats)
    })
    return
  }
  audio.effect('win')
  resumeScore()
  if (flight.school) {
    prefs.wings = true
    save()
    panel.innerHTML =
      '<div class="schoolIntro">' +
      '<div class="schoolPhoto"></div>' +
      wings +
      '<h2 id="heading">Junior Pilot Wings!</h2><p>You boosted, blocked a hit and spun Luna out!</p><button class="gold" id="startRace">Race now</button><button class="blue" id="homeBtn">Home</button></div>'
    if (afterSchool) $('startRace').textContent = 'Start Story →'
    $('startRace').onclick = afterSchool ?? (() => launch())
    $('homeBtn').onclick = back
    audio.say('wing', true)
    panel.showModal()
    return
  }
  const start = performance.now()
  let last = start
  function celebrate(now) {
    if (flight !== current || panel.open) return
    if (now - start >= 650) return showStats()
    try {
      world?.draw(Math.max(0, now - last) / 1000)
    } catch (error) {
      console.warn('Celebration interrupted', error)
      return showStats()
    }
    last = now
    frame = requestAnimationFrame(celebrate)
  }
  if (prefs.motion) {
    frame = requestAnimationFrame(celebrate)
    // A background tab can suspend animation frames during the final pan.
    fallback = setTimeout(showStats, 1000)
  } else setTimeout(showStats, 300)

  function showStats() {
    if (shown || flight !== current) return
    shown = true
    clearTimeout(fallback)
    const { score, newPaint, isBest } = flight.result
    const personal = best[id].byLaps[flight.laps]
    const final = story && id === 3
    const retryGold = story && !final && cup[id] !== 1
    const nextChapter = chapter(cup)
    let nextLabel = id >= 2 ? icon('home') + ' Home' : 'Next flight →'
    if (story) {
      nextLabel = 'Next chapter →'
      if (winner) nextLabel = icon('home') + ' Home'
      else if (final) nextLabel = 'Rematch'
      else if (nextChapter === 3) nextLabel = 'Challenge Blaze →'
      else if (cup.length >= 3) nextLabel = 'Go for gold · ' + routes[nextChapter].name
    }
    const medal = winner
      ? 'Midnight champion!'
      : final
        ? 'So close! Race Blaze again'
        : retryGold
          ? 'Aim for gold'
          : flight.place === 1
            ? 'Gold medal'
            : 'Best · Gold medal'
    const showAgain = !story || (!final && nextChapter !== id)
    const title = flight.practice
      ? 'Practice complete!'
      : ['', 'First place!', 'Second place!', 'Third place!', 'Fourth place!'][flight.place]
    panel.innerHTML = `
      <section class="flightSummary">
      ${
        winner
          ? '<div class="cupPhoto"></div>'
          : `<div class="finishPhoto" style="--course-art:url('/static/sky/${routes[id].art}-card.webp')">
      <img alt="" src="/static/sky/${flight.pilot}-front${flight.pilot === 'fox' && paint ? paint : ''}.webp">
      <span>${routes[id].name}</span></div>`
      }
      <div class="awards">${stars(score.stars)}${world?.playback ? `<button id="watch">${winner ? 'Race replay' : 'Replay'}</button>` : ''}</div>
      ${story ? '<div class="prize">' + medal + '</div>' : ''}
      <h2 id="heading">${title}</h2>
      ${winner ? '<p>Blaze, Thunderbolt, Solar Gold and Champion class unlocked!</p>' : ''}
      ${final ? '<div class="finishOrder">' + flight.order.map((key, i) => '<span>' + (i + 1) + ' · ' + pilots[key].name + '</span>').join('') + '</div>' : ''}
      <div class="finalScore">${scoreFormat.format(score.score)} pts</div>
      <div class="score"><b>${score.wpm}<small>WPM</small></b><b>${score.accuracy}%<small>Accuracy</small></b><b>${flight.bestStreak}<small>Best streak</small></b></div>
      <p>${isBest ? 'New speed record! ' : ''}${flight.laps}-lap best · ${personal.score} pts · ${personal.wpm} WPM · ${personal.accuracy}%</p>
      </section><section class="flightChoices">
      ${flight.bee && (id === 2 || flight.bee.report.completed) ? reportCard(flight.bee) : ''}
      ${newPaint && id > 0 ? '<p>' + pilots[id === 1 ? 'pip' : 'luna'].name + ' joined your hangar!</p>' : ''}
      ${newPaint ? `<button id="wear" aria-pressed="false">Unlocked! Fly in ${paints[id + 1].name}</button>` : ''}
      ${flight.result.unlockedTrail ? '<p class="newTrail">New trail · ' + flight.result.unlockedTrail.name + ' in the hangar</p>' : ''}
      <button class="gold" id="${winner ? 'homeBtn' : 'next'}" autofocus>${nextLabel}</button>
      ${!story || winner ? promotion(flight.result.suggest) : ''}
      ${showAgain ? '<button class="blue" id="again">' + (retryGold ? 'Retry for gold' : 'Fly again') + '</button>' : ''}
      ${winner ? '<button class="blue" id="replayStory">Replay Story</button>' : id >= 2 && !story ? '' : '<button class="blue homeKey" id="homeBtn">' + icon('home') + ' Home</button>'}</section>`
    if (!flight.practice) installer.attach(panel.querySelector('.flightChoices'), true)
    if (!story || winner) invite(flight.result.suggest)
    if (newPaint)
      $('wear').onclick = () => {
        pilot = 'fox'
        paint = id + 1
        $('wear').textContent = paints[paint].name + ' equipped!'
        $('wear').setAttribute('aria-pressed', 'true')
        audio.note(4)
        save()
      }
    if ($('watch')) $('watch').onclick = () => highlights(true)
    if (!winner && !document.hidden) audio.say(final ? 'retry' : 'finish')
    if (winner) $('replayStory').onclick = replayStory
    else
      $('next').onclick = story
        ? final
          ? () => launch()
          : () => (nextChapter === id ? launch() : beginChapter(nextChapter))
        : id >= 2
          ? back
          : () => {
              id++
              launch()
            }
    if ($('again')) $('again').onclick = launch
    if ($('homeBtn')) $('homeBtn').onclick = back
    if (!winner && world?.playback && window.innerWidth > 1100 && window.innerHeight > 760)
      highlights(false)
    panel.showModal()
    panel.scrollTop = 0
    if (prefs.motion) [0, 2, 4].forEach((n, i) => audio.note(n, i * 0.16))
  }
}

$('sound').addEventListener('click', () => {
  if (!home.hidden) menuSound()
  else if (flight?.school && flight.held && prefs.sound && !flight.cueDelay) {
    audio.configure(prefs)
    audio.say(flight.held + (prefs.keys ? 'tap' : 'key'), true)
  } else {
    audio.configure(prefs)
    if (flight?.done) resumeScore()
    else if (flight?.bee) {
      audio.prepareWords(flight.bee.level)
      if (flight.bee.entry) audio.pronounce(flight.bee)
    }
    $('sound').blur()
  }
})
$('options').onclick = () => (flight ? pause() : settings())
$('play').onclick = play
$('hangar').onclick = hangar
function resumeScore() {
  if (flight?.done && !document.hidden && !$('movie')) audio.reprise(music[flight.id])
}
window.addEventListener('focus', resumeScore)
function loseFocus() {
  if ($('movie')) return
  pause()
  audio.stop()
}
window.addEventListener('blur', loseFocus)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) loseFocus()
  else resumeScore()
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
  if (showing && e.key === 'Escape') {
    e.preventDefault()
    $('replayStrip')?.querySelector('button')?.click()
    return
  }
  if (!flight || panel.open || flight.done || $('movie')) return
  if (e.key === 'Escape' && !e.repeat) {
    e.preventDefault()
    pause()
  }
  if ($('loading')) {
    if (e.key === 'Enter' && !e.repeat && !$('startNow').hidden) $('startNow').click()
    return
  }
  if (flight.choice || flight.options.length === 2) {
    const i = ['ArrowLeft', '1'].includes(e.key) ? 0 : ['ArrowRight', '2'].includes(e.key) ? 1 : -1
    if (i >= 0 && !e.repeat) {
      e.preventDefault()
      choose(i)
      return
    }
  }
  if (flight.bee?.entry && !e.repeat && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault()
    help(e.key === 'ArrowLeft' ? 'listen' : 'clue')
    return
  }
  const key = e.code === 'Space' ? ' ' : e.key
  const action = flight.actionFor(key)
  if (action) {
    e.preventDefault()
    if (e.repeat) return
    if (action === 'type') {
      gapAt = performance.now()
      type(' ')
    } else if (key === 'Enter' || performance.now() - gapAt > 240) use()
    return
  }
  const letter = keyLetter(e)
  if (letter) {
    e.preventDefault()
    type(letter)
  }
})
