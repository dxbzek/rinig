// Real-time speech-to-text via the browser's Web Speech API, streaming words as
// they're spoken. The lifecycle lives in speechEngine.js; this hook binds it to
// React and to the page being hidden/shown.
//
// Note: the browser decides where audio is transcribed. Chrome sends it to
// Google and Safari may send it to Apple, so it needs a connection and we must
// not promise that audio stays on the device.
import React from 'react'
import { SpeechEngine } from './speechEngine.js'
import { isAndroid, isIOS } from './platform.js'

const Recognition =
  typeof window !== 'undefined'
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : undefined

export const speechSupported = !!Recognition

const IDLE = { phase: 'idle', error: null, lines: [], interim: '', interimStartedAt: 0, lang: 'en' }

// `resumeOnSwitch`: picking a language also restarts captions that had stopped
// on an error, so nobody is left waiting on a silent screen.
export function useSpeechRecognition({ lang = 'en', names = [], resumeOnSwitch = true } = {}) {
  const [state, setState] = React.useState(IDLE)
  const engineRef = React.useRef(null)

  // Layout effect, so the engine exists before the stage's own effects run and
  // recognition can start inside the tap that opened it (iPhone requires that).
  React.useLayoutEffect(() => {
    if (!Recognition) return
    const phone = isAndroid() || isIOS()
    const engine = new SpeechEngine({
      Recognition,
      onChange: setState,
      quirks: { cumulative: phone, zeroConfidenceIsInterim: isAndroid() },
      pauseInBackground: phone,
    })
    engineRef.current = engine

    const onVisibility = () => engine.setHidden(document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      engine.dispose()
      engineRef.current = null
    }
  }, [])

  React.useLayoutEffect(() => {
    engineRef.current?.setLanguage(lang, { resume: resumeOnSwitch })
  }, [lang])

  const nameKey = names.join('\n')
  React.useLayoutEffect(() => { engineRef.current?.setNames(names) }, [nameKey])

  const start = React.useCallback(() => engineRef.current?.start(), [])
  const stop = React.useCallback(() => engineRef.current?.stop(), [])

  return { ...state, listening: state.phase !== 'idle', start, stop }
}
