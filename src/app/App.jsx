// App shell — onboarding (+tutorial) → start → history / live stage, with
// transcript detail, a shared settings sheet, and a toast.
import React from 'react'
import { DS } from '../ds/index.js'
import { Onboarding } from './Onboarding.jsx'
import { StartScreen } from './StartScreen.jsx'
import { HistorySearch } from './HistorySearch.jsx'
import { CaptionStage } from './CaptionStage.jsx'
import { TranscriptDetail } from './TranscriptDetail.jsx'
import { SettingsSheet } from './SettingsSheet.jsx'
import { usePersistentState, saveSession, renameSession, deleteSession } from './store.js'
import { useBackButton } from './useBackButton.js'

const DEFAULT_PREFS = {
  size: 'lg',        // sm | md | lg | xl
  contrast: false,   // white-and-yellow on black
  save: true,        // keep transcripts on this device
  sound: true,
  accent: 'en-US',   // which English the recognizer expects
  names: '',         // comma-separated names to listen for
}

// What sits on top of the start screen, for each screen.
const DEPTH = { onboard: 0, start: 0, history: 1, live: 1, detail: 1 }

export function RinigApp() {
  const { Toast } = DS

  // Skip onboarding on return visits (persisted once the tour is finished).
  const [onboarded, setOnboarded] = usePersistentState('rinig.onboarded.v1', false)
  const [screen, setScreen] = React.useState(onboarded ? 'start' : 'onboard') // onboard | start | history | live | detail
  const [settingsOpen, setSettingsOpen] = React.useState(false)
  const [session, setSession] = React.useState(null)
  const [cameFrom, setCameFrom] = React.useState('start') // where detail returns to
  const [query, setQuery] = React.useState('') // kept while reading a search result
  const [searching, setSearching] = React.useState(false)
  const [mode, setMode] = React.useState('tap') // tap | hold
  const [toast, setToast] = React.useState(null)

  // Caption preferences persist on the device so they're remembered next time.
  const [lang, setLang] = usePersistentState('rinig.lang.v1', 'en')
  const [prefs, setPrefs] = usePersistentState('rinig.prefs.v3', DEFAULT_PREFS)

  const settings = { ...DEFAULT_PREFS, ...prefs, lang }
  const setSettings = (updater) => {
    const { lang: nextLang, ...nextPrefs } = updater(settings)
    setLang(nextLang)
    setPrefs(nextPrefs)
  }

  const toastTimer = React.useRef(null)
  const showToast = (msg, tone = 'success') => {
    setToast({ msg, tone })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2800)
  }

  const startLive = (m) => { setMode(m); setScreen('live') }
  const openSession = (from) => (s) => { setSession(s); setCameFrom(from); setScreen('detail') }
  const openHistory = (search) => { setQuery(''); setSearching(search); setScreen('history') }

  // Called as the conversation goes on, and once more (`done`) when it ends.
  const handleSave = (s, { done = false } = {}) => {
    if (!saveSession(s)) showToast('Couldn’t save — this device’s storage is full', 'danger')
    else if (done) showToast('Transcript saved')
  }

  const goBack = () => {
    if (settingsOpen) setSettingsOpen(false)
    else setScreen(screen === 'detail' ? cameFrom : 'start')
  }
  const depth = DEPTH[screen] + (screen === 'detail' && cameFrom === 'history' ? 1 : 0) + (settingsOpen ? 1 : 0)
  useBackButton(depth, goBack)

  // Match the browser / status bar to the screen underneath it.
  const stage = screen === 'live' ? (settings.contrast ? 'dark' : 'light') : undefined
  React.useEffect(() => {
    const color = stage === 'dark' ? '#0a0908' : stage === 'light' ? '#ffffff' : '#fbf8f2'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color)
  }, [stage])

  return (
    <div className="rinig-shell" data-stage={stage}>
      <div style={{ position:'relative', width:'100%', height:'100%' }}>
        {screen === 'onboard' && <Onboarding onDone={() => { setOnboarded(true); setScreen('start') }} />}

        {screen === 'start' && (
          <StartScreen
            settings={settings} setSettings={setSettings}
            onStart={startLive}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenHistory={openHistory}
            onOpenSession={openSession('start')}
          />
        )}

        {screen === 'history' && (
          <HistorySearch query={query} onQuery={setQuery} autoFocus={searching}
            onBack={goBack} onOpenSession={(s) => { setSearching(false); openSession('history')(s) }} />
        )}

        {screen === 'live' && (
          <CaptionStage
            settings={settings} setSettings={setSettings} mode={mode}
            onExit={goBack}
            onOpenSettings={() => setSettingsOpen(true)}
            onSave={handleSave}
          />
        )}

        {screen === 'detail' && session && (
          <TranscriptDetail session={session}
            onBack={goBack}
            onNotify={showToast}
            onRename={(title) => { renameSession(session.id, title); setSession(s => ({ ...s, title })); showToast('Renamed') }}
            onDelete={() => { deleteSession(session.id); goBack(); showToast('Transcript deleted') }} />
        )}

        <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} setSettings={setSettings}
          onCleared={() => showToast('Saved transcripts cleared')} />
        {toast && <Toast tone={toast.tone} hosted role="status">{toast.msg}</Toast>}
      </div>
    </div>
  )
}
