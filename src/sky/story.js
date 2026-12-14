import { chapter } from './cup.js'
import { routes } from './flight.js'
import { classes } from './race.js'
import { icon } from './icons.js'

const titles = ['Rookie qualifier', 'Luna’s challenge', 'Radio silence', 'The final']
const places = ['', '1st', '2nd', '3rd', '4th']
const scenes = [
  [
    [
      'champ',
      10,
      [
        [
          0,
          'moons',
          'Coach',
          'Once a year, the red moon rises. And for just one night, the Midnight Circuit appears!'
        ],
        [7.25, 'three', 'Coach', 'Three wins in a row for Blaze!']
      ]
    ],
    [
      'dream',
      10,
      [
        [0.15, 'dream', 'Kit', 'Next year… that’s going to be me.'],
        [3.4, 'odds', 'Pip', 'According to my calculations, your chances of winning are…'],
        // Kit opens his mouth at 7.71 s. The clip has an 80 ms lead-in.
        [7.6, 'pip', 'Kit', 'Pip!'],
        [8.45, 'improve', 'Pip', '…improving!']
      ]
    ],
    [
      'grid',
      7.2,
      [
        [0, 'medals', 'Coach', 'Finish three races, earn three medals, and you’re in!'],
        [4, 'readygo', 'Pip', 'Last one to the islands is a rusty toaster!']
      ]
    ]
  ],
  [['canyon', 5, [[0.6, 'pack', 'Luna', 'Hope you remembered to pack a shield.']]]],
  [
    [
      'radio',
      6,
      [
        [
          0.15,
          'radio',
          'Coach',
          'The aurora’s knocked out our displays! Listen to the radio and spell each word.'
        ]
      ]
    ]
  ],
  [
    [
      'reveal',
      7,
      [
        [0, 'crown', 'Coach', 'All three medals! Look up, Kit!'],
        [3.4, 'challenge', 'Blaze', 'You made it, Kit. Race you to the finish!']
      ]
    ]
  ],
  [
    [
      'cup',
      11,
      [
        [0, 'fox-win', 'Kit', 'We did it, Pip!'],
        [1.65, 'respect', 'Blaze', 'You know what, kid? That was some seriously good flying.'],
        [5.45, 'pip-win', 'Pip', 'Probability of winning… one hundred percent!'],
        [8.95, 'luna-win', 'Luna', 'Oh, Pip!']
      ]
    ]
  ]
]
export const storyMode = (prefs) => (prefs.mode === 'practice' ? 'rookie' : prefs.mode)
export function grandPrix(cup, prefs, begin, ceremony) {
  const hub = document.createElement('dialog')
  hub.id = 'prix'
  const next = chapter(cup),
    won = cup[3] === 1
  hub.setAttribute('aria-labelledby', 'prixTitle')
  hub.innerHTML = `<button class="round close" aria-label="Home">${icon('close')}</button>
    <header><small>SKY SPRINT</small>
    <h2 id="prixTitle">Midnight Grand Prix</h2>
    <p>${won ? 'Cup won! Blaze is waiting in your hangar.' : next === 3 ? 'Three medals! Beat Blaze to win the cup.' : 'Fly as Kit. Finish three races to challenge Blaze.'}</p></header>
    <div class="chapters">${routes
      .map(
        (
          { art, name },
          i
        ) => `<button data-chapter="${i}" ${i > next ? 'disabled' : ''} style="--picture:url(/static/sky/${art}-card.webp)">
      <i class="medallion ${cup[i] && (i < 3 || won) ? 'earned' : ''}">${i < 3 ? i + 1 : icon('star')}</i>
      <span><small>${titles[i]}</small>${name}</span>
      <b>${i > next ? 'Locked' : cup[i] ? 'Best · ' + places[cup[i]] : 'Fly'}</b></button>`
      )
      .join('')}</div>
      <footer>${classes[storyMode(prefs)].name} · ${prefs.laps} lap${prefs.laps > 1 ? 's' : ''} · ${Math.min(cup.length, 3)}/3 medals</footer>
      <button id="continueCup" class="gold">${won ? 'Race Blaze again' : cup.length === 4 ? 'Rematch' : next ? 'Continue' : 'Start story'} →</button>`
  document.body.append(hub)
  hub.onclose = () => hub.remove()
  hub.querySelector('.close').onclick = () => hub.close()
  const fly = (i) => {
    hub.close()
    begin(i)
  }
  hub.querySelectorAll('[data-chapter]').forEach((b, i) => (b.onclick = () => fly(i)))
  hub.querySelector('#continueCup').onclick = () => fly(next)
  if (won) {
    const watch = document.createElement('button')
    watch.className = 'blue'
    watch.textContent = 'Watch ceremony'
    watch.onclick = () => {
      hub.close()
      ceremony()
    }
    hub.append(watch)
  }
  hub.showModal()
  hub.querySelector('#continueCup').focus({ preventScroll: true })
}

// The scene clock is independent of the network. Blocked playback, reduced
// motion and missing files all use the same illustrated and captioned cut.
export function shortFilm(index, audio, prefs, done) {
  const dialog = document.createElement('dialog')
  dialog.id = 'movie'
  dialog.setAttribute('aria-label', 'Grand Prix story')
  dialog.innerHTML =
    '<div class="picture"></div><div class="dialogue" aria-live="polite"><b></b><p></p></div><button id="skipFilm">Skip ▸▸</button>'
  document.body.append(dialog)
  const photo = dialog.querySelector('.picture'),
    speaker = dialog.querySelector('b'),
    line = dialog.querySelector('p')
  let shot = 0,
    elapsed = 0,
    cue = 0,
    frame,
    last = performance.now(),
    video
  const clips = scenes[index]
  function release() {
    if (!video) return
    video.pause()
    video.removeAttribute('src')
    video.load()
    video.remove()
    video = null
  }
  function finish() {
    cancelAnimationFrame(frame)
    document.removeEventListener('visibilitychange', visibility)
    release()
    dialog.close()
    dialog.remove()
    audio.speaker?.pause()
    done()
  }
  function show() {
    const [name, , lines] = clips[shot]
    audio.prepareLines(lines.map((entry) => entry[1]))
    const base = '/static/sky/story/' + name
    photo.style.backgroundImage = 'url(' + base + '.webp)'
    photo.dataset.shot = name
    speaker.textContent = line.textContent = ''
    if (prefs.motion && !navigator.connection?.saveData) {
      const current = (video = document.createElement('video'))
      current.muted = true
      current.playsInline = true
      current.src = base + '.mp4'
      current.onplaying = () => {
        if (current !== video) return
        if (elapsed - current.currentTime > 0.45) {
          const ranges = current.buffered
          const ready = Array.from(
            { length: ranges.length },
            (_, i) => ranges.start(i) <= elapsed && elapsed < ranges.end(i)
          ).some(Boolean)
          if (!ready || current.dataset.caughtUp) {
            release()
            return
          }
          current.dataset.caughtUp = 'true'
          current.currentTime = elapsed
        }
        current.style.opacity = 1
      }
      current.onerror = () => {
        current.style.opacity = 0
      }
      photo.append(current)
      current.play().catch(() => {})
    }
    if (name === 'champ' || name === 'cup') audio.play('cheers')
    if (name === 'grid' || name === 'canyon') audio.play('pass')
    if (name === 'reveal') audio.play('swell')
  }
  function visibility() {
    last = performance.now()
    if (document.hidden) {
      video?.pause()
      audio.pauseClips()
    } else {
      video?.play().catch(() => {})
      audio.music('midnight')
      if (cue && prefs.sound && prefs.voice && !audio.speaker?.ended)
        audio.speaker?.play().catch(() => {})
    }
  }
  function tick(now) {
    if (!document.hidden) {
      elapsed += Math.max(0, Math.min(0.2, (now - last) / 1000))
      if (elapsed >= clips[shot][1]) {
        release()
        if (++shot === clips.length) return finish()
        elapsed = cue = 0
        show()
      }
      const entry = clips[shot][2][cue]
      // Follow the actual frames when playing. Let the illustrated version
      // take over if a video fails to start, stalls or ends early.
      const playhead =
        video && !video.ended && Math.abs(video.currentTime - elapsed) < 0.35
          ? video.currentTime
          : elapsed
      if (entry && playhead >= entry[0]) {
        speaker.textContent = entry[2]
        line.textContent = entry[3]
        audio.say(entry[1], true)
        cue++
      }
    }
    last = now
    frame = requestAnimationFrame(tick)
  }
  dialog.oncancel = (e) => {
    e.preventDefault()
    finish()
  }
  dialog.querySelector('button').onclick = finish
  document.addEventListener('visibilitychange', visibility)
  dialog.showModal()
  audio.music('midnight')
  show()
  frame = requestAnimationFrame(tick)
}
