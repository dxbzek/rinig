// On-device persistence for Rinig — settings and saved transcripts, backed by
// localStorage so saved text never leaves the device.
import React from 'react'

// ── Generic persistent React state ──────────────────────────────────────────
export function usePersistentState(key, initial) {
  const [value, setValue] = React.useState(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw != null ? JSON.parse(raw) : initial
    } catch { return initial }
  })
  React.useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage full / blocked */ }
  }, [key, value])
  return [value, setValue]
}

// ── Saved transcripts ───────────────────────────────────────────────────────
const SESSIONS_KEY = 'rinig.sessions.v1'

// Earlier versions filled History with these made-up conversations. Drop any
// still in storage (unless renamed) so only real ones are ever listed.
const SAMPLES = {
  standup: 'Team standup', clinic: 'Clinic visit', service: 'Sunday service',
  lecture: 'History lecture', market: 'Market errands', callkids: 'Call with the kids',
}
const isSample = (s) => !s.saved && SAMPLES[s.id] === s.title

export function getSessions() {
  try {
    const list = JSON.parse(localStorage.getItem(SESSIONS_KEY))
    return Array.isArray(list) ? list.filter(s => !isSample(s)) : []
  } catch { return [] }
}

// Returns false when the browser refused to store it (full or blocked).
function write(sessions) {
  try { localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions)); return true } catch { return false }
}

// Adds the session, or replaces the one with the same id.
export const saveSession = (session) =>
  write([session, ...getSessions().filter(s => s.id !== session.id)])

export const deleteSession = (id) => write(getSessions().filter(s => s.id !== id))

export const renameSession = (id, title) =>
  write(getSessions().map(s => s.id === id ? { ...s, title } : s))

export const clearSessions = () => write([])
