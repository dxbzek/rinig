import test from 'node:test'
import assert from 'node:assert/strict'
import { readResults, parseNames, isQuestion, tidyLine, tidyInterim, groupLines } from '../src/app/transcript.js'

// [text | [alternatives], isFinal, confidence] → a SpeechRecognitionResultList-alike
export const results = (...rows) => rows.map(([text, isFinal = false, confidence = 0.9]) =>
  Object.assign([].concat(text).map(transcript => ({ transcript, confidence })), { isFinal }))

const ANDROID = { cumulative: true, zeroConfidenceIsInterim: true }

test('separates finished phrases from words still in progress', () => {
  assert.deepEqual(
    readResults(results(['good morning', true], [' how are', false], [' you', false])),
    { finals: ['good morning'], interim: 'how are you' })
})

test('Android: growing "final" results with zero confidence stay a single in-progress phrase', () => {
  const rows = [['hello', true, 0], ['hello how', true, 0], ['hello how are you', true, 0]]
  assert.deepEqual(readResults(results(...rows), ANDROID), { finals: [], interim: 'hello how are you' })
  assert.deepEqual(readResults(results(...rows, ['hello how are you', true, 0.93]), ANDROID),
    { finals: ['hello how are you'], interim: '' })
})

test('Android: revised words replace the earlier guess', () => {
  assert.deepEqual(
    readResults(results(['i want to by', true, 0], ['i want to buy bread', true, 0]), ANDROID),
    { finals: [], interim: 'i want to buy bread' })
})

test('two different finished phrases are both kept, even if they start alike', () => {
  const rows = results(['i want to go', true], ['i want to eat', true])
  assert.deepEqual(readResults(rows, ANDROID).finals, ['i want to go', 'i want to eat'])
})

test('desktop: a real repeat is not swallowed', () => {
  assert.deepEqual(readResults(results(['no', true], ['no wait', true])).finals, ['no', 'no wait'])
})

test('phones: a short reply repeated in the next phrase is kept', () => {
  const rows = results(['salamat po', true], ['salamat po dok', true])
  const spoken = { ...ANDROID, heardGrowing: () => true }
  assert.deepEqual(readResults(rows, spoken).finals, ['salamat po', 'salamat po dok'])
  // …but the same phrase simply sent again, never seen in progress, is not.
  assert.deepEqual(readResults(results(['salamat po', true], ['salamat po', true]), ANDROID).finals, ['salamat po'])
})

test('names: picks the guess containing a listed name and keeps its spelling', () => {
  const rows = results([['call the doctor crews', 'call dr. cruz'], true])
  assert.deepEqual(readResults(rows, { names: parseNames('Dr. Cruz, Billy') }).finals, ['call Dr. Cruz'])
  assert.deepEqual(readResults(rows).finals, ['call the doctor crews'])
})

test('names: only whole words are respelled', () => {
  const read = (t) => readResults(results([t, true]), { names: ['Ana'] }).finals[0]
  assert.equal(read('ana ate a banana'), 'Ana ate a banana')
  assert.equal(read('is ana there'), 'is Ana there')
})

test('parseNames trims, splits and de-duplicates', () => {
  assert.deepEqual(parseNames(' Billy, Ana ,,Billy\nDr.  Cruz '), ['Billy', 'Ana', 'Dr. Cruz'])
  assert.deepEqual(parseNames(undefined), [])
})

test('clear questions get a question mark', () => {
  for (const q of ['how are you', "what's your name", 'did you eat already', 'where is the car', 'dad are you ready',
    'do you want coffee', "it's cold isn't it", 'what time is the appointment', 'okay so when will they arrive', 'good morning did you sleep well']) {
    assert.ok(isQuestion(q), q)
  }
  for (const q of ['kumain ka na ba', 'gusto mo ba ng kape', 'saan ka pupunta', 'ano ang oras', 'kumusta po kayo', 'okay ka lang ba']) {
    assert.ok(isQuestion(q, 'tl'), q)
  }
})

test('statements do not', () => {
  for (const s of ['when you get home bring the milk', 'what a lovely day', 'do the dishes please', 'have the soup it is good',
    'i know how it works', 'what i need is rest', 'should you need anything call me',
    'can you believe it we drove for nine hours and then the hotel had lost our booking completely']) {
    assert.ok(!isQuestion(s), s)
  }
  for (const s of ['tanungin mo kung kumain na ba siya', 'hindi ko alam kung saan sila pumunta', 'ikaw na ang bahala', 'ano sabi ko sa kanya bukas na', 'bababa ako dito', 'pupunta ako sa palengke']) {
    assert.ok(!isQuestion(s, 'tl'), s)
  }
})

test('tidyLine capitalizes and punctuates, and leaves existing punctuation alone', () => {
  assert.equal(tidyLine('  thank   you '), 'Thank you.')
  assert.equal(tidyLine('are you hungry'), 'Are you hungry?')
  assert.equal(tidyLine('Stop!'), 'Stop!')
  assert.equal(tidyLine('okay. are you hungry'), 'Okay. are you hungry?')
  assert.equal(tidyLine('   '), '')
  assert.equal(tidyInterim(' the bus is'), 'The bus is')
})

test('phrases flow together until there is a pause or a language change', () => {
  const line = (id, text, startedAt, endedAt, lang = 'en') => ({ id, text, startedAt, endedAt, lang })
  const groups = groupLines([
    line('a', 'good morning', 0, 1000), line('b', 'did you sleep well', 1500, 3000),
    line('c', 'the bus is here', 9000, 10000), line('d', 'tara na', 10500, 11000, 'tl'),
  ])
  assert.deepEqual(groups.map(g => g.text), ['Good morning. Did you sleep well?', 'The bus is here.', 'Tara na.'])
  assert.deepEqual([groups[0].id, groups[0].startedAt, groups[0].endedAt], ['a', 0, 3000])
})
