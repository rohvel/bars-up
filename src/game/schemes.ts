/**
 * Difficulty -> rhyme scheme -> what each bar of the lyric lane shows.
 *
 * Beginner      AABB, every rhyme word visible.
 * Intermediate  AABB, first word of each couplet shown; second bar is a "?" slot with a sound hint.
 * Advanced      AABB, only the last word of each couplet shown, first bar blank (build into it).
 *               The target word is revealed one bar early.
 * Expert        AAAA, four bars on one sound; only bar 4's word shown, bars 1-3 are "?" slots.
 */
import type { Tier } from '../data/rhymeIndex';
import type { WordPicker } from './wordPicker';

export type Difficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert';
export const DIFFICULTIES: Difficulty[] = ['beginner', 'intermediate', 'advanced', 'expert'];

export const DIFFICULTY_INFO: Record<Difficulty, { label: string; scheme: string; blurb: string; tiers: Tier[] }> = {
  beginner: { label: 'Beginner', scheme: 'AABB', blurb: 'Every rhyme word is on screen. Just land it on the four.', tiers: ['easy'] },
  intermediate: { label: 'Intermediate', scheme: 'AABB', blurb: 'You get the first word. Find your own rhyme for the second.', tiers: ['easy', 'medium'] },
  advanced: { label: 'Advanced', scheme: 'AABB', blurb: 'Only the target word shows. Build a bar that leads into it.', tiers: ['easy', 'medium', 'hard'] },
  expert: { label: 'Expert', scheme: 'AAAA', blurb: 'Four bars, one sound. Only the last word is given.', tiers: ['easy', 'medium', 'hard'] },
};

export type SlotDisplay = 'word' | 'hidden' | 'blank';

export interface BarSlot {
  bar: number;
  letter: 'A' | 'B';
  display: SlotDisplay;
  /** The rhyme word for this bar (shown, or the answer behind a "?" slot). */
  word: string;
  hint: string;
  groupKey: string;
  /** Advanced: the word stays hidden until this bar starts (one bar before it lands). */
  revealFromBar?: number;
  /** Advanced: the blank bar points at the target word in the next bar. */
  aimAt?: string;
}

/** Builds the 4 bars of block `block` (bars 4*block .. 4*block+3). */
export function buildBlock(difficulty: Difficulty, picker: WordPicker, block: number): BarSlot[] {
  const b0 = block * 4;
  if (difficulty === 'expert') {
    const set = picker.pick(4);
    const letter: 'A' | 'B' = block % 2 === 0 ? 'A' : 'B';
    return set.words.map((word, i) => ({
      bar: b0 + i,
      letter,
      display: i === 3 ? 'word' : 'hidden',
      word,
      hint: set.hint,
      groupKey: set.key,
    }));
  }
  const slots: BarSlot[] = [];
  (['A', 'B'] as const).forEach((letter, c) => {
    const set = picker.pick(2);
    const first = b0 + c * 2;
    const [w1, w2] = set.words as [string, string];
    if (difficulty === 'beginner') {
      slots.push({ bar: first, letter, display: 'word', word: w1, hint: set.hint, groupKey: set.key });
      slots.push({ bar: first + 1, letter, display: 'word', word: w2, hint: set.hint, groupKey: set.key });
    } else if (difficulty === 'intermediate') {
      slots.push({ bar: first, letter, display: 'word', word: w1, hint: set.hint, groupKey: set.key });
      slots.push({ bar: first + 1, letter, display: 'hidden', word: w2, hint: set.hint, groupKey: set.key });
    } else {
      slots.push({ bar: first, letter, display: 'blank', word: w1, hint: set.hint, groupKey: set.key, aimAt: w2 });
      slots.push({ bar: first + 1, letter, display: 'word', word: w2, hint: set.hint, groupKey: set.key, revealFromBar: first });
    }
  });
  return slots;
}

/** True if the word in this slot should be visible when the current bar is `currentBar`. */
export function isWordVisible(slot: BarSlot, currentBar: number): boolean {
  if (slot.display !== 'word') return false;
  if (slot.revealFromBar !== undefined) return currentBar >= slot.revealFromBar;
  return true;
}

/** Words the player was shown (for the results list). */
export function shownWords(slots: BarSlot[], throughBar: number): string[] {
  return slots.filter((s) => s.bar <= throughBar && s.display === 'word').map((s) => s.word);
}
