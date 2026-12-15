export function canExpand(doc) {
  return Boolean(doc.fullscreenEnabled && doc.documentElement.requestFullscreen)
}

export async function toggleDisplay(doc) {
  try {
    if (doc.fullscreenElement) {
      await doc.exitFullscreen()
      return 'exited'
    }
    if (!canExpand(doc)) return 'unavailable'
    await doc.documentElement.requestFullscreen({ navigationUI: 'hide' })
    return 'entered'
  } catch {
    return 'denied'
  }
}

export function displayHelp(status) {
  if (/iPhone|iPod|iPad/.test(navigator.userAgent)) {
    return 'Open the game in Safari. Tap Share, then Add to Home Screen. Turn on Open as Web App if shown. Tap Add and launch from the new icon to play without browser bars.'
  }
  if (status === 'denied')
    return 'Your browser blocked full screen. Try the browser’s Full Screen menu, or allow full screen for this site and try again.'
  return 'This browser cannot switch to full screen here. Open the game in its own tab or install it from your browser menu.'
}
