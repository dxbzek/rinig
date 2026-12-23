// Saved transcripts — the full list, filtered live as you type.
import React from 'react'
import { DS } from '../ds/index.js'
import Icon from './icons.jsx'
import { getSessions } from './store.js'
import { sessionWhen } from './session.js'

export function HistorySearch({ query, onQuery, autoFocus, onBack, onOpenSession }) {
  const { AppBar, IconButton, ListRow } = DS
  const all = getSessions()

  const q = query.trim().toLowerCase()
  const results = !q ? all : all.filter(s =>
    [s.title, s.meta, sessionWhen(s), ...s.lines.map(l => l.text)].join(' ').toLowerCase().includes(q))

  return (
    <div className="rin-screen" style={{ position:'absolute', inset:0, background:'var(--surface-page)', display:'flex', flexDirection:'column' }}>
      <AppBar title="Saved transcripts"
        leading={<IconButton aria-label="Back" variant="ghost" onClick={onBack}><Icon.Back/></IconButton>} />

      <div style={{ padding:'14px 18px 12px' }}>
        <div style={searchWrap}>
          <span className="rin-slot" style={{ color:'var(--text-muted)' }}><Icon.Search/></span>
          <input value={query} onChange={e=>onQuery(e.target.value)} autoFocus={autoFocus} placeholder="Search any word" aria-label="Search saved transcripts" style={searchInput} />
          {query && <button type="button" aria-label="Clear search" className="rin-slot-sm" onClick={()=>onQuery('')} style={clearBtn}><Icon.Close/></button>}
        </div>
      </div>

      <div className="sessions" style={{ flex:1, overflowY:'auto', padding:'4px 16px 24px' }}>
        {results.length === 0 ? (
          <div style={{ display:'flex', flexDirection:'column', alignItems:'center', textAlign:'center', gap:'18px', padding:'48px 24px' }}>
            <img src={`${import.meta.env.BASE_URL}assets/illustration-empty.svg`} alt="" width="160" />
            <div>
              <p style={{ margin:'0 0 6px', fontFamily:'var(--font-display)', fontWeight:800, fontSize:'24px', color:'var(--text-strong)' }}>{q ? 'No matches' : 'Nothing saved yet'}</p>
              <p style={{ margin:0, fontSize:'var(--text-body-lg)', lineHeight:1.45, color:'var(--text-body)', maxWidth:'26ch' }}>{q ? 'Try a different word.' : 'Conversations you caption will be kept here.'}</p>
            </div>
          </div>
        ) : results.map(s => (
          <ListRow key={s.id} icon={<Icon.Clock/>} title={highlight(s.title, q)}
            meta={<>{sessionWhen(s) || s.meta}{excerpt(s, q)}</>} chevron onClick={()=>onOpenSession(s)} />
        ))}
      </div>
    </div>
  )
}

// When the match is inside the conversation, show the words around it.
function excerpt(session, q) {
  if (!q || session.title.toLowerCase().includes(q)) return null
  const line = session.lines.find(l => l.text.toLowerCase().includes(q))
  if (!line) return null
  const at = line.text.toLowerCase().indexOf(q)
  const from = at < 24 ? 0 : line.text.lastIndexOf(' ', at - 16) + 1
  const to = at + q.length + 30
  return (
    <span style={{ display:'block', marginTop:'2px', color:'var(--text-body)' }}>
      {from > 0 && '…'}{highlight(line.text.slice(from, to), q)}{to < line.text.length && '…'}
    </span>
  )
}

// Wrap matched substring in a beam highlight.
function highlight(text, q) {
  const i = q ? text.toLowerCase().indexOf(q) : -1
  if (i < 0) return text
  return (<>
    {text.slice(0, i)}
    <mark style={{ background:'var(--beam-300)', color:'inherit', borderRadius:'3px' }}>{text.slice(i, i+q.length)}</mark>
    {text.slice(i+q.length)}
  </>)
}

const searchWrap = { display:'flex', alignItems:'center', gap:'10px', height:'56px', padding:'0 8px 0 16px', borderRadius:'14px', background:'var(--surface-card)', border:'1px solid var(--ink-400)' }
const searchInput = { flex:1, minWidth:0, height:'100%', appearance:'none', border:'none', outline:'none', background:'transparent', fontFamily:'var(--font-sans)', fontSize:'var(--text-body-lg)', color:'var(--text-strong)' }
const clearBtn = { appearance:'none', border:'none', background:'transparent', cursor:'pointer', width:'44px', height:'44px', display:'grid', placeItems:'center', color:'var(--text-body)', padding:0 }
