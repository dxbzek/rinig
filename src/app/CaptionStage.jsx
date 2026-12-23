// Live caption stage — the heart of the app.
//
// Text runs as continuous paragraphs at one steady size. Words being spoken
// right now carry a yellow marker; when they settle only the marker goes away,
// so nothing jumps while it's being read. Older paragraphs step back a shade.
//
// mode 'tap'  = continuous listening (tap mic to pause/resume).
// mode 'hold' = caption only while the mic is held.
import React from 'react'
import { DS } from '../ds/index.js'
import Icon from './icons.jsx'
import { RINIG_PROMPTS } from './captions-data.js'
import { useSpeechRecognition, speechSupported } from './useSpeechRecognition.js'
import { useWakeLock } from './useWakeLock.js'
import { groupLines, continues, tidyInterim, parseNames } from './transcript.js'
import { buildSession } from './session.js'
import { usePersistentState } from './store.js'
import { isAndroid, isIOS, isIOSHomeScreen } from './platform.js'
import { playFeedback } from './feedback.js'
import { holdUpdates } from './autoUpdate.js'

export const TEXT_SIZES = ['sm', 'md', 'lg', 'xl']

export function CaptionStage({ settings, setSettings, mode, onExit, onOpenSettings, onSave }) {
  const { CaptionLine, LanguageToggle, IconButton, Button } = DS
  const holdMode = mode === 'hold'
  const dark = !!settings.contrast

  const eng = useSpeechRecognition({
    lang: settings.lang,
    names: parseNames(settings.names),
    resumeOnSwitch: !holdMode,
  })
  const { listening, lines, interim, interimStartedAt } = eng

  useWakeLock(listening)
  React.useEffect(() => { holdUpdates(true); return () => holdUpdates(false) }, [])

  // ── Start / stop ────────────────────────────────────────────────────────────
  const snd = { sound: settings.sound !== false }
  const start = () => { playFeedback('start', snd); eng.start() }
  const stop = () => { playFeedback('stop', snd); eng.stop() }

  // Opening the stage is the request to listen — no second tap needed.
  React.useEffect(() => { if (speechSupported) start() }, [])

  // While holding, listen for the release anywhere: the finger may have gone
  // down on the start screen's mic, or slid off this one.
  const stopRef = React.useRef(stop)
  stopRef.current = stop
  React.useEffect(() => {
    if (!holdMode || !listening) return
    const release = () => stopRef.current()
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    return () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
    }
  }, [holdMode, listening])

  // ── Paragraphs ──────────────────────────────────────────────────────────────
  const paragraphs = React.useMemo(() => groupLines(lines), [lines])
  const blocks = paragraphs.map(p => ({ id: p.id, text: p.text }))
  if (interim) {
    const last = paragraphs[paragraphs.length - 1]
    const live = tidyInterim(interim)
    if (last && continues(last, { lang: eng.lang, startedAt: interimStartedAt })) blocks[blocks.length - 1].live = live
    else blocks.push({ id: 'live', text: '', live })
  }

  // ── Saving ──────────────────────────────────────────────────────────────────
  // Saved as we go, so a phone call, a crash or a flat battery can't lose it.
  const [sessionId] = React.useState(() => 's-' + Date.now())
  React.useEffect(() => {
    if (settings.save && paragraphs.length) onSave(buildSession(sessionId, paragraphs))
  }, [paragraphs, settings.save])

  // On the way out — however that happens — include words still in progress.
  const finishRef = React.useRef(null)
  finishRef.current = () => {
    const all = interim
      ? [...lines, { id: 'live', text: interim, lang: eng.lang, startedAt: interimStartedAt, endedAt: Date.now() }]
      : lines
    if (!settings.save || !all.length) return
    playFeedback('save', snd)
    onSave(buildSession(sessionId, groupLines(all)), { done: true })
  }
  React.useEffect(() => () => finishRef.current(), [])

  // ── Follow the newest words, unless the reader has scrolled back ────────────
  const scrollRef = React.useRef(null)
  const [following, setFollowing] = React.useState(true)
  const toLatest = () => { const el = scrollRef.current; if (el) el.scrollTop = el.scrollHeight }
  const onScroll = () => {
    const el = scrollRef.current
    setFollowing(el.scrollHeight - el.scrollTop - el.clientHeight < 80)
  }
  React.useLayoutEffect(() => { if (following) toLatest() }, [lines, interim, settings.size, following])

  // ── Text size ───────────────────────────────────────────────────────────────
  const sizeIdx = TEXT_SIZES.indexOf(settings.size)
  const resize = (step) => setSettings(s => ({ ...s, size: TEXT_SIZES[sizeIdx + step] }))

  const [prompt] = React.useState(() => RINIG_PROMPTS[Math.floor(Math.random() * RINIG_PROMPTS.length)])
  const heardThisLanguage = (!!interim && eng.lang === settings.lang) || lines.some(l => l.lang === settings.lang)
  const [quietNotice, markWorked] = useQuietNotice(listening && !heardThisLanguage, settings.lang, blocks.length > 0)
  React.useEffect(() => { if (heardThisLanguage) markWorked() }, [heardThisLanguage, settings.lang])
  const notice = describeError(eng.error, settings.lang) || quietNotice

  const status = eng.phase === 'reconnecting' ? 'Reconnecting…' : listening ? 'Listening' : 'Paused'
  const hint = holdMode ? (listening ? 'Let go to pause' : 'Hold to caption')
    : listening ? 'Tap to pause' : 'Tap to start'

  return (
    <div className="rin-screen stage" data-dark={dark || undefined}>
      <div className="stage__bar">
        <LanguageToggle dark={dark} value={settings.lang} onChange={(v) => setSettings(s => ({ ...s, lang: v }))} />
        <div className="stage__bar-end">
          <IconButton aria-label="Caption settings" variant="ghost" onClick={onOpenSettings}><Icon.Gear/></IconButton>
          <button type="button" className="stage__done" onClick={onExit}>Done</button>
        </div>
      </div>

      <div className="stage__body">
        <div className="stage__scroll" ref={scrollRef} onScroll={onScroll} tabIndex={0} role="region" aria-label="Captions">
          {!speechSupported ? <Unsupported/> : blocks.length ? (
            <div className="stage__text">
              {blocks.map((b, i) => {
                const newest = i === blocks.length - 1
                return (
                  <CaptionLine key={b.id} size={settings.size} state={newest ? 'active' : 'history'}
                    text={b.text} live={b.live} showCursor={newest && listening} />
                )
              })}
            </div>
          ) : (
            <div className="stage__empty">
              <p className="stage__prompt">{prompt}</p>
              <p className="stage__hint">{listening ? 'Words will appear here as people speak.' : 'Captions are paused.'}</p>
            </div>
          )}
        </div>
        {!following && blocks.length > 0 && (
          <Button variant="accent" className="stage__latest" onClick={() => setFollowing(true)}>
            <Icon.Down/> Latest words
          </Button>
        )}
      </div>

      {notice && (
        <div className="stage__notice" role="alert">
          <strong>{notice.title}</strong>
          <span>{notice.body}</span>
        </div>
      )}

      {speechSupported && (
        <div className="stage__controls" data-listening={listening || undefined}>
          <button type="button" className="stage__size" aria-label="Smaller text" disabled={sizeIdx <= 0} onClick={() => resize(-1)}>A<span>−</span></button>
          <StageMic holdMode={holdMode} listening={listening} onStart={start} onStop={stop}
            label={<span className="stage__status"><strong role="status">{listening && <i className="stage__dot" aria-hidden="true"/>}{status}</strong>{hint}</span>} />
          <button type="button" className="stage__size stage__size--up" aria-label="Larger text" disabled={sizeIdx >= TEXT_SIZES.length - 1} onClick={() => resize(1)}>A<span>+</span></button>
        </div>
      )}
    </div>
  )
}

// Stage mic: tap-toggle in continuous mode, press-and-hold in hold mode (where
// the stage itself watches for the release). A click with no press before it
// comes from a keyboard or screen reader, so it toggles in either mode.
function StageMic({ holdMode, listening, onStart, onStop, label }) {
  const { MicControl } = DS
  const pressed = React.useRef(false)
  const toggle = () => (listening ? onStop() : onStart())
  if (!holdMode) return <MicControl listening={listening} onToggle={toggle} label={label} />
  return (
    <MicControl listening={listening} label={label}
      onPointerDown={() => { pressed.current = true; if (!listening) onStart() }}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => { if (!pressed.current) toggle(); pressed.current = false }} />
  )
}

// Never show made-up captions here: a Deaf reader has no way to tell they
// aren't what's being said.
function Unsupported() {
  const { Button } = DS
  const [copied, setCopied] = React.useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(window.location.href); setCopied(true) } catch { /* blocked */ }
  }
  return (
    <div className="stage__empty">
      <p className="stage__prompt">This browser can’t make captions</p>
      <p className="stage__hint">
        {isIOS() ? 'Open Rinig in Safari.' : 'Open Rinig in Chrome.'} If you got here from a message or another app,
        copy the link and paste it there.
      </p>
      <Button variant="primary" size="lg" onClick={copy}>{copied ? 'Link copied' : 'Copy link'}</Button>
    </div>
  )
}

// On some iPhones an app opened from the Home Screen turns the microphone on
// but never delivers a word or an error. Offer the way out after a while.
const HOME_SCREEN_NOTICE = {
  title: 'Not seeing any words?',
  body: 'On some iPhones, captions only work in Safari. Open Rinig there instead of from the Home Screen.',
}
// Some phones turn the microphone on for a language they don't have and simply
// stay silent. Apple's list doesn't appear to include Tagalog; on Android it
// comes with Google's speech service, which Chrome uses.
const tagalogHelp = () =>
  isIOS() ? 'This iPhone may not be able to caption Tagalog. Tap English above to carry on, or use Chrome on an Android phone.'
  : isAndroid() ? 'Make sure Rinig is open in Chrome, and update the Google app in the Play Store. Tap English above to carry on for now.'
  : 'Open Rinig in Chrome, or tap English above to carry on.'

// Words not appearing may just mean a quiet room, so once a phone has captioned
// Tagalog this never comes up again.
function useQuietNotice(waiting, lang, heardOther) {
  const [quiet, setQuiet] = React.useState(false)
  const [worked, setWorked] = usePersistentState('rinig.worked.v1', {})
  React.useEffect(() => {
    if (!waiting) return
    const id = setTimeout(() => setQuiet(true), 12000)
    return () => { clearTimeout(id); setQuiet(false) }
  }, [waiting, lang])
  const markWorked = () => { if (!worked[lang]) setWorked({ ...worked, [lang]: true }) }
  const notice = !quiet ? null
    : lang === 'tl' ? (worked.tl ? null : { title: 'No Tagalog words appearing?', body: tagalogHelp() })
    : isIOSHomeScreen() && !heardOther ? HOME_SCREEN_NOTICE : null
  return [notice, markWorked]
}

function describeError(error, lang) {
  switch (error) {
    case null: case undefined: return null
    case 'not-allowed':
    case 'service-not-allowed':
      if (isIOS() && lang === 'tl') return { title: 'Captions couldn’t start in Tagalog', body: tagalogHelp() }
      if (isIOSHomeScreen()) return { title: 'Open Rinig in Safari', body: HOME_SCREEN_NOTICE.body }
      if (isIOS()) return { title: 'Captions are switched off', body: 'Allow the microphone when asked, and turn on Dictation in Settings → General → Keyboard. Then tap the mic.' }
      return { title: 'The microphone is blocked', body: 'Allow the microphone for this site in your browser settings, then tap the mic.' }
    case 'network': return { title: 'No connection', body: 'Captions need the internet. Check your Wi-Fi or mobile data, then tap the mic.' }
    case 'audio-capture': return { title: 'Can’t hear the microphone', body: 'Another app may be using it. Close other apps, then tap the mic.' }
    case 'language-not-supported': return lang === 'tl'
      ? { title: isAndroid() ? 'Tagalog isn’t working on this phone' : 'This phone can’t caption Tagalog', body: tagalogHelp() }
      : { title: 'This phone can’t caption English', body: 'Tap Tagalog above to carry on, or use Chrome on an Android phone.' }
    default: return { title: 'Captions stopped', body: 'Tap the mic to try again. If it keeps happening, close other apps that use the microphone.' }
  }
}
