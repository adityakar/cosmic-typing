// The browser may expose vibration yet refuse it (battery saver or policy).
export function pulseTouch(device, enabled, typing) {
  if (!enabled) return
  try {
    device.vibrate?.(typing ? 7 : 14)
  } catch {}
}

export function installFeedback(prefs, audio) {
  function press(event) {
    const control = event.target.closest?.('button:enabled, input[type="checkbox"], select')
    if (!control || control.closest('[inert]')) return
    const key = control.hasAttribute('data-key')
    if (event.pointerType === 'touch') pulseTouch(navigator, prefs.haptics, key)
    // Correct keys have their own pitch. Keep the glass slider's swell.
    if (key || control.id === 'slide' || !prefs.sound || !prefs.effects) return
    if (!audio.ctx) audio.configure(prefs)
    audio.effect('press')
  }
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button === 0) press(e)
    },
    true
  )
  document.addEventListener(
    'click',
    (e) => {
      if (!e.detail) press(e)
    },
    true
  )
}
