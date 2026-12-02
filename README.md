# BARS UP

**Land it on the four.**
Freestyle trainer. Beat drops, words drop, you drop bars.

▶ **Play it:** https://rohvel.github.io/bars-up/

![BARS UP](public/og.png)

BARS UP is a free, browser-based freestyle rap trainer. Rhyme words scroll up a lyric lane in time with the beat, a bouncing ball marks every beat, and the rhyme word lands on **beat 4 of every bar**. Rap your line, hit the word as the ball lands on it. Repeat until it's muscle memory.

It's a plain static website: no backend, no accounts, no tracking. After the first visit it works offline and can be installed as a PWA.

## Features

- **Tight timing engine.** A "two clocks" lookahead scheduler (25 ms tick, 100 ms window) schedules audio on `AudioContext.currentTime`; every visual (scroll, ball, word flash) is computed from the same clock minus output latency plus your offset. No `Date.now()`, no frame counting, no drift (tested over 5 simulated minutes).
- **Four difficulties.** Beginner (AABB, all words shown), Intermediate (AABB, bring the second rhyme), Advanced (AABB, build into the target word, revealed one bar early), Expert (AAAA, four bars on one sound).
- **Lengths:** 8, 16, 32, 64 bars or Full track, plus a 2-bar outro. **Endless mode** with optional beat auto-switch and a drum-fill transition. **Tap Mode** (tap your own tempo, click track only). **Tap tempo** on the setup screen. 1-bar **count-in**.
- **100 original beats** in 10 categories (Boom Bap, Trap, Drill, Lo-fi, G-Funk, Jazz Rap, Grime, Old School, Phonk, Soul), synthesized live in Web Audio from a pattern DSL. No audio files anywhere in this repo.
- **My Beats:** import your own tracks (files or whole folders). BPM and beat 1 are detected automatically, tags are read, and everything is stored only in your browser's IndexedDB.
- **Beat Library** with tabs, search, sort, tempo filters, favorites, shuffle and 8-second previews. Virtualized for hundreds of beats.
- **Rhyme Dictionary** (perfect, near, multi-syllable), **Word Generator** with word-drop mode, **streaks**, a **Daily Challenge** (same words for everyone on the same date) and **stats**.
- **REC:** optional camera + mic recording composited with the lane and the beat into a video you can download or share. Recordings never leave your device. With REC off, no permission is ever requested.

## Run it locally

```bash
npm install
npm run dev          # http://localhost:5173/bars-up/
npm test             # unit tests (Vitest)
npm run build        # type-check + production build to dist/
npm run preview      # serve the build at http://localhost:4173/bars-up/
npx playwright test  # e2e tests (builds must exist; uses your installed Chrome)
```

Regenerate assets (outputs are committed, so this is optional):

```bash
npm run build:rhymes   # CMUdict -> public/data/{dict,rhymes}.json
npm run build:icons    # logo SVG -> PNG icons (sharp)
npm run build:og       # 1200x630 social image (Playwright)
npm run copy:fonts     # Anton + Inter woff2 into public/fonts
```

## Deploy

Every push to `main` runs `.github/workflows/deploy.yml`: install, unit tests, build, and publish `dist/` to GitHub Pages (Pages source: GitHub Actions). Vite is configured with `base: '/bars-up/'`, so all asset paths work at `https://<user>.github.io/bars-up/`.

```bash
gh repo create bars-up --public --source . --push
gh api -X POST repos/<user>/bars-up/pages -f build_type=workflow
```

## Import your own beats

1. Open **MY BEATS** and drop audio files (mp3, wav, m4a, ogg, flac) or a whole folder, or use the file/folder pickers.
2. BARS UP detects the tempo (60-180 BPM) and estimates beat 1. Open the editor (✎) to fix anything: BPM (with tap tempo and half/double time), **Set beat 1** while it plays, ±10 ms nudges, a waveform with the beat grid, trims, loop points, category and tags.
3. Use **Auto-categorize by BPM** to sort a big batch (you confirm every suggestion).
4. **Export library JSON** saves your edits (no audio). Re-import the audio on another device, then import the JSON to restore the settings.

Your files are stored only in this browser (IndexedDB). They are never uploaded. Storage use is shown on the My Beats screen, with per-track delete and Delete all.

## Credits

- Rhymes and pronunciations: the [CMU Pronouncing Dictionary](http://www.speech.cs.cmu.edu/cgi-bin/cmudict) (Carnegie Mellon University, BSD-style license), via the `cmu-pronouncing-dictionary` npm package.
- Word frequency: [google-10000-english](https://github.com/first20hours/google-10000-english) (20k list). Common-word filter: SCOWL via `wordlist-english`.
- Clean mode lists: `leo-profanity`, `badwords-list`. Slurs are always removed.
- Fonts: [Anton](https://fonts.google.com/specimen/Anton) and [Inter](https://rsms.me/inter/), SIL Open Font License, self-hosted.
- Tempo detection: `web-audio-beat-detector`. Tag reading: `music-metadata`. Storage: `idb`. PWA: `vite-plugin-pwa`.

All built-in beats, names, art and copy are original to BARS UP.
