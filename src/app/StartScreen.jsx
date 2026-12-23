// Start screen — calm, light, one obvious action. Mic supports tap OR press-and-hold.
import React from 'react'
import { DS } from '../ds/index.js'
import Icon from './icons.jsx'
import { getSessions } from './store.js'
import { sessionWhen } from './session.js'
import { RINIG_GREETING } from './captions-data.js'

export function StartScreen({ settings, setSettings, onStart, onOpenSettings, onOpenHistory, onOpenSession }) {
  const { LanguageToggle, AppBar, ListRow, IconButton } = DS
  const sessions = getSessions()

  const Logo = (
    <div style={{ display:'flex', alignItems:'center', gap:'10px' }}>
      <img src={`${import.meta.env.BASE_URL}assets/rinig-mark.svg`} alt="" width="32" height="32" style={{ borderRadius:'8px' }}/>
      <span style={{ fontFamily:'var(--font-display)', fontWeight:800, fontSize:'22px', letterSpacing:'-0.02em', color:'var(--text-strong)' }}>
        Rinig<span style={{ color:'var(--beam-500)' }}>.</span>
      </span>
    </div>
  )

  return (
    <div className="rin-screen start">
      <AppBar leading={Logo}
        trailing={<>
          {sessions.length > 0 && <IconButton aria-label="Search saved transcripts" variant="ghost" onClick={() => onOpenHistory(true)}><Icon.Search/></IconButton>}
          <IconButton aria-label="Settings" variant="ghost" onClick={onOpenSettings}><Icon.Gear/></IconButton>
        </>} />

      <div className="start__hero">
        <h1 className="start__hello">{RINIG_GREETING}</h1>
        <LanguageToggle value={settings.lang} onChange={(v)=>setSettings(s=>({ ...s, lang:v }))} />
        <StartMic onTap={()=>onStart('tap')} onHold={()=>onStart('hold')} />
      </div>

      <section className="start__recents sessions">
        <div className="start__recents-head">
          <h2>Saved transcripts</h2>
          {sessions.length > 3 && <button type="button" onClick={() => onOpenHistory(false)}>See all {sessions.length}</button>}
        </div>
        {sessions.length ? sessions.slice(0, 3).map(s => (
          <ListRow key={s.id} icon={<Icon.Clock/>} title={s.title} meta={sessionWhen(s) || s.meta} chevron onClick={()=>onOpenSession(s)} />
        )) : (
          <p className="start__none">
            {settings.save ? 'Conversations you caption are kept here, on this device, so you can read them again.'
              : 'Saving is turned off in Settings.'}
          </p>
        )}
      </section>
    </div>
  )
}

const HOLD_MS = 280

// A quick tap captions continuously; holding captions only while held. The tap
// is a real click, so keyboards and screen readers work too.
function StartMic({ onTap, onHold }) {
  const { MicControl } = DS
  const timer = React.useRef(null)
  const held = React.useRef(false)
  const cancel = () => clearTimeout(timer.current)
  React.useEffect(() => cancel, [])

  return (
    <MicControl
      label={<><strong>Tap to start</strong>or hold to catch just a moment</>}
      onPointerDown={() => {
        held.current = false
        timer.current = setTimeout(() => { held.current = true; onHold() }, HOLD_MS)
      }}
      onPointerUp={cancel} onPointerCancel={cancel} onPointerLeave={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => { if (!held.current) onTap() }} />
  )
}
