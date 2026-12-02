import type { BeatDef, CategoryId } from './dsl';
import { boomBap } from './boomBap';
import { trap } from './trap';
import { drill } from './drill';
import { lofi } from './lofi';
import { westCoast } from './westCoast';
import { jazzRap } from './jazzRap';
import { grime } from './grime';
import { oldSchool } from './oldSchool';
import { phonk } from './phonk';
import { soul } from './soul';

/** 100 original synthesized beats: 10 categories x 10. */
export const BEATS: BeatDef[] = [...boomBap, ...trap, ...drill, ...lofi, ...westCoast, ...jazzRap, ...grime, ...oldSchool, ...phonk, ...soul];

const byId = new Map(BEATS.map((b) => [b.id, b] as const));
export const beatById = (id: string): BeatDef | undefined => byId.get(id);
export const beatsInCategory = (cat: CategoryId): BeatDef[] => BEATS.filter((b) => b.category === cat);
