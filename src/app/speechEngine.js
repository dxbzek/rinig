// Keeps the browser's speech recognizer running and never drops what it heard.
//
// The Web Speech API stops by itself all the time — after silence, on a network
// blip, when the phone locks — and each stop is a chance to lose words. This
// class owns that lifecycle; useSpeechRecognition.js is the thin React wrapper.
// No React or DOM in here, so it can be tested with a fake recognizer.
import { readResults } from './transcript.js'

const FALLBACK_TAG = { en: 'en-US', tl: 'fil-PH' }

const MAX_NETWORK_RETRIES = 6
const STALL_MS = 45000     // no sign of life for this long → restart
const STALL_CHECK_MS = 5000
const FLUSH_MS = 1500      // how long to wait for the last words after stop()
const SHORT_SESSION_MS = 1000
const MAX_SHORT_SESSIONS = 8
const SETTLED_MS = 3000    // running this long after a hiccup counts as recovered

export class SpeechEngine {
  // quirks: see readResults(). pauseInBackground: phones kill the microphone
  // when the app is hidden, so wait for it to come back instead of retrying.
  constructor({ Recognition, onChange, quirks = {}, pauseInBackground = false }) {
    this.onChange = onChange
    this.quirks = quirks
    this.pauseInBackground = pauseInBackground

    this.wantOn = false
    this.active = false
    this.hidden = false
    this.phase = 'idle' // idle | listening | reconnecting
    this.error = null
    this.lang = 'en'
    this.tag = FALLBACK_TAG.en
    this.names = []

    this.lines = []
    this.sessionLines = []
    this.interim = ''
    this.interimStartedAt = 0
    this.sessionCount = 0
    this.failures = 0
    this.shortSessions = 0
    this.lastEventAt = 0

    const rec = new Recognition()
    rec.continuous = true
    rec.interimResults = true
    rec.onresult = (e) => this.#onResult(e)
    rec.onerror = (e) => this.#onError(e.error)
    rec.onend = () => this.#onEnd()
    rec.onstart = rec.onaudiostart = rec.onsoundstart = rec.onspeechstart = rec.onspeechend = () => this.#alive()
    this.rec = rec
  }

  start() {
    if (this.wantOn) return
    this.wantOn = true
    this.error = null
    this.failures = 0
    this.shortSessions = 0
    this.phase = 'listening'
    clearInterval(this.stallTimer)
    this.stallTimer = setInterval(() => {
      if (this.active && !this.hidden && Date.now() - this.lastEventAt > STALL_MS) this.#flush()
    }, STALL_CHECK_MS)
    this.#launch()
    this.#emit()
  }

  // Stops listening but still accepts the final words already in flight.
  stop() {
    this.#halt()
    this.#flush()
    this.#emit()
  }

  // Applies right away, even mid-conversation: finish the current phrase in the
  // old language, then carry on in the new one.
  setLanguage(lang, tag = FALLBACK_TAG[lang]) {
    const target = this.nextLanguage || this
    if (lang === target.lang && tag === target.tag) return
    this.nextLanguage = { lang, tag }
    if (this.active) this.#flush()
    else this.#applyLanguage()
  }

  setNames(names) { this.names = names }

  setHidden(hidden) {
    this.hidden = hidden
    if (hidden || !this.wantOn) return
    this.failures = 0
    this.lastEventAt = Date.now()
    if (!this.active) this.#launch()
  }

  dispose() {
    this.#halt()
    clearTimeout(this.flushTimer)
    this.onChange = () => {}
    this.rec.onend = null
    this.#abort()
  }

  // ── internals ─────────────────────────────────────────────────────────────

  #emit() {
    this.onChange({
      phase: this.phase,
      error: this.error,
      lines: [...this.lines, ...this.sessionLines],
      interim: this.interim,
      interimStartedAt: this.interimStartedAt,
      lang: this.lang,
    })
  }

  #alive() { this.lastEventAt = Date.now() }

  #abort() { try { this.rec.abort() } catch { /* not running */ } }

  #halt() {
    this.wantOn = false
    this.phase = 'idle'
    clearTimeout(this.retryTimer)
    clearTimeout(this.settleTimer)
    clearInterval(this.stallTimer)
  }

  #flush() {
    clearTimeout(this.flushTimer)
    if (!this.active) return
    try { this.rec.stop() } catch { /* not running */ }
    // Some browsers never report the end; don't leave the last words hanging.
    this.flushTimer = setTimeout(() => {
      if (!this.active) return
      this.#abort()
      this.flushTimer = setTimeout(() => this.active && this.#onEnd(), FLUSH_MS)
    }, FLUSH_MS)
  }

  #applyLanguage() {
    if (!this.nextLanguage) return
    this.lang = this.nextLanguage.lang
    this.tag = this.nextLanguage.tag
    this.nextLanguage = null
  }

  #launch() {
    clearTimeout(this.retryTimer)
    // If the previous session is still winding down, #onEnd launches the next.
    if (!this.wantOn || this.active || (this.hidden && this.pauseInBackground)) return
    this.#applyLanguage()
    this.rec.lang = this.tag
    this.rec.maxAlternatives = this.names.length ? 5 : 1
    try {
      this.rec.start()
      this.active = true
      this.sessionCount++
      this.growing = new Set() // results of this session seen before they were final
      this.startedAt = Date.now()
      this.#alive()
      if (this.phase === 'reconnecting') {
        this.settleTimer = setTimeout(() => { this.phase = 'listening'; this.#emit() }, SETTLED_MS)
      }
    } catch {
      this.retryTimer = setTimeout(() => this.#launch(), 300)
    }
  }

  #onResult(e) {
    const now = Date.now()
    this.lastEventAt = now
    this.failures = 0
    this.shortSessions = 0
    if (this.wantOn) this.phase = 'listening'

    const { finals, interim } = readResults(e.results, {
      ...this.quirks, names: this.names, heardGrowing: (i) => this.growing.has(i),
    })
    for (let i = 0; i < e.results.length; i++) if (!e.results[i].isFinal) this.growing.add(i)
    // A phrase starts when its first words show up, not when it is finalized.
    const phraseStart = this.interimStartedAt || now
    const settled = finals.length > this.sessionLines.length
    this.sessionLines = finals.map((text, i) => {
      const known = this.sessionLines[i]
      if (known) return known.text === text ? known : { ...known, text, endedAt: now }
      return this.#line(i, text, phraseStart, now)
    })
    this.interimStartedAt = interim ? (!settled && this.interimStartedAt) || now : 0
    this.interim = interim
    this.#emit()
  }

  #line(i, text, startedAt, endedAt) {
    return { id: `${this.sessionCount}-${i}`, text, lang: this.lang, startedAt, endedAt }
  }

  #onError(error) {
    this.#alive()
    // Normal pauses. A phone in the background reports all sorts of errors too.
    if (!error || error === 'no-speech' || error === 'aborted') return
    if (this.hidden && this.pauseInBackground) return

    if (error === 'network' && ++this.failures <= MAX_NETWORK_RETRIES) {
      if (this.wantOn) this.phase = 'reconnecting'
    } else if (error === 'language-not-supported' && this.tag !== FALLBACK_TAG[this.lang]) {
      this.tag = FALLBACK_TAG[this.lang] // that accent isn't available here
    } else {
      this.error = error
      this.#halt()
    }
    this.#emit()
  }

  #onEnd() {
    clearTimeout(this.flushTimer)
    clearTimeout(this.settleTimer)
    this.active = false
    const now = Date.now()

    // Keep words that were still in progress — the recognizer won't resend them.
    if (this.interim) {
      this.sessionLines.push(this.#line(this.sessionLines.length, this.interim, this.interimStartedAt || now, now))
    }
    const heardNothing = this.sessionLines.length === 0
    this.lines = [...this.lines, ...this.sessionLines]
    this.sessionLines = []
    this.interim = ''
    this.interimStartedAt = 0

    if (this.wantOn) {
      const short = heardNothing && !this.nextLanguage && now - this.startedAt < SHORT_SESSION_MS
      this.shortSessions = short ? this.shortSessions + 1 : 0
      // Restart at once so no words are missed; back off only when it's failing.
      const misses = Math.max(this.failures, this.shortSessions - 1)
      if (this.shortSessions > MAX_SHORT_SESSIONS) {
        this.error = 'unavailable' // quits every time without saying why
        this.#halt()
      } else if (misses > 0) {
        this.phase = 'reconnecting' // never claim to be listening when we aren't
        this.retryTimer = setTimeout(() => this.#launch(), Math.min(8000, 250 * 2 ** misses))
      } else {
        this.#launch()
      }
    } else {
      this.#applyLanguage()
    }
    this.#emit()
  }
}
