// Platform checks — phones' speech recognizers have quirks the engine needs to
// know about, and some fixes differ between iPhone and Android.
const ua = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent || '')

export function isIOS() {
  if (typeof navigator === 'undefined') return false
  // iPadOS 13+ reports as desktop Safari, so also check for a touch Mac.
  const iPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
  return /iPad|iPhone|iPod/.test(ua()) || iPadOS
}

export const isAndroid = () => /Android/i.test(ua())

// Opened from the iPhone Home Screen rather than in Safari.
export const isIOSHomeScreen = () => isIOS() && navigator.standalone === true
