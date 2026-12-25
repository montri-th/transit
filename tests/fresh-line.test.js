/**
 * How fresh the sources of this page are: data/freshness.json, and the words js/shell/fresh-line.js puts under the provenance line.
 * The same test in every demo of the family. The days are invented; the file is the demo's own.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {validFreshness, createFreshness, stateOf, wordsOf, periodEnd, LATE_AFTER} from '../js/shell/freshness.js';
import {summaryText, directionLabel} from '../js/shell/trend.js';
import {selectorOf, shows, withoutDirection, readFreshness, pageFreshness} from '../js/shell/fresh-line.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const PAGES = ['', 'industrialestate/'].filter(p => existsSync(new URL(`../${p}data/freshness.json`, import.meta.url)));
const day = s => new Date(`${s}T12:00:00`);
const plus = (period, days) => new Date((periodEnd(period) + days) * 86400000 + 43200000);
const STANDING = ['count', 'map', 'answer', 'ranking', 'place'];

test('every source names its rhythm, the part of the page it feeds and where its dates were read', () => {
  assert.ok(PAGES.length);
  for (const page of PAGES) {
    const doc = JSON.parse(read(`${page}data/freshness.json`)), ids = doc.sources.map(s => s.id);
    assert.ok(validFreshness(doc) && createFreshness(doc), `${page}data/freshness.json`);
    assert.equal(new Set(ids).size, ids.length);
    for (const s of doc.sources) {
      assert.ok(s.th && s.en && /^[ABC]$/.test(s.lane) && Array.isArray(s.uses), s.id);
      assert.ok(s.lateAfterDays === LATE_AFTER[s.cycle] || s.why, `${s.id}: its own number of days needs a reason`);
      for (const key of ['newest', 'readOn']) assert.ok(s[key] === null || (periodEnd(s[key]) !== null && s.from[key]), `${s.id}: ${key}`);
      for (const part of [...s.uses, ...(s.concludes || [])]) assert.ok(STANDING.includes(part) || part.startsWith('hs:') || selectorOf(part), `${s.id}: ${part}`);
      if (s.of) assert.ok(s.newest === null && s.readOn === null, `${s.id}: the demo that publishes it holds its dates`);
    }
  }
});

test('the page carries the line once, with its look and one cache tag', () => {
  for (const page of PAGES) {
    const html = read(`${page}index.html`), app = read(`${page}js/app.js`), tag = /market\.css\?v=(\d{8}-r\d+)/.exec(html)[1];
    assert.equal(app.split('pageFreshness();').length, 2);
    assert.equal(html.split('href="market.css').length, 2, 'market.css is linked once');
    const map = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(html)[1]).imports;
    for (const m of ['./js/shell/fresh-line.js', './js/shell/freshness.js', './js/shell/trend.js']) assert.equal(map[m], `${m}?v=${tag}`);
  }
});

test('a source is late after its round and closed to conclusions after two', () => {
  const s = {id: 'a', th: 'ก', en: 'A', cycle: 'monthly', newest: '2026-05', readOn: null, uses: ['count']};
  assert.equal(stateOf(s, plus('2026-05', 75)).state, 'fresh');
  assert.equal(stateOf(s, plus('2026-05', 76)).state, 'late');
  assert.equal(stateOf(s, plus('2026-05', 151)).state, 'late2');
  assert.match(wordsOf(s, plus('2026-05', 76), {lang: 'th'}), /^รอข้อมูลรอบใหม่ · ล่าสุด พ\.ค\. 2569$/);
  assert.equal(wordsOf(s, plus('2026-05', 10), {lang: 'th'}), '');
});

test('a part of a view is found by its id, class, measure, card or choice', () => {
  assert.equal(selectorOf('rule:flood-seen'), '[data-rule="flood-seen"]');
  assert.equal(selectorOf('metric=bts_*'), '[data-metric^="bts_"]');
  assert.match(selectorOf('visitors'), /\[data-measure="visitors"\]/);
  assert.match(selectorOf('pressed:doh'), /^\[aria-pressed="true"\]\[data-id="doh"\]/);
  assert.equal(selectorOf('x"]'), '');
  const view = has => ({querySelector: q => (has.some(h => q.includes(h)) ? {} : null)});
  assert.ok(shows(view([]), 'count'));
  assert.ok(shows(view(['.detail-head']), 'place') && !shows(view(['.detail-head', '.aha']), 'place'));
  assert.ok(shows(view(['"visitors"']), 'visitors') && !shows(view([]), 'visitors'));
});

test('a trend two rounds late keeps its figures and names no direction', () => {
  const doc = (grain, points) => ({measure: {id: 'm', th: 'ผู้เยี่ยมเยือน', en: 'Visitors', unit: 'คน', unitEn: 'people', kind: 'S2'}, time: {mode: grain === 'year' ? 'YEAR' : 'MONTH', grain, start: points[0][0], end: points.at(-1)[0]},
    segments: [{id: 's', from: points[0][0], to: points.at(-1)[0], definition: 'x'}], areas: {TH: points}, parents: {}, direction: {rule: grain === 'year' ? 'yearly-first-last' : 'monthly-12v12', flatPct: 3}});
  const years = doc('year', [2020, 2021, 2022, 2023].map((y, i) => [String(y), 100 + 10 * i, 'measured']));
  const months = doc('month', Array.from({length: 24}, (_, i) => [`${2024 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`, 300 - 5 * i, 'measured']));
  for (const lang of ['th', 'en']) for (const d of [years, months]) {
    const said = summaryText(d, 'TH', {lang, nameOf: () => 'X'}), quiet = withoutDirection(said, lang), words = ['up', 'down', 'flat'].map(state => directionLabel({state}, lang));
    assert.ok(words.some(w => said.includes(` · ${w}`)), said);
    assert.ok(!words.some(w => quiet.includes(` · ${w}`)) && quiet.length > 30 && said.startsWith(quiet), quiet);
  }
  assert.equal(withoutDirection('ก: 5 คน (+1%) · ทั้งประเทศช่วงเดียวกัน +2% · ลดลง · ต่อเนื่อง: ลดลง 9 ใน 10 ปี · มีตัวเลขเบื้องต้น 2 ปี', 'th'), 'ก: 5 คน (+1%) · ทั้งประเทศช่วงเดียวกัน +2% · มีตัวเลขเบื้องต้น 2 ปี');
});

test('a lent series is as old here as in the demo that publishes it, and two rounds late it carries no conclusion', async () => {
  const lent = {id: 'people', th: 'คน', en: 'People', cycle: 'monthly', newest: null, readOn: null, lateAfterDays: 75, lane: 'A', uses: ['population', 'rule:inc-up', 'hs:riders', 'pf:old'], of: {demo: 'administrativearea', source: 'civil-register'}};
  const own = {id: 'shops', th: 'ร้าน', en: 'Shops', cycle: 'round', newest: '2026-10-22', readOn: null, lateAfterDays: 365, lane: 'B', uses: ['count']};
  const files = {'data/freshness.json': {schema: 'citymeter-freshness/1', demo: 'x', builtOn: '2026-12-25', sources: [own, lent]},
    '/administrativearea/data/freshness.json': {sources: [{...lent, id: 'civil-register', newest: '2026-05', of: undefined}]}};
  const fetchJSON = async f => { if (!files[f]) throw new Error(f); return structuredClone(files[f]); };
  const reader = await readFreshness(fetchJSON);
  assert.equal(reader.source('people').newest, '2026-05');
  assert.equal(reader.usable('people', day('2026-12-25')), false);
  assert.equal(reader.usable('shops', day('2026-12-25')), true);
  globalThis.document ||= {getElementById: () => null};
  const page = pageFreshness({fetchJSON, today: () => day('2026-12-25')}), doc = page.cards({rules: [{id: 'inc-up'}, {id: 'zone'}], places: {A: [['hist-up', 'hs:riders', 5], ['hist-up', 'hs:students', 5], ['zone', 1]]}});
  const figures = page.figures({schema: 's', provinces: {BKK: {pop: [5, 90, 1, 77, 1], old: [7, 80, 2, 77, 1], none: 'outside'}}});
  await page.ready;
  assert.deepEqual(doc.rules.map(r => r.id), ['zone']);
  assert.deepEqual(doc.places.A.map(c => c[1]), ['hs:students', 1]);
  assert.deepEqual(figures.provinces, {BKK: {pop: [5, 90, 1, 77, 1], old: [7], none: 'outside'}});       // the value stays, the rank goes
  assert.equal(page.usable('people'), false);
  delete files['/administrativearea/data/freshness.json'];                                        // the lender cannot be read: nothing is said
  assert.equal((await readFreshness(fetchJSON)).stateOf('people', day('2030-01-01')).state, 'unknown');
  delete files['data/freshness.json'];
  assert.equal(await readFreshness(fetchJSON), null);
});
