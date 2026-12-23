// Makes the phone's Back button / back swipe step back through the app instead
// of closing it (which, mid-conversation, would end the captions).
//
// `depth` is how many layers are open on top of the start screen. The browser
// history is kept at the same depth, and each Back calls `onBack` to close one.
import React from 'react'

export function useBackButton(depth, onBack) {
  const pushed = React.useRef(0)
  const ignoreNext = React.useRef(false)
  const onBackRef = React.useRef(onBack)
  onBackRef.current = onBack

  React.useEffect(() => {
    const onPop = (e) => {
      if (ignoreNext.current) { ignoreNext.current = false; return }
      const at = e.state?.rinigDepth ?? 0
      if (at < pushed.current) {
        pushed.current = at
        onBackRef.current()
      } else if (at > pushed.current) {
        // Forward, or leftovers from before a reload: nothing to show there.
        ignoreNext.current = true
        window.history.go(pushed.current - at)
      }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  React.useEffect(() => {
    while (pushed.current < depth) {
      pushed.current += 1
      window.history.pushState({ rinigDepth: pushed.current }, '')
    }
    if (pushed.current > depth) {
      const extra = pushed.current - depth
      pushed.current = depth
      ignoreNext.current = true
      window.history.go(-extra)
    }
  }, [depth])
}
