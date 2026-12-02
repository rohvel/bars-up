import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { getRhymeIndexSync, loadRhymeIndex, type LookupResult, type RhymeHit, type RhymeIndex } from '../../data/rhymeIndex';
import { settingsStore } from '../../storage/settings';
import { useStore } from '../../storage/store';
import { ScreenHeader } from '../components/ScreenHeader';
import { toast } from '../components/Toast';
import { Icon } from '../components/Icon';

export function useRhymeIndex(): RhymeIndex | null {
  const [idx, setIdx] = useState<RhymeIndex | null>(getRhymeIndexSync());
  useEffect(() => {
    if (idx) return;
    let alive = true;
    loadRhymeIndex()
      .then((i) => alive && setIdx(i))
      .catch(() => toast('Could not load the rhyme data. Check your connection and reload.'));
    return () => {
      alive = false;
    };
  }, []);
  return idx;
}

export async function copyWord(w: string) {
  try {
    await navigator.clipboard.writeText(w);
    toast(`Copied "${w}"`);
  } catch {
    toast(w);
  }
}

function Section({ title, hits, testid, note }: { title: string; hits: RhymeHit[]; testid: string; note?: string }) {
  const groups = useMemo(() => {
    const m = new Map<number, RhymeHit[]>();
    for (const h of hits) m.set(h.syllables, [...(m.get(h.syllables) ?? []), h]);
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [hits]);
  return (
    <section class="card dict-sec" data-testid={testid}>
      <h2 class="dict-sec__head">
        <span>{title}</span>
        <span class="badge" data-testid={`${testid}-count`}>{hits.length}</span>
      </h2>
      {note && <p class="hint">{note}</p>}
      {!hits.length && <p class="muted">Nothing here. Try another word.</p>}
      {groups.map(([syl, list]) => (
        <div class="dict-syl" key={syl}>
          <span class="dict-syl__label">{syl} {syl === 1 ? 'syllable' : 'syllables'}</span>
          <ul class="chips">
            {list.map((h) => (
              <li key={h.word}>
                <button class="chip chip--word" onClick={() => void copyWord(h.word)} aria-label={`${h.word}, ${h.syllables} syllables. Copy`}>
                  {h.word}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

export function Dictionary() {
  const idx = useRhymeIndex();
  const s = useStore(settingsStore);
  const [q, setQ] = useState(() => new URLSearchParams(location.hash.split('?')[1] ?? '').get('q') ?? '');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => inputRef.current?.focus(), []);
  const word = q.trim().toLowerCase().replace(/[^a-z']/g, '');
  const res: LookupResult | null = useMemo(() => (idx && word.length >= 2 ? idx.lookup(word, { clean: s.clean, limit: 120 }) : null), [idx, word, s.clean]);

  return (
    <main class="screen dictionary" id="main">
      <ScreenHeader title="Rhyme Dictionary" />
      <label class="search search--big">
        <Icon name="search" size={20} />
        <span class="sr-only">Find rhymes for</span>
        <input ref={inputRef} type="search" placeholder="Type a word… (night, money, flow)" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} autocomplete="off" autocapitalize="off" spellcheck={false} data-testid="dict-input" />
      </label>
      {!idx && <p class="muted">Loading 14,000 words…</p>}
      {idx && !word && <p class="muted">Perfect rhymes match from the last stressed vowel. Near rhymes share the vowels. Multis match across syllables. Tap a word to copy it.</p>}
      {res && (
        <>
          <p class="dict-head" data-testid="dict-head">
            {res.known ? (
              <>
                <strong>{res.word}</strong> · {res.syllables} {res.syllables === 1 ? 'syllable' : 'syllables'}
              </>
            ) : (
              <>Not in our book{s.clean && idx?.isProfaneWord(word) ? ' (Clean mode is on)' : ''}. Spelling matches below.</>
            )}
          </p>
          <Section title="Perfect" hits={res.perfect} testid="dict-perfect" />
          <Section title="Near" hits={res.near} testid="dict-near" note={res.known ? undefined : 'Words that end with the same letters.'} />
          <Section title="Multi-syllable" hits={res.multi} testid="dict-multi" />
        </>
      )}
      <p class="hint">Rhymes from the CMU Pronouncing Dictionary. {s.clean ? 'Clean mode is on.' : 'Clean mode is off.'}</p>
    </main>
  );
}
