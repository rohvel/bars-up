/**
 * Picks rhyme sets for the lyric lane.
 * - No word repeats within a session until the eligible pool is exhausted.
 * - No self-pairs, no trivial pairs ("cat"/"cats", "light"/"highlight", "right"/"write").
 * - Respects word tiers and Clean mode.
 */
import { isTrivialPair } from '../data/phonetics';
import { tierOf, type RhymeIndex, type Tier } from '../data/rhymeIndex';
import { shuffle, type Rng } from './seededRng';

export interface RhymeSet {
  key: string;
  hint: string;
  words: string[];
}

export interface PickerOptions {
  tiers: Tier[];
  clean: boolean;
}

export class WordPicker {
  private usedWords = new Set<number>();
  private recentGroups: number[] = [];
  private readonly tierSet: Set<Tier>;

  constructor(
    private readonly index: RhymeIndex,
    private readonly rng: Rng,
    private readonly opts: PickerOptions,
  ) {
    this.tierSet = new Set(opts.tiers);
  }

  private eligible(i: number): boolean {
    if (!this.tierSet.has(tierOf(i))) return false;
    if (this.opts.clean && this.index.isProfane(i)) return false;
    return true;
  }

  private tryGroup(gi: number, n: number): number[] | null {
    const g = this.index.groups[gi]!;
    const candidates = shuffle(this.rng, g.w.filter((i) => this.eligible(i) && !this.usedWords.has(i)));
    if (candidates.length < n) return null;
    const chosen: number[] = [];
    for (const c of candidates) {
      const w = this.index.words[c]!;
      const p = this.index.prons[c]!;
      if (chosen.some((o) => isTrivialPair(this.index.words[o]!, w, this.index.prons[o]!, p))) continue;
      chosen.push(c);
      if (chosen.length === n) return chosen;
    }
    return null;
  }

  /** Returns n words that all share one perfect rhyme sound. */
  pick(n: number): RhymeSet {
    for (let attempt = 0; attempt < 2; attempt++) {
      const order = shuffle(this.rng, this.index.groups.map((_, i) => i)).filter((gi) => !this.recentGroups.includes(gi));
      for (const gi of order) {
        const chosen = this.tryGroup(gi, n);
        if (!chosen) continue;
        chosen.forEach((c) => this.usedWords.add(c));
        this.recentGroups.push(gi);
        if (this.recentGroups.length > 12) this.recentGroups.shift();
        const g = this.index.groups[gi]!;
        return { key: g.k, hint: g.h ? `-${g.h}` : '', words: chosen.map((c) => this.index.words[c]!) };
      }
      // Pool exhausted: allow repeats again.
      this.usedWords.clear();
      this.recentGroups = [];
    }
    throw new Error(`No rhyme group has ${n} eligible words`);
  }

  get usedCount(): number {
    return this.usedWords.size;
  }
}
