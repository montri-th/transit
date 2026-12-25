/**
 * citymeter-shell · subdistricts (แขวง/ตำบล) for any demo (0.8.0): จังหวัด → เขต/อำเภอ → แขวง/ตำบล.
 *
 * One set of outlines for the family: CityMETER · Administrative Area publishes one file per province
 * (data/subdistricts/<CODE>.json, `citymeter-subdistricts/1`: all 7,436 subdistricts with their codes, names and areas, and
 * the names and areas of the 928 districts). A page reads one province, by relative URL, when a reader opens a district of
 * it or an address names a subdistrict (at=BKK/S/103902). A file that does not arrive leaves the page at district level and
 * is asked for again the next time.
 *
 *   store = createSubareaStore({fetchJSON})        the outlines: ensure, get, unitsOf, find, at (point → subdistrict)
 *   assignSubareas(rows, store, {…})               which subdistrict each row stands in, and the rows no one can place
 *   installSubareaLayers(map, {…})                 fills in the page's own colours, outlines, name chips, hover, press
 *   subareaListHtml({…}), subareaHead({…})         the ranked list and the head block of the panel
 *   boundaryText, subareaNames, areaText …         the words of a title, a crumb and the provenance line
 *
 * Counting rule, the same in every demo: a row's own subdistrict code goes first (when it lies in the row's district), else
 * its point. A row whose point falls in another district than the row states stays in its district and is counted under
 * “ไม่ระบุแขวง/ตำบล”; it is never moved. No row is ever left out of the count of its district.
 * Zero is said only when it is one: a subdistrict without a row reads “ไม่พบรายการ” when every row of the district has a
 * place; while some have none it is hatched, for one of them may stand there.
 * The colours are the page's (`colorOf`), solid; everything else comes from the theme's tokens. An outline is for
 * navigation and counting, never an official boundary certificate.
 *
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {registerNames, keepThai} from './i18n.js';

/** Where the outlines are, from the page of a sibling demo on the same site. */
export const SUBAREA_BASE = '../administrativearea/data/subdistricts/';
export const SUBAREA_SCHEMA = 'citymeter-subdistricts/1';
/** A point outside every outline (a pier, a bridge, a simplified edge) belongs to a subdistrict this close, in metres. */
export const NEAR_M = 150;

/** Province code of the address → the two digits its district and subdistrict codes begin with (DOPA). */
export const DOPA = Object.freeze({
  BKK: '10', SPK: '11', NBI: '12', PTE: '13', AYA: '14', ATG: '15', LRI: '16', SBR: '17', CNT: '18', SRI: '19',
  CBI: '20', RYG: '21', CTI: '22', TRT: '23', CCO: '24', PRI: '25', NYK: '26', SKW: '27', NMA: '30', BRM: '31',
  SRN: '32', SSK: '33', UBN: '34', YST: '35', CPM: '36', ACR: '37', BKN: '38', NBP: '39', KKN: '40', UDN: '41',
  LEI: '42', NKI: '43', MKM: '44', RET: '45', KSN: '46', SNK: '47', NPM: '48', MDH: '49', CMI: '50', LPN: '51',
  LPG: '52', UTT: '53', PRE: '54', NAN: '55', PYO: '56', CRI: '57', MSN: '58', NSN: '60', UTI: '61', KPT: '62',
  TAK: '63', STI: '64', PLK: '65', PCT: '66', PNB: '67', RBR: '70', KRI: '71', SPB: '72', NPT: '73', SKN: '74',
  SKM: '75', PBI: '76', PKN: '77', NST: '80', KBI: '81', PNA: '82', PKT: '83', SNI: '84', RNG: '85', CPN: '86',
  SKA: '90', STN: '91', TRG: '92', PLG: '93', PTN: '94', YLA: '95', NWT: '96',
});
const BY_DOPA = new Map(Object.entries(DOPA).map(([code, two]) => [two, code]));
/** The province of a district or subdistrict code: '1039' or '103902' → 'BKK'; '' for anything else. */
export const provinceOfCode = code => (/^\d{4}(\d{2})?$/.test(String(code ?? '')) ? BY_DOPA.get(String(code).slice(0, 2)) || '' : '');
/** The district of a subdistrict code. */
export const districtOfCode = code => String(code ?? '').slice(0, 4);

const E5 = 1e5, METRES_LAT = 110574, METRES_LON = 111320;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/* ---------- shapes ---------- */

/** A ring of steps ([x0, y0, dx, dy, …] × 1e-5 degree) → its points as whole numbers, x and y in turn. */
export function ringPoints(steps) {
  const out = new Int32Array(steps.length);
  let x = 0, y = 0;
  for (let i = 0; i + 1 < steps.length; i += 2) { x += steps[i]; y += steps[i + 1]; out[i] = x; out[i + 1] = y; }
  return out;
}
const inRing = (x, y, r) => {
  let inside = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > y !== r[j + 1] > y && x < ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside;
  return inside;
};
/** Metres from a point to a ring's edges, all in whole numbers of 1e-5 degree. */
function edgeMetres(x, y, r, kx, ky) {
  let best = Infinity;
  for (let i = 0; i + 3 < r.length; i += 2) {
    const ax = (r[i] - x) * kx, ay = (r[i + 1] - y) * ky, dx = (r[i + 2] - r[i]) * kx, dy = (r[i + 3] - r[i + 1]) * ky, length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

/** One subdistrict of the file; its shapes are decoded when they are first needed. */
function unitOf([code, name, nameEn, areaSqm, lon, lat, polygons], province) {
  let shapes = null, box = null;
  return {
    level: 'S', code, name, nameEn: nameEn || '', areaSqm, label: [lon, lat], province, district: districtOfCode(code),
    /** [polygon, …], polygon = [outer, hole, …] as whole numbers. */
    get shapes() { return (shapes ||= polygons.map(p => p.map(ringPoints))); },
    /** [west, south, east, north] as whole numbers. */
    get box() {
      if (!box) { box = [Infinity, Infinity, -Infinity, -Infinity]; for (const [r] of this.shapes) for (let i = 0; i < r.length; i += 2) { box[0] = Math.min(box[0], r[i]); box[2] = Math.max(box[2], r[i]); box[1] = Math.min(box[1], r[i + 1]); box[3] = Math.max(box[3], r[i + 1]); } }
      return box;
    },
    get units() { return [this]; },
  };
}

/** The file of a province as the store keeps it, or an Error thrown for a file of another shape. */
export function decodeProvince(doc, code) {
  if (doc?.schema !== SUBAREA_SCHEMA || doc.province !== code || !Array.isArray(doc.units) || !doc.units.length || !Array.isArray(doc.districts)) throw new Error(`Invalid subdistrict file ${code}`);
  const units = doc.units.map(u => unitOf(u, code)), byCode = new Map(units.map(u => [u.code, u]));
  const districts = doc.districts.map(([id, name, nameEn, areaSqm, lon, lat]) => ({level: 'D', code: id, name, nameEn: nameEn || '', areaSqm, label: [lon, lat], province: code, district: id, units: units.filter(u => u.district === id)}));
  for (const d of districts) byCode.set(d.code, d);
  return {code, units, districts, byCode, retrievedOn: doc.retrievedOn || '', grid: null};
}

const CELL = 2000;             // 0.02 degree, about 2 km: a handful of outlines per cell
function gridOf(province) {
  if (province.grid) return province.grid;
  const grid = new Map(), pad = 200;
  for (const u of province.units) {
    const [w, s, e, n] = u.box;
    for (let x = Math.floor((w - pad) / CELL); x <= Math.floor((e + pad) / CELL); x++) for (let y = Math.floor((s - pad) / CELL); y <= Math.floor((n + pad) / CELL); y++) {
      const k = `${x},${y}`; if (grid.has(k)) grid.get(k).push(u); else grid.set(k, [u]);
    }
  }
  return (province.grid = grid);
}

/**
 * The outlines, one province at a time.
 *   ensure(code)            read a province (once; a failure is asked for again on the next call) → its record, or null
 *   get(code), stateOf(code)   the record when it is there; '' | 'loading' | 'ready' | 'failed'
 *   districtsOf(province), unitsOf(district)   areas in the order of their codes; [] until the province is read
 *   find(code)              a district ('1039') or a subdistrict ('103902'), or null
 *   at([lon, lat], province)   the subdistrict a point stands in; outside every outline, one within NEAR_M; else null
 * An area is {level: 'D' | 'S', code, name, nameEn, areaSqm, label: [lon, lat], province, district, units}.
 */
export function createSubareaStore({fetchJSON, base = SUBAREA_BASE, onLoad = null, onError = null} = {}) {
  const ready = new Map(), pending = new Map(), failed = new Set();
  function ensure(code) {
    if (!DOPA[code]) return Promise.resolve(null);
    if (ready.has(code)) return Promise.resolve(ready.get(code));
    if (pending.has(code)) return pending.get(code);
    failed.delete(code);
    const task = Promise.resolve().then(() => fetchJSON(`${base}${code}.json`)).then(doc => {
      const province = decodeProvince(doc, code);
      ready.set(code, province);
      return province;
    }).catch(error => { failed.add(code); onError?.(code, error); return null; }).finally(() => pending.delete(code));
    pending.set(code, task);
    task.then(province => { if (province) onLoad?.(code, province); });
    return task;
  }
  function at(point, code) {
    const province = ready.get(code);
    if (!province || !Array.isArray(point) || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) return null;
    const x = point[0] * E5, y = point[1] * E5, near = gridOf(province).get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) || [];
    for (const u of near) {
      const [w, s, e, n] = u.box;
      if (x >= w && x <= e && y >= s && y <= n && u.shapes.some(p => inRing(x, y, p[0]) && !p.slice(1).some(h => inRing(x, y, h)))) return u;
    }
    const kx = (METRES_LON * Math.cos((point[1] * Math.PI) / 180)) / E5, ky = METRES_LAT / E5;
    let best = null, least = NEAR_M;
    for (const u of near) for (const r of u.shapes.flat()) { const d = edgeMetres(x, y, r, kx, ky); if (d <= least) { best = u; least = d; } }
    return best;
  }
  return {
    ensure, at, get: code => ready.get(code) || null,
    stateOf: code => (ready.has(code) ? 'ready' : pending.has(code) ? 'loading' : failed.has(code) ? 'failed' : ''),
    districtsOf: code => ready.get(code)?.districts || [],
    unitsOf: district => ready.get(provinceOfCode(district))?.byCode.get(districtOfCode(district))?.units || [],
    find: code => ready.get(provinceOfCode(code))?.byCode.get(String(code)) || null,
  };
}

/**
 * What an address opens once its province is read: {province, district, sub} with '' for a level it does not name or that
 * does not exist. An unknown subdistrict opens its district, an unknown district its province: never an error.
 */
export function openedBy(at, store) {
  const out = {province: at?.province || '', district: '', sub: ''};
  if (!at || !['D', 'S'].includes(at.kind)) return out;
  const unit = store.find(at.code), district = store.find(districtOfCode(at.code));
  if (district && district.province === at.province) out.district = district.code;
  if (at.kind === 'S' && unit && unit.province === at.province) out.sub = unit.code;
  return out;
}

/* ---------- rows ---------- */

/**
 * Which subdistrict each row stands in.
 *   codeOf(row)       its official subdistrict code, '' without one
 *   pointOf(row)      its point [lon, lat], null when it has none (or one nobody confirmed)
 *   provinceOf(row)   the province code
 *   districtOf(row)   the district the row itself states, '' when it states none
 * Returns {byCode: Map(code → rows), noPoint, outside, conflict, unread, placeOf: Map(row → {district, code, why})}:
 * `outside`: a point in no outline of the province; `conflict`: a point in another district than the row states;
 * `unread`: the outlines of its province are not read yet. `why`: code | point | no_point | outside | conflict | unread.
 * The rows of the lists that are not `byCode` are the “ไม่ระบุแขวง/ตำบล” of their district: every row is in exactly one.
 */
export function assignSubareas(rows, store, {codeOf = () => '', pointOf = () => null, provinceOf = () => '', districtOf = () => ''} = {}) {
  const out = {byCode: new Map(), noPoint: [], outside: [], conflict: [], unread: [], placeOf: new Map()};
  const list = {no_point: out.noPoint, outside: out.outside, conflict: out.conflict, unread: out.unread};
  for (const row of rows || []) {
    const province = provinceOf(row) || '', stated = String(districtOf(row) || ''), code = String(codeOf(row) || '');
    let unit = null, why = '';
    if (!store.get(province)) why = 'unread';
    else {
      const own = code && store.find(code);
      if (own?.level === 'S' && own.province === province && (!stated || own.district === stated)) { unit = own; why = 'code'; }
      else {
        const point = pointOf(row);
        const under = point ? store.at(point, province) : null;
        if (!point) why = 'no_point';
        else if (!under) why = 'outside';
        else if (stated && under.district !== stated) why = 'conflict';
        else { unit = under; why = 'point'; }
      }
    }
    out.placeOf.set(row, {district: stated || unit?.district || '', code: unit?.code || '', why});
    if (!unit) list[why].push(row);
    else if (out.byCode.has(unit.code)) out.byCode.get(unit.code).push(row);
    else out.byCode.set(unit.code, [row]);
  }
  return out;
}

/** Twice the signed area of a ring of whole numbers: its sign is the way round. */
const turn = r => { let sum = 0; for (let i = 0; i + 3 < r.length; i += 2) sum += r[i] * r[i + 3] - r[i + 2] * r[i + 1]; return sum; };
/** The outer edge of a set of subdistricts as lines of [lon, lat]: an edge two of them share is passed once each way and goes out. */
export function outerEdge(units) {
  const WIDE = 2 ** 22, net = new Map();                  // a point as one number; from its smaller point: the other one → passes that way minus passes back
  for (const u of units) for (const p of u.shapes) p.forEach((r, k) => {
    const way = Math.sign(turn(r)) * (k ? -1 : 1);       // every outline one way round, every hole the other
    for (let i = 0, a = r[0] * WIDE + r[1]; i + 3 < r.length; i += 2) {
      const b = r[i + 2] * WIDE + r[i + 3], low = Math.min(a, b), high = Math.max(a, b), ends = net.get(low);
      if (!ends) net.set(low, new Map([[high, a < b ? way : -way]])); else ends.set(high, (ends.get(high) || 0) + (a < b ? way : -way));
      a = b;
    }
  });
  const next = new Map(), lines = [];
  for (const [low, ends] of net) for (const [high, n] of ends) if (n) { const [a, b] = n > 0 ? [low, high] : [high, low]; if (next.has(a)) next.get(a).push(b); else next.set(a, [b]); }
  for (const start of next.keys()) while (next.get(start)?.length) {
    const line = [start];
    for (let at = start; next.get(at)?.length;) { at = next.get(at).pop(); line.push(at); if (at === start) break; }
    lines.push(line.map(v => [Math.floor(v / WIDE) / E5, (v % WIDE) / E5]));
  }
  return lines;
}
const lonLat = r => { const out = []; for (let i = 0; i < r.length; i += 2) out.push([r[i] / E5, r[i + 1] / E5]); return out; };
const edges = new WeakMap();
/** The outer edge of an area, worked out once. */
const edgeOf = area => { if (!edges.has(area)) edges.set(area, outerEdge(area.units)); return edges.get(area); };
/** [[west, south], [east, north]] of an area or a list of areas, for the page's camera. */
export function areaBounds(areas) {
  const units = (Array.isArray(areas) ? areas : [areas]).flatMap(a => a.units), all = units.map(u => u.box);
  return all.length ? [[Math.min(...all.map(b => b[0])) / E5, Math.min(...all.map(b => b[1])) / E5], [Math.max(...all.map(b => b[2])) / E5, Math.max(...all.map(b => b[3])) / E5]] : null;
}
/** Every vertex of an area as [lon, lat], for a fit to its outline and not to its box. */
export const areaPoints = area => area.units.flatMap(u => u.shapes.flatMap(p => lonLat(p[0])));

/* ---------- words ---------- */

const NUMBER = {th: new Intl.NumberFormat('th-TH', {maximumFractionDigits: 0}), en: new Intl.NumberFormat('en-US', {maximumFractionDigits: 0})};
const fixed = (v, digits, lang) => new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'th-TH', {minimumFractionDigits: 0, maximumFractionDigits: digits}).format(v);
const count = (n, lang) => NUMBER[lang === 'en' ? 'en' : 'th'].format(n);
/** What a level is called: เขต and แขวง in Bangkok, อำเภอ and ตำบล elsewhere. */
export function levelWord(level, province = '', lang = 'th') {
  if (lang === 'en') return level === 'S' ? 'subdistrict' : 'district';
  return level === 'S' ? (province === 'BKK' ? 'แขวง' : 'ตำบล') : province === 'BKK' ? 'เขต' : 'อำเภอ';
}
/** An area's full name: “แขวงบางนาเหนือ”; in English the name its source gives, else the Thai. */
export const areaName = (area, lang = 'th') => (lang === 'en' ? area.nameEn || area.name : `${levelWord(area.level, area.province)}${area.name}`);
/** Ground area for a reader: ไร่ under a square kilometre, else ตร.กม. with ไร่ beside it; km² in English. */
export function areaText(sqm, lang = 'th') {
  if (!(sqm > 0)) return '';
  const km2 = sqm / 1e6, rai = count(Math.round(sqm / 1600), lang), km = fixed(km2, km2 < 10 ? 2 : km2 < 100 ? 1 : 0, lang);
  if (lang === 'en') return `${km} km²`;
  return km2 < 1 ? `${rai} ไร่` : `${km} ตร.กม. (${rai} ไร่)`;
}
/** The ground a density is said for: a square kilometre, or 100 of them where the densest area of a list holds less than one row in ten of them (one unit per list, so its rows compare). */
export const densityPer = values => (Math.max(0, ...values) >= 0.1 ? 1 : 100);
/** Rows per square kilometre (`per` 100: per 100 of them), with the digits that still say something. */
export function densityText(n, sqm, lang = 'th', per = 1) {
  if (!(sqm > 0)) return '';
  const d = (n / (sqm / 1e6)) * per;
  return d > 0 && d < 0.01 ? (lang === 'en' ? 'under 0.01' : 'ไม่ถึง 0.01') : fixed(d, d < 1 ? 2 : d < 10 ? 1 : 0, lang);
}
/** The words after a density: “/ตร.กม.”, “ ต่อ 100 ตร.กม.”. */
const perText = (per, lang) => (per === 1 ? (lang === 'en' ? '/km²' : '/ตร.กม.') : lang === 'en' ? ` per ${per} km²` : ` ต่อ ${per} ตร.กม.`);
const rowsPerKm2 = (n, sqm) => (sqm > 0 ? n / (sqm / 1e6) : 0);
/** A share of a whole: “<1%” is said for something that is there, never “0%”. */
export function shareText(n, total, lang = 'th') {
  if (!(total > 0)) return '';
  const p = (n / total) * 100;
  if (n > 0 && p < 1) return lang === 'en' ? 'under 1%' : 'ไม่ถึง 1%';
  return `${count(n < total && Math.round(p) === 100 ? 99 : Math.round(p), lang)}%`;
}
/** The boundary part of a provenance line: “ขอบเขตแขวง: บางนาเหนือ เขตบางนา กรุงเทพมหานคร, CityMETER”. `provinceName` in the page's language. */
export function boundaryText(area, {district = null, provinceName = '', lang = 'th'} = {}) {
  if (!area) return '';
  const above = area.level === 'S' && district ? areaName(district, lang) : '';
  return lang === 'en' ? `${area.level === 'S' ? 'Subdistrict' : 'District'} boundary: ${[areaName(area, 'en'), above, provinceName, 'CityMETER'].filter(Boolean).join(', ')}`
    : `ขอบเขต${levelWord(area.level, area.province)}: ${[area.name, above, provinceName].filter(Boolean).join(' ')}, CityMETER`;
}
/** The names of a province's districts and subdistricts for an English page: [thai, english] pairs, alone and with their word. Pure. */
export function subareaNames(province) {
  const areas = [...province.districts, ...province.units];
  return {english: areas.filter(a => a.nameEn).flatMap(a => [[a.name, a.nameEn], [areaName(a), a.nameEn]]), thai: areas.filter(a => !a.nameEn).flatMap(a => [a.name, areaName(a)])};
}
/** Give the page translator the names of a province (an English page's crumbs, title and labels). */
export function registerSubareaNames(province) {
  if (!province) return;
  const {english, thai} = subareaNames(province);
  registerNames(english); keepThai(thai);
}

/** The two numbers of an area with its own words: {n, share, density} as text. */
const facts = (area, n, total, lang, per) => ({n: count(n, lang), share: shareText(n, total, lang), density: densityText(n, area.areaSqm, lang, per)});
const thaiOnly = (area, lang) => (lang === 'en' && !area.nameEn ? ' lang="th"' : '');

/**
 * The ranked list of the areas inside one area, for the panel: name, count, share, rows per square kilometre and a bar in
 * the area's own colour on the map; then the areas at zero, by name; last the rows no one can place, with the reason.
 *   areas, countOf(code), total (every row of the area above, placed or not), colorOf(code)
 *   unplaced: {noPoint, outside, conflict} as numbers (or lists) · unit: the page's word for a row in its language
 *   action: the data-action of the page's own click handler, the code is in data-id · selected · title
 */
export function subareaListHtml({areas = [], countOf = () => 0, total = 0, unplaced = null, colorOf = () => '', unit = '', lang = 'th', action = 'select-subarea', selected = '', title = '', id = 'subareas'} = {}) {
  if (!areas.length) return '';
  const en = lang === 'en', {level, province} = areas[0], word = levelWord(level, province, lang), above = levelWord('D', province, lang), many = n => (en && n !== 1 ? `${word}s` : word);
  const named = areas.map(a => ({a, n: Number(countOf(a.code)) || 0})).sort((x, y) => y.n - x.n || x.a.name.localeCompare(y.a.name, 'th'));
  const held = named.filter(x => x.n > 0), empty = named.filter(x => !x.n), most = Math.max(1, held[0]?.n || 0);
  const whole = level === 'S' ? (en ? 'of the district' : `ของ${above}`) : en ? 'of the province' : 'ของจังหวัด', rows = unit || (en ? 'listings' : 'รายการ'), ground = densityPer(named.map(x => rowsPerKm2(x.n, x.a.areaSqm))), per = perText(ground, lang);
  const button = (x, i) => {
    const f = facts(x.a, x.n, total, lang, ground), name = areaName(x.a, lang), said = `${en ? 'Rank' : 'อันดับ'} ${count(i + 1, lang)} ${name} ${f.n} ${rows}, ${f.share} ${whole}, ${f.density} ${rows}${per}`;
    return `<li><button type="button" class="subarea-row" data-action="${esc(action)}" data-id="${esc(x.a.code)}"${x.a.code === selected ? ' aria-current="true"' : ''} aria-label="${esc(said)}"><span class="subarea-rank" aria-hidden="true">${count(i + 1, lang)}</span><span class="subarea-name"><span${thaiOnly(x.a, lang)}>${esc(en ? name : x.a.name)}</span><small>${f.share} ${esc(whole)} · ${f.density}${per}</small></span><span class="subarea-track" aria-hidden="true"><span class="subarea-bar" style="inline-size:${Math.max(3, Math.round((x.n / most) * 100))}%${colorOf(x.a.code) ? `;background:${esc(colorOf(x.a.code))}` : ''}"></span></span><span class="subarea-count" aria-hidden="true">${f.n}</span></button></li>`;
  };
  const size = v => (Array.isArray(v) ? v.length : Number(v) || 0), lost = {noPoint: size(unplaced?.noPoint), outside: size(unplaced?.outside), conflict: size(unplaced?.conflict)}, rest = lost.noPoint + lost.outside + lost.conflict;
  const why = [lost.noPoint && `${en ? 'no point' : 'ไม่มีพิกัดที่ใช้ได้'} ${count(lost.noPoint, lang)}`, lost.conflict && `${en ? 'point in another district' : `พิกัดอยู่คนละ${above}`} ${count(lost.conflict, lang)}`, lost.outside && `${en ? 'point outside the outlines' : 'พิกัดอยู่นอกขอบเขต'} ${count(lost.outside, lang)}`].filter(Boolean).join(' · ');
  const zero = empty.length ? `<details class="subarea-zero"><summary>${en ? `${rest ? 'None placed yet' : 'None found'}: ${count(empty.length, lang)} ${many(empty.length)}` : `${rest ? `ยังไม่พบ${rows}ที่ระบุ${word}ได้` : `ไม่พบ${rows}`} ${count(empty.length, lang)} ${word}`}</summary><p>${empty.map(x => `<button type="button" class="subarea-link" data-action="${esc(action)}" data-id="${esc(x.a.code)}"${thaiOnly(x.a, lang)}>${esc(en ? areaName(x.a, 'en') : x.a.name)}</button>`).join(' ')}</p></details>` : '';
  return `<section class="subarea-block" aria-labelledby="${esc(id)}-title"><div class="subarea-heading"><h3 id="${esc(id)}-title">${esc(title || (en ? `${word[0].toUpperCase()}${word.slice(1)}s` : `${word}ใน${level === 'S' ? above : 'จังหวัด'}นี้`))}</h3><span class="subarea-hint">${count(held.length, lang)}/${count(areas.length, lang)} ${many(areas.length)}</span></div>
    ${held.length ? `<ol class="subarea-list">${held.map(button).join('')}</ol>` : ''}${zero}
    ${rest ? `<p class="subarea-rest"><strong>${en ? `${word[0].toUpperCase()}${word.slice(1)} not known` : `ไม่ระบุ${word}`}</strong> <span class="subarea-number">${count(rest, lang)}</span> ${esc(rows)}<small>${why}</small></p>` : ''}</section>`;
}

/**
 * The head block of an open district or subdistrict: what it is and where, its name, its size, and its rows with their
 * share of the area above and per square kilometre. `n`, `total` (rows of the area above) · `district`: the area above a
 * subdistrict, a button with the page's `districtAction` · `provinceName` in the page's language · `rank`, `of`.
 */
export function subareaHead({area, district = null, provinceName = '', n = 0, total = 0, unit = '', lang = 'th', districtAction = 'select-district', rank = 0, of = 0} = {}) {
  if (!area) return '';
  const en = lang === 'en', word = levelWord(area.level, area.province, lang), ground = densityPer([rowsPerKm2(n, area.areaSqm)]), f = facts(area, n, total, lang, ground), rows = unit || (en ? 'listings' : 'รายการ');
  const whole = area.level === 'S' ? (en ? 'of the district' : `ของ${levelWord('D', area.province)}`) : en ? 'of the province' : 'ของจังหวัด';
  const over = area.level === 'S' && district ? `<button type="button" class="subarea-link" data-action="${esc(districtAction)}" data-id="${esc(district.code)}"${thaiOnly(district, lang)}>${esc(areaName(district, lang))}</button>` : '';
  const other = en ? (area.nameEn ? `<p class="subarea-other" lang="th" translate="no">${esc(areaName(area, 'th'))}</p>` : '') : area.nameEn ? `<p class="subarea-other" lang="en" translate="no">${esc(area.nameEn)}</p>` : '';
  return `<div class="subarea-head"><p class="subarea-over"><span>${esc(en ? word[0].toUpperCase() + word.slice(1) : word)}</span>${over ? ` · ${over}` : ''}${provinceName ? ` · <span>${esc(provinceName)}</span>` : ''}${rank ? ` · <span>${en ? `rank ${count(rank, lang)} of ${count(of, lang)}` : `อันดับ ${count(rank, lang)} จาก ${count(of, lang)}`}</span>` : ''}</p>
    <h2${thaiOnly(area, lang)}>${esc(areaName(area, lang))}</h2>${other}
    <p class="subarea-facts"><span>${areaText(area.areaSqm, lang)}</span> · <span><strong class="subarea-number">${f.n}</strong> ${esc(rows)}</span>${n && total ? ` · <span>${f.share} ${esc(whole)}</span> · <span>${f.density} ${esc(rows)}${perText(ground, lang)}</span>` : ''}</p></div>`;
}

/* ---------- the map ---------- */

export const SUBAREA_LAYERS = Object.freeze({hit: 'subarea-hit', fill: 'subarea-fill', hatch: 'subarea-hatch', zero: 'subarea-zero', outline: 'subarea-outline', frame: 'subarea-frame', hover: 'subarea-hover', selected: 'subarea-selected'});
const SOURCE = 'subareas', LINES = 'subarea-lines', HATCH = 'subarea-hatch-image';
/** From this zoom the buildings and pins carry the reading: the fill gives way (a hard switch, never a faded colour). */
export const SUBAREA_FILL_MAX_ZOOM = 14.5;
/** What a chip never covers: the family's controls over the map. */
const CHROME = '.map-toolbar, .map-legend, .map-status, .map-aha, .maplibregl-ctrl-top-right, .maplibregl-ctrl-bottom-right, .maplibregl-ctrl-bottom-left';

const token = name => (typeof getComputedStyle === 'function' && typeof document !== 'undefined' ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : '') || 'gray';
/** The theme's roles; a page may give its own (`colors`). */
const themeColors = () => ({outline: token('--border-emphasis'), frame: token('--map-selected-stroke'), selected: token('--map-selected-stroke'), hover: token('--map-hover-stroke'),
  zero: token('--surface-canvas'), zeroOutline: token('--data-zero-outline'), noData: token('--data-no-data'), noDataLine: token('--border-emphasis')});

/** The 135° hatch of “not known” (EVID-05) as pixels; the two colours are read by the browser from any CSS colour. */
function hatchPixels(ground, line, size = 8) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  c.fillStyle = ground; c.fillRect(0, 0, size, size);
  c.fillStyle = line;
  for (let y = 0; y < size; y++) c.fillRect((size - y) % size, y, 1.5, 1);
  return c.getImageData(0, 0, size, size);
}

/** Where a chip may stand round its label point, the point itself first. */
const OFFSETS = [[0, 0], [0, -28], [0, 28], [-44, 0], [44, 0], [0, -52], [0, 52], [-60, -28], [60, -28], [-60, 28], [60, 28]];
const meets = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
/**
 * Chips placed one by one, the most important first; one without room is not shown. Pure.
 * items: [{id, x, y, w, h}] in map pixels · bounds {left, top, right, bottom} · blocked: boxes already taken · gap px ·
 * `least`: the smallest height a chip's target takes (44 on a touch screen). Returns Map(id → {x, y, box}).
 */
export function placeChips(items, bounds, blocked = [], {gap = 4, least = 0, max = 60} = {}) {
  const placed = new Map(), taken = [...blocked];
  for (const {id, x, y, w, h} of items) {
    if (placed.size >= max) break;
    const half = Math.max(h, least) / 2;
    for (const [dx, dy] of OFFSETS) {
      const box = {left: x + dx - w / 2 - gap, right: x + dx + w / 2 + gap, top: y + dy - half - gap / 2, bottom: y + dy + half + gap / 2};
      if (box.left < bounds.left || box.right > bounds.right || box.top < bounds.top || box.bottom > bounds.bottom || taken.some(b => meets(box, b))) continue;
      placed.set(id, {x: x + dx, y: y + dy, box}); taken.push(box);
      break;
    }
  }
  return placed;
}

/** Two levels above any building camera: MapLibre 5.6.2 throws below that under a pitched camera (geojson-vt allows 24). */
const GEOJSON_MAXZOOM = 24;
/**
 * The areas inside an open area on the map.
 *   const layers = installSubareaLayers(map, {beforeId, container, onPick, avoid, lang});
 *   layers.update({areas: store.unitsOf('1047'), countOf, colorOf, unplaced, selected, unit});     // [] or visible: false hides them
 * Options: `beforeId`: the layer the fills lie under (roads and labels stay readable) · `lineBeforeId`: the layer the
 * outlines lie under · `container`: the element of the map, for the chips · `onPick(code, event)`: a press on an area or its
 * chip · `accept(event)`: false when the page has already taken the press (a pin, a building) · `avoid()`: boxes of the
 * page's own chips in container pixels · `colors()`: roles in place of the theme's · `lang`.
 * update: `countOf(code)`, `colorOf(code)` the page's own measure and colour; `unplaced`: how many rows of the area above no
 * one can place (0: an area without a row is a real zero); `valueText(code)` the chip's figure, `titleOf(area)` its words;
 * `labelled(area)` which areas get a chip (those with a row, and the open one); `fill: false` outlines only, or a function of
 * the code (the open area alone keeps its colour); `frame: false` when the page draws the edge of the area above itself.
 */
export function installSubareaLayers(map, {beforeId = undefined, lineBeforeId = undefined, container = null, onPick = null, accept = null, avoid = null, colors = themeColors, lang = 'th', maxChips = 60, chrome = CHROME} = {}) {
  const c = {...themeColors(), ...colors()}, under = id => (id && map.getLayer(id) ? id : undefined), state = key => ['boolean', ['feature-state', key], false];
  let ids = [], drawn = '', current = {areas: [], visible: false}, hovered = '', chips = [], frame = 0, boxes = [], disposed = false, said = '', late = 0;
  if (typeof document !== 'undefined' && !map.hasImage?.(HATCH)) { try { map.addImage?.(HATCH, hatchPixels(c.noData, c.noDataLine)); } catch { /* a page without a canvas keeps the plain ground */ } }
  map.addSource(SOURCE, {type: 'geojson', data: {type: 'FeatureCollection', features: []}, maxzoom: GEOJSON_MAXZOOM, promoteId: 'code', attribution: lang === 'en' ? 'District and subdistrict outlines: CityMETER' : 'ขอบเขตเขต/อำเภอ แขวง/ตำบล: CityMETER'});
  map.addSource(LINES, {type: 'geojson', data: {type: 'FeatureCollection', features: []}, maxzoom: GEOJSON_MAXZOOM, promoteId: 'code'});
  const low = under(beforeId), high = under(lineBeforeId), L = SUBAREA_LAYERS;
  const shown = (key, on, off) => ['case', state(key), on, off];
  map.addLayer({id: L.fill, type: 'fill', source: SOURCE, maxzoom: SUBAREA_FILL_MAX_ZOOM, paint: {'fill-color': ['coalesce', ['feature-state', 'fill'], c.zero], 'fill-opacity': shown('filled', 1, 0), 'fill-antialias': false}}, low);
  map.addLayer({id: L.hatch, type: 'fill', source: SOURCE, maxzoom: SUBAREA_FILL_MAX_ZOOM, paint: {'fill-pattern': HATCH, 'fill-opacity': shown('unknown', 1, 0)}}, low);
  map.addLayer({id: L.zero, type: 'line', source: LINES, maxzoom: SUBAREA_FILL_MAX_ZOOM, paint: {'line-color': c.zeroOutline, 'line-width': 2, 'line-opacity': shown('zero', 1, 0)}}, low);
  map.addLayer({id: L.hit, type: 'fill', source: SOURCE, paint: {'fill-color': c.noData, 'fill-opacity': 0}}, low);
  map.addLayer({id: L.outline, type: 'line', source: LINES, filter: ['!=', ['get', 'role'], 'frame'], paint: {'line-color': c.outline, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.6, 12, 1, 16, 1.6]}}, high);
  map.addLayer({id: L.frame, type: 'line', source: LINES, filter: ['==', ['get', 'role'], 'frame'], paint: {'line-color': c.frame, 'line-width': 2.4}}, high);
  map.addLayer({id: L.hover, type: 'line', source: LINES, paint: {'line-color': c.hover, 'line-width': 2, 'line-opacity': shown('hover', 1, 0)}}, high);
  map.addLayer({id: L.selected, type: 'line', source: LINES, paint: {'line-color': c.selected, 'line-width': 3.5, 'line-opacity': shown('selected', 1, 0)}}, high);

  const host = container && typeof document !== 'undefined' ? document.createElement('div') : null;
  if (host) {
    host.className = 'subarea-labels'; host.setAttribute('role', 'group');
    host.style.fontFamily = getComputedStyle(document.body).fontFamily;      // the map library sets a font of its own on its container
    container.append(host);
  }
  // The page's controls over the map change their size (a credit that folds, a card that opens): the chips are placed again.
  const watcher = host && typeof ResizeObserver === 'function' ? new ResizeObserver(() => schedule()) : null;      // `schedule` is declared below (a function)
  if (watcher) { watcher.observe(container); for (const e of (container.closest?.('.map-panel') || container).querySelectorAll(chrome)) watcher.observe(e); }

  /** The shapes on the map: set again only when other areas are drawn. */
  function shapes(areas, frame) {
    const sign = `${areas.map(a => a.code).join()}|${frame}`;
    if (sign === drawn) return;
    for (const id of ids) { map.removeFeatureState?.({source: LINES, id}); }
    drawn = sign; hovered = '';
    const units = areas.flatMap(a => a.units.map(u => ({area: a.code, u})));
    map.getSource(SOURCE)?.setData({type: 'FeatureCollection', features: units.map(({area, u}) => ({type: 'Feature', properties: {code: u.code, area}, geometry: {type: 'MultiPolygon', coordinates: u.shapes.map(p => p.map(lonLat))}}))});
    const edges = areas.map(a => ({type: 'Feature', properties: {code: a.code, role: 'area'}, geometry: {type: 'MultiLineString', coordinates: edgeOf(a)}}));
    if (frame && areas.length > 1) edges.push({type: 'Feature', properties: {code: 'frame', role: 'frame'}, geometry: {type: 'MultiLineString', coordinates: outerEdge(units.map(x => x.u))}});
    map.getSource(LINES)?.setData({type: 'FeatureCollection', features: edges});
    ids = areas.map(a => a.code);
  }
  function update(next = {}) {
    if (disposed) return;
    current = {areas: [], countOf: () => 0, colorOf: () => '', unplaced: 0, selected: '', visible: true, fill: true, frame: true, chips: true, unit: '', ...next};
    const {areas, countOf, colorOf, unplaced, selected, visible, fill} = current, on = visible && areas.length > 0;
    if (on) shapes(areas, current.frame);
    for (const id of Object.values(L)) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    if (on) for (const a of areas) {
      const n = Number(countOf(a.code)) || 0, known = n > 0 || !unplaced, inside = typeof fill === 'function' ? Boolean(fill(a.code)) : Boolean(fill);
      for (const u of a.units) map.setFeatureState({source: SOURCE, id: u.code}, {fill: colorOf(a.code) || c.zero, filled: inside && known, unknown: inside && !known});
      map.setFeatureState({source: LINES, id: a.code}, {zero: inside && !n && known, selected: a.code === selected});
    }
    label(on && current.chips ? areas : []);
  }

  /* chips */

  function label(areas) {
    if (!host) return;
    const {countOf, selected, unit, unplaced} = current, wanted = current.labelled || (a => countOf(a.code) > 0 || a.code === selected);
    const verb = lang === 'en' ? 'press to open' : 'กดเพื่อเปิด';
    host.setAttribute('aria-label', areas.length ? (lang === 'en' ? 'Areas on the map' : `${levelWord(areas[0].level, areas[0].province)}บนแผนที่`) : '');
    const list = areas.filter(wanted).map(a => ({a, n: Number(countOf(a.code)) || 0})).sort((x, y) => Number(y.a.code === selected) - Number(x.a.code === selected) || y.n - x.n || (x.a.code < y.a.code ? -1 : 1))
      .map(({a, n}) => { const text = current.valueText ? current.valueText(a.code) : count(n, lang); return {a, n, text, words: current.titleOf ? current.titleOf(a) : `${areaName(a, lang)}: ${text} ${unit}`.trim()}; });
    // The same chips as before stay as they are: an update that changes nothing must not blank them for a frame.
    const sign = list.map(x => `${x.a.code}\t${x.words}\t${x.a.code === selected ? 1 : 0}${!x.n && !unplaced ? 1 : 0}`).join('\n');
    if (sign === said && chips.length === list.length) { schedule(); return; }
    said = sign;
    chips = list.map(({a, n, text, words}) => {
      const b = document.createElement('button'), name = document.createElement('span'), value = document.createElement('span');
      b.type = 'button'; b.className = `subarea-chip${a.code === selected ? ' is-selected' : ''}${!n && !unplaced ? ' is-zero' : ''}`; b.hidden = true;
      name.className = 'subarea-chip-name'; name.textContent = lang === 'en' ? areaName(a, 'en') : a.name;
      if (lang === 'en' && !a.nameEn) name.lang = 'th';
      value.className = 'subarea-chip-value'; value.textContent = text; value.setAttribute('aria-hidden', 'true');
      b.setAttribute('aria-label', `${words}, ${verb}`); b.title = words; b.setAttribute('aria-pressed', String(a.code === selected));
      b.onclick = event => onPick?.(a.code, event);
      b.onmouseenter = () => hover(a.code); b.onmouseleave = () => hover('');
      b.append(name, value);
      return {id: a.code, at: a.label, el: b, size: null};
    });
    host.replaceChildren(...chips.map(x => x.el));
    schedule();
  }
  const touch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  function layout() {
    frame = 0;
    if (disposed || !host || !chips.length) { boxes = []; return; }
    const panel = container.closest?.('.map-panel') || container, rect = container.getBoundingClientRect();
    const taken = [...panel.querySelectorAll(chrome)].filter(e => e.getClientRects().length).map(e => { const b = e.getBoundingClientRect(); return {left: b.left - rect.left - 4, right: b.right - rect.left + 4, top: b.top - rect.top - 4, bottom: b.bottom - rect.top + 4}; });
    taken.push(...(avoid?.() || []));
    const unsized = chips.filter(x => !x.size);
    if (unsized.length) { for (const x of unsized) x.el.hidden = false; for (const x of unsized) x.size = [x.el.offsetWidth, x.el.offsetHeight]; }
    const bounds = {left: 4, top: 4, right: rect.width - 4, bottom: rect.height - 4};
    const items = chips.map(x => { const p = map.project(x.at); return {id: x.id, x: p.x, y: p.y, w: x.size[0], h: x.size[1]}; }).filter(p => p.x > 0 && p.y > 0 && p.x < rect.width && p.y < rect.height);
    const placed = placeChips(items, bounds, taken, {least: touch() ? 44 : 0, max: maxChips});
    for (const x of chips) {
      const at = placed.get(x.id);
      if (x.el.hidden !== !at) x.el.hidden = !at;
      if (at) { x.el.style.left = `${Math.round(at.x)}px`; x.el.style.top = `${Math.round(at.y)}px`; }
    }
    boxes = [...placed.values()].map(p => p.box);
  }
  /** Place the chips in the next frame, and once more a moment after the last ask: a card of the page may still be settling. */
  function schedule() {
    if (disposed || !host || typeof requestAnimationFrame !== 'function') return;
    if (!frame) frame = requestAnimationFrame(layout);
    clearTimeout(late);
    late = setTimeout(() => { if (!disposed && !frame) frame = requestAnimationFrame(layout); }, 300);
  }
  const refit = () => { for (const x of chips) x.size = null; schedule(); };      // a web font arrived: sizes are read again

  /* the pointer */

  function hover(code = '') {
    if (code === hovered) return;
    if (hovered) map.setFeatureState({source: LINES, id: hovered}, {hover: false});
    hovered = code;
    if (hovered) map.setFeatureState({source: LINES, id: hovered}, {hover: true});
  }
  const codeIn = event => event.features?.[0]?.properties?.area || '';
  const press = event => { const code = codeIn(event); if (code && (!accept || accept(event) !== false)) onPick?.(code, event); };
  const move = event => { const code = codeIn(event); hover(code); if (code && onPick) map.getCanvas().style.cursor = 'pointer'; };
  const leave = () => { hover(''); map.getCanvas().style.cursor = ''; };
  map.on('click', L.hit, press); map.on('mousemove', L.hit, move); map.on('mouseleave', L.hit, leave);
  map.on('move', schedule); map.on('resize', schedule);
  if (typeof document !== 'undefined') document.fonts?.addEventListener?.('loadingdone', refit);
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
    clearTimeout(late);
    map.off('click', L.hit, press); map.off('mousemove', L.hit, move); map.off('mouseleave', L.hit, leave); map.off('move', schedule); map.off('resize', schedule);
    if (typeof document !== 'undefined') document.fonts?.removeEventListener?.('loadingdone', refit);
    watcher?.disconnect();
    host?.remove();
    try { for (const id of Object.values(L)) if (map.getLayer(id)) map.removeLayer(id); for (const id of [SOURCE, LINES]) if (map.getSource(id)) map.removeSource(id); if (map.hasImage?.(HATCH)) map.removeImage(HATCH); } catch { /* the style is already gone */ }
  }
  /** `hitTest(point)`: the area under a screen point, for a page with one click handler of its own; `boxes()`: the chips drawn last; `layout()`: place the chips again (a page whose controls moved without changing size calls it). */
  return {update, layout: schedule, dispose, boxes: () => boxes, hover,
    hitTest: point => (current.visible && current.areas.length && map.getLayer(L.hit) ? map.queryRenderedFeatures([point.x, point.y], {layers: [L.hit]})[0]?.properties?.area || '' : '')};
}
