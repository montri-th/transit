/**
 * citymeter-shell · a name typed opens what it names (0.11.0).
 *
 * js/shell/fuzzy.js finds the name, js/shell/search.js lists it, and each demo's js/find.js is its register of names: what
 * a reader of that page may mean. A name chosen opens the address of its view, the way a link to it would, so the same
 * register serves the search box, the short links (js/shell/links.js) and the pictures of shared links.
 *
 * js/find.js of a demo:
 *   SEARCH_LEVELS   the area levels to list, when not all the page's (js/shell/url.js pageLevels)
 *   SEARCH_KINDS    kinds in the order among equal names (js/shell/fuzzy.js createIndex)
 *   SEARCH_HEADS    words a name may begin with that people add or leave out
 *   SEARCH_HINT     what to try when nothing is found
 *   SEARCH_WORDS    what the words typed do when no name is chosen (SEARCH_WORDS_EN on an English page); null when the
 *                   page's box only opens names
 *   SEARCH_EN       words of its notes in English that this module does not know (`noteInEnglish`)
 *   SEARCH_FILES    the data files its names come from, and `searchContext(files)` that reads them into what
 *   searchEntries(context)    yields {id, kind, name, nameEn?, aka?, codes?, within?, province?, area?, label?, …} from
 *   searchNote(entry, context)      the line under a name: what it is and where, parts joined by “ · ”
 *   searchAddress(entry, context)   its address in the shared grammar: 'e=store:…', 'n=brand:…', 'at=BKK/D/1039', 'f.segment=…'
 *
 * Provinces, districts and subdistricts are found on every page, as deep as the page opens them, and brands also by the names
 * people use, from one file of names (`NAMES_FILE`): a demo's register holds only what is its own.
 *
 * What the reader was looking at stays when it goes with the name (`addressFor`): a brand chosen inside a province is that
 * brand in that province when it has places there, and a province chosen with a brand on keeps the brand.
 *
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {LANG} from './i18n.js';
import {createIndex, PROVINCE_AKA, withoutMueang} from './fuzzy.js';
import {installSearch} from './search.js';
import {openAddress, onAddress, pageLevels, pageStarted} from './url.js';
import {parseAt} from './area-path.js';
import {currentDemo} from './datasets.js';

/** Filters that are words or a level of the page's own: they never go along to another view. */
const OWN_WAY = new Set(['f.search', 'f.q', 'f.neighborhood', 'f.group', 'f.venue', 'f.province', 'f.pt', 'f.around', 'f.show', 'f.map', 'f.reach', 'f.layers']);
/** How the page is drawn: kept from view to view. */
const LOOKS = ['v3d', 'lang'];

/** The names of the country's areas, and the names people use for brands, one file for every demo (Administrative Area). */
export const NAMES_FILE = '../administrativearea/data/market/names.json', NAMES_SCHEMA = 'citymeter-names/1';
let namesTask = null;
const areaNames = () => (namesTask ||= fetch(NAMES_FILE).then(r => (r.ok ? r.json() : null)).then(j => (j?.schema === NAMES_SCHEMA ? j : null)).catch(() => null));
/** The area the address asked for when the page was opened, before the page writes its own. */
const asked = parseAt(new URLSearchParams(globalThis.location?.search || '').get('at'));
/**
 * An address may ask for an area this page has no view of: a link from another page, or a district without one row here.
 * The page opens what is around it, or the whole country, and a note says so. Pure.
 *   wanted, now: what parseAt gives for the address asked for and for the one the page wrote.
 * → the note for the shell's notice (citymeter:partial), or null when the area asked for is the one on view.
 */
export function askedNote(wanted, now, names) {
  if (!wanted || !names || !['P', 'D', 'S'].includes(wanted.kind) || (now && (now.province !== wanted.province || now.kind === wanted.kind))) return null;
  const called = a => (!a ? null : a.kind === 'P' ? names.provinces.find(p => p[0] === a.province) : a.kind === 'D' ? names.districts.find(d => d[0] === a.code) : names.subdistricts?.[a.province]?.find(s => s[0] === a.code));
  const it = called(wanted), there = called(now);
  if (!it || (now && !there)) return null;
  return {id: 'area-asked', mode: true, label: `ยังไม่มีมุมมองของ${it[1]}`, effect: `หน้านี้จึงเปิด${there ? there[1] : 'ทั้งประเทศ'}แทน`,
    labelEn: `No view of ${it[2] || it[1]} here yet`, effectEn: `this page shows ${there ? there[2] || there[1] : 'the whole country'} instead`};
}
/** Once, after the page has written its first address. */
function sayAsked() {
  const q = new URLSearchParams(location.search), now = parseAt(q.get('at'));
  if (!asked || ['e', 'n', 'z', 'f.neighborhood'].some(k => q.get(k))) return;
  if (now && now.kind === asked.kind && now.province === asked.province) return;
  areaNames().then(names => { const detail = askedNote(asked, now, names); if (detail) dispatchEvent(new CustomEvent('citymeter:partial', {detail})); });
}

/** The kinds of area, before the page's own names among equals. */
export const AREA_KINDS = Object.freeze([{id: 'area-p', level: 'province', auto: true}, {id: 'area-d', level: 'district', auto: true}, {id: 'area-s', level: 'subdistrict'}]);
const AREA_WORDS = {'area-p': ['จังหวัด', 'Province'], 'area-d': ['อำเภอ', 'District'], 'area-s': ['ตำบล', 'Subdistrict']};

/** The areas a page opens, as entries of its register. `names`: names.json; `levels`: ['P', 'D', 'S']. */
export function* areaEntries(names, levels = ['P']) {
  if (!names) return;
  const province = new Map(names.provinces.map(p => [p[0], p])), district = new Map();
  for (const [, th, en] of names.provinces) areaEn.set(th, en);
  if (levels.includes('P')) for (const [code, th, en, digits] of names.provinces) yield {id: `P:${code}`, kind: 'area-p', name: th, nameEn: en, aka: PROVINCE_AKA[th], codes: [code, digits], province: code, area: code, address: `at=${code}`};
  for (const [code, th, en, of] of names.districts) {
    const p = province.get(of), bkk = of === 'BKK';
    district.set(code, [th, en]); areaEn.set(th, en);
    if (levels.includes('D')) yield {id: `D:${code}`, kind: 'area-d', name: th, nameEn: en, also: bkk ? undefined : [...(withoutMueang(th) || []), /^Mueang /.test(en) ? en.slice(7) : ''].filter(Boolean), codes: [code], within: [p?.[1], p?.[2]], province: of, area: code, address: `at=${of}/D/${code}`, bkk};
  }
  if (levels.includes('S')) for (const [of, list] of Object.entries(names.subdistricts || {})) {
    const p = province.get(of), bkk = of === 'BKK';
    for (const [code, th, en] of list) { const d = district.get(code.slice(0, 4)); if (!areaEn.has(th)) areaEn.set(th, en); yield {id: `S:${code}`, kind: 'area-s', name: th, nameEn: en, codes: [code], within: [d?.[0], d?.[1], p?.[1], p?.[2]], province: of, area: code, address: `at=${of}/S/${code}`, bkk}; }
  }
}
/** What an area is and where, for the line under its name. */
export function areaNote(entry, lang = LANG) {
  const en = lang === 'en', [th, word] = AREA_WORDS[entry.kind], w = entry.within || [];
  const what = en ? word : entry.bkk ? (entry.kind === 'area-d' ? 'เขต' : 'แขวง') : th, where = [];
  for (let i = 0; i < w.length; i += 2) where.push(en ? w[i + 1] || w[i] : w[i]);
  return [what, ...where.filter(Boolean)].join(' · ');
}

/** The word after a number of rows, in English. */
const UNITS = {แห่ง: 'places', รายการ: 'records', ประกาศ: 'listings', ร้าน: 'restaurants', สาขา: 'branches', สถานประกอบการ: 'establishments', โครงการ: 'projects', หน่วย: 'units'};
const ONE = {places: 'place', records: 'record', listings: 'listing', restaurants: 'restaurant', branches: 'branch', establishments: 'establishment', projects: 'project', units: 'unit'};
/** What a name is, in English: the words the registers use that a page's own dictionary (js/lang-en.js) need not know. */
const NOTE_EN = {กลุ่ม: 'Group', ประเภท: 'Type', แบรนด์: 'Brand', บริษัท: 'Company', นิติบุคคล: 'Juristic person', อาคาร: 'Building', สถาบัน: 'Institution', วิทยาเขต: 'Campus', ย่าน: 'Neighbourhood', ถนน: 'Road',
  คอนโด: 'Condominium', การจัดสรรที่ดินในทะเบียน: 'Land subdivision in the register', ประเภทสถานพยาบาล: 'Type of facility', ประเภทสวน: 'Type of park', แยกที่นับรถ: 'Junction with a traffic count',
  ประกาศเช่า: 'For rent', ประกาศขาย: 'For sale', แขวง: 'Khwaeng', 'อบต.': 'Subdistrict administrative organization', เทศบาลตำบล: 'Subdistrict municipality', เทศบาลเมือง: 'Town municipality',
  เทศบาลนคร: 'City municipality', รูปแบบพิเศษ: 'Special local government', 'อปท. รอตรวจประเภท': 'Local government, type to be checked', กำลังสร้าง: 'Under construction',
  กรมทางหลวง: 'Department of Highways', กรมทางหลวงชนบท: 'Department of Rural Roads', กรมชลประทาน: 'Royal Irrigation Department', กรมท่าอากาศยาน: 'Department of Airports', การรถไฟแห่งประเทศไทย: 'State Railway of Thailand',
  การรถไฟฟ้าขนส่งมวลชนแห่งประเทศไทย: 'Mass Rapid Transit Authority of Thailand', การทางพิเศษแห่งประเทศไทย: 'Expressway Authority of Thailand', ผู้ว่าราชการจังหวัด: 'Provincial governor', หน่วยงานอื่น: 'Other agency',
  บริษัทเจ้าของเครือ: 'Company behind the chains', วิทยาลัยเอกชน: 'Private college', สถาบันต่างประเทศ: 'Foreign institution', นานาชาติ: 'International',
  'บ้านไผ่–นครพนม': 'Ban Phai–Nakhon Phanom', 'เด่นชัย–เชียงของ': 'Den Chai–Chiang Khong', 'มาบกะเบา–จิระ': 'Map Kabao–Chira'};
/** The English names of areas, by their Thai ones; filled while the areas are read. */
const areaEn = new Map();
/** The line under a name on an English page, part by part; what is not known here is left to the page's own dictionary. Pure but for `areaEn`. */
export function noteInEnglish(note, own = {}, areas = areaEn) {
  return String(note || '').split(' · ').map(part => {
    if (own[part] || NOTE_EN[part]) return own[part] || NOTE_EN[part];
    const count = part.match(/^([\d,]+) (\S+)$/), year = part.match(/^พ\.ศ\. (\d{4})$/), road = part.match(/^ทางหลวง (\d+)$/);
    if (count && UNITS[count[2]]) return `${count[1]} ${count[1] === '1' ? ONE[UNITS[count[2]]] : UNITS[count[2]]}`;
    if (year) return String(Number(year[1]) - 543);
    if (road) return `Highway ${road[1]}`;
    return areas.get(part) || part;
  }).join(' · ');
}

const provinceIn = q => parseAt(q.get('at'))?.province || q.get('f.province') || '';

/**
 * The address a chosen name opens. Pure.
 *   to       its own address (js/find.js searchAddress)
 *   now      the address on screen
 *   entry    `provinces`: the provinces a brand, a group or a type has places in (a Set or a list; none given: unknown);
 *            `province`: the province a place stands in; `keeps`: false when no filter may go along
 */
export function addressFor(to, now, entry = {}) {
  const target = new URLSearchParams(String(to || '').replace(/^\?/, '')), old = new URLSearchParams(String(now || '').replace(/^\?/, '')), out = new URLSearchParams();
  for (const k of LOOKS) if (old.has(k)) out.set(k, old.get(k));
  const has = {area: target.has('at') || target.has('f.neighborhood'), item: target.has('e'), what: target.has('n') || [...target.keys()].some(k => k.startsWith('f.') && k !== 'f.neighborhood')};
  const here = provinceIn(old);
  if (has.item) { if (old.get('at') && entry.province && here === entry.province) out.set('at', old.get('at')); }
  else if (has.area) {
    // Another place, the same question: the brand, the type or the group that is on goes along.
    if (entry.keeps !== false) for (const [k, v] of old) if ((k === 'n' || k === 'm' || k === 't' || k.startsWith('f.')) && !OWN_WAY.has(k)) out.set(k, v);
  } else if (has.what) {
    // Another brand or type, the same place, when it has anything there.
    const list = entry.provinces, known = list && (list.has ? list.has(here) : list.includes(here));
    if (old.get('at') && (!list || known)) out.set('at', old.get('at'));
  }
  for (const [k, v] of target) out.set(k, v);
  return [...out].map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
}

const PHONE = '(max-width: 760px) and (orientation: portrait)';
const LENS = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4 20.5 20.5"/></svg>';

/**
 * On a phone the search box is inside the sheet, and most sheets put it away once a place is open. A magnifier on the
 * map's toolbar opens the sheet at the box from any view: while a name is looked for (`.is-finding`) the sheet holds the
 * box and its list only. It ends when a name is chosen, when the sheet closes, and when the box is left empty.
 * → end(), to be called when a name or a filter was chosen
 */
function phoneDoor(input) {
  const doc = input.ownerDocument, bar = doc.querySelector('.map-toolbar'), opener = doc.getElementById('mobile-panel'), panel = doc.getElementById('panel'), box = doc.getElementById('find-input');
  if (!bar || !opener || !panel || !box) return () => {};
  const door = doc.createElement('button'), en = LANG === 'en';
  door.type = 'button'; door.id = 'find-open'; door.className = 'find-open';
  door.title = en ? 'Search' : 'ค้นหา';
  door.setAttribute('aria-controls', 'panel');
  door.innerHTML = `${LENS}<span>${en ? 'Search' : 'ค้นหา'}</span>`;
  opener.after(door);
  const end = () => panel.classList.remove('is-finding');
  door.addEventListener('click', () => {
    panel.classList.add('is-finding');
    if (!panel.classList.contains('is-open')) opener.click();
    box.focus(); box.select?.();
  });
  new MutationObserver(() => { if (panel.classList.contains('is-finding') && !panel.classList.contains('is-open')) end(); }).observe(panel, {attributes: true, attributeFilter: ['class']});
  box.addEventListener('blur', () => setTimeout(() => {
    if (!box.value.trim() && !doc.activeElement?.closest?.('.find, .search-field')) end();
  }, 260));
  globalThis.matchMedia?.(PHONE).addEventListener?.('change', end);
  return end;
}

/**
 * Put the search list on the page.
 *   register  the demo's js/find.js
 *   context   () → what its functions read (the page's own data), or a promise of it when a file is still to come
 *   rows      text → how many rows the words would keep as a text filter, with `unit` the word after it; without it the
 *             list still offers the words, without a number
 *   scope     () → {province, area}: what comes first among equal names; the address says it when this is not given
 *   input     the field of the text filter (default #search)
 * → the list (js/shell/search.js), or null when the page has no such field
 */
export function installFinder({register, context = () => ({}), rows = null, unit = '', scope = null, input = globalThis.document?.getElementById('search'), onPick = null} = {}) {
  if (!input || !register) return null;
  const at = () => parseAt(new URLSearchParams(location.search).get('at'));
  const demo = currentDemo(location.pathname)?.path || '';
  let ctx = {};
  try {
    const finder = installSearch({
      input, rows, unit: LANG === 'en' ? UNITS[unit] || unit : unit, hint: LANG === 'en' ? 'Try a shorter name, or the name of a district or province' : register.SEARCH_HINT, lang: LANG, ...('SEARCH_WORDS' in register ? {words: (LANG === 'en' && register.SEARCH_WORDS_EN) || register.SEARCH_WORDS} : {}),
      index: createIndex({kinds: [...AREA_KINDS, ...register.SEARCH_KINDS], heads: register.SEARCH_HEADS || []}),
      entries: () => Promise.all([areaNames(), context()]).then(([names, read]) => (function* all() {
        const brands = names?.brands?.[demo] || {};
        ctx = read || {};
        yield* areaEntries(names, register.SEARCH_LEVELS || pageLevels());
        for (const e of register.searchEntries(ctx)) yield brands[e.id] ? {...e, aka: [...(e.aka || []), ...brands[e.id]]} : e;
      })()),
      note: entry => (AREA_WORDS[entry.kind] ? areaNote(entry) : LANG === 'en' ? noteInEnglish(register.searchNote(entry, ctx), register.SEARCH_EN) : register.searchNote(entry, ctx)),
      scope: scope || (() => ({province: at()?.province || '', area: new URLSearchParams(location.search).get('f.neighborhood') || at()?.code || ''})),
      pick: entry => { const to = entry.address || register.searchAddress(entry, ctx); if (to) openAddress(addressFor(to, location.search, entry)); onPick?.(entry); },
    });
    const found = phoneDoor(input);
    input.addEventListener('input', found);              // the words were kept as a filter
    // The page changed its own text filter (a chip closed, a link opened): the box follows.
    onAddress(() => { finder.sync(); found(); });
    if (pageStarted()) sayAsked(); else { const first = onAddress(() => { first(); sayAsked(); }); }
    return finder;
  } catch (e) { console.warn('Search list unavailable', e); return null; }
}
