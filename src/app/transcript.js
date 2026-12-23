// Turning raw recognizer output into readable text. Pure functions only (no
// React, no browser APIs) so every rule here is covered by `npm test`.

// ── Reading the recognizer's result list ────────────────────────────────────

const normalize = (s) =>
  (s || '').toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, '').replace(/\s+/g, ' ').trim()

const squash = (s) => (s || '').replace(/\s+/g, ' ').trim()

// "hello" → "hello how" → "hello how are": the same phrase, further along.
const extendsPhrase = (prev, next) => {
  const a = normalize(prev), b = normalize(next)
  return !!a && (b === a || b.startsWith(a + ' '))
}

// Not-yet-final text also gets its earlier words revised as it grows, so match
// loosely: at least half of the previous words still in the same position.
const revisesPhrase = (prev, next) => {
  const a = normalize(prev).split(' '), b = normalize(next).split(' ')
  if (b.length < a.length) return false
  return a.filter((w, i) => w === b[i]).length >= a.length / 2
}

// Collapse one recognizer session's results into { finals, interim }.
//
// It always reads the whole list instead of appending what's new, so an event
// that repeats earlier results can never add the same words twice.
//
//   zeroConfidenceIsInterim — Chrome on Android marks in-progress results as
//     final but gives them confidence 0.
//   cumulative — phones may send each longer version of a phrase as a separate
//     result ("hello", "hello how"…); keep only the longest. Desktop results
//     never overlap, so leave this off there or real repeats ("No. No, wait")
//     would be merged.
export function readResults(results, { cumulative = false, zeroConfidenceIsInterim = false, names = [] } = {}) {
  const segments = []
  for (let i = 0; i < results.length; i++) {
    const res = results[i]
    if (!res || !res[0]) continue
    const final = !!res.isFinal && !(zeroConfidenceIsInterim && res[0].confidence === 0)
    const text = squash(final ? pickAlternative(res, names) : res[0].transcript)
    if (!text) continue
    const prev = segments[segments.length - 1]
    if (cumulative && prev && (extendsPhrase(prev.text, text) || (!prev.final && revisesPhrase(prev.text, text)))) {
      segments[segments.length - 1] = { text, final: final || prev.final }
    } else {
      segments.push({ text, final })
    }
  }
  const lastFinal = segments.reduce((last, s, i) => (s.final ? i : last), -1)
  return {
    finals: segments.filter(s => s.final).map(s => applyNames(s.text, names)),
    interim: applyNames(segments.slice(lastFinal + 1).map(s => s.text).join(' '), names),
  }
}

// ── Names the family has told us to listen for ──────────────────────────────

export function parseNames(raw) {
  return [...new Set((raw || '').split(/[,\n]/).map(squash).filter(Boolean))]
}

const nameHits = (text, names) => {
  const hay = ` ${normalize(text)} `
  return names.filter(n => normalize(n) && hay.includes(` ${normalize(n)} `)).length
}

// The recognizer offers several guesses per phrase, best first. Prefer a lower
// guess only when it contains more of the listed names than the top one.
function pickAlternative(result, names) {
  let best = result[0]
  let bestHits = nameHits(best.transcript, names)
  for (let i = 1; i < result.length; i++) {
    const hits = nameHits(result[i].transcript, names)
    if (hits > bestHits) { best = result[i]; bestHits = hits }
  }
  return best.transcript
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Write listed names the way the family spells them ("dr. cruz" → "Dr. Cruz").
// (No regex lookbehind here: iPhones before iOS 16.4 can't parse it.)
function applyNames(text, names) {
  return names.reduce(
    (t, n) => t.replace(new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(n)}(?![\\p{L}\\p{N}])`, 'giu'), (_, before) => before + n),
    text,
  )
}

// ── Punctuation ─────────────────────────────────────────────────────────────

const LEAD_IN = '(?:(?:and|so|but|ok|okay|well|hey|hi|hello|dad|daddy|good morning|good afternoon|good evening) )*'
const SUBJECT = '(?:you|he|she|it|they|we|i|there|this|that|your|anyone|anybody|someone|everyone|everybody)'
const ENGLISH_QUESTION = [
  `^${LEAD_IN}(?:who|what|where|when|why|how) (?:is|are|was|were|do|does|did|can|could|will|would|should|have|has) (?:${SUBJECT}|the|my|our|his|her|their|these|those)\\b`,
  `^${LEAD_IN}(?:who|what|where|how)'s (?:${SUBJECT}|the|everything)\\b`,
  `^${LEAD_IN}(?:what time (?:is|are|do|does|did|will)|how about|what about|how come)\\b`,
  `^${LEAD_IN}(?:is|are|was|were|does|did|can|could|will|would) (?:${SUBJECT}|the)\\b`,
  `^${LEAD_IN}(?:do|have) (?:you|they|we|i)\\b`,
  `^${LEAD_IN}(?:has|should) (?:he|she|it|they|we|i|anyone|anybody)\\b`,
  "\\b(?:isn't|aren't|don't|doesn't|didn't|won't|can't|wasn't|weren't) (?:it|you|he|she|they|we)$",
].map(s => new RegExp(s))

// "ba" is Tagalog's spoken question mark. Bare "ano" is skipped unless followed
// by a typical question word, because on its own it's a filler ("ano, um…").
const TAGALOG_QUESTION = [
  /(?:^| )ba(?: |$)/,
  /^(?:sino|sinong|saan|nasaan|kailan|bakit|paano|magkano|ilan|alin|kumusta|kamusta|kanino|anong)\b/,
  /^ano (?:ang|po|yan|iyan|ito|yun|yon|iyon|oras)\b/,
]

// A Deaf reader can't hear a voice rise, so mark questions — but only when the
// wording makes it clear, and never on long run-ons where the start tells
// little about the end.
export function isQuestion(text, lang = 'en') {
  const words = normalize((text || '').replace(/’/g, "'").split(/[.!?…]\s/).pop())
  if (!words || words.split(' ').length > 14) return false
  const rules = lang === 'tl' ? [...TAGALOG_QUESTION, ...ENGLISH_QUESTION] : ENGLISH_QUESTION
  return rules.some(re => re.test(words))
}

const capitalize = (t) => t.charAt(0).toUpperCase() + t.slice(1)

// In-progress words: tidy the start only, so nothing shifts when they settle.
export const tidyInterim = (text) => capitalize(squash(text))

// Finished phrase: capital letter and closing punctuation, which speech
// recognition usually leaves out.
export function tidyLine(text, lang = 'en') {
  const t = capitalize(squash(text))
  if (!t || /[.!?…]$/.test(t)) return t
  return t + (isQuestion(t, lang) ? '?' : '.')
}

// ── Paragraphs ──────────────────────────────────────────────────────────────

const PARAGRAPH_PAUSE_MS = 3000

// Group phrases into paragraphs, starting a new one after a real pause or a
// language change. Lines are { id, text, lang, startedAt, endedAt }.
export function groupLines(lines, pauseMs = PARAGRAPH_PAUSE_MS) {
  const groups = []
  for (const line of lines) {
    const last = groups[groups.length - 1]
    if (last && continues(last, line, pauseMs)) {
      last.text += ' ' + tidyLine(line.text, line.lang)
      last.endedAt = line.endedAt
    } else {
      groups.push({ id: line.id, lang: line.lang, startedAt: line.startedAt, endedAt: line.endedAt, text: tidyLine(line.text, line.lang) })
    }
  }
  return groups
}

export const continues = (prev, next, pauseMs = PARAGRAPH_PAUSE_MS) =>
  prev.lang === next.lang && next.startedAt - prev.endedAt < pauseMs
