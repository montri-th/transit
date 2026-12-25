/**
 * citymeter-shell · is a source still in its round? (0.9.0) Reads the page's `data/freshness.json` (citymeter-freshness/1): one row per
 * source with its publishing cycle and the newest period the page's data holds. The state is worked out from today's date, never stored.
 *
 *   const fresh = await loadFreshness(fetchJSON);        // null when the page has no such file: nothing changes
 *   fresh?.mount(view);                                  // one line at the end of the provenance block, only when a source is late
 *   fresh?.usable('fda-licences')                        // false once a source is two rounds late: no conclusion, no ranking from it
 *
 * fresh    inside its round: the page shows the date of the data as usual, nothing more
 * late     the round has passed: the number stays, with “รอข้อมูลรอบใหม่ · ล่าสุด <period>”
 * late2    twice that: the same words, and `usable` is false
 * unknown  the source says no round (or is published when something happens): never called late
 *
 * A late number is never hidden and never restated as new; a date is never guessed.
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {LANG} from './i18n.js';
import {periodLabel, dateLabel} from './trend.js';

export const FRESHNESS_SCHEMA = 'citymeter-freshness/1', FRESHNESS_FILE = 'data/freshness.json';
/** Days after the newest period before a source counts as late, by its cycle; null: no count. A source may carry its own number. */
export const LATE_AFTER = Object.freeze({daily: 3, monthly: 75, quarterly: 200, yearly: 550, round: 365, event: null, unknown: null});
const DAY = 86400000, esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const PERIOD = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

/** The last day of a period (`yyyy`, `yyyy-mm`, `yyyy-mm-dd`) as days since 1970, or null. */
export function periodEnd(period) {
  const m = PERIOD.exec(String(period ?? ''));
  if (!m) return null;
  const y = +m[1], mo = m[2] ? +m[2] : 12, t = m[3] ? Date.UTC(y, mo - 1, +m[3]) : Date.UTC(y, mo, 0);
  return mo >= 1 && mo <= 12 ? t / DAY : null;
}
const dayOf = today => Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / DAY;

export const validFreshness = doc => doc?.schema === FRESHNESS_SCHEMA && Array.isArray(doc.sources) && doc.sources.length > 0
  && doc.sources.every(s => s && s.id && s.th && s.en && Object.hasOwn(LATE_AFTER, s.cycle) && (s.newest === null || periodEnd(s.newest) !== null) && (s.readOn === null || periodEnd(s.readOn) !== null));

/** {state, days, limit, basis, period}: counted from the newest period; a survey round of the team without one, from the day it was read. */
export function stateOf(source, today = new Date()) {
  const limit = source.lateAfterDays === undefined ? LATE_AFTER[source.cycle] : source.lateAfterDays;
  const basis = source.newest || source.cycle !== 'round' ? 'newest' : 'readOn', period = source[basis] ?? null, end = periodEnd(period);
  if (!Number.isFinite(limit) || end === null) return {state: 'unknown', days: null, limit: limit ?? null, basis, period};
  const days = Math.max(0, Math.round(dayOf(today) - end));
  return {state: days > 2 * limit ? 'late2' : days > limit ? 'late' : 'fresh', days, limit, basis, period};
}

const label = (period, lang) => (/^\d{4}-\d{2}-\d{2}$/.test(period) ? dateLabel(period, lang) : periodLabel(period, lang));
/** What the page writes beside the date of a source: '' while it is in its round. */
export function wordsOf(source, today = new Date(), {lang = LANG} = {}) {
  const s = stateOf(source, today), en = lang === 'en';
  if (s.state === 'fresh') return '';
  if (s.state === 'unknown') return en ? 'the source states no round' : 'ไม่ทราบรอบของแหล่ง';
  return en ? `waiting for the next round · latest ${label(s.period, lang)}` : `รอข้อมูลรอบใหม่ · ล่าสุด ${label(s.period, lang)}`;
}

/** The reader of one page's file. */
export function createFreshness(doc) {
  if (!validFreshness(doc)) return null;
  const byId = new Map(doc.sources.map(s => [s.id, s]));
  const late = (today = new Date(), uses = null) => doc.sources.filter(s => stateOf(s, today).state.startsWith('late') && (!uses || !s.uses || s.uses.some(u => uses.includes(u))));
  function html({lang = LANG, today = new Date(), uses = null} = {}) {
    const rows = late(today, uses), en = lang === 'en';
    if (!rows.length) return '';
    return `<p class="fresh-line" data-freshness>${rows.map(s => `<span class="fresh-chip" data-state="${stateOf(s, today).state}"><b>${esc(en ? s.en : s.th)}</b> ${esc(wordsOf(s, today, {lang}))}</span>`).join('')}</p>`;
  }
  /** Puts the line at the end of the provenance block (`.panel-foot`), else at the end of the view; replaces its own earlier line. */
  function mount(view, options) {
    if (!view?.querySelector) return false;
    view.querySelector('[data-freshness]')?.remove();
    const line = html(options);
    if (!line) return false;
    (view.querySelector('.panel-foot') || view).insertAdjacentHTML('beforeend', line);
    return true;
  }
  return {doc, source: id => byId.get(id) || null, stateOf: (id, today) => (byId.has(id) ? stateOf(byId.get(id), today) : null),
    /** A number of this source may stand in a conclusion or a ranking. A source the file does not name is not judged. */
    usable: (id, today) => !byId.has(id) || stateOf(byId.get(id), today).state !== 'late2', late, html, mount};
}

/** The page's own file through the page's own loader; null when it is absent or of another shape (the page reads as before). */
export async function loadFreshness(fetchJSON, file = FRESHNESS_FILE) {
  try { return createFreshness(await fetchJSON(file)); } catch { return null; }
}
