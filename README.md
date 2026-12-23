# Rinig

> **Turn the room into words.** Real-time English and Tagalog captions for Deaf
> and hard-of-hearing users.
> Accessibility-first: big text, high contrast, one simple screen. _Rinig_ is
> Tagalog for "heard / audible."

This repository contains the Rinig caption app — a Vite + React project built
from the original design mockup and the Rinig design system.

## Live site

The app auto-deploys to **GitHub Pages** on every push to `main`:

**https://dxbzek.github.io/rinig/**

Anyone can open that link in a browser — no install needed. (The deploy is
handled by `.github/workflows/deploy.yml`; the first run also enables Pages.)

## Getting started (local development)

```bash
npm install
npm run dev      # start the dev server
npm run build    # production build → dist/
npm run preview  # serve the production build locally
```

Then open the URL Vite prints (default http://localhost:5173).

## What's here

The app is a mobile-first captioning flow:

- **Onboarding** — microphone permission + a 3-card tutorial.
- **Start screen** — one big yellow mic. One tap starts captions right away;
  press-and-hold catches just a moment.
- **Live caption stage** — running paragraphs at one steady size. Words being
  spoken carry a yellow marker; older paragraphs step back a shade. A− / A+ sit
  beside the mic, and scrolling back never gets yanked down by new words.
- **Saved transcripts** — every real conversation, searchable by any word.
- **Transcript detail** — read, share, rename or delete a saved conversation.
- **Settings sheet** — text size, language, names to listen for, high contrast (white and yellow on black), saving, sound.

### Built for everyday use

- **Saves as you go** — a phone call, crash or flat battery can't lose the
  conversation. Saved text stays on the device.
- **Phone Back button** steps back through the app instead of closing it.
- **Keeps the screen awake** while captioning (Screen Wake Lock).
- **Works sideways and on tablets**, with larger text to read across a table.
- **Installable** — add it to a phone's home screen (PWA manifest + icons).

## Live transcription

One engine, everywhere: real-time speech recognition via the browser's
[Web Speech API](https://developer.mozilla.org/docs/Web/API/Web_Speech_API).
Words appear **as you speak**, with **no model download**. It needs an internet
connection, and the browser's speech service (Google for Chrome, Apple for
Safari) receives the audio.

> An on-device Whisper engine was tried, but it crashed phone browsers
> (out-of-memory) and required a large download, so it was removed in favour of
> the lightweight real-time engine.

How well it hears is up to that service. What Rinig does is make sure nothing it
heard gets lost, doubled or misread:

- **`speechEngine.js`** keeps the recognizer running: restarts it when it stops,
  keeps half-finished phrases, reconnects after network blips, switches language
  mid-conversation, and says so when it isn't actually listening. If the phone
  refuses a language, it says which one, and choosing the other one carries on.
  Apple's speech service doesn't appear to include Tagalog, so iPhones may only
  caption English.
- **`transcript.js`** cleans up the text: removes the repeated phrases Chrome on
  Android sends, prefers guesses that contain a listed name, adds punctuation
  (question marks only when the wording is clear), and groups paragraphs.

**iPhone notes:** Web Speech needs **Dictation** enabled (Settings → General →
Keyboard → Enable Dictation), and on some iPhones it only works in Safari, not
when opened from the Home Screen. A browser with no speech support shows how to
open Rinig in one that has it — never sample captions.

## Tests

```bash
npm test
```

Covers the transcription rules and the recognizer lifecycle with a fake
recognizer, using Node's built-in test runner (no extra dependencies).

`test/simulation.test.js` is the sandbox: whole Tagalog, English and mixed
conversations (`test/conversations.js`) played through simulated Android, iPhone
and desktop recognizers with random dropouts, screen locks and language
switches, checking that every word delivered is captured exactly once. To cover
something the app got wrong, add the line to `conversations.js`. It can't measure
how well Google or Apple hears a real voice.

## Project layout

```
index.html                 Vite entry HTML
src/
  main.jsx                 App entry — loads the design system, mounts <RinigApp>
  app/                     Product screens + app shell
    App.jsx                Screen router / state
    Onboarding.jsx
    StartScreen.jsx
    CaptionStage.jsx
    HistorySearch.jsx
    TranscriptDetail.jsx
    SettingsSheet.jsx
    speechEngine.js        Keeps the browser's speech recognizer running
    transcript.js          Recognizer output → readable text
    useSpeechRecognition.js  React wrapper around the engine
    session.js             Saved-transcript record: title, date, length
    store.js               localStorage persistence
    captions-data.js       Personal greeting + prompts
    icons.jsx              Inline stroke product glyphs
    app.css                Page shell + screen layouts
  ds/
    index.js               Loads tokens, fonts, and the component bundle
    react-globals.js       Exposes global `React` for the pre-compiled bundle
    design-system/         Rinig design system — tokens, styles, component bundle
test/                      Transcription and session tests
public/assets/             Logo marks + spot illustrations
```

## Design system

The Rinig design system (tokens, foundations, and the component bundle —
`AppBar`, `Button`, `CaptionLine`, `MicControl`, `LanguageToggle`, etc.) lives
under `src/ds/design-system/`. See its
[`readme.md`](src/ds/design-system/readme.md) for the brand voice, color, type,
and accessibility guidelines. Fonts (Atkinson Hyperlegible, Hanken Grotesk,
Spline Sans Mono) load from Google Fonts.

---

for my dad
