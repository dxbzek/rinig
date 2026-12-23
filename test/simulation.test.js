// Sandbox: whole conversations through a simulated phone, the way each browser
// really delivers them, with things going wrong at random (repeatable, seeded).
// The rule being checked: every word the recognizer delivers ends up in the
// transcript exactly once, in order, in the right language.
//
// This says nothing about how well Google or Apple hear a real voice — only
// that Rinig never loses, doubles or garbles what they return.
import test from 'node:test'
import assert from 'node:assert/strict'
import { SpeechEngine } from '../src/app/speechEngine.js'
import { groupLines, isQuestion } from '../src/app/transcript.js'
import { ENGLISH, TAGALOG, TAGALOG_HOME, TAGALOG_CHECK, MIXED, parse } from './conversations.js'

export const CONVERSATIONS = {
  English: parse(ENGLISH, 'en'),
  Tagalog: parse(TAGALOG, 'tl'),
  'Tagalog at home': parse(TAGALOG_HOME, 'tl'),
  'Tagalog, new talk': parse(TAGALOG_CHECK, 'tl'),
  'Mixed, Tagalog setting': parse(MIXED, 'tl'),
  // The toggle is flipped every few lines.
  'Switching languages': parse(ENGLISH, 'en').flatMap((l, i) => (i % 5 === 4 ? [l, ...parse(TAGALOG, 'tl').slice(i - 4, i - 1)] : [l])),
}

export const PHONES = {
  android: { quirks: { cumulative: true, zeroConfidenceIsInterim: true }, pauseInBackground: true },
  iphone: { quirks: { cumulative: true, zeroConfidenceIsInterim: false }, pauseInBackground: true },
  desktop: { quirks: {}, pauseInBackground: false },
}

export function random(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
}

// A recognizer that turns "spoken" words into results the way `phone` does.
export function fakePhone(phone) {
  const box = {}
  const alt = (text, isFinal, confidence) => Object.assign([{ transcript: text, confidence }], { isFinal })
  box.Recognition = class {
    constructor() { box.rec = this; this.running = false; this.starts = 0 }
    start() {
      if (this.running) throw new Error('InvalidStateError')
      this.running = true; this.starts++; this.done = []; this.growing = []; this.stopping = false
      this.onstart?.()
    }
    stop() { this.stopping = true }
    abort() { this.stopping = true }
    send() { this.onresult({ results: [...this.done, ...this.growing] }) }
    hear(words) {
      const text = words.join(' ')
      if (phone === 'android') this.growing.push(alt(text, true, 0)) // each longer version is one more "final"
      else if (phone === 'iphone') this.growing = [alt(text, false, 0)]
      else { // desktop: a steady part and a shaky part
        const cut = Math.max(0, words.length - 2)
        this.growing = [words.slice(0, cut), words.slice(cut)].filter(w => w.length).map((w, i) => alt((i ? ' ' : '') + w.join(' '), false, 0))
      }
      this.send()
    }
    settle(words) {
      if (phone === 'android') this.done.push(...this.growing)
      this.done.push(alt(words.join(' '), true, 0.9)); this.growing = []
      this.send()
    }
    end(error) { this.running = false; if (error) this.onerror({ error }); this.onend?.() }
  }
  return box
}

// Plays a conversation. Returns the lines the recognizer actually delivered.
export function play(lines, { phone, box, tick, rand, setLanguage, setHidden, pause, resume, trouble }) {
  const delivered = []
  const ready = () => { for (let i = 0; i < 400 && !box.rec.running; i++) tick(100) }
  let current = 'en'
  for (const line of lines) {
    if (line.lang !== current) {
      current = line.lang; setLanguage(current)
      if (box.rec.stopping) box.rec.end()
    }
    ready()
    const words = line.text.split(' ')
    const mishap = rand() < trouble ? ['network', 'cutout', 'lock', 'pause'][Math.floor(rand() * 4)] : null
    const breakAt = mishap ? 1 + Math.floor(rand() * words.length) : Infinity
    let heard = 0
    for (let n = 1; n <= words.length; n++) {
      const now = words.slice(0, n)
      // The newest word is sometimes a wrong first guess, corrected a moment later.
      if (n > 2 && n < words.length && rand() < 0.15) { box.rec.hear([...now.slice(0, -1), 'hmm']); tick(120) }
      box.rec.hear(now); heard = n; tick(220)
      if (n >= breakAt) break
    }
    if (mishap) {
      delivered.push({ lang: line.lang, text: words.slice(0, heard).join(' ') })
      if (mishap === 'network') box.rec.end('network')
      else if (mishap === 'cutout') box.rec.end()
      else if (mishap === 'lock') { setHidden(true); box.rec.end('aborted'); tick(20000); setHidden(false) }
      else { pause(); box.rec.end(); tick(3000); resume() }
    } else {
      // iPhones often end the session without ever marking the phrase final.
      if (phone === 'iphone' && rand() < 0.4) box.rec.end()
      else box.rec.settle(words)
      delivered.push({ lang: line.lang, text: line.text })
      if (box.rec.running && rand() < 0.3) { tick(1200); box.rec.end(rand() < 0.5 ? 'no-speech' : undefined) }
    }
    tick(rand() < 0.3 ? 4000 : 700)
  }
  return delivered
}

for (const phone of Object.keys(PHONES)) {
  for (const [name, lines] of Object.entries(CONVERSATIONS)) {
    test(`${phone}: ${name} — every delivered word appears exactly once`, (t) => {
      t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_000_000 })
      for (let seed = 1; seed <= 25; seed++) {
        const box = fakePhone(phone)
        let state
        const engine = new SpeechEngine({ Recognition: box.Recognition, onChange: (s) => { state = s }, ...PHONES[phone] })
        engine.start()
        const delivered = play(lines, {
          phone, box, rand: random(seed), trouble: 0.3, tick: (ms) => t.mock.timers.tick(ms),
          setLanguage: (l) => engine.setLanguage(l), setHidden: (h) => engine.setHidden(h),
          pause: () => engine.stop(), resume: () => engine.start(),
        })
        engine.stop(); if (box.rec.running) box.rec.end()

        const got = state.lines.map(l => `${l.lang}: ${l.text}`)
        assert.deepEqual(got, delivered.map(l => `${l.lang}: ${l.text}`), `seed ${seed}`)
        assert.equal(state.error, null)
        // …and nothing goes missing when lines are joined into paragraphs.
        const bare = (s) => s.toLowerCase().replace(/[.?]/g, '')
        assert.equal(bare(groupLines(state.lines).map(g => g.text).join(' ')), delivered.map(l => l.text).join(' '))
        engine.dispose()
      }
    })
  }
}

test('question marks land on questions, not statements, in both languages', () => {
  const all = Object.values(CONVERSATIONS).flat()
  const wrong = all.filter(l => !l.question && isQuestion(l.text, l.lang)).map(l => l.text)
  const missed = all.filter(l => l.question && !isQuestion(l.text, l.lang)).map(l => l.text)
  assert.deepEqual(wrong, [], 'statements marked as questions')
  assert.deepEqual(missed, [], 'questions left unmarked')
})
