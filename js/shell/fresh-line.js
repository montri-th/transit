/**
 * citymeter-shell · the freshness line (0.10.0): how fresh the sources of a page are, written where the reader needs it.
 * data/freshness.json names the sources, js/shell/freshness.js judges them, this module follows the panel and writes the words.
 *
 *   const freshness = pageFreshness();          // once, after the imports of js/app.js: it follows the panel by itself
 *   freshness.usable('area-people')             // false once that source is two rounds late
 *   freshness.cards(doc)                        // the evidence cards without those of a source two rounds late
 *   freshness.figures(doc)                      // the province figures: such a figure keeps its value and loses its rank
 *
 * fresh    nothing more than the date the page shows anyway
 * late     “รอข้อมูลรอบใหม่ · ล่าสุด <period>” under the provenance line, when the view shows a part the source feeds; the number stays
 * late2    the same words, and no conclusion from the source: the answer line and the ranking give way to them, a trend keeps its
 *          chart and figures and names no direction, an evidence card is not drawn
 * unknown  “ไม่ทราบรอบของแหล่ง” under the provenance line
 *
 * A series that another demo publishes (`of`) takes its dates from that demo's file, so it is late here on the day it is late there.
 * Without the file, or without an answer, the page reads as before.
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {FRESHNESS_FILE, createFreshness, stateOf, wordsOf} from './freshness.js';
import {directionLabel} from './trend.js';
import {LANG} from './i18n.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
/** Parts every view of a page rests on; `place` is the view of one place (a head without an answer line). */
const ALWAYS = new Set(['count', 'map', 'answer', 'ranking']);
const RANKINGS = '.rank-list, .chart-bars', ANSWER_KEEPS = '.eyebrow, .aha-top, .aha-actions', PRESSED = 'pressed:';

/** The CSS selector of a part named in `uses`: an id, a class or a trend measure · `rule:x` an evidence card · `pressed:x` a choice that is on · `pf:x` a figure of the province block · `name=x` an attribute (`x*`: begins with x). (`hs:x`, a series the evidence cards name, has no place of its own.) */
export function selectorOf(part) {
  const m = /^(?:(rule|pressed|pf):|([a-z-]+)=)?([A-Za-z][\w-]*)(\*)?$/.exec(part);
  if (!m) return '';
  const [, kind, name, word, open] = m;
  if (kind === 'rule') return `[data-rule="${word}"]`;
  if (kind === 'pf') return '.pf-block';
  if (kind) return ['id', 'value', 'place-view'].map(k => `[aria-pressed="true"][data-${k}="${word}"]`).join(', ');
  return name ? `[data-${name}${open ? '^' : ''}="${word}"]` : `#${word}, .${word}, [data-measure="${word}"]`;
}

/** The trend sentence without its word of direction; what was measured, the parent and the notes stay. */
export function withoutDirection(text, lang = LANG) {
  const words = ['up', 'down', 'flat'].map(state => directionLabel({state}, lang)).join('|');
  return text.replace(new RegExp(` · (?:${words})(?=[ :]).*?(?= · (?:มีตัวเลขเบื้องต้น|เทียบ \\d|\\d+ (?:preliminary|months measured))|$)`), '');
}

/** Is a part of `uses` in this view? */
export function shows(view, part) {
  if (ALWAYS.has(part)) return true;
  if (part === 'place') return Boolean(view.querySelector('.detail-head') && !view.querySelector('.aha'));
  const at = selectorOf(part);
  return Boolean(at && view.querySelector(at));
}

const load = async file => {
  const r = await fetch(file, {cache: 'no-cache', signal: AbortSignal.timeout(20000)});
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  return r.json();
};
/** The page's file, with the dates of every lent series read from the demo that publishes it; one that cannot be read stays without a date. */
export async function readFreshness(fetchJSON = load) {
  try {
    const doc = await fetchJSON(FRESHNESS_FILE), lenders = [...new Set(doc.sources.flatMap(s => (s.of ? [s.of.demo] : [])))];
    const files = Object.fromEntries(await Promise.all(lenders.map(async demo => [demo, await fetchJSON(`/${demo}/${FRESHNESS_FILE}`).then(d => d.sources || [], () => [])])));
    return createFreshness({...doc, sources: doc.sources.map(s => {
      const theirs = s.of && files[s.of.demo].find(x => x.id === s.of.source);
      return theirs ? {...s, cycle: theirs.cycle, newest: theirs.newest, readOn: theirs.readOn, lateAfterDays: theirs.lateAfterDays} : s;
    })});
  } catch { return null; }
}

/** `panel`, `card`, `chart`: the ids of the panel, of the answer card on the map and of the ranking chart. `today` is for tests. */
export function pageFreshness({fetchJSON = load, panel = 'panel-view', card = 'map-aha', chart = 'chart', lang = LANG, today = () => new Date()} = {}) {
  const at = id => document.getElementById(id), en = lang === 'en', name = s => esc(en ? s.en : s.th), state = s => stateOf(s, today()).state;
  const pressed = (root, s) => Boolean(s.concludes?.some(p => p.startsWith(PRESSED) && shows(root, p)));
  let reader = null;
  const barred = () => (reader ? reader.doc.sources.filter(s => state(s) === 'late2') : []);
  const chip = s => `<span class="fresh-chip" data-state="${state(s)}"><b>${name(s)}</b> ${esc(wordsOf(s, today(), {lang}))}</span>`;
  const held = list => `<div class="fresh-line" data-freshness="held"><span>${en ? 'No conclusion is drawn from data this late.' : 'ยังไม่สรุปจากข้อมูลที่ล่าช้าขนาดนี้'}</span>${list.map(chip).join('')}</div>`;

  /** A trend keeps its chart and its figures and says no direction: the badge goes, and the word (“เพิ่มขึ้น · ต่อเนื่อง: …”) out of the sentence. */
  function quiet(block) {
    for (const badge of block.querySelectorAll('.trend-badge, .trend-part-badges')) badge.remove();
    for (const p of block.querySelectorAll('.trend-summary')) { const cut = withoutDirection(p.textContent, lang); if (cut !== p.textContent) p.textContent = cut; }
  }
  /** What rests on a source two rounds late gives way to the words; `on` = the late sources a pressed choice stands for: that choice governs the rankings, and the answer line when it stands in it. → true when the answer line gave way. */
  function hold(view, late, on) {
    const of = (part, more) => [...new Set([...late.filter(s => s.uses?.includes(part)), ...more])], ranking = of('ranking', on);
    const answer = of('answer', on.filter(s => [...view.querySelectorAll('.aha')].some(el => pressed(el, s))));
    if (answer.length) for (const el of view.querySelectorAll('.aha')) if (!el.querySelector('[data-freshness]')) {
      for (const child of [...el.children]) if (!child.matches(ANSWER_KEEPS) && !child.querySelector('[aria-pressed]')) child.remove();      // a choice of another source stays
      if (el.hasAttribute('aria-labelledby')) { el.removeAttribute('aria-labelledby'); el.setAttribute('aria-label', en ? 'Finding' : 'ข้อค้นพบ'); }
      const actions = el.querySelector(':scope > .aha-actions');
      (actions || el).insertAdjacentHTML(actions ? 'beforebegin' : 'beforeend', held(answer));
    }
    if (ranking.length) for (const el of view.querySelectorAll(RANKINGS)) el.outerHTML = held(ranking);
    for (const s of late) {
      for (const part of s.uses || []) if (!ALWAYS.has(part) && selectorOf(part)) for (const el of view.querySelectorAll(selectorOf(part))) quiet(el.closest('.trend') || el);
      for (const part of s.concludes || []) if (!part.startsWith(PRESSED)) for (const el of view.querySelectorAll(selectorOf(part))) el.remove();
    }
    return answer.length > 0;
  }

  /** One line under the view's provenance: what waits for its next round, then what states no round. */
  function line(view) {
    const inView = s => s.uses?.some(part => shows(view, part)), late = reader.doc.sources.filter(s => state(s).startsWith('late') && inView(s)), silent = reader.doc.sources.filter(s => s.cycle === 'unknown' && inView(s));
    late.sort((a, b) => stateOf(b, today()).days / b.lateAfterDays - stateOf(a, today()).days / a.lateAfterDays);      // the longest wait, in rounds, first
    const more = late.splice(3), html = late.map(chip).join('') + (more.length ? `<details data-freshness="more"><summary style="min-block-size:24px;cursor:pointer">${en ? `${more.length} more waiting for the next round` : `อีก ${more.length} แหล่งที่รอข้อมูลรอบใหม่`}</summary><div class="fresh-line">${more.map(chip).join('')}</div></details>` : '') + (silent.length ? `<span>${esc(wordsOf(silent[0], today(), {lang}).replace(/^./, c => c.toUpperCase()))}: ${silent.map(name).join(' / ')}</span>` : '');
    const foot = [...view.querySelectorAll('.panel-foot, .provenance')].filter(el => !el.closest('.mk-host') && !/-source\b/.test(el.className)).at(-1) || [...view.children].filter(el => !el.matches('[data-freshness]')).at(-1), old = view.querySelector('[data-freshness="line"]');
    if (old && old.textOf === html && old.previousElementSibling === foot) return;
    old?.remove();
    if (!html || !foot) return;
    foot.insertAdjacentHTML('afterend', `<div class="fresh-line" data-freshness="line">${html}</div>`);
    foot.nextElementSibling.textOf = html;
  }

  const eye = typeof MutationObserver === 'function' ? new MutationObserver(write) : null;
  function write() {
    const view = at(panel), map = at(card), bars = at(chart);
    if (!reader || !view) return;
    const late = barred(), on = late.filter(s => pressed(view, s));
    if (late.length) {
      const silenced = hold(view, late, on);
      if (bars && !view.contains(bars)) hold(bars, late, on);
      if (map && silenced) map.hidden = true;
    }
    line(view);
    eye?.takeRecords();                                      // what was written here is no news
  }
  const ready = readFreshness(fetchJSON).then(r => {
    reader = r;
    write();
    if (r) for (const id of [panel, card, chart]) if (at(id)) eye?.observe(at(id), {childList: true, subtree: true});
    return r;
  });
  /** `kind:` names among the parts of the sources that are two rounds late now. */
  const out = kind => new Set(barred().flatMap(s => s.uses || []).filter(p => p.startsWith(kind)).map(p => p.slice(kind.length)));
  const live = (doc, key, get) => Object.defineProperty({...doc}, key, {enumerable: true, get});      // read when it is drawn, so the file may arrive later
  return {ready, usable: id => !reader || reader.usable(id, today()),
    cards(doc) {
      const places = new Proxy(doc.places || {}, {get: (all, id) => { const list = Reflect.get(all, id), series = out('hs:'); return Array.isArray(list) && series.size ? list.filter(card => !card.some(x => typeof x === 'string' && x.startsWith('hs:') && series.has(x.slice(3)))) : list; }});
      return live({...doc, places}, 'rules', () => { const rules = out('rule:'); return doc.rules.filter(r => !rules.has(r.id)); });
    },
    figures: doc => live(doc, 'provinces', () => {
      const late = out('pf:');
      return late.size ? Object.fromEntries(Object.entries(doc.provinces).map(([code, p]) => [code, Object.fromEntries(Object.entries(p).map(([id, v]) => [id, late.has(id) && Array.isArray(v) ? [v[0]] : v]))])) : doc.provinces;
    })};
}
