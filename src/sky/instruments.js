import { LAP, items } from './race.js'
import { icon } from './icons.js'
import { pilots } from './flight.js'

const $ = (id) => document.getElementById(id)
const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
const names = ['1st', '2nd', '3rd']
const paths = {
  rocket: 'M12 1l3 6 7 1-5 5 1.5 7-6.5-3-6.5 3L7 13 2 8l7-1zm-7 14-5 5 5-2zm7 4-3 5 5-4zm6-3-1 4 6-2z',
  flares:
    'M12 0l1.6 5 4.5 1.6-4.5 1.5L12 13l-1.6-4.9L6 6.6 10.4 5zM4 8l1 3 3 1-3 1-1 3-1-3-3-1 3-1zm16-1 1 3 3 1-3 1-1 3-1-3-3-1 3-1zm-9 7h2v10h-2zm-6 2 1-1 4 6-1 1zm14 0-1-1-4 6 1 1z',
  boost: 'M2 4h6l6 8-6 8H2l6-8z M12 4h5l6 8-6 8h-5l6-8z',
  shield: 'M12 1L2 5v6c0 6 5 10 10 12 5-2 10-6 10-12V5ZM12 5v14c-4-2-6.5-5-6.5-9V7Z',
  gust: 'M1 7h12q4-1 1-3l-2 1-2-2Q15-2 18 4q2 6-5 6H1Zm4 5h14q3-1 1-3l2-2q5 7-3 8H5Zm-4 5h12q7 5 0 6l-2-2q4 0 1-1H1Z',
  cyclone: 'M2 2h20l-2 4H4Zm3 6h14l-2 4H7Zm3 6h9l-2 3h-5Zm2 5h5l-3 4Z',
  comet: 'M23 1L6 9C-3 13 1 27 12 22Q15 21 23 1ZM9 12l2 3 3 1-3 1-2 3-1-3-3-1 3-1Z',
  freeze: 'M10 1h4v8l7-4 2 3-7 4 7 4-2 3-7-4v8h-4v-8l-7 4-2-3 7-4-7-4 2-3 7 4Z'
}
const emblem = (item) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="' + paths[item] + '"/></svg>'
export function instruments(game, race, keys, pilot, send, use, help) {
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
   <div id="announcer" role="status"></div>
   <div id="dial"><span><b>0</b> km/h</span><small>LIFT</small><i></i></div>
   <div id="chain"></div>
   <button id="item" aria-live="polite" disabled></button>

 </div>
 <div id="deck" ${keys ? '' : 'hidden'}>${rows.map((row) => '<div>' + [...row].map((k) => '<button data-key="' + k + '">' + k + '</button>').join('') + '</div>').join('')}</div>`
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
      offset,
      hint,
      held,
      race.lane !== 0,
      available,
      !!race.shield,
      !!race.flares,
      !!race.recovering,
      !!race.boost
    ].join('/')
    if (prev === key) return
    prev = key
    $('words').innerHTML = options
      .map(
        (
          { word, item },
          i
        ) => `<div class="ticket ${available ? 'pick' : ''} ${items[item]?.power === 2 ? 'rare' : ''}">
     ${available ? `<label>${emblem(item)} ${items[item].name}</label>` : ''}
     <span id="${i ? 'second' : 'target'}">${[...(spelling ? bee.mask(offset) : word)].map((c, j) => '<i class="' + (j < offset ? 'correct' : j === offset ? 'current' : '') + '">' + c + '</i>').join('')}</span>
   </div>`
      )
      .join('')
    $('hint').textContent = hint
      ? 'Try ' + options.map((o) => o.word[offset]).join(' or ')
      : available
        ? options.length === 2
          ? 'Pick one • Longer is stronger'
          : items[options[0].item].description
        : timed
          ? 'Time’s up • Finish the word'
          : race.words === 0
            ? 'Type to fly'
            : ''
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
      $('listen').classList.toggle('talking', race.listening > 0 && !bee.silent)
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
          emblem(held) +
          '</b><span><strong>READY!</strong>' +
          items[held].name +
          '<small>' +
          (keys ? 'Tap to use' : 'Press Space') +
          '</small></span>'
        : ''
    }
    item.disabled = !held || !!race.recovering
    if (!held) {
      const status = race.flares
        ? 'Flares active'
        : race.shield
          ? 'Shield on'
          : race.boost
            ? 'Boost!'
            : 'No item'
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
  function draw() {
    sync()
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
    $('instructions').hidden = r.done || r.phase === 'rollout'
    $('scene').classList.toggle('highlight', !!r.highlight)
    update(rank, r.practice ? 'Solo' : names[r.place - 1])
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
        : r.flares
          ? 'Flares active'
          : ['shield', 'flares', 'comet'].includes(r.held)
            ? keys
              ? 'Tap item!'
              : 'Space!'
            : incoming?.dodge
              ? 'Type ' + incoming.dodge + ' clean'
              : 'Brace!'
    const text =
      r.phase === 'rollout'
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
                    : r.incoming
                      ? 'Incoming gust!'
                      : r.time < until
                        ? message
                        : ''
    $('announcer').classList.toggle('alert', !!incoming)
    if ($('announcer').textContent !== text) $('announcer').textContent = text
  }
  return { draw, notice }
}
