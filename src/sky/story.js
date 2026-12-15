import { ShotClock } from './film-clock.js'
import { chapter, canEnter, wins } from './cup.js'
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
        // The final field overrides the cue for the portrait edit. Kit
        // opens his mouth at 7.42 s there and 7.71 s in landscape.
        [7.6, 'pip', 'Kit', 'Pip!', 7.31],
        [8.45, 'improve', 'Pip', '…improving!', 8.16]
      ]
    ],
    [
      'grid',
      7.2,
      [
        [0, 'medals', 'Coach', 'Win all three races, earn three gold medals, and you’re in!'],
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
        [0, 'crown', 'Coach', 'Three golds! Look up, Kit!'],
        [3.09, 'challenge', 'Blaze', 'You made it, Kit. Race you to the finish!', 3.55]
      ]
    ]
  ],
  [
    [
      'cup',
      11.9,
      [
        [0, 'fox-win', 'Kit', 'We did it, Pip!'],
        // Only the wide cut shows Blaze laughing before he leans over.
        [1.47, 'laugh', 'Blaze', 'Ha ha!', null],
        [2.62, 'respect', 'Blaze', 'You know what, kid? That was some seriously good flying.', 1.53],
        [6.72, 'pip-win', 'Pip', 'Probability of winning… one hundred percent!', 6.32],
        [10, 'luna-win', 'Luna', 'Oh, Pip!', 9.69]
      ]
    ]
  ]
]
export const storyMode = (prefs) => (prefs.mode === 'practice' ? 'rookie' : prefs.mode)
export function grandPrix(cup, prefs, begin, replay) {
  const hub = document.createElement('dialog')
  hub.id = 'prix'
  const next = chapter(cup),
    won = cup[3] === 1
  hub.setAttribute('aria-labelledby', 'prixTitle')
  hub.innerHTML = `<button class="round close" aria-label="Home">${icon('close')}</button>
    <header><small>SKY SPRINT</small>
    <h2 id="prixTitle">Midnight Grand Prix</h2>
    <p>${won ? 'Cup won! Blaze is waiting in your hangar.' : next === 3 ? 'Three golds! Beat Blaze to win the cup.' : cup.length >= 3 ? 'Win the remaining golds to challenge Blaze.' : 'Fly as Kit. Win all three races to challenge Blaze.'}</p></header>
    <div class="chapters">${routes
      .map(
        (
          { art, name },
          i
        ) => `<button data-chapter="${i}" ${!canEnter(cup, i) ? 'disabled' : ''} style="--picture:url(/static/sky/${art}-card.webp)">
      <i class="medallion ${cup[i] === 1 ? 'earned' : ''}">${i < 3 ? i + 1 : icon('star')}</i>
      <span><small>${titles[i]}</small>${name}</span>
      <b>${!canEnter(cup, i) ? (i === 3 ? '3 golds' : 'Locked') : cup[i] === 1 ? '★ Gold' : cup[i] ? 'Best · ' + places[cup[i]] : 'Fly'}</b></button>`
      )
      .join('')}</div>
      <footer>${classes[storyMode(prefs)].name} · ${prefs.laps} lap${prefs.laps > 1 ? 's' : ''} · ${wins(cup)}/3 golds</footer>
      <button id="continueCup" class="gold">${won ? 'Race Blaze again' : next < 3 && cup.length >= 3 ? 'Go for gold · ' + routes[next].name : cup.length === 4 ? 'Rematch' : next ? 'Continue' : 'Start story'} →</button>`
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
    const reset = document.createElement('button')
    reset.className = 'blue'
    reset.textContent = 'Replay Story'
    reset.onclick = () => {
      hub.close()
      replay()
    }
    hub.append(reset)
  }
  hub.showModal()
  hub.querySelector('#continueCup').focus({ preventScroll: true })
}

// The shot owns a single media element. Lock the orientation for the
// current cut so rotation can't restart a download or move a dialogue cue.
export function shortFilm(index, audio, prefs, done) {
  const dialog = document.createElement('dialog')
  dialog.id = 'movie'
  dialog.setAttribute('aria-label', 'Grand Prix story')
  dialog.innerHTML =
    '<div class="picture"><img alt="" fetchpriority="high"></div><div class="dialogue" aria-live="polite"><b></b><p></p></div><button id="skipFilm">Skip ▸▸</button><button id="playFilm" hidden>▶ Play video</button>'
  document.body.append(dialog)
  const photo = dialog.querySelector('.picture')
  const speaker = dialog.querySelector('b')
  const line = dialog.querySelector('p')
  const clips = scenes[index]
  const playButton = dialog.querySelector('#playFilm')
  const poster = photo.querySelector('img')
  let preview
  const path = (name, portrait) => '/static/sky/story/' + (portrait ? 'portrait/' : '') + name
  let shot = 0,
    cue,
    frame,
    video,
    clock,
    pausedLine,
    lines
  let last = performance.now()

  function release() {
    const current = video
    if (!current) return
    video = null
    playButton.hidden = true
    current.onerror = current.onprogress = null
    current.pause()
    current.removeAttribute('src')
    current.load()
    current.remove()
  }

  function endShot() {
    video?.pause()
    audio.releaseLines(lines.map((entry) => entry[1]))
    pausedLine = null
  }

  let fading = false
  function finish(natural = false) {
    if (!dialog.open || dialog.classList.contains('departing')) return
    cancelAnimationFrame(frame)
    document.removeEventListener('visibilitychange', visibility)
    endShot()
    function close() {
      release()
      dialog.close()
      dialog.remove()
    }
    if (natural === true && prefs.motion && index !== 4) {
      // Keep the decoded final frame in the top layer while launch()
      // paints the matching briefing. No screenshot or extra canvas.
      dialog.classList.add('departing')
      dialog.inert = true
      done(true)
      setTimeout(close, 600)
    } else {
      close()
      done(false)
    }
  }

  function play(current) {
    const cut = clock
    current.play().catch((error) => {
      if (error.name === 'AbortError' || current !== video || cut !== clock || document.hidden) return
      if (error.name === 'NotAllowedError') playButton.hidden = false
      else release()
    })
  }

  playButton.onclick = () => {
    if (!video) return
    playButton.hidden = true
    clock.resume()
    play(video)
  }

  function show() {
    const [name, , script] = clips[shot]
    const portrait = matchMedia('(orientation: portrait)').matches
    const base = path(name, portrait)
    clock = new ShotClock()
    cue = 0
    pausedLine = null
    lines = portrait
      ? script
          .filter((entry) => entry[4] !== null)
          // The two Blaze performances have different pauses within each
          // line. Keep their converted recordings with their own frames.
          .map(([at, key, who, words, tallAt]) => [
            tallAt ?? at,
            who === 'Blaze' && tallAt != null ? 'portrait/' + key : key,
            who,
            words
          ])
      : script
    dialog.classList.toggle('portraitFilm', portrait)
    photo.dataset.shot = name
    playButton.hidden = true
    poster.src = base + '.webp'
    preview = null
    speaker.textContent = line.textContent = ''
    if (prefs.motion && !navigator.connection?.saveData) {
      // Preserve the playback element activated by the initial tap.
      const current = (video ??= document.createElement('video'))
      current.style.opacity = '0'
      current.onprogress = () => clock.progress()
      current.muted = current.defaultMuted = current.playsInline = true
      current.preload = 'auto'
      current.disablePictureInPicture = true
      current.onerror = () => {
        if (current === video) release()
      }
      if (!current.isConnected) photo.append(current)
      current.src = base + '.mp4'
      current.load()
      play(current)
    } else release()
    audio.prepareLines([lines[0][1]])
  }

  function startSound(name) {
    if (name === 'champ' || name === 'cup') audio.play('cheers')
    if (name === 'grid' || name === 'canyon') audio.play('pass')
    if (name === 'reveal') audio.play('swell')
  }

  function pauseVoice() {
    if (audio.speaker && !audio.speaker.paused) {
      pausedLine = audio.speaker
      pausedLine.pause()
    }
  }

  function resumeVoice() {
    if (pausedLine && pausedLine === audio.speaker && prefs.sound && prefs.voice && !pausedLine.ended)
      pausedLine.play().catch(() => {})
    pausedLine = null
  }

  function visibility() {
    last = performance.now()
    if (document.hidden) {
      video?.pause()
      pauseVoice()
      audio.pauseClips()
    } else {
      audio.ctx?.resume().catch(() => {})
      if (video && !video.ended) {
        clock.resume()
        play(video)
      } else resumeVoice()
      audio.music('midnight')
    }
  }

  function tick(now) {
    const dt = Math.max(0, (now - last) / 1000)
    last = now
    if (!document.hidden) {
      const started = clock.started,
        stalled = clock.stalled
      clock.tick(dt, video)
      if (clock.fallback) release()
      if (!started && clock.started) {
        audio.prepareLines(lines.slice(1).map((entry) => entry[1]))
        speaker.textContent = ''
        playButton.hidden = true
        if (video) video.style.opacity = '1'
        startSound(clips[shot][0])
      }
      if (!started && !clock.started && clock.waiting > 0.55 && !speaker.textContent)
        speaker.textContent = 'Film loading…'
      if (!stalled && clock.stalled) pauseVoice()
      if (stalled && !clock.stalled) resumeVoice()

      const next = clips[shot + 1]
      if (next && !preview && !navigator.connection?.saveData && clock.elapsed >= clips[shot][1] - 1.2) {
        preview = new Image()
        preview.fetchPriority = 'low'
        preview.src = path(next[0], matchMedia('(orientation: portrait)').matches) + '.webp'
      }
      if (!next && index !== 4 && !fading && clock.elapsed >= clips[shot][1] - 0.48) {
        fading = true
        audio.fadeScore(false)
      }
      if (clock.elapsed >= clips[shot][1]) {
        if (!next) return finish(true)
        endShot()
        shot++
        show()
      }
      let entry
      while (clock.started && lines[cue] && clock.elapsed >= lines[cue][0]) entry = lines[cue++]
      if (entry) {
        speaker.textContent = entry[2]
        line.textContent = entry[3]
        audio.say(entry[1], true)
      }
    }
    frame = requestAnimationFrame(tick)
  }

  dialog.oncancel = (e) => {
    e.preventDefault()
    finish()
  }
  dialog.querySelector('#skipFilm').onclick = finish
  document.addEventListener('visibilitychange', visibility)
  dialog.showModal()
  show()
  audio.music('midnight')
  frame = requestAnimationFrame(tick)
}
