// Shared settings bottom-sheet — used from the start screen and the live stage.
import React from 'react'
import { DS } from '../ds/index.js'
import { TEXT_SIZES } from './CaptionStage.jsx'
import { getSessions, clearSessions } from './store.js'

const ACCENTS = [
  ['en-US', 'American'], ['en-PH', 'Filipino'], ['en-GB', 'British'], ['en-IN', 'Indian'], ['en-AU', 'Australian'],
]
// Roughly how each size looks on the caption stage.
const SAMPLE_PX = { sm: 28, md: 36, lg: 44, xl: 56 }

export function SettingsSheet({ open, onClose, settings, setSettings, onCleared }) {
  const { Sheet, ListRow, Switch, TextSizeStepper, LanguageToggle, Button } = DS
  const set = (patch) => setSettings(s => ({ ...s, ...patch }))

  React.useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const clearAll = () => {
    if (!confirm('Delete all saved transcripts? This cannot be undone.')) return
    clearSessions()
    onCleared()
  }

  const toggle = (key, title, meta) => (
    <ListRow title={title} meta={meta}
      trailing={<Switch aria-label={title} checked={settings[key]} onChange={e => set({ [key]: e.target.checked })} />} />
  )

  return (
    <Sheet open={open} onClose={onClose} title="Settings">
      <div className="settings">
        <section>
          <h3>Text size</h3>
          <TextSizeStepper value={TEXT_SIZES.indexOf(settings.size)} onChange={(i) => set({ size: TEXT_SIZES[i] })} />
          <p className="settings__sample" style={{ fontSize: SAMPLE_PX[settings.size] }}>Hello!</p>
        </section>

        <section>
          <h3>Language</h3>
          <LanguageToggle value={settings.lang} onChange={(v) => set({ lang: v })} />
        </section>

        <section>
          <h3>English accent</h3>
          <div className="settings__chips" role="group" aria-label="English accent">
            {ACCENTS.map(([tag, label]) => (
              <button key={tag} type="button" aria-pressed={settings.accent === tag} onClick={() => set({ accent: tag })}>{label}</button>
            ))}
          </div>
          <p className="settings__help">Pick how most people around you speak. If words come out wrong, try another.</p>
        </section>

        <section>
          <h3><label htmlFor="rinig-names">Names to listen for</label></h3>
          <input id="rinig-names" className="settings__name" value={settings.names} onChange={e => set({ names: e.target.value })}
            placeholder="Billy, Ana, Dr. Cruz" autoComplete="off" autoCorrect="off" spellCheck={false} />
          <p className="settings__help">Family, friends and doctors, with commas between. Helps captions spell them right.</p>
        </section>

        <div className="settings__switches">
          {toggle('contrast', 'High contrast', 'White and yellow words on black')}
          {toggle('save', 'Save transcripts', 'Kept on this device as you go')}
          {toggle('sound', 'Sound & vibration', 'When you start, stop and save')}
        </div>

        {getSessions().length > 0 && <button type="button" className="settings__clear" onClick={clearAll}>Clear saved transcripts</button>}

        <div className="settings__done"><Button variant="primary" size="lg" fullWidth onClick={onClose}>Done</Button></div>
      </div>
    </Sheet>
  )
}
