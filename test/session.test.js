import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSession, titleFrom, sessionWhen } from '../src/app/session.js'

test('sessions are titled by their opening words', () => {
  assert.equal(titleFrom('Good morning.'), 'Good morning')
  assert.equal(titleFrom('Did you eat?'), 'Did you eat?')
  assert.equal(titleFrom('The appointment is on Thursday at half past nine, bring the card.'), 'The appointment is on Thursday at half…')
})

test('buildSession records languages, length and start time', () => {
  const s = buildSession('s-1', [
    { text: 'Good morning.', lang: 'en', startedAt: 1000, endedAt: 2000 },
    { text: 'Tara na.', lang: 'tl', startedAt: 60000, endedAt: 181000 },
  ])
  assert.equal(s.meta, 'English + Tagalog · 3 min')
  assert.equal(s.createdAt, 1000)
  assert.deepEqual(s.lines, [{ text: 'Good morning.' }, { text: 'Tara na.' }])
})

test('dates are relative to now, including for older records', () => {
  const now = new Date(2026, 5, 23, 12, 0)
  const at = (...d) => new Date(...d).getTime()
  assert.match(sessionWhen({ createdAt: at(2026, 5, 23, 9, 2) }, now), /^Today, 9:02/)
  assert.match(sessionWhen({ id: 's-' + at(2026, 5, 22, 23, 59), when: 'Just now' }, now), /^Yesterday, 11:59/)
  assert.match(sessionWhen({ createdAt: at(2026, 2, 16, 8, 0) }, now), /^Mar 16, 8:00/)
  assert.match(sessionWhen({ createdAt: at(2025, 2, 16, 8, 0) }, now), /2025/)
})
