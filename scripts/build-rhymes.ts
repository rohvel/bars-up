/**
 * Builds public/data/dict.json and public/data/rhymes.json from:
 *  - CMU Pronouncing Dictionary (npm: cmu-pronouncing-dictionary, BSD-style open license)
 *  - google-10000-english 20k frequency list (fetched from GitHub, cached in scripts/.cache)
 *  - SCOWL via wordlist-english (MIT) to drop names, brands and abbreviations
 *  - leo-profanity + badwords-list for the Clean mode flag; scripts/slurs.ts is always removed.
 *
 * Run: npm run build:rhymes
 */
import { dictionary } from 'cmu-pronouncing-dictionary';
import { array as badwordsArray } from 'badwords-list';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { SLURS } from './slurs';
import wordlist from 'wordlist-english';
import { rhymeParts, isTrivialPair } from '../src/data/phonetics';

const root = resolve(import.meta.dirname, '..');
const cacheDir = resolve(root, 'scripts/.cache');
const FREQ_URL = 'https://raw.githubusercontent.com/first20hours/google-10000-english/master/20k.txt';

async function loadFrequencyList(): Promise<string[]> {
  mkdirSync(cacheDir, { recursive: true });
  const cached = resolve(cacheDir, '20k.txt');
  if (!existsSync(cached)) {
    console.log('fetching', FREQ_URL);
    const res = await fetch(FREQ_URL);
    if (!res.ok) throw new Error(`frequency list fetch failed: ${res.status}`);
    writeFileSync(cached, await res.text());
  }
  return readFileSync(cached, 'utf8').split(/\r?\n/).map((w) => w.trim().toLowerCase()).filter(Boolean);
}

const JUNK = new Set(
  'com org net edu gov http https www html htm php xml isbn faq url jpg jpeg gif png pdf usr inc ltd llc etc vs ie eg uk usa ca de nl mon tue wed thu fri jan feb apr jun jul aug sep sept oct nov dec mr mrs ms dr st jr sr pm am ft lb oz mm cm km kg mg ml'.split(' '),
);

/** Function words that make awkward rhyme targets in the game (still searchable in the dictionary). */
const GAME_STOP = new Set(
  'the of and to in is it that for on as with by at from or an are was were has had its than these those which whose been does did into onto upon unto among such each whom whereas thus hence via per an were whether although though because unless'.split(' '),
);

const leoList: string[] = JSON.parse(readFileSync(resolve(root, 'node_modules/leo-profanity/dictionary/default.json'), 'utf8'));
const PROFANE = new Set<string>([...leoList, ...badwordsArray].map((w) => w.toLowerCase()));

const freq = await loadFrequencyList();
const wl = wordlist as unknown as Record<string, string[]>;
const SCOWL = new Set<string>();
for (const size of [10, 20, 35, 40, 50, 55, 60]) {
  for (const w of wl[`english/${size}`] ?? []) SCOWL.add(w);
  for (const w of wl[`english/american/${size}`] ?? []) SCOWL.add(w);
}
const TWO_LETTER = new Set('go no so do to me we be he my by oh hi up us it in on at an as is or of if am ax ex ox yo'.split(' '));
const cmu = dictionary as Record<string, string>;

interface Entry { word: string; pron: string }
const kept: Entry[] = [];
const seen = new Set<string>();
for (const raw of freq) {
  const w = raw.toLowerCase();
  if (seen.has(w)) continue;
  seen.add(w);
  if (!/^[a-z]{2,12}$/.test(w)) continue;
  if (!/[aeiouy]/.test(w)) continue;
  if (JUNK.has(w)) continue;
  if (SLURS.has(w)) continue;
  if (w.length === 2 ? !TWO_LETTER.has(w) : !SCOWL.has(w)) continue;
  const pron = cmu[w];
  if (!pron) continue;
  kept.push({ word: w, pron });
}
console.log('kept words:', kept.length);

const words = kept.map((e) => e.word);
const prons = kept.map((e) => e.pron);
const wordIndex = new Map(words.map((w, i) => [w, i] as const));
const profane: number[] = [];
words.forEach((w, i) => { if (PROFANE.has(w)) profane.push(i); });

// ---- Rhyme groups for the game ----
function isInflection(w: string): boolean {
  const stems: string[] = [];
  if (w.endsWith('ies')) stems.push(w.slice(0, -3) + 'y');
  if (w.endsWith('es')) stems.push(w.slice(0, -2));
  if (w.endsWith('s') && !w.endsWith('ss')) stems.push(w.slice(0, -1));
  if (w.endsWith('ied')) stems.push(w.slice(0, -3) + 'y');
  if (w.endsWith('ed')) { stems.push(w.slice(0, -2)); stems.push(w.slice(0, -1)); }
  if (w.endsWith('ing')) { stems.push(w.slice(0, -3)); stems.push(w.slice(0, -3) + 'e'); }
  return stems.some((s) => s.length >= 2 && s !== w && wordIndex.has(s));
}

const byKey = new Map<string, number[]>();
kept.forEach((e, i) => {
  if (GAME_STOP.has(e.word) || isInflection(e.word)) return;
  const parts = rhymeParts(e.pron);
  if (!parts.perfect) return;
  const list = byKey.get(parts.perfect) ?? [];
  list.push(i);
  byKey.set(parts.perfect, list);
});

function hintFor(members: string[]): string {
  const counts = new Map<string, number>();
  for (const w of members) {
    for (let len = 2; len <= 6; len++) {
      if (w.length <= len) continue;
      const suf = w.slice(-len);
      if (!/^[aeiouy]/.test(suf)) continue;
      counts.set(suf, (counts.get(suf) ?? 0) + 1);
    }
  }
  let max = 0;
  for (const c of counts.values()) max = Math.max(max, c);
  let best = '';
  for (const [suf, c] of counts) {
    if (c >= max * 0.6 && (suf.length > best.length || (suf.length === best.length && c > (counts.get(best) ?? 0)))) best = suf;
  }
  return best || (members[0] ?? "").slice(-3);
}

interface Group { k: string; h: string; w: number[] }
const groups: Group[] = [];
for (const [key, idxs] of byKey) {
  // Drop members that only differ from an earlier (more common) member by a prefix ("light"/"highlight").
  const members: number[] = [];
  for (const i of idxs) {
    if (members.some((m) => isTrivialPair(words[m]!, words[i]!))) continue;
    members.push(i);
  }
  if (members.length < 4) continue;
  groups.push({ k: key, h: hintFor(members.map((i) => words[i]!)), w: members });
}
groups.sort((a, b) => a.w[0]! - b.w[0]!);
console.log('rhyme groups (>=4):', groups.length);

const outDir = resolve(root, 'public/data');
mkdirSync(outDir, { recursive: true });
const dictJson = JSON.stringify({ v: 1, source: 'CMU Pronouncing Dictionary + google-10000-english (20k)', w: words, p: prons, x: profane });
const rhymesJson = JSON.stringify({ v: 1, g: groups });
writeFileSync(resolve(outDir, 'dict.json'), dictJson);
writeFileSync(resolve(outDir, 'rhymes.json'), rhymesJson);
const gz = gzipSync(dictJson).length + gzipSync(rhymesJson).length;
console.log(`dict.json ${(dictJson.length / 1024).toFixed(0)} KB, rhymes.json ${(rhymesJson.length / 1024).toFixed(0)} KB, gzipped total ${(gz / 1024).toFixed(0)} KB`);
if (gz > 1.5 * 1024 * 1024) throw new Error('rhyme data exceeds 1.5 MB gzipped');
