import { missionDef } from './missions';
import type { GameOptions, SimState } from './types';

/** What the small pixel slate beside the general shows for a page. */
export type TutArt =
  | 'intro'
  | 'crawl'
  | 'listen'
  | 'fight'
  | 'spider'
  | 'none'
  | 'light'
  | 'desk'
  | 'pack'
  | 'book'
  | 'dig'
  | 'shaft'
  | 'water'
  | 'brush'
  | 'map'
  | 'pit'
  | 'loop'
  | 'team'
  | 'goal';

export interface TutPage {
  id: string;
  art: TutArt;
  /** Heading on the slate. */
  head: string;
  /** What the general says: short, plain, one breath. */
  text: string;
}

/** Characters per second the general's line types at. */
export const TUT_CPS = 46;

/**
 * The drill, built for the version you picked: hostiles and combat only when enemies are on, the
 * warning about the tunnels only when the layout is non-Euclidean, a line on teammates in co-op.
 */
export function tutorialPages(o: GameOptions, coop: boolean, objective: string): TutPage[] {
  const pages: TutPage[] = [];
  const add = (id: string, art: TutArt, head: string, text: string): void => {
    pages.push({ id, art, head, text });
  };
  add('intro', 'intro', 'DRILL', 'At ease. This is a short drill before you go down. Press Enter for the next point. Esc skips the rest.');
  add('crawl', 'crawl', 'CRAWL', 'Crawl with W A S D and look with the mouse. C goes lower, X comes back up. Hold Shift to creep. Slow is quiet.');
  if (o.enemies) {
    add('listen', 'listen', 'LISTEN', 'Hunters hear you. Crawling fast, doors and gunfire carry down the tunnel. Stop and listen. A cue means one is close.');
    add('fight', 'fight', 'FIGHT', 'V strikes. With the knife, a hit from behind is a silent takedown. R fires the pistol, but a shot carries. G shoves and stuns. Rounds are short.');
    add('spider', 'spider', 'HUNTERS', 'Patrols walk set routes. Learn them. Some men sleep in side chambers and wake on noise. Some wait under lids in spider holes. Watch the floor.');
  } else {
    add('none', 'none', 'NO HOSTILES', 'No hostiles in this area. Only traps. Wires, pits and rigged rooms can still kill you. Treat every step as live.');
  }
  if (o.layout === 'twisted') {
    add('loop', 'loop', 'WARNING', 'The tunnels here do not add up. Passages loop and join where they should not. Trust your map and your marks, not your sense of direction.');
  }
  add('light', 'light', 'LIGHT', 'F is your flashlight. The battery is short. Bulbs and flashlights found in the tunnels make the beam brighter and longer. They stack, to four bars.');
  add('desk', 'desk', 'SEARCH', 'Search desks and crates with E. Take what you find: parchment, charcoal, bulbs, canteens, tools. Look in every room.');
  add('pack', 'pack', 'PACK', 'Tab opens the pack. Q switches to CRAFT. Ladder, torch, bandage, map, brush, brace and disarm kit are made there from what you carry.');
  add('book', 'book', 'MANUAL', 'Every desk holds a field manual. Search the desks and take one. It stays in your pack. B opens it. It lists every recipe, with the parts for each.');
  add('dig', 'dig', 'SHOVEL', 'Hold E at a wall with the shovel to dig. Most walls are plain dirt. Tap a wall with E. A hollow sound means a room or a passage behind it.');
  add('shaft', 'shaft', 'UP', 'Look up and dig the ceiling for a shaft to the surface. Face a shaft or hole and press E to set a ladder, then climb. Daylight is the way out.');
  add('water', 'water', 'WATER', 'Fill a canteen or bucket at a well with E. Pour with T on hard clay. Wet clay goes dark and can be dug. Dry clay will not give.');
  add('brush', 'brush', 'SIGNS', 'Signs are caked in dirt. Hold E with the brush to clean one. The brush wears out. Craft a new one.');
  add('map', 'map', 'MAPS', 'Desk maps are part filled. Four parchment make a blank map that fills as you walk. Two maps combine in CRAFT. Hold N to read it. With charcoal, E marks your spot.');
  add('pit', 'pit', 'TRAPS', 'Off-colour leaves on the floor mean a punji pit. Crawl slow. Probe with the shovel. E clips a wire you have noticed. Space hops a pit.');
  if (coop) add('team', 'team', 'TEAM', 'You are not alone down there. Find your teammates. A man who is down can be revived: hold E beside him for three seconds.');
  add('goal', 'goal', 'MISSION', `Your objective: ${objective}. Find it, then get back to the exit. Do not hurry. That is all. Move out.`);
  return pages;
}

export interface TutState {
  phase: 'ask' | 'pages';
  /** Ask phase: 0 Yes, 1 No. */
  sel: number;
  page: number;
  pages: TutPage[];
  /** Seconds in this phase, and into the current page. */
  t: number;
  pageT: number;
}

/** Button ids on the screen, for clicks and taps. */
export const TUT_YES = 0;
export const TUT_NO = 1;
export const TUT_NEXT = 2;
export const TUT_BACK = 3;
export const TUT_SKIP = 4;

export function tutorialFor(state: SimState, coop: boolean): TutPage[] {
  const id = state.mission?.id;
  return tutorialPages(state.options, coop, id ? missionDef(id).name : 'the objective');
}

/** Characters of the current page's line shown so far. */
export function tutTyped(tut: TutState): number {
  const page = tut.pages[tut.page];
  if (!page) return 0;
  return Math.min(page.text.length, Math.floor(tut.pageT * TUT_CPS));
}

export function tutLineDone(tut: TutState): boolean {
  const page = tut.pages[tut.page];
  return !page || tutTyped(tut) >= page.text.length;
}
