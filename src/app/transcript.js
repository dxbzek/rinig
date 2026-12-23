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
//   heardGrowing(i) — whether result i was seen in progress earlier. If so it was
//     really spoken: "Salamat po." then "Salamat po, dok" is two phrases, not
//     the same one sent again.
export function readResults(results, { cumulative = false, zeroConfidenceIsInterim = false, names = [], heardGrowing = () => false } = {}) {
  const segments = []
  for (let i = 0; i < results.length; i++) {
    const res = results[i]
    if (!res || !res[0]) continue
    const final = !!res.isFinal && !(zeroConfidenceIsInterim && res[0].confidence === 0)
    const text = squash(final ? pickAlternative(res, names) : res[0].transcript)
    if (!text) continue
    const prev = segments[segments.length - 1]
    const samePhrase = prev && (prev.final
      ? final && !heardGrowing(i) && extendsPhrase(prev.text, text)
      : extendsPhrase(prev.text, text) || revisesPhrase(prev.text, text))
    if (cumulative && samePhrase) {
      segments[segments.length - 1] = { text, final }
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

// Words that come before the sentence proper: "okay so…", "Tay, …", "Dad, …".
const LEAD_IN = '(?:(?:and|so|but|ok|okay|well|hey|hi|hello|uy|hoy|teka|sige|oo|opo|at|eh|tapos|pero|kaya|ikaw|kayo'
  + '|good morning|good afternoon|good evening'
  + '|dad|daddy|papa|pa|tatay|itay|tay|mom|mommy|mama|ma|nanay|inay|nay|lolo|lola|ate|kuya|tito|tita|anak|iho|iha|dok|doc|sir)(?: po)? )*'
const starts = (pattern) => new RegExp(`^${LEAD_IN}(?:${pattern})\\b`)

const SUBJECT = '(?:you|he|she|it|they|we|i|there|this|that|your|anyone|anybody|someone|everyone|everybody)'
const ENGLISH_QUESTION = [
  starts('who (?:is|are|was|were|will|did|does|do|can|has|have|wants|told|said|called)'),
  starts(`(?:what|where|when|why|how) (?:is|are|was|were|do|does|did|can|could|will|would|should|have|has) (?:${SUBJECT}|the|my|our|his|her|their|these|those)`),
  starts(`(?:who|what|where|how)'s (?:${SUBJECT}|the|everything)`),
  starts('how (?:much|many|long|far|old|often|big) (?:is|are|was|were|do|does|did|will|can|should)'),
  starts('which (?:\\w+ )?(?:is|are|do|does|did|should|can|will)'),
  starts('what time (?:is|are|do|does|did|will)|how about|what about|how come|why not|what happened'),
  starts(`(?:is|are|was|were|does|did|can|could|will|would) (?:${SUBJECT}|the)`),
  starts('(?:do|have) (?:you|they|we|i)'),
  starts('(?:has|should) (?:he|she|it|they|we|i|anyone|anybody)'),
  starts("(?:isn't|aren't|don't|doesn't|didn't|won't|can't|wasn't|haven't) (?:you|he|she|it|they|we)"),
  /\b(?:isn't|aren't|don't|doesn't|didn't|won't|can't|wasn't|weren't) (?:it|you|he|she|they|we)$/,
]

const TAGALOG_QUESTION = [
  // "ba" (or "bang") is Tagalog's spoken question mark, and "diba" its tag.
  /(?:^| )(?:ba|bang|diba)(?: |$)/,
  // Question words, including everyday short forms. "Saan man", "paano kasi",
  // "ilan sa kanila" and "kumusta na lang sa…" only look like questions.
  starts('(?:para |hanggang |mula |galing |taga |tungkol )?(?:sino|sinong|saan|nasaan|nasan|asan|kailan|kelan|bakit|bat|magkano|alin|aling|anong|anung|kanino|kaninong|gaano|gano)(?! man\\b)'),
  starts('(?:paano|pano)(?! man\\b| kasi\\b)|ilan(?! sa\\b| man\\b)|(?:kumusta|kamusta)(?! na lang\\b)'),
  starts('san (?:ka|kayo|tayo|kami|siya|sila|mo|na|po|yung|ang|natin|nila|niya)'),
  starts('ilang \\w+ (?:na )?(?:po )?(?:ka|kayo|kailangan)'),
  // Alone, "ano" is a filler ("ano, um…"), so look at what follows it.
  starts('ano (?:ang|po|yan|iyan|ito|yun|yon|iyon|yung|na|nga|daw|raw|oras|problema|nangyari|pangalan|balita|ulam|gusto (?:mo|ninyo|nyo)|sabi (?:mo|niya|nila|ninyo|ng|ni))'),
]
// "I don't know why", "ask whether he has eaten": about a question, not one.
const TAGALOG_STATEMENT = /\b(?:ewan|malay) ko ba\b|\bkung\b.* ba(?:ng)?\b/

// A Deaf reader can't hear a voice rise, so mark questions — but only when the
// wording makes it clear, and never on long run-ons where the start tells
// little about the end.
export function isQuestion(text, lang = 'en') {
  const words = normalize((text || '').replace(/’/g, "'").split(/[.!?…]\s/).pop())
  if (!words || words.split(' ').length > 14) return false
  if (lang === 'tl') {
    if (TAGALOG_STATEMENT.test(words)) return false
    if (TAGALOG_QUESTION.some(re => re.test(words))) return true
  }
  return ENGLISH_QUESTION.some(re => re.test(words))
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
