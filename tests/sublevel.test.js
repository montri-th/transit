/**
 * Province → district → subdistrict on Transit (js/sublevel.js, js/station-area.js, js/app.js).
 *
 * Stations go down by their own points, lines do not. The page's own options (createSubLevel) and its own openLevel are
 * read from js/app.js and run here on the published data. tests/fixtures/subdistricts-cut.json holds two districts of the
 * outline files CityMETER · Administrative Area publishes, their rows as published: a station elsewhere has no district here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hasPoint, filterStations, summarize, provinceByCode} from '../js/model.js';
import {rankLines} from '../js/profile-model.js';
import {placeStations, buildStationModel, buildDistrictLevel, districtRank, renderStationArea} from '../js/station-area.js';
import {buildBreadcrumb} from '../js/breadcrumb.js';
import {createSubLevel, districtOfCode, provinceOfCode} from '../js/sublevel.js';
import {createCodec, serialize} from '../js/shell/url.js';
import {SUBAREA_BASE, openedBy} from '../js/shell/subareas.js';

const DISTRICTS = ['1030', '1201'];
const read = f => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const cut = read('tests/fixtures/subdistricts-cut.json'), text = readFileSync(new URL('../data/transit.json', import.meta.url), 'utf8');
const point = s => (hasPoint(s) ? [s.lng, s.lat] : null);
const names = (d, subs) => { const a = subs.store.find(d), p = provinceByCode(provinceOfCode(d)); return {district: {th: `${a.province === 'BKK' ? 'เขต' : 'อำเภอ'}${a.name}`, en: a.nameEn}, province: {th: p.th, en: p.en}}; };

/** The page's level over a fresh copy of the data: a station keeps the district it was given. */
async function world({missing = false} = {}) {
  const made = /const subs = createSubLevel\((\{[\s\S]*?\n\})\);/.exec(app)?.[1];
  assert.ok(made, 'the page makes its level in js/app.js');
  const fetchJSON = async url => { const code = url.replace(SUBAREA_BASE, '').replace('.json', ''); if (missing || !cut[code]) throw Object.assign(new Error('not found'), {status: 404}); return cut[code]; };
  const scope = {fetchJSON, buildStationModel, stationPoint: point, onOutlines() {}, partial() {}, console: {warn() {}}};
  const subs = createSubLevel(new Function(...Object.keys(scope), `return (${made});`)(...Object.values(scope))), data = JSON.parse(text);
  for (const d of DISTRICTS) { await subs.ensure(d); if (!missing) placeStations(data.stations, subs.store, provinceOfCode(d), point); }
  return {subs, data};
}

test('the subdistricts and the stations without one are the stations of the district; the districts with those without one are the province', async () => {
  const {subs, data} = await world();
  for (const status of ['current', 'operating', 'all']) for (const d of DISTRICTS) {
    const rows = filterStations(data.stations, {status}, data.lines), level = subs.open(d, rows, 'stations'), at = level.areas.map(a => level.get(a.id));
    assert.equal(level.total, rows.filter(s => s.area === d).length, `${d} ${status}: the figure the page shows`);
    assert.equal(at.reduce((n, a) => n + a.value, 0) + level.lost.value, level.total);
    for (const a of at) { if (a.state === 'zero') assert.equal(level.lost.count, 0); assert.equal(Boolean(a.fill), a.state === 'measured' || a.state === 'zero'); }
    const province = provinceOfCode(d), above = buildDistrictLevel(rows, province, subs.store.districtsOf(province));
    assert.equal(above.total, rows.filter(s => s.provinceCode === province).length, `${province}: the figure the page shows`);
    assert.equal(above.areas.reduce((n, a) => n + above.get(a.id).value, 0) + above.lost.value, above.total);
    if (above.get(d).value) assert.equal(districtRank(above, d).rank, 1);
  }
});

test('a station stands where its own point stands; one outside the province it states has no district', async () => {
  const {subs, data} = await world();
  for (const s of data.stations.filter(x => x.area)) assert.equal(provinceOfCode(s.area), s.provinceCode);
  assert.ok(data.stations.filter(s => s.area === DISTRICTS[0]).length > 5);
  assert.ok(data.stations.every(s => s.area !== DISTRICTS[0] || subs.placeOf(s).code.startsWith(DISTRICTS[0])));
});

test('an address with a subdistrict opens it; a code no outline holds opens the area above it, and so do outlines that did not arrive', async () => {
  const levels = /levels: (\[[^\]]*\]), place: (\{[^}]*\}), provinceOf: provinceOfCode/.exec(app);
  assert.ok(levels, 'the levels of the address stand in js/app.js');
  const codec = createCodec({dataset: 'transit', levels: new Function(`return ${levels[1]}`)(), place: new Function(`return ${levels[2]}`)(), provinceOf: provinceOfCode});
  const open = /\nfunction openLevel\(\) \{[\s\S]*?\n\}\n/.exec(app)?.[0], own = /\nconst openDistrict = [^\n]*\n/.exec(app)?.[0];
  assert.ok(open && own, 'openLevel and openDistrict stand in js/app.js');
  const run = (state, subs) => new Function('state', 'subs', 'districtOfCode', 'provinceOfCode', 'placeStations', 'stationPoint', `${own}${open} return openLevel;`)(state, subs, districtOfCode, provinceOfCode, placeStations, point)();
  const {subs, data} = await world(), at = panel => { const state = {data, scopeStations: data.stations, panel, fell: false, subLevel: null}; run(state, subs); return state; };
  for (const d of DISTRICTS) {
    const province = provinceOfCode(d), code = subs.open(d, data.stations, 'stations').areas[0].id;
    assert.equal(codec.decode(`?d=transit&at=${province}/S/${code}`).own.get('sub'), code);
    assert.equal(serialize(codec.encode(new URLSearchParams({sub: code}))), `d=transit&at=${province}/S/${code}`);
    let state = at({mode: 'sub', id: code});
    assert.deepEqual([state.panel, state.fell, state.subLevel.district], [{mode: 'sub', id: code}, false, d]);
    const district = subs.store.find(d), crumbs = buildBreadcrumb({provinceCode: province, area: {id: d, name: district.name, province}, sub: subs.crumb(code)});
    assert.deepEqual(crumbs.map(c => c.level), ['country', 'province', 'area', 'sub']);
    state = at({mode: 'sub', id: `${d}99`});
    assert.deepEqual([state.panel, state.fell, state.subLevel.district], [{mode: 'area', id: d}, true, d]);
    state = at({mode: 'area', id: `${d.slice(0, 2)}99`});
    assert.deepEqual([state.panel, state.fell, state.subLevel], [{mode: 'overview', id: ''}, true, null], 'an unknown district opens its province');
    assert.deepEqual(openedBy({province, kind: 'S', code: `${d}99`}, subs.store), {province, district: d, sub: ''});
  }
  const none = await world({missing: true}), state = {data: none.data, scopeStations: none.data.stations, panel: {mode: 'sub', id: `${DISTRICTS[0]}01`}, fell: false};
  run(state, none.subs);
  assert.deepEqual([state.panel, state.fell, state.subLevel], [{mode: 'overview', id: ''}, true, null]);
  assert.match(app, /^ {2}'subareas': \[/m, 'the page has words for the part that is missing');
});

test('an open area names its stations and the lines that stop there, and ends with its source, date and boundary', async () => {
  const {subs, data} = await world(), rows = filterStations(data.stations, {status: 'current'}, data.lines);
  for (const d of DISTRICTS) {
    const level = subs.open(d, rows, 'stations'), own = rows.filter(s => s.area === d), province = provinceOfCode(d), above = buildDistrictLevel(rows, province, subs.store.districtsOf(province)), n = names(d, subs);
    const lines = rankLines(own, data.lines, data.systems).rows, list = subs.listHtml(level, {names: n}), common = {summary: summarize(own, data.lines, data.complexes), lines, asOf: data.meta.asOf};
    const html = renderStationArea({...common, area: {id: d, name: subs.store.find(d).name, nameEn: '', province}, stations: own, total: above.total, rank: districtRank(above, d), subareas: list});
    assert.equal(html.split('data-action="select-station"').length - 1, own.length); assert.equal(html.split('data-action="select-line"').length - 1, lines.length);
    assert.match(html, /CityMETER Transit · ข้อมูล [^<]+ · ขอบเขต(เขต|อำเภอ): CityMETER/);
    assert.equal((html.match(/class="rank-fill" style="width:\d+%;background:#[0-9A-F]{6}"/gi) || []).length, lines.length, 'every line has a bar in its own class colour');
    assert.doesNotMatch(html, /undefined|NaN|null/);
    for (const a of level.areas) assert.equal(list.split(`data-id="${a.id}"`).length - 1, 1, a.id);
    const top = [...level.areas].sort((a, b) => level.get(b.id).value - level.get(a.id).value)[0], sub = renderStationArea({...common, area: top, stations: level.rowsOf(top.id), total: level.total, sub: subs.view(level, top.id, {names: n})});
    assert.ok(sub.includes(`<h2>${subs.word(level)}${top.name}</h2>`) && sub.includes(`data-action="select-area" data-id="${d}"`));
    assert.doesNotMatch(sub, /undefined|NaN|null/);
  }
});
