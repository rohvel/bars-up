/** Pure phonetic helpers over CMUdict ARPAbet pronunciations (e.g. "M AH1 N IY0"). */

export interface RhymeParts {
  /** Phonemes from the last stressed vowel to the end, stress digits stripped ("AY T"). */
  perfect: string;
  /**
   * Multi-syllable key: the vowels from the second-to-last stressed vowel (or, for words with a single
   * stress, the vowel just before it) up to the last stressed vowel, then "|" and the perfect key.
   * "education" -> "EH AH|EY SH AH N" matches "meditation", "dedication". "" when there is no earlier vowel.
   */
  multi: string;
  /** Vowels only, from the last stressed vowel ("AY", "AH IY"). Used for near rhymes. */
  near: string;
  syllables: number;
}

const isVowel = (ph: string) => /\d$/.test(ph);
const strip = (ph: string) => ph.replace(/\d$/, '');

export function rhymeParts(pron: string): RhymeParts {
  const phones = pron.trim().split(/\s+/);
  const stressed: number[] = [];
  let lastVowel = -1;
  let syllables = 0;
  phones.forEach((ph, i) => {
    if (!isVowel(ph)) return;
    syllables++;
    lastVowel = i;
    if (ph.endsWith('1') || ph.endsWith('2')) stressed.push(i);
  });
  if (lastVowel < 0) return { perfect: '', multi: '', near: '', syllables: 0 };
  const start = stressed.length ? stressed[stressed.length - 1]! : lastVowel;
  const tail = phones.slice(start);
  const perfect = tail.map(strip).join(' ');
  const near = tail.filter(isVowel).map(strip).join(' ');
  let from = -1;
  if (stressed.length >= 2) from = stressed[stressed.length - 2]!;
  else for (let i = start - 1; i >= 0; i--) if (isVowel(phones[i]!)) { from = i; break; }
  const multi = from >= 0 ? phones.slice(from, start).filter(isVowel).map(strip).join(' ') + '|' + perfect : '';
  return { perfect, multi, near, syllables };
}

export function syllableCount(pron: string): number {
  let n = 0;
  for (const ph of pron.split(' ')) if (isVowel(ph)) n++;
  return n;
}

const SUFFIXES = ['ings', 'ing', 'ers', 'er', 'est', 'ies', 'ied', 'es', 'ed', 'ly', 's', 'd', 'y'];

export function stemOf(w: string): string {
  for (const suf of SUFFIXES) {
    if (w.length - suf.length >= 3 && w.endsWith(suf)) {
      let s = w.slice(0, -suf.length);
      if (suf === 'ies' || suf === 'ied') s += 'y';
      // "running" -> "runn" -> "run"
      if (s.length >= 4 && s[s.length - 1] === s[s.length - 2]) s = s.slice(0, -1);
      return s.replace(/e$/, '');
    }
  }
  return w.replace(/e$/, '');
}

/**
 * True when two words make a lazy rhyme pair: the same word, one contains the other as a suffix
 * ("light"/"highlight"), or they're inflections of each other ("cat"/"cats", "play"/"played").
 * If pronunciations are given, identical pronunciations ("right"/"write") also count.
 */
export function isTrivialPair(a: string, b: string, pronA?: string, pronB?: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length >= 3 && (long.endsWith(short) || long.startsWith(short))) return true;
  if (stemOf(a) === stemOf(b)) return true;
  // Long shared spelling tails are identical rhymes ("prescription"/"subscription").
  let common = 0;
  while (common < short.length && a[a.length - 1 - common] === b[b.length - 1 - common]) common++;
  if (common >= 7) return true;
  if (pronA && pronB && pronA === pronB) return true;
  return false;
}
