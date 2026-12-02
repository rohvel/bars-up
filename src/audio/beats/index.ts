import type { BeatDef, CategoryId } from './dsl';
import { boomBap } from './boomBap';

export const BEATS: BeatDef[] = [...boomBap];

const byId = new Map(BEATS.map((b) => [b.id, b] as const));
export const beatById = (id: string): BeatDef | undefined => byId.get(id);
export const beatsInCategory = (cat: CategoryId): BeatDef[] => BEATS.filter((b) => b.category === cat);
