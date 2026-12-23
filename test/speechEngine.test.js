import test from 'node:test'
import assert from 'node:assert/strict'
import { SpeechEngine } from '../src/app/speechEngine.js'

const list = (...rows) => rows.map(([text, isFinal = false, confidence = 0.9]) =>
  Object.assign([{ transcript: text, confidence }], { isFinal }))

// A recognizer the test drives by hand. Like the real one, it throws if started
// twice and finishes asynchronously (here: when the test calls end()). `rec` is
// always the newest one; starts, stops and aborts are counted across all of them.
function setup(t, options = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_000_000 })
  let rec
  const count = { starts: [], stops: 0, aborts: 0 }
  class Recognition {
    constructor() { rec = this; this.running = false }
    get starts() { return count.starts }
    get stops() { return count.stops }
    get aborts() { return count.aborts }
    start() { if (this.running) throw new Error('InvalidStateError'); this.running = true; count.starts.push(this.lang) }
    stop() { count.stops++ }
    abort() { count.aborts++ }
    end() { this.running = false; this.onend?.() }
    hear(...rows) { this.onresult({ results: list(...rows) }) }
    fail(error) { this.onerror({ error }); this.end() }
  }
  let state
  const engine = new SpeechEngine({ Recognition, onChange: (s) => { state = s }, ...options })
  return { engine, get rec() { return rec }, tick: (ms) => t.mock.timers.tick(ms), get state() { return state }, get text() { return state.lines.map(l => l.text) } }
}

test('repeated events never duplicate a phrase', (t) => {
  const s = setup(t); s.engine.start()
  s.rec.hear(['good morning', true])
  s.rec.hear(['good morning', true], ['how are', false])
  s.rec.hear(['good morning', true], ['how are you', true])
  assert.deepEqual(s.text, ['good morning', 'how are you'])
})

test('words still in progress are kept when the recognizer cuts out, and it restarts at once', (t) => {
  const s = setup(t); s.engine.start()
  s.rec.hear(['take the blue pill at', false])
  s.tick(5000); s.rec.end()
  assert.deepEqual(s.text, ['take the blue pill at'])
  assert.equal(s.state.interim, '')
  assert.equal(s.rec.starts.length, 2)
  s.rec.hear(['nine tonight', true])
  assert.deepEqual(s.text, ['take the blue pill at', 'nine tonight'])
  assert.equal(new Set(s.state.lines.map(l => l.id)).size, 2)
})

test('pausing still collects the final words in flight', (t) => {
  const s = setup(t); s.engine.start()
  s.rec.hear(['see you tomor', false])
  s.engine.stop()
  assert.equal(s.state.phase, 'idle')
  s.rec.hear(['see you tomorrow', true]); s.rec.end()
  assert.deepEqual(s.text, ['see you tomorrow'])
  assert.equal(s.rec.starts.length, 1)
})

test('pausing works even if the browser never reports the end', (t) => {
  const s = setup(t); s.engine.start()
  s.rec.hear(['almost lost', false]); s.engine.stop()
  s.tick(1500); assert.equal(s.rec.aborts, 1)
  s.tick(1500); assert.deepEqual(s.text, ['almost lost'])
})

test('switching language mid-conversation takes effect immediately', (t) => {
  const s = setup(t); s.engine.start()
  s.rec.hear(['good morning', false])
  s.engine.setLanguage('tl')
  assert.equal(s.rec.stops, 1)
  s.rec.hear(['good morning', true]); s.rec.end()
  assert.deepEqual(s.rec.starts, ['en-US', 'fil-PH'])
  s.rec.hear(['magandang umaga', true])
  assert.deepEqual(s.state.lines.map(l => l.lang), ['en', 'tl'])
})

test('flipping the language there and back ends on the last choice', (t) => {
  const s = setup(t); s.engine.start()
  s.engine.setLanguage('tl'); s.engine.setLanguage('en'); s.rec.end()
  assert.deepEqual(s.rec.starts, ['en-US', 'en-US'])
})

// How a phone without Tagalog might say so. Afterwards, going back to English
// must simply work: no second tap on the mic, nothing stuck.
for (const [name, refuse] of [
  ['says the language is not supported', (s) => s.rec.fail('language-not-supported')],
  ['claims the service is not allowed', (s) => s.rec.fail('service-not-allowed')],
  ['claims the microphone is not allowed', (s) => s.rec.fail('not-allowed')],
  ['quits without a reason', (s) => s.rec.end()],
]) {
  test(`switching to a language the phone lacks, when it ${name}`, (t) => {
    const s = setup(t); s.engine.start(); s.rec.hear(['good morning', true])
    s.engine.setLanguage('tl', { resume: true }); s.rec.end()
    for (let i = 0; i < 200 && s.state.phase !== 'idle'; i++) { if (s.rec.running) refuse(s); s.tick(50) }
    assert.equal(s.state.error, 'language-not-supported', 'blames the language, not the microphone')
    s.engine.setLanguage('en', { resume: true })
    assert.equal(s.state.error, null); assert.equal(s.state.phase, 'listening')
    s.rec.hear(['still here', true])
    assert.deepEqual(s.text, ['good morning', 'still here'])
  })
}

test('a speech service still busy from the last language is tried again', (t) => {
  const s = setup(t); s.engine.start(); s.rec.hear(['good morning', true])
  s.engine.setLanguage('tl'); s.rec.end()
  s.rec.fail('not-allowed'); assert.equal(s.state.phase, 'reconnecting')
  s.tick(500); s.rec.hear(['magandang umaga', true])
  assert.equal(s.state.error, null)
  assert.deepEqual(s.text, ['good morning', 'magandang umaga'])
})

test('losing the internet right after a switch is not blamed on the language', (t) => {
  const s = setup(t); s.engine.start(); s.rec.hear(['good morning', true])
  s.engine.setLanguage('tl'); s.rec.end()
  for (let i = 0; i < 7; i++) { s.rec.fail('network'); s.tick(8000) }
  assert.equal(s.state.error, 'network')
})

test('switching works even if the browser never reports the end', (t) => {
  const s = setup(t); s.engine.start(); const first = s.rec
  s.rec.hear(['good mor', false]); s.engine.setLanguage('tl')
  s.tick(1500); s.tick(300)
  assert.notEqual(s.rec, first, 'uses a fresh recognizer'); assert.deepEqual(s.rec.starts, ['en-US', 'fil-PH'])
  s.rec.hear(['magandang umaga', true])
  first.hear(['good morning', true]); first.end() // too late: must not disturb the new one
  assert.deepEqual(s.text, ['good mor', 'magandang umaga'])
  assert.equal(s.rec.starts.length, 2)
})

test('a new language that listens but never hears is restarted sooner', (t) => {
  const s = setup(t); s.engine.start(); s.rec.hear(['good morning', true])
  s.engine.setLanguage('tl'); s.rec.end(); const silent = s.rec
  for (let i = 0; i < 18; i++) s.tick(1000)
  assert.notEqual(s.rec, silent)
  s.rec.hear(['magandang umaga', true])
  assert.deepEqual(s.text, ['good morning', 'magandang umaga'])
})

test('choosing a language does not undo a pause', (t) => {
  const s = setup(t); s.engine.start(); s.engine.stop(); s.rec.end()
  s.engine.setLanguage('tl', { resume: true })
  assert.equal(s.state.phase, 'idle'); assert.equal(s.rec.starts.length, 1)
})

test('an unavailable language is reported', (t) => {
  const s = setup(t); s.engine.setLanguage('tl'); s.engine.start()
  s.rec.fail('language-not-supported')
  assert.equal(s.state.error, 'language-not-supported')
  assert.equal(s.state.phase, 'idle')
})

test('a network blip reconnects by itself', (t) => {
  const s = setup(t); s.engine.start(); s.rec.hear(['first part', true])
  s.rec.fail('network')
  assert.equal(s.state.phase, 'reconnecting'); assert.equal(s.state.error, null)
  assert.equal(s.rec.starts.length, 1)
  s.tick(500); assert.equal(s.rec.starts.length, 2)
  s.rec.hear(['second part', true])
  assert.equal(s.state.phase, 'listening')
  assert.deepEqual(s.text, ['first part', 'second part'])
})

test('a lasting outage is eventually reported', (t) => {
  const s = setup(t); s.engine.start()
  for (let i = 0; i < 7; i++) { s.rec.fail('network'); s.tick(8000) }
  assert.equal(s.state.error, 'network'); assert.equal(s.state.phase, 'idle')
  const n = s.rec.starts.length; s.tick(60000); assert.equal(s.rec.starts.length, n)
})

test('a blocked microphone stops and says so; silence does not', (t) => {
  const s = setup(t); s.engine.start()
  s.tick(8000); s.rec.fail('no-speech')
  assert.equal(s.state.error, null); assert.equal(s.rec.starts.length, 2)
  // It worked until now, so it tries twice more before giving up.
  for (let i = 0; i < 3; i++) { s.rec.fail('not-allowed'); s.tick(1000) }
  assert.equal(s.state.error, 'not-allowed'); assert.equal(s.rec.starts.length, 4)
})

test('a microphone that was never allowed is reported at once', (t) => {
  const s = setup(t); s.engine.start(); s.rec.fail('not-allowed')
  assert.equal(s.state.error, 'not-allowed'); assert.equal(s.rec.starts.length, 1)
})

test('a recognizer that keeps quitting instantly is not hammered', (t) => {
  const s = setup(t); s.engine.start()
  for (let i = 0; i < 20; i++) { s.rec.running && s.rec.end(); s.tick(100) }
  assert.ok(s.rec.starts.length < 8, `${s.rec.starts.length} starts in 2s`)
})

test('a recognizer that keeps quitting shows reconnecting, not listening', (t) => {
  const s = setup(t); s.engine.start()
  s.rec.end(); s.rec.end()
  assert.equal(s.state.phase, 'reconnecting')
})

test('quitting instantly every time ends in an error', (t) => {
  const s = setup(t); s.engine.start()
  for (let i = 0; i < 4000 && s.state.phase !== 'idle'; i++) { s.rec.running && s.rec.end(); s.tick(50) }
  assert.equal(s.state.error, 'unavailable')
  assert.equal(s.state.phase, 'idle')
})

test('after a blip in a quiet room it says listening again', (t) => {
  const s = setup(t); s.engine.start(); s.rec.fail('network')
  s.tick(500); assert.equal(s.state.phase, 'reconnecting')
  s.tick(3000); assert.equal(s.state.phase, 'listening')
})

test('a silently stalled recognizer is restarted', (t) => {
  const s = setup(t); s.engine.start()
  for (let i = 0; i < 54; i++) s.tick(1000)
  assert.equal(s.rec.stops, 1)
  assert.ok(s.rec.starts.length >= 2, 'restarts even though the browser never reported the end')
})

test('phones: waits while hidden, resumes on return', (t) => {
  const s = setup(t, { pauseInBackground: true }); s.engine.start(); s.rec.hear(['before the call', true])
  s.engine.setHidden(true); s.rec.fail('not-allowed'); s.tick(60000)
  assert.equal(s.rec.starts.length, 1); assert.equal(s.state.error, null)
  s.engine.setHidden(false)
  assert.equal(s.rec.starts.length, 2)
  assert.deepEqual(s.text, ['before the call'])
})

test('phrase times start at the first word, so pauses are measured correctly', (t) => {
  const s = setup(t); s.engine.start()
  s.rec.hear(['one', false]); s.tick(2000)
  s.rec.hear(['one two', true], ['three', false]); s.tick(1000)
  s.rec.hear(['one two', true], ['three four', true])
  const [a, b] = s.state.lines
  assert.equal(a.endedAt - a.startedAt, 2000)
  assert.equal(b.startedAt, a.endedAt)
  assert.equal(b.endedAt - b.startedAt, 1000)
})
