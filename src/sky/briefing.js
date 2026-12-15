import { flightTip } from './lessons.js'
import { classes } from './race.js'
import { icon } from './icons.js'
import { routes } from './flight.js'

const modes = {
  rookie: ['Learn the turns with extra time to recover.', 'green'],
  racer: ['Keep a steady rhythm to stay ahead.', 'cyan'],
  ace: ['Fast rivals and less time to recover.', 'orange'],
  champion: ['The fastest rivals. Every letter counts.', 'orange'],
  practice: ['Fly solo without stalls.', 'violet']
}
const insignia = (mode) =>
  mode === 'practice'
    ? icon('star')
    : '<i class="stripes">' +
      '<b></b>'.repeat(['rookie', 'racer', 'ace', 'champion'].indexOf(mode) + 1) +
      '</i>'

export function classPicker(trigger, panel, prefs, change, champion) {
  function update() {
    trigger.innerHTML =
      insignia(prefs.mode) + '<span>Class</span> ' + classes[prefs.mode].name + '<i class="drop"></i>'
    trigger.dataset.color = modes[prefs.mode][1]
    trigger.setAttribute('aria-label', 'Race class, ' + classes[prefs.mode].name)
  }
  update()
  trigger.onclick = () => {
    panel.innerHTML = `<button class="round close" aria-label="Close">${icon('close')}</button>
   <h2 id="heading">Race class</h2>
   <div class="passes">${Object.entries(modes)
     .filter(([mode]) => mode !== 'champion' || champion())
     .map(
       ([mode, [description, color]]) => `
     <button data-mode="${mode}" data-color="${color}" aria-pressed="${mode === prefs.mode}">
       <i class="badge">${insignia(mode)}</i>
       <span>${classes[mode].name}<small>${description}</small></span>
       ${mode === prefs.mode ? icon('star') : ''}
     </button>`
     )
     .join('')}</div>`
    const choices = [...panel.querySelectorAll('[data-mode]')]
    choices.forEach((b, i) => {
      b.onclick = () => {
        prefs.mode = b.dataset.mode
        update()
        change(i)
        panel.close()
        document.getElementById('play').focus({ preventScroll: true })
      }
      b.onkeydown = (e) => {
        const shift = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1 }[e.key]
        if (!shift) return
        e.preventDefault()
        choices[(i + choices.length + shift) % choices.length].focus()
      }
    })
    panel.querySelector('.close').onclick = () => panel.close()
    panel.showModal()
    choices.find((b) => b.dataset.mode === prefs.mode).focus({ preventScroll: true })
  }
  return update
}

export function briefing(game, id, mode, laps, keys, school, story, blend) {
  const started = performance.now()
  const card = document.createElement('div')
  card.id = 'loading'
  card.setAttribute('role', 'status')
  const orientation = matchMedia('(orientation:portrait)').matches ? 'portrait/' : ''
  const art = story
    ? 'story/' + orientation + ['grid', 'canyon', 'radio', 'reveal'][id]
    : id === 3
      ? 'story/reveal'
      : 'grid'
  if (blend) card.classList.add('handoff')
  card.innerHTML = `<img alt="" src="/static/sky/${art}.webp"  fetchpriority="high">
 <div class="departure">
   <strong>${classes[mode].name} · ${laps + (laps === 1 ? ' lap' : ' laps')}</strong>
   <h2>${school ? 'Flight School' : routes[id].name}</h2>
   ${flightTip(id, keys, school)}
   <div class="runway"><i></i><b></b><b></b><b></b></div>
   <span>Preparing the airfield…</span><button hidden class="gold" id="startNow">Start now</button>
 </div>`
  game.append(card)
  return {
    progress(fraction) {
      card.style.setProperty('--loaded', Math.round(100 * fraction) + '%')
      card.querySelector('span').textContent =
        fraction < 0.78 ? 'Getting the planes ready…' : 'Checking the course…'
    },
    wait(signal) {
      card.style.setProperty('--loaded', '100%')
      card.querySelector('span').hidden = true
      const start = card.querySelector('button')
      start.hidden = false
      return new Promise((resolve) => {
        const end = () => {
          clearTimeout(timer)
          signal.removeEventListener('abort', end)
          resolve()
        }
        const timer = setTimeout(
          end,
          Math.max(
            0,
            (mode === 'rookie' || mode === 'practice' ? 5000 : 2400) - (performance.now() - started)
          )
        )
        start.onclick = end
        if (signal.aborted) end()
        else signal.addEventListener('abort', end, { once: true })
      })
    },
    close() {
      card.remove()
    }
  }
}
