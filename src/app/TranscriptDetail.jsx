// Saved-transcript detail view.
import React from 'react'
import { DS } from '../ds/index.js'
import Icon from './icons.jsx'
import { sessionWhen } from './session.js'

export function TranscriptDetail({ session, onBack, onNotify, onRename, onDelete }) {
  const { AppBar, IconButton } = DS
  const I = Icon

  // Share via the native share sheet where available, otherwise copy to clipboard.
  const handleShare = async () => {
    const text = session.lines.map(l => (l.speaker ? l.speaker + ': ' : '') + l.text).join('\n')
    try {
      if (navigator.share) { await navigator.share({ title: session.title, text }); return }
      await navigator.clipboard.writeText(text)
      onNotify('Copied to clipboard')
    } catch { /* user cancelled the share, or clipboard blocked */ }
  }

  const handleRename = () => {
    const next = prompt('Rename transcript', session.title)
    const trimmed = next && next.trim()
    if (trimmed && trimmed !== session.title) onRename(trimmed)
  }

  const handleDelete = () => {
    if (confirm('Delete this transcript? This cannot be undone.')) onDelete()
  }

  return (
    <div className="rin-screen" style={{ position:'absolute', inset:0, background:'var(--surface-page)', display:'flex', flexDirection:'column' }}>
      <AppBar
        leading={<IconButton aria-label="Back" variant="ghost" onClick={onBack}><I.Back/></IconButton>}
        trailing={<IconButton aria-label="Share transcript" variant="ghost" onClick={handleShare}><I.Share/></IconButton>}
      />
      <div style={{ flex:1, overflowY:'auto', padding:'22px 24px 28px', display:'flex', flexDirection:'column', gap:'20px' }}>
        <div>
          <h1 style={{ margin:'0 0 8px', fontFamily:'var(--font-display)', fontWeight:800, fontSize:'28px', lineHeight:1.15, letterSpacing:'-0.02em', color:'var(--text-strong)', overflowWrap:'break-word' }}>{session.title}</h1>
          <p style={{ margin:0, fontSize:'var(--text-body-md)', color:'var(--text-muted)' }}>{[sessionWhen(session), session.meta].filter(Boolean).join(' · ')}</p>
        </div>
        {session.lines.map((l, i) => (
          <div key={i}>
            {l.speaker && <span style={{ display:'block', fontSize:'var(--text-label)', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.12em', color:'var(--text-muted)', marginBottom:'4px' }}>{l.speaker}</span>}
            <p style={{ margin:0, fontSize:'var(--text-title-lg)', lineHeight:1.45, color:'var(--text-strong)', overflowWrap:'break-word' }}>{l.text}</p>
          </div>
        ))}
      </div>
      <div style={{ display:'flex', gap:'10px', padding:'14px 24px 20px', borderTop:'1px solid var(--border-subtle)' }}>
        <button onClick={handleRename} style={actionBtn}>Rename</button>
        <button onClick={handleDelete} style={{ ...actionBtn, color:'var(--danger-600, #c13338)' }}>Delete</button>
      </div>
    </div>
  )
}

const actionBtn = { flex:1, appearance:'none', cursor:'pointer', padding:'14px', borderRadius:'14px', border:'1px solid var(--border-default)', background:'var(--surface-card)', color:'var(--text-strong)', fontFamily:'var(--font-sans)', fontWeight:700, fontSize:'var(--text-body-md)' }
