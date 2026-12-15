import { card, badge } from './rewards.js'
import { LAP, items, classes } from './race.js'
import { icon } from './icons.js'
import { pilots } from './flight.js'

const $ = (id) => document.getElementById(id)
const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
const names = ['1st', '2nd', '3rd', '4th']
// The status slot belongs to the pilot first. Do not replay this note
// after an alert, or show it for manual settings and initial calibration.
export function qualityMessage() {
  let end,
    message = ''
  return (device, time, clear) => {
    if (!clear) {
      if (end !== undefined) end = -1
      return ''
    }
    if (device && end === undefined) {
      message = 'Graphics lowered for this race\nSmoother play on your ' + device
      end = time + 4
    }
    return time < end ? message : ''
  }
}

export function instruments(game, race, keys, pilot, send, use, help, choose) {
  game.classList.toggle('keyboard', keys)
  game.innerHTML = `
 <div id="scene">
   <div id="standby"><img alt="" src="/static/sky/${pilot}-front.webp"></div>
   <div id="position"><strong></strong><span>LAP <b>1</b>/${race.laps}</span></div>
   <div id="course"><i></i>${[pilot, ...race.rivals.map((r) => r.key)].map((k) => '<b title="' + pilots[k].name + '"></b>').join('')}</div>
   <section id="instructions">
     <div id="start" role="timer"></div>
     <div id="engine" role="status"></div>
     <div id="context" hidden></div>
     <div id="beeActions" hidden>
       <button id="listen" title="Replay word (Left arrow)">${icon('sound')}<span>Replay</span></button>
       <button id="clue" title="Reveal a letter (Right arrow)">${icon('hint')} Hint</button>
     </div>
     <div id="words" aria-live="polite"></div>
     <div id="timer"><i></i></div>
     <div id="hint"></div>
   </section>
   <div id="picks" hidden></div>
   <div id="coach" role="status" hidden></div>
   <div id="announcer" role="status"></div>
   <div id="dial"><span><b>0</b> km/h</span><small>LIFT</small><i></i></div>
   <div id="chain"></div>
   <button id="item" aria-live="polite" disabled></button>

 </div>
 <div id="deck" ${keys ? '' : 'hidden'}>${rows.map((row) => '<div>' + [...row].map((k) => '<button data-key="' + k + '">' + k + '</button>').join('') + '</div>').join('')}</div>`
  if (race.id === 3)
    $('deck').lastElementChild.insertAdjacentHTML(
      'beforeend',
      '<button id="space" data-key=" ">Space</button>'
    )
  for (const key of ['listen', 'clue'])
    $(key).onclick = (e) => {
      e.currentTarget.blur()
      help(key)
    }
  const tap = (e) => {
    if (e.target.dataset.key) {
      const key = e.target
      key.classList.add('pressed')
      clearTimeout(key.releaseKey)
      key.releaseKey = setTimeout(() => key.classList.remove('pressed'), 86)
      send(key.dataset.key)
    }
  }
  $('deck').onpointerdown = (e) => {
    if (e.button === 0) tap(e)
  }
  $('deck').onclick = (e) => {
    if (!e.detail) tap(e)
  }
  $('item').onclick = (e) => {
    e.currentTarget.blur()
    use()
  }
  $('picks').onclick = $('words').onclick = (e) => {
    const b = e.target.closest('button[data-choice]')
    if (b) choose(Number(b.dataset.choice))
  }
  const markers = [...$('course').querySelectorAll('b')]
  const rank = $('position').firstElementChild,
    lap = $('position').querySelector('b')
  const speed = $('dial').querySelector('b'),
    lift = $('dial').lastElementChild
  let prev = '',
    message = '',
    until = 0
  function notice(msg, seconds = 1.4) {
    message = msg
    until = race.time + seconds
  }
  function sync() {
    const { offset, hint, options, held, timed, remaining, bee, streak } = race
    const spelling = bee?.entry
    const available = timed && remaining > 0

    const key = [
      race.phase,
      bee?.silent,
      bee?.offerHint,
      bee?.shown?.size,
      bee?.extra,
      race.listening > 0,
      race.ready,
      !!race.countdown,
      race.words,
      !!race.glide,
      !!race.choice,
      options.length,
      offset,
      hint,
      held,
      race.lane !== 0,
      available,
      !!race.shield,

      !!race.recovering,
      !!race.boost
    ].join('/')
    if (prev === key) return
    prev = key
    const choosing = race.choice
    $('picks').hidden = !choosing
    if (choosing) {
      $('picks').innerHTML =
        '<div class="pickTitle">' +
        (keys ? 'Tap a power' : 'Choose a power · ← or →') +
        '</div><div class="pickCards">' +
        choosing.map(card).join('') +
        '</div>' +
        (race.school ? '' : '<div class="pickClock"><i></i></div>')
    }
    if (!choosing) $('picks').replaceChildren()
    $('words').innerHTML = options
      .map(
        (
          { word, item },
          i
        ) => `<${options.length > 1 ? 'button data-choice="' + i + '"' : 'div'} class="ticket ${available ? 'pick' : ''} ${items[item]?.power === 2 ? 'rare' : ''}">
     ${available ? `<label>${badge(item)} ${items[item].name}</label>` : ''}

     <span id="${i ? 'second' : 'target'}">${[...(spelling ? bee.mask(offset) : word)].map((c, j) => '<i class="' + (j < offset ? 'correct' : j === offset ? 'current' : '') + '">' + (c === ' ' ? '<span class="gapKey"> </span>' : c) + '</i>').join('')}</span>
   </${options.length > 1 ? 'button' : 'div'}>`
      )
      .join('')
    $('hint').textContent = hint
      ? 'Try ' + options.map((o) => o.word[offset]).join(' or ')
      : available
        ? options.length === 2
          ? 'Pick one and type it · Longer is stronger'
          : items[options[0].item].description
        : timed
          ? 'Time’s up • Finish the word'
          : race.words === 0
            ? 'Type to fly'
            : ''
    if (options[0]?.word.includes(' '))
      $('hint').textContent = hint
        ? 'Try ' + (options[0].word[offset] === ' ' ? 'Space' : options[0].word[offset])
        : 'Space between words'
    const grid = race.phase === 'launch'
    const ready = grid && race.ready
    $('scene').classList.toggle('armed', ready)
    $('engine').hidden = !grid
    $('words').hidden = ready
    if (grid) {
      update(
        $('engine'),
        ready
          ? '✓ Engine ready!'
          : race.countdown
            ? 'Type now to start your engine!'
            : 'Finish typing to take off!'
      )
      if (!hint) $('hint').textContent = ready ? 'Takeoff in' : ''
    } else if (!hint && race.phase !== 'race') {
      $('hint').textContent = race.ready ? 'Cleared to land!' : 'Type to land'
    }
    $('instructions').classList.toggle('bee', !!spelling)
    $('context').hidden = $('beeActions').hidden = !spelling
    if (spelling) {
      const mask = bee.mask(offset)
      const blocked = !mask.includes('_') || !!bee.extra
      $('context').textContent = spelling.clue
      $('clue').disabled = blocked
      $('clue').classList.toggle('offer', bee.offerHint && !blocked)
      $('listen').querySelector('span').textContent = bee.silent ? 'Sound' : 'Replay'
      $('hint').textContent =
        bee.extra && mask.includes('_')
          ? 'Missing letter · ' + bee.extra
          : hint
            ? bee.offerHint && !blocked
              ? 'Try a hint!'
              : 'Try again'
            : ''
    }
    $('chain').textContent = streak >= 2 ? streak + '× streak' : ''
    $('timer').hidden = !available
    const item = $('item')
    // Avoid restarting the ready animation on every letter.
    if (item.dataset.power !== (held || '')) {
      item.dataset.power = held || ''
      item.innerHTML = held
        ? '<b class="token">' +
          badge(held) +
          '</b><span><strong>READY!</strong>' +
          items[held].name +
          '<small>' +
          (keys ? 'Tap to use' : race.id === 3 ? 'Space / Enter' : 'Press Space') +
          '</small></span>'
        : ''
    }
    if (held && race.id === 3 && !keys)
      item.querySelector('small').textContent =
        race.actionFor(' ') === 'type' ? 'Press Enter' : 'Space / Enter'
    item.disabled = !held || !!race.recovering
    if (!held) {
      const status = race.shield ? 'Shield on' : race.boost ? 'Boost!' : 'No item'
      if (item.textContent !== status) item.textContent = status
    }
    $('deck')
      .querySelectorAll('button')
      .forEach((b) =>
        b.classList.toggle(
          'mark',
          race.practice && !spelling && options.some((o) => o.word[offset] === b.dataset.key)
        )
      )
  }
  function update(el, value) {
    const next = String(value)
    if (el.textContent !== next) el.textContent = next
  }
  const quality = qualityMessage()
  function draw(speaking, reducedFor) {
    sync()
    if (speaking !== undefined && race.bee?.entry) $('listen').classList.toggle('talking', speaking)
    const r = race
    $('scene').classList.toggle('on-ground', r.phase === 'rollout')
    $('scene').classList.toggle('on-grid', r.phase === 'launch')
    $('start').hidden = r.countdown <= 0
    const seconds = Math.ceil(r.countdown)
    update($('start'), seconds)
    if (seconds) {
      const label = 'Takeoff in ' + seconds + (seconds === 1 ? ' second' : ' seconds')
      if ($('start').ariaLabel !== label) $('start').ariaLabel = label
    }
    $('instructions').hidden = r.done || r.phase === 'rollout' || r.resting
    if (r.choice && !r.school)
      $('picks').querySelector('i').style.transform = 'scaleX(' + r.pickTime / classes[r.mode].pick + ')'
    const coaching = r.school && r.phase === 'race' && !r.choice && !r.highlight
    const action = keys ? 'Tap' : 'Press Space for'
    const coach =
      coaching && !r.cueDelay && !r.chasing
        ? r.held
          ? action + ' ' + items[r.held].name + '!'
          : r.glide
            ? r.words === 6
              ? r.shots.length
                ? 'Watch Luna!'
                : 'Nice spinout!'
              : r.shield
                ? 'Watch your shield block the hit!'
                : r.boost && r.pickups
                  ? 'Boost! Feel the speed!'
                  : 'Look up and glide!'
            : 'Type the word to fly!'
        : ''
    $('coach').hidden = !coach
    update($('coach'), coach)
    $('scene').classList.toggle('gliding', r.glide > 0)
    $('scene').classList.toggle('choosing', !!r.choice)
    $('scene').classList.toggle('highlight', !!r.highlight)
    update(rank, r.school ? 'School' : r.practice ? 'Solo' : names[r.place - 1])
    update(lap, r.lap)
    update(speed, Math.round(r.speed * 3.6))
    lift.style.transform = 'scaleX(' + Math.min(1, r.lift) + ')'
    $('dial').classList.toggle('danger', r.warning)
    markers.forEach(
      (dot, i) => (dot.style.left = ((i ? r.rivals[i - 1].distance : r.distance) * 100) / r.length + '%')
    )
    $('course').firstElementChild.style.width = (r.distance * 100) / r.length + '%'
    if (r.duration)
      $('timer').firstElementChild.style.transform = 'scaleX(' + r.remaining / r.duration + ')'
    const incoming = r.threat
    const counter =
      incoming && r.shield > incoming.left
        ? 'Shield on'
        : r.held === 'shield'
          ? keys
            ? 'Tap item!'
            : r.id === 3
              ? 'Enter!'
              : 'Space!'
          : incoming?.dodge
            ? incoming.dodge + (incoming.dodge === 1 ? ' letter' : ' letters') + ' to dodge'
            : 'Brace!'
    const text =
      r.choice || (r.school && r.phase === 'race') || (r.resting && incoming?.dodge)
        ? ''
        : r.phase === 'rollout'
          ? r.rollout >= 0.125
            ? 'Touchdown!'
            : ''
          : r.phase === 'landing'
            ? ''
            : r.done
              ? 'Finish!'
              : r.recovering
                ? 'Rescue balloon!'
                : r.waiting
                  ? 'Type to launch'
                  : incoming
                    ? 'Rocket! ' + Math.ceil(incoming.left) + ' · ' + counter
                    : r.warning
                      ? 'Losing lift • Type!'
                      : r.time < until
                        ? message
                        : ''
    const detail = quality(
      reducedFor,
      r.time,
      !text && r.phase === 'race' && !r.school && !r.choice && !r.highlight && !r.held && !incoming
    )
    const status = $('announcer')
    status.classList.toggle('alert', !!incoming)
    status.classList.toggle('tuned', !!detail)
    if (status.textContent !== (text || detail)) status.textContent = text || detail
  }
  return { draw, notice }
}
