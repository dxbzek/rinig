// Keeps the browser's speech recognizer running and never drops what it heard.
//
// The Web Speech API stops by itself all the time — after silence, on a network
// blip, when the phone locks — and each stop is a chance to lose words. This
// class owns that lifecycle; useSpeechRecognition.js is the thin React wrapper.
// No React or DOM in here, so it can be tested with a fake recognizer.
import { readResults } from './transcript.js'

const TAG = { en: 'en-US', tl: 'fil-PH' }

const MAX_NETWORK_RETRIES = 6
const STALL_MS = 45000     // no sign of life for this long → restart
const STALL_CHECK_MS = 5000
const NEW_LANGUAGE_STALL_MS = 10000 // …sooner right after switching language
const FLUSH_MS = 1500      // how long to wait for the last words after stop()
const ABORT_MS = 300       // …and for abort() to be acknowledged
const SHORT_SESSION_MS = 1000
const MAX_SHORT_SESSIONS = 8
const MAX_QUITS_NEW_LANGUAGE = 3
const SETTLED_MS = 3000    // running this long after a hiccup counts as recovered

// "You may not use this." Usually a blocked microphone — but phones also say it
// when the speech service is still busy, or doesn't know the language.
const REFUSALS = ['not-allowed', 'service-not-allowed']
const MAX_REFUSAL_RETRIES = 2

export class SpeechEngine {
  // quirks: see readResults(). pauseInBackground: phones kill the microphone
  // when the app is hidden, so wait for it to come back instead of retrying.
  constructor({ Recognition, onChange, quirks = {}, pauseInBackground = false }) {
    this.Recognition = Recognition
    this.onChange = onChange
    this.quirks = quirks
    this.pauseInBackground = pauseInBackground

    this.wantOn = false
    this.active = false
    this.hidden = false
    this.phase = 'idle' // idle | listening | reconnecting
    this.error = null
    this.lang = 'en'
    this.worked = new Set() // languages this phone has listened in without trouble
    this.names = []

    this.lines = []
    this.sessionLines = []
    this.interim = ''
    this.interimStartedAt = 0
    this.sessionCount = 0
    this.failures = 0
    this.refusals = 0
    this.shortSessions = 0
    this.lastEventAt = 0

    this.#renew()
  }

  start() {
    if (this.wantOn) return
    this.wantOn = true
    this.error = null
    this.failures = 0
    this.refusals = 0
    this.shortSessions = 0
    this.phase = 'listening'
    clearInterval(this.stallTimer)
    this.stallTimer = setInterval(() => {
      const patience = this.newLanguage ? NEW_LANGUAGE_STALL_MS : STALL_MS
      if (!this.active || this.hidden || Date.now() - this.lastEventAt <= patience) return
      this.newLanguage = false
      this.stale = true
      this.#flush()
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
  // old language, then carry on in the new one. `resume`: if captions had
  // stopped on an error, choosing a language also starts them again.
  setLanguage(lang, { resume = false } = {}) {
    if (lang === (this.nextLanguage || this.lang)) return
    this.nextLanguage = lang
    if (this.active) this.#flush()
    else this.#applyLanguage()
    if (resume && this.error) this.start()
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
    this.#abort()
    this.rec = null // ignore whatever it still reports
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

  // A recognizer that failed, or never confirmed it had stopped, may refuse to
  // start again or start without ever hearing anything. Replace it.
  #renew() {
    const rec = new this.Recognition()
    const on = (handler) => (e) => { if (rec === this.rec) handler(e) }
    rec.continuous = true
    rec.interimResults = true
    rec.onresult = on((e) => this.#onResult(e))
    rec.onerror = on((e) => this.#onError(e.error))
    rec.onend = on(() => this.#onEnd())
    rec.onstart = rec.onaudiostart = rec.onsoundstart = rec.onspeechstart = rec.onspeechend = on(() => this.#alive())
    this.rec = rec
    this.stale = false
  }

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
      this.stale = true
      if (this.wantOn) { this.phase = 'reconnecting'; this.#emit() }
      this.#abort()
      this.flushTimer = setTimeout(() => this.active && this.#onEnd(), ABORT_MS)
    }, FLUSH_MS)
  }

  #applyLanguage() {
    if (!this.nextLanguage) return
    this.lang = this.nextLanguage
    this.nextLanguage = null
    this.newLanguage = true
    this.stale = true
    this.refusals = 0
    this.shortSessions = 0
  }

  #launch() {
    clearTimeout(this.retryTimer)
    // If the previous session is still winding down, #onEnd launches the next.
    if (!this.wantOn || this.active || (this.hidden && this.pauseInBackground)) return
    this.#applyLanguage()
    if (this.stale) this.#renew()
    this.rec.lang = TAG[this.lang]
    this.rec.maxAlternatives = this.names.length ? 5 : 1
    try {
      this.rec.start()
      this.active = true
      this.sessionCount++
      this.growing = new Set() // results of this session seen before they were final
      this.startedAt = Date.now()
      this.troubled = false
      this.#alive()
      if (this.phase === 'reconnecting') {
        this.settleTimer = setTimeout(() => { this.phase = 'listening'; this.#emit() }, SETTLED_MS)
      }
    } catch {
      this.stale = true
      if (++this.shortSessions > MAX_SHORT_SESSIONS) this.#fail('unavailable')
      else { this.phase = 'reconnecting'; this.retryTimer = setTimeout(() => this.#launch(), 300) }
      this.#emit()
    }
  }

  #onResult(e) {
    const now = Date.now()
    this.lastEventAt = now
    this.failures = 0
    this.refusals = 0
    this.shortSessions = 0
    this.newLanguage = false
    this.worked.add(this.lang)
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

    this.troubled = true
    this.stale = true
    const retry = error === 'network' ? ++this.failures <= MAX_NETWORK_RETRIES
      // The microphone was fine a moment ago, so it probably isn't blocked.
      : REFUSALS.includes(error) && this.worked.size > 0 && ++this.refusals <= MAX_REFUSAL_RETRIES
    if (!retry) this.#fail(error)
    else if (this.wantOn) this.phase = 'reconnecting'
    this.#emit()
  }

  // This language has never worked here, but another one has.
  #onlyThisLanguageFails() { return this.worked.size > 0 && !this.worked.has(this.lang) }

  #fail(error) {
    const vague = error === 'unavailable' || REFUSALS.includes(error)
    this.error = vague && this.#onlyThisLanguageFails() ? 'language-not-supported' : error
    this.#halt()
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
    if (!this.troubled && !this.stale && now - this.startedAt >= SHORT_SESSION_MS) this.worked.add(this.lang)
    this.lines = [...this.lines, ...this.sessionLines]
    this.sessionLines = []
    this.interim = ''
    this.interimStartedAt = 0

    if (this.wantOn) {
      const short = heardNothing && !this.troubled && !this.nextLanguage && now - this.startedAt < SHORT_SESSION_MS
      this.shortSessions = short ? this.shortSessions + 1 : 0
      // Restart at once so no words are missed; back off only when it's failing.
      const misses = Math.max(this.failures, this.refusals, this.shortSessions - 1)
      if (this.shortSessions > (this.#onlyThisLanguageFails() ? MAX_QUITS_NEW_LANGUAGE : MAX_SHORT_SESSIONS)) {
        this.#fail('unavailable') // quits every time without saying why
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
