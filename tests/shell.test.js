/**
 * citymeter-shell — the shared code of the CityMETER demos (js/shell/): navigation (0.1.0), the map modules (0.2.0),
 * the header (0.3.0), the subdistrict, local-unit and locale levels (0.4.0, 0.4.1), a zone a dataset defines itself
 * (0.4.2), networks (0.4.3), the page language (0.5.0, words in context 0.5.1, cut titles 0.5.2, Pharmacy and Restaurants in English 0.5.3), a demo kept inside another repository (0.5.4: Industrial Estate) and time (0.7.0: the period on view `t` in the address, the trend panel js/shell/trend.js with trend.css; 0.7.2: a stock read by its 12-month averages, a break's definition in English, bars inside their slots; 0.7.3: a vertical axis of round values on hairlines and each period's values on a pointer, a tap or the arrow keys). This file is the same in every repository that carries the shell: the files must match
 * js/shell/manifest.json byte for byte (and so must the files it lists under `shared`), and the navigation modules
 * must keep the contract of demo-platform-review §5.2–5.3 (address grammar, history, breadcrumb, tab title). The map
 * modules keep their own tests in each repository (tests/camera.test.js, tests/terrain.test.js …); the launch card
 * and the picker are walked in a browser before each release.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {parseAt, formatAt, clampAt, districtOf, productionHref} from '../js/shell/area-path.js';
import {splitRef, joinRef, serialize, createCodec, createNavigator, setBeside, LEVEL_KEYS, SHARED_KEYS, BESIDE_KEYS, parseTime, formatTime} from '../js/shell/url.js';
import {buildBreadcrumb, renderBreadcrumb, breadcrumbText, deepestHref} from '../js/shell/breadcrumb.js';
import {pageTitle, setTitleOver, TITLE_MAX} from '../js/shell/title.js';
import {terrainChips} from '../js/shell/terrain.js';
import {DEMOS, GROUPS, demoUrl, demoPath, hubUrl} from '../js/shell/datasets.js';
import {demoHref, currentDemo, pickerList, placeLevel, hubHref, languageLink, updateLanguageLink, PHONE_QUERY} from '../js/shell/header.js';
import {NAV_ICON_CONTRACT, CONTROL_GLYPHS, CONTROL_ICON_CONTRACT, keepScore, planToolbar, PHONE_QUERY as TOOLBAR_PHONE_QUERY} from '../js/shell/navigation.js';
import {installVenueCampus, installSiteCampus, CAMPUS_LAYER, sitesFrom, siteInRing, campusRow, CAMPUS_MIN_ZOOM, SITE_MAX_M, installPlaceBuildings, buildingWords, PLACE_LAYER, PLACE_GROUND_LAYER, tileBox, shapeParts} from '../js/shell/venue-campus.js';
import {lonLatToTile, lonLatToTileUnits} from '../js/shell/mvt.js';
import {inTime, CM_WAIT_MS, CM_GIVE_UP_MS} from '../js/shell/building-units.js';
import {createSubareaStore, decodeProvince, assignSubareas, openedBy, outerEdge, areaBounds, areaPoints, areaName, areaText, densityText, densityPer, shareText, boundaryText, levelWord, subareaNames,
  subareaListHtml, subareaHead, placeChips, installSubareaLayers, SUBAREA_LAYERS, DOPA, provinceOfCode} from '../js/shell/subareas.js';
import {clean, key0, key1, key2, otherLayout, editDistance, allowedEdits, leadOf, createIndex, classOf, nameHolding, STEP, needle, has} from '../js/shell/fuzzy.js';
import {WORDS, rowNames, planRows, filtersToLift, filtersAgainst, rowsAfterWay, hopper} from '../js/shell/search.js';
import {SITE as LINK_SITE, LINK_KINDS, slugOf, subjectOf, permalink, picturePath, toQuery} from '../js/shell/links.js';
import {parcelOf, pictureSite} from '../js/shell/share.js';
import {openParts, allParts, mergePart, refill, startAgain, PARTS_VERSION, EXACT_ZOOM} from '../js/shell/parts.js';
import {addressFor, areaEntries, areaNote, askedNote, noteInEnglish} from '../js/shell/finder.js';
import {createStore, itemOf, momentOf, offersCompare, comparable, rankRows, sayDifference, inLanguage, compareLink, readCompare, MAX_KEPT} from '../js/shell/keep.js';
import {decodeHomes, peopleWithin, roundPeople, HOMES_SCHEMA} from '../js/shell/residents.js';
import {nearestFirst, LIT_LAYER} from '../js/shell/lit-places.js';
import {figure, among, ruler} from '../js/shell/brief.js';
import {createZones, ZONED, ZONES_SCHEMA, ZONE_ID, zoneOpen, watchZone, zonesPath, decodeZones, ringOf, zoneAt, zoneOf, inArea, readZone, sayEdge, sayGathering, unitOf, readWhy, readAsked, sayRule, zoneRoom, inOpenZone} from '../js/shell/zones.js';
import {twoPointBearing} from '../js/shell/camera.js';
import {CLUSTERED, CLUSTERS_SCHEMA, clustersPath, decodeClusters, reaching, readCluster, sayCluster, sayChange} from '../js/shell/clusters.js';
import {COUNT_PATH, ACTIONS, WORDS as COUNT_WORDS, tally, takeCounts, lineOf, readLine} from '../js/shell/tally.js';
import {OFF_KEY, silence, reachedBy, cameWord, countWords, installCount} from '../js/shell/count.js';
import {pageLanguage, languageHref, translate, translateIn, translateAttributes, registerDictionary, registerNames, keepThai, englishDate, cutName, nameAndPlace, LANG} from '../js/shell/i18n.js';
import {standsIn, standsWords, standsHTML, standsCard, companyHead} from '../js/shell/subject.js';
import {direction, directionLabel, countsText, reasonText, summaryText, badgeHtml, chipsOf, chipsHtml, tableHtml, chartHtml, panelHtml, sourceHtml, seriesOf,
  windowOf, cellText, pctText, compactText, periodLabel, dateLabel, shiftPeriod, TREND_SCHEMA, niceTicks, tickLabels, wireTrendTips, unitFor, readings, partsOf, trendFromPack, TREND_PACK_SCHEMA} from '../js/shell/trend.js';

const SHELL = new URL('../js/shell/', import.meta.url);
const sha256 = buf => createHash('sha256').update(buf).digest('hex');

test('the shell files match their manifest byte for byte, and the manifest lists every shell module', () => {
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', SHELL), 'utf8'));
  assert.equal(manifest.name, 'citymeter-shell');
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  const modules = readdirSync(SHELL).filter(f => f.endsWith('.js')).map(f => `js/shell/${f}`).sort();
  assert.deepEqual(Object.keys(manifest.files).sort(), modules);
  for (const [path, hash] of Object.entries({...manifest.files, ...(manifest.shared || {})})) {
    assert.equal(sha256(readFileSync(new URL(`../${path}`, import.meta.url))), hash, `${path} differs from citymeter-shell ${manifest.version}`);
  }
});

test('area paths are the production path after /v3/citymeter/, letter for letter', () => {
  assert.deepEqual(parseAt('BKK'), {province: 'BKK', kind: 'P', code: ''});
  assert.deepEqual(parseAt('BKK/D/1039'), {province: 'BKK', kind: 'D', code: '1039'});
  assert.deepEqual(parseAt('BKK/S/103902'), {province: 'BKK', kind: 'S', code: '103902'});
  assert.deepEqual(parseAt('CBI/M/03200701'), {province: 'CBI', kind: 'M', code: '03200701'});
  assert.equal(parseAt('BKK/L/00100010-0001-4000-8000-000000000001').kind, 'L');
  for (const bad of ['', 'bkk', 'BKK/D/103', 'BKK/D/10390', 'BKK/X/1039', 'BKK/D', 'BKK/D/1039/x', null]) assert.equal(parseAt(bad), null, String(bad));
  assert.equal(formatAt(parseAt('BKK/S/103902')), 'BKK/S/103902');
  assert.equal(formatAt({province: 'BKK'}), 'BKK');
  assert.equal(formatAt({province: 'BKK', kind: 'D', code: 'x'}), '');
  assert.equal(districtOf(parseAt('BKK/S/103902')), '1039');
  // A dataset opens the deepest level it supports.
  assert.deepEqual(clampAt(parseAt('BKK/S/103902'), ['P', 'D']), {province: 'BKK', kind: 'D', code: '1039'});
  assert.deepEqual(clampAt(parseAt('CBI/M/03200701'), ['P', 'D']), {province: 'CBI', kind: 'P', code: ''});
  assert.deepEqual(clampAt(parseAt('BKK/S/103902'), ['P', 'D', 'S']), parseAt('BKK/S/103902'));
  assert.equal(productionHref('hotel'), 'https://landometer.com/v3/citymeter?d=hotel');
  assert.equal(productionHref('hotel', parseAt('BKK/D/1039')), 'https://landometer.com/v3/citymeter/BKK/D/1039?d=hotel');
  assert.equal(productionHref('governmentOfficer', {province: 'PKT', kind: 'P'}), 'https://landometer.com/v3/citymeter/PKT?d=governmentOfficer');
});

test('e and n split at the first colon; the id is kept verbatim', () => {
  assert.deepEqual(splitRef('station:CONSTCAT:MRT_ORANGE:OR02'), {kind: 'station', id: 'CONSTCAT:MRT_ORANGE:OR02'});
  assert.deepEqual(splitRef('hotel:HT-3e3f6a0b'), {kind: 'hotel', id: 'HT-3e3f6a0b'});
  for (const bad of ['', 'hotel', 'hotel:', ':x', 'Hotel:x', null]) assert.equal(splitRef(bad), null, String(bad));
  assert.equal(joinRef('company', 'HGRP-accor'), 'company:HGRP-accor');
});

test('the canonical address keeps the shared keys in order and "/", ":" and "," readable', () => {
  const p = new URLSearchParams([['view3d', '0'], ['f.group', 'resort'], ['e', 'station:CONSTCAT:MRT_ORANGE:OR02'], ['at', 'BKK/D/1039'], ['d', 'hotel'], ['focus', '1039,1033'], ['m', 'count'], ['f.search', 'ภูเขา ทะเล']]);
  assert.equal(serialize(p), 'd=hotel&at=BKK/D/1039&e=station:CONSTCAT:MRT_ORANGE:OR02&m=count&f.group=resort&f.search=%E0%B8%A0%E0%B8%B9%E0%B9%80%E0%B8%82%E0%B8%B2%20%E0%B8%97%E0%B8%B0%E0%B9%80%E0%B8%A5&focus=1039,1033&view3d=0');
  assert.equal(new URLSearchParams(serialize(p)).get('f.search'), 'ภูเขา ทะเล');
});

const PROVINCES = {'10': 'BKK', '83': 'PKT'};
const codec = () => createCodec({
  dataset: 'hotel', levels: ['P', 'D'], place: {province: 'province', D: 'area'},
  items: {hotel: 'hotel', station: 'station'}, filters: ['search', 'group', 'province'],
  provinceOf: code => PROVINCES[code.slice(0, 2)] || '',
});

test('the codec writes a dataset\'s own parameters in the shared grammar and reads them back', () => {
  const c = codec();
  const own = new URLSearchParams([['search', 'resort'], ['province', 'BKK'], ['metric', 'count'], ['area', '1039'], ['areas', 'all'], ['view', 'mix'], ['hotel', 'HT-1'], ['view3d', '0']]);
  const shared = c.encode(own);
  assert.equal(serialize(shared), 'd=hotel&at=BKK/D/1039&e=hotel:HT-1&m=count&f.province=BKK&f.search=resort&focus=all&view=mix&v3d=0');
  const back = c.decode(serialize(shared));
  assert.equal(back.legacy, false);
  for (const k of ['search', 'province', 'metric', 'area', 'areas', 'view', 'hotel', 'view3d']) assert.equal(back.own.get(k), own.get(k), k);
  // A province alone is the area; a district opened from the whole country carries no province filter.
  assert.equal(serialize(c.encode(new URLSearchParams('province=PKT'))), 'd=hotel&at=PKT');
  assert.equal(serialize(c.encode(new URLSearchParams('area=8301'))), 'd=hotel&at=PKT/D/8301');
  assert.equal(c.decode('at=PKT/D/8301').own.get('province'), null);
  // A district the address cannot spell is kept as it is, never dropped.
  assert.equal(serialize(c.encode(new URLSearchParams('area=9999'))), 'd=hotel&area=9999');
});

test('old links keep working, the shared keys win, and deeper or unknown places fall back', () => {
  const c = codec();
  const old = c.decode('?province=BKK&area=1039&hotel=HT-1&metric=count&view3d=0');
  assert.equal(old.legacy, true);
  assert.equal(serialize(c.encode(old.own)), 'd=hotel&at=BKK/D/1039&e=hotel:HT-1&m=count&f.province=BKK&v3d=0');
  assert.equal(c.decode('at=BKK/D/1039&area=1001').own.get('area'), '1039');
  assert.equal(c.decode('at=BKK/S/103902').own.get('area'), '1039');
  assert.equal(c.decode('at=CBI/M/03200701').own.get('province'), 'CBI');
  assert.equal(c.decode('e=shop:X').own.get('hotel'), null);
  assert.equal(c.decode('e=station:CONSTCAT:MRT_ORANGE:OR02').own.get('station'), 'CONSTCAT:MRT_ORANGE:OR02');
  assert.equal(c.decode('d=hotel&lang=en').legacy, false);
});

function fakeWindow(search = '') {
  const listeners = {}, entries = [{state: null, url: `/hotel/${search}`}];
  let index = 0;
  const searchOf = url => { const q = url.indexOf('?'); return q >= 0 ? url.slice(q) : ''; };
  const win = {
    location: {pathname: '/hotel/', hash: '', search},
    history: {
      get state() { return entries[index].state; },
      get length() { return entries.length; },
      pushState(state, _t, url) { entries.splice(index + 1); entries.push({state, url}); index += 1; win.location.search = searchOf(url); },
      replaceState(state, _t, url) { entries[index] = {state, url}; win.location.search = searchOf(url); },
      back() { index -= 1; win.location.search = searchOf(entries[index].url); listeners.popstate?.({state: entries[index].state}); },
    },
    addEventListener(type, fn) { listeners[type] = fn; },
  };
  return {win, entries: () => entries.map(e => e.url), index: () => index};
}

test('a change of d, at, e or n pushes a history entry; anything else replaces it; back restores the level', () => {
  assert.deepEqual([...LEVEL_KEYS], ['d', 'at', 'e', 'n']);
  const w = fakeWindow('?area=1039&lang=en');
  const popped = [];
  const nav = createNavigator(codec(), {win: w.win, onPop: own => popped.push(own.get('area'))});
  assert.equal(nav.read().get('area'), '1039');
  assert.equal(nav.commit(nav.read()), false, 'the first commit replaces (rewrites the old link)');
  assert.deepEqual(w.entries(), ['/hotel/?d=hotel&at=BKK/D/1039&lang=en']);
  assert.equal(nav.commit(new URLSearchParams('area=1039&metric=count')), false, 'a measure change replaces');
  assert.equal(nav.commit(new URLSearchParams('area=1039&metric=count&hotel=HT-1')), true, 'opening an item pushes');
  assert.equal(nav.commit(new URLSearchParams('area=1039&metric=count&hotel=HT-1')), false, 'the same address is not written twice');
  assert.equal(w.entries().length, 2);
  assert.equal(nav.canGoBack(), true);
  nav.back();
  assert.deepEqual(popped, ['1039']);
  assert.equal(nav.canGoBack(), false);
  assert.match(w.entries()[0], /lang=en$/);
});

test('the tab title is [page] · CityMETER, at most 60 characters, cut at a character boundary', () => {
  assert.equal(pageTitle('ห้องพัก เขตวัฒนา'), 'ห้องพัก เขตวัฒนา · CityMETER');
  assert.equal(pageTitle(''), 'CityMETER');
  const page = 'โรงแรมแกรนด์ไฮแอท เอราวัณ กรุงเทพ ราชประสงค์ ประตูน้ำ สุขุมวิท ถนนเพลินจิตตะวันออก';
  const long = pageTitle(page);
  assert.ok(long.length <= TITLE_MAX, `${long.length}`);
  assert.ok(long.endsWith('… · CityMETER'));
  const cut = long.slice(0, long.length - '… · CityMETER'.length);
  assert.ok(page.startsWith(cut));
  assert.doesNotMatch(page.slice(cut.length, cut.length + 1), /[ัิ-ฺ็-๎]/u, 'a vowel or tone mark is never cut from its letter');
  for (const p of ['a'.repeat(47), 'a'.repeat(48), 'a'.repeat(200)]) assert.ok(pageTitle(p).length <= TITLE_MAX, `${p.length}`);
});

test('the breadcrumb is the administrative path with production deep links; items are never crumbs', () => {
  const ctx = {dataset: 'hotel', provinceByCode: c => ({BKK: {code: 'BKK', th: 'กรุงเทพมหานคร'}}[c] || null), areaWord: c => (c === 'BKK' ? 'เขต' : 'อำเภอ')};
  const crumbs = buildBreadcrumb({province: 'BKK', area: {id: '1039', name: 'วัฒนา', province: 'BKK'}}, ctx);
  assert.equal(breadcrumbText(crumbs), 'ประเทศไทย › กรุงเทพมหานคร › เขตวัฒนา');
  assert.equal(crumbs[2].href, 'https://landometer.com/v3/citymeter/BKK/D/1039?d=hotel');
  assert.equal(crumbs.at(-1).current, true);
  assert.equal(deepestHref(crumbs), 'https://landometer.com/v3/citymeter/BKK/D/1039?d=hotel');
  assert.equal(breadcrumbText(buildBreadcrumb({}, ctx)), 'ประเทศไทย');
  const html = renderBreadcrumb(crumbs);
  assert.ok(html.includes('aria-current="location"'));
  assert.ok(html.includes('data-action="crumb-province"'));
  assert.ok(!html.includes('crumb-more'), 'three levels never fold');
});

test('subdistricts and local administrative units travel in `at` for the demos that open them (0.4.0)', () => {
  const s = createCodec({
    dataset: 'pharmacy', levels: ['P', 'D', 'S'], place: {province: 'province', D: 'district', S: 'area'},
    items: {store: 'store'}, filters: ['search', 'province'], provinceOf: code => PROVINCES[code.slice(0, 2)] || '',
  });
  assert.equal(serialize(s.encode(new URLSearchParams('area=103902&store=PHO-1'))), 'd=pharmacy&at=BKK/S/103902&e=store:PHO-1');
  assert.equal(s.decode('at=BKK/S/103902').own.get('area'), '103902');
  assert.equal(s.decode('at=BKK/D/1039').own.get('district'), '1039');
  const old = s.decode('?district=1039&view3d=0');
  assert.equal(old.legacy, true);
  assert.equal(serialize(s.encode(old.own)), 'd=pharmacy&at=BKK/D/1039&v3d=0');
  const m = createCodec({
    dataset: 'grocery', levels: ['P', 'D', 'M'], place: {province: 'province', D: 'district', M: 'unit'},
    provinceOf: (code, kind) => (kind === 'M' ? {'03200701': 'CBI'}[code] : PROVINCES[code.slice(0, 2)]) || '',
  });
  assert.equal(serialize(m.encode(new URLSearchParams('unit=03200701'))), 'd=grocery&at=CBI/M/03200701');
  assert.equal(m.decode('at=CBI/M/03200701').own.get('unit'), '03200701');
  assert.equal(serialize(m.encode(new URLSearchParams('unit=9'))), 'd=grocery&unit=9', 'a unit the address cannot spell is kept');
  assert.equal(codec().decode('at=CBI/M/03200701').own.get('area'), null, 'a demo without the level opens the province');
  // One own parameter for both a local unit and a locale (Grocery, 0.4.1): the key's kind decides the path.
  const LOC = '00100010-0001-4000-8000-000000000001';
  const g = createCodec({dataset: 'grocery', levels: ['P', 'D', 'M', 'L'], place: {province: 'province', D: 'district', M: 'unit', L: 'unit'},
    provinceOf: (code, kind) => ({M: {'03200701': 'CBI'}, L: {[LOC]: 'BKK'}, D: {'2001': 'CBI'}}[kind] || {})[code] || ''});
  assert.equal(serialize(g.encode(new URLSearchParams('unit=03200701'))), 'd=grocery&at=CBI/M/03200701');
  assert.equal(serialize(g.encode(new URLSearchParams(`unit=${LOC}`))), `d=grocery&at=BKK/L/${LOC}`);
  assert.equal(g.decode(`at=BKK/L/${LOC}`).own.get('unit'), LOC);
  assert.equal(g.decode('at=CBI/M/03200701').own.get('unit'), '03200701');
  assert.equal(serialize(g.encode(new URLSearchParams('unit=zz'))), 'd=grocery&unit=zz', 'an unknown key is kept once');
  const r = createCodec({dataset: 'restaurant', levels: ['P', 'D', 'S'], place: {province: 'province', D: 'district', S: 'area'},
    items: {store: 'store', place: 'venue'}, networks: {company: 'company'}, provinceOf: code => PROVINCES[code.slice(0, 2)] || ''});
  assert.equal(serialize(r.encode(new URLSearchParams('company=RCO-minor-food&area=103902'))), 'd=restaurant&at=BKK/S/103902&n=company:RCO-minor-food');
  assert.equal(r.decode('n=company:RCO-minor-food').own.get('company'), 'RCO-minor-food');
  assert.equal(r.decode('n=line:MRT_BLUE').own.get('company'), null, 'a network kind the dataset lacks is ignored');
});

test('the breadcrumb reaches the subdistrict, and a local unit follows the province (0.4.0)', () => {
  const ctx = {
    dataset: '', provinceByCode: c => ({BKK: {code: 'BKK', th: 'กรุงเทพมหานคร'}, CBI: {code: 'CBI', th: 'ชลบุรี'}}[c] || null),
    areaWord: c => (c === 'BKK' ? 'เขต' : 'อำเภอ'), subWord: c => (c === 'BKK' ? 'แขวง' : 'ตำบล'),
  };
  const sub = {id: '103902', name: 'คลองตันเหนือ', province: 'BKK', district: '1039', districtName: 'วัฒนา'};
  const crumbs = buildBreadcrumb({sub}, ctx);
  assert.equal(breadcrumbText(crumbs), 'ประเทศไทย › กรุงเทพมหานคร › เขตวัฒนา › แขวงคลองตันเหนือ');
  assert.deepEqual(crumbs.map(c => c.action), ['crumb-country', 'crumb-province', 'crumb-area', 'crumb-sub']);
  assert.equal(crumbs[2].href, 'https://landometer.com/v3/citymeter/BKK/D/1039');
  assert.equal(deepestHref(crumbs), 'https://landometer.com/v3/citymeter/BKK/S/103902', 'a dataset production lacks: the place alone');
  assert.ok(renderBreadcrumb(crumbs).includes('crumb-ellipsis'), 'four levels fold on narrow screens');
  const unit = buildBreadcrumb({unit: {id: '03200701', name: 'เทศบาลนครแหลมฉบัง', province: 'CBI'}}, {...ctx, dataset: 'grocery'});
  assert.equal(breadcrumbText(unit), 'ประเทศไทย › ชลบุรี › เทศบาลนครแหลมฉบัง');
  assert.equal(unit.at(-1).href, 'https://landometer.com/v3/citymeter/CBI/M/03200701?d=grocery');
  assert.equal(unit.at(-1).action, 'crumb-unit');
  const loc = buildBreadcrumb({unit: {id: '00100010-0001-4000-8000-000000000001', name: 'อโศก', province: 'BKK', kind: 'L'}}, {...ctx, dataset: 'grocery'});
  assert.equal(breadcrumbText(loc), 'ประเทศไทย › กรุงเทพมหานคร › อโศก', 'a locale follows the province too');
  assert.equal(loc.at(-1).href, 'https://landometer.com/v3/citymeter/BKK/L/00100010-0001-4000-8000-000000000001?d=grocery');
  const site = buildBreadcrumb({site: {id: 'RV-1', name: 'เซ็นทรัลเวิลด์', province: 'BKK'}}, ctx);
  assert.equal(breadcrumbText(site), 'ประเทศไทย › กรุงเทพมหานคร › เซ็นทรัลเวิลด์');
  assert.equal(site.at(-1).href, undefined, 'a site has no production page');
});

test('terrain: the sea tooltip names what the demo passes as subject, and says only “จุด…” without one (0.2.0)', () => {
  const facts = {elevation: 2, relief: 0, above: 0, position: 'level', seaBand: 0, treeShare: null};
  const sea = opts => terrainChips(facts, opts).find(c => c.kind === 'sea').title;
  assert.equal(sea({}), 'จุดอยู่บนพื้นน้ำทะเลในแผนที่');
  assert.equal(sea({subject: 'ที่พัก'}), 'จุดของที่พักอยู่บนพื้นน้ำทะเลในแผนที่');
  assert.deepEqual(terrainChips(null), [], 'no facts: no chips, nothing shown as 0');
});

test('header: the demo list is one entry per demo, grouped Land · Location · Living (0.3.0)', () => {
  assert.deepEqual(GROUPS, ['Land', 'Location', 'Living']);
  assert.equal(new Set(DEMOS.map(d => d.path)).size, DEMOS.length);
  for (const d of DEMOS) {
    assert.ok(GROUPS.includes(d.group), d.path);
    assert.match(demoUrl(d), /^https:\/\/montri-th\.github\.io\/[a-z]+(\/[a-z]+)?\/$/);
  }
  assert.ok(DEMOS.filter(d => d.at).length >= 6, 'the six Hotel-family demos open ?at=');
  // The groups as the registry reads on 2026-11-12 (R01_DATASETS.dataset_group): Hospital and School moved from
  // Location to Living that day (owner; registry change CHANGE-LIVING-HEALTH-EDUCATION-20261112-01); University
  // (research.TH.university, Living) joined in 0.6.1; Commercial District (the central neighbourhood registry, Location by
  // the owner's request of 2026-11-16; no registry row yet) in 0.6.2; Housing Estate (research.TH.housing_estate, Land)
  // in 0.6.3; Tourism (research.TH.tourism_supply, Location by the owner's confirmation of 2026-11-27) in 0.6.6; Administrative
  // Area (research.TH.local-administrative-organizations, Location by the owner's answer of 2026-12-02) in 0.6.7; Road
  // (research.TH.road, Living, review status proposed, read 2026-12-04) in 0.6.8; Optical Shops (research.TH.optical,
  // Location, read 2026-12-09) in 0.6.9; Tourism renamed Tourist Destination (touristdestination) in 0.6.10; Company
  // (research.TH.company, Location, read 2026-12-12) in 0.6.11; Population (time-series plan TS-72, Living) in 0.7.5;
  // Land Expropriation (research.TH.land_expropriation, Land, read 2026-12-23) in 0.7.6;
  // fifteen demos of datasets with a research master in 0.7.7, each in its registry group (read 2026-12-24): Location:
  // Apparel (research.TH.apparel; montri-th/apparel), Bank (research.TH.bank; montri-th/bank), Beauty Clinic
  // (research.TH.beauty_clinic; montri-th/beautyclinic), Beauty Stores (research.TH.beauty; montri-th/beautystores),
  // Car Service (research.TH.car_service; montri-th/carservice), Cinema and Theatre (research.TH.cinema_theatre;
  // montri-th/cinematheatre), Furniture and DIY (research.TH.furniture; montri-th/furniture), Gold Shops
  // (research.TH.gold; montri-th/goldshops), Hobby Stores (research.TH.hobby; montri-th/hobbystores), Massage and Spa
  // (research.TH.massage_spa; montri-th/massagespa), Nail Salon (research.TH.nail; montri-th/nail), Pet
  // (research.TH.pet; montri-th/pet), Playground (research.TH.playground; montri-th/playground), Salon and Barber
  // (research.TH.salon_barber; montri-th/salonbarber), Sport Stores (research.TH.sport; montri-th/sportstores).
  // seven more in 0.7.8 (read 2026-12-24): Land: Condominium (research.TH.condominium; montri-th/condominium),
  // Shophouse for Rent (research.TH.shophouse_for_rent; montri-th/shophouserent), Shophouse for Sale
  // (research.TH.shophouse_for_sale; montri-th/shophousesale); Location: Market and Food Court
  // (research.TH.market_food_court; montri-th/marketfoodcourt); Living: Arts and Edutainment
  // (research.TH.arts_edutainment; montri-th/artsedutainment), Park (research.TH.park; montri-th/park), Temple
  // (research.TH.temple; montri-th/temple). Resident (montri-th/resident, Living; no registry row yet) in 0.8.1.
  // Road Accessibility (research.TH.roadaccessibility, Living, read 2026-12-25; montri-th/roadaccessibility) in 0.8.2.
  // Non-bank (research.TH.non-bank, Location, beside Bank; montri-th/nonbank) in 0.10.1.
  // Land for Sale (research.TH.land_for_sale, Land; montri-th/landsale) in 0.14.0.
  // Condo for Sale (research.TH.condo_for_sale; montri-th/condosale) and Condo for Rent (research.TH.condo_for_rent;
  // montri-th/condorent), and House for Sale (research.TH.house_for_sale; montri-th/housesale), Land (read 2026-12-30),
  // in 0.16.0.
  const inGroup = group => DEMOS.filter(d => d.group === group).map(d => d.path);
  assert.deepEqual(inGroup('Land'), ['condominium', 'condorent', 'condosale', 'hotel', 'housesale', 'housingestate', 'industrialestate', 'landexpropriation', 'landsale', 'office', 'shophouserent', 'shophousesale', 'shoppingcenter']);
  assert.deepEqual(inGroup('Location'), ['administrativearea', 'apparel', 'bank', 'beautyclinic', 'beautystores', 'camera', 'carservice', 'cinematheatre', 'commercialdistrict', 'company', 'factory', 'fitness', 'furniture', 'goldshops', 'grocery', 'hobbystores', 'luxurybrands', 'marketfoodcourt', 'massagespa', 'nail', 'nonbank', 'opticalshops', 'pet', 'pharmacy', 'playground', 'restaurant', 'salonbarber', 'sportstores', 'touristdestination']);
  assert.deepEqual(inGroup('Living'), ['artsedutainment', 'governmentoffice', 'hospital', 'park', 'population', 'resident', 'road', 'roadaccessibility', 'school', 'temple', 'transit', 'university']);
  // Industrial Estate lives inside the Factory repository (0.5.4): its GitHub Pages path is factory/industrialestate,
  // its path on the CityMETER Pages site industrialestate; the page is never taken for Factory.
  const estate = DEMOS.find(d => d.path === 'industrialestate');
  assert.deepEqual([estate.group, estate.pages, estate.at, estate.en], ['Land', 'factory/industrialestate', true, true]);
  assert.equal(demoPath(estate), 'factory/industrialestate');
  assert.equal(demoUrl(estate), 'https://montri-th.github.io/factory/industrialestate/');
  assert.equal(currentDemo('/factory/industrialestate/')?.path, 'industrialestate');
  assert.equal(currentDemo('/industrialestate/')?.path, 'industrialestate');
  assert.equal(currentDemo('/factory/')?.path, 'factory');
  assert.equal(currentDemo('/factory/data/x.json')?.path, 'factory');
  assert.equal(demoHref(estate, '?at=CBI'), 'https://montri-th.github.io/factory/industrialestate/?at=CBI');
});

test('header: a demo on the shell opens the same area, the others their start page (0.3.0)', () => {
  const hotel = DEMOS.find(d => d.path === 'hotel'), later = {path: 'later', name: 'Later', group: 'Living', at: false};
  assert.equal(demoHref(hotel, '?d=office&at=BKK/D/1039&e=office:OFF-1'), 'https://montri-th.github.io/hotel/?at=BKK/D/1039');
  assert.equal(demoHref(hotel, '?d=office'), 'https://montri-th.github.io/hotel/');
  assert.equal(demoHref(later, '?at=BKK/D/1039'), 'https://montri-th.github.io/later/', 'a demo not on the shell opens its start page');
  assert.equal(demoHref(DEMOS.find(d => d.path === 'pharmacy'), '?at=BKK/S/103902'), 'https://montri-th.github.io/pharmacy/?at=BKK/S/103902');
  assert.equal(demoHref(DEMOS.find(d => d.path === 'restaurant'), '?at=BKK/S/103902'), 'https://montri-th.github.io/restaurant/?at=BKK/S/103902');
  assert.equal(demoHref(DEMOS.find(d => d.path === 'grocery'), '?at=CBI/M/03200701'), 'https://montri-th.github.io/grocery/?at=CBI/M/03200701');
  assert.equal(currentDemo('/governmentoffice/')?.path, 'governmentoffice');
  assert.equal(currentDemo('/hotelx/'), null);
  const html = pickerList({pathname: '/hotel/', search: '?d=hotel&at=BKK/D/1039', place: 'เขตวัฒนา'});
  assert.match(html, /เปิดเขตวัฒนาในชุดข้อมูลอื่น/);
  assert.match(html, /href="https:\/\/montri-th\.github\.io\/hotel\/\?at=BKK\/D\/1039" aria-current="page"/);
  assert.match(html, /href="https:\/\/montri-th\.github\.io\/school\/\?at=BKK\/D\/1039"><span>School<\/span><\/a>/);
  assert.match(html, /href="https:\/\/montri-th\.github\.io\/transit\/\?at=BKK\/D\/1039"><span>Transit<\/span><\/a>/, 'every demo is on the shell (0.4.3)');
  assert.doesNotMatch(html, /dataset-note/);
  assert.equal((html.match(/aria-current/g) || []).length, 1);
  assert.doesNotMatch(html, /role="menu/, 'a disclosure of links, never menu roles (LDS NAV-02)');
  assert.match(pickerList({pathname: '/hotel/'}), /ชุดข้อมูลอื่นของ CityMETER/);
});

test('a zone a dataset defines itself stays a filter, and opening it adds a history entry (0.4.2)', () => {
  const zones = () => createCodec({
    dataset: 'luxuryBrands', levels: ['P'], place: {province: 'province'}, items: {store: 'store', place: 'venue'},
    filters: ['search', 'neighborhood', 'province'], levelFilters: ['neighborhood', 'nowhere'],
    rename: {areas: 'focus', view: 'view', view3d: 'v3d', cam: 'cam'},
  });
  const c = zones();
  assert.deepEqual(c.levelKeys, ['f.neighborhood'], 'only a declared filter can open a level');
  assert.equal(serialize(c.encode(new URLSearchParams('province=BKK&neighborhood=siam'))), 'd=luxuryBrands&at=BKK&f.neighborhood=siam');
  assert.equal(c.decode('at=BKK&f.neighborhood=siam').own.get('neighborhood'), 'siam');
  assert.equal(c.decode('at=BKK/L/00100010-0001-4000-8000-000000000001').own.get('province'), 'BKK', 'a production locale opens the province');
  assert.equal(c.decode('?neighborhood=siam&place=00100010-0001-4000-8000-000000000002').legacy, true);
  assert.equal(codec().levelKeys.length, 0);
  const w = fakeWindow('?province=BKK');
  const nav = createNavigator(c, {win: w.win});
  nav.commit(nav.read());
  assert.equal(nav.commit(new URLSearchParams('province=BKK&neighborhood=siam')), true, 'opening a zone pushes');
  assert.equal(nav.commit(new URLSearchParams('province=BKK&neighborhood=siam&search=Dior')), false, 'a search replaces');
  assert.equal(nav.commit(new URLSearchParams('province=BKK&search=Dior')), true, 'leaving the zone pushes');
  assert.deepEqual(w.entries(), ['/hotel/?d=luxuryBrands&at=BKK', '/hotel/?d=luxuryBrands&at=BKK&f.search=Dior&f.neighborhood=siam', '/hotel/?d=luxuryBrands&at=BKK&f.search=Dior']);
  // A production locale held in the dataset's own ย่าน parameter travels in `at` (Camera Shops).
  const LOC = '00100010-0001-4000-8000-000000000001';
  const cam = createCodec({dataset: 'cameraShops', levels: ['P', 'L'], place: {province: 'province', L: 'neighborhood'},
    items: {store: 'store', place: 'venue'}, filters: ['search', 'venue'], provinceOf: (code, kind) => (kind === 'L' && code === LOC ? 'BKK' : '')});
  assert.equal(serialize(cam.encode(new URLSearchParams(`neighborhood=${LOC}&place=49b5afdc`))), `d=cameraShops&at=BKK/L/${LOC}&e=venue:49b5afdc`);
  assert.equal(cam.decode(`at=BKK/L/${LOC}`).own.get('neighborhood'), LOC);
  assert.equal(cam.decode('at=BKK/D/1039').own.get('province'), 'BKK', 'a district link opens the province');
});

test('a zone crumb has no production link; every crumb names its level for the picker (0.4.2)', () => {
  const ctx = {dataset: '', provinceByCode: c => ({BKK: {code: 'BKK', th: 'กรุงเทพมหานคร'}}[c] || null)};
  const crumbs = buildBreadcrumb({province: 'BKK', zone: {id: 'siam', name: 'สยาม', province: 'BKK'}, site: {id: '49b5afdc', name: 'Siam Paragon', province: 'BKK'}}, ctx);
  assert.equal(breadcrumbText(crumbs), 'ประเทศไทย › กรุงเทพมหานคร › สยาม › Siam Paragon');
  assert.deepEqual(crumbs.map(c => c.action), ['crumb-country', 'crumb-province', 'crumb-zone', 'crumb-site']);
  assert.equal(crumbs[2].href, undefined, 'a zone is not a production area');
  assert.equal(deepestHref(crumbs), 'https://landometer.com/v3/citymeter/BKK');
  const zoneOnly = buildBreadcrumb({zone: {id: 'nimman', name: 'นิมมาน', province: 'BKK'}}, ctx);
  assert.deepEqual(zoneOnly.map(c => c.level), ['country', 'province', 'zone'], 'the zone gives the province');
  const html = renderBreadcrumb(crumbs);
  assert.deepEqual([...html.matchAll(/data-level="([a-z]+)"/g)].map(m => m[1]), ['country', 'province', 'zone', 'site']);
  assert.match(html, /<li class="is-collapsible" data-level="country"><button type="button" class="crumb" data-action="crumb-country" data-id="">ประเทศไทย<\/button><\/li>/);
  assert.match(html, /data-level="site"><span class="crumb is-current" aria-current="location">Siam Paragon<\/span>/);
});

test('header: the picker names the place `at` hands over, and Camera Shops and Luxury Brands are on the shell (0.4.2)', () => {
  assert.equal(placeLevel('?d=hotel&at=BKK/D/1039&e=hotel:HT-1'), 'area');
  assert.equal(placeLevel('?at=BKK/S/103902'), 'sub');
  assert.equal(placeLevel('?at=CBI/M/03200701'), 'unit');
  assert.equal(placeLevel('?at=BKK/L/00100010-0001-4000-8000-000000000001&e=venue:x'), 'unit');
  assert.equal(placeLevel('?d=luxuryBrands&at=BKK&f.neighborhood=siam'), 'province', 'a zone is not handed over');
  assert.equal(placeLevel('?d=luxuryBrands&f.neighborhood=siam'), '');
  assert.equal(placeLevel('?at=nowhere'), '');
  for (const path of ['camera', 'luxurybrands']) assert.equal(DEMOS.find(d => d.path === path).at, true, path);
  const loc = '?at=BKK/L/00100010-0001-4000-8000-000000000001';
  assert.equal(demoHref(DEMOS.find(d => d.path === 'camera'), loc), `https://montri-th.github.io/camera/${loc}`);
  assert.equal(demoHref(DEMOS.find(d => d.path === 'luxurybrands'), '?at=BKK&f.neighborhood=siam'), 'https://montri-th.github.io/luxurybrands/?at=BKK');
});

test('a network the reader came through gets a crumb without a production link; no registry code, no `d` (0.4.3)', () => {
  const ctx = {dataset: '', provinceByCode: c => ({BKK: {code: 'BKK', th: 'กรุงเทพมหานคร'}}[c] || null)};
  const crumbs = buildBreadcrumb({province: 'BKK', network: {id: 'BTS_SUKHUMVIT', name: 'สายสุขุมวิท'}, site: {id: 'CONSTCAT:BTS_SUKHUMVIT:E4', name: 'สถานีอโศก', province: 'BKK'}}, ctx);
  assert.equal(breadcrumbText(crumbs), 'ประเทศไทย › กรุงเทพมหานคร › สายสุขุมวิท › สถานีอโศก');
  assert.deepEqual(crumbs.map(c => c.level), ['country', 'province', 'network', 'site']);
  assert.equal(crumbs[2].action, 'crumb-network');
  assert.equal(crumbs[2].href, undefined, 'a network is not a production area');
  assert.equal(deepestHref(crumbs), 'https://landometer.com/v3/citymeter/BKK');
  const brand = buildBreadcrumb({network: {id: 'B-1', name: 'Uniqlo'}}, ctx);
  assert.deepEqual(brand.map(c => c.label), ['ประเทศไทย', 'Uniqlo'], 'a brand page: the country, then the brand');
  const none = createCodec({dataset: '', levels: ['P', 'D'], place: {province: 'province', D: 'area'}, items: {store: 'store'},
    provinceOf: code => PROVINCES[code.slice(0, 2)] || ''});
  assert.equal(serialize(none.encode(new URLSearchParams('area=1039&store=FIT-1'))), 'at=BKK/D/1039&e=store:FIT-1', 'no code in the registry: no `d`');
  assert.equal(none.decode('at=BKK/D/1039&e=store:FIT-1').own.get('store'), 'FIT-1');
  const w = fakeWindow('?area=1039');
  const nav = createNavigator(none, {win: w.win});
  nav.commit(nav.read());
  assert.equal(nav.commit(new URLSearchParams('area=1039&store=FIT-1')), true, 'opening an item still pushes');
  assert.deepEqual(w.entries(), ['/hotel/?at=BKK/D/1039', '/hotel/?at=BKK/D/1039&e=store:FIT-1']);
  for (const path of ['shoppingcenter', 'fitness', 'transit']) assert.equal(DEMOS.find(d => d.path === path).at, true, path);
});

test('language: ?lang=en as production writes it; Thai otherwise; the link keeps every parameter (0.5.0)', () => {
  assert.equal(pageLanguage('?d=office&lang=en'), 'en');
  assert.equal(pageLanguage('?d=office&lang=EN'), 'th', 'only the production value');
  assert.equal(pageLanguage(''), 'th');
  assert.equal(LANG, 'th', 'no page, no English');
  assert.equal(languageHref('/office/', '?d=office&at=BKK/D/1039&e=office:OFF-1', 'en'), '/office/?d=office&at=BKK/D/1039&e=office:OFF-1&lang=en');
  assert.equal(languageHref('/office/', '?d=office&at=BKK/D/1039&lang=en', 'th'), '/office/?d=office&at=BKK/D/1039');
  assert.equal(languageHref('/office/', '?lang=en', 'th'), '/office/');
  assert.equal(languageHref('/transit/', '?e=station:RAILCAT:BTS_SUKHUMVIT:E4', 'en'), '/transit/?e=station:RAILCAT:BTS_SUKHUMVIT:E4&lang=en', '":" stays readable');
  const th = languageLink('/office/', '?at=BKK', 'th'), en = languageLink('/office/', '?at=BKK&lang=en', 'en');
  assert.deepEqual([th.label, th.lang, th.href], ['EN', 'en', '/office/?at=BKK&lang=en']);
  assert.match(th.title, /draft/);
  assert.deepEqual([en.label, en.lang, en.href], ['ไทย', 'th', '/office/?at=BKK']);
});

test('the language link is refreshed without replacing its words, so Safari keeps the click (0.6.5)', () => {
  // A stand-in link: attributes in a map; every write to the words replaces them (as Safari does even for the same text).
  const link = () => {
    const attrs = new Map();
    let text = '', replaced = 0;
    return {
      getAttribute: k => (attrs.has(k) ? attrs.get(k) : null), setAttribute: (k, v) => attrs.set(k, String(v)),
      get textContent() { return text; }, set textContent(v) { text = String(v); replaced += 1; },
      attrs, replaced: () => replaced,
    };
  };
  const el = link();
  const first = languageLink('/office/', '?at=BKK', 'th');
  assert.equal(updateLanguageLink(el, first), 6, 'a new link gets its address, languages, title, translate="no" and words');
  assert.deepEqual([el.getAttribute('href'), el.getAttribute('lang'), el.getAttribute('hreflang'), el.getAttribute('translate'), el.textContent],
    ['/office/?at=BKK&lang=en', 'en', 'en', 'no', 'EN']);
  // the pointer reaches the link and presses it: nothing changed, nothing written, the words are never replaced
  for (let i = 0; i < 3; i++) assert.equal(updateLanguageLink(el, languageLink('/office/', '?at=BKK', 'th')), 0);
  assert.equal(el.replaced(), 1);
  // the address moved on: only the address is written
  assert.equal(updateLanguageLink(el, languageLink('/office/', '?at=BKK/D/1039', 'th')), 1);
  assert.equal(el.getAttribute('href'), '/office/?at=BKK/D/1039&lang=en');
  assert.equal(el.replaced(), 1);
  assert.equal(updateLanguageLink(null, first), 0, 'no link on a page without English');
  // header.js refreshes the link through updateLanguageLink only, and writes no words of its own to it
  const header = readFileSync(new URL('header.js', SHELL), 'utf8');
  assert.match(header, /const refreshLanguage = \(\) => updateLanguageLink\(langLink, /);
  assert.doesNotMatch(header, /langLink\.textContent\s*=/);
});

test('language: dictionaries by the Thai text — exact, patterns, parts between separators; names never translated by hand (0.5.0)', () => {
  assert.equal(translate('ประเทศไทย'), 'Thailand', 'the shell words come with the shell');
  assert.equal(translate('฿850'), null, 'the baht sign and numbers need nothing');
  assert.equal(translate('English'), null);
  registerDictionary({exact: {'สำนักงาน': 'Offices', 'กำลังสร้าง': 'under construction'},
    patterns: [[/^([\d,]+) แห่ง$/, (m, t) => `${m[1]} ${t.plural(m[1], 'office', 'offices')}`]]});
  assert.equal(translate('1 แห่ง'), '1 office');
  assert.equal(translate('1,234 แห่ง'), '1,234 offices');
  assert.equal(translate('สำนักงาน · 3 แห่ง'), 'Offices · 3 offices');
  assert.equal(translate('ประเทศไทย › จังหวัดที่ไม่มี'), null, 'a part with no English leaves the whole Thai');
  assert.equal(translate('· กำลังสร้าง'), '· under construction');
  registerNames([['เขตวัฒนา', 'Watthana'], ['วัฒนา', 'Watthana'], ['ชื่อไทย', 'ยังไทย']]);
  assert.equal(translate('เขตวัฒนา · 3 แห่ง'), 'Watthana · 3 offices');
  assert.equal(translate('ชื่อไทย'), null, 'an "English" name in Thai script is not taken');
  assert.equal(translate('เปิดเขตวัฒนาในชุดข้อมูลอื่น'), 'Open Watthana in another dataset');
  keepThai(['บริษัท ตัวอย่าง จำกัด']);
  assert.equal(translate('บริษัท ตัวอย่าง จำกัด · 3 แห่ง'), 'บริษัท ตัวอย่าง จำกัด · 3 offices', 'a name with no English stays Thai');
  assert.equal(translate('ดูเดโมทั้งหมด'), 'All demos');
});

test('language: Thai dates read in English with the Christian-era year (0.5.0)', () => {
  assert.equal(englishDate('29 ต.ค. 2569'), '29 Oct 2026');
  assert.equal(englishDate('พ.ค.–ต.ค. 2569'), 'May–Oct 2026');
  assert.equal(englishDate('8 พฤศจิกายน 2569'), '8 November 2026');
  assert.equal(translate('2 พ.ย. 2569'), '2 Nov 2026');
  assert.equal(translate('ต.ค. 2569'), 'Oct 2026');
});

test('header: the list ends with all demos on the showcase, in the page language, with the same `at`; English demos stay English (0.5.0)', () => {
  assert.equal(hubUrl('th'), 'https://montri-th.github.io/CityMETER/demos/');
  assert.equal(hubUrl('en'), 'https://montri-th.github.io/CityMETER/en/demos/');
  assert.equal(hubHref('?d=office&at=BKK/D/1039&e=office:OFF-1', 'th'), 'https://montri-th.github.io/CityMETER/demos/?at=BKK/D/1039');
  assert.equal(hubHref('?d=office', 'en'), 'https://montri-th.github.io/CityMETER/en/demos/');
  const html = pickerList({pathname: '/hotel/', search: '?at=BKK/D/1039'});
  assert.match(html, /<p class="dataset-hub"><a class="dataset-link" href="https:\/\/montri-th\.github\.io\/CityMETER\/demos\/\?at=BKK\/D\/1039">ดูเดโมทั้งหมด<\/a><\/p>$/);
  const office = DEMOS.find(d => d.path === 'office'), thai = DEMOS.find(d => !d.en);
  assert.equal(office.en, true, 'Office declares English (0.5.0)');
  assert.deepEqual(DEMOS.filter(d => d.en).map(d => d.path).sort(), ['administrativearea', 'apparel', 'artsedutainment', 'bank', 'beautyclinic', 'beautystores', 'carservice', 'cinematheatre', 'commercialdistrict', 'company', 'condominium', 'condorent', 'condosale', 'factory', 'furniture', 'goldshops', 'governmentoffice', 'hobbystores', 'hospital', 'hotel', 'housesale', 'housingestate', 'industrialestate', 'landexpropriation', 'landsale', 'marketfoodcourt', 'massagespa', 'nail', 'nonbank', 'office', 'opticalshops', 'park', 'pet', 'pharmacy', 'playground', 'population', 'resident', 'restaurant', 'road', 'roadaccessibility', 'salonbarber', 'school', 'shophouserent', 'shophousesale', 'shoppingcenter', 'sportstores', 'temple', 'touristdestination', 'university'],
    'Hotel and Hospital declare English (0.5.1); School, Government Office and Factory (0.5.2); Pharmacy and Restaurants (0.5.3); Industrial Estate (0.5.4); University (0.6.1); Commercial District (0.6.2); Housing Estate (0.6.3); Shopping Center (0.6.4); Tourism (0.6.6); Administrative Area (0.6.7); Road (0.6.8); Optical Shops (0.6.9); Tourist Destination, renamed from Tourism (0.6.10); Company (0.6.11); Population (0.7.5); Land Expropriation (0.7.6); the fifteen demos of 0.7.7; the seven demos of 0.7.8; Resident (0.8.1); Road Accessibility (0.8.2); Land for Sale (0.14.0); Condo for Sale, Condo for Rent and House for Sale (0.16.0)');
  assert.equal(demoHref(office, '?at=BKK/D/1039&lang=en', 'en'), 'https://montri-th.github.io/office/?at=BKK/D/1039&lang=en');
  assert.equal(demoHref(thai, '?at=BKK/D/1039&lang=en', 'en'), `https://montri-th.github.io/${thai.path}/?at=BKK/D/1039`, 'a demo without English opens in Thai');
  assert.equal(demoHref(office, '', 'en'), 'https://montri-th.github.io/office/?lang=en');
  assert.match(pickerList({pathname: '/hotel/', search: '?at=BKK&lang=en', lang: 'en'}), /CityMETER\/en\/demos\/\?at=BKK"/);
});

test('language: one Thai word can read two ways by its element — a tile label under its number, a filter label (0.5.1)', () => {
  registerDictionary({exact: {'จังหวัด': 'Province'},
    contexts: [['.metric > span', {'จังหวัด': (el, t) => t.plural(el.previousElementSibling?.textContent, 'province', 'provinces')}]]});
  const tile = n => ({matches: s => s === '.metric > span', previousElementSibling: {textContent: n}});
  const filter = {matches: () => false};
  assert.equal(translateIn(tile('77'), 'จังหวัด'), 'provinces');
  assert.equal(translateIn(tile('1'), 'จังหวัด'), 'province');
  assert.equal(translateIn(filter, 'จังหวัด'), 'Province');
  assert.equal(translateIn(null, 'จังหวัด'), 'Province');
  assert.equal(translate('จังหวัด'), 'Province', 'translate() alone never reads a context');
});

test('header: from an English page a Thai-only demo says so and opens in Thai (0.5.1)', () => {
  const html = pickerList({pathname: '/office/', search: '?at=BKK&lang=en', lang: 'en'});
  const thaiOnly = DEMOS.filter(d => !d.en);
  assert.ok(thaiOnly.length > 0);
  for (const d of thaiOnly) {
    assert.ok(html.includes(`href="${demoHref(d, '?at=BKK', 'en').replace(/&/g, '&amp;')}" hreflang="th"><span>${d.name}</span><span class="dataset-note">ภาษาไทย</span>`), d.name);
  }
  assert.doesNotMatch(pickerList({pathname: '/office/', search: '?at=BKK'}), /ภาษาไทย|hreflang/, 'a Thai page names no language');
  assert.equal(translate('ภาษาไทย'), 'in Thai');
});

test('language: a tab title cut to 60 characters still reads the name it begins with (0.5.2)', () => {
  registerNames([['โรงเรียนสาธิตทดสอบชื่อยาวมาก', 'Long Test Demonstration School']]);
  keepThai(['ศาลเจ้าทดสอบชื่อยาวมากที่ไม่มีภาษาอังกฤษ']);
  assert.equal(cutName('โรงเรียนสาธิตทดสอบ…'), 'Long Test Demonstration School');
  assert.equal(cutName('ศาลเจ้าทดสอบชื่อยาว…'), 'ศาลเจ้าทดสอบชื่อยาว…', 'a name without English stays Thai, cut as it was');
  assert.equal(cutName('ชื่อที่ไม่มีในข้อมูล…'), null, 'no registered name begins with it');
  assert.equal(cutName('โรงเรียนสาธิตทดสอบ'), null, 'only a cut text');
});

test('language: a context can read a number its own way — “41 ที่ทดสอบ” under a learning heading (0.5.2)', () => {
  registerDictionary({patterns: [[/^([\d,]+) ที่ทดสอบ$/, '$1 test schools']],
    contexts: [['.learning .hint', {}, [[/^([\d,]+) ที่ทดสอบ$/, (m, t) => `${m[1]} ${t.plural(m[1], 'learning centre', 'learning centres')}`]]]]});
  const hint = {matches: s => s === '.learning .hint'};
  assert.equal(translateIn(hint, '41 ที่ทดสอบ'), '41 learning centres');
  assert.equal(translateIn(hint, '1 ที่ทดสอบ'), '1 learning centre');
  assert.equal(translateIn({matches: () => false}, '41 ที่ทดสอบ'), '41 test schools', 'elsewhere the page pattern reads it');
});

test('language: a pattern can translate a longer piece with its separators — “ผลิต: 3 จาก 10 หน่วย · 5 หน่วย” (0.5.2)', () => {
  registerDictionary({exact: {'ผลิตทดสอบ': 'Test making'}, patterns: [
    [/^([\d,]+) จาก ([\d,]+) หน่วยทดสอบ$/, '$1 of $2 test units'],
    [/^([\d,]+) หน่วยทดสอบ$/, '$1 test units'],
    [/^([^:]+): (.+)$/, (m, t) => { const a = t.part(m[1]), b = t.text(m[2]); return a == null || b == null ? null : `${a}: ${b}`; }],
  ]});
  assert.equal(translate('ผลิตทดสอบ: 3 จาก 10 หน่วยทดสอบ · 5 หน่วยทดสอบ'), 'Test making: 3 of 10 test units · 5 test units');
});

test('the launch script and the loader pin one map library with the same integrity values (shell 0.6.0)', async () => {
  const launch = readFileSync(new URL('launch.js', SHELL), 'utf8');
  const loader = await import('../js/shell/vendors.js');
  const pinned = launch.match(/const MAP_LIBRARY=\{version:'([^']+)',script:'([^']+)',style:'([^']+)'\}/);
  assert.ok(pinned, 'launch.js names the pinned map library');
  assert.equal(pinned[1], loader.MAP_VERSION);
  assert.equal(pinned[2], loader.MAP_INTEGRITY);
  assert.equal(pinned[3], loader.MAP_CSS_INTEGRITY);
  for (const value of [loader.MAP_INTEGRITY, loader.MAP_CSS_INTEGRITY]) assert.match(value, /^sha384-[A-Za-z0-9+/]{64}$/);
  assert.equal(loader.MAP_URL, `https://unpkg.com/maplibre-gl@${loader.MAP_VERSION}/dist/maplibre-gl.js`);
});

test('the launch script keeps the app contract: ready, load-error, progress, partial and map-ready (shell 0.6.0)', () => {
  const launch = readFileSync(new URL('launch.js', SHELL), 'utf8');
  for (const name of ['citymeter:ready', 'citymeter:load-error', 'citymeter:progress', 'citymeter:partial', 'citymeter:map-ready']) {
    assert.ok(launch.includes(`addEventListener('${name}'`), `launch.js listens for ${name}`);
  }
  // The notice is built from text nodes only: a label from a data file can never become markup.
  assert.ok(!/innerHTML|insertAdjacentHTML|document\.write/.test(launch));
  const css = readFileSync(new URL('../navigation.css', import.meta.url), 'utf8');
  for (const rule of ['.data-notice', '.data-notice-toggle', '.data-notice-body', '.map-loading']) assert.ok(css.includes(rule + ' {'), `navigation.css styles ${rule}`);
  assert.ok(!/\.data-notice[^{]*\{[^}]*border-left/.test(css), 'no rail on the notice');
});

/* ---------- shell 0.6.0: the theme before the first paint, a page that was stopped, the map's budget ---------- */

/** Run js/shell/launch.js in a stand-in page; returns what it left on the root element and in the stores. */
function runLaunch({stored = null, darkDevice = false, life = null, search = '', themeKey = 'citymeter-test-theme'} = {}) {
  const listeners = {};
  const store = seed => { const m = new Map(Object.entries(seed)); return {getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), map: m}; };
  const metas = [{media: '(prefers-color-scheme: light)', content: '#F6F7F3'}, {media: '(prefers-color-scheme: dark)', content: '#11191D'}]
    .map(m => ({getAttribute: k => m[k], setAttribute: (k, v) => { m[k] = v; }, m}));
  const node = () => ({dataset: {}, style: {}, setAttribute() {}, appendChild() {}, append() {}, addEventListener() {}, remove() {}});
  const root = {dataset: {}, style: {}, lang: 'th'};
  const session = store(life ? {'citymeter-life:/hotel/': JSON.stringify(life)} : {});
  const win = {
    location: {search, hash: '', protocol: 'https:', origin: 'https://example.test', pathname: '/hotel/', href: 'https://example.test/hotel/' + search},
    localStorage: store(stored ? {[themeKey]: stored} : {}), sessionStorage: session,
    matchMedia: q => ({matches: /dark/.test(q) ? darkDevice : false}),
    addEventListener: (name, fn) => { (listeners[name] ||= []).push(fn); }, dispatch: (name, detail) => (listeners[name] || []).forEach(fn => fn({detail})),
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, performance: {mark() {}}, navigator: {userAgent: 'test'}, innerWidth: 393, innerHeight: 659, devicePixelRatio: 3,
  };
  const doc = {
    currentScript: {dataset: {public: 'https://example.test/hotel/', name: 'Test', themeKey}}, documentElement: root, head: node(), body: null, visibilityState: 'visible',
    querySelector: () => null, querySelectorAll: sel => (/theme-color/.test(sel) ? metas : []), getElementById: () => null, createElement: node, createElementNS: node, addEventListener() {},
  };
  const source = readFileSync(new URL('launch.js', SHELL), 'utf8');
  new Function('window', 'document', 'URL', 'URLSearchParams', 'MutationObserver', 'CustomEvent', source)(win, doc, URL, URLSearchParams, class { observe() {} disconnect() {} }, class {});
  return {root, metas: metas.map(x => x.m.content), life: () => JSON.parse(session.getItem('citymeter-life:/hotel/') || 'null'), dispatch: win.dispatch};
}

test('the launch script sets the theme before the first paint: the reader\'s choice for this demo, else the device\'s (shell 0.6.0)', () => {
  const chosenDark = runLaunch({stored: 'dark', darkDevice: false});
  assert.equal(chosenDark.root.dataset.theme, 'dark');
  assert.equal(chosenDark.root.style.colorScheme, 'dark');
  assert.deepEqual(chosenDark.metas, ['#11191D', '#11191D'], 'the browser bar takes the page\'s theme, whatever the device prefers');
  assert.equal(runLaunch({stored: null, darkDevice: true}).root.dataset.theme, 'dark');
  assert.equal(runLaunch({stored: 'auto', darkDevice: true}).root.dataset.theme, 'dark');
  const chosenLight = runLaunch({stored: 'light', darkDevice: true});
  assert.equal(chosenLight.root.dataset.theme, 'light');
  assert.deepEqual(chosenLight.metas, ['#F6F7F3', '#F6F7F3']);
  assert.equal(runLaunch({stored: null, darkDevice: false}).root.dataset.theme, 'light');
});

test('a page the browser ended while it was on screen starts lean the next time; a clean exit does not (shell 0.6.0)', () => {
  const now = Date.now();
  const ended = runLaunch({life: {state: 'visible', at: now - 5000, ended: 0, lean: '', log: []}});
  assert.equal(ended.root.dataset.lean, 'recovered');
  assert.equal(ended.life().ended, 1);
  assert.equal(ended.life().state, 'visible', 'the new page marks itself on screen');
  for (const state of ['closed', 'hidden']) assert.equal(runLaunch({life: {state, at: now - 5000, ended: 0, lean: '', log: []}}).root.dataset.lean, undefined, state);
  assert.equal(runLaunch({life: {state: 'visible', at: now - 7 * 3600 * 1000, ended: 0, lean: '', log: []}}).root.dataset.lean, undefined, 'a mark from another day is not a stop');
  assert.equal(runLaunch({life: {state: 'closed', at: now, ended: 1, lean: 'recovered', log: []}}).root.dataset.lean, 'recovered', 'the tab stays lean');
  // The reader's own choice of the full map holds until the page is ended again.
  assert.equal(runLaunch({life: {state: 'closed', at: now, ended: 1, lean: 'off', log: []}}).root.dataset.lean, undefined);
  assert.equal(runLaunch({life: {state: 'visible', at: now, ended: 1, lean: 'off', log: []}}).root.dataset.lean, 'recovered');
  assert.equal(runLaunch({search: '?lean=phone'}).root.dataset.lean, 'phone');
  assert.equal(runLaunch({search: '?lean=1'}).root.dataset.lean, 'recovered');
  assert.equal(runLaunch({search: '?lean=0', life: {state: 'closed', at: now, ended: 2, lean: 'recovered', log: []}}).root.dataset.lean, undefined);
  // A map that lost its context turns the tab lean at once, and the event is kept for a report.
  const live = runLaunch({});
  live.dispatch('citymeter:map-trouble', {kind: 'context-lost', note: 'restart 1'});
  assert.equal(live.root.dataset.lean, 'recovered');
  assert.match(live.life().log.at(-1)[1], /^context-lost/);
});

test('the map\'s budget: a desktop keeps everything, a touch-first device and a page that was stopped get less (shell 0.6.0)', async () => {
  const {mapBudget, budgetPixelRatio, MAP_BUDGETS, capTerrainPool, watchContext, GUARDED_VERSION} = await import('../js/shell/maplibre-guard.js');
  const page = ({lean = '', coarse = false, fine = !coarse, memory, ratio = 2} = {}) => ({document: {documentElement: {dataset: lean ? {lean} : {}}}, navigator: {deviceMemory: memory}, devicePixelRatio: ratio,
    matchMedia: q => ({matches: q === '(pointer: coarse)' ? coarse : q === '(any-pointer: fine)' ? fine : false})});
  assert.equal(mapBudget(page()).level, 'full');
  assert.equal(mapBudget(page({coarse: true})).level, 'phone');
  assert.equal(mapBudget(page({coarse: true, fine: true})).level, 'full', 'a touch screen with a mouse is a desktop');
  assert.equal(mapBudget(page({memory: 4})).level, 'phone');
  assert.equal(mapBudget(page({memory: 8})).level, 'full');
  assert.equal(mapBudget(page({lean: 'recovered'})).level, 'recovered');
  assert.equal(mapBudget(page({lean: 'phone'})).level, 'phone');
  assert.equal(mapBudget(null).level, 'full');
  // A lean level never asks for more than the level above it.
  for (const key of ['tiles', 'cmRequests', 'terrainPool', 'cacheZoomLevels']) assert.ok(MAP_BUDGETS.recovered[key] <= MAP_BUDGETS.phone[key] && MAP_BUDGETS.phone[key] <= MAP_BUDGETS.full[key], key);
  assert.ok(MAP_BUDGETS.phone.radiusM > MAP_BUDGETS.recovered.radiusM && MAP_BUDGETS.full.radiusM === 0);
  assert.equal(MAP_BUDGETS.recovered.terrain, false);
  assert.equal(budgetPixelRatio(MAP_BUDGETS.full, page({ratio: 3})), undefined);
  assert.equal(budgetPixelRatio(MAP_BUDGETS.phone, page({ratio: 3})), 2);
  assert.equal(budgetPixelRatio(MAP_BUDGETS.phone, page({ratio: 1})), 1);
  assert.equal(budgetPixelRatio(MAP_BUDGETS.recovered, page({ratio: 3})), 1.5);

  // The terrain pool: only a fresh pool of the pinned MapLibre is capped.
  const pool = () => ({_size: 30, _objects: [], isFull() { return false; }});
  const fresh = {painter: {renderToTexture: {pool: pool()}}};
  assert.equal(capTerrainPool(fresh, 12), true);
  assert.equal(fresh.painter.renderToTexture.pool._size, 12);
  const used = {painter: {renderToTexture: {pool: {...pool(), _objects: [{}]}}}};
  assert.equal(capTerrainPool(used, 12), false);
  assert.equal(used.painter.renderToTexture.pool._size, 30);
  assert.equal(capTerrainPool({painter: {renderToTexture: {pool: pool()}}}, 12, '6.0.0'), false);
  assert.equal(capTerrainPool({painter: {renderToTexture: {pool: pool()}}}, 40), false);
  assert.equal(capTerrainPool({}, 12), false);
  assert.equal(capTerrainPool(fresh, 12, GUARDED_VERSION), false, 'already at the cap');

  // A lost context calls back once, a little later; a watch that was stopped never does.
  const emitter = () => { const on = {}; return {on: (n, f) => { on[n] = f; }, off: n => { delete on[n]; }, fire: n => on[n]?.()}; };
  let calls = 0;
  const map = emitter();
  watchContext(map, () => { calls++; }, {delay: 5});
  map.fire('webglcontextlost'); map.fire('webglcontextlost');
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(calls, 1);
  const other = emitter();
  watchContext(other, () => { calls++; }, {delay: 5})();
  other.fire('webglcontextlost');
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(calls, 1);
});

test('a demo without its own restart reloads once after a lost context, never twice in a lean tab (shell 0.6.0)', async () => {
  const {reloadOnContextLoss} = await import('../js/shell/maplibre-guard.js');
  const run = async lean => {
    const on = {}, sent = [];
    let reloads = 0;
    const win = {document: {documentElement: {dataset: lean ? {lean} : {}}}, CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init.detail; } },
      dispatchEvent: e => { sent.push(e); win.document.documentElement.dataset.lean = 'recovered'; }, location: {reload: () => { reloads++; }}};
    reloadOnContextLoss({on: (n, f) => { on[n] = f; }, off() {}}, win);
    const realTimeout = globalThis.setTimeout;
    on.webglcontextlost();
    await new Promise(resolve => realTimeout(resolve, 450));
    return {reloads, sent};
  };
  const first = await run('');
  assert.equal(first.reloads, 1);
  assert.deepEqual(first.sent.map(e => [e.type, e.detail.kind, e.detail.note]), [['citymeter:map-trouble', 'context-lost', 'reload']]);
  const again = await run('recovered');
  assert.equal(again.reloads, 0, 'a lean tab is not reloaded again');
  assert.equal(again.sent[0].detail.note, 'again');
});

test('phone controls: the control glyphs match their font, its record and the stylesheet (0.6.0)', () => {
  const bytes = readFileSync(new URL(`../${CONTROL_ICON_CONTRACT.file}`, import.meta.url));
  assert.equal(bytes.length, CONTROL_ICON_CONTRACT.bytes);
  assert.equal(sha256(bytes), CONTROL_ICON_CONTRACT.sha256);
  const record = JSON.parse(readFileSync(new URL(`../${CONTROL_ICON_CONTRACT.manifest}`, import.meta.url), 'utf8'));
  assert.deepEqual([record.file, record.bytes, record.sha256], ['material-controls-300.woff2', CONTROL_ICON_CONTRACT.bytes, CONTROL_ICON_CONTRACT.sha256]);
  assert.deepEqual(record.axes, {...CONTROL_ICON_CONTRACT.axes}, 'the LDS axes of interface icons: FILL 0, wght 300');
  assert.deepEqual(record.axes, {...NAV_ICON_CONTRACT.axes}, 'the same axes as the approved nav-7 subset');
  const glyphs = Object.fromEntries(Object.entries(record.glyphs).map(([role, g]) => [role, String.fromCodePoint(parseInt(g.codepoint.slice(2), 16))]));
  assert.deepEqual(glyphs, {...CONTROL_GLYPHS});
  assert.deepEqual(Object.values(record.glyphs).map(g => g.name), ['arrow_back', 'expand_more', 'help'], 'conventional symbols only (LDS ICON-01)');
  const css = readFileSync(new URL('../navigation.css', import.meta.url), 'utf8');
  assert.ok(css.includes(`material-controls-300.woff2?v=${CONTROL_ICON_CONTRACT.sha256.slice(0, 8)}`), 'the stylesheet address carries the font hash');
  assert.ok(css.includes(`material-nav-300.woff2?v=${NAV_ICON_CONTRACT.sha256.slice(0, 8)}`), 'nav-7 is unchanged');
  // Each glyph face is the first available font of its own box (U+0020 in its range), so a glyph stands in the middle.
  const ranges = [...css.matchAll(/unicode-range: ([^;]+);/g)].map(m => m[1].split(', '));
  assert.equal(ranges.length, 2);
  for (const range of ranges) assert.equal(range[0], 'U+0020');
  assert.deepEqual(ranges[1].slice(1), Object.values(record.glyphs).map(g => g.codepoint));
});

test('phone toolbar: one row, the lowest priority leaves first, the sheet opener and 3D never (0.6.0)', () => {
  assert.equal(TOOLBAR_PHONE_QUERY, PHONE_QUERY, 'one definition of a phone in portrait');
  const item = (id, width, pressed = false) => ({id, width, score: keepScore({id, pressed})});
  // The Hotel family in Thai: the five buttons fit 333 px (393 − 8 − 52), nothing leaves, no “more” button.
  const family = [item('mobile-panel', 44), item('fit-map', 74), item('country-map', 83), item('toggle-neighborhoods', 52, true), item('toggle-3d', 44, true)];
  assert.deepEqual(planToolbar(family, 333), []);
  // Grocery: two jumps and help beside the same four. Help leaves first, then the jumps, the later one first.
  const grocery = [item('mobile-panel', 44), item('fit-map', 74), item('country-map', 90), item('bangkok-map', 75), item('toggle-areas', 52, true), item('toggle-3d', 44, true), item('open-help', 52)];
  assert.deepEqual(planToolbar(grocery, 333), ['country-map', 'bangkok-map', 'open-help']);
  // A demo's own layer stays longer than a jump; the architect's view while it can be used stays longer than a jump too.
  const estate = [item('mobile-panel', 44), item('fit-map', 74), item('country-map', 83), item('toggle-around', 119, true), item('toggle-3d', 44, true)];
  assert.deepEqual(planToolbar(estate, 333), ['country-map', 'toggle-around']);
  assert.ok(keepScore({id: 'toggle-register', pressed: true}) > keepScore({id: 'toggle-eye', pressed: true}));
  assert.ok(keepScore({id: 'toggle-eye', pressed: true}) > keepScore({id: 'bangkok-map'}));
  // The row that is left always holds the “more” button too.
  const width = ids => grocery.filter(b => !ids.includes(b.id)).reduce((sum, b) => sum + b.width + 6, 0) + 44;
  assert.ok(width(planToolbar(grocery, 333)) <= 333);
  // The sheet opener and the 3D switch never leave, however narrow the row.
  const left = planToolbar(family, 120);
  assert.ok(!left.includes('mobile-panel') && !left.includes('toggle-3d'));
  assert.deepEqual(left, ['fit-map', 'country-map', 'toggle-neighborhoods']);
});

test('controls and type: 44 px targets and a caption floor at every width, a phone toolbar that never scrolls (0.6.0, LDS CTRL-01)', () => {
  const css = readFileSync(new URL('../navigation.css', import.meta.url), 'utf8');
  const start = css.indexOf('/* Controls and type (citymeter-shell 0.6.0');
  assert.ok(start > 0, 'navigation.css has the block');
  const block = css.slice(start), phoneAt = block.indexOf(`@media ${PHONE_QUERY} {`);
  assert.ok(phoneAt > 0, 'the phone composition is its own block');
  const every = block.slice(0, phoneAt), phone = block.slice(phoneAt);
  for (const target of ['.map-toolbar > button', '.insight-heading button', '.map-aha .btn', '.metric-switch button', '.sheet-links .link-button',
    '#filter-details > summary', '#close-mobile-panel', '.tabs button', '.pagination button', '#results .row-name', '#panel .ask-link', '.crumbs button.crumb']) {
    const rule = every.split('\n').find(line => line.includes(target) && line.includes('min-height'));
    assert.ok(rule && rule.includes('min-height: 44px'), `${target} is a 44 px target at every width`);
  }
  assert.ok(every.includes('.maplibregl-ctrl-group > button { width: 44px; height: 44px; }'), 'the map library\'s own buttons too');
  assert.ok(phone.includes('.map-toolbar > button#toggle-3d { width: 44px;'), '3D is a circle');
  assert.ok(phone.includes('.nav-icons-ready .map-toolbar > button#mobile-panel { width: 44px;'), 'the sheet opener is a symbol in a circle once its glyph has loaded');
  assert.ok(phone.includes('.map-toolbar[data-fit] { flex-wrap: nowrap; }') && !phone.includes('overflow-x: auto'), 'one row that never scrolls');
  // Caption (0.75rem) is the smallest text; a control shows label size (0.8125rem); 0 hides the words of a symbol-only control.
  for (const m of block.matchAll(/font-size: ([^;]+);/g)) assert.ok(['0', '.75rem', '.8125rem'].includes(m[1].trim()), `font-size ${m[1]}`);
  assert.ok(!/border-left|border-inline-start/.test(css), 'no coloured side rail (LDS LAYOUT-01)');
});

// ---- time (0.7.0): the period on view in the address, and the trend panel -------------------------------------------

test('t is the period on view: yyyy or yyyy-mm in the Christian era, after m, never a level; an invalid t is dropped', () => {
  assert.deepEqual([...SHARED_KEYS], ['d', 'at', 'e', 'n', 'z', 'part', 'm', 't', 'focus', 'cmp', 'view', 'v3d', 'cam', 'camx', 'lang']);
  assert.deepEqual([...LEVEL_KEYS], ['d', 'at', 'e', 'n'], 't replaces the history entry, like m');
  assert.deepEqual(parseTime('2026'), {year: 2026, month: 0});
  assert.deepEqual(parseTime('2026-10'), {year: 2026, month: 10});
  for (const bad of ['2569', '2569-10', '2026-13', '2026-00', '2026-1', '26-10', '2026/10', 'latest', '', null, undefined, 2026]) assert.equal(parseTime(bad), null, String(bad));
  assert.equal(formatTime({year: 2026, month: 3}), '2026-03');
  assert.equal(formatTime({year: 2026, month: 0}), '2026');
  const p = new URLSearchParams([['view3d', '0'], ['t', '2026-10'], ['m', 'count'], ['at', 'BKK'], ['d', 'hotel'], ['f.group', 'resort']]);
  assert.equal(serialize(p), 'd=hotel&at=BKK&m=count&t=2026-10&f.group=resort&view3d=0');
  const c = codec();
  const read = c.decode('d=hotel&at=BKK/D/1039&m=count&t=2026-10');
  assert.equal(read.own.get('t'), '2026-10');
  assert.equal(read.own.get('metric'), 'count', 't never takes the place of m');
  assert.equal(serialize(c.encode(read.own)), 'd=hotel&at=BKK/D/1039&m=count&t=2026-10');
  for (const bad of ['2569-10', 'x', '2026-13']) {
    const r = c.decode(`d=hotel&at=BKK&t=${bad}`);
    assert.equal(r.own.get('t'), null, bad);
    assert.equal(r.legacy, false);
    assert.equal(serialize(c.encode(r.own)), 'd=hotel&at=BKK', `${bad} leaves the address without a t`);
  }
  const own = new URLSearchParams([['province', 'BKK'], ['t', '2569']]);
  assert.equal(serialize(c.encode(own)), 'd=hotel&at=BKK', 'a Buddhist-era year never reaches the address');
  // every address without t reads and writes as before (the codec tests above are unchanged)
  assert.equal(serialize(c.encode(c.decode('?province=BKK&area=1039&hotel=HT-1&metric=count&view3d=0').own)), 'd=hotel&at=BKK/D/1039&e=hotel:HT-1&m=count&f.province=BKK&v3d=0');
});

test('t moves with the browser: replace, not push; the first commit keeps a valid t and drops an invalid one', () => {
  const w = fakeWindow('?d=hotel&at=BKK&t=2025');
  const nav = createNavigator(codec(), {win: w.win});
  const own = nav.read();
  assert.equal(own.get('t'), '2025');
  nav.commit(own);
  own.set('t', '2026-10');
  assert.equal(nav.commit(own), false, 'a new period replaces the entry');
  assert.equal(w.win.location.search, '?d=hotel&at=BKK&t=2026-10');
  const bad = fakeWindow('?d=hotel&at=BKK&t=2569');
  const nav2 = createNavigator(codec(), {win: bad.win});
  nav2.commit(nav2.read());
  assert.equal(bad.win.location.search, '?d=hotel&at=BKK');
});

/* The plan's worked examples (time-series plan §4.4), recomputed from their sources:
   students of OBEC schools (typeId 111) located in the area, CityMETER production school/info/lv0 and school/info/lv1
   of Khon Kaen, read 2026-12-12 11:58–11:59 +07:00 (SHA-256 840a6bd8… and 1040b868…), 2016–2026;
   visitors to Bangkok, Ministry of Tourism and Sports through the Administrative Area demo (data/provinces-data.json
   provinces.BKK.monthly.visitors, 2024-11 – 2026-10, preliminary from 2026-04). */
const OBEC = {
  TH: [6799240, 6801870, 6742683, 6619409, 6570579, 6583860, 6598439, 6522713, 6411154, 6302381, 6165852],
  KKN: [182401, 182137, 179807, 174972, 173622, 174031, 173617, 169712, 165240, 160681, 156577],
  'KKN/D/4001': [38529, 38851, 38571, 37732, 37746, 38582, 38389, 37893, 37695, 37843, 38136],
  'KKN/D/4018': [5163, 5053, 4993, 4953, 4882, 4646, 4487, 4348, 4148, 3951, 3804],
};
const BKK_VISITORS = [4990842, 5705200, 4788549, 4660225, 4645416, 4300436, 4406680, 4177945, 4596034, 4731637, 4574251, 5256980,
  5101509, 5700977, 4804054, 4979158, 5003513, 4294250, 4536642, 4246420, 4625344, 4658711, 4266238, 5070255];
const NAMES = {'KKN/D/4018': ['อ.ชนบท', 'Chonnabot'], 'KKN/D/4001': ['อ.เมืองขอนแก่น', 'Mueang Khon Kaen'], KKN: ['จ.ขอนแก่น', 'Khon Kaen'],
  TH: ['ทั้งประเทศ', 'Thailand'], BKK: ['กรุงเทพมหานคร', 'Bangkok'], UTI: ['จ.อุทัยธานี', 'Uthai Thani']};
const nameOf = (at, lang) => NAMES[at]?.[lang === 'en' ? 1 : 0] ?? at;
const stateOf = v => (v === null ? 'no_data' : v === 0 ? 'measured_zero' : 'measured');
const trendDoc = over => ({
  schema: TREND_SCHEMA,
  measure: {id: 'students-obec', th: 'นักเรียน สพฐ.', en: 'OBEC students', unit: 'คน', unitEn: 'students', denominator: null, kind: 'S1', additive: true},
  source: {name: 'CityMETER production · school', endpoint: 'school/info/lv1', retrievedAt: '2026-12-12T11:59+07:00', sha256: '1040b8683abbda2ef409e1450cc0db8bd5e2fe6efbc8031d1fc316b96c81113b'},
  time: {mode: 'YEAR', grain: 'year', start: '2016', end: '2026', preliminaryFrom: null, calendar: 'gregorian'},
  boundary: {level: 'D', version: 'CityMETER production base'},
  segments: [{id: 'obec', from: '2016', to: '2026', definition: 'นักเรียนในโรงเรียนสังกัด สพฐ.'}],
  areas: Object.fromEntries(Object.entries(OBEC).map(([at, values]) => [at, values.map((v, i) => [String(2016 + i), v, stateOf(v)])])),
  parents: {'KKN/D/4018': 'KKN', 'KKN/D/4001': 'KKN', KKN: 'TH'},
  display: {chart: 'line', transform: 'index', scale: 'landometer-series-10-v8', question: 'นักเรียนในอำเภอเปลี่ยนไปอย่างไรเทียบกับจังหวัดและประเทศ', questionEn: 'How have students changed against the province and the country', table: true},
  direction: {rule: 'yearly-first-last', flatPct: 2, consistency: [80, 60]},
  ...over,
});
const visitorsDoc = (values = BKK_VISITORS, over = {}) => ({
  ...trendDoc(),
  measure: {id: 'visitors', th: 'ผู้เยี่ยมเยือน', en: 'Visitors', unit: 'คน-ครั้ง', unitEn: 'visits', denominator: null, kind: 'S1', additive: true},
  source: {name: 'กระทรวงการท่องเที่ยวและกีฬา', file: 'data/provinces-data.json', retrievedAt: '2026-12-12T11:52+07:00', sha256: '36f52a96186b8524ab7d2c9a3aed12ef09b36531fe5353ba323ea2beda2b306d'},
  time: {mode: 'MONTH', grain: 'month', start: '2024-11', end: '2026-11', preliminaryFrom: '2026-04', calendar: 'gregorian'},
  boundary: {level: 'province', version: 'CityMETER production base · 77 จังหวัด'},
  segments: [],
  areas: {BKK: [...values.map((v, i) => [shiftPeriod('2024-11', i), v, stateOf(v)]), ['2026-11', null, 'not_yet']]},
  parents: {},
  display: {chart: 'line', transform: 'none', scale: 'landometer-series-10-v8', question: 'ผู้เยี่ยมเยือนกรุงเทพฯ ใน 12 เดือนล่าสุดเพิ่มหรือลดจาก 12 เดือนก่อนหน้า', table: true},
  direction: {rule: 'monthly-12v12', flatPct: 2, minMeasured: 22, consistency: [80, 60]},
  ...over,
});

test('trend: the four yearly worked examples read as the plan says (latest year against the first of the window)', () => {
  const doc = trendDoc();
  const expect = {
    'KKN/D/4018': [5163, 3804, '−26.3%', 'ลดลง 10 ใน 10 ปี', 'ลดลง · ต่อเนื่อง'],
    'KKN/D/4001': [38529, 38136, '−1.0%', 'ลดลง 5 · เพิ่ม 5', 'ทรงตัว'],
    KKN: [182401, 156577, '−14.2%', 'ลดลง 9 ใน 10 ปี', 'ลดลง · ต่อเนื่อง'],
    TH: [6799240, 6165852, '−9.3%', 'ลดลง 7 ใน 10 ปี', 'ลดลง · เป็นส่วนใหญ่'],
  };
  for (const [at, [from, to, pct, counts, label]] of Object.entries(expect)) {
    const d = direction(doc, at, {chip: '10y'});
    assert.deepEqual([d.base.value, d.latest.value, pctText(d.pct), countsText(d), directionLabel(d)], [from, to, pct, counts, label], at);
    assert.deepEqual(direction(doc, at), d, `${at}: ทั้งหมด is the same ten years here`);
  }
  assert.equal(directionLabel(direction(doc, 'TH'), 'en'), 'Down · mostly');
  assert.equal(countsText(direction(doc, 'KKN/D/4001'), 'en'), 'down 5 · up 5');
  // a shorter window reads its own first year
  const five = direction(doc, 'KKN/D/4018', {chip: '5y'});
  assert.deepEqual([five.base.start, five.latest.end, five.steps.total, pctText(five.pct)], ['2021', '2026', 5, '−18.1%']);
});

test('trend: the sentence reads measured → the parent over the same years → the reading, พ.ศ. in Thai and ค.ศ. in English', () => {
  const doc = trendDoc();
  assert.equal(summaryText(doc, 'KKN/D/4018', {chip: '10y', nameOf}),
    'อ.ชนบท · นักเรียน สพฐ.: 3,804 คนในปี 2569 จาก 5,163 คนในปี 2559 (−26.3%) · จ.ขอนแก่นช่วงเดียวกัน −14.2% · ลดลง · ต่อเนื่อง: ลดลง 10 ใน 10 ปี');
  assert.equal(summaryText(doc, 'KKN/D/4001', {nameOf}),
    'อ.เมืองขอนแก่น · นักเรียน สพฐ.: 38,136 คนในปี 2569 จาก 38,529 คนในปี 2559 (−1.0%) · จ.ขอนแก่นช่วงเดียวกัน −14.2% · ทรงตัว (เกณฑ์ ±2%): ลดลง 5 · เพิ่ม 5');
  assert.equal(summaryText(doc, 'TH', {nameOf, lang: 'en'}),
    'Thailand · OBEC students: 6.17 million students in 2026, from 6.80 million in 2016 (−9.3%) · Down · mostly: down in 7 of 10 years');
  assert.equal(summaryText(doc, 'KKN', {nameOf, chip: '5y'}),
    'จ.ขอนแก่น · นักเรียน สพฐ.: 156,577 คนในปี 2569 จาก 174,031 คนในปี 2564 (−10.0%) · ทั้งประเทศช่วงเดียวกัน −6.3% · ลดลง · ต่อเนื่อง: ลดลง 5 ใน 5 ปี');
});

test('trend: the monthly worked example — Bangkok visitors are ทรงตัว, 7 of 12 months above a year earlier, 7 preliminary', () => {
  const doc = visitorsDoc();
  const d = direction(doc, 'BKK');
  assert.deepEqual([d.latest.value, d.base.value, pctText(d.pct), d.state, d.steps.up, d.steps.total, d.prelim, d.pairs], [57287071, 56834195, '+0.8%', 'flat', 7, 12, 7, 12]);
  assert.deepEqual(direction(doc, 'BKK', {chip: '1y'}), d, 'a monthly reading is always the latest 12 months against the 12 before');
  assert.equal(countsText(d), 'สูงกว่าเดือนเดียวกันของปีก่อน 7 ใน 12 เดือน');
  assert.equal(summaryText(doc, 'BKK', {nameOf}),
    'กรุงเทพมหานคร · ผู้เยี่ยมเยือน: 12 เดือนล่าสุด (พ.ย. 2568 – ต.ค. 2569) 57.29 ล้าน คน-ครั้ง จาก 56.83 ล้าน ใน 12 เดือนก่อน (+0.8%) · ทรงตัว (เกณฑ์ ±2%): สูงกว่าเดือนเดียวกันของปีก่อน 7 ใน 12 เดือน · มีตัวเลขเบื้องต้น 7 เดือน');
  assert.equal(summaryText(doc, 'BKK', {nameOf, lang: 'en'}),
    'Bangkok · Visitors: latest 12 months (Nov 2025 – Oct 2026) 57.29 million visits, from 56.83 million in the 12 months before (+0.8%) · Flat (within ±2%): above the same month a year earlier in 7 of 12 months · 7 preliminary months');
});

test('trend: a monthly reading needs 22 of 24 measured months and compares a month only with a measured same month', () => {
  const two = [...BKK_VISITORS];
  two[0] = null; two[13] = null; // Nov 2024 (the earlier year) and Dec 2025 (the latest year): two different months
  const d = direction(visitorsDoc(two), 'BKK');
  assert.equal(d.pairs, 10);
  assert.equal(d.latest.value, BKK_VISITORS.slice(12).reduce((s, v, k) => (k === 0 || k === 1 ? s : s + v), 0));
  assert.match(summaryText(visitorsDoc(two), 'BKK', {nameOf}), / · เทียบ 10 เดือนที่มีค่าทั้งสองปี$/);
  const three = [...two];
  three[5] = null;
  const r = direction(visitorsDoc(three), 'BKK');
  assert.deepEqual([r.state, r.reason, r.measured], ['insufficient', 'few', 21]);
  assert.equal(reasonText(r), 'มีค่าที่วัดได้ 21 จาก 24 เดือน ต้องการอย่างน้อย 22');
  assert.equal(badgeHtml(r), '<p class="trend-badge" data-trend="insufficient"><span class="trend-word">ข้อมูลยังไม่พอ</span><span class="trend-counts">มีค่าที่วัดได้ 21 จาก 24 เดือน ต้องการอย่างน้อย 22</span></p>');
  assert.match(summaryText(visitorsDoc(three), 'BKK', {nameOf}), /^กรุงเทพมหานคร · ผู้เยี่ยมเยือน: ล่าสุด 5\.07 ล้าน คน-ครั้ง \(ต\.ค\. 2569 เบื้องต้น\) · ข้อมูลยังไม่พอ: /);
});

test('trend: EVID-05 — a missing year stops a yearly reading, is never drawn or tabled as 0, and a measured zero stays 0', () => {
  const doc = trendDoc();
  doc.areas['KKN/D/4018'][4] = ['2020', null, 'no_data'];
  const d = direction(doc, 'KKN/D/4018', {chip: '10y'});
  assert.deepEqual([d.state, d.reason, d.missing], ['insufficient', 'gap', ['2020']]);
  assert.equal(reasonText(d), 'ไม่มีค่าที่วัดได้ใน 2563');
  assert.equal(direction(doc, 'KKN/D/4018', {chip: '5y'}).state, 'down', 'a window after the gap still reads');
  const table = tableHtml(doc, 'KKN/D/4018', {nameOf, compare: []});
  assert.match(table, /<td data-state="no_data">ไม่มีข้อมูล<\/td>/);
  assert.doesNotMatch(table, />0<\/td>/);
  const svg = chartHtml(doc, 'KKN/D/4018', {nameOf, compare: []}).match(/<svg class="trend-svg"[\s\S]*?<\/svg>/)[0];
  assert.equal(svg.match(/class="trend-line"/g).length, 2, 'two lines, never one across the missing year');
  doc.areas['KKN/D/4018'][4] = ['2020', 0, 'measured_zero'];
  assert.match(tableHtml(doc, 'KKN/D/4018', {nameOf, compare: []}), /<td data-state="measured_zero">0<\/td>/);
  for (const [state, th, en] of [['no_data', 'ไม่มีข้อมูล', 'No data'], ['out_of_scope', 'นอกขอบเขตข้อมูล', 'Out of scope'], ['suppressed', 'ปิดค่า', 'Suppressed'], ['not_yet', 'ยังไม่ถึงรอบข้อมูล', 'Not yet available']]) {
    assert.deepEqual([cellText({state, value: null}, 'th'), cellText({state, value: null}, 'en')], [th, en], state);
  }
  assert.equal(cellText(undefined), 'ไม่มีข้อมูล', 'a period without a row is no data, not 0');
});

test('trend: nothing is drawn after the last measured period; the table still says what is not yet in', () => {
  const doc = visitorsDoc();
  assert.equal(windowOf(doc, 'BKK').end, '2026-10');
  const chart = chartHtml(doc, 'BKK', {nameOf});
  assert.match(chart, /<div class="trend-x" aria-hidden="true"><span>พ\.ย\. 2567<\/span><span>ต\.ค\. 2569<\/span><\/div>/);
  assert.match(chart, /class="trend-prelim"/);
  assert.match(chart, /แถบจาง: ตัวเลขเบื้องต้นตั้งแต่ เม\.ย\. 2569/);
  const table = tableHtml(doc, 'BKK', {nameOf});
  assert.match(table, /<tr><th scope="row">พ\.ย\. 2569<\/th><td data-state="not_yet">ยังไม่ถึงรอบข้อมูล<\/td><\/tr>/);
  assert.match(table, /<th scope="row">ต\.ค\. 2569 <span class="trend-prelim-mark">เบื้องต้น<\/span><\/th><td data-state="measured">5,070,255<\/td>/);
});

test('trend: one line per definition — chips stay inside the latest one, ทั้งหมด draws each with a break', () => {
  // synthetic values: a definition change in 2022 that adds schools of other kinds
  const doc = trendDoc({
    segments: [{id: 'obec', from: '2016', to: '2021', definition: 'สพฐ. เท่านั้น'}, {id: 'all', from: '2022', to: '2026', definition: 'ทุกสังกัด'}],
    areas: {KKN: [100, 98, 97, 95, 94, 93, 160, 158, 157, 155, 150].map((v, i) => [String(2016 + i), v, 'measured'])}, parents: {},
  });
  assert.deepEqual(chipsOf(doc, 'KKN'), ['1y', 'all']);
  const d = direction(doc, 'KKN');
  assert.deepEqual([d.base.start, d.latest.end, d.steps.total, directionLabel(d)], ['2022', '2026', 4, 'ลดลง · ต่อเนื่อง']);
  assert.deepEqual([direction(doc, 'KKN', {span: {start: '2020', end: '2026'}}).reason], ['break']);
  const chart = chartHtml(doc, 'KKN', {nameOf});
  assert.equal(chart.match(/<svg class="trend-svg"[\s\S]*?<\/svg>/)[0].match(/class="trend-line"/g).length, 2);
  assert.equal(chart.match(/class="trend-break"/g).length, 1);
  assert.match(chart, /เส้นประแนวตั้ง: นิยามเปลี่ยนตั้งแต่ 2565 \(ทุกสังกัด\) จึงไม่ต่อเส้น/);
  assert.equal(chipsHtml(doc, 'KKN', {chip: 'all'}), '<div class="trend-chips" role="group" aria-label="ช่วงเวลา"><button type="button" class="trend-chip" data-trend-chip="1y" aria-pressed="false">1 ปี</button><button type="button" class="trend-chip" data-trend-chip="all" aria-pressed="true">ทั้งหมด</button></div>');
});

test('trend: S3 parts stack above and below the line, the net needs every part, a month without a row is no data', () => {
  const doc = visitorsDoc(undefined, {
    measure: {id: 'factory-flows', th: 'โรงงานเริ่มและเลิก', en: 'Factories started and closed', unit: 'แห่ง', unitEn: 'factories', denominator: null, kind: 'S3', additive: true,
      parts: [{id: 'start', th: 'เริ่ม', en: 'Started', sign: 1}, {id: 'cancel', th: 'เลิก', en: 'Closed', sign: -1}]},
    time: {mode: 'MONTH', grain: 'month', start: '2024-01', end: '2024-04', preliminaryFrom: null, calendar: 'gregorian'},
    areas: {UTI: [['2024-01', 5, 'measured', 'start'], ['2024-01', 2, 'measured', 'cancel'], ['2024-02', 3, 'measured', 'start'], ['2024-02', null, 'no_data', 'cancel'],
      ['2024-03', 0, 'measured_zero', 'start'], ['2024-03', 0, 'measured_zero', 'cancel'], ['2024-04', 4, 'measured', 'start'], ['2024-04', 1, 'measured', 'cancel']]},
    display: {chart: 'inout', transform: 'none', table: true},
  });
  assert.deepEqual(seriesOf(doc, 'UTI').map(p => [p.period, p.value, p.state]), [['2024-01', 3, 'measured'], ['2024-02', null, 'no_data'], ['2024-03', 0, 'measured_zero'], ['2024-04', 3, 'measured']]);
  assert.deepEqual([direction(doc, 'UTI').reason, direction(doc, 'UTI').measured], ['few', 3]);
  const chart = chartHtml(doc, 'UTI', {nameOf});
  assert.match(chart, /data-chart="inout"/);
  assert.match(chart, /class="trend-missing" data-state="no_data"/);
  assert.match(chart, /เลิก \(ใต้เส้น\)/);
  assert.match(summaryText(doc, 'UTI', {nameOf}), /^จ\.อุทัยธานี · โรงงานเริ่มและเลิก \(สุทธิ\): ล่าสุด 3 แห่ง \(เม\.ย\. 2567\) · ข้อมูลยังไม่พอ: /);
  assert.match(summaryText(doc, 'UTI', {nameOf, part: 'start'}), /^จ\.อุทัยธานี · โรงงานเริ่มและเลิก: ล่าสุด 4 แห่ง/);
  assert.match(tableHtml(doc, 'UTI', {nameOf}), /<th scope="col">เริ่ม<\/th><th scope="col">เลิก<\/th><th scope="col">สุทธิ<\/th>/);
});

test('trend: every chart kind draws marks only (no text, no colour value) with a role, a label and HTML labels around it', () => {
  for (const kind of ['line', 'bars', 'season', 'events']) {
    const doc = visitorsDoc();
    doc.display.chart = kind;
    const html = chartHtml(doc, 'BKK', {nameOf});
    assert.match(html, new RegExp(`<figure class="trend-figure" data-chart="${kind}">`), kind);
    const svg = html.match(/<svg class="trend-svg"[\s\S]*?<\/svg>/)[0];
    assert.doesNotMatch(svg, /<text|font-size|#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|opacity/i, kind);
    assert.match(svg, /role="img" aria-label="กรุงเทพมหานคร · ผู้เยี่ยมเยือน: /, kind);
  }
  const season = visitorsDoc();
  season.display.chart = 'season';
  assert.equal(chipsHtml(season, 'BKK'), '', 'a season chart is always the latest 12 months: no chips');
});

test('trend: the badge is an arrow, a signed figure, a word and its counts in one neutral style', () => {
  const doc = trendDoc();
  assert.equal(badgeHtml(direction(doc, 'KKN/D/4018')), '<p class="trend-badge" data-trend="down"><span class="trend-arrow" aria-hidden="true">▼</span><span class="trend-change data-number">−26.3%</span><span class="trend-word">ลดลง · ต่อเนื่อง</span><span class="trend-counts">ลดลง 10 ใน 10 ปี</span></p>');
  assert.match(badgeHtml(direction(visitorsDoc(), 'BKK'), {lang: 'en'}), /<span class="trend-arrow" aria-hidden="true">◆<\/span><span class="trend-change data-number">\+0\.8%<\/span><span class="trend-word">Flat<\/span>/);
});

test('trend: the panel reads question → sentence → chart → badge → source → table → chips, and every chart has its table', () => {
  for (const [doc, at] of [[trendDoc(), 'KKN/D/4018'], [visitorsDoc(), 'BKK']]) {
    const html = panelHtml(doc, at, {nameOf});
    const order = ['trend-question', 'trend-summary', 'trend-figure', 'trend-badge', 'trend-source', 'trend-table-fold', 'trend-chips'].map(c => html.indexOf(`class="${c}`));
    assert.ok(order.every((v, i) => v > -1 && (i === 0 || v > order[i - 1])), `${at}: ${order}`);
    assert.match(html, /<details class="trend-table-fold"><summary>ดูเป็นตาราง<\/summary><table class="trend-table">/);
    assert.match(html, /^<section class="trend" data-schema="citymeter-trend\/1" data-measure="[a-z-]+" data-scale="landometer-series-10-v8">/);
  }
  assert.equal(sourceHtml(trendDoc()), '<p class="trend-source">นักเรียน สพฐ. · CityMETER production · school · 2559 – 2569 · อ่าน 12 ธ.ค. 2569 · CityMETER production base</p>');
  assert.equal(sourceHtml(visitorsDoc(), {lang: 'en'}), '<p class="trend-source">Visitors · กระทรวงการท่องเที่ยวและกีฬา · Nov 2024 – Nov 2026, preliminary from Apr 2026 · read 12 Dec 2026 · CityMETER production base · 77 จังหวัด</p>');
});

test('trend: labels — พ.ศ. on Thai pages, ค.ศ. in English; numbers with a true minus sign', () => {
  assert.deepEqual([periodLabel('2026'), periodLabel('2026', 'en'), periodLabel('2026-10'), periodLabel('2026-10', 'en')], ['2569', '2026', 'ต.ค. 2569', 'Oct 2026']);
  assert.equal(dateLabel('2026-12-12T11:58+07:00'), '12 ธ.ค. 2569');
  assert.deepEqual([shiftPeriod('2026-01', -1), shiftPeriod('2026-12', 1), shiftPeriod('2026', -10)], ['2025-12', '2027-01', '2016']);
  assert.deepEqual([pctText(-26.34), pctText(0.04), pctText(2)], ['−26.3%', '0.0%', '+2.0%']);
  assert.deepEqual([compactText(57287071), compactText(57287071, 'en'), compactText(-12345)], ['57.29 ล้าน', '57.29 million', '−12,345']);
});

test('trend.css and trend.js write no colour value, position nothing over the map, use only tokens every theme defines', () => {
  const js = readFileSync(new URL('../js/shell/trend.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../trend.css', import.meta.url), 'utf8');
  const theme = readFileSync(new URL('../assets/theme.css', import.meta.url), 'utf8');
  assert.doesNotMatch(js, /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-zA-Z;])|rgba?\(|hsla?\(/);
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|opacity|position\s*:|z-index|inset\s*:/);
  for (const m of css.matchAll(/var\((--[a-z0-9-]+)\)/g)) {
    if (m[1].startsWith('--trend-')) continue;
    assert.match(theme, new RegExp(`${m[1]}\\s*:`), `${m[1]} is defined in assets/theme.css`);
  }
  for (const m of css.matchAll(/font-size: ([^;]+);/g)) assert.ok(['.75rem', '.8125rem', '.875rem', '.9375rem'].includes(m[1].trim()), `font-size ${m[1]} is caption or larger`);
  for (const m of css.matchAll(/font: \d+ ([^/]+)\//g)) assert.ok(['.75rem', '1rem'].includes(m[1].trim()), `font ${m[1]}`);
  assert.match(css, /\.trend-chip \{ min-width: 44px; min-height: 44px;/, 'a chip is a 44 px target (CTRL-01)');
  assert.match(css, /\.trend-table-fold > summary \{[^}]*min-height: 44px;/);
  assert.ok(!/border-left|border-inline-start/.test(css), 'no coloured side rail (LDS LAYOUT-01)');
});

/* ---------- shell 0.7.1: data that is slow to arrive ---------- */

/** The launch card in a stand-in page that counts reloads; `seed` fills sessionStorage. */
function launchCard({seed = {}} = {}) {
  const listeners = {};
  const m = new Map(Object.entries(seed));
  const session = {getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k)};
  const node = () => ({dataset: {}, style: {}, setAttribute() {}, appendChild() {}, append() {}, addEventListener() {}, remove() {}});
  const root = {dataset: {}, style: {}, lang: 'th'};
  let reloads = 0;
  const win = {
    location: {search: '', hash: '', protocol: 'https:', origin: 'https://example.test', pathname: '/school/', href: 'https://example.test/school/', reload: () => { reloads += 1; }},
    localStorage: {getItem: () => null, setItem() {}, removeItem() {}}, sessionStorage: session, matchMedia: () => ({matches: false}),
    addEventListener: (name, fn) => { (listeners[name] ||= []).push(fn); }, dispatch: (name, detail) => (listeners[name] || []).forEach(fn => fn({detail})),
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, performance: {mark() {}}, navigator: {userAgent: 'test'}, innerWidth: 393, innerHeight: 659, devicePixelRatio: 3,
  };
  const doc = {
    currentScript: {dataset: {public: 'https://example.test/school/', name: 'Test', themeKey: 'citymeter-test-theme'}}, documentElement: root, head: node(), body: null, visibilityState: 'visible',
    querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: node, createElementNS: node, addEventListener() {},
  };
  const source = readFileSync(new URL('launch.js', SHELL), 'utf8');
  new Function('window', 'document', 'URL', 'URLSearchParams', 'MutationObserver', 'CustomEvent', source)(win, doc, URL, URLSearchParams, class { observe() {} disconnect() {} }, class {});
  return {root, reloads: () => reloads, dispatch: win.dispatch, retryMark: () => m.get('citymeter-launch-retry:/school/')};
}

test('data that does not arrive, or a page that does not start in time, reloads the page once; a 4xx or a wrong file shows the card (shell 0.7.1)', () => {
  for (const detail of [{phase: 'data', resource: 'data/schools.json'}, {phase: 'data', status: 503}, {phase: 'data', status: 0}, {phase: 'startup-timeout'}]) {
    const card = launchCard();
    card.dispatch('citymeter:load-error', {message: 'x', ...detail});
    assert.equal(card.reloads(), 1, JSON.stringify(detail));
    assert.equal(card.root.dataset.launchState, 'retry');
    assert.ok(Number(card.retryMark()) > 0, 'the retry is marked for this page');
  }
  for (const detail of [{phase: 'data', status: 404}, {phase: 'data-schema'}, {phase: 'startup', resource: 'data/schools.json'}, {message: 'x'}]) {
    const card = launchCard();
    card.dispatch('citymeter:load-error', {message: 'x', ...detail});
    assert.equal(card.reloads(), 0, JSON.stringify(detail));
    assert.equal(card.root.dataset.launchState, 'error');
  }
  // the second try that fails within ten minutes shows the card: once at most, however long each try waits
  const again = launchCard({seed: {'citymeter-launch-retry:/school/': String(Date.now() - 4 * 60 * 1000)}});
  again.dispatch('citymeter:load-error', {message: 'x', phase: 'data'});
  assert.equal(again.reloads(), 0);
  assert.equal(again.root.dataset.launchState, 'error');
  const later = launchCard({seed: {'citymeter-launch-retry:/school/': String(Date.now() - 11 * 60 * 1000)}});
  later.dispatch('citymeter:load-error', {message: 'x', phase: 'data'});
  assert.equal(later.reloads(), 1, 'a failure on another visit, ten minutes later, may retry again');
});

test('the launch card waits three minutes for the page to start, and ten minutes between retries (shell 0.7.1)', () => {
  const launch = readFileSync(new URL('launch.js', SHELL), 'utf8');
  assert.match(launch, /const RETRY_WINDOW_MS=600000,STARTUP_MS=180000;/);
  assert.ok(launch.includes("'No citymeter:ready event received within 180 seconds.'}),STARTUP_MS);"));
  assert.ok(!/received within 60 seconds/.test(launch));
  assert.ok(launch.includes("'No citymeter:ready event received within 180 seconds of '+progress}),STARTUP_MS);"), 'a longer load (citymeter:progress) waits as long');
  assert.ok(!/,180000\)|,60000\)/.test(launch), 'one constant for the wait');
  const css = readFileSync(new URL('../../trend.css', SHELL), 'utf8');
  assert.match(css, /\.trend-table-fold \{ min-width: 0; overflow-x: auto; \}/, 'a wide table scrolls inside its fold');
});

// ---- 0.7.2: a stock, a definition in English, bars inside the chart ---------------------------------------------------

/* Registered population is a level, not a count per month: twelve monthly levels are never added up. Synthetic monthly
   levels of one province, 24 months; the same months read as a count per period give the same change and counts. */
const LEVELS = Array.from({length: 24}, (_, i) => 1806000 - i * 300 + (i % 3) * 17);
const stockDoc = (over = {}) => visitorsDoc(LEVELS, {
  measure: {id: 'population', th: 'คนในทะเบียน', en: 'Registered population', unit: 'คน', unitEn: 'people', denominator: null, kind: 'S1', additive: true, stock: true},
  time: {mode: 'MONTH', grain: 'month', start: '2024-11', end: '2026-11', preliminaryFrom: null, calendar: 'gregorian'},
  ...over,
});

test('trend: a stock is read by its 12-month averages, never a sum of levels; the change and the counts are a total\'s (0.7.2)', () => {
  const doc = stockDoc();
  const d = direction(doc, 'BKK');
  const flow = direction({...doc, measure: {...doc.measure, stock: false}}, 'BKK');
  const avg = a => a.reduce((s, v) => s + v, 0) / a.length;
  assert.deepEqual([d.stock, d.base.value, d.latest.value], [true, avg(LEVELS.slice(0, 12)), avg(LEVELS.slice(12))]);
  assert.deepEqual([flow.stock, flow.base.value, flow.latest.value], [false, LEVELS.slice(0, 12).reduce((s, v) => s + v, 0), LEVELS.slice(12).reduce((s, v) => s + v, 0)]);
  assert.deepEqual([pctText(d.pct), d.state, countsText(d), badgeHtml(d)], [pctText(flow.pct), flow.state, countsText(flow), badgeHtml(flow)], 'the same reading either way');
  const th = summaryText(doc, 'BKK', {nameOf});
  assert.match(th, /^กรุงเทพมหานคร · คนในทะเบียน: เฉลี่ย 12 เดือนล่าสุด \(พ\.ย\. 2568 – ต\.ค\. 2569\) 1\.80 ล้าน คน จาก 1\.80 ล้าน ใน 12 เดือนก่อน \(−0\.2%\) · ทรงตัว/);
  assert.match(summaryText(doc, 'BKK', {nameOf, lang: 'en'}), /^Bangkok · Registered population: average of the latest 12 months \(Nov 2025 – Oct 2026\) 1\.80 million people, from 1\.80 million over the 12 months before \(−0\.2%\)/);
  assert.doesNotMatch(th, /21\.|ล้าน คน จาก 21/, 'never twelve levels added up');
  // below a million the average is said as a whole number of people; a level with a fraction keeps one decimal
  const small = stockDoc({areas: {BKK: LEVELS.map((v, i) => [shiftPeriod('2024-12', i), Math.round(v / 40), 'measured'])}});
  assert.match(summaryText(small, 'BKK', {nameOf}), /เฉลี่ย 12 เดือนล่าสุด \(ธ\.ค\. 2568 – พ\.ย\. 2569\) 45,019 คน จาก 45,109 ใน 12 เดือนก่อน/);
  const share = stockDoc({measure: {...stockDoc().measure, unit: '%', unitEn: '%'}, areas: {BKK: LEVELS.map((v, i) => [shiftPeriod('2024-12', i), (v - 1790000) / 100, 'measured'])}});
  assert.match(summaryText(share, 'BKK', {nameOf}), /เฉลี่ย 12 เดือนล่าสุด \([^)]+\) 107\.7 % จาก 143\.7 ใน 12 เดือนก่อน/, 'a level with a fraction keeps one decimal');
});

test('trend: a break says its new definition in the page language; without an English one the English note names only the date (0.7.2)', () => {
  const segments = [{id: 'obec', from: '2016', to: '2021', definition: 'สพฐ. เท่านั้น'}, {id: 'all', from: '2022', to: '2026', definition: 'ทุกสังกัด', definitionEn: 'every jurisdiction'}];
  const areas = {KKN: [100, 98, 97, 95, 94, 93, 160, 158, 157, 155, 150].map((v, i) => [String(2016 + i), v, 'measured'])};
  const doc = trendDoc({segments, areas, parents: {}});
  assert.match(chartHtml(doc, 'KKN', {nameOf}), /เส้นประแนวตั้ง: นิยามเปลี่ยนตั้งแต่ 2565 \(ทุกสังกัด\) จึงไม่ต่อเส้น/);
  assert.match(chartHtml(doc, 'KKN', {nameOf, lang: 'en'}), /Dashed rule: the definition changes from 2022 \(every jurisdiction\); the lines are not joined/);
  const bare = trendDoc({segments: segments.map(({definitionEn, ...s}) => s), areas, parents: {}});
  const en = chartHtml(bare, 'KKN', {nameOf, lang: 'en'});
  assert.match(en, /Dashed rule: the definition changes from 2022; the lines are not joined/);
  assert.doesNotMatch(en.replace(/aria-label="[^"]*"/g, ''), /ทุกสังกัด/, 'no Thai definition on an English page');
});

test('trend: every bar stands inside the chart, however few periods there are — yearly bars and S3 stacks over one year (0.7.2)', () => {
  const inside = (html, label) => {
    const svg = html.match(/<svg class="trend-svg"[\s\S]*?<\/svg>/)[0];
    const bars = [...svg.matchAll(/<rect class="trend-(?:bar|missing|zero)[^"]*"[^>]* x="([\d.-]+)"[^>]* width="([\d.]+)"/g)];
    assert.ok(bars.length, label);
    for (const [, x, w] of bars) assert.ok(Number(x) >= 0 && Number(x) + Number(w) <= 600, `${label}: ${x} + ${w}`);
  };
  for (const n of [1, 2, 8, 11]) {
    const years = Array.from({length: n}, (_, i) => String(2026 - n + 1 + i));
    const doc = trendDoc({areas: {KKN: years.map((y, i) => [y, 1000 + i * 10, 'measured'])}, parents: {}, time: {mode: 'YEAR', grain: 'year', start: years[0], end: years.at(-1), preliminaryFrom: null, calendar: 'gregorian'},
      segments: [{id: 'all', from: years[0], to: years.at(-1), definition: 'ทั้งหมด'}]});
    doc.display.chart = 'bars';
    inside(chartHtml(doc, 'KKN', {nameOf}), `${n} years`);
  }
  const months = Array.from({length: 21}, (_, i) => shiftPeriod('2023-08', i));
  const flows = visitorsDoc(undefined, {
    measure: {id: 'factory-flows', th: 'โรงงานเริ่มและเลิก', en: 'Factories started and closed', unit: 'แห่ง', unitEn: 'factories', denominator: null, kind: 'S3', additive: true,
      parts: [{id: 'start', th: 'เริ่ม', en: 'Started', sign: 1}, {id: 'cancel', th: 'เลิก', en: 'Closed', sign: -1}]},
    time: {mode: 'MONTH', grain: 'month', start: '2023-08', end: '2025-04', preliminaryFrom: null, calendar: 'gregorian'},
    areas: {UTI: months.flatMap((m, i) => [[m, 5 + (i % 4), 'measured', 'start'], [m, 1 + (i % 3), 'measured', 'cancel']])},
    display: {chart: 'inout', transform: 'none', table: true},
  });
  inside(chartHtml(flows, 'UTI', {nameOf}), 'S3 ทั้งหมด');
  inside(chartHtml(flows, 'UTI', {nameOf, chip: '1y'}), 'S3 1 ปี');
});

// ---- 0.7.3: the vertical axis and the values of each period -------------------------------------------------------------

test('trend: the axis takes at most four round values that cover the data; bars keep 0, counts never take a fractional step (0.7.3)', () => {
  const cases = [
    [[0, 2381, {zero: true, integer: true}], [0, 1000, 2000, 3000]],
    [[97.6, 101.3], [96, 98, 100, 102]],
    [[-127, 206, {zero: true, integer: true}], [-200, 0, 200, 400]],
    [[1686355, 1757961, {integer: true}], [1650000, 1700000, 1750000, 1800000]],
    [[0, 5, {zero: true, integer: true}], [0, 2, 4, 6]],
    [[0, 1, {zero: true, integer: true}], [0, 1]],
    [[0, 0, {zero: true, integer: true}], [0, 1]],
  ];
  for (const [[lo, hi, opts], want] of cases) {
    const t = niceTicks(lo, hi, opts);
    assert.deepEqual(t.values, want, `${lo}…${hi}`);
    assert.ok(t.values.length <= 4 && t.lo <= Math.min(lo, hi) && t.hi >= Math.max(lo, hi));
    assert.ok([1, 2, 2.5, 5].includes(Number((t.step / 10 ** Math.floor(Math.log10(t.step))).toFixed(6))), `round step ${t.step}`);
  }
  assert.deepEqual(tickLabels([0, 1000, 2000, 3000], 1000), ['0', '1,000', '2,000', '3,000']);
  assert.deepEqual(tickLabels([1650000, 1700000, 1750000, 1800000], 50000), ['1.65 ล้าน', '1.70 ล้าน', '1.75 ล้าน', '1.80 ล้าน']);
  assert.deepEqual(tickLabels([0, 2000000, 4000000, 6000000], 2000000, 'en'), ['0', '2M', '4M', '6M']);
  assert.deepEqual(tickLabels([-200, 0, 200, 400], 200), ['−200', '0', '200', '400'], 'a true minus sign');
  assert.deepEqual(tickLabels([97.5, 100, 102.5, 105], 2.5), ['97.5', '100.0', '102.5', '105.0'], 'one format for every label of an axis');
});

test('trend: every chart but events carries its axis labels on its hairlines, in the order of the lines, at no height of their own (0.7.3)', () => {
  const kinds = {line: visitorsDoc(), bars: visitorsDoc(undefined, {display: {chart: 'bars', transform: 'none', table: true}}),
    season: visitorsDoc(undefined, {display: {chart: 'season', transform: 'none', table: true}})};
  for (const [kind, doc] of Object.entries(kinds)) {
    const html = chartHtml(doc, 'BKK', {nameOf});
    const axis = html.match(/<div class="trend-y" aria-hidden="true">([\s\S]*?)<\/div>/)[1];
    const labels = [...axis.matchAll(/<span class="trend-tick"><span>([^<]*)<\/span><\/span>/g)].map(m => m[1]);
    const gaps = [...axis.matchAll(/<span class="trend-gap" style="flex-grow:([\d.]+)"><\/span>/g)].map(m => Number(m[1]));
    assert.ok(labels.length >= 2 && labels.length <= 4, `${kind}: ${labels}`);
    assert.equal(gaps.length, labels.length + 1, kind);
    assert.ok(Math.abs(gaps.reduce((a, b) => a + b, 0) - 180) < 0.05, `${kind}: the gaps span the chart's height`);
    const svg = html.match(/<svg class="trend-svg"[\s\S]*?<\/svg>/)[0];
    const lines = [...svg.matchAll(/<g class="trend-grid">([\s\S]*?)<\/g>/g)].map(m => (m[1].match(/<line /g) || []).length)[0];
    assert.equal(lines + (kind === 'line' ? 0 : 1), labels.length, `${kind}: a hairline per label (bars draw 0 as their axis)`);
    const values = labels.map(t => Number(t.replace(/,/g, '').replace('−', '-').replace(' ล้าน', 'e6')));
    assert.ok(values.every((v, i) => i === 0 || v < values[i - 1]), `${kind}: top to bottom, largest first: ${labels}`);
    if (kind !== 'line') assert.equal(labels.at(-1), '0', `${kind} starts at 0`);
  }
  const events = visitorsDoc(undefined, {display: {chart: 'events', transform: 'none', table: true}});
  assert.match(chartHtml(events, 'BKK', {nameOf}), /<div class="trend-y" aria-hidden="true"><\/div>/, 'event lanes have no value axis');
});

test('trend: each period of the window is one column whose tip reads its period, its value with the unit and its state — never 0 for missing (0.7.3)', () => {
  const tipsOf = html => [...html.matchAll(/<rect class="trend-hit" x="([\d.]+)" y="0" width="([\d.]+)" height="180" data-tip="([^"]*)"\/>/g)]
    .map(m => ({x: Number(m[1]), w: Number(m[2]), lines: m[3].replace(/&#39;/g, "'").replace(/&amp;/g, '&').split('\n')}));
  const doc = visitorsDoc(undefined, {display: {chart: 'bars', transform: 'none', table: true}});
  doc.areas.BKK[3] = [doc.areas.BKK[3][0], null, 'no_data'];
  doc.areas.BKK[5] = [doc.areas.BKK[5][0], 0, 'measured_zero'];
  const tips = tipsOf(chartHtml(doc, 'BKK', {nameOf}));
  assert.equal(tips.length, 24, 'one column per month of the window');
  assert.equal(tips[0].x, 0, 'the first column reaches the left edge');
  assert.ok(Math.abs(tips.at(-1).x + tips.at(-1).w - 600) < 0.11, 'the last column reaches the right edge');
  assert.ok(tips.every((t, i) => i === 0 || Math.abs(tips[i - 1].x + tips[i - 1].w - t.x) < 0.11), 'columns tile the chart');
  assert.deepEqual(tips[0].lines, ['พ.ย. 2567', '4,990,842 คน-ครั้ง']);
  assert.deepEqual(tips[3].lines, ['ก.พ. 2568', 'ไม่มีข้อมูล'], 'missing is named, never 0');
  assert.deepEqual(tips[5].lines, ['เม.ย. 2568', '0 คน-ครั้ง'], 'a measured zero is 0');
  assert.deepEqual(tips.at(-1).lines, ['ต.ค. 2569 · เบื้องต้น', '5,070,255 คน-ครั้ง']);
  assert.deepEqual(tipsOf(chartHtml(doc, 'BKK', {nameOf, lang: 'en'})).at(-1).lines, ['Oct 2026 · preliminary', '5,070,255 visits']);
  doc.areas.BKK[7] = [doc.areas.BKK[7][0], 1, 'measured'];
  assert.deepEqual(tipsOf(chartHtml(doc, 'BKK', {nameOf, lang: 'en'}))[7].lines, ['Jun 2025', '1 visit'], 'one in English is singular');
  assert.deepEqual(tipsOf(chartHtml(doc, 'BKK', {nameOf}))[7].lines, ['มิ.ย. 2568', '1 คน-ครั้ง'], 'Thai has no plural');
  assert.deepEqual(['factories', 'businesses', 'branches', 'people', 'head offices', 'vehicle passages', 'million baht', 'km', '%'].map(u => unitFor(-1, u, 'en')),
    ['factory', 'business', 'branch', 'person', 'head office', 'vehicle passage', 'million baht', 'km', '%']);
  assert.equal(unitFor(2, 'factories', 'en'), 'factories');

  const yearly = tipsOf(chartHtml(trendDoc(), 'KKN/D/4018', {nameOf}));
  assert.equal(yearly.length, 11);
  assert.match(yearly.at(-1).lines.join(' | '), /^2569 \| อ\.ชนบท [\d,]+ คน · ดัชนี [\d.]+ \| จ\.ขอนแก่น [\d,]+ คน · ดัชนี [\d.]+ \| ทั้งประเทศ [\d,]+ คน · ดัชนี [\d.]+$/, 'a line names each area and its index');

  const season = visitorsDoc(undefined, {display: {chart: 'season', transform: 'none', table: true}});
  const months = tipsOf(chartHtml(season, 'BKK', {nameOf}));
  assert.equal(months.length, 12);
  assert.deepEqual(months.at(-1).lines, ['ต.ค. 2569 · เบื้องต้น', '5,070,255 คน-ครั้ง', 'ต.ค. 2568 5,256,980 คน-ครั้ง'], 'a season month reads its month a year earlier too');

  const panel = panelHtml(doc, 'BKK', {nameOf});
  assert.match(panel, /<div class="trend-plot" data-tips tabindex="0" role="group" aria-label="ค่ารายช่วงเวลา: ชี้หรือแตะที่กราฟ หรือกดลูกศรซ้ายขวา">/);
  assert.match(panel, /<div class="trend-tip" role="status" aria-live="polite"><div class="trend-tip-body"><\/div><\/div>/, 'the tip is the live region, empty until read');
  assert.match(panelHtml(doc, 'BKK', {nameOf, lang: 'en'}), /aria-label="Values by period: point at the chart, tap it, or press the left and right arrows"/);
});

test('trend: the tips are wired once per page and never in a test without a page; the tip takes no room and the read column is outlined (0.7.3)', () => {
  assert.equal(wireTrendTips(undefined), false, 'no document, nothing to wire');
  assert.equal(wireTrendTips({}), false, 'not a document');
  const calls = [];
  const fake = {addEventListener: (type, fn, capture) => calls.push([type, Boolean(capture)])};
  assert.equal(wireTrendTips(fake), true);
  assert.equal(wireTrendTips(fake), false, 'once per page');
  assert.deepEqual(calls.map(c => c[0]).sort(), ['click', 'focusin', 'focusout', 'keydown', 'pointermove', 'pointerout']);
  assert.ok(calls.find(c => c[0] === 'keydown')[1], 'keys are caught before the page shortcuts (Escape goes up a level in some demos)');
  const css = readFileSync(new URL('../trend.css', import.meta.url), 'utf8');
  assert.match(css, /\.trend-plot > \.trend-tip \{ grid-column: 2; grid-row: 1; align-self: start; justify-self: start; inline-size: 0; block-size: 0; overflow: visible; pointer-events: none; \}/, 'the tip shares the chart cell and has no size: nothing moves');
  assert.match(css, /\.trend-tip-body:empty \{ display: none; \}/);
  assert.match(css, /\.trend-tick \{ flex: 0 0 0; min-block-size: 0;/, 'an axis label has no height');
  assert.match(css, /\.trend-hit\[data-active\] \{ stroke: var\(--text-secondary\);[^}]*\}/);
  assert.doesNotMatch(css.match(/\.trend-hit\[data-active\] \{[^}]*\}/)[0], /fill/, 'the read column is outlined, never tinted: no data colour changes');
  assert.match(css, /\.trend-plot:focus-visible \{ outline: 2px solid var\(--interaction-focus-ring\);/, 'a focused chart shows its ring');
});

/* ---------- shell 0.7.4: a percentage only between two positive values; a flow read part by part (P-T36) ---------- */

/** A yearly figure of two years for one area (and its parent), as the net of a flow can be: 0, negative or changing sign. */
const twoYears = (values, parentValues = null) => ({
  ...trendDoc(),
  measure: {id: 'factory-net', th: 'โรงงานสุทธิ', en: 'Net factories', unit: 'แห่ง', unitEn: 'factories', denominator: null, kind: 'S1', additive: true},
  time: {mode: 'YEAR', grain: 'year', start: '2024', end: '2025', preliminaryFrom: null, calendar: 'gregorian'},
  segments: [],
  areas: {UTI: values.map((v, i) => [String(2024 + i), v, stateOf(v)]), ...(parentValues ? {TH: parentValues.map((v, i) => [String(2024 + i), v, stateOf(v)])} : {})},
  parents: parentValues ? {UTI: 'TH'} : {},
});

test('trend: a net that changes sign is read in its unit, never as a percentage — 7 → −12 is not “−271.4%” (0.7.4, P-T36)', () => {
  const doc = twoYears([7, -12]);
  const d = direction(doc, 'UTI');
  assert.deepEqual([d.state, d.delta, d.pct], ['down', -19, null]);
  const sentence = summaryText(doc, 'UTI', {nameOf});
  assert.equal(sentence, 'จ.อุทัยธานี · โรงงานสุทธิ: −12 แห่งในปี 2568 จาก 7 แห่งในปี 2567 (−19 แห่ง) · ลดลง · ต่อเนื่อง: ลดลง 1 ใน 1 ปี');
  assert.doesNotMatch(sentence, /%/);
  assert.match(summaryText(doc, 'UTI', {nameOf, lang: 'en'}), /\(−19 factories\)/);
  assert.match(badgeHtml(d), /<span class="trend-change data-number">−19<\/span><span class="trend-word">ลดลง · ต่อเนื่อง<\/span>/);
  // the other two cases of the plan: −607 → 169 people and 62 → −4 factories
  assert.deepEqual([direction(twoYears([-607, 169]), 'UTI').state, direction(twoYears([-607, 169]), 'UTI').pct, direction(twoYears([62, -4]), 'UTI').delta], ['up', null, -66]);
});

test('trend: a value at or below 0 takes no percentage either; the word and the flat test stay those of 0.7.3 (0.7.4)', () => {
  const zero = direction(twoYears([3, 0]), 'UTI');
  assert.deepEqual([zero.state, zero.delta, zero.pct], ['down', -3, null], 'a count that falls to 0 says −3, not −100.0%');
  assert.match(summaryText(twoYears([3, 0]), 'UTI', {nameOf}), /\(−3 แห่ง\)/);
  const negative = direction(twoYears([-1000, -990]), 'UTI');
  assert.deepEqual([negative.state, negative.pct], ['flat', null], 'within ±2 % of the first value is still ทรงตัว');
  assert.match(summaryText(twoYears([-1000, -990]), 'UTI', {nameOf}), /\(\+10 แห่ง\) · ทรงตัว \(เกณฑ์ ±2%\): เพิ่ม 1 · ลดลง 0$/);
  const positive = direction(twoYears([200, 150]), 'UTI');
  assert.deepEqual([positive.state, pctText(positive.pct)], ['down', '−25.0%'], 'two positive values keep their percentage');
  // the parent's change over the same years follows the same rule
  assert.match(summaryText(twoYears([200, 150], [10, -5]), 'UTI', {nameOf}), /\(−25\.0%\) · ทั้งประเทศช่วงเดียวกัน −15 แห่ง · /);
  assert.match(summaryText(twoYears([200, 150], [100, 80]), 'UTI', {nameOf}), /\(−25\.0%\) · ทั้งประเทศช่วงเดียวกัน −20\.0% · /);
});

test('trend: a flow is read part by part — a sentence and a badge per part named by it, the chart keeps the net (0.7.4)', () => {
  const flow = twoYears([0, 0]);
  flow.measure = {id: 'factory-flows', th: 'โรงงานเริ่มและเลิก', en: 'Factories started and closed', unit: 'แห่ง', unitEn: 'factories', denominator: null, kind: 'S3', additive: true,
    parts: [{id: 'start', th: 'เริ่ม', en: 'Started', sign: 1}, {id: 'cancel', th: 'เลิก', en: 'Closed', sign: -1}]};
  flow.areas = {UTI: [['2024', 20, 'measured', 'start'], ['2024', 13, 'measured', 'cancel'], ['2025', 10, 'measured', 'start'], ['2025', 22, 'measured', 'cancel']]};
  flow.display = {...flow.display, chart: 'inout'};
  assert.deepEqual(partsOf(flow).map(p => p.id), ['start', 'cancel']);
  assert.equal(partsOf(trendDoc()), null);
  const read = readings(flow, 'UTI', {nameOf});
  assert.deepEqual([...read.summary.matchAll(/<p class="trend-summary" data-part="(\w+)">([^<]+)<\/p>/g)].map(m => [m[1], m[2]]), [
    ['start', 'จ.อุทัยธานี · เริ่ม: 10 แห่งในปี 2568 จาก 20 แห่งในปี 2567 (−50.0%) · ลดลง · ต่อเนื่อง: ลดลง 1 ใน 1 ปี'],
    ['cancel', 'จ.อุทัยธานี · เลิก: 22 แห่งในปี 2568 จาก 13 แห่งในปี 2567 (+69.2%) · เพิ่มขึ้น · ต่อเนื่อง: เพิ่มขึ้น 1 ใน 1 ปี'],
  ]);
  assert.deepEqual([...read.badge.matchAll(/data-part="(\w+)"><span class="trend-part-name">([^<]+)<\/span><p class="trend-badge" data-trend="(\w+)"/g)].map(m => m.slice(1)), [['start', 'เริ่ม', 'down'], ['cancel', 'เลิก', 'up']]);
  assert.match(readings(flow, 'UTI', {nameOf, lang: 'en'}).badge, /<span class="trend-part-name">Started<\/span>/);
  const panel = panelHtml(flow, 'UTI', {nameOf});
  assert.doesNotMatch(panel, /<p class="trend-summary"[^>]*>[^<]*\(สุทธิ\)/, 'the net is never the sentence of a flow');
  assert.match(panel, /aria-label="จ\.อุทัยธานี · โรงงานเริ่มและเลิก \(สุทธิ\): −12 แห่งในปี 2568 จาก 7 แห่งในปี 2567 \(−19 แห่ง\)/, 'the chart, which draws the net, names it in its unit');
  assert.match(panel, /data-chart="inout"/);
  assert.equal(readings(flow, 'UTI', {nameOf, part: 'start'}).summary, `<p class="trend-summary">${summaryText(flow, 'UTI', {nameOf, part: 'start'})}</p>`, 'one part asked for is that part alone');
  // a series reads exactly as before
  const series = readings(trendDoc(), 'KKN/D/4018', {nameOf});
  assert.equal(series.summary, `<p class="trend-summary">${summaryText(trendDoc(), 'KKN/D/4018', {nameOf})}</p>`);
  assert.equal(series.badge, badgeHtml(direction(trendDoc(), 'KKN/D/4018')));
  const css = readFileSync(new URL('../trend.css', import.meta.url), 'utf8');
  assert.match(css, /\.trend-part-badges \{ display: grid; gap: 8px; \}/);
});

test('trend: a pack holds several trend files of one area; a reader takes its measure out, a plain file passes as it is (0.7.4)', () => {
  const doc = trendDoc();
  const pack = {schema: TREND_PACK_SCHEMA, area: 'KKN', measures: ['students-obec', 'visitors'], docs: {'students-obec': doc, visitors: visitorsDoc()}};
  assert.equal(TREND_PACK_SCHEMA, 'citymeter-trend-pack/1');
  assert.equal(trendFromPack(pack, 'students-obec'), doc);
  assert.equal(trendFromPack(pack, 'visitors').measure.id, 'visitors');
  assert.equal(trendFromPack(pack, 'population'), null, 'a measure the pack does not hold');
  assert.equal(trendFromPack(doc, 'students-obec'), doc, 'a plain trend file is itself');
  assert.equal(trendFromPack(null, 'x'), null);
});

/* ---------- a venue's whole campus (js/shell/venue-campus.js, 0.7.8) ---------- */

const metre = 1 / 111320;
/** A square building of `r` metres half-size round a point, as the basemap's `building` layer hands it over. */
const basemapBuilding = (lon, lat, r = 12, height = 14) => {
  const dy = r * metre, dx = dy / Math.cos((lat * Math.PI) / 180), t = lonLatToTile(lon, lat, 14);
  return {id: 1, type: 'Feature', tile: {z: 14, x: t.x, y: t.y}, properties: {render_height: height, render_min_height: 0},
    geometry: {type: 'Polygon', coordinates: [[[lon - dx, lat - dy], [lon + dx, lat - dy], [lon + dx, lat + dy], [lon - dx, lat + dy], [lon - dx, lat - dy]]]}};
};
const MALL = {id: 'SC-1', label: 'Mall One', lon: 100.68, lat: 13.64, province: '', rowIds: ['a', 'b']};
const SITE = [[100.68, 13.64], [100.6815, 13.6412], [100.6788, 13.6391], [100.6822, 13.6388]];
/** The calls the module makes on a map: buildings under a view of one square kilometre, at a zoom the test sets. */
function campusMap(buildings, zoom = 16) {
  const on = new Map();
  const map = {zoom, getZoom: () => map.zoom, getSource: () => ({}), getBounds: () => ({contains: ([x, y]) => Math.abs(x - 100.68) < 0.006 && Math.abs(y - 13.64) < 0.006}),
    querySourceFeatures: () => buildings, on: (type, f) => on.set(type, [...(on.get(type) || []), f]), off() {}, fire: type => (on.get(type) || []).forEach(f => f({}))};
  return map;
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
/** The same map with the few calls a drawing layer makes. */
function drawingMap(buildings) {
  const map = campusMap(buildings), sources = new Map([['openmaptiles', {}]]), layers = new Map();
  return Object.assign(map, {sources, layers, getSource: id => sources.get(id), addSource: (id, s) => sources.set(id, {...s, setData(d) { this.data = d; }}), removeSource: id => sources.delete(id),
    addLayer: (l, before) => layers.set(l.id, {...l, before}), getLayer: id => layers.get(id), removeLayer: id => layers.delete(id), setPaintProperty: (id, k, v) => { layers.get(id).paint[k] = v; }});
}
/** Install the finder on a map, hand it venues, and return what it found once the map has settled. */
async function findCampus({buildings, venues = [MALL], files = {}, zoom = 16}) {
  const asked = [], map = campusMap(buildings, zoom), seen = [];
  const campus = installVenueCampus(map, {base: 'x/', onChange: r => seen.push(r), fetchJSON: async url => {
    asked.push(url); const f = files[url.slice(2)]; if (!f) { const e = new Error('404'); e.status = 404; throw e; } return f; }});
  campus.update({venues}); await wait(20); map.fire('idle'); await wait(230); map.fire('idle'); await wait(200);
  return {campus, map, asked, seen};
}

test('campus: a venue with a checked site gives every building of the site, with the venue and its rows on each', async () => {
  const files = {'venue-sites.json': {sites: {'SC-1': {points: SITE, n: 4, checkedOn: '2026-11-06', url: 'https://example.org/site'}}}, 'building-units/index.json': {provinces: []}};
  const {campus, asked, seen} = await findCampus({buildings: [...SITE.map(p => basemapBuilding(...p)), basemapBuilding(100.6845, 13.6432)], files});
  const f = campus.features();
  assert.equal(f.length, 4, 'the four buildings of the site, not the one next to it');
  assert.ok(f.every(x => x.properties.render_as === 'extrusion' && x.properties.mall_ids[0] === 'SC-1' && x.properties.outlet_ids.length === 2 && x.properties.venue_names[0] === 'Mall One'));
  assert.deepEqual(campus.stateOf('SC-1'), {buildings: 4, site: 4, siteId: 'SC-1', fromSite: true, checkedOn: '2026-11-06', url: 'https://example.org/site'});
  assert.deepEqual(f.map(x => x.properties.match_method).sort(), ['inside', 'site', 'site', 'site'], 'the venue’s own building and the others of its site');
  // Other rows of the same mall on view: the same buildings, handed over again with their rows.
  campus.update({venues: [{...MALL, rowIds: ['c']}]}); await wait(200);
  assert.deepEqual(campus.features()[0].properties.outlet_ids, ['c']);
  assert.equal(asked.filter(u => u.endsWith('venue-sites.json')).length, 1, 'the site file is read once');
  assert.equal(seen.at(-1).byVenue.get('SC-1'), 4);
  // Drawn a little larger and higher than the basemap's own copy; the core the grey layers leave out is a little smaller.
  const width = ring => Math.max(...ring.map(p => p[0])) - Math.min(...ring.map(p => p[0]));
  const own = basemapBuilding(...SITE[1]).geometry.coordinates[0], drawn = f.find(x => x.properties.site_point === 2);
  assert.ok(width(drawn.geometry.coordinates[0]) > width(own) && width(drawn._ring) < width(own));
  assert.ok(drawn.properties.display_height_m > 14);
});

test('campus: without a site, or without the site file, the venue is the building its own point stands in — never the nearest one', async () => {
  const near = basemapBuilding(100.6806, 13.6404);
  const own = await findCampus({buildings: [basemapBuilding(100.68, 13.64), near], files: {'venue-sites.json': {sites: {}}, 'building-units/index.json': {provinces: []}}});
  assert.equal(own.campus.features().length, 1); assert.equal(own.campus.stateOf('SC-1').fromSite, false);
  const failed = await findCampus({buildings: [basemapBuilding(100.68, 13.64), near], files: {}});
  assert.equal(failed.campus.features().length, 1, 'a site file that does not load leaves the venue on its own building');
  const none = await findCampus({buildings: [near], files: {'venue-sites.json': {sites: {}}}});
  assert.equal(none.campus.features().length, 0); assert.equal(none.campus.stateOf('SC-1').buildings, 0, 'no building there is said, not guessed');
});

test('campus: a shop that names no mall is placed by the building it stands in, and shops of one site share its buildings', async () => {
  const files = {'venue-sites.json': {sites: {'SC-1': {points: SITE, n: 4}, 'SC-2': {points: [[100.6845, 13.6432]]}}}, 'building-units/index.json': {provinces: []}};
  const shop = (id, [lon, lat]) => ({id, label: id, lon, lat, province: '', rowIds: [id], locate: true});
  const {campus, map} = await findCampus({buildings: [...SITE.map(p => basemapBuilding(...p)), basemapBuilding(100.6785, 13.6415)], files,
    venues: [shop('s1', [100.68003, 13.64002]), shop('s2', SITE[2]), shop('s3', [100.6785, 13.6415]), shop('s4', [100.679, 13.6431])]});
  map.fire('idle'); await wait(230);
  const by = id => campus.features().filter(f => f.properties.venue_ids[0] === id);
  assert.equal(by('s1').length, 4, 'the whole site of the mall the first shop stands in');
  assert.deepEqual(by('s1')[0].properties.outlet_ids, ['s1', 's2'], 'with both shops of that mall');
  assert.deepEqual(by('s1')[0].properties.mall_ids, ['SC-1']); assert.equal(by('s2').length, 0, 'not drawn twice');
  assert.equal(by('s3').length, 1, 'a shop on the street keeps its own building'); assert.deepEqual(by('s3')[0].properties.mall_ids, []);
  assert.deepEqual([campus.stateOf('s2').siteId, campus.stateOf('s2').buildings, campus.stateOf('s3').siteId, campus.stateOf('s4').buildings], ['SC-1', 4, '', 0]);
  const ring = basemapBuilding(...SITE[0]).geometry.coordinates[0];
  assert.equal(siteInRing(ring, new Map([['b', {points: [SITE[0]]}], ['a', {points: [SITE[0]]}]])), 'a', 'two sites with one point each: the smaller id, always the same');
  assert.equal(siteInRing(ring, new Map([['a', {points: [[100.6803, 13.64]]}]])), '', 'a site point beside the building is not in it');
});

test('campus: a page without mall buildings of its own draws the site of the open shop, beside the footprint it already shows', async () => {
  const files = {'venue-sites.json': {sites: {'SC-1': {points: SITE, n: 4, checkedOn: '2026-11-06'}}}, 'building-units/index.json': {provinces: []}};
  const map = drawingMap([...SITE.map(p => basemapBuilding(...p)), basemapBuilding(100.6785, 13.6415)]), heard = [];
  const campus = installSiteCampus(map, {base: 'x/', beforeId: 'nothing', colors: () => ({fill: '#123456'}), onChange: r => heard.push(r.features.length),
    fetchJSON: async url => { const f = files[url.slice(2)]; if (!f) throw new Error('404'); return f; }});
  const settle = async () => { await wait(20); map.fire('idle'); await wait(230); map.fire('idle'); await wait(230); };
  const shop = ([lon, lat], more = {}) => ({id: `r${lon}`, lon, lat, province: '', rowIds: ['r'], ...more}), shown = () => map.getSource(CAMPUS_LAYER).data.features;
  campus.update({places: [shop(SITE[1])]}); await settle();
  assert.equal(shown().length, 4); assert.equal(campus.features().length, 4); assert.equal(campus.rings().length, 4); assert.equal(heard.at(-1), 4);
  assert.ok(shown().every(f => !('_ring' in f)), 'the working ring is not handed to the map');
  assert.equal(map.getLayer(CAMPUS_LAYER).paint['fill-extrusion-color'], '#123456');
  const before = heard.length;
  campus.update({places: []}); assert.equal(shown().length, 0, 'closed with the shop'); assert.equal(heard.length, before, 'the page that asks is not called back');
  campus.update({places: [shop([100.6785, 13.6415])]}); await settle();
  assert.equal(shown().length, 0, 'a shop in no checked site: the page keeps its own building');
  campus.update({places: [shop(SITE[0], {id: 'the page’s own id', siteId: 'SC-1'})]}); await settle();
  assert.equal(shown().length, 4, 'a mall the page knows by another id'); assert.equal(shown()[0].properties.site_id, 'SC-1');
  // The mall's published footprint stays; the site is known from it, and only the other buildings join.
  const [w, s, e, n] = [100.6797, 13.6397, 100.6803, 13.6403], footprint = [[w, s], [e, s], [e, n], [w, n], [w, s]];
  campus.update({places: [shop([100.6801, 13.64], {id: 'hosted', rings: [footprint]})], hosts: [footprint]}); await settle();
  assert.deepEqual(campus.features().map(f => f.properties.site_point).sort(), [2, 3, 4]);
  campus.dispose(); assert.equal(map.getLayer(CAMPUS_LAYER), undefined); assert.equal(map.getSource(CAMPUS_LAYER), undefined);
});

test('campus: another venue’s building stays out of the site, and the building the venue’s own point stands in always stays', async () => {
  const files = {'venue-sites.json': {sites: {'SC-1': {points: SITE, near: [SITE[2], SITE[0]]}}}, 'building-units/index.json': {provinces: []}};
  const {campus} = await findCampus({buildings: SITE.map(p => basemapBuilding(...p)), files});
  assert.deepEqual(campus.features().map(f => f.properties.site_point).sort(), [0, 2, 4], 'the building of the neighbour (site point 3) is left out');
});

test('campus: nothing is read before a venue is on screen at the zoom buildings are drawn at', async () => {
  const files = {'venue-sites.json': {sites: {'SC-1': {points: SITE}}}, 'building-units/index.json': {provinces: []}};
  const far = await findCampus({buildings: SITE.map(p => basemapBuilding(...p)), files, zoom: 11});
  assert.deepEqual(far.asked, []); assert.equal(far.campus.features().length, 0); assert.equal(far.campus.stateOf('SC-1'), undefined);
  far.map.zoom = CAMPUS_MIN_ZOOM + 2; far.map.fire('moveend'); await wait(20); far.map.fire('idle'); await wait(230);
  assert.equal(far.campus.features().length, 4, 'the same venue once the reader comes close');
  const away = await findCampus({buildings: [], files, venues: [{...MALL, lon: 101.5}]});
  assert.deepEqual(away.asked, [], 'a venue out of the view asks for nothing');
});

test('campus: a broken entry of the site file is left out, and a site point far from the venue is not its building', () => {
  const sites = sitesFrom({sites: {a: {points: [[100, 13], ['x', 1], null]}, b: {points: []}, c: null}});
  assert.deepEqual([...sites.keys()], ['a']); assert.deepEqual(sites.get('a').points, [[100, 13]]);
  const row = campusRow(MALL, {points: [[100.6805, 13.6402], [100.69, 13.65]], near: []});
  assert.deepEqual(row.points, [[100.6805, 13.6402]], `within ${SITE_MAX_M} m of the venue's point`);
  assert.equal(row.exclude, undefined); assert.equal(campusRow(MALL, null).points, undefined);
});

/* ---------- any place and its building (js/shell/venue-campus.js installPlaceBuildings, 0.8.0) ---------- */

const NO_SITES = {'venue-sites.json': {sites: {}}, 'building-units/index.json': {provinces: []}};
/** The drawing map with the basemap tiles whose answer has come: those of its buildings, and `hand` ('z/x/y'). */
function placeMap(buildings, hand = []) {
  const map = drawingMap(buildings), keys = new Set([...buildings.map(f => `14/${f.tile.x}/${f.tile.y}`), ...hand]);
  map.style = {sourceCaches: {openmaptiles: {get _tiles() { return Object.fromEntries([...keys].map(k => { const [z, x, y] = k.split('/').map(Number); return [k, {tileID: {canonical: {z, x, y}}, hasData: () => true}]; })); }}}};
  map.hand = keys;
  return map;
}
const keyOf = (lon, lat) => { const t = lonLatToTile(lon, lat, 14); return `14/${t.x}/${t.y}`; };
/** A point `east` and `north` metres from the mall's own. */
const off = (east, north, [lon, lat] = [100.68, 13.64]) => [lon + (east * metre) / Math.cos((lat * Math.PI) / 180), lat + north / 110574];
const place = ([lon, lat], more = {}) => ({id: 'p', lon, lat, province: '', rowIds: ['row'], label: 'Place', ...more});
async function tie(map, list, {files = NO_SITES, hosts = [], ...options} = {}) {
  const heard = [], asked = [];
  const places = installPlaceBuildings(map, {base: 'x/', colors: () => ({fill: '#112233', near: '#445566'}), onChange: r => heard.push(r),
    fetchJSON: async url => { asked.push(url); const f = files[url.slice(2)]; if (!f) throw new Error('404'); return f; }, ...options});
  const settle = async () => { await wait(20); map.fire('idle'); await wait(190); };
  places.update({places: list, hosts}); await settle(); await settle();
  return {places, heard, asked, settle, drawn: () => map.getSource(PLACE_LAYER).data.features};
}

test('place: the building a pin stands in, also at its wall; else the nearest one within reach, with its distance', async () => {
  const house = basemapBuilding(100.68, 13.64), far = basemapBuilding(...off(80, 0), 12, 14);
  const inside = await tie(placeMap([house, far]), [place(off(4, 4))]);
  assert.deepEqual({...inside.places.stateOf('p')}, {how: 'inside', distanceM: 0, buildings: 1, of: 1, areaM2: 572, heightM: 14, heightKnown: true, heightFrom: 'osm', siteId: '', checkedOn: '', basis: '', source: 'osm', complete: true});
  assert.equal((await tie(placeMap([house, far]), [place(off(14, 0))])).places.stateOf('p').how, 'inside', '2 m from the wall is at it');
  const near = await tie(placeMap([house, far]), [place(off(20, 0))]), s = near.places.stateOf('p');
  assert.equal(s.how, 'nearest'); assert.ok(Math.abs(s.distanceM - 8) < 0.3, String(s.distanceM));
  assert.equal(near.places.features().length, 1); assert.equal(near.places.features()[0].properties.display_height_m, 14.4);
  assert.equal((await tie(placeMap([house, far]), [place(off(40, 0))])).places.stateOf('p').how, 'none', '28 m from both walls: out of reach, never guessed');
  assert.equal((await tie(placeMap([house, far]), [place(off(40, 0), {reachM: 40})])).places.stateOf('p').how, 'nearest', 'a place may say its own reach');
  assert.equal((await tie(placeMap([house, far]), [place(off(20, 0))], {reachM: 0})).places.stateOf('p').how, 'none', '0 = never the nearest one');
});

test('place: a hut, or a building that holds another place of the page, is not taken for the nearest one', async () => {
  const hut = basemapBuilding(...off(6, 0), 1.6), other = basemapBuilding(...off(-20, 0), 10), third = basemapBuilding(...off(0, 34), 12);
  const free = await tie(placeMap([hut, other, third]), [place(off(0, 0))]);
  assert.ok(Math.abs(free.places.stateOf('p').distanceM - 10) < 0.3, 'the hut of 10 m² is skipped');
  for (const exclude of [[off(-20, 2)], [{id: 'q', lon: off(-20, 2)[0], lat: off(-20, 2)[1]}], () => [{id: 'q', point: off(-20, 2)}]]) {
    const s = (await tie(placeMap([hut, other, third]), [place(off(0, 0), {exclude})])).places.stateOf('p');
    assert.ok(Math.abs(s.distanceM - 22) < 0.3, `the building of the other place is its own (${s.distanceM})`);
  }
});

test('place: building points of the data go first, then the checked site, then the point itself', async () => {
  const files = {'venue-sites.json': {sites: {'SC-1': {points: SITE, n: 4, checkedOn: '2026-11-06'}}}, 'building-units/index.json': {provinces: []}};
  const all = () => [...SITE.map(p => basemapBuilding(...p)), basemapBuilding(100.6785, 13.6415), basemapBuilding(100.6845, 13.6432)];
  const listed = await tie(placeMap(all()), [place(SITE[0], {points: [[100.6785, 13.6415], [100.6845, 13.6432]], how: 'name'})], {files});
  assert.deepEqual([listed.places.stateOf('p').how, listed.places.stateOf('p').buildings, listed.places.stateOf('p').basis], ['listed', 2, 'name']);
  assert.ok(listed.places.stateOf('p').distanceM > 100, 'the distance of the pin to its listed building is said');
  const lost = await tie(placeMap(all()), [place(SITE[0], {points: [[100.6771, 13.6441]]})], {files});
  assert.equal(lost.places.stateOf('p').how, 'site', 'a listed point no building holds any more: the next rule answers');
  assert.deepEqual([lost.places.stateOf('p').buildings, lost.places.stateOf('p').of, lost.places.stateOf('p').siteId, lost.places.stateOf('p').checkedOn], [4, 4, 'SC-1', '2026-11-06']);
  assert.equal((await tie(placeMap(all()), [place(SITE[1], {siteId: 'SC-1'})], {files})).places.stateOf('p').how, 'site');
  assert.equal((await tie(placeMap(all()), [place(SITE[1])], {files, locateSites: false})).places.stateOf('p').how, 'inside', 'a page whose places are no shops is not widened to the mall');
  const own = await tie(placeMap(all()), [place([100.6785, 13.6415])], {files});
  assert.equal(own.places.stateOf('p').how, 'inside'); assert.equal(own.places.stateOf('p').siteId, '');
  assert.deepEqual((await tie(placeMap(all()), [place([100.6785, 13.6415])], {locateSites: false})).asked.filter(u => u.endsWith('venue-sites.json')), [], 'and does not read the site file');
});

test('place: the reach crosses a tile edge; nothing is said before every tile it needs is read', async () => {
  const t = lonLatToTile(100.68, 13.64, 14), east = tileBox(t)[2], [lon] = off(-6, 0, [east, 13.64]), wall = off(24, 0, [east, 13.64]);
  const house = basemapBuilding(wall[0], wall[1], 12), map = placeMap([house], [`14/${t.x}/${t.y}`]);
  map.getBounds = () => ({contains: () => true});
  map.hand.delete(`14/${t.x + 1}/${t.y}`); map.querySourceFeatures = () => (map.hand.has(`14/${t.x + 1}/${t.y}`) ? [house] : []);
  const {places, settle, heard} = await tie(map, [place([lon, 13.64])]);
  assert.equal(places.stateOf('p'), undefined, 'the next tile is not read yet'); assert.equal(heard.length, 0);
  map.hand.add(`14/${t.x + 1}/${t.y}`); await settle();
  assert.equal(places.stateOf('p').how, 'nearest'); assert.ok(Math.abs(places.stateOf('p').distanceM - 18) < 0.5);
  assert.equal(heard.length, 1); assert.equal(heard[0].features.length, 1); assert.equal(heard[0].byPlace.get('p').how, 'nearest');
  const empty = await tie(placeMap([], [keyOf(100.68, 13.64)]), [place([100.68, 13.64])]);
  assert.equal(empty.places.stateOf('p').how, 'none', 'a tile that came without any building is an answer');
  assert.equal(empty.heard.length, 1, 'and the page hears of it');
  assert.equal((await tie(placeMap([], []), [place([100.68, 13.64])])).places.stateOf('p'), undefined);
});

test('place: inside a CityMETER unit OpenStreetMap goes first, and the nearest one is never the copy of a building it draws', async () => {
  const box = [100.67, 13.63, 100.69, 13.65], ring = [[100.67, 13.63], [100.69, 13.63], [100.69, 13.65], [100.67, 13.65], [100.67, 13.63]];
  const files = {'venue-sites.json': {sites: {}}, 'building-units/index.json': {provinces: [{province: 'SPK', cm: 1}]},
    'building-units/SPK.json': {province: 'SPK', units: [{id: 'u', code: 'u', name: 'u', source: 'cm', bbox: box, tileType: 'MUNICIPALITY', tileUnits: [{id: 't', bbox: box}], outline: [[ring]]}]}};
  const model = (list, tile) => ({extent: 4096, features: list.map(([at, r, h]) => ({type: 3, properties: {height_m: h}, rings: () => [basemapBuilding(...at, r).geometry.coordinates[0].slice().reverse().map(([x, y]) => lonLatToTileUnits(x, y, tile))]}))});
  const run = (osm, cm, at, more = {}) => tie(placeMap(osm, [keyOf(100.68, 13.64)]), [place(at, {province: 'SPK'})], {files, loadTile: async q => model(cm, q.tile), ...more});
  const only = await run([], [[off(0, 0), 10, 9]], off(18, 0)), s = only.places.stateOf('p');
  assert.deepEqual([s.how, s.source, s.heightM, s.heightKnown, s.heightFrom], ['nearest', 'citymeter', 9, true, 'citymeter']); assert.ok(Math.abs(s.distanceM - 8) < 0.5);
  // OpenStreetMap draws the same building 3 m further west, without a height: its footprint, with the model's height.
  const both = await run([basemapBuilding(...off(-3, 0), 10, 5)], [[off(0, 0), 10, 9]], off(18, 0)), b = both.places.stateOf('p');
  assert.deepEqual([b.how, b.source, b.heightM, b.heightFrom], ['nearest', 'osm', 9, 'citymeter']); assert.ok(Math.abs(b.distanceM - 11) < 0.5, String(b.distanceM));
  // (0.9.0) a modelled height this kind of place cannot have is not believed: drawn at the map's default, never said; a height the map states stays
  for (const [osm, cm] of [[[], [[off(0, 0), 10, 74]]], [[basemapBuilding(...off(-3, 0), 10, 5)], [[off(0, 0), 10, 74]]]]) {
    const low = await run(osm, cm, off(18, 0), {modelMaxM: 20}), t = low.places.stateOf('p'), f = low.drawn().find(x => x.properties.geometry_role === 'place_building');
    assert.deepEqual([t.heightKnown, t.heightFrom, f.properties.height_status, Math.round(f.properties.display_height_m)], [false, 'default', 'map_default_height', 5]);
    assert.equal((await run(osm, cm, off(18, 0))).places.stateOf('p').heightM, 74, 'without the limit the model speaks');
  }
  assert.equal((await run([basemapBuilding(...off(-3, 0), 10, 60)], [[off(0, 0), 10, 74]], off(18, 0), {modelMaxM: 20})).places.stateOf('p').heightM, 60);
  const failed = await tie(placeMap([], [keyOf(100.68, 13.64)]), [place(off(0, 0), {province: 'SPK'})], {files, loadTile: async () => { throw new Error('503'); }});
  assert.equal(failed.places.stateOf('p'), undefined, 'a tile that failed is not “no building”');
  // … but what the basemap has near the point is said meanwhile, as the likely building, and stays open to more.
  const meanwhile = await tie(placeMap([basemapBuilding(...off(-3, 0), 10, 5)], [keyOf(100.68, 13.64)]), [place(off(18, 0), {province: 'SPK'})], {files, loadTile: async () => { throw new Error('503'); }}), m = meanwhile.places.stateOf('p');
  assert.deepEqual([m.how, m.source, m.complete], ['nearest', 'osm', false]);
  // … and so while a tile is late: the picture does not wait for it, and it is looked at again when it has come.
  let come, q = null; const late = new Promise(resolve => { come = resolve; });
  const slow = await tie(placeMap([basemapBuilding(...off(-3, 0), 10, 5)], [keyOf(100.68, 13.64)]), [place(off(18, 0), {province: 'SPK'})], {files, loadTile: x => { q = x; return late; }, waitMs: 60}), until = async ok => { for (let i = 0; i < 80 && !ok(); i++) await wait(40); };
  await until(() => slow.places.stateOf('p')); const l = slow.places.stateOf('p');
  assert.deepEqual([l?.how, l?.source, l?.complete], ['nearest', 'osm', false]);
  come(model([[off(0, 0), 10, 9]], q.tile)); await until(() => slow.places.stateOf('p').complete);
  assert.deepEqual([slow.places.stateOf('p').heightM, slow.places.stateOf('p').complete], [9, true]);
});

test('building tiles: what has come in time is drawn, a late one is told of when it comes, a failed one is not; no page waits for them all', async () => {
  assert.deepEqual([CM_WAIT_MS < 4000, CM_GIVE_UP_MS > CM_WAIT_MS], [true, true]);
  const quick = await inTime([Promise.resolve('a'), Promise.reject(new Error('503'))], 40); assert.deepEqual([quick.got, quick.late, await quick.rest], [['a', null], 0, false]);
  assert.deepEqual((await inTime([], 40)).got, []);
  let come; const slow = new Promise(resolve => { come = resolve; }), part = await inTime([Promise.resolve('a'), slow], 40);
  assert.deepEqual([part.got, part.late], [['a', null], 1]); come('b'); assert.equal(await part.rest, true); assert.deepEqual(part.got, ['a', null], 'the picture that was drawn stays what it was');
  let fail; const lost = new Promise((_, reject) => { fail = reject; }), none = await inTime([lost], 40); fail(new Error('timeout')); assert.equal(await none.rest, false);
  const url = new URL('../js/massing.js', import.meta.url);
  if (existsSync(url)) assert.doesNotMatch(readFileSync(url, 'utf8'), /Promise\.all\(plan\.requests/, 'a building pass that waits for every CityMETER tile shows nothing while the service is slow: use inTime (js/shell/building-units.js)');
});

test('place: a building only near the pin has a dashed sign on the ground, a listed one a solid line; the colour stays solid', async () => {
  const near = await tie(placeMap([basemapBuilding(100.68, 13.64)]), [place(off(20, 0))]);
  const [sign, solid] = near.drawn();
  assert.deepEqual([sign.properties.render_as, sign.geometry.type, solid.properties.render_as], ['ground', 'MultiLineString', 'extrusion']); assert.ok(sign.geometry.coordinates.length > 8);
  const map = placeMap([basemapBuilding(100.68, 13.64)]), listed = await tie(map, [place(off(20, 0), {points: [off(0, 0)]})]);
  assert.equal(listed.drawn()[0].geometry.type, 'LineString');
  assert.equal(map.getLayer(PLACE_LAYER).paint['fill-extrusion-opacity'], 1); assert.deepEqual(map.getLayer(PLACE_LAYER).paint['fill-extrusion-color'], ['coalesce', ['get', 'color'], '#112233']);
  assert.equal(map.getLayer(PLACE_GROUND_LAYER).paint['line-color'], '#445566'); assert.deepEqual([...map.layers.keys()], [PLACE_GROUND_LAYER, PLACE_LAYER], 'the sign lies under the building');
  const inside = await tie(placeMap([basemapBuilding(100.68, 13.64)]), [place(off(0, 0))]);
  assert.deepEqual(inside.drawn().map(f => f.properties.render_as), ['extrusion'], 'no sign on a building the pin stands in');
  assert.ok(inside.drawn().every(f => !('_ring' in f)), 'the working ring is not handed to the map');
  // A page that draws the building itself (floor by floor): the finder answers, the map gets nothing.
  const own = placeMap([basemapBuilding(100.68, 13.64)]), {places} = await tie(own, [place(off(0, 0))], {layer: false, onSelect: () => {}});
  assert.equal(places.features().length, 1); assert.equal(places.stateOf('p').how, 'inside'); assert.deepEqual([...own.layers.keys()], []);
  places.update({places: []}); assert.equal(places.features().length, 0); places.dispose();
});

test('place: two places in one building draw it once with the rows of both; the page is told once, and not from its own update', async () => {
  const map = placeMap([basemapBuilding(100.68, 13.64), basemapBuilding(...off(60, 0))]);
  const {places, heard, settle} = await tie(map, [place(off(2, 2), {id: 'a', rowIds: ['r1'], color: '#abcdef'}), place(off(-20, 0), {id: 'b', rowIds: ['r2']}), place(off(60, 0), {id: 'c', rowIds: ['r3']})]);
  const f = places.features();
  assert.equal(f.length, 2); assert.deepEqual([f[0].properties.place_ids, f[0].properties.outlet_ids, f[0].properties.how, f[0].properties.color], [['a', 'b'], ['r1', 'r2'], 'inside', '#abcdef']);
  assert.equal(places.stateOf('b').how, 'nearest'); assert.equal(places.rings().length, 2); assert.equal(heard.length, 1);
  places.update({places: [place(off(60, 0), {id: 'c', rowIds: ['r3']})]}); assert.equal(places.features().length, 1, 'known already: drawn at once'); await settle();
  assert.equal(heard.length, 1);
  places.update({places: [place(off(60, 0), {id: 'c', rowIds: ['r3']})], hosts: [basemapBuilding(...off(60, 0), 20).geometry.coordinates[0]]});
  assert.equal(places.features().length, 0, 'a footprint the page draws itself is not drawn twice'); assert.equal(places.stateOf('c').how, 'inside');
  places.dispose(); assert.equal(map.getSource(PLACE_LAYER), undefined); assert.equal(map.getLayer(PLACE_GROUND_LAYER), undefined);
});

test('place: the marker stands in the building — on its own point inside, in front of the pin on a long row — at the height of the roof', async () => {
  const own = await tie(placeMap([basemapBuilding(100.68, 13.64)]), [place(off(5, 3))]);
  assert.deepEqual(own.places.anchorOf('p').slice(0, 2), off(5, 3)); assert.equal(own.places.anchorOf('p')[2], 14.4);
  const row = basemapBuilding(100.68, 13.64), [w, s] = off(-60, 10), [e, n] = off(60, 22);
  row.geometry.coordinates = [[[w, s], [e, s], [e, n], [w, n], [w, s]]];
  const long = await tie(placeMap([row]), [place(off(45, 0))]), [lon, lat] = long.places.anchorOf('p');
  assert.ok(lon > off(38, 0)[0] && lon < off(52, 0)[0], 'not in the middle of the row'); assert.ok(lat > off(0, 12)[1] && lat < off(0, 22)[1], 'behind the wall');
  assert.equal((await tie(placeMap([basemapBuilding(...off(200, 0))]), [place(off(0, 0))])).places.anchorOf('p'), null, 'no building, no other place for the marker');
});

test('place: the status line is the same on every page, in Thai and in English', () => {
  const words = (state, options) => buildingWords(state, options);
  assert.equal(words(undefined), '');
  assert.equal(words({how: 'inside'}), 'อาคารที่หมุดตั้งอยู่');
  assert.equal(words({how: 'nearest', distanceM: 8.2}), 'อาคารที่ใกล้หมุดที่สุด ห่าง 8 ม. · ยังไม่ยืนยันว่าเป็นหลังนี้');
  assert.equal(words({how: 'site', buildings: 6}), 'ทั้งโครงการ 6 อาคาร'); assert.equal(words({how: 'site', buildings: 6}, {unit: 'ศูนย์'}), 'ทั้งศูนย์ 6 อาคาร');
  assert.equal(words({how: 'none'}), 'ยังไม่พบอาคารในแผนที่ตรงจุดนี้');
  assert.equal(words({how: 'listed', buildings: 2}), 'อาคารตามพิกัดที่บันทึกไว้ 2 หลัง'); assert.equal(words({how: 'listed', buildings: 1}, {listed: 'อาคารชื่อเดียวกันใน OpenStreetMap'}), 'อาคารชื่อเดียวกันใน OpenStreetMap');
  for (const how of ['inside', 'nearest', 'site', 'none', 'listed']) assert.doesNotMatch(words({how, distanceM: 3, buildings: 2}, {lang: 'en'}), /[\u0E00-\u0E7F]|undefined|NaN/, how);
  assert.equal(words({how: 'nearest', distanceM: 8.2}, {lang: 'en'}), 'The building nearest to the pin, 8 m away · not confirmed as this one');
});

/* ---------- subdistricts (js/shell/subareas.js, 0.8.0) ---------- */

/** A small province: เขต 1039 holds two square subdistricts side by side, เขต 1047 a third one with a hole in it. */
const box = (x, y, w = 1000, h = 1000) => [x, y, w, 0, 0, h, -w, 0, 0, -h];
const SUB_FILE = {schema: 'citymeter-subdistricts/1', province: 'BKK', dopa: '10', retrievedOn: '2026-10-23',
  districts: [['1039', 'วัฒนา', 'Vadhana', 2.4e6, 100.51, 13.705], ['1047', 'บางนา', 'Bang Na', 1.2e6, 100.525, 13.705]],
  units: [['103901', 'คลองเตยเหนือ', 'Khlong Toei Nuea', 1.2e6, 100.505, 13.705, [[box(10050000, 1370000)]]], ['103902', 'คลองตันเหนือ', 'Khlong Tan Nuea', 0.8e6, 100.515, 13.705, [[box(10051000, 1370000)]]],
    ['104701', 'บางนาเหนือ', '', 12.4e6, 100.525, 13.705, [[box(10052000, 1370000), box(10052400, 1370400, 200, 200)]]]]};
const subStore = async (file = SUB_FILE) => { const s = createSubareaStore({fetchJSON: async () => file}); await s.ensure('BKK'); return s; };

test('subareas: a code names its province; the file is read once, and asked for again after a failure', async () => {
  assert.equal(Object.keys(DOPA).length, 77); assert.equal(new Set(Object.values(DOPA)).size, 77);
  assert.deepEqual([provinceOfCode('103902'), provinceOfCode('1039'), provinceOfCode('830101'), provinceOfCode('990101'), provinceOfCode('10'), provinceOfCode(''), provinceOfCode(null)], ['BKK', 'BKK', 'PKT', '', '', '', '']);
  const asked = [], heard = []; let down = true;
  const store = createSubareaStore({base: 'x/', onLoad: code => heard.push(code), onError: code => heard.push(`no ${code}`), fetchJSON: async url => { asked.push(url); if (down) throw new Error('503'); return SUB_FILE; }});
  assert.equal(await store.ensure('BKK'), null); assert.equal(store.stateOf('BKK'), 'failed'); assert.deepEqual(store.unitsOf('1039'), []); assert.equal(store.at([100.505, 13.705], 'BKK'), null);
  down = false;
  const [a, b] = await Promise.all([store.ensure('BKK'), store.ensure('BKK')]); assert.equal(a, b); await store.ensure('BKK');
  assert.deepEqual(asked, ['x/BKK.json', 'x/BKK.json'], 'once for the failure, once for all who ask after it'); assert.deepEqual(heard, ['no BKK', 'BKK']);
  assert.deepEqual(store.unitsOf('1039').map(u => u.code), ['103901', '103902']); assert.deepEqual(store.districtsOf('BKK').map(d => [d.code, d.units.length]), [['1039', 2], ['1047', 1]]);
  assert.equal(store.find('103902').name, 'คลองตันเหนือ'); assert.equal(store.find('1039').level, 'D'); assert.equal(store.find('103999'), null);
  assert.equal(await store.ensure('XXX'), null); assert.throws(() => decodeProvince({...SUB_FILE, province: 'PKT'}, 'BKK')); assert.throws(() => decodeProvince({schema: 'other/1'}, 'BKK'));
});

test('subareas: a point stands in one subdistrict; just outside every outline it goes to the nearest within 150 m, never further', async () => {
  const store = await subStore(), code = (lon, lat) => store.at([lon, lat], 'BKK')?.code || null;
  assert.deepEqual([code(100.505, 13.705), code(100.515, 13.705), code(100.521, 13.705)], ['103901', '103902', '104701']);
  assert.equal(code(100.51, 13.705), code(100.51, 13.705), 'a point on a shared edge always gets the same one');
  assert.equal(code(100.505, 13.7109), '103901', '100 m north of the outline'); assert.equal(code(100.505, 13.7125), null, '277 m away');
  assert.equal(code(100.525, 13.705), '104701', 'in the hole, 108 m from its edge'); assert.equal(code(NaN, 13.7), null); assert.equal(store.at(null, 'BKK'), null); assert.equal(store.at([100.505, 13.705], 'PKT'), null);
});

test('subareas: every row is counted once — by its own code, else its point; a point in another district never moves a row', async () => {
  const store = await subStore(), rows = [
    {id: 'code', sub: '103902', d: '1039', at: [100.505, 13.705]}, {id: 'point', at: [100.505, 13.705]}, {id: 'code of another district', sub: '104701', d: '1039', at: [100.505, 13.705]},
    {id: 'point elsewhere', d: '1039', at: [100.523, 13.702]}, {id: 'none', d: '1039'}, {id: 'sea', d: '1039', at: [100.505, 13.6]}, {id: 'unknown code', sub: '103977', at: [100.515, 13.705]}, {id: 'other', p: 'PKT', at: [98.3, 7.9]}];
  const got = assignSubareas(rows, store, {codeOf: r => r.sub, pointOf: r => r.at, provinceOf: r => r.p || 'BKK', districtOf: r => r.d});
  const ids = list => (list || []).map(r => r.id);
  assert.deepEqual(ids(got.byCode.get('103901')), ['point', 'code of another district']); assert.deepEqual(ids(got.byCode.get('103902')), ['code', 'unknown code']); assert.equal(got.byCode.has('104701'), false);
  assert.deepEqual([ids(got.conflict), ids(got.noPoint), ids(got.outside), ids(got.unread)], [['point elsewhere'], ['none'], ['sea'], ['other']]);
  assert.equal([...got.byCode.values()].flat().length + got.conflict.length + got.noPoint.length + got.outside.length + got.unread.length, rows.length);
  assert.deepEqual(got.placeOf.get(rows[3]), {district: '1039', code: '', why: 'conflict'}, 'it stays in the district it states'); assert.deepEqual(got.placeOf.get(rows[1]), {district: '1039', code: '103901', why: 'point'});
});

test('subareas: an address opens what exists — an unknown subdistrict its district, an unknown district its province', async () => {
  const store = await subStore(), open = value => { const {province, district, sub} = openedBy(parseAt(value), store); return [province, district, sub].join('/'); };
  assert.deepEqual(['BKK', 'BKK/D/1039', 'BKK/S/103902', 'BKK/S/103999', 'BKK/D/1099', 'BKK/S/109901', 'PKT/S/103902'].map(open), ['BKK//', 'BKK/1039/', 'BKK/1039/103902', 'BKK/1039/', 'BKK//', 'BKK//', 'PKT//']);
  assert.deepEqual(openedBy(null, store), {province: '', district: '', sub: ''});
  const crumbs = buildBreadcrumb({province: 'BKK', area: {id: '1039', name: 'วัฒนา', province: 'BKK'}, sub: {id: '103902', name: 'คลองตันเหนือ', province: 'BKK', district: '1039'}},
    {provinceByCode: c => ({code: c, th: 'กรุงเทพมหานคร'}), areaWord: p => levelWord('D', p), subWord: p => levelWord('S', p)});
  assert.equal(breadcrumbText(crumbs), 'ประเทศไทย › กรุงเทพมหานคร › เขตวัฒนา › แขวงคลองตันเหนือ');
});

test('subareas: the edge of a district is the edge of its subdistricts without the lines between them', async () => {
  const store = await subStore(), [line, ...more] = outerEdge(store.unitsOf('1039'));
  assert.equal(more.length, 0); assert.deepEqual(line[0], line.at(-1)); assert.equal(line.length, 7, 'six corners, two of them on the shared edge');
  const inner = line.slice(1).some((p, i) => p[0] === 100.51 && line[i][0] === 100.51); assert.equal(inner, false, 'the shared edge is not drawn');
  assert.deepEqual(areaBounds(store.find('1039')), [[100.5, 13.7], [100.52, 13.71]]); assert.equal(areaPoints(store.find('103901')).length, 5);
});

test('subareas: names, sizes and shares in the words of a reader, Thai and English', async () => {
  const store = await subStore(), sub = store.find('103902'), district = store.find('1039'), upcountry = {...sub, province: 'KKN'};
  assert.deepEqual([areaName(sub), areaName(district), areaName(upcountry), areaName({...upcountry, level: 'D'}), areaName(sub, 'en'), areaName(store.find('104701'), 'en')], ['แขวงคลองตันเหนือ', 'เขตวัฒนา', 'ตำบลคลองตันเหนือ', 'อำเภอคลองตันเหนือ', 'Khlong Tan Nuea', 'บางนาเหนือ']);
  assert.deepEqual([areaText(0.8e6), areaText(12.4e6), areaText(1.2e6), areaText(253e6), areaText(0.8e6, 'en'), areaText(0)], ['500 ไร่', '12.4 ตร.กม. (7,750 ไร่)', '1.2 ตร.กม. (750 ไร่)', '253 ตร.กม. (158,125 ไร่)', '0.8 km²', '']);
  assert.deepEqual([densityText(23, 12.4e6), densityText(3, 253e6), densityText(1, 2530e6), densityText(230, 12.4e6), densityText(0, 1e6)], ['1.9', '0.01', 'ไม่ถึง 0.01', '19', '0']);
  // Sparse ground is said per 100 square kilometres, one unit for a whole list.
  assert.deepEqual([densityPer([0.3, 0.02]), densityPer([0.07, 0]), densityPer([]), densityText(68, 984.5e6, 'th', 100), densityText(3, 253e6, 'en', 100)], [1, 100, 100, '6.9', '1.2']);
  assert.deepEqual([shareText(1, 4), shareText(1, 400), shareText(399, 400), shareText(400, 400), shareText(0, 4), shareText(1, 0), shareText(1, 400, 'en')], ['25%', 'ไม่ถึง 1%', '99%', '100%', '0%', '', 'under 1%']);
  assert.equal(boundaryText(sub, {district, provinceName: 'กรุงเทพมหานคร'}), 'ขอบเขตแขวง: คลองตันเหนือ เขตวัฒนา กรุงเทพมหานคร, CityMETER');
  assert.equal(boundaryText(district, {provinceName: 'Bangkok', lang: 'en'}), 'District boundary: Vadhana, Bangkok, CityMETER');
  const names = subareaNames(store.get('BKK')); assert.ok(names.english.some(([th, en]) => th === 'แขวงคลองตันเหนือ' && en === 'Khlong Tan Nuea')); assert.deepEqual(names.thai, ['บางนาเหนือ', 'แขวงบางนาเหนือ']);
});

test('subareas: the list ranks every subdistrict with a row, says zero only when it is one, and ends with the rows no one can place', async () => {
  const store = await subStore(), n = {103901: 3, 103902: 0}, base = {areas: store.unitsOf('1039'), countOf: c => n[c], colorOf: () => '#123456', unit: 'สาขา'};
  const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const known = subareaListHtml({...base, total: 3});
  assert.match(text(known), /^แขวงในเขตนี้ 1\/2 แขวง 1 คลองเตยเหนือ 100% ของเขต · 2\.5\/ตร\.กม\. 3 ไม่พบสาขา 1 แขวง คลองตันเหนือ$/);
  assert.match(known, /<button type="button" class="subarea-row" data-action="select-subarea" data-id="103901" aria-label="อันดับ 1 แขวงคลองเตยเหนือ 3 สาขา, 100% ของเขต, 2\.5 สาขา\/ตร\.กม\.">/);
  const wide = {...store.find('103901'), areaSqm: 253e6}; assert.match(text(subareaListHtml({...base, areas: [wide], total: 3})), /· 1\.2 ต่อ 100 ตร\.กม\. 3/); assert.match(text(subareaHead({area: wide, n: 3, total: 3, unit: 'สาขา'})), /· 1\.2 สาขา ต่อ 100 ตร\.กม\.$/);
  const part = text(subareaListHtml({...base, total: 6, unplaced: {noPoint: 2, conflict: [{}], outside: 0}}));
  assert.match(part, /50% ของเขต/); assert.match(part, /ยังไม่พบสาขาที่ระบุแขวงได้ 1 แขวง/); assert.match(part, /ไม่ระบุแขวง 3 สาขา ไม่มีพิกัดที่ใช้ได้ 2 · พิกัดอยู่คนละเขต 1$/); assert.doesNotMatch(part, /ไม่พบสาขา 1/);
  const en = text(subareaListHtml({...base, areas: store.get('BKK').units, countOf: () => 1, total: 5, unplaced: {noPoint: 2}, unit: 'branches', lang: 'en'}));
  assert.match(en, /^Subdistricts 3\/3 subdistricts 1 /); assert.match(en, /Subdistrict not known 2 branches no point 2$/); assert.match(en, /20% of the district/);
  assert.match(subareaListHtml({...base, areas: store.get('BKK').units, countOf: () => 1, total: 3, lang: 'en'}), /<span lang="th">บางนาเหนือ<\/span>/, 'a name without English is marked as Thai');
  assert.match(text(subareaListHtml({...base, areas: store.districtsOf('BKK'), countOf: () => 2, total: 4})), /^เขตในจังหวัดนี้ 2\/2 เขต 1 .* 50% ของจังหวัด/); assert.equal(subareaListHtml({}), '');
  const head = subareaHead({area: store.find('103901'), district: store.find('1039'), provinceName: 'กรุงเทพมหานคร', n: 3, total: 6, unit: 'สาขา'});
  assert.equal(text(head), 'แขวง · เขตวัฒนา · กรุงเทพมหานคร แขวงคลองเตยเหนือ Khlong Toei Nuea 1.2 ตร.กม. (750 ไร่) · 3 สาขา · 50% ของเขต · 2.5 สาขา/ตร.กม.');
  assert.match(head, /data-action="select-district" data-id="1039"/);
  assert.doesNotMatch(subareaListHtml({...base, areas: [{...store.find('103901'), name: '<b>', code: '"x"'}]}), /<b>|data-id=""x""/);
});

test('subareas: chips never cover each other, the page’s own boxes or the edge; the one without room is left out', () => {
  const bounds = {left: 0, top: 0, right: 400, bottom: 300}, at = (id, x, y) => ({id, x, y, w: 100, h: 24}), hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const items = [at('a', 200, 150), at('b', 205, 152), at('c', 210, 150), at('d', 20, 20), at('e', 200, 150)], page = [{left: 150, right: 260, top: 100, bottom: 140}];
  for (const least of [0, 44]) {
    const placed = [...placeChips(items, bounds, page, {least}).values()];
    placed.forEach((p, i) => { assert.ok(p.box.left >= 0 && p.box.right <= 400 && p.box.top >= 0 && p.box.bottom <= 300); assert.ok(!hit(p.box, page[0])); placed.slice(i + 1).forEach(q => assert.ok(!hit(p.box, q.box))); });
    if (least) assert.ok(placed.every(p => p.box.bottom - p.box.top >= 44), 'room for a finger');
  }
  assert.equal(placeChips([at('a', 200, 150)], bounds, [{left: 0, right: 400, top: 0, bottom: 300}]).size, 0); assert.deepEqual([...placeChips(items, bounds, [], {max: 1}).keys()], ['a'], 'the first is the most important');
});

test('subareas: the map gets the page’s own colours, a hatch for “not known”, an outline for zero, and tells which area was pressed', async () => {
  const store = await subStore(), states = new Map(), on = new Map(), layers = new Map(), sources = new Map([['water', {}]]);
  const map = {addImage() {}, hasImage: () => false, removeImage() {}, addSource: (id, s) => sources.set(id, {...s, setData(d) { this.data = d; this.sets = (this.sets || 0) + 1; }}), getSource: id => sources.get(id), removeSource: id => sources.delete(id),
    addLayer: (l, before) => layers.set(l.id, {...l, before}), getLayer: id => layers.get(id), removeLayer: id => layers.delete(id), setLayoutProperty: (id, k, v) => { layers.get(id)[k] = v; }, setFeatureState: ({source, id}, s) => states.set(`${source}:${id}`, {...states.get(`${source}:${id}`), ...s}),
    removeFeatureState() {}, on: (type, a, b) => on.set(`${type}:${b ? a : ''}`, b || a), off: (type, a, b) => on.delete(`${type}:${b ? a : ''}`), getCanvas: () => ({style: {}}), queryRenderedFeatures: () => [{properties: {area: '103901'}}]};
  const picked = []; let free = true;
  const sub = installSubareaLayers(map, {beforeId: 'missing', onPick: code => picked.push(code), accept: () => free, colors: () => ({outline: 'black'})});
  const fill = code => states.get(`subareas:${code}`), line = code => states.get(`subarea-lines:${code}`), counts = {103901: 4, 103902: 0};
  sub.update({areas: store.unitsOf('1039'), countOf: c => counts[c], colorOf: c => (counts[c] ? '#0A0B0C' : ''), selected: '103901'});
  assert.deepEqual([fill('103901').fill, fill('103901').filled, line('103901').selected, line('103902').zero, fill('103902').unknown], ['#0A0B0C', true, true, true, false]);
  assert.equal(layers.get(SUBAREA_LAYERS.fill).paint['fill-opacity'][2], 1, 'a data colour is solid or not there'); assert.equal(layers.get(SUBAREA_LAYERS.fill).visibility, 'visible');
  assert.deepEqual(sources.get('subarea-lines').data.features.map(f => f.properties.role), ['area', 'area', 'frame'], 'with the edge of the district round them');
  sub.update({areas: store.unitsOf('1039'), countOf: c => counts[c], colorOf: () => '#0A0B0C', unplaced: 2});
  assert.deepEqual([fill('103902').unknown, fill('103902').filled, line('103902').zero, line('103901').selected], [true, false, false, false], 'one of the rows without a place may stand there');
  assert.equal(sources.get('subareas').sets, 1, 'the same areas are not sent again');
  on.get(`click:${SUBAREA_LAYERS.hit}`)({features: [{properties: {code: '103902', area: '103902'}}]}); free = false; on.get(`click:${SUBAREA_LAYERS.hit}`)({features: [{properties: {area: '103901'}}]});
  assert.deepEqual(picked, ['103902'], 'a press the page has taken (a pin, a building) is not an area’s'); assert.equal(sub.hitTest({x: 1, y: 1}), '103901');
  sub.update({areas: store.unitsOf('1039'), countOf: () => 1, colorOf: () => '#0A0B0C', fill: c => c === '103901'});
  assert.deepEqual([fill('103901').filled, fill('103902').filled, fill('103902').unknown], [true, false, false], 'inside one subdistrict only its own colour stays');
  sub.update({areas: store.districtsOf('BKK'), countOf: () => 1, colorOf: () => '#0A0B0C'});
  assert.deepEqual(sources.get('subareas').data.features.map(f => f.properties.area), ['1039', '1039', '1047'], 'districts of a province are drawn from the same outlines'); assert.equal(sources.get('subareas').sets, 2);
  sub.update({visible: false}); assert.ok(Object.values(SUBAREA_LAYERS).every(id => layers.get(id).visibility === 'none')); assert.equal(sub.hitTest({x: 1, y: 1}), '');
  sub.dispose(); assert.equal(layers.size, 0); assert.equal(on.size, 0); assert.deepEqual([...sources.keys()], ['water']);
});

test('subareas.css and subareas.js write no colour value and no faded one, use only tokens every theme defines, and keep caption size and 44 px targets', () => {
  const read = rel => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8'), js = read('js/shell/subareas.js'), css = read('subareas.css').replace(/\/\*[\s\S]*?\*\//g, ''), theme = read('assets/theme.css');
  for (const text of [js, css]) assert.doesNotMatch(text, /#[0-9a-fA-F]{6}\b|rgba?\(|hsla?\(/);
  assert.doesNotMatch(css, /opacity|border-left|border-inline-start/, 'no faded colour, no coloured side rail');
  for (const m of [...css.matchAll(/var\((--[a-z0-9-]+)\)/g), ...js.matchAll(/token\('(--[a-z0-9-]+)'\)/g)]) assert.match(theme, new RegExp(`${m[1]}\\s*:`), `${m[1]} is defined in assets/theme.css`);
  for (const m of css.matchAll(/font-size: ([^;]+);/g)) assert.ok(parseFloat(m[1]) >= 0.75 && m[1].endsWith('rem'), `font-size ${m[1]} is caption or larger`);
  assert.match(css, /button\.subarea-row \{[^}]*min-block-size: 44px;/); assert.match(css, /\.subarea-zero > summary \{[^}]*min-block-size: 44px;/);
  assert.match(css, /@media \(pointer: coarse\) \{\s*button\.subarea-chip::after \{ block-size: 44px; \}\s*button\.subarea-link \{[^}]*min-block-size: 44px;/);
});

test('shell: every GeoJSON source of the shell sets its maxzoom (MapLibre 5.6.2 throws under a pitched camera above the default of a source)', () => {
  let n = 0;
  for (const name of readdirSync(new URL('../js/shell/', import.meta.url)).filter(f => f.endsWith('.js'))) {
    const src = readFileSync(new URL(`../js/shell/${name}`, import.meta.url), 'utf8');
    for (const [call] of src.matchAll(/addSource\([^;]*?type: 'geojson'[^;]*?\);/g)) { n++; assert.match(call, /maxzoom: GEOJSON_MAXZOOM/, `${name}: ${call.slice(0, 90)}`); }
    if (/maxzoom: GEOJSON_MAXZOOM/.test(src)) assert.match(src, /const GEOJSON_MAXZOOM = 24;/, `${name}: the constant is 24, the most geojson-vt allows`);
  }
  assert.ok(n >= 4, `found ${n} GeoJSON sources in the shell`);
});

/* ---------- the look of a family, a source and its round, the market reading (citymeter-shell 0.9.0) ---------- */
test('scene.js: six families read one table; a colour that carries data is opaque in every family and state; an unknown family is an error', async () => {
  const {sceneFor, FAMILIES, expectations} = await import('../js/shell/scene.js');
  assert.deepEqual(Object.keys(FAMILIES), ['shop', 'place', 'home', 'ground', 'area', 'line']);
  for (const f of Object.keys(FAMILIES)) {
    const look = sceneFor(f);
    assert.equal(look.place.opacity, 1); assert.equal(look.data.opacity, 1);
    const route = {city: 0.22, focus: 0.42, between: 0.42};      // the route is the subject: its buildings are see-through in every state (0.10.0)
    assert.deepEqual(look.grey('rest'), f === 'line' ? route : {city: 0.22, focus: 1, between: 0.18}); assert.deepEqual(look.grey('open'), f === 'line' ? route : {city: 0.16, focus: 0.62, between: 0.14});
    assert.ok(Object.isFrozen(look) && Object.isFrozen(look.open));
    assert.ok(look.cornerM(16) >= 3 && look.cornerM(16) <= 12 && look.offsetM(6) >= 1);
  }
  assert.equal(sceneFor('ground').place.modelMaxM, 0); assert.equal(sceneFor('shop').place.modelMaxM, undefined); assert.equal(sceneFor('shop').cameraOnOpen(), 'eye'); assert.equal(sceneFor('ground').cameraOnOpen(), 'model'); assert.equal(sceneFor('place').cameraOnOpen('point', 400), 'model');
  assert.deepEqual(sceneFor('shop').frameOnOpen('lone'), {frame: 'building', maxZoom: 19, side: 0.2}); assert.deepEqual(sceneFor('shop').frameOnOpen(), {frame: 'point', zoom: 16});
  assert.throws(() => sceneFor('park'), /unknown family/);
  assert.equal(expectations().place.open.place, 1);
});

test('scene.js: an in-focus footprint grows, keeps its hole and holds the original outline', async () => {
  const {sceneFor} = await import('../js/shell/scene.js');
  const ring = [[100.5, 13.75], [100.5004, 13.75], [100.5004, 13.7503], [100.5, 13.7503], [100.5, 13.75]], hole = [[100.5001, 13.7501], [100.5001, 13.7502], [100.5003, 13.7502], [100.5003, 13.7501], [100.5001, 13.7501]];
  const out = sceneFor('place').shape({type: 'Polygon', coordinates: [ring, hole]}, 17).coordinates, xs = out[0].map(p => p[0]), ys = out[0].map(p => p[1]);
  assert.equal(out.length, 2); assert.ok(out[0].length > ring.length);
  assert.ok(Math.min(...xs) < 100.5 && Math.max(...xs) > 100.5004 && Math.min(...ys) < 13.75 && Math.max(...ys) > 13.7503);
});

/** Pages with a 3D scene that has not been moved to a family yet; a name leaves this list when its page reads js/look.js. */
const LOOK_LATER = ['citymeter-landexpropriation'];
/** Scene numbers a page must read from its family instead of typing them. */
const TYPED = [['the opacity of a 3D layer', /'fill-extrusion-opacity':\s*[0-9.]+/], ['the opacities of the grey buildings', /\bSCENE\s*=\s*Object\.freeze\(\{\s*default:\s*\{city:\s*[0-9.]/],
  ['the fade distance', /\bFADE_(?:NEAR|FAR)_M\s*=\s*\d/], ['the number of tiles', /\bMAX_TILES\s*=\s*\d/], ['the lift', /\bHEIGHT_LIFT_M\s*=\s*[0-9.]/], ['the corner', /4 \* metresPerPixel/]];
test('the 3D scene of this page has the look of its family: js/look.js names it, and no page file types a scene number', async () => {
  const root = new URL('../', import.meta.url), {name} = JSON.parse(readFileSync(new URL('package.json', root), 'utf8')), {CAMERA} = await import('../js/shell/camera.js');
  for (const sub of ['', 'industrialestate/']) {
    const dir = new URL(`${sub}js/`, root); let files; try { files = readdirSync(dir).filter(f => f.endsWith('.js')).map(f => [f, readFileSync(new URL(f, dir), 'utf8')]); } catch { continue; }
    if (LOOK_LATER.includes(name) || !files.some(([f]) => f === 'massing.js')) continue;                 // no buildings on this page
    assert.match(files.find(([f]) => f === 'look.js')?.[1] || '', /sceneFor\('(shop|place|home|ground|area|line)'\)/, `${sub}js/look.js names the family`);
    for (const [f, src] of files) for (const [what, typed] of TYPED) assert.doesNotMatch(src, typed, `${sub}js/${f} types ${what}`);
    const own = files.find(([f]) => f === 'camera.js')?.[1] || '';                   // a page's own camera file keeps the shared presets
    for (const k of ['model', 'eye']) { const m = own.match(new RegExp(`\\b${k}: \\{pitch: ([0-9.]+), bearing: ([0-9.]+), fov: ([0-9.]+)`)); if (m) assert.deepEqual(m.slice(1).map(Number), [CAMERA[k].pitch, CAMERA[k].bearing, CAMERA[k].fov], `${sub}js/camera.js ${k}`); }
  }
});

test('scene.js: solid neighbours round what is open, and one corner for the lit building and the buildings round it', async () => {
  const {sceneFor} = await import('../js/shell/scene.js'), look = sceneFor('shop'), km = p => [(p[0] - 100.5) * 111320 * Math.cos((13.75 * Math.PI) / 180), (p[1] - 13.75) * 110574];
  const ring = look.around([[100.5, 13.75], [undefined, undefined], [NaN, 13]]), d = ring.map(km).map(([x, y]) => Math.hypot(x, y));
  assert.deepEqual(ring[0], ring.at(-1)); assert.ok(d.every(v => Math.abs(v - look.open.aroundM) < 2), 'one point: a circle of the family’s reach');
  const wide = look.around([[100.5, 13.75], [100.503, 13.752]], 100); assert.ok(Math.min(...wide.map(p => p[0])) < 100.5 && Math.max(...wide.map(p => p[0])) > 100.503, 'several points: their box, grown');
  assert.equal(look.around([]), null); assert.equal(look.around([[undefined, undefined]]), null); assert.equal(sceneFor('area').around([[100.5, 13.75]]), null, 'an area is its own outline');
  assert.deepEqual([[74, 25], [9, 64], [74, 200], [74, 450], [74, 900], [30, 0]].map(([h, a]) => Math.round(look.modelHeight(h, a) * 10) / 10), [12.5, 9, 19, 30, 74, 30], 'a modelled height: a shophouse is never a tower, a large building keeps its own');
  let zoom = 16.4; const map = {getZoom: () => zoom}, {shaped, step} = look.shaper(map), house = basemapBuilding(100.68, 13.64, 20), first = shaped(house);
  assert.deepEqual(first.geometry, look.shape(house.geometry, 16, house.geometry.coordinates[0][0][1])); assert.equal(first.properties, house.properties);
  assert.equal(shaped(house).geometry, first.geometry, 'kept for the zoom step'); zoom = 17.2; assert.notEqual(shaped(house).geometry, first.geometry); assert.equal(step(), 17);
  assert.ok(house.geometry.coordinates[0].length === 5 && first.geometry.coordinates[0].length > 5, 'the published footprint is untouched');
});

test('map-style.js: the flat building footprints lie beneath every data colour, and the first line layer stays the anchor of the data fills', async () => {
  const {buildMapStyle, DATA_FILL_BEFORE} = await import('../js/shell/map-style.js');
  for (const theme of ['light', 'dark']) { const ids = buildMapStyle(theme).layers.map(l => l.id); assert.equal(ids.indexOf('building') + 1, ids.indexOf(DATA_FILL_BEFORE)); assert.ok(ids.indexOf('building') > ids.indexOf('water')); }
});

test('installPlaceBuildings takes the look of the family: opacity, shape and lift come from scene.js, and without one nothing changes', () => {
  const src = readFileSync(new URL('venue-campus.js', SHELL), 'utf8');
  assert.match(src, /'fill-extrusion-opacity': scene \? scene\.place\.opacity : 1/);
  assert.match(src, /coordinates: drawnShape\(part\) \|\| \[growRingM\(part\.outer, DRAW_OFFSET_M\)/);
});

test('place: a line on the ground only round a building that is the nearest one, once a page has the look of its family', async () => {
  const {sceneFor} = await import('../js/shell/scene.js'), house = basemapBuilding(100.68, 13.64), far = basemapBuilding(...off(60, 0));
  const lines = ({drawn}) => drawn().filter(f => f.geometry.type.includes('Line')).map(f => f.properties.how), points = [[100.68, 13.64], off(60, 0)];
  const map = () => placeMap([house, far], [keyOf(100.68, 13.64)]);
  assert.deepEqual(lines(await tie(map(), [place(off(0, 0), {points})])), ['listed', 'listed']);
  assert.deepEqual(lines(await tie(map(), [place(off(0, 0), {points})], {scene: sceneFor('ground')})), []);
  assert.deepEqual(lines(await tie(map(), [place(off(17, 0))], {scene: sceneFor('ground')})), ['nearest']);
});

test('venue-xray.js: a lit building has an edge at each corner and none at the facets of a rounded one, so a rounded corner shows no stripes', async t => {
  try { readFileSync(new URL('../js/vendor/earcut.js', import.meta.url)); } catch { return t.skip('no lit building on this page'); }
  const {buildSolid} = await import('../js/shell/venue-xray.js'), {sceneFor} = await import('../js/shell/scene.js');
  const merc = ([x, y], z) => ({x: x / 360, y: -y / 360, z: z / 4e7}), house = {...basemapBuilding(100.68, 13.64, 20)}, solid = f => buildSolid([{...f, properties: {display_base_m: 0, display_height_m: 20}}], merc);
  const square = solid(house), round = solid({...house, geometry: sceneFor('place').shape(house.geometry, 17, 13.64)}), sides = n => n / 2;      // two points a line: a top and a bottom edge a side, and one edge a corner
  assert.equal(sides(square.lineCount), 4 * 3); const ring = sceneFor('place').shape(house.geometry, 17, 13.64).coordinates[0].length - 1;
  assert.ok(ring > 8); assert.equal(sides(round.lineCount), ring * 2, 'only the outline of the roof and of the ground');
});

test('freshness.js: a source is late by its own cycle, twice late leaves conclusions, no round is never late, and nothing is guessed', async () => {
  const {createFreshness, stateOf, wordsOf, periodEnd, validFreshness, LATE_AFTER, loadFreshness} = await import('../js/shell/freshness.js');
  const day = s => new Date(`${s}T09:00:00`), src = (cycle, newest, more) => ({id: cycle, th: 'แหล่ง', en: 'Source', cycle, newest, readOn: '2026-12-20', ...more});
  assert.equal(periodEnd('2026-11') - periodEnd('2026-10'), 30); assert.equal(periodEnd('2026'), periodEnd('2026-12-31')); assert.equal(periodEnd('2026-13'), null); assert.equal(periodEnd(null), null);
  assert.equal(stateOf(src('monthly', '2026-11'), day('2026-12-25')).state, 'fresh');
  assert.equal(stateOf(src('monthly', '2026-09'), day('2026-12-25')).state, 'late');
  assert.equal(stateOf(src('monthly', '2026-06'), day('2026-12-25')).state, 'late2');
  assert.equal(stateOf(src('monthly', '2026-06', {lateAfterDays: 400}), day('2026-12-25')).state, 'fresh');
  assert.equal(stateOf(src('event', '2020'), day('2026-12-25')).state, 'unknown'); assert.equal(stateOf(src('monthly', null), day('2026-12-25')).state, 'unknown');
  assert.deepEqual(['2020', null].map(n => { const s = stateOf(src('round', n), day('2026-12-25')); return [s.basis, s.state]; }), [['newest', 'late2'], ['readOn', 'fresh']]);
  assert.equal(wordsOf(src('monthly', '2026-11'), day('2026-12-25'), {lang: 'th'}), '');
  assert.equal(wordsOf(src('monthly', '2026-09'), day('2026-12-25'), {lang: 'th'}), 'รอข้อมูลรอบใหม่ · ล่าสุด ก.ย. 2569');
  assert.equal(wordsOf(src('monthly', '2026-09'), day('2026-12-25'), {lang: 'en'}), 'waiting for the next round · latest Sep 2026');
  const doc = {schema: 'citymeter-freshness/1', demo: 'x', builtOn: '2026-12-25', sources: [src('monthly', '2026-06', {id: 'a', uses: ['count']}), src('yearly', '2025', {id: 'b', uses: ['trend']})]}, fresh = createFreshness(doc);
  assert.equal(fresh.usable('a', day('2026-12-25')), false); assert.equal(fresh.usable('b', day('2026-12-25')), true); assert.equal(fresh.usable('zz'), true);
  assert.match(fresh.html({lang: 'th', today: day('2026-12-25')}), /data-state="late2"/); assert.equal(fresh.html({lang: 'th', today: day('2026-12-25'), uses: ['trend']}), '');
  assert.equal(validFreshness({...doc, sources: [src('weekly', '2026')]}), false); assert.equal(LATE_AFTER.unknown, null);
  assert.equal(await loadFreshness(async () => { throw new Error('404'); }), null);
});

test('market.js, its stylesheet and its icons travel together: the module reads the packs of Administrative Area and types no colour of its own', async () => {
  const {createMarket} = await import('../js/shell/market.js');
  const market = createMarket({fetchJSON: async () => { throw new Error('no network in tests'); }, dataset: 'pharmacy'});
  for (const k of ['mount', 'ensure', 'sectionHTML', 'placeHTML', 'headline']) assert.equal(typeof market[k], 'function', k);
  const css = readFileSync(new URL('../market.css', import.meta.url), 'utf8');
  assert.match(css, /market-icons\.woff2/); assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /font-size:\s*(?:[0-9]|1[01])px/, 'no text under 12 px');
});

test('a site that publishes no market layer shows no market section: the file is asked for once and its place is taken away; a slow or broken one still says so (0.15.0)', async () => {
  const {createMarket} = await import('../js/shell/market.js'), view = {code: 'KKN'};
  for (const [error, absent] of [[Object.assign(new Error('data'), {status: 404}), true], [new Error('404 /data/market/index.json'), true], [new Error('HTTP 503'), false], [new Error('late'), false]]) {
    let asked = 0;
    const market = createMarket({fetchJSON: async () => { asked++; throw error; }, dataset: 'pharmacy'});
    await market.ensure(view); const first = asked; await market.ensure(view);
    assert.equal(market.state(view), 'failed');
    assert.equal(asked === first, absent, `${error.message}: asked again only when it may come`);
  }
  const text = readFileSync(new URL('../js/shell/market.js', import.meta.url), 'utf8');
  assert.match(text, /if \(absent\(\)\) \{ host\.remove\(\); strip\.remove\(\); return; \}/);
});

test('what opens, grows or closes: a date means its last day, a row stands as its source and the day allow, and nothing is called open or closed unchecked (0.15.0)', async () => {
  const {endOf, standOf, dayText, decodeComing} = await import('../js/shell/coming.js'), on = '2027-01-01';
  assert.deepEqual(['2027', '2027-Q2', '2028-02', '2027-01-19', '2030-11'].map(endOf), ['2027-12-31', '2027-06-30', '2028-02-29', '2027-01-19', '2030-11-30']);
  const stand = (state, open, today = on) => standOf({state, open}, today);
  assert.deepEqual([stand('building', '2027'), stand('building', '2026-Q4'), stand('announced', '2029'), stand('approved', '2029'), stand('delayed', '2027-Q1'), stand('delayed', '2026'), stand('opened', '2026-12'), stand('opened_partly', '2027-Q2'), stand('opened_partly', '2026-Q2'), stand('closed', '2026-07-31'), stand('closing', '2027-01-19'), stand('closing', '2027-01-19', '2027-01-20')],
    ['building', 'late', 'said', 'said', 'moved', 'late', 'here', 'part', 'here', 'gone', 'going', 'left']);
  assert.deepEqual([dayText('2027-Q2', 'th'), dayText('2027-Q2', 'en'), dayText('2027-Q2', 'th', true), dayText('2027', 'th', true), dayText('2030-07', 'en', true)], ['ไตรมาส 2 ปี 2570', 'Q2 2027', 'ไตรมาส 2', '', 'Jul']);
  assert.throws(() => decodeComing({schema: 'x', rows: [], sources: []}), /citymeter-coming/);
});

test('what opens, grows or closes around a place: an area by its codes, a point by distance, the stations of a line as one row, late ones apart, and an empty list is not “nothing” (0.15.0)', async () => {
  const {comingAt, comingHtml, sayComing, comingLines, comingSource, wayTo, halfWay} = await import('../js/shell/coming.js'), today = '2027-01-01';
  const row = (id, more) => ({id, kind: 'centre', what: 'new', th: `ศูนย์ ${id}`, en: `Centre ${id}`, p: 'KKN', d: '4001', s: '400101', lon: 102.83, lat: 16.43, at: 'site', state: 'building', on: '2026-12-01', open: '2028', by: 'developer', grade: 'A', src: [0], ...more});
  const rows = [row('A'), row('B', {lon: 102.84, state: 'announced', open: '2027-Q3', by: 'news'}), row('L', {state: 'building', open: '2026-06', lon: 102.835}), row('C', {state: 'closed', what: 'closed', open: '2026-07-31', lon: 102.832}), row('FAR', {lon: 103.4, d: '4004', s: '400401'}), row('U', {lon: undefined, lat: undefined, open: '2029'}),
    ...[1, 2, 3].map(i => row(`S${i}`, {kind: 'station', sub: 'LINE', th: `สถานี ${i}`, en: `Stop ${i}`, lon: 102.83 + i / 1000, open: '2030', by: 'government'})), row('R', {kind: 'road', sub: 'motorway', lon: undefined, lat: undefined, d: '', s: undefined, line: ['_ibE_seK'], also: [['NMA', '']], open: '2030'})];
  const doc = {schema: 'citymeter-coming/1', readOn: today, lines: {LINE: {th: 'สายทดสอบ', en: 'Test line'}}, sources: [['ต้นทาง', 'Origin', 'https://example.org/a?b=1&c=<x>', '2026-12-01']], rows};
  const at = (view, o) => comingAt(doc, view, {today, ...o}), ids = c => c.ahead.map(([y, l]) => [y, l.map(x => `${x.row.id}${x.n > 1 ? `×${x.n}` : ''}`).join()]);
  assert.deepEqual(ids(at({code: 'KKN'})), [['2027', 'B'], ['2028', 'A,FAR'], ['2029', 'U'], ['2030', 'S1×3,R']]); assert.deepEqual(ids(at({code: 'NMA'})), [['2030', 'R']]);
  assert.deepEqual(ids(at({code: 'KKN/D/4004'})), [['2028', 'FAR']]); assert.equal(at({code: 'KKN/S/400199'}).far, 7); assert.equal(at({code: 'KKN/D/4001'}).late[0].row.id, 'L'); assert.deepEqual(at({code: 'TH'}).ahead.map(([y, l]) => [y, l.length]), [['2030', 2]]);
  const near = at({lon: 102.83, lat: 16.43, province: 'KKN', district: '4001'});
  assert.deepEqual(ids(near), [['2027', 'B'], ['2028', 'A'], ['2029', 'U'], ['2030', 'S1×3']], 'within 5 km, and a row of the district whose point is not known'); assert.equal(near.ahead[2][1][0].m, null); assert.ok(Math.abs(near.ahead[0][1][0].m - 1068) < 5);
  assert.deepEqual([near.n, near.building, near.said, near.late.length, near.past.length], [5, 3, 1, 1, 1]);
  assert.deepEqual(halfWay([[[100, 0], [100.001, 0]], [[100, 0], [100, 0.002], [100, 0.01]]]).map(v => +v.toFixed(6)), [100, 0.005], 'the middle of the longest line');
  assert.deepEqual([wayTo(100, 13, 100, 14), wayTo(100, 13, 101, 13), wayTo(100, 13, 99, 12)].map(w => w[1]), ['north', 'east', 'south-west']);
  for (const lang of ['th', 'en']) {
    const html = comingHtml(near, {lang, ico: () => '', view: {lon: 102.83, lat: 16.43}, pressed: 'A'}), words = html.replace(/<[^>]+>/g, ' ');
    assert.match(html, /data-value="A" aria-pressed="true"/); assert.doesNotMatch(html, /data-value="U"/, 'a row without a point is no button'); assert.match(html, /href="https:\/\/example\.org\/a\?b=1&amp;c=&lt;x&gt;" target="_blank" rel="noopener noreferrer"/); assert.doesNotMatch(words, /undefined|NaN|null/);
    if (lang === 'en') assert.doesNotMatch(words, /[\u0e00-\u0e7f]/); else assert.match(words, /เลยกำหนดแล้ว ยังไม่พบว่าเปิด/);
    assert.match(sayComing(at({code: 'KKN/D/4003'}), {lang, where: lang === 'en' ? 'X' : 'เอกซ์'}), lang === 'en' ? /does not hold every project/ : /ไม่ได้แปลว่าไม่มี/); assert.match(comingSource(near, lang), lang === 'en' ? /not a forecast by CityMETER/ : /ไม่ใช่การคาดการณ์ของ CityMETER/);
  }
  const {figure} = await import('../js/shell/brief.js');
  for (const [lang, L] of [['en', (th, en) => en], ['th', th => th]]) {
    const said = [], leads = []; comingLines({say: (kind, id, to, strength, lead, line) => { said.push([kind, id, to]); leads.push([lead, line]); }}, {coming: near, L, lang, id: 'shoppingcenter', cfg: {mode: 'market'}});
    assert.deepEqual(said, [['opportunity', 'soon', 'ahead'], ['risk', 'went', 'ahead'], ['risk', 'rival', 'ahead']]);
    for (const [lead, line] of leads) { assert.match(figure(lead).num, /^<?[1-9]/, `${lead}: the strip shows the distance large, never a 0`); assert.ok(line && !/undefined|null|NaN/.test(lead + line), lead); }
  }
  // a centre that closed is no news to itself, and is to a shop inside it
  const here = {...near, ahead: [], past: near.past.map(x => ({...x, m: 20}))}, words = id => { const out = []; comingLines({say: (...x) => out.push(x[4])}, {coming: here, L: th => th, lang: 'th', id, cfg: {mode: 'market'}}); return out; };
  assert.deepEqual(words('shoppingcenter'), []); assert.match(words('bank')[0], /^<60 ม\. ถึง.+ที่(ปิดแล้ว|แจ้งว่าปิด)$/);
  // … and its own row reads “here” on its own page, a distance on any other; a name that ends in a bracket or a figure keeps a space before the Thai word (0.16.0)
  const text = own => comingHtml({...near, past: near.past.map(x => ({...x, m: 20}))}, {lang: 'th', ico: () => '', view: {lon: 102.83, lat: 16.43}, own}).replace(/<[^>]+>/g, ' ');
  assert.match(text('shoppingcenter'), /ที่นี่ ·/); assert.doesNotMatch(text('bank'), /ที่นี่ ·/); assert.match(text('bank'), /ไม่ถึง 60 ม\./);
  for (const [th, wanted] of [['ห้าง (เดิม)', 'ถึงห้าง (เดิม) ที่'], ['ห้าง 2', 'ถึงห้าง 2 ที่'], ['ห้างเอ', 'ถึงห้างเอที่']]) { here.past = near.past.map(x => ({...x, m: 20, row: {...x.row, th}})); assert.ok(words('bank')[0].includes(wanted), words('bank')[0]); }
});

test('a map that cannot start says why in words, never in the text of the error (0.15.0)', async () => {
  const {mapTrouble} = await import('../js/shell/maplibre-guard.js'), warn = console.warn; console.warn = () => {};
  const gl = new Error('{"requestedAttributes":{"alpha":true},"statusMessage":"Could not create a WebGL context","type":"webglcontextcreationerror","message":"Failed to initialize WebGL"}');
  assert.match(mapTrouble(gl, 'th'), /WebGL/); assert.match(mapTrouble(gl, 'en'), /hardware acceleration/);
  assert.match(mapTrouble(new TypeError('Failed to fetch dynamically imported module'), 'th'), /อินเทอร์เน็ต/); assert.match(mapTrouble(new Error('x'), 'en'), /another browser/); assert.ok(mapTrouble(null, 'th').length > 20);
  for (const e of [gl, new Error('a "b" {c}'), null]) for (const lang of ['th', 'en']) assert.doesNotMatch(mapTrouble(e, lang), /[{}"<>]/);
  console.warn = warn;
  const app = new URL('../js/app.js', import.meta.url);
  if (existsSync(app)) assert.doesNotMatch(readFileSync(app, 'utf8'), /class="hint"(?: translate="no")?>\$\{(?:esc|escapeHTML)\(e(?:rror)?\.message/, 'the page prints no error text');
});

test('a flat view takes the room beside the key when that shows the area larger; a phone and a page without a key keep their own (0.10.0)', async () => {
  const {roomier} = await import('../js/shell/camera.js'), rect = (left, top, width, height) => ({getBoundingClientRect: () => ({left, top, width, height, right: left + width, bottom: top + height})});
  const map = (width, height, [w, h]) => ({getContainer: () => rect(0, 48, width, height), cameraForBounds: (_, {padding: p}) => ({zoom: Math.log2(Math.min((width - p.left - p.right) / w, (height - p.top - p.bottom) / h))})});
  const over = {top: 62, right: 24, left: 24, bottom: 280}, key = rect(8, 350, 380, 220), tray = rect(0, 574, 928, 52), tall = [1, 1.9], wide = [3, 1];
  assert.deepEqual(roomier(map(928, 578, tall), null, over, {key, tray}), {top: 62, right: 64, left: 404, bottom: 106}, 'a tall country stands beside the key');
  assert.equal(roomier(map(928, 578, wide), null, over, {key, tray}), over, 'a wide province stays over it');
  assert.equal(roomier(map(393, 700, tall), null, over, {key, tray}), over, 'a phone');
  assert.equal(roomier(map(928, 578, tall), null, over, {key: null, tray}), over, 'no key');
  assert.equal(roomier({}, null, over, {key, tray}), over, 'a map that is not there yet');
});

test('in the family of routes every grey building is see-through, at rest and while something is open (0.10.0)', async () => {
  const {sceneFor} = await import('../js/shell/scene.js'), line = sceneFor('line'), place = sceneFor('place');
  for (const state of ['rest', 'open']) for (const tier of ['city', 'focus', 'between']) assert.ok(line.grey(state)[tier] < 0.5, `${state} ${tier}`);
  assert.equal(line.place.opacity, 1, 'the open station stays opaque'); assert.equal(place.grey('rest').focus, 1, 'the neighbours of a place stay solid');
});

/* ---- the name typed (0.11.0): js/shell/fuzzy.js, js/shell/search.js ---- */

test('search keys: what never changes a name is cleaned away, key1 drops tone marks, key2 reads letters that sound alike as one', () => {
  assert.equal(key1('แม่ฮ่องสอน'), 'แมฮองสอน');
  assert.equal(key1('Chiang-Mai'), 'chiangmai');
  assert.equal(key1('เชียงใหม'), key1('เชียงใหม่'));
  assert.notEqual(key0('เชียงใหม'), key0('เชียงใหม่'), 'letter for letter they differ');
  assert.equal(clean('กรุงเทพฯ'), 'กรุงเทพ');
  assert.equal(clean('  ราม   ๖๑ '), 'ราม 61', 'spaces and Thai digits');
  assert.equal(clean('เเม่ริม'), 'แม่ริม', 'two เ typed for แ');
  assert.equal(clean('Café'), 'cafe');
  assert.equal(key2('ชมภู'), key2('ชมพู'));
  assert.equal(key2('เชียงไหม่'), key2('เชียงใหม่'));
  assert.equal(key2('บุรีรัมย์'), key2('บุรีลัมย์'));
  assert.equal(key2('Phuket'), key2('Puket'));
  assert.equal(key2('Koh Samui'), key2('Ko Samui'));
  // Pairs that are different names stay apart: ข/ค, ถ/ท, ผ/พ, ส/ซ.
  for (const [a, b] of [['ขอนแก่น', 'คอนแก่น'], ['ถาวร', 'ทาวร'], ['ผา', 'พา'], ['สาย', 'ซาย']]) assert.notEqual(key2(a), key2(b), `${a} / ${b}`);
});

test('search keys: plain names take a short way through the same rules (the answers are those of the long way)', () => {
  // A character outside Thai and ASCII sends a text the long way: a zero-width space, which clean() drops, and a
  // typographic apostrophe, which the keys drop. With them the answers must be the same as without.
  const hidden = String.fromCharCode(0x200B), apostrophe = String.fromCharCode(0x2019);
  const c = (...codes) => String.fromCharCode(...codes);
  const samples = ['กรุงเทพฯ', 'เเม่ริม', '  ราม   61 ', 'A.B.C. Co., Ltd.', 'ร.ร.วัดบางพระ', 'อบต.บางพระ', 'x,y', 'tab\there', '100 ปี (2513)', 'บริษัท คิวเอ็มบี จำกัด', 'Siam @ Siam', 'เซ็นทรัล-ลาดพร้าว',
    // marks typed out of order (a tone mark before the vowel below), ํ + า for ำ, ๆ and ฺ
    `ผ${c(0x0E49, 0x0E39)}`, `น${c(0x0E4D, 0x0E49, 0x0E32)}`, `ก${c(0x0E38, 0x0E3A)}`, `ต่าง${c(0x0E46)}`, `พ${c(0x0E3A)}ล`, `${c(0x0E3F)}100`];
  for (const x of samples) {
    assert.equal(clean(x), clean(`${hidden}${x}${hidden}`), `clean ${JSON.stringify(x)}`);
    assert.equal(key0(x), key0(`${x}${apostrophe}`), `key0 ${JSON.stringify(x)}`);
    assert.equal(key1(x), key1(`${x}${apostrophe}`), `key1 ${JSON.stringify(x)}`);
    assert.equal(key2(x), key2(`${apostrophe}${x}`), `key2 ${JSON.stringify(x)}`);
  }
  assert.equal(clean(`ผ${c(0x0E49, 0x0E39)}`), `ผ${c(0x0E39, 0x0E49)}`, 'marks are put in their order');
  assert.equal(key1(`น${c(0x0E4D, 0x0E49, 0x0E32)}`), key1('น้ำ'));
  // The words of a name are the same either way: two entries, one sent the long way, are found alike.
  const index = createIndex({kinds: [{id: 'v'}]});
  index.addAll([{id: 'a', kind: 'v', name: 'เซ็นทรัล-ลาดพร้าว (Central Ladprao)'}, {id: 'b', kind: 'v', name: `เซ็นทรัล-ลาดพร้าว (Central Ladprao)${apostrophe}`}]);
  for (const typed of ['ลาดพร้าว', 'ladprao', 'central', 'เซ็นทรัลลาดพร้าว', 'ลาดพร้าว central']) {
    const r = index.search(typed);
    assert.deepEqual(r.items.map(i => [i.entry.id, i.step]).sort(), [['a', r.items[0].step], ['b', r.items[0].step]], typed);
  }
});

test('search guesses: an edit distance where a swap of two neighbours is one, allowed by the length typed', () => {
  assert.equal(editDistance('เชียงหใม', 'เชียงใหม', 2), 1, 'two neighbours swapped');
  assert.equal(editDistance('novtel', 'novotel', 2), 1, 'one dropped');
  assert.equal(editDistance('novootel', 'novotel', 2), 1, 'one too many');
  assert.equal(editDistance('nobotel', 'novotel', 2), 1, 'the key beside');
  assert.equal(editDistance('nvootle', 'novotel', 2), 2);
  assert.equal(editDistance('abcdef', 'uvwxyz', 2), 3, 'more than the limit is the limit + 1');
  assert.equal(editDistance('same', 'same', 2), 0);
  assert.deepEqual([1, 2, 3, 7, 8, 20].map(allowedEdits), [0, 0, 1, 1, 2, 2]);
});

test('search: the other keyboard layout, and the words that say which level a name is', () => {
  assert.equal(otherLayout("g=up'.s,j"), 'เชียงใหม่');
  assert.equal(otherLayout('ืนอนะำส'), 'novotel');
  assert.equal(otherLayout('abc กขค'), '', 'a text in both scripts is not read again');
  assert.equal(otherLayout('12345'), '', 'nor a number');
  assert.equal(otherLayout('ik, 61'), 'ราม 61', 'a word of digits stays a number');
  assert.deepEqual(leadOf(clean('จ.เชียงใหม่')), {level: 'province', rest: 'เชียงใหม่'});
  assert.deepEqual(leadOf(clean('จังหวัดเชียงใหม่')), {level: 'province', rest: 'เชียงใหม่'});
  assert.deepEqual(leadOf(clean('อ.หาดใหญ่')), {level: 'district', rest: 'หาดใหญ่'});
  assert.deepEqual(leadOf(clean('เขตบางรัก')), {level: 'district', rest: 'บางรัก'});
  assert.deepEqual(leadOf(clean('Chiang Mai province')), {level: 'province', rest: 'chiang mai'});
  assert.equal(leadOf(clean('เชียงใหม่')), null);
  assert.equal(leadOf(clean('จอมทอง')), null, 'a name that begins with the letter of an abbreviation');
});

/** A small index: provinces, districts and venues, with the names a demo's data carries. */
function sampleIndex() {
  const index = createIndex({kinds: [{id: 'province', level: 'province', auto: true}, {id: 'area', level: 'district', auto: true}, {id: 'venue'}], heads: ['โรงแรม', 'รีสอร์ท', 'hotel', 'resort']});
  const cm = ['เชียงใหม่', 'Chiang Mai'], ska = ['สงขลา', 'Songkhla'], bkk = ['กรุงเทพมหานคร', 'Bangkok'], pkt = ['ภูเก็ต', 'Phuket'];
  index.addAll([
    {id: 'CMI', kind: 'province', name: 'เชียงใหม่', nameEn: 'Chiang Mai', codes: ['CMI', '50'], province: 'CMI'},
    {id: 'CRI', kind: 'province', name: 'เชียงราย', nameEn: 'Chiang Rai', codes: ['CRI', '57'], province: 'CRI'},
    {id: 'NMA', kind: 'province', name: 'นครราชสีมา', nameEn: 'Nakhon Ratchasima', aka: ['โคราช', 'Korat'], codes: ['NMA', '30'], province: 'NMA'},
    {id: 'SKA', kind: 'province', name: 'สงขลา', nameEn: 'Songkhla', codes: ['SKA', '90'], province: 'SKA'},
    {id: 'KKN', kind: 'province', name: 'ขอนแก่น', nameEn: 'Khon Kaen', codes: ['KKN', '40'], province: 'KKN'},
    {id: '5001', kind: 'area', name: 'เมืองเชียงใหม่', nameEn: 'Mueang Chiang Mai', also: ['เชียงใหม่'], within: cm, province: 'CMI', area: '5001'},
    {id: '9011', kind: 'area', name: 'หาดใหญ่', nameEn: 'Hat Yai', within: ska, province: 'SKA', area: '9011'},
    {id: '1004', kind: 'area', name: 'บางรัก', nameEn: 'Bang Rak', within: bkk, province: 'BKK', area: '1004'},
    {id: 'v1', kind: 'venue', name: 'แมนดาริน', within: bkk, province: 'BKK', area: '1004', weight: 300},
    {id: 'v2', kind: 'venue', name: 'โนโวเทล กรุงเทพ สยามสแควร์', nameEn: 'Novotel Bangkok on Siam Square', within: bkk, province: 'BKK', weight: 400},
    {id: 'v3', kind: 'venue', name: 'Holiday Inn Resort Phuket Karon Beach', aka: ['Novotel Phuket Karon Beach Resort and Spa'], within: pkt, province: 'PKT', weight: 200},
    {id: 'v4', kind: 'venue', name: 'ชวนชม', within: cm, province: 'CMI', weight: 900},
    {id: 'v5', kind: 'venue', name: 'ชวนชม รีสอร์ท', within: ska, province: 'SKA', weight: 20},
    {id: 'v6', kind: 'venue', name: 'เรือนไทย', within: cm, province: 'CMI', weight: 10},
    {id: 'v7', kind: 'venue', name: 'เรือนไทย', within: ska, province: 'SKA', weight: 50},
  ]);
  return index;
}
const first = result => result.items[0];
const ids = result => result.items.map(i => i.entry.id);

test('search: a text is looked for from a letter the engine finds quickly, and the answer is always that of includes', () => {
  // The search starts from the first letter whose own byte is the larger of its two; ก to ฎ are not such letters.
  assert.deepEqual(needle('กรุงเทพ'), {text: 'กรุงเทพ', k: 1, tail: 'รุงเทพ'});
  assert.deepEqual([needle('ชลบุรี').k, needle('ขอนแก่น').k, needle('คงคา').k], [1, 1, 3]);
  assert.deepEqual([needle('ภูเก็ต').k, needle('เชียงใหม่').k, needle('central').k, needle('7-eleven').k], [0, 0, 0, 0], 'a text that begins with such a letter is looked for as it is');
  assert.deepEqual([needle('กก').k, needle('ก').k, needle('').k], [0, 0, 0], 'so is a text of the other letters alone, and no text');
  // What holds it and what does not: at the start, at the end, after a false start, twice, the rest without its first letters.
  const cases = [['กรุงเทพมหานคร', 'กรุงเทพ'], ['เขตพระนคร กรุงเทพ', 'กรุงเทพ'], ['กกรุงเทพ', 'กรุงเทพ'], ['มรุงเทพ กรุงเทพ', 'กรุงเทพ'], ['มรุงเทพ', 'กรุงเทพ'], ['รุงเทพ', 'กรุงเทพ'], ['กรุงเท', 'กรุงเทพ'],
    ['', 'กรุงเทพ'], ['แม่น้ำโขงคงคา', 'คงคา'], ['คงา คงคา', 'คงคา'], ['งคา', 'คงคา'], ['าคงค', 'คงคา'], ['คา', 'คงคา'], ['bangkok กรุงเทพ', 'ok ก'], ['abc', ''], ['', ''], ['จังหวัดชลบุรี', 'ชลบุรี'], ['ชลบุร', 'ชลบุรี']];
  for (const [hay, text] of cases) assert.equal(has(hay, needle(text)), hay.includes(text), `“${text}” in “${hay}”`);
  // Made-up texts of the letters names are written with: every answer is the one includes gives.
  const letters = [...'กขคงจฉชซญฎดตนบปมยรลวสหอะาิีุูเแโใไ ab1'];
  let seed = 20261112;
  const next = n => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed % n; };
  const word = n => Array.from({length: n}, () => letters[next(letters.length)]).join('');
  let held = 0;
  for (let i = 0; i < 6000; i++) {
    const hay = word(4 + next(40));
    const at = next(hay.length), cut = hay.slice(at, at + 1 + next(6));
    const text = i % 3 === 0 ? word(1 + next(4)) : i % 3 === 1 ? cut : cut.slice(0, -1) + letters[next(letters.length)];
    const want = hay.includes(text);
    if (want) held++;
    assert.equal(has(hay, needle(text)), want, `“${text}” in “${hay}”`);
  }
  assert.ok(held > 1500 && held < 5000, 'both answers are tried');
});

test('search steps: a code, the name, its spelling without marks, its beginning, its sound, a piece of it — the surest first', () => {
  const index = sampleIndex();
  assert.equal(index.size, 15);
  let r = index.search('เชียงใหม่');
  assert.deepEqual([first(r).entry.id, first(r).step, first(r).show], ['CMI', STEP.name, 'sure']);
  assert.equal(r.preselect?.id, 'CMI', 'one entry alone has the very name: the district only goes by it');
  assert.ok(ids(r).includes('5001') && r.items.find(i => i.entry.id === '5001').alt, 'the district is found by its looser form');
  assert.equal(r.guessed, false);
  for (const code of ['CMI', 'cmi', '50']) assert.deepEqual([first(index.search(code)).entry.id, first(index.search(code)).step], ['CMI', STEP.code]);
  r = index.search('เชียงใหม');
  assert.deepEqual([first(r).entry.id, first(r).step, first(r).show], ['CMI', STEP.marks, 'spelling']);
  assert.equal(r.preselect, null, 'another spelling is never chosen ahead');
  r = index.search('เชียง');
  assert.deepEqual(ids(r).slice(0, 2).sort(), ['CMI', 'CRI']);
  assert.ok(r.items.slice(0, 2).every(i => i.step === STEP.start) && r.preselect === null && !r.guessed);
  r = index.search('เชียงไหม่');
  assert.deepEqual([first(r).entry.id, first(r).step, first(r).show], ['CMI', STEP.sound, 'spelling']);
  r = index.search('ราชสีมา');
  assert.deepEqual([first(r).entry.id, first(r).step, first(r).show], ['NMA', STEP.part, 'sure']);
  r = index.search('chiang mai');
  assert.deepEqual([first(r).entry.id, first(r).step, first(r).matched], ['CMI', STEP.name, 'Chiang Mai']);
  r = index.search('siam');
  assert.deepEqual([first(r).entry.id, first(r).step], ['v2', STEP.word], 'a word of the name begins with it');
  assert.equal(index.search('ข').total, 0, 'one letter finds nothing');
  assert.deepEqual(['sure', 'spelling', 'sure', 'sure', 'spelling', 'sure', 'near', 'near', 'near', 'near'], [STEP.name, STEP.marks, STEP.start, STEP.word, STEP.sound, STEP.part, STEP.nearIn, STEP.layout, STEP.near, STEP.nearStart].map(s => classOf(s)));
  assert.equal(classOf(STEP.within, STEP.sound), 'spelling', 'a name with its place is shown as its name part is');
});

test('search: lead words, other names, a name with its place, and a head word people add or leave out', () => {
  const index = sampleIndex();
  let r = index.search('จ.เชียงใหม่');
  assert.deepEqual(ids(r), ['CMI'], 'the level the lead word names, and no piece of another name');
  assert.equal(r.preselect?.id, 'CMI');
  assert.equal(first(index.search('อ.เมืองเชียงใหม่')).entry.id, '5001');
  for (const [typed, name] of [['โคราช', 'โคราช'], ['korat', 'Korat']]) {
    r = index.search(typed);
    assert.deepEqual([first(r).entry.id, first(r).step, first(r).matched], ['NMA', STEP.name, name]);
  }
  r = index.search('หาดใหญ่ สงขลา');
  assert.deepEqual([first(r).entry.id, first(r).step, first(r).inner, first(r).show], ['9011', STEP.within, STEP.name, 'sure']);
  assert.equal(r.preselect?.id, '9011', 'the only entry with that very name in that place');
  assert.equal(first(index.search('hat yai songkhla')).entry.id, '9011');
  r = index.search('โรงแรมแมนดาริน');
  assert.deepEqual([first(r).entry.id, first(r).step], ['v1', STEP.name], 'the head word is left aside');
  assert.equal(r.preselect, null, 'a venue is never chosen ahead, nor a name found with a word left aside');
  assert.equal(first(index.search('mandarin hotel')), undefined, 'a name the data does not carry in that language is not made up');
  r = index.search('ชวนชม ลีสอร์ท');
  assert.deepEqual(ids(r), ['v5', 'v4'], 'the name that holds every word typed comes before the one found with a word left aside');
  r = index.search('novotel karon');
  assert.equal(first(r).entry.id, 'v3', 'found by the name it was recorded under');
  assert.equal(nameHolding(first(r).entry, 'novotel karon'), 'Novotel Phuket Karon Beach Resort and Spa');
  assert.equal(nameHolding({name: 'เชียงใหม่', nameEn: 'Chiang Mai'}, 'เชียงใหม่'), 'เชียงใหม่');
  assert.equal(nameHolding({name: 'เชียงใหม่', nameEn: 'Chiang Mai'}, 'chiang'), 'Chiang Mai');
  assert.equal(nameHolding({name: 'เชียงใหม่'}, 'zzz'), '');
  // What the reader is looking at comes first among equals; without it, the larger.
  assert.deepEqual(ids(index.search('เรือนไทย')), ['v7', 'v6']);
  assert.deepEqual(ids(index.search('เรือนไทย', {province: 'CMI'})), ['v6', 'v7']);
});

test('search: a name that begins with a head word also goes by the rest; only a place or a filter is chosen ahead', () => {
  const index = createIndex({kinds: [{id: 'area', level: 'district', auto: true}, {id: 'venue'}, {id: 'station', level: 'station'}],
    heads: [['โรงพยาบาล', 'รพ.'], ['องค์การบริหารส่วนตำบล', 'อบต.'], ['เทศบาลตำบล', 'ทต.'], 'สำนักงานเขต', 'the']});
  index.addAll([
    {id: 's1', kind: 'station', name: 'ศิริราช'},
    {id: '1004', kind: 'area', name: 'บางรัก'},
    {id: 'v5', kind: 'venue', name: 'สำนักงานเขตบางรัก'},
    {id: 'v6', kind: 'venue', name: 'เทศบาลตำบลบางพระ', weight: 900},
    {id: 'v7', kind: 'venue', name: 'องค์การบริหารส่วนตำบลบางพระ', weight: 10},
    {id: 'v1', kind: 'venue', name: 'โรงพยาบาลศิริราช'},
    {id: 'v2', kind: 'venue', name: 'คลินิกศิริราชการแพทย์'},
    {id: 'v3', kind: 'venue', name: 'Theatre Residence'},
    {id: 'v4', kind: 'venue', name: 'The Sukosol'},
  ]);
  let r = index.search('ศิริราช');
  assert.deepEqual(r.items.map(i => [i.entry.id, i.step, i.show]), [['v1', STEP.name, 'sure'], ['s1', STEP.name, 'sure'], ['v2', STEP.part, 'sure']]);
  assert.equal(r.items[0].matched, '', 'the rest is found as a name and never shown as one');
  assert.equal(r.preselect, null, 'a venue and a station the caller does not let the list choose: the reader says which');
  r = index.search('บางรัก');
  assert.deepEqual([ids(r), r.preselect?.id], [['1004', 'v5'], '1004'], 'the district is chosen ahead; its office goes by the name too and is the next row');
  for (const typed of ['รพ.ศิริราช', 'รพ ศิริราช', 'โรงพยาบาลศิริราช']) assert.equal(index.search(typed).items.find(i => i.entry.kind === 'venue').entry.id, 'v1', typed);
  // A word and its abbreviation are one word: the name that has it comes before the names that go by the rest alone.
  assert.deepEqual(ids(index.search('อบต.บางพระ')), ['v7', 'v6']);
  assert.deepEqual(ids(index.search('ทต. บางพระ')), ['v6', 'v7']);
  assert.deepEqual(ids(index.search('บางพระ')), ['v6', 'v7'], 'without it, the larger first');
  assert.deepEqual([first(index.search('sukosol')).entry.id, first(index.search('sukosol')).step], ['v4', STEP.name]);
  assert.deepEqual([first(index.search('atre residence')).entry.id, first(index.search('atre residence')).step], ['v3', STEP.part], 'a head in Latin letters is a word of its own');
});

test('search: chosen ahead is the one place written with the very name typed — not one that goes by it without its head word', () => {
  const index = createIndex({kinds: [{id: 'province', level: 'province', auto: true}, {id: 'district', level: 'district', auto: true}, {id: 'subdistrict', level: 'subdistrict', auto: true}, {id: 'unit', auto: true}],
    heads: [['เทศบาลนคร', 'ทน.'], ['เทศบาลตำบล', 'ทต.'], ['องค์การบริหารส่วนตำบล', 'อบต.']]});
  index.addAll([
    {id: 'PKT', kind: 'province', name: 'ภูเก็ต', nameEn: 'Phuket'},
    {id: '8301', kind: 'district', name: 'เมืองภูเก็ต', also: ['ภูเก็ต'], within: ['ภูเก็ต', 'Phuket']},
    {id: 'u1', kind: 'unit', name: 'ทน.ภูเก็ต', within: ['เมืองภูเก็ต', 'ภูเก็ต', 'Phuket']},
    {id: '1039', kind: 'district', name: 'วัฒนา', within: ['กรุงเทพมหานคร', 'Bangkok']},
    {id: 'u2', kind: 'unit', name: 'ทต.วัฒนา', within: ['ส่องดาว', 'สกลนคร', 'Sakon Nakhon']},
    {id: '1004', kind: 'district', name: 'บางรัก', within: ['กรุงเทพมหานคร', 'Bangkok']},
    {id: '100404', kind: 'subdistrict', name: 'บางรัก', within: ['บางรัก', 'กรุงเทพมหานคร', 'Bangkok']},
    {id: 'u4', kind: 'unit', name: 'อบต.บ้านเก่า', within: ['พานทอง', 'ชลบุรี']},
    {id: 'u5', kind: 'unit', name: 'อบต.บ้านเก่า', within: ['ด่านขุนทด', 'นครราชสีมา']},
    {id: 'u6', kind: 'unit', name: 'ทน.แหลมฉบัง', within: ['ศรีราชา', 'ชลบุรี']},
  ]);
  let r = index.search('ภูเก็ต');
  assert.deepEqual([ids(r).slice(0, 3), r.preselect?.id], [['PKT', '8301', 'u1'], 'PKT'], 'the province; the city that goes by the name is a row below');
  r = index.search('วัฒนา');
  assert.deepEqual([ids(r), r.preselect?.id], [['1039', 'u2'], '1039']);
  for (const typed of ['ทน.ภูเก็ต', 'เทศบาลนครภูเก็ต']) assert.equal(index.search(typed).preselect?.id, 'u1', `${typed}: typed with its word, the city alone is written so`);
  // Two places written with the name: the reader says which (the brief's decision of 10 Oct 2026), a เขต and its แขวง too.
  r = index.search('บางรัก');
  assert.deepEqual([ids(r), r.preselect], [['1004', '100404'], null]);
  assert.equal(index.search('บ้านเก่า').preselect, null);
  // Found by the name without its word, and alone: still listed first, never chosen ahead.
  r = index.search('แหลมฉบัง');
  assert.deepEqual([ids(r), r.items[0].step, r.preselect], [['u6'], STEP.name, null]);
  assert.equal(index.search('แหลมฉบัง ชลบุรี').preselect, null);
});

test('search guesses: made only when the sure steps find little, shown apart, never chosen ahead', () => {
  const index = sampleIndex();
  let r = index.search('เชียงหใม่');
  assert.equal(r.guessed, true);
  assert.deepEqual([first(r).entry.id, first(r).step, first(r).show, first(r).edits], ['CMI', STEP.near, 'near', 1]);
  assert.equal(r.sure, 0);
  assert.equal(r.preselect, null);
  r = index.search('ขนอแก่');
  assert.deepEqual([first(r).entry.id, first(r).step, first(r).show], ['KKN', STEP.nearStart, 'near'], 'the beginning of a name, one key off');
  r = index.search('บางรัค กรุงเทพ');
  assert.deepEqual([first(r).entry.id, first(r).step, first(r).show], ['1004', STEP.nearIn, 'near'], 'a name one key off, and its place');
  r = index.search("g=up'.s,j");
  assert.equal(r.layout, 'เชียงใหม่');
  assert.deepEqual([first(r).entry.id, first(r).step, first(r).show], ['CMI', STEP.layout, 'near']);
  assert.equal(r.preselect, null, 'a text read on the other layout is a guess too');
  assert.equal(index.search('ืนอนะำส').layout, 'novotel');
  // Signs that are letters on the Thai keys: read so even when what is left without them stands inside another name.
  const signs = createIndex({kinds: [{id: 'province', auto: true}, {id: 'venue'}]});
  for (const [name, kind] of [['สงขลา', 'province'], ['เลย', 'province'], ['ละไม', 'province'], ['LK Metropole', 'venue'], ['L’Occitane', 'venue'], ['7-Eleven', 'venue']]) signs.add({id: name, kind, name});
  assert.deepEqual(["l'-]k", 'g]p', ']tw,'].map(t => signs.search(t).items.map(i => i.entry.id)), [['สงขลา', 'LK Metropole'], ['เลย'], ['ละไม']]);
  // … and before a whole name that is only what is left without the signs; the digits of the Thai keys are letters too.
  for (const [name, kind] of [['LK', 'province'], ['จันทบุรี', 'province'], ['GP House', 'venue']]) signs.add({id: name, kind, name});
  assert.deepEqual(["l'-]k", 'g]p', '0yomt[6iu', "l'-"].map(t => first(signs.search(t)).entry.id), ['สงขลา', 'เลย', 'จันทบุรี', 'สงขลา']);
  assert.deepEqual(["l'-]k", 'lk'].map(t => signs.search(t).preselect?.id || null), [null, 'LK'], 'read off other keys: offered first, never chosen for the reader');
  assert.deepEqual(['7-ele', "l'occ"].map(t => [first(signs.search(t)).entry.id, signs.search(t).layout]), [['7-Eleven', ''], ['L’Occitane', '']], 'a sign that belongs to the name');
  // A number is never read as another number: only the other words may be a key off.
  const floors = createIndex({kinds: [{id: 'venue'}]});
  for (const name of ['อาคารพาณิชย์ 7 ชั้น · ถ.สุรวงศ์', 'อาคารพาณิชย์ 3 ชั้น · ถ.พระราม 9', 'ตึกแถว 3 ชั้น']) floors.add({id: name, kind: 'venue', name});
  assert.deepEqual(floors.search('อาคาพาณิชย์ 3 ชั้น').items.map(i => i.entry.id), ['อาคารพาณิชย์ 3 ชั้น · ถ.พระราม 9']);
  assert.equal(first(floors.search('ชั้น 3 อาคารพาณิชย์')).entry.id, 'อาคารพาณิชย์ 3 ชั้น · ถ.พระราม 9', 'among names that hold the words, the one with the number comes first');
  // No guess for a key of two letters, nor when the name typed is there.
  assert.deepEqual([index.search('ขค').total, index.search('ขค').guessed], [0, false]);
  assert.equal(index.search('สงขลา').guessed, false);
  assert.equal(index.search('qqqqzzzz').total, 0, 'a text that is no name finds nothing');
  // In pieces (the page never waits on a long list) the answer is the same.
  const job = index.begin('เชียงหใม่');
  let rounds = 0;
  while (!job.step(0)) rounds++;
  assert.ok(rounds >= 1 && job.pending === false);
  assert.deepEqual(job.result.items.map(i => [i.entry.id, i.step]), index.search('เชียงหใม่').items.map(i => [i.entry.id, i.step]));
});

test('search, as the production search does: the marks typed count, ะ is another spelling, a number alone is never guessed (2026-11-12)', () => {
  const index = createIndex({kinds: [{id: 'province', level: 'province', auto: true}, {id: 'area', level: 'district', auto: true}, {id: 'venue'}], heads: ['ร้าน']});
  index.addAll([
    {id: 'SKN', kind: 'province', name: 'สมุทรสาคร', nameEn: 'Samut Sakhon', codes: ['SKN', '74'], province: 'SKN'},
    {id: 'RYG', kind: 'province', name: 'ระยอง', nameEn: 'Rayong', codes: ['RYG', '21'], province: 'RYG'},
    {id: '5007', kind: 'area', name: 'ป่าซาง', nameEn: 'Pa Sang', province: 'LPN', area: '5007'},
    {id: '5807', kind: 'area', name: 'ปาย', nameEn: 'Pai', province: 'MSN', area: '5807'},
    {id: '9010', kind: 'area', name: 'สะเดา', nameEn: 'Sadao', province: 'SKA', area: '9010'},
    {id: '7603', kind: 'area', name: 'ชะอำ', nameEn: 'Cha-am', province: 'PBI', area: '7603'},
    {id: 'PYO', kind: 'province', name: 'พะเยา', nameEn: 'Phayao', codes: ['PYO', '56'], province: 'PYO'},
    {id: 'PTE', kind: 'province', name: 'ปทุมธานี', nameEn: 'Pathum Thani', codes: ['PTE', '13'], province: 'PTE'},
    {id: '1014', kind: 'area', name: 'พญาไท', nameEn: 'Phaya Thai', province: 'BKK', area: '1014'},
    {id: 'v1', kind: 'venue', name: 'ส้มตำนัว', province: 'BKK'},
    {id: 'v2', kind: 'venue', name: 'ร้านส้มตำป้าแดง', province: 'BKK'},
    {id: 'v3', kind: 'venue', name: 'เทอร์มินอล 21 อโศก', nameEn: 'Terminal 21 Asok', province: 'BKK'},
    {id: 'v4', kind: 'venue', name: 'บ้านเลขที่ 1235', province: 'BKK'},
    {id: 'v5', kind: 'venue', name: 'KFC', province: 'BKK'},
    {id: 'v6', kind: 'venue', name: 'ตลาดปลา', province: 'BKK'},
    {id: 'v7', kind: 'venue', name: 'พเยาว์คาเฟ่', province: 'BKK'},
    {id: 'v8', kind: 'venue', name: 'ลานฅนเมือง', province: 'BKK'},
    {id: 'v9', kind: 'venue', name: 'ลานคํา', province: 'BKK'},
  ]);
  const ids = r => r.items.map(i => i.entry.id);
  const show = (r, id) => r.items.find(i => i.entry.id === id)?.show;
  // Typed with its tone marks: the names that hold it as typed first; the one that holds it only without the marks
  // after them, and it says it is spelt another way.
  let r = index.search('ส้ม');
  assert.deepEqual(ids(r).slice(0, 2), ['v1', 'v2'], 'ส้มตำ… before สมุทรสาคร, though a province stands before a venue among equals');
  assert.equal(ids(r)[2], 'SKN');
  assert.deepEqual([show(r, 'v1'), show(r, 'SKN')], ['sure', 'spelling']);
  r = index.search('ป่า');
  assert.deepEqual(ids(r), ['5007', '5807']);
  assert.deepEqual([show(r, '5007'), show(r, '5807')], ['sure', 'spelling']);
  // Marks that no name holds were a slip: nothing is held back for them (ลานคํา, which begins so once they are left
  // out, before ลานฅนเมือง, which only sounds like it).
  r = index.search('ลานคํ่');
  assert.deepEqual(ids(r).slice(0, 2), ['v9', 'v8']);
  assert.equal(show(r, 'v9'), 'sure');
  // Typed without marks, every name that begins so is sure, in the order of before (a lazy typist loses nothing).
  r = index.search('ปา');
  assert.deepEqual([show(r, '5007'), show(r, '5807')], ['sure', 'sure']);
  // ะ written or not is the same name: another spelling of the name itself (step 3), not a guess — either way round.
  for (const [typed, id, step] of [['สเดา', '9010', STEP.marks], ['ชอำ', '7603', STEP.marks], ['สะเดา', '9010', STEP.name], ['ปะทุมธานี', 'PTE', STEP.marks]]) {
    r = index.search(typed);
    assert.deepEqual([r.items[0].entry.id, r.items[0].step], [id, step], `${typed}: by the sure steps, not a guess`);
  }
  assert.equal(show(index.search('สเดา'), '9010'), 'spelling');
  // So the whole name comes before a name that begins with the letters as typed, as in production (norm equal, then
  // prefix) — and it is not chosen ahead, being written otherwise.
  r = index.search('พเยา');
  assert.deepEqual(ids(r).slice(0, 2), ['PYO', 'v7'], 'พะเยา before พเยาว์คาเฟ่');
  assert.deepEqual([r.items[0].step, r.items[0].show, r.preselect], [STEP.marks, 'spelling', null]);
  // Only the whole name: a beginning is not read without its ะ, or “พะยา” (เ left out) would begin พญาไท and พะเยา,
  // one key off, would never be looked for.
  r = index.search('พเย');
  assert.deepEqual(ids(r), ['v7'], 'a beginning is read as typed: พเยาว์คาเฟ่ alone');
  r = index.search('พะยา');
  assert.deepEqual([r.items[0]?.entry.id, r.items[0]?.show], ['PYO', 'near'], 'พะยา: พะเยา, one key off');
  assert.ok(!ids(r).includes('1014'), 'พญาไท is no beginning of พะยา');
  assert.equal(show(index.search('สะเดา'), '9010'), 'sure');
  // A number alone: never guessed, never chosen ahead; the province whose number it is comes after the names holding it.
  r = index.search('21');
  assert.deepEqual(ids(r), ['v3', 'RYG'], 'Terminal 21 before ระยอง');
  assert.equal(r.preselect, null, 'a number is never chosen ahead');
  r = index.search('1234');
  assert.deepEqual([r.total, r.guessed], [0, false], '1234 is no 1235');
  assert.equal(index.search('RYG').preselect?.id, 'RYG', 'a code in letters is still chosen ahead');
  // A reading on the other keyboard layout that only stands inside a name comes after a name one key off.
  r = index.search('kfx');
  assert.equal(r.layout, 'าดป');
  assert.deepEqual(ids(r), ['v5', 'v6'], 'KFC, one key off, before ตลาดปลา, which holds the Thai reading “าดป”');
});

test('the search list: the name in the page language with the name found beside it, guesses under their own heading, words with English', () => {
  const e = {name: 'นครราชสีมา', nameEn: 'Nakhon Ratchasima', aka: ['โคราช', 'Korat']};
  assert.deepEqual(rowNames(e, 'Korat', 'th'), {name: 'นครราชสีมา', thai: false, also: 'Korat'});
  assert.deepEqual(rowNames(e, 'นครราชสีมา', 'th'), {name: 'นครราชสีมา', thai: false, also: ''});
  assert.deepEqual(rowNames(e, 'นครราชสีมา', 'en'), {name: 'Nakhon Ratchasima', thai: false, also: 'นครราชสีมา'});
  assert.deepEqual(rowNames({name: 'บางขุนนนท์'}, '', 'en'), {name: 'บางขุนนนท์', thai: true, also: ''}, 'a name without English stays Thai and says so');
  assert.equal(rowNames({name: '', label: 'ผู้ประกอบการบุคคลธรรมดา'}, '', 'th').name, 'ผู้ประกอบการบุคคลธรรมดา', 'an entry found by its code, kept without a name, is headed by its label');
  assert.equal(rowNames({name: 'บริษัท คิวเอ็มบี จำกัด', aka: ['คิวเอ็มบี']}, 'คิวเอ็มบี', 'th').also, '', 'a short name that stands inside the heading is not said again');
  const item = (id, show, step) => ({entry: {id}, show, step});
  const result = {items: [item('a', 'sure', STEP.name), item('b', 'spelling', STEP.sound), item('c', 'near', STEP.nearIn), item('d', 'near', STEP.layout), item('e', 'near', STEP.near)], total: 5, sure: 2};
  let plan = planRows(result, {limit: 8, rows: 12});
  assert.deepEqual(plan.groups.map(g => [g.kind, g.items.map(i => i.entry.id).join('')]), [['sure', 'ab'], ['near', 'ce'], ['layout', 'd']]);
  assert.deepEqual([plan.more, plan.capped, plan.filter], [0, false, 12]);
  plan = planRows(result, {limit: 2});
  assert.deepEqual([plan.groups.length, plan.more, plan.filter], [1, 3, 0]);
  assert.equal(planRows({items: result.items, total: 900, sure: 2}, {limit: 5}).capped, true, 'more names than the result keeps: the list says to type on');
  const layoutFirst = planRows({items: [item('d', 'near', STEP.layout), item('e', 'near', STEP.near)], total: 2, sure: 0});
  assert.deepEqual(layoutFirst.groups.map(g => g.kind), ['layout', 'near'], 'two kinds of guess stand in the order of their best entry');
  const signsFirst = planRows({items: [item('d', 'near', STEP.layout), item('p', 'sure', STEP.part)], total: 2, sure: 1});
  assert.deepEqual(signsFirst.groups.map(g => g.kind), ['layout', 'sure'], 'a whole name read off the other keys comes before names that only hold a piece');
  // Every word of the list has English in the shell's own dictionary, and what was typed passes through as typed.
  const words = [WORDS.list, WORDS.preparing, WORDS.near, WORDS.spelling, WORDS.more, WORDS.narrow, WORDS.hint, WORDS.failed, WORDS.retry, WORDS.helpTitle, WORDS.help,
    WORDS.none('abc'), WORDS.looking('abc'), WORDS.layout('abc', true), WORDS.layout('abc', false), WORDS.count(1), WORDS.count(1204), WORDS.left(12), WORDS.filter('abc')];
  for (const th of words) { const en = translate(th); assert.ok(en && !/[ก-๛]/.test(en), `${th} → ${en}`); }
  assert.equal(translate(WORDS.none('โนโวเทว')), 'No match for “โนโวเทว”');
  assert.equal(translate(WORDS.looking('เชียงหใม่')), 'Searching for “เชียงหใม่”…');
  assert.equal(translate(WORDS.count(1)), '1 name');
  assert.equal(translate(WORDS.count(1204)), '1,204 names');
  assert.equal(translate(WORDS.layout('เชียงใหม่', true)), 'Read on the Thai keyboard: “เชียงใหม่”');
});

test('a filter chosen by name shows what it names: the filters that would leave it no row are lifted, the place stays', () => {
  // Rows of a small page: a brand is of one type and stands in some provinces; a closed row is counted apart.
  const rows = [{brand: 'jetts', type: 'gym', province: 'BKK'}, {brand: 'jetts', type: 'gym', province: 'PKT'}, {brand: 'alyn', type: 'pilates', province: 'BKK'},
    {brand: 'lab', type: 'pilates', province: 'PKT', status: 'closed'}, {brand: 'flow', type: 'yoga', size: 'large', province: 'BKK'}];
  const count = v => rows.filter(r => (!v.brand || r.brand === v.brand) && (!v.type || r.type === v.type) && (!v.size || r.size === v.size) && (!v.province || r.province === v.province)
    && (r.status || '') === (v.status || '')).length;
  const lift = (values, field, id) => filtersToLift({values: {brand: '', type: '', size: '', province: '', status: '', ...values}, field, id, fields: ['type', 'size', 'brand'], context: ['province'], count});
  assert.deepEqual(lift({province: 'PKT'}, 'brand', 'jetts'), [], 'a row passes both: nothing to lift');
  assert.deepEqual(lift({brand: 'jetts'}, 'type', 'pilates'), ['brand'], 'the brand chosen before is of another type');
  assert.deepEqual(lift({type: 'pilates', province: 'PKT'}, 'brand', 'jetts'), ['type'], 'only what stands in the way');
  assert.deepEqual(lift({type: 'yoga', size: 'large'}, 'brand', 'jetts'), ['type', 'size'], 'no one filter is enough: both go');
  assert.deepEqual(lift({brand: 'alyn', province: 'BKK'}, 'brand', 'jetts'), [], 'the chosen filter takes the place of its own value');
  // A place is never lifted: a brand the province has none of is a reading of the province …
  assert.deepEqual(lift({province: 'PKT'}, 'brand', 'alyn'), []);
  // … and a filter that goes with the choice nowhere is still lifted there (the one pilates row of PKT is closed).
  assert.deepEqual(lift({brand: 'jetts', province: 'PKT'}, 'type', 'pilates'), ['brand']);
  assert.deepEqual(lift({type: 'gym', province: 'PKT'}, 'brand', 'alyn'), ['type']);
  assert.deepEqual(lift({type: 'gym'}, 'brand', 'lab'), [], 'a choice that keeps no row even alone lifts nothing (the counting unit is no filter to lift)');
  // The words of the text filter are a filter like the others.
  const texts = v => rows.filter(r => (!v.search || r.brand.includes(v.search)) && (!v.type || r.type === v.type)).length;
  assert.deepEqual(filtersToLift({values: {search: '', type: 'gym'}, field: 'search', id: 'alyn', fields: ['type'], count: texts}), ['type']);
  // The list's last row counts the words the way choosing them shows them: with the filters that are on, else with
  // the fewest lifted; words that keep no row anywhere have no such row.
  assert.deepEqual(rowsAfterWay({values: {search: '', type: 'pilates'}, text: 'alyn', fields: ['type'], count: texts}), {n: 1, lifted: []});
  assert.deepEqual(rowsAfterWay({values: {search: '', type: 'gym'}, text: 'alyn', fields: ['type'], count: texts}), {n: 1, lifted: ['type']});
  assert.deepEqual(rowsAfterWay({values: {search: '', type: 'gym'}, text: 'none', fields: ['type'], count: texts}), {n: 0, lifted: []});
  // A place is never lifted for words either: a province without them has no such row.
  const placed = v => rows.filter(r => (!v.search || r.brand.includes(v.search)) && (!v.type || r.type === v.type) && (!v.province || r.province === v.province)).length;
  assert.deepEqual(rowsAfterWay({values: {search: '', type: '', province: 'PKT'}, text: 'alyn', fields: ['type'], context: ['province'], count: placed}), {n: 0, lifted: []});
  assert.deepEqual(rowsAfterWay({values: {search: '', type: 'yoga', province: 'PKT'}, text: 'jetts', fields: ['type'], context: ['province'], count: placed}), {n: 1, lifted: ['type']});
  // An item chosen by name always opens: the filters it does not pass are lifted, each judged alone, the place too.
  const item = rows[0], passes = v => (!v.brand || item.brand === v.brand) && (!v.type || item.type === v.type) && (!v.province || item.province === v.province) && (item.status || '') === (v.status || '');
  const against = values => filtersAgainst({values: {brand: '', type: '', province: '', status: '', ...values}, fields: ['type', 'brand', 'province'], passes});
  assert.deepEqual(against({type: 'gym', province: 'BKK'}), []);
  assert.deepEqual(against({type: 'pilates', brand: 'jetts', province: 'PKT'}), ['type', 'province']);
  assert.deepEqual(against({type: 'pilates', status: 'closed'}), [], 'out by the counting unit: nothing here would let it in');
});

test('the search modules carry no invisible character, and a row of the list is a 44 px target with a ring on the option the keys are on', () => {
  for (const file of ['fuzzy.js', 'search.js']) {
    const source = readFileSync(new URL(file, SHELL), 'utf8');
    const odd = [...source].filter(c => /\p{Cf}|\p{Co}|\p{Cn}/u.test(c) || (/\p{Zs}/u.test(c) && c !== ' ') || (/\p{Cc}/u.test(c) && c !== '\n'));
    assert.deepEqual(odd.map(c => c.codePointAt(0).toString(16)), [], `${file}: characters are built from their numbers, never typed`);
  }
  const css = readFileSync(new URL('../navigation.css', import.meta.url), 'utf8');
  const rule = selector => css.split('\n').find(line => line.startsWith(`${selector} {`)) || '';
  assert.ok(rule('.find-option').includes('min-height: 44px'), 'CTRL-01');
  assert.ok(rule('.find-option.is-active').includes('outline: 2px solid var(--interaction-focus-ring)'), 'the active option is not a tint alone');
  assert.ok(rule('.find-note').includes('font-size: .75rem') && rule('.find-heading').includes('font-size: .75rem'), 'the caption size, no smaller');
  assert.match(readFileSync(new URL('search.js', SHELL), 'utf8'), /const respelt = g\.kind === 'sure' && g\.items\.length > 1 && g\.items\.every\(item => item\.show === 'spelling'\);/, 'another spelling is said once, above the list, when that is all there is');
  // A page's own tables are 820 px wide: the comparison of the places kept is not, or its figures stand outside a phone.
  assert.ok(rule('.compare-table').includes('min-width: 0'));
  // The pages give a button its shape by its element: a link among buttons needs it said, or it stands there as plain text.
  assert.ok(rule('.share-dialog a.btn, .compare-dialog a.btn, .next-step a.btn').includes('border-radius: 999px')); assert.ok(rule('.next-step a.btn.primary').includes('background: var(--text-primary)'));
  assert.ok(css.includes('.find-option { min-height: 48px; }'), 'taller on a phone');
  // While a name is typed on a phone a one-height panel stands tall; a sheet with heights of its own is left to its demo.
  assert.ok(css.includes('html.find-typing .panel.is-open:not([data-sheet]):not(.is-expanded) { min-height: calc(100dvh - 104px); max-height: calc(100dvh - 104px); }'));
  const search = readFileSync(new URL('search.js', SHELL), 'utf8');
  assert.ok(search.includes("classList.add('find-typing')") && search.includes("classList.remove('find-typing')"), 'the mark is set on focus and taken away on blur');
  // Enter opens a row only when it is marked: with no row for the words it marks the first name found as typed.
  assert.ok(/if \(done && asked === box\.value && first >= 0\) \{[^\n]*setActive\(first\); \}/.test(search) && search.split('choose(first)').length === 2 && search.includes("if (!words) { const first = options.findIndex(o => o.type === 'entry'); if (first >= 0) choose(first); return; }"), 'Enter never opens an unmarked row, but where the box does nothing else than open names');
  // The list is of one text: a search for an older text stops when the box changes, and the list's words — the last
  // row and what it applies — name the text its rows are for.
  assert.ok(/function onInput\(\) \{\n\s+view\.clearTimeout\(timer\);\n(?:\s+\/\/[^\n]*\n)*\s+job = null;/.test(search), 'a superseded search stops');
  assert.ok(search.includes("options.push({type: 'filter', text: typed})") && search.includes('filter(o.text)') && search.includes('const typed = shownFor.trim()'), 'the last row applies the words it names');
  // A search with nothing to show after a moment says so, for the text it is for; any other word of the status ends that.
  assert.ok(search.includes('if (!finished && !told && !mine.result.total && now() - began >= SLOW) say(WORDS.looking(raw.trim()), {visible: true, running: true});'), 'a long search says it is still looking');
  assert.ok(/function say\(text, \{visible = false, retry = false, running = false\} = \{\}\) \{\n\s+told = running;/.test(search), 'the next word of the status ends “still looking”');
  assert.ok(search.includes('if (told) say(WORDS.looking(box.value.trim()), {visible: true, running: true});'), 'while it says so, the status names the text now in the box');
  // The pieces of a search follow one another without the wait of a nested timer.
  assert.ok(search.includes('if (!finished) hop(pump);') && !search.includes('setTimeout(pump'), 'the next piece is a task of its own, started at once');
  // A reader who leaves the box is not followed by its list: the search stops, and is made again on the way back.
  assert.ok(/if \(doc\.activeElement === box \|\| wrap\.contains\(doc\.activeElement\)\) return;\n(?:\s+\/\/[^\n]*\n)*\s+job = null; view\.clearTimeout\(timer\);\n\s+show\(false\);/.test(search), 'leaving the box stops the search');
  assert.ok(search.includes('if (done && asked === box.value && result && options.length) { show(true); list.hidden = false; } else onInput();'), 'back at the box: the finished list of the same text, else a new search');
  // Tab leaves the box and closes the list: the list, a scrolling box with nothing in it that takes the focus, is no stop of its own.
  assert.ok(/<div class="find-list" id="find-list" role="listbox" [^>]*tabindex="-1" hidden>/.test(search), 'the list is not in the Tab order');
  assert.ok(search.includes("box.addEventListener('blur', left);") && search.includes("wrap.addEventListener('focusout', left);"), 'leaving the box, or anything of its list, closes it');
});

test('the next piece of a long job: a message when the page has channels, in the order asked; a timer when it has none', () => {
  // A page with channels: every call posts one message, and each message runs the oldest function waiting.
  const posted = [];
  class Channel { constructor() { const port1 = {onmessage: null}; this.port1 = port1; this.port2 = {postMessage: data => posted.push(() => port1.onmessage({data}))}; } }
  const timers = [], ran = [];
  let hop = hopper({MessageChannel: Channel, setTimeout: fn => timers.push(fn)});
  hop(() => ran.push('a')); hop(() => ran.push('b'));
  assert.deepEqual([posted.length, timers.length, ran.length], [2, 0, 0], 'nothing runs in the task that asked');
  posted.shift()(); assert.deepEqual(ran, ['a']);
  // A function that asks for the next piece is behind the ones already waiting.
  hop(() => { ran.push('c'); hop(() => ran.push('d')); });
  while (posted.length) posted.shift()();
  assert.deepEqual(ran, ['a', 'b', 'c', 'd']);
  // A message with nothing waiting does nothing.
  new Channel().port1.onmessage?.({});
  // A page without channels keeps the timer.
  const waits = [];
  hop = hopper({setTimeout: (fn, ms) => waits.push([fn, ms])});
  hop(() => ran.push('e'));
  assert.deepEqual([waits.length, waits[0][1], posted.length], [1, 0, 0]);
  waits[0][0](); assert.equal(ran.at(-1), 'e');
});

/* ---- links, places kept, people round a point, lit buildings, cards (0.11.0) ---- */

test('language: the description of a shared link that keeps a Thai name is written once — the page never answers its own change for ever', () => {
  keepThai(['ร้านตัวอย่างที่ไม่มีชื่ออังกฤษ']);
  const el = {held: {content: 'ร้านตัวอย่างที่ไม่มีชื่ออังกฤษ · ประเทศไทย'}, sets: 0, closest: () => null, matches: () => true, getAttribute(n) { return this.held[n] ?? null; }, setAttribute(n, v) { this.held[n] = v; this.sets++; }};
  for (let i = 0; i < 4; i++) translateAttributes(el);
  assert.equal(el.sets, 1); assert.equal(el.held.content, 'ร้านตัวอย่างที่ไม่มีชื่ออังกฤษ · Thailand');
  el.held.content = 'ประเทศไทย'; translateAttributes(el); translateAttributes(el); assert.equal(el.sets, 2, 'a new text is translated'); assert.equal(el.held.content, 'Thailand');
});

test('language: the title of a brand or a company names it and its place, in English as far as English goes', () => {
  registerNames([['ธนาคารตัวอย่าง', 'Example Bank'], ['เชียงใหม่', 'Chiang Mai']]);
  assert.equal(nameAndPlace('ธนาคารตัวอย่าง ประเทศไทย'), 'Example Bank, Thailand'); assert.equal(nameAndPlace('ร้านไม่มีอังกฤษ เชียงใหม่'), 'ร้านไม่มีอังกฤษ, Chiang Mai'); assert.equal(nameAndPlace('ร้านไม่มีอังกฤษ ที่ไหนก็ไม่รู้'), null);
});

test('links: the restaurants of a shopping centre go by the centre, those of the page\u2019s own sheet by the sheet', () => {
  for (const [query, path] of [['e=land:SC-000992', '/venue/restaurant/SC-000992'], ['e=venue:RV-61d74add1aa82152', '/venue/restaurant/RV-61d74add1aa82152']]) {
    assert.equal(permalink('restaurant', `?${query}`), `${LINK_SITE}${path}`); assert.equal(toQuery(path, ['restaurant']).query, query);
  }
  assert.equal(toQuery('/venue/grocery/SC-000992', ['grocery']).query, 'e=venue:SC-000992');
});

test('links: a brand, a group, a place, a venue, a campus, a neighbourhood and an area each have a short link that opens the same view', () => {
  const demos = DEMOS.map(d => d.path), cases = [
    ['hotel', 'd=hotel&e=hotel:HT-1', '/place/hotel/HT-1', 'e=hotel:HT-1'], ['apparel', 'n=brand:BR-1&d=apparel', '/brand/apparel/BR-1', 'n=brand:BR-1'], ['grocery', 'f.brand=7-eleven', '/brand/grocery/7-eleven', 'f.brand=7-eleven'],
    ['furniture', 'n=company:HomePro', '/group/furniture/HomePro', 'n=company:HomePro'], ['university', 'e=uni:KU', '/group/university/KU', 'e=uni:KU'], ['shoppingcenter', 'e=venue:SC-001245', '/venue/SC-001245', 'e=venue:SC-001245'],
    ['university', 'e=site:PILOT-KU', '/campus/PILOT-KU', 'e=site:PILOT-KU'], ['commercialdistrict', 'at=BKK&f.neighborhood=CMN-TH-0001', '/district/CMN-TH-0001', 'f.neighborhood=CMN-TH-0001'],
    ['administrativearea', 'at=KKN', '/area/KKN', 'at=KKN'], ['administrativearea', 'at=CBI/M/03200701', '/area/CBI/M/03200701', 'at=CBI/M/03200701'], ['administrativearea', 'at=BKK/S/103901', '/area/BKK/S/103901', 'at=BKK/S/103901'],
    // Districts, and subdistricts outside Bangkok, have no view in Administrative Area: their link opens the page that has one.
    ['population', 'at=KKN/D/4001', '/area/KKN/D/4001', 'at=KKN/D/4001'], ['population', 'at=KKN/S/400101', '/area/KKN/S/400101', 'at=KKN/S/400101'], ['population', 'at=KKN', '/area/population/KKN', 'at=KKN'], ['bank', 'at=CMI', '/area/bank/CMI', 'at=CMI']];
  for (const [demo, search, path, query] of cases) {
    assert.equal(permalink(demo, search), LINK_SITE + path, search);
    assert.deepEqual(toQuery(path, demos), {demo, kind: path.split('/')[1], query}, path);
    assert.ok(LINK_KINDS.includes(path.split('/')[1]));
  }
  assert.equal(permalink('shoppingcenter', 'e=venue:SC-001245', {name: 'centralwOrld'}), `${LINK_SITE}/venue/SC-001245/centralworld`, 'words for the eye at the end');
  assert.equal(toQuery('/venue/SC-001245/centralworld', demos).query, 'e=venue:SC-001245', 'which change nothing');
  assert.equal(permalink('hotel', 'at=CMI', {lang: 'en'}), `${LINK_SITE}/area/hotel/CMI?lang=en`);
  assert.equal(permalink('hotel', ''), `${LINK_SITE}/hotel/`);
  assert.equal(toQuery('/hotel/', demos), null); assert.equal(toQuery('/place/nowhere/1', demos), null); assert.equal(toQuery('/area/XX', demos), null);
});

test('share: the link is always the site\u2019s; the picture beside it is read where the page stands when that place draws pictures', () => {
  assert.equal(pictureSite({host: 'preview.citymeter.pages.dev', origin: 'https://preview.citymeter.pages.dev'}), 'https://preview.citymeter.pages.dev');
  for (const host of ['montri-th.github.io', 'localhost:8080', 'citymeter.pages.dev.example.org']) assert.equal(pictureSite({host, origin: `https://${host}`}), LINK_SITE, host);
  const p = parcelOf({pathname: '/hotel/', search: '?at=CMI', title: 'ห้องพัก เชียงใหม่ · CityMETER', about: ' x ', lang: 'th', site: 'https://preview.citymeter.pages.dev'});
  assert.deepEqual([p.url, p.picture, p.title, p.text], [`${LINK_SITE}/area/hotel/CMI`, 'https://preview.citymeter.pages.dev/og/area/hotel/CMI.png', 'ห้องพัก เชียงใหม่', 'x']);
});

test('links: a view shaped by filters keeps its whole address; its picture is the demo\u2019s own', () => {
  assert.equal(permalink('hotel', 'at=CMI&f.group=resort&cam=1,2'), `${LINK_SITE}/hotel/?at=CMI&f.group=resort`);
  assert.equal(picturePath('hotel', 'at=CMI'), '/og/area/hotel/CMI.png'); assert.equal(picturePath('hotel', 'e=hotel:HT-1', 'en'), '/og/place/hotel/HT-1.en.png'); assert.equal(picturePath('hotel', 'f.group=resort'), '/og/demo/hotel.png');
  assert.equal(slugOf('Central Festival Chiang Mai'), 'central-festival-chiang-mai'); assert.equal(slugOf('เซ็นทรัล'), ''); assert.equal(subjectOf('hotel', ''), null);
});

test('finder: another place keeps the question, another brand keeps the place where it has any; words and levels of the page stay behind', () => {
  assert.equal(addressFor('at=CMI', '?d=apparel&n=brand:X&f.search=a&f.segment=casual'), 'n=brand%3AX&f.segment=casual&at=CMI');
  assert.equal(addressFor('n=brand:Y', '?at=CMI&f.segment=casual', {provinces: ['CMI', 'BKK']}), 'at=CMI&n=brand%3AY');
  assert.equal(addressFor('n=brand:Y', '?at=CMI', {provinces: ['BKK']}), 'n=brand%3AY');
  assert.equal(addressFor('e=store:1', '?at=CMI/D/5001&lang=en', {province: 'CMI'}), 'lang=en&at=CMI%2FD%2F5001&e=store%3A1');
  assert.equal(addressFor('e=store:1', '?at=CMI', {province: 'BKK'}), 'e=store%3A1');
});

test('finder: areas are found by name, by the name without “เมือง” and by code; an English page reads its notes in English', () => {
  const names = {provinces: [['CMI', 'เชียงใหม่', 'Chiang Mai', '50'], ['BKK', 'กรุงเทพมหานคร', 'Bangkok', '10']], districts: [['5001', 'เมืองเชียงใหม่', 'Mueang Chiang Mai', 'CMI'], ['1039', 'วัฒนา', 'Watthana', 'BKK']], subdistricts: {CMI: [['500101', 'ศรีภูมิ', 'Si Phum']]}};
  const all = [...areaEntries(names, ['P', 'D', 'S'])], by = id => all.find(e => e.id === id);
  assert.equal(all.length, 5); assert.deepEqual(by('D:5001').also, ['เชียงใหม่', 'Chiang Mai']); assert.equal(by('D:1039').also, undefined);
  assert.equal(areaNote(by('D:1039'), 'th'), 'เขต · กรุงเทพมหานคร'); assert.equal(areaNote(by('S:500101'), 'th'), 'ตำบล · เมืองเชียงใหม่ · เชียงใหม่'); assert.equal(areaNote(by('S:500101'), 'en'), 'Subdistrict · Mueang Chiang Mai · Chiang Mai');
  assert.equal(noteInEnglish('ถนน · 1 ประกาศ · เชียงใหม่'), 'Road · 1 listing · Chiang Mai'); assert.equal(noteInEnglish('อาคาร · 662 สถานประกอบการ'), 'Building · 662 establishments');
  assert.equal(noteInEnglish('กรมทางหลวง · พ.ศ. 2568'), 'Department of Highways · 2025'); assert.equal(noteInEnglish('คำที่ไม่รู้จัก'), 'คำที่ไม่รู้จัก');
});

test('finder: an area asked for that the page has no view of is named in a note, with what is shown instead', () => {
  const names = {provinces: [['SKA', 'สงขลา', 'Songkhla', '90']], districts: [['9002', 'สทิงพระ', 'Sathing Phra', 'SKA']], subdistricts: {SKA: [['900201', 'จะทิ้งพระ', 'Chathing Phra']]}};
  const [p, d, s] = ['SKA', 'SKA/D/9002', 'SKA/S/900201'].map(parseAt);
  assert.deepEqual(askedNote(d, null, names), {id: 'area-asked', mode: true, label: 'ยังไม่มีมุมมองของสทิงพระ', effect: 'หน้านี้จึงเปิดทั้งประเทศแทน', labelEn: 'No view of Sathing Phra here yet', effectEn: 'this page shows the whole country instead'});
  assert.equal(askedNote(s, d, names).effect, 'หน้านี้จึงเปิดสทิงพระแทน'); assert.equal(askedNote(d, p, names).effectEn, 'this page shows Songkhla instead');
  assert.deepEqual([askedNote(d, d, names), askedNote(p, p, names), askedNote(null, null, names), askedNote(d, parseAt('BKK'), names), askedNote(d, null, null)], [null, null, null, null, null], 'nothing was lost, another place was opened, or the names did not load');
});

test('phone toolbar: the search stands beside the sheet\u2019s opener and never leaves the row (0.11.0)', () => {
  assert.equal(keepScore({id: 'find-open'}), 95);
  assert.deepEqual(planToolbar([{id: 'mobile-panel', width: 44, score: 100}, {id: 'find-open', width: 44, score: 95}, {id: 'fit-map', width: 90, score: 80}, {id: 'toggle-3d', width: 44, score: 90}], 200), ['fit-map']);
});

test('keep: a list in this browser only, the last twelve; a browser that stores nothing is said so and breaks nothing', () => {
  const box = new Map(), store = createStore({getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v)});
  for (let i = 0; i < 15; i++) store.add({d: 'hotel', q: `e=hotel:${i}`, t: `H${i}`});
  assert.equal(store.list().length, MAX_KEPT); assert.equal(store.list().at(-1).t, 'H14'); assert.ok(store.has({d: 'hotel', q: 'e=hotel:14'})); store.remove({d: 'hotel', q: 'e=hotel:14'}); assert.ok(!store.has({d: 'hotel', q: 'e=hotel:14'}));
  const shut = createStore({getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }});
  assert.deepEqual(shut.list(), []); assert.equal(shut.add({d: 'a', q: 'b', t: 'c'}), false);
  const item = itemOf({demo: {path: 'hotel'}, search: '?d=hotel&at=CMI&cam=1&lang=en', title: 'ห้องพัก เชียงใหม่ · CityMETER', view: {code: 'CMI'}, today: '2026-12-31'});
  assert.deepEqual(item, {d: 'hotel', q: 'at=CMI', t: 'ห้องพัก เชียงใหม่', k: 'area', at: 'CMI', on: '2026-12-31'});
  assert.equal(itemOf({demo: {path: 'hotel'}, search: '?at=CMI', title: 'ห้องพัก เชียงใหม่ · CityMETER', view: {code: 'CMI'}, today: '2026-12-31', area: ' เชียงใหม่ '}).t, 'เชียงใหม่', 'an area is kept by its own name'); assert.equal(itemOf({demo: {path: 'hotel'}, search: '', title: '', view: null, today: ''}), null);
});

test('keep: one invitation at a time, after the answer — keep, another, compare, go on, and the team last', () => {
  assert.equal(momentOf({}), '', 'nothing open, nothing asked'); assert.equal(momentOf({subject: true}), 'keep'); assert.equal(momentOf({subject: true, isKept: true, kept: 1}), 'another');
  assert.equal(momentOf({subject: true, isKept: true, kept: 2, pair: true}), 'compare'); assert.equal(momentOf({subject: true, isKept: true, kept: 2, pair: true, compared: true}), 'deeper');
  assert.match(readFileSync(new URL('keep.js', SHELL), 'utf8'), /data-next="hush"[\s\S]*setFlag\('closed'/, 'an invitation can be closed and stays closed for the visit');
  assert.equal(momentOf({subject: true, arrived: true}), 'yours'); assert.equal(momentOf({kept: 2}), 'back'); assert.equal(momentOf({kept: 3, compared: true}), 'talk'); assert.equal(momentOf({subject: true, canKeep: false}), 'deeper');
  assert.deepEqual([{pair: 2, moment: 'compare'}, {pair: 2, moment: 'compare', hushed: true}, {pair: 2, moment: 'deeper'}, {pair: 3, moment: 'talk'}, {pair: 0, moment: 'back'}].map(offersCompare), [false, true, true, true, false], 'what was kept can be compared whatever the invitation says');
});

test('compare: points with points, areas of one level; what differs most comes first and is said; the comparison travels in one link', () => {
  const a = {d: 'bank', q: 'e=store:1', t: 'A', lon: 100.5, lat: 13.7, p: 'BKK'}, b = {d: 'bank', q: 'e=store:2', t: 'B', lon: 98.9, lat: 18.8, p: 'CMI'}, c = {d: 'bank', q: 'at=CMI', t: 'C', at: 'CMI'};
  assert.deepEqual(comparable([c, a, b]).map(x => x.t), ['A', 'B']); assert.deepEqual(comparable([a, c]), []);
  const rows = rankRows([{th: 'ก', en: 'x', unit: 'คน', values: [100, 110]}, {th: 'ข', en: 'y', unit: 'ร้าน', values: [900, 9]}, {th: 'ค', en: 'z', unit: 'ร้าน', values: [null, 0]}]);
  assert.deepEqual(rows.map(r => r.th), ['ข', 'ก']); assert.equal(sayDifference([a, b], rows, 'th'), 'ต่างกันมากที่สุดที่ข: A 900 ร้าน · B 9 ร้าน');
  const kept = [{t: 'เขตวัฒนา'}, {t: 'Khlong Toei'}], names = [['วัฒนา', 'Watthana'], ['คลองเตย', 'Khlong Toei']];
  assert.deepEqual(['en', 'th'].map(l => inLanguage(kept, names, l).map(x => x.t)), [['Watthana', 'Khlong Toei'], ['เขตวัฒนา', 'คลองเตย']], 'an area kept on the page in the other language'); assert.deepEqual(inLanguage(kept, undefined, 'en'), kept);
  const back = readCompare(new URL(compareLink('bank', [a, b])).searchParams.get('cmp')); assert.deepEqual(back.map(x => [x.t, x.q, x.p]), [['A', 'e=store:1', 'BKK'], ['B', 'e=store:2', 'CMI']]);
});

test('people round a point: cells on the edge count by how much of them is inside; off the grid is no answer; the figure is rounded to say it is an estimate', () => {
  const cells = []; const put = v => { while (v > 127) { cells.push((v & 127) | 128); v = Math.floor(v / 128); } cells.push(v); };
  for (let i = 0; i < 400; i++) { put(1); put(300); }                      // 20 × 20 cells of 300 people each
  const grid = decodeHomes({schema: HOMES_SCHEMA, asOf: '2026-11', origin: [100, 13], step: [0.001, 0.001], size: [20, 20], scale: 1, cells: Buffer.from(cells).toString('base64')});
  const at = peopleWithin(grid, 100.01, 13.01, 500), want = 300 * (Math.PI * 500 * 500) / (111320 * 0.001 * 111320 * 0.001 * Math.cos((13.01 * Math.PI) / 180));
  assert.ok(Math.abs(at / want - 1) < 0.03, `${Math.round(at)} of ${Math.round(want)}`); assert.equal(peopleWithin(grid, 99, 13.01, 500), null);
  assert.equal(roundPeople(41873), 42000); assert.equal(roundPeople(987), 990); assert.equal(roundPeople(7), 0); assert.equal(roundPeople(NaN), null);
  assert.throws(() => decodeHomes({schema: 'x'}));
});

test('a view about one brand or company: where its places are, in words that hold for every spread of them', () => {
  const names = {BKK: 'กรุงเทพมหานคร', CMI: 'เชียงใหม่', PKT: 'ภูเก็ต', SNI: 'สุราษฎร์ธานี', PNA: 'พังงา', KBI: 'กระบี่'};
  const read = (counts, lang = 'th') => { const rows = Object.entries(counts).flatMap(([p, n]) => Array.from({length: n}, () => ({province: p === '_' ? '' : p}))), s = standsIn(rows, {nameOf: x => names[x]}), w = standsWords(s, {lang, unit: ['แห่ง', 'places', 'place']}); return `${w.lead}${w.of ? `/${w.of}` : ''} ${w.text}${w.under ? ` | ${w.under}` : ''}`; };
  assert.equal(standsIn([]), null);
  assert.equal(read({BKK: 1}), '1 แห่งอยู่ในกรุงเทพมหานคร'); assert.equal(read({BKK: 5}), '5 แห่งทั้งหมดอยู่ในกรุงเทพมหานคร');
  assert.equal(read({SNI: 2, BKK: 1, PNA: 1, KBI: 1, CMI: 1}), '6 แห่งกระจายอยู่ใน 5 จังหวัด | มากที่สุดที่สุราษฎร์ธานี 2 แห่ง', 'two of six are no finding');
  assert.equal(read({BKK: 30, CMI: 3, PKT: 3, SNI: 2, PNA: 1, KBI: 1}), '30/40 แห่งอยู่ในกรุงเทพมหานคร | อีก 10 แห่งอยู่ใน 5 จังหวัดอื่น');
  assert.equal(read({BKK: 1, CMI: 1, PKT: 1, SNI: 1, PNA: 1}), '5 แห่งกระจายอยู่ใน 5 จังหวัด | จังหวัดละ 1 แห่ง');
  assert.equal(read({BKK: 2, _: 1}), '2/3 แห่งอยู่ในกรุงเทพมหานคร | ไม่ระบุจังหวัด 1 แห่ง'); assert.equal(read({_: 2}), '2 แห่ง ยังไม่ระบุจังหวัด', 'a place without a province is never a province at zero');
  assert.equal(read({BKK: 10, CMI: 8, PKT: 6, SNI: 3, PNA: 3, KBI: 2}, 'en'), '18/32 places are in 2 provinces | 14 more in 4 other provinces');
  const s = standsIn([{province: 'BKK'}, {province: 'BKK'}, {province: 'CMI'}], {nameOf: x => names[x]});
  assert.match(standsHTML(s, {lang: 'th'}), /data-action="select-province" data-id="BKK">กรุงเทพมหานคร<\/button> <strong class="data-number">2</); assert.match(standsHTML(s, {lang: 'en'}), /data-i18n-skip/); assert.match(standsCard(s, {lang: 'th', crumb: 'ก<ข'}), /ก&lt;ข/);
  const head = companyHead('บริษัท ก', [{brand: 'A'}, {brand: 'B'}, {brand: 'A'}], {lang: 'th'}); assert.match(head, /2 แบรนด์ · 3 สาขาในหน้านี้/); assert.ok(head.indexOf('data-value="A"') < head.indexOf('data-value="B"')); assert.equal(companyHead('', []), '');
  for (const word of ['ยอดขาย', 'ลูกค้า', 'รายได้']) assert.ok(!head.includes(word));
});

test('lit places: those in view, nearest to its middle first, no more than asked', () => {
  const view = {west: 100, east: 101, south: 13, north: 14, lon: 100.5, lat: 13.5}, at = (id, lon, lat) => ({id, lon, lat});
  assert.deepEqual(nearestFirst([at('far', 100.9, 13.9), at('out', 102, 13.5), at('mid', 100.5, 13.5), at('near', 100.6, 13.5)], view, 2).map(p => p.id), ['mid', 'near']);
  assert.equal(LIT_LAYER, 'lit-buildings');
  const css = readFileSync(new URL('../navigation.css', import.meta.url), 'utf8'); assert.ok(css.includes('.legend-lit[hidden] { display: none; }'));
});

test('cards: a finding opens with its number, a place among its peers is said the way people say it, on the whole LDS table', async () => {
  const {LUT} = await import('../js/shell/market.js');
  assert.deepEqual(figure('≈ 42,000 คน'), {num: '≈ 42,000', unit: 'คน'}); assert.deepEqual(figure('ไม่ถึง 10 คน'), {num: '<10', unit: 'คน'}); assert.deepEqual(figure('อย่างน้อย 14 สาขาอื่น'), {num: '14+', unit: 'สาขาอื่น'});
  assert.equal(among(35, ['ร้านในจังหวัด', 'shops in the province'], 'th'), 'น้อยกว่า 65% ของร้านในจังหวัด');
  assert.deepEqual([...ruler(96).matchAll(/background:(#[0-9A-F]{6})/g)].map(m => m[1]), [...LUT.count]); assert.equal(ruler(null), '');
});

/** Two neighbourhoods of a kind, as data/market/zones/<dataset>.json of Administrative Area writes them. */
const ZONES = () => ({schema: ZONES_SCHEMA, dataset: 'goldshops', asOf: '2026-11-08', counted: 20, placed: 10, inside: 8, bound: [1, 4, 2, 1],
  gather: {how: 'gathers', reachM: 300, linkM: 150, least: 3, ratio: [0, 3, 2.6, 1.8, 1.3, 1, 1, 1, 1, 1]},
  likes: {fields: ['what', 'share', 'expected', 'lift', 'n', 'sure'], rows: [['market', 0.39, 0.23, 1.7, 10, 1], ['road', 0.1, 0.2, 0.5, 10, 0]]},
  fields: ['id', 'province', 'district', 'subdistrict', 'name', 'nameEn', 'by', 'lon', 'lat', 'shops', 'brands', 'top', 'how', 'inCentre', 'anchors', 'beside', 'people', 'change', 'soon', 'span', 'edge', 'ring', 'hood'],
  zones: [['Zw4rqpjec', 'BKK', '1013', '101301', 'เยาวราช', 'Yaowarat', 'r', 100.51, 13.74, 5, 3, [['ก', 3], ['ข', 2]], 'market', 0, [['market', 'ตลาดเก่า', 'Old Market', 60]], [['bank', 12]], 38000, ['S', -29.7, null], [['สามยอด', 'Sam Yot', 'สายสีม่วง', 'Purple Line']], 290, 'b', "wkzrAgtmdR?oKoK??nK", 'CMN-TH-0001'],
    ['Zw4rx0000', 'BKK', '1011', '101101', 'ศูนย์หนึ่ง', '', 'c', 100.7, 13.8, 3, 2, [['ค', 3]], 'centre', 90, [], [], null, null, [], 0, 'p', "wbfsAwwreR?oKoK??nK", null]],
  openFields: ['id', 'province', 'district', 'subdistrict', 'name', 'nameEn', 'by', 'lon', 'lat', 'like', 'because', 'anchors', 'beside', 'people', 'unplaced', 'nearestM'], openings: [], said: [['A', 'อยู่ใกล้ตลาด', 'Near markets', 'แหล่ง', '2026', 'https://example.org/']]});

test('zones: a pack is read as records; a point stands in a neighbourhood or has a nearest one; an id of an earlier round still opens the one that stands there now', () => {
  const data = decodeZones(ZONES()), [a, b] = data.zones;
  assert.equal(a.name, 'เยาวราช'); assert.equal(ringOf(a).length, 5); assert.deepEqual(ringOf(a), [[100.509, 13.739], [100.511, 13.739], [100.511, 13.741], [100.509, 13.741], [100.509, 13.739]], 'an encoded line, closed');
  assert.deepEqual([zoneAt(data, 100.51, 13.74).within, zoneAt(data, 100.51, 13.74).zone.id], [true, a.id]); const far = zoneAt(data, 100.52, 13.74); assert.equal(far.within, false); assert.ok(Math.abs(far.m - 1081) < 5);
  assert.equal(zoneOf(data, a.id), a); assert.equal(zoneOf(data, 'Zzzzzzzzz'), null); assert.equal(zoneOf(data, 'nonsense'), null); assert.ok(ZONE_ID.test(b.id));
  assert.deepEqual(inArea(data.zones, 'TH').length, 2); assert.deepEqual(inArea(data.zones, 'BKK/D/1013').map(z => z.id), [a.id]); assert.deepEqual(inArea(data.zones, 'BKK/S/101101').map(z => z.id), [b.id]); assert.deepEqual(inArea(data.zones, 'CMI'), []);
  assert.throws(() => decodeZones({schema: 'x'})); assert.equal(zonesPath('bank'), 'market/zones/bank.json'); assert.equal(ZONED.length, 31); for (const id of ['opticalshops', 'touristdestination', 'artsedutainment', 'hospital', 'condominium', 'housingestate']) assert.ok(ZONED.includes(id), id); assert.ok(!ZONED.some(id => CLUSTERED.includes(id)), 'a kind gathers in neighbourhoods or in clusters');
});

test('zones: a neighbourhood is told by how its shops gather, what stands there and what is changing — an observation, never a cause; a borrowed name says it is a draft', () => {
  const data = decodeZones(ZONES()), cfg = {th: 'ร้านทอง', en: 'Gold shops'}, th = readZone(data, data.zones[0], {cfg}), en = readZone(data, data.zones[1], {lang: 'en', cfg});
  assert.equal(th.lead.wide, 'ในระยะราว 290 ม.'); assert.equal(en.lead.wide, 'at one spot'); assert.equal(th.gather, 'เกินครึ่งอยู่ใกล้ตลาดใน 300 ม.'); assert.equal(th.norm, 'ทั่วประเทศ 39% ของร้านทองอยู่ใกล้ตลาดใน 300 ม. ธุรกิจอื่นในอำเภอเดียวกัน 23%'); assert.equal(th.draft, '', 'a neighbourhood of the registry');
  assert.equal(th.change, 'คนในทะเบียนของแขวงนี้ −29.7% จาก ธ.ค. 2561 ถึงล่าสุด'); assert.deepEqual(th.soon, ['สถานีสามยอด (สายสีม่วง) กำลังก่อสร้างใน 1 กม.']); assert.deepEqual(th.beside.map(b => b.n), ['12']);
  assert.equal(en.gather, '90% stand inside a centre, not along a street'); assert.equal(en.draft, 'Draft name, after the centre that stands here'); assert.equal(en.change, ''); assert.equal(en.people, '');
  assert.equal(unitOf('bank', 'th'), 'สาขา'); assert.equal(unitOf('goldshops', 'en'), 'shops');
  // (0.15.0) a kind drawn on one sheet of a map says how far the sheet reaches; a register of the whole country has nothing to say
  const sheet = {...cfg, covers: {box: [100, 13, 101, 14], th: 'แผนที่คลุมกรุงเทพฯ ที่อื่นรู้เฉพาะร้านเครือ', en: 'the map covers Bangkok; elsewhere only chains are known'}};
  assert.equal(sayEdge({cfg: sheet}), sheet.covers.th); assert.match(sayEdge({lang: 'en', cfg: sheet}), /^The map covers Bangkok/); assert.equal(sayEdge({cfg}), ''); assert.equal(sayEdge({cfg: {...cfg, covers: {provinces: ['BKK'], th: 'ก', en: 'a'}}}), '');
  assert.match(sayGathering(data, {cfg}), /2\.6 เท่า.*300 ม\./); assert.match(sayGathering({gather: {how: 'apart', ratio: [0, 0, 0.6]}}, {lang: 'en', cfg}), /keep apart.*0\.6 times/);
  for (const text of [th.gather, th.norm, th.change, sayGathering(data, {cfg})]) assert.doesNotMatch(text, /เพราะ|สาเหตุ|ยอดขาย|ลูกค้า/);
});

test('zones: what stands round the shops of a kind is set against other businesses beside them; only what differs is shown, and never as a cause', () => {
  const why = rows => ({...ZONES(), why: {n: 2, shops: 500, inCentre: 20, fields: ['what', 'mine', 'others', 'more', 'z'], rows}, asked: [['far', 'เดินมาไม่เกิน 10 นาที', 'Walk ten minutes or less', 'ลูกค้า 400 คน', 'แหล่ง ก', '2024', 'ไทย', 'Thailand', 'https://example.org/a']]});
  const cfg = {th: 'ร้านทอง', en: 'Gold shops'}, data = decodeZones(why([['students', 2060, 817, 1, 9], ['market', 39.8, 25.1, 1, 6], ['old', 12.2, 12.3, 1, 3], ['road', 10, 24, -1, 4]]));
  const th = readWhy(data, {cfg}), en = readWhy(data, {lang: 'en', cfg});
  assert.deepEqual(th.rows.map(r => [r.what, r.mine, r.others, r.more]), [['students', '2,100', '820', true], ['market', '40%', '25%', true], ['road', '10%', '24%', false]], 'two figures that read the same are not a difference');
  assert.deepEqual([th.rows[0].own, th.rows[0].other < 0.5], [1, true]); assert.match(en.title, /gold shops have round them/); assert.match(th.note, /ไม่ได้พิสูจน์/); assert.match(en.note, /not why they came/);
  assert.match(readWhy(decodeZones(why([])), {cfg}).note, /ไม่พบอะไรรอบ ๆ ที่ต่างชัด/); assert.equal(readWhy(decodeZones(ZONES()), {cfg}), null);
  assert.deepEqual(readAsked(data).map(g => [g.title, g.rows[0].text, g.rows[0].whom, g.rows[0].from]), [['มาจากไหน ไกลแค่ไหน', 'เดินมาไม่เกิน 10 นาที', 'ลูกค้า 400 คน', 'แหล่ง ก · 2024 · ไทย']]); assert.equal(readAsked(data, 'en')[0].rows[0].from, 'แหล่ง ก · 2024 · Thailand'); assert.deepEqual(readAsked(decodeZones(ZONES())), []);
  assert.equal(sayRule(data, {cfg}), ''); assert.match(sayRule({dataset: 'housingestate', rule: {spot: 4, standIns: 120, sameSpot: 30}}, {cfg: {th: 'โครงการจัดสรร'}}), /120 โครงการที่หมุดเป็นจุดแทนพื้นที่ \(จุดเดียวมีเกิน 4 รายการ\).*รวม 30 รายการ/);
  assert.match(sayRule({dataset: 'hospital', rule: {weigh: 200}}, {lang: 'en', cfg: {en: 'Hospitals'}}), /200 beds or more/); assert.match(sayRule({dataset: 'artsedutainment', rule: {waiting: 700}}, {cfg: {th: 'แหล่งเรียนรู้'}}), /700 แห่งใช้จุดที่ยังรอตรวจ/);
  const hospital = {...ZONES(), dataset: 'hospital'}; Object.assign(hospital.zones[1], {6: 'p', 4: 'รอบโรงพยาบาลหนึ่ง', 5: 'Round Hospital One', 10: null, 11: [['โรงพยาบาลหนึ่ง', 0, 'Hospital One']]});
  const r = readZone(decodeZones(hospital), decodeZones(hospital).zones[1], {lang: 'en', cfg: {en: 'Hospitals'}}); assert.deepEqual(r.brands, [{name: 'Hospital One', n: ''}]); assert.equal(r.draft, 'Draft name, after its largest hospital'); assert.equal(r.lead.what, 'hospitals');
});

/** Two clusters, as data/market/clusters/<dataset>.json of Administrative Area writes them. */
const CLUSTERS = company => ({schema: CLUSTERS_SCHEMA, dataset: company ? 'company' : 'factory', asOf: company ? '2026-11' : '2026-10-01', counted: 100, read: 80, inside: 30, years: company ? [2025, 2026] : undefined,
  rule: company ? {nearM: 3500, lift: 1.35, least: 20, mostM: 8000} : {nearM: 6000, nearFarmM: 12000, lift: 1.5, least: 8, mostM: 15000, mostFarmM: 30000}, stages: company ? null : [['raw', 'วัตถุดิบ', 'Raw material'], ['part', 'ชิ้นส่วน', 'Parts'], ['final', 'สินค้าสำเร็จ', 'Finished goods']],
  groups: [{id: 'a', th: 'ยานยนต์', en: 'Vehicles', n: 60, clusters: 1, inside: 20, stages: company ? null : [0, 40, 20]}, {id: 'b', th: 'อาหาร', en: 'Food', n: 20, clusters: 1, inside: 10, stages: company ? null : [10, 0, 10]}], note: ['อ่านจากทะเบียน', 'Read from the register'], apart: ['งานซ่อมไม่นับ', 'Repair is left out'],
  fields: ['id', 'province', 'district', 'subdistrict', 'name', 'nameEn', 'lon', 'lat', 'group', 'n', 'size', 'lift', 'share', 'stages', 'largest', 'beside', 'estates', 'people', 'change', 'years', 'km2', 'areas', 'ring'],
  clusters: [['Zw4rm19tp', 'SKN', '7401', '740117', 'เมืองสมุทรสาคร', 'Mueang Samut Sakhon', 100.268, 13.545, 'a', 20, company ? null : 5000, 6.9, 33.3, company ? null : [0, 20, 0], company ? [] : [['บริษัทหนึ่ง', 3000, 2], ['บริษัทสอง', 900, 1]], [['b', 7], ['gone', 3]], [['นิคมหนึ่ง', 'Estate One']], 360000, ['S', 5.8, -3.4], company ? [12, 8] : null, 523, ['740117', '730101'], "wkzrAgtmdR?oKoK??nK wbfsAwwreR?oKoK??nK"],
    ['Zw4rx0000', 'BKK', '1011', '101101', 'ลาดกระบัง', '', 100.7, 13.8, 'b', 10, null, 2, 50, company ? null : [10, 0, 0], [], [], [], null, null, company ? [1, 9] : null, 84, ['101101'], "wbfsAwwreR?oKoK??nK"]]});

test('clusters: a cluster is told by how thick it is, which steps of its chain stand there and what is changing; it reaches into every area it covers', () => {
  const data = decodeClusters(CLUSTERS()), [a, b] = data.clusters, digits = {74: 'SKN', 73: 'NPT', 10: 'BKK'};
  assert.throws(() => decodeClusters({schema: 'x'})); assert.deepEqual([clustersPath('factory'), clustersPath('industrialestate'), clustersPath('company')], ['market/clusters/factory.json', 'market/clusters/factory.json', 'market/clusters/company.json']);
  assert.deepEqual(['TH', 'SKN', 'NPT', 'NPT/D/7301', 'NPT/D/7302', 'SKN/S/740117', 'CMI'].map(at => reaching(data.clusters, at, digits).length), [2, 1, 1, 1, 0, 1, 0], 'a cluster of two provinces is found from both');
  const th = readCluster(data, a), en = readCluster(data, a, 'en');
  assert.deepEqual([th.name, th.group, th.n, th.unit, th.size, th.wide], ['เมืองสมุทรสาคร', 'ยานยนต์', '20', 'โรงงาน', 'คนงาน 5,000 คนตามทะเบียน', '2 ตำบลหรือแขวงที่ติดกัน รวม 523 ตร.กม.']); assert.equal(readCluster(data, b, 'en').wide, 'one subdistrict, 84 sq km');
  assert.match(th.thick, /6\.9 เท่าของทั้งประเทศ และ 33\.3%/); assert.deepEqual(th.stages.map(s => [s.name, s.n, s.share, s.usual]), [['ชิ้นส่วน', 20, 100, 67]]); assert.deepEqual(en.missing, ['Finished goods'], 'a step the country has and this place has not');
  assert.deepEqual(th.largest, [{name: 'บริษัทหนึ่ง', workers: '3,000 คน · 2 โรงงาน'}, {name: 'บริษัทสอง', workers: '900 คน'}]); assert.deepEqual(th.beside, [{name: 'อาหาร', n: '7'}]); assert.deepEqual(en.estates, ['Estate One']);
  assert.equal(th.change, 'คนในทะเบียนของตำบลนี้ +5.8% จาก ธ.ค. 2561 ถึงล่าสุด และคาดว่า −3.4% ถึง ธ.ค. 2573'); assert.equal(sayChange(null, 'BKK'), ''); assert.match(sayChange(['D', -2, null], 'BKK'), /เขตนี้ −2%/); assert.equal(sayChange(['C', 2.1, null], 'SKN'), 'คนในทะเบียนของพื้นที่ทั้งหมดนี้ +2.1% จาก ธ.ค. 2561 ถึงล่าสุด'); assert.match(sayChange(['C', 2.1, -1], 'SKN', 'en'), /of this whole area: \+2\.1% since December 2018, and −1% expected/);
  for (const lang of ['th', 'en']) assert.match(sayCluster(data, lang), lang === 'en' ? /does not say that they trade/ : /ไม่ได้แปลว่าซื้อขายกัน/);
  const firms = decodeClusters(CLUSTERS(true)), c = readCluster(firms, firms.clusters[0], 'en'); assert.deepEqual(c.years, [{year: 2025, n: 12, part: false}, {year: 2026, n: 8, part: true}]); assert.deepEqual([c.unit, c.size, c.stages, c.missing], ['new companies', '', [], []]); assert.match(sayCluster(firms), /ตั้งแต่ปี 2568 ตามที่ตั้งที่จดทะเบียน/);
});

test('a neighbourhood whose files do not come is asked for once, not again and again by the page itself', async () => {
  const kept = {document: globalThis.document, location: globalThis.location}, el = () => ({className: '', dataset: {}, classList: {toggle() {}}, addEventListener() {}, setAttribute() {}, querySelector: () => null, remove() {}, prepend() {}, isConnected: true});
  try {
    globalThis.document = {title: 'x', createElement: el, querySelector: () => null, documentElement: {dataset: {}}}; globalThis.location = {search: '?z=Zw4rm19tp'};
    for (const dataset of ['goldshops', 'factory']) {
      let n = 0; const zones = createZones({fetchJSON: async () => { if (++n > 20) throw new Error('asked without end'); throw new Error('404'); }, dataset, pack: async () => { if (++n > 20) throw new Error('asked without end'); return null; }});
      const panel = el(); zones.after(panel, {province: 'SKN'}); for (let i = 0; i < 30; i++) await new Promise(r => setTimeout(r, 1));
      zones.after(panel, {province: 'SKN'}); for (let i = 0; i < 10; i++) await new Promise(r => setTimeout(r, 1));
      assert.equal(n, 2, `${dataset}: the index and the pack, once each`); assert.equal(zones.now(), null);
    }
  } finally { for (const k of Object.keys(kept)) if (kept[k] === undefined) delete globalThis[k]; else globalThis[k] = kept[k]; }
});

test('an open neighbourhood stands clear of the legend, above it or beside it, and on a phone above its card; the buttons of the card are never hidden', () => {
  const kept = globalThis.document, box = {left: 0, right: 928, top: 48, bottom: 626, width: 928, height: 578}, legend = {left: 8, right: 364, top: 434, bottom: 592, width: 356, height: 158}, node = r => ({getBoundingClientRect: () => r});
  // As MapLibre does: the zoom at which bounds of that many degrees fill what the padding leaves.
  const map = {getContainer: () => node(box), cameraForBounds: ([[w, s], [e, n]], {padding: p}) => ({zoom: Math.log2(Math.min((box.width - p.left - p.right) / (e - w), (box.height - p.top - p.bottom) / (n - s)))})};
  try {
    globalThis.document = {getElementById: id => (id === 'map-legend' ? node(legend) : null)};
    const wide = zoneRoom(map, [[100, 13], [100.03, 13.002]], {box, legend}), tall = zoneRoom(map, [[100, 13], [100.002, 13.03]], {box, legend});
    assert.ok(wide.left === 50 && box.bottom - wide.bottom < legend.top, 'a wide one stands above it'); assert.ok(tall.left > legend.right && tall.bottom < 158, 'a long one beside it');
    assert.deepEqual(zoneRoom(map, [[100, 13], [100.03, 13.002]], {box, legend, low: 190}), {top: 70, left: 50, right: 50, bottom: 240});
  } finally { if (kept === undefined) delete globalThis.document; else globalThis.document = kept; }
  let css = ''; try { css = readFileSync(new URL('../market.css', import.meta.url), 'utf8'); } catch { return; /* a page without the section */ }
  assert.match(css, /\.map-aha\.mz-card \.mz-do \{ display: flex; \}/); assert.match(css, /\.map-panel\.has-zone \.map-dock:has\(> \.mz-card\) \{ display: flex; \}/);
});

test('buildings no map holds yet stand where the page’s own shapes say, and the camera sees the towers of one place side by side', () => {
  const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]].map(([a, c]) => [100.5 + a / 108000, 13.7 + c / 110600]), tower = i => ({ring: box(0, i * 50, 24, 24), heightM: 120 + i * 40});
  const parts = shapeParts([tower(0), {ring: box(0, 0, 1, 1)}, tower(1), null]); assert.equal(parts.length, 2); assert.deepEqual(parts.map(p => [p.source, p.height, p.point, Math.round(p.areaM2 / 10)]), [['plan', 120, 0, 58], ['plan', 160, 2, 58]]); assert.deepEqual(shapeParts(null), []);
  const own = [tower(0), tower(1), tower(2)].map(t => ({ring: t.ring, height: t.heightM})), rings = own.map(o => o.ring), along = b => Math.abs(((b % 180) + 180) % 180 - 90);
  assert.ok(along(twoPointBearing(rings, 5, [], own)) < 60, 'a row from south to north is looked at from the side'); assert.equal(twoPointBearing(rings, 5, [], own.slice(0, 1)), twoPointBearing(rings, 5, []), 'one building hides nothing of itself');
});

test('zones: the address says whether a neighbourhood is open, and the page is told when that changes', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'location');
  const at = search => Object.defineProperty(globalThis, 'location', {value: {search}, configurable: true, writable: true});
  try {
    at('?d=bank'); assert.equal(zoneOpen(), false); at('?d=bank&z=Zw4rqpjec'); assert.equal(zoneOpen(), true); at('?z=nonsense'); assert.equal(zoneOpen(), false);
  } finally { if (had) Object.defineProperty(globalThis, 'location', had); else delete globalThis.location; }
  assert.equal(typeof watchZone, 'function');
  assert.equal(inOpenZone(100.5, 13.7), true, 'while none is open, every place keeps its tag');
  // Every page that opens neighbourhoods steps back from its own first focus while one is open: the shops it counts are on the map.
  let app = ''; try { app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8'); } catch { /* a page of another build */ }
  const dataset = /createMarket\(\{[^}]*dataset: '([a-z]+)'/.exec(app)?.[1];
  if (ZONED.includes(dataset) && /state\.autoFocus/.test(app)) { assert.match(app, /state\.autoFocus && !zoneOpen\(\)/); assert.match(app, /watchZone\(/); }
});

test('market: a row of people and places near a point says its level in the short form, so its words keep their column', () => {
  const code = readFileSync(new URL('../js/shell/market.js', import.meta.url), 'utf8'), rows = code.slice(code.indexOf('function aroundBlock(m) {'), code.indexOf('function insideBlock(m) {'));
  assert.equal((rows.match(/level5\((?:x\.p|live\.p|live\.perP), standing\(/g) || []).length, 3, 'residents, residents for each place, and every other row');
  assert.equal((rows.match(/among\(m, /g) || []).length, 1, 'what a level is compared with is said once, under the headline');
});

test('zones: an open neighbourhood is a link of its own, lies over the view while the place stays, and names the tab', () => {
  assert.deepEqual([...BESIDE_KEYS], ['z']); assert.equal(serialize(new URLSearchParams('z=Zw4rqpjec&at=BKK&d=bank')), 'd=bank&at=BKK&z=Zw4rqpjec');
  assert.deepEqual(subjectOf('bank', '?at=BKK&z=Zw4rqpjec'), {kind: 'district', id: 'Zw4rqpjec', rest: []}); assert.equal(permalink('bank', '?z=Zw4rqpjec', {name: 'Yaowarat'}), `${LINK_SITE}/district/bank/Zw4rqpjec/yaowarat`);
  // a place of shops outside the registry of neighbourhoods, and a part of a wide one (Commercial District)
  assert.deepEqual(subjectOf('commercialdistrict', '?z=Aw4rw0uj7'), {kind: 'district', id: 'Aw4rw0uj7', rest: []}); assert.equal(permalink('commercialdistrict', '?z=Aw4rw0uj7', {name: 'Ekkamai'}), `${LINK_SITE}/district/Aw4rw0uj7/ekkamai`);
  assert.equal(toQuery('/district/bank/Zw4rqpjec/yaowarat', ['bank', 'commercialdistrict']).query, 'z=Zw4rqpjec'); assert.equal(toQuery('/district/CMN-TH-0001', ['commercialdistrict']).query, 'f.neighborhood=CMN-TH-0001');
  const win = fakeWindow('?d=hotel&at=BKK&z=Zw4rqpjec').win;
  const nav = createNavigator(codec(), {win}), first = nav.read();
  nav.commit(first); assert.match(win.location.search, /z=Zw4rqpjec/, 'the page writes its address again and leaves it open');
  const other = new URLSearchParams(first); other.set('metric', 'count'); nav.commit(other); assert.match(win.location.search, /z=Zw4rqpjec/, 'a filter leaves it open');
  nav.commit(new URLSearchParams('area=1039')); assert.doesNotMatch(win.location.search, /z=/, 'another place closes it');
  setBeside('z', 'Zw4rqpjec', win); assert.match(win.location.search, /z=Zw4rqpjec/); setBeside('z', '', win); assert.doesNotMatch(win.location.search, /z=/);
  setTitleOver('เยาวราช · ย่านของธนาคาร'); assert.equal(pageTitle('กรุงเทพมหานคร'), 'เยาวราช · ย่านของธนาคาร · CityMETER'); setTitleOver(''); assert.equal(pageTitle('กรุงเทพมหานคร'), 'กรุงเทพมหานคร · CityMETER');
});

test('counting: an action is a number and nothing else; a line holds a page, four words and whole numbers, and is read back only when it does', () => {
  takeCounts(); tally('open'); tally('open'); tally('keep'); tally('ร้านกาแฟ'); tally('constructor');
  const had = takeCounts(); assert.deepEqual(had, {open: 2, keep: 1}, 'an unknown action is not counted'); assert.deepEqual(takeCounts(), {}, 'and back to nothing');
  const line = lineOf({page: 'bank', lang: 'en', screen: 'phone', from: 'link', came: 'again', view: true, stay: 47.4, counts: had, name: 'Bangkok', q: 'coffee'});
  assert.equal(line, '[1,"bank","en","phone","link","again",1,45,2,0,0,0,1,0,0,0,0]', 'the seconds go in fives, and what is not on the list is not in the line');
  assert.deepEqual(readLine(line, ['bank', 'hotel']), {page: 'bank', lang: 'en', screen: 'phone', from: 'link', came: 'again', view: 1, stay: 45, counts: {open: 2, find: 0, share: 0, send: 0, keep: 1, compare: 0, next: 0, more: 0, team: 0}});
  const parts = JSON.parse(line), but = (i, v) => { const q = [...parts]; q[i] = v; return JSON.stringify(q); };
  for (const bad of ['', '{}', 'null', '[', 'x'.repeat(500), JSON.stringify(parts.slice(1)), JSON.stringify([...parts, 1]), but(0, 2), but(1, 'https://example.com'), but(1, 7), but(2, 'fr'), but(3, 'iPhone 15'), but(4, 'google.com'), but(5, 'reader-42'),
    but(6, 2), but(7, -5), but(7, 4000), but(7, '45'), but(8, 1.5), but(8, 1000), but(8, 'กาแฟ'), but(9, null)]) assert.equal(readLine(bad, ['bank', 'hotel']), null, bad.slice(0, 60));
  assert.equal(readLine(undefined, ['bank']), null); assert.equal(readLine(line, ['hotel']), null, 'a page the site does not have');
  assert.equal(ACTIONS.length, 9); assert.equal(COUNT_PATH, '/_count');
  assert.equal(JSON.parse(lineOf({page: 'bank', stay: 90000, counts: {open: 5000}}))[7], 3600); assert.equal(JSON.parse(lineOf({page: 'bank', counts: {open: 5000}}))[8], 999);
});

test('counting: only on the site itself, never when the browser asks not to be tracked, for a program, or once it is turned off', () => {
  const nav = {sendBeacon() {}}, kept = v => ({getItem: () => v});
  for (const host of ['citymeter.pages.dev', 'trial.citymeter.pages.dev']) assert.equal(silence({host, nav}), '');
  for (const host of ['montri-th.github.io', 'localhost', '', 'citymeter.pages.dev.example.com', 'notcitymeter.pages.dev']) assert.equal(silence({host, nav}), 'elsewhere', host);
  const host = 'citymeter.pages.dev';
  assert.equal(silence({host, nav: {}}), 'elsewhere'); assert.equal(silence({host, nav: {...nav, webdriver: true}}), 'elsewhere');
  assert.equal(silence({host, nav: {...nav, globalPrivacyControl: true}}), 'asked'); assert.equal(silence({host, nav: {...nav, doNotTrack: '1'}}), 'asked');
  assert.equal(silence({host, nav, storage: kept('off')}), 'off'); assert.equal(silence({host, nav, storage: kept(null)}), ''); assert.equal(silence({host, nav, storage: {getItem() { throw new Error('blocked'); }}}), '');
  assert.equal(OFF_KEY, 'citymeter:count');
  assert.equal(reachedBy({referrer: 'https://citymeter.pages.dev/hotel/', host}), 'inside'); assert.equal(reachedBy({referrer: 'https://example.com/a', host, open: true}), 'link');
  assert.equal(reachedBy({referrer: 'https://example.com/a', host}), 'outside'); assert.equal(reachedBy({referrer: 'not an address', host}), 'outside'); assert.equal(reachedBy(), 'outside');
  assert.deepEqual([1, 2, 7, 8, 30].map(cameWord), ['first', 'again', 'again', 'often', 'often']);
  for (const w of [reachedBy(), cameWord(1)]) assert.ok([...COUNT_WORDS.from, ...COUNT_WORDS.came].includes(w));
});

test('counting: one line when the page is left, with no name, no word typed and no address in it; the reader is told on the page and can turn it off', () => {
  const listeners = {}, on = (type, fn) => (listeners[type] ||= []).push(fn), fire = (type, event = {}) => (listeners[type] || []).forEach(fn => fn(event));
  const sent = []; let now = 1000; const kept = {};
  const doc = {visibilityState: 'visible', referrer: 'https://example.com/private?q=secret', addEventListener: on, getElementById: () => null};
  const win = {location: {hostname: 'citymeter.pages.dev', host: 'citymeter.pages.dev', pathname: '/bank/', search: '?at=BKK&q=secretword&e=branch:SCB-0001', href: 'https://citymeter.pages.dev/bank/'},
    navigator: {sendBeacon: (path, line) => { sent.push([path, line]); return true; }}, localStorage: {getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; }, removeItem: k => { delete kept[k]; }},
    matchMedia: () => ({matches: true}), addEventListener: on};
  takeCounts();
  const c = installCount({doc, win, clock: () => now}); assert.ok(c, 'the site counts');
  now += 61000; tally('keep'); doc.visibilityState = 'hidden'; fire('visibilitychange'); fire('pagehide');
  assert.equal(sent.length, 1, 'once, also where the browser says it twice'); assert.equal(sent[0][0], '/_count');
  const line = readLine(sent[0][1], ['bank']); assert.ok(line, 'the site can read it'); assert.equal(line.stay, 60); assert.equal(line.counts.keep, 1); assert.equal(line.view, 1); assert.equal(line.screen, 'phone'); assert.equal(line.came, 'first');
  assert.doesNotMatch(sent[0][1], /secret|SCB|BKK|example|http|0001/);
  doc.visibilityState = 'visible'; fire('visibilitychange'); now += 5000; doc.visibilityState = 'hidden'; fire('visibilitychange'); assert.equal(sent.length, 1, 'a glance that adds nothing sends nothing');
  doc.visibilityState = 'visible'; fire('visibilitychange'); now += 8000; tally('share'); doc.visibilityState = 'hidden'; fire('visibilitychange'); assert.equal(readLine(sent[1][1], ['bank']).view, 0, 'the same view is not a second one');
  kept[OFF_KEY] = 'off'; doc.visibilityState = 'visible'; fire('visibilitychange'); now += 90000; tally('open'); doc.visibilityState = 'hidden'; fire('visibilitychange'); assert.equal(sent.length, 2, 'turned off'); assert.deepEqual(takeCounts(), {});
  assert.equal(installCount({doc, win: {...win, location: {...win.location, hostname: 'montri-th.github.io', host: 'montri-th.github.io'}}}), null, 'a copy elsewhere counts nothing and says nothing');
  const w = countWords(); assert.equal(w.yes.length, 3); for (const t of [w.line, w.open, w.terms, w.title, w.why, ...w.yes, w.no, w.on, w.off, w.asked, w.stop, w.again]) assert.ok(t.length > 3);
  assert.match(w.no, /IP/); assert.match(w.no, /คุกกี้|cookie/);
  const src = readFileSync(new URL('count.js', SHELL), 'utf8') + readFileSync(new URL('tally.js', SHELL), 'utf8');
  assert.doesNotMatch(src, /document\.cookie|userAgent|randomUUID|getRandomValues|Math\.random/); assert.equal((src.match(/sendBeacon\(/g) || []).length, 1, 'one place sends');
  assert.match(readFileSync(new URL('header.js', SHELL), 'utf8'), /installCount\(\{doc, win\}\)/, 'every page counts, and every page says so');
});

test('public files say in short what was asked for: none quotes the owner, in his own words or as a field of them (0.12.0)', () => {
  const CUE = /(?:\b[Oo]wner(?:['’]s)?(?: words?| said| wrote| asked)?|เจ้าของ(?:บอก|สั่ง|พูด|เขียน|ถาม|ตอบ)?(?:ว่า)?)\s*[:：]?\s*“[^”\n]{25,}”/;
  const SPOKEN = /“[^”]{0,400}(?:[ก-๙]ครับ|นะครับ|หน่อย(?=[\s”])|อยากให้|พี่ช่วย|มั้ย|ด้วยนะ(?=[\s”])|ละกัน)[^”]{0,400}”/;
  const FIELD = /(?:\b[Oo]wner|เจ้าของ)[^\n]{0,60}VERBATIM|VERBATIM[^\n]{0,60}(?:\b[Oo]wner|เจ้าของ)|"owner_?[wW]ords"/;
  assert.match('(owner 2026-01-01 10:00: approved)', /owner/); for (const bad of ['owner: “' + 'ก'.repeat(30) + '”', '“ขอดูอีกรอบ' + 'หน่อย”', '"owner' + '_words": ""']) assert.ok(CUE.test(bad) || SPOKEN.test(bad) || FIELD.test(bad), bad);
  const skip = new Set(['.git', 'node_modules', 'assets', 'data', 'vendor', 'evidence', 'dist', '.cache', '.handoff-stage']), root = new URL('../', import.meta.url), found = [];
  const walk = (dir, rel) => { for (const e of readdirSync(dir, {withFileTypes: true})) {
    if (e.isDirectory()) { if (!skip.has(e.name)) walk(new URL(`${encodeURIComponent(e.name)}/`, dir), `${rel}${e.name}/`); continue; }
    if (!/\.(md|txt|js|mjs|py|json|css|html)$/.test(e.name) || /^tests\/(shell|publication-hygiene)\.test\.js$/.test(rel + e.name)) continue;
    const text = readFileSync(new URL(encodeURIComponent(e.name), dir), 'utf8'); if (text.length > 4e6) continue;
    for (const x of [CUE, SPOKEN, FIELD]) if (x.test(text)) found.push(rel + e.name);
  } };
  walk(root, ''); assert.deepEqual(found, [], 'write what was asked for in short, without quotation marks');
});

test('a register in parts: the country at once, the exact points and the sources of a province when it is looked into (0.14.0)', async () => {
  const made = () => ({rows: [{id: 'a', latitude: 13.75, name: 'A'}, {id: 'b', latitude: 18.8, name: 'B'}, {id: 'c', latitude: 13.8, name: 'C'}], cols: {key: [1, 2, 3]}, list: [['x', null, 100.5], ['y']],
    parts: {v: PARTS_VERSION, key: 'K', dir: 'parts/shops', of: {BKK: 0, 10: 0, CMI: 1}, box: {BKK: [100, 13, 101, 14], CMI: [98, 18, 99, 19]},
      tables: [{at: 'rows', kind: 'objects', n: 3}, {at: 'cols', kind: 'cols', n: 3, late: {url: -1}}, {at: 'list', kind: 'lists', n: 2, fields: ['id', 'note', 'lon']}, {at: 'site', kind: 'keyed', n: 1}]}});
  const files = {'data/parts/shops/0.json': {key: 'K', tables: [{i: [0, 2], c: {latitude: [13.74614, 13.8001], source: ['u', null]}}, {i: [0, 2], c: {url: [7, 9]}}, {i: [0, 1], c: {note: ['n', null], lon: [100.51234, null]}}, {i: [2], v: [{pts: [1]}]}]},
    'data/parts/shops/1.json': {key: 'another release', tables: []}};
  const json = made(), log = [], asked = [], read = async f => { asked.push(f); if (!files[f]) throw new Error('404'); return files[f]; };
  const parts = openParts(json, {fetchJSON: read, onChange: rows => log.push(rows), onStale: () => log.push('stale'), onError: () => log.push('error')});
  assert.deepEqual(json.cols.url, [-1, -1, -1], 'a field that comes later holds its place'); assert.deepEqual(json.site, {});
  assert.equal(parts.whole, false); assert.equal(parts.has(['BKK']), false); assert.equal(parts.has([]), true); assert.equal(parts.has(['PKT', undefined, '']), true, 'a province the register does not hold is never waited for');
  const both = parts.need(['BKK']), again = parts.need(['10']); assert.deepEqual(await Promise.all([both, again]), [true, true]); assert.equal(asked.length, 1, 'one part is asked for once, by its letters or its digits');
  assert.deepEqual(log, [[[0, 2], [0, 2], [0, 1], [2]]], 'the page took it in before whoever asked goes on');
  assert.deepEqual(json.rows[0], {id: 'a', latitude: 13.74614, name: 'A', source: 'u'}); assert.equal('source' in json.rows[2], false, 'what is not known is not a field'); assert.equal(json.rows[1].latitude, 18.8);
  assert.deepEqual(json.cols.url, [7, -1, 9]); assert.deepEqual(json.list, [['x', 'n', 100.51234], ['y']], 'a short row stays short'); assert.deepEqual(json.site, {2: {pts: [1]}}); assert.equal(parts.has(['BKK', '10']), true);
  assert.equal(await parts.need(['CMI']), false); assert.equal(log.at(-1), 'stale', 'a part of another release is not mixed in'); assert.equal(parts.has(['CMI']), true, 'what cannot be had now is not waited for'); assert.equal(asked.length, 2);
  assert.deepEqual(parts.within([100.5, 13.5, 100.6, 13.6]), ['BKK']); assert.deepEqual(parts.near([[98.98, 19.03], [null, 1]]), ['CMI'], 'what stands just over the line is read too');
  const whole = openParts({rows: []}, {fetchJSON: () => assert.fail('a whole file asks for nothing')}); assert.equal(whole.whole, true); assert.equal(whole.has(['BKK']), true); assert.equal(await whole.need(['BKK']), true); assert.equal(await whole.needAll(), true);
  const missing = openParts(made(), {fetchJSON: async () => { throw new Error('gone'); }, onError: () => log.push('error')}); assert.equal(await missing.need(['BKK']), false); assert.equal(log.at(-1), 'error'); assert.equal(missing.has(['BKK']), true);
  const two = allParts([openParts(made(), {fetchJSON: read})]); two.add(openParts(made(), {fetchJSON: read})); assert.equal(two.has(['BKK']), false); assert.equal(await two.need(['BKK']), true); assert.equal(two.has(['BKK']), true); assert.equal(two.whole, false);
  const rows = [{id: 1, a: 1, b: 2}, {id: 2, a: 1}], first = rows[0]; refill(rows, [{id: 1, a: 9, b: 9}], ['a']); assert.equal(rows[0], first); assert.deepEqual(rows, [{id: 1, a: 9, b: 2}, {id: 2, a: 1}]);
  let turned = 0; const kept = {}, win = {sessionStorage: {getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; }}, location: {reload: () => { turned++; }}}; assert.equal(startAgain(win), true); assert.equal(startAgain(win), false); assert.equal(turned, 1, 'once, never in a circle');
  const on = {}, once = {}, moves = [], map = {zoom: EXACT_ZOOM - 1, isMoving: () => false, getZoom() { return this.zoom; }, getBounds: () => ({getWest: () => 100.4, getSouth: () => 13.6, getEast: () => 100.6, getNorth: () => 13.8}), on: (e, f) => { on[e] = f; }, once: (e, f) => { once[e] = f; }};
  const seen = openParts(made(), {fetchJSON: async f => { moves.push(f); return files[f]; }}); seen.follow(map); once.idle(); await new Promise(r => setTimeout(r, 260)); assert.equal(moves.length, 0, 'far away a kilometre is not seen');
  map.zoom = EXACT_ZOOM; on.moveend(); await new Promise(r => setTimeout(r, 260)); assert.deepEqual(moves, ['data/parts/shops/0.json']); assert.equal(mergePart(made(), {tables: []}).length, 0);
});

test('a page whose register arrives in parts opens a place on its exact point, follows its map, and says when a part is missing (0.14.0)', () => {
  const page = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8'); if (!/from '\.\/shell\/parts\.js'/.test(page)) return;
  for (const [cue, what] of [[/openParts\(/, 'opens the parts of its file'], [/parts\.follow\(state\.map\)/, 'reads what the map shows'], [/if \(waitFor\(|&& waitFor\(|\|\| waitFor\(/, 'waits for the place that opens'],
    [/setAttribute\('aria-busy', 'true'\)/, 'says that it is reading'], [/^\s*'parts': \[/m, 'has words for a part that did not come'], [/onError: e => \{ partial\('parts'\)/, 'says so on the page'], [/state\.started/, 'takes nothing in before it has begun']]) assert.match(page, cue, `the page ${what}`);
  if (/createSubareaStore\(|createSubLevel\(/.test(page)) assert.match(page, /fetchJSON: outlineJSON/, 'subdistricts are counted on exact points');
});
