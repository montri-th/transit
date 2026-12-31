/**
 * citymeter-shell · how many times, never what (0.12.0, at the owner's request).
 *
 * The parts of the page say `tally('find')` when a reader finds something by typing, `tally('keep')` when a place is kept,
 * and so on: a number goes up in this page's memory and nothing else is noted. js/shell/count.js sends the numbers when the
 * page is left; the site's Worker reads the line back with `readLine`, which takes nothing but the words and whole numbers
 * listed here. Pure: no page, no storage, no network.
 *
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
export const COUNT_PATH = '/_count';
/** What is counted, in the order the numbers are kept: a thing opened, found by typing, shared, a link sent, kept, compared, a next step taken, on to CityMETER, to the team. */
export const ACTIONS = Object.freeze(['open', 'find', 'share', 'send', 'keep', 'compare', 'next', 'more', 'team']);
/** The only words a line may hold besides the page's own name. */
export const WORDS = Object.freeze({lang: Object.freeze(['th', 'en']), screen: Object.freeze(['phone', 'wide']), from: Object.freeze(['inside', 'link', 'outside']), came: Object.freeze(['first', 'again', 'often'])});
export const MOST = 999, STAY_MOST = 3600, LINE_MOST = 400;

let counts = {};
/** One more of an action; anything else is not counted. */
export function tally(action) { if (ACTIONS.includes(action)) counts[action] = Math.min(MOST, (counts[action] || 0) + 1); }
/** The numbers since the last time, and back to nothing. */
export function takeCounts() { const had = counts; counts = {}; return had; }

const whole = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;
/** One line to send: the page, four words, whether this is the first line of the view, the seconds it was on screen (in fives) and the counts. */
export function lineOf({page, lang = 'th', screen = 'wide', from = 'outside', came = 'first', view = true, stay = 0, counts: had = {}}) {
  return JSON.stringify([1, page, lang, screen, from, came, view ? 1 : 0, Math.min(STAY_MOST, Math.max(0, Math.round((Number(stay) || 0) / 5) * 5)), ...ACTIONS.map(a => Math.min(MOST, had[a] || 0))]);
}
/** A line read back: {page, lang, screen, from, came, view, stay, counts}, or null for anything that is not one. `pages`: the pages there are. */
export function readLine(text, pages) {
  if (typeof text !== 'string' || text.length > LINE_MOST) return null;
  let v; try { v = JSON.parse(text); } catch { return null; }
  if (!Array.isArray(v) || v.length !== 8 + ACTIONS.length || v[0] !== 1) return null;
  const [, page, lang, screen, from, came, view, stay, ...n] = v;
  if (!pages.includes(page) || !WORDS.lang.includes(lang) || !WORDS.screen.includes(screen) || !WORDS.from.includes(from) || !WORDS.came.includes(came)) return null;
  if (!whole(view, 1) || !whole(stay, STAY_MOST) || !n.every(x => whole(x, MOST))) return null;
  return {page, lang, screen, from, came, view, stay, counts: Object.fromEntries(ACTIONS.map((a, i) => [a, n[i]]))};
}
