import '@fontsource/fredoka/latin-700.css'
import '@fontsource/nunito/latin-900.css'
import './style.css'
import { pilots, canFly, rivalFor, paints, unlocked, routes, Flight, keyLetter, records } from './flight.js'
import { icon, stars } from './icons.js'
import { canExpand, toggleDisplay, displayHelp } from './screen.js'
import { AudioTrack } from './sound.js'

const $ = (id) => document.getElementById(id)
const home = $('home'),
  panel = $('panel'),
  game = $('game')
let id = 0
let prefs = {
  sound: true,
  voice: true,
  music: 0.8,
  effects: 0.9,
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  keys: matchMedia('(pointer:coarse)').matches
}
const overridden = new Set()
let best = [],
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
    if (Array.isArray(saved.best))
      best = saved.best.map((row) => {
        if (!row) return null
        return Object.fromEntries(
          ['stars', 'accuracy', 'wpm', 'score', 'recent'].map((k) => [k, Number(row[k]) || 0])
        )
      })
    if (typeof saved.pilot === 'string' && canFly(saved.pilot, best)) pilot = saved.pilot
    if (Number.isInteger(saved.paint) && unlocked(saved.paint, best)) paint = saved.paint
  }
} catch {}
function save() {
  const savedPrefs = { ...prefs }
  for (const key of ['motion', 'keys']) if (!overridden.has(key)) delete savedPrefs[key]
  try {
    localStorage.setItem('sky-sprint-v1', JSON.stringify({ prefs: savedPrefs, best, paint, pilot }))
  } catch {}
}
const screenButton = $('expand')
function displayControl() {
  const full = !!document.fullscreenElement
  const installed =
    navigator.standalone || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches
  screenButton.hidden = !full && (installed || (home.hidden && !canExpand(document)))
  const label = full ? 'Exit full screen' : canExpand(document) ? 'Full screen' : 'How to play full screen'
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
      <b>${i + 1}</b><span>${name}</span>${stars(best[i]?.stars || 0)}
    </button>`
    )
    .join('')
  Array.from($('routes').children).forEach((el, i) => (el.onclick = () => select(i)))
  select(id)
  controls()
}
function hangar() {
  menuSound()
  panel.innerHTML = `<button class="round close" aria-label="Close">${icon('close')}</button>
    <h2 id="heading">Your hangar</h2>
    <div class="fleet">${Object.entries(pilots)
      .map(
        ([key, p]) => `
      <button data-pilot="${key}" ${canFly(key, best) ? '' : 'disabled'}>
        <img src="/static/sky/${key}-front.webp" alt="">
        <span>${p.name}<small>${p.vehicle}</small></span>
        <em>${canFly(key, best) ? 'Select' : 'Finish ' + routes[p.course].name}</em>
      </button>`
      )
      .join('')}</div>
    <section id="paint">
      <div class="swatches" aria-label="Plane paint">${paints.map(({ name, color }, n) => `<button style="--paint:${color}" aria-label="${name}" aria-pressed="${paint === n}" ${unlocked(n, best) ? '' : 'disabled'}></button>`).join('')}</div>
      <p id="paintName">${paints[paint].name} · Finish flights to unlock colors</p>
    </section>
    <button class="gold" id="ready">Ready</button>`
  panel.querySelector('.close').onclick = $('ready').onclick = () => {
    panel.close()
    $('play').focus({ preventScroll: true })
  }
  const fleet = panel.querySelectorAll('.fleet button')
  function refresh() {
    for (const button of fleet) {
      const active = button.dataset.pilot === pilot
      button.setAttribute('aria-pressed', String(active))
      if (!button.disabled) button.querySelector('em').textContent = active ? 'Flying' : 'Select'
    }
    $('paint').hidden = pilot !== 'fox'
    $('routes').children[1].setAttribute(
      'aria-label',
      '2. Sunset Canyon, Race ' + pilots[rivalFor(pilot)].name
    )
    panel.querySelector('[data-pilot="fox"] img').src = '/static/sky/fox-front' + (paint || '') + '.webp'
  }
  for (const button of fleet)
    button.onclick = () => {
      pilot = button.dataset.pilot
      refresh()
      audio.note(3)
      save()
    }
  refresh()
  const swatches = panel.querySelectorAll('.swatches button')
  swatches.forEach(
    (el, n) =>
      (el.onclick = () => {
        paint = n
        swatches.forEach((b, i) => b.setAttribute('aria-pressed', String(i === paint)))
        $('paintName').textContent = paints[n].name
        refresh()
        audio.note(2 + n)
        save()
      })
  )
  panel.showModal()
}

function settings() {
  menuSound()
  panel.innerHTML = `<button class="round close" aria-label="Close">${icon('close')}</button>
    <h2 id="heading">Cockpit</h2>
    <nav class="tabs" aria-label="Pilot options">
      <button aria-pressed="true">Settings</button>
      <button aria-pressed="false">How to fly</button>
    </nav>
    <div id="guide" hidden>
    <img class="pilot" src="/static/sky/fox-front.webp" alt="">
    <p>Choose a sky and press Play. Type the word inside each ring. If you miss a letter, try it again. No spaces needed!</p>
    <p>Earn a star every 5 rings. Type 3 words without a slip to light up your trails.</p>
    <p>Two rings? Type the left word to save a streak from one slip. Type the right word for double points on the next 3 rings.</p>
    <p>Race ${pilots[rivalFor(pilot)].name} in Sunset Canyon. Your rival adapts to your last race. In Aurora Peaks, type the commands to put on an air show.</p>
    <p>Use ← → to pick a flight and Esc to pause.</p>
    </div>
    <div id="mix">
    <label>Sound <input type="checkbox" name="sound"></label>
    <label>Music <input type="range" name="music" min="0" max="1" step="0.05"></label>
    <label>Sound effects <input type="range" name="effects" min="0" max="1" step="0.05"></label>
    <label>Pilot voices <input type="checkbox" name="voice"></label>
    <label>Reduce motion <input type="checkbox" name="reduce"></label>
    <label>On-screen keyboard <input type="checkbox" name="keys"></label>
    </div>
    <a href="/classic/index.html">Play Cosmic Typing Classic</a>`
  panel.querySelector('.close').onclick = () => panel.close()
  const tabs = panel.querySelectorAll('.tabs button')
  tabs.forEach(
    (el, i) =>
      (el.onclick = () => {
        tabs.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
        $('mix').hidden = i === 1
        $('guide').hidden = i === 0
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
  if (panel.open || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return
  if (home.hidden) return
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
menu()

const audio = new AudioTrack()
function menuSound() {
  audio.configure(prefs)
  audio.music('hangar')
  audio.note(id)
}
$('routes').addEventListener('click', menuSound)
window.addEventListener('keydown', (e) => {
  if (!home.hidden && !panel.open && ['ArrowLeft', 'ArrowRight'].includes(e.key)) menuSound()
})
let flight, world, idle, clearNotice
const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']

function launch() {
  cleanup()
  document.activeElement?.blur()
  const { art, name } = routes[id]
  const rival = pilots[rivalFor(pilot)].name
  flight = new Flight(id, best[1]?.recent ?? best[0]?.recent)
  home.hidden = true
  game.hidden = false
  game.classList.toggle('keyboard', prefs.keys)
  game.style.setProperty('--backdrop', 'url(/static/sky/' + art + '.webp)')
  game.innerHTML = `
    <div id="scene">
      <div id="lite"><div class="ring"></div><img src="/static/sky/${pilot === 'fox' ? 'plane' + (paint || '') : pilot + '-rear'}.webp" alt=""><div class="copies"></div></div>
      <div id="target" aria-live="polite"></div><div id="second"></div><div id="fork"></div>
      <div id="hint"></div><div id="program"></div>
      <div id="notice" role="status"></div><div id="combo"></div>
    </div>
    <div id="hud"><span class="pill"><span class="name">${name}</span><span id="count"></span></span></div>
    <div class="pill" id="points"></div><div id="distance"><div></div>${[1, 2, 3].map((n) => '<b style="left:' + (n * 100) / 3 + '%">' + icon('star') + '</b>').join('')}</div>
    <div id="deck" ${prefs.keys ? '' : 'hidden'}>${rows.map((row) => '<div>' + [...row].map((k) => '<button data-key="' + k + '">' + k + '</button>').join('') + '</div>').join('')}</div>`
  if (flight.rival) {
    $('distance').insertAdjacentHTML('beforeend', '<i id="pip">' + rival + '</i>')
    // Convert the same five-gate milestones to letter distance in race mode.
    $('distance')
      .querySelectorAll('b')
      .forEach((mark, i) => {
        mark.style.left =
          (100 * flight.gates.slice(0, (i + 1) * 5).reduce((n, g) => n + g.word.length, 0)) /
            flight.rival.letters +
          '%'
      })
    const marker = $('pip')
    const run = flight
    function race() {
      if (flight !== run) return
      const { pip } = run.race(performance.now())
      marker.style.left = pip * 100 + '%'
      if (!run.done) requestAnimationFrame(race)
    }
    race()
  }
  $('lite').style.setProperty('--plane', 'url(' + $('lite').querySelector('img').src + ')')
  const tap = (e) => {
    if (e.target.dataset.key) type(e.target.dataset.key)
  }
  $('deck').onpointerdown = (e) => {
    if (e.button === 0) tap(e)
  }
  $('deck').onclick = (e) => {
    if (e.detail === 0) tap(e)
  }
  update()
  controls()
  audio.configure(prefs)
  audio.music(['soar', 'sunset', 'aurora'][id])
  audio.play('start')
  audio.say(['takeoff', rivalFor(pilot), 'showtime'][id])
  mountWorld(flight, art)
}

function update() {
  const { index, offset, gate, hint, streak, done } = flight
  $('count').textContent = index + ' / 15'
  $('distance').firstElementChild.style.width =
    (flight.rival ? flight.race(performance.now()).player * 100 : (index / 15) * 100) + '%'
  $('distance')
    .querySelectorAll('b')
    .forEach((b, i) => b.classList.toggle('lit', index >= (i + 1) * 5))
  $('points').textContent =
    flight.score.toLocaleString('en') +
    ' pts' +
    (flight.shield ? '  ·  Shield' : '') +
    (flight.turbo ? '  ·  2× for ' + flight.turbo : '')
  if (done) {
    for (const el of ['target', 'hint', 'program', 'combo', 'fork', 'second']) $(el).replaceChildren()
    $('deck').hidden = true
    return
  }
  const fork = flight.choosing
  const path = id === 2 ? '' : fork ? 'both' : gate.action || ''
  $('scene').dataset.path = path
  $('fork').innerHTML = fork ? '<b>Save streak</b><b>2× points</b>' : ''
  const spell = (word) =>
    [...word]
      .map(
        (c, i) =>
          '<span class="' +
          (i < offset ? 'correct' : i === offset ? (hint ? 'next error' : 'next') : '') +
          '">' +
          c +
          '</span>'
      )
      .join('')
  $('target').innerHTML = spell(gate.word)
  $('second').innerHTML = fork ? spell(gate.options[1].word) : ''
  if (prefs.motion && offset && !hint)
    $('target').children[offset - 1].style.animation = 'tap .19s ease-out'
  $('target').setAttribute('aria-label', fork ? gate.options.map((o) => o.word).join(' or ') : gate.word)
  $('hint').textContent = hint
    ? 'Try “' + hint + '”'
    : fork
      ? 'Type either word to steer'
      : !index && !offset
        ? 'Type the word to fly'
        : ''
  $('combo').textContent = streak >= 2 ? streak + ' word streak' + (streak >= 3 ? '  ⚡' : '') : ''
  $('program').innerHTML = gate.note || ''
  if (flight.rival && !index && !offset)
    $('program').textContent = 'Race ' + pilots[rivalFor(pilot)].name + ' · ' + flight.rival.pace + ' WPM'
  if (gate.star) {
    const words = ['if', 'then', 'left', 'else', 'right'].map(
      (token, i) =>
        '<span class="' +
        (i < gate.index ? 'coded' : i === gate.index ? 'active' : '') +
        '">' +
        token +
        '</span>'
    )
    words.splice(1, 0, '<b>star is left</b>')
    if (gate.star === 'left') words.unshift(icon('star'))
    else words.push(icon('star'))
    $('program').innerHTML = words.join(' ')
  }
  $('deck')
    .querySelectorAll('button')
    .forEach((b) =>
      b.classList.toggle(
        'mark',
        b.dataset.key === gate.word[offset] || (fork && b.dataset.key === gate.options[1].word[0])
      )
    )
  const ring = $('lite').firstElementChild
  ring.style.scale = prefs.motion ? 1 + (offset / gate.word.length) * 0.38 : 1
}

function notice(text) {
  clearTimeout(clearNotice)
  $('notice').textContent = text
  clearNotice = setTimeout(() => {
    $('notice').textContent = ''
  }, 1600)
}

function type(letter) {
  if (!flight || panel.open || flight.done) return
  const now = performance.now()
  const offset = flight.offset
  const result = flight.type(letter, now)
  clearTimeout(idle)
  idle = setTimeout(() => pause(now), 30000)
  audio.note(result === 'miss' ? -1 : offset)
  update()
  world?.react(result)
  if (flight.choosing) $('notice').textContent = ''
  if (flight.saved && !flight.choosing) notice('Shield saved your streak!')
  if (result === 'hit' || (flight.hint && !flight.saved)) $('notice').textContent = ''
  if (result === 'gate') {
    audio.play('pass')
    const { action, index, streak } = flight
    const message =
      id !== 2 && action
        ? action === 'left'
          ? 'Shield ready!'
          : 'Double points!'
        : {
            left: 'Star on the left! ←',
            right: 'Star on the right! →',
            double: 'Double spin!',
            clone: 'Wingmen ready!',
            orbit: 'Orbiting forever!'
          }[action]
    if (flight.choosing && index === 3) audio.say('choice')
    if (action === 'orbit') audio.say('loop')
    if (streak === 3 && !flight.choosing && !flight.done) audio.say('ready')
    if (message) notice(message)
    else if (index % 5 === 0) notice('Star earned!')
    else if (streak === 3 && !flight.choosing) notice('Super trails!')
    if (index % 5 === 0) audio.play('stars')
    if (streak === 3) audio.play('combo')
    if (action)
      audio.play(
        id === 2 ? (action === 'clone' ? 'clone' : 'spin') : action === 'left' ? 'shield' : 'turbo'
      )
    if (flight.wingmen)
      $('lite').querySelector('.copies').className = 'copies show' + (flight.orbit ? ' orbit' : '')
    if (!world && prefs.motion) {
      $('lite').firstElementChild.animate(
        [
          { opacity: 1, scale: 1 },
          { opacity: 0, scale: 3 }
        ],
        { duration: 450 }
      )
      $('lite')
        .querySelector('img')
        .animate(
          [
            { rotate: '0deg' },
            { rotate: action === 'double' ? '360deg' : action === 'left' ? '-22deg' : '22deg' },
            { rotate: action === 'double' ? '720deg' : '0deg' }
          ],
          { duration: 850 }
        )
    }
    if (flight.done) finish()
  }
}

function cleanup() {
  clearTimeout(idle)
  clearTimeout(clearNotice)
  panel.close()
  load?.abort()
  world?.dispose()
  world = null
  flight = null
  audio.stop()
  game.replaceChildren()
}

function back() {
  cleanup()
  menu()
  menuSound()
}

function pause(now = performance.now()) {
  if (!flight || flight.done || panel.open) return
  clearTimeout(idle)
  flight.pause(now)
  audio.stop()
  panel.innerHTML = `<h2 id="heading">Flight paused</h2><p>${routes[id].name} · ${flight.index} of 15 rings</p>
    <img class="pilot" src="/static/sky/${pilot}-front.webp" alt="">
    <p>Type the word in the ring. Each correct letter takes you closer.</p>
    <button class="gold" id="resume">Resume</button><button class="blue" id="restart">Start over</button>
    <button class="plain" id="homeBtn">Choose a flight</button>`
  $('resume').onclick = resume
  $('restart').onclick = launch
  $('homeBtn').onclick = back
  panel.showModal()
}

function resume() {
  panel.close()
  audio.configure(prefs)
  flight.resume(performance.now())
  const now = performance.now()
  if (flight.started !== null) idle = setTimeout(() => pause(now), 30000)
  audio.music(['soar', 'sunset', 'aurora'][id])
  document.activeElement?.blur()
}

function finish() {
  clearTimeout(idle)
  audio.stop()
  audio.play('win')
  const score = flight.stats()
  const newPaint = !unlocked(id + 1, best)
  const isBest = score.wpm > (best[id]?.wpm ?? 0)
  best[id] = { ...records(best[id] || {}, score), recent: score.wpm }
  save()
  const current = flight
  setTimeout(
    () => {
      if (flight !== current) return
      const title = flight.rival
        ? flight.race().won
          ? 'You beat ' + pilots[rivalFor(pilot)].name + '!'
          : 'Race complete!'
        : id === 2
          ? 'Air show complete!'
          : 'Flight complete!'
      panel.innerHTML = `
      <div class="awards">${stars(score.stars)}</div>
      <h2 id="heading">${title}</h2>
      <div class="finalScore">${score.score.toLocaleString('en')} pts</div>
      <div class="score"><b>${score.wpm}<small>WPM</small></b><b>${score.accuracy}%<small>Accuracy</small></b><b>${flight.bestStreak}<small>Best streak</small></b></div>
      <p>${isBest ? 'New speed record! ' : ''}${routes[id].name}<br>High score ${best[id].score} · ${best[id].wpm} WPM · Best accuracy ${best[id].accuracy}%</p>
      ${newPaint && id > 0 ? '<p>' + pilots[id === 1 ? 'pip' : 'luna'].name + ' joined your hangar!</p>' : ''}
      ${newPaint ? `<button id="wear" aria-pressed="false">Unlocked! Fly in ${paints[id + 1].name}</button>` : ''}
      <button class="gold" id="next" autofocus>${id === 2 ? 'Choose a flight' : 'Next flight →'}</button>
      <button class="blue" id="again">Fly again</button>
      ${id === 2 ? '' : '<button class="plain" id="homeBtn">Choose a flight</button>'}`
      if (newPaint)
        $('wear').onclick = () => {
          pilot = 'fox'
          paint = id + 1
          $('wear').textContent = paints[paint].name + ' equipped!'
          $('wear').setAttribute('aria-pressed', 'true')
          audio.note(4)
          save()
        }
      audio.say('victory')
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
      if (prefs.motion) [0, 2, 4].forEach((n, i) => audio.note(n, i * 0.16))
    },
    prefs.motion ? 1900 : 300
  )
}

$('sound').addEventListener('click', () => {
  if (!home.hidden) menuSound()
  else {
    audio.configure(prefs)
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
  const letter = keyLetter(e)
  if (letter) {
    e.preventDefault()
    type(letter)
  }
})

let load
async function mountWorld(current, art) {
  const root = $('scene')
  const fallback = $('lite')
  load = new AbortController()
  const { signal } = load
  const timeout = setTimeout(() => {
    if (!signal.aborted) load.abort()
  }, 20000)
  function lost() {
    if (signal.aborted) return
    world?.dispose()
    world = null
    fallback.hidden = false
  }
  try {
    if (!window.WebGL2RenderingContext) return
    const { createWorld } = await import('./world.js')
    if (signal.aborted) return
    const next = await createWorld(root, current, art, prefs.motion, pilot, paint, signal, lost)
    if (signal.aborted) return next?.dispose()
    world = next
    fallback.hidden = true
  } catch (error) {
    console.warn('Using the lightweight flight view.', error)
  } finally {
    clearTimeout(timeout)
  }
}
