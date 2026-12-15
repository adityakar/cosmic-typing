import { icon } from './icons.js'

const offered = 'sky-sprint-install-offered'
const badge = '<img width="48" height="48" src="/sky-sprint-192.png" alt="">'

// Check at boot. A browser tab can enter fullscreen later via the slider.
export function installPlatform(win) {
  const { navigator: nav, document: doc } = win
  const appWindow = win.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches
  if (nav.standalone || (appWindow && !doc.fullscreenElement)) return null
  const ua = nav.userAgent
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1)) return 'ios'
  return /Android/i.test(ua) || nav.userAgentData?.platform === 'Android' ? 'android' : null
}

export function installation(win) {
  const platform = installPlatform(win)
  let prompt = null,
    installed = false,
    seen = false,
    busy = false
  const available = () => !!platform && !installed
  try {
    seen = win.localStorage.getItem(offered) === '1'
  } catch {}
  function remember() {
    seen = true
    try {
      win.localStorage.setItem(offered, '1')
    } catch {}
  }
  function complete() {
    installed = true
    prompt = null
    remember()
    for (const row of win.document.querySelectorAll('.installPass')) row.remove()
    win.document.querySelector?.('#installHelp')?.close()
  }
  if (platform === 'android') {
    win.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault()
      if (!installed) prompt = event
    })
    win.addEventListener('appinstalled', complete)
  }
  async function request() {
    if (!available() || busy) return
    remember()
    const event = prompt
    if (!event) return 'guide'
    prompt = null
    busy = true
    try {
      // Keep the user activation. The event is single-use even after dismissal.
      const result = await event.prompt()
      const choice = result?.outcome ? result : await event.userChoice
      if (choice?.outcome === 'accepted') complete()
      return choice?.outcome ?? 'guide'
    } catch {
      return 'guide'
    } finally {
      busy = false
    }
  }
  const canInvite = () => available() && !seen
  function attach(parent, invite = false) {
    if (!available() || (invite && !canInvite())) return
    if (invite) remember()
    const row = win.document.createElement('div')
    row.className = 'installPass'
    row.innerHTML =
      '<button type="button" class="installAction">' +
      badge +
      '<span><strong>Add to Home Screen</strong><small>Launch Sky Sprint from your apps</small></span></button>' +
      (invite
        ? '<button type="button" class="ignoreInstall" aria-label="Dismiss app invitation">' +
          icon('close') +
          '</button>'
        : '')
    const action = row.querySelector('.installAction')
    if (invite) row.querySelector('.ignoreInstall').onclick = () => row.remove()
    action.onclick = async () => {
      const result = await request()
      if (!row.isConnected) return
      if (result === 'guide' && available()) showGuide(win, platform)
      if (invite && result === 'dismissed') row.remove()
    }
    parent.append(row)
  }
  return { available, canInvite, request, remember, attach }
}

function showGuide(win, platform) {
  const doc = win.document
  if (doc.getElementById('installHelp')) return
  // Reveal the browser toolbar so the parent can reach Share or the menu.
  if (doc.fullscreenElement) doc.exitFullscreen?.()?.catch(() => {})
  const ios = platform === 'ios'
  const guide = doc.createElement('dialog')
  guide.id = 'installHelp'
  guide.setAttribute('aria-labelledby', 'installHeading')
  const steps = ios
    ? [
        'In <b>Safari</b>, tap <b>Share</b>. It may be inside the page menu.',
        'Choose <b>Add to Home Screen</b>. If it’s missing, look under <b>Edit Actions</b>.',
        'Turn on <b>Open as Web App</b> if shown, then tap <b>Add</b>.'
      ]
    : [
        'Open this page in <b>Chrome</b> and tap the <b>⋮</b> menu.',
        'Choose <b>Install and create shortcut</b> or <b>Add to Home screen</b>.',
        'Tap <b>Install</b> if offered. Otherwise, choose <b>Create shortcut</b>.'
      ]
  guide.innerHTML =
    '<header>' +
    badge +
    '<h2 id="installHeading">Add to Home Screen</h2></header><ol>' +
    steps.map((step) => '<li>' + step + '</li>').join('') +
    '</ol>' +
    '<button class="gold" autofocus>Got it</button>'
  guide.querySelector('button').onclick = () => guide.close()
  guide.onclose = () => guide.remove()
  doc.body.append(guide)
  guide.showModal()
}
