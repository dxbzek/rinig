// The saved-transcript record: how one is built, titled and dated. Pure
// functions; storage lives in store.js.

const LANGUAGE = { en: 'English', tl: 'Tagalog' }

// Name a session after its opening words — far easier to find later than a
// list of dates.
export function titleFrom(text) {
  const words = (text || '').trim().split(/\s+/)
  let title = ''
  for (const w of words) {
    if (title && (title + ' ' + w).length > 38) return title.replace(/[.,!?…]+$/, '') + '…'
    title = title ? title + ' ' + w : w
  }
  return title.replace(/\.$/, '')
}

function duration(ms) {
  const min = Math.max(1, Math.round(ms / 60000))
  if (min < 60) return `${min} min`
  return `${Math.floor(min / 60)} hr${min % 60 ? ` ${min % 60} min` : ''}`
}

// `paragraphs` come from groupLines(). Reusing `id` updates the same record.
export function buildSession(id, paragraphs) {
  const first = paragraphs[0]
  const last = paragraphs[paragraphs.length - 1]
  const languages = [...new Set(paragraphs.map(p => LANGUAGE[p.lang] || 'English'))]
  return {
    id,
    title: titleFrom(first.text),
    meta: `${languages.join(' + ')} · ${duration(last.endedAt - first.startedAt)}`,
    createdAt: first.startedAt,
    lines: paragraphs.map(p => ({ text: p.text })),
    saved: true,
  }
}

// "Today, 4:30 PM" — worked out when shown, so it never goes stale.
export function sessionWhen(session, now = new Date()) {
  // Older records only carry their creation time inside the id ("s-<ms>").
  const ms = session.createdAt ?? Number((/^s-(\d+)$/.exec(session.id) || [])[1])
  if (!ms) return session.when || ''
  const d = new Date(ms)
  const midnight = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const days = Math.round((midnight(now) - midnight(d)) / 86400000)
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  if (days === 0) return `Today, ${time}`
  if (days === 1) return `Yesterday, ${time}`
  const sameYear = d.getFullYear() === now.getFullYear()
  return `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) })}, ${time}`
}
