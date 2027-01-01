/**
 * citymeter-shell · reading the market of the place on screen (“อ่านตลาด”), the same way in every demo: the answer first
 * (opportunity, obstacle, risk), then what it rests on. Data: `data/market/` of Administrative Area. Pure apart from `mount`.
 * Colour: LDS 0.9.7 tables of 41 samples, one HEX on both themes; the hour grid is neutral.
 * Part of the shared CityMETER demo shell: edit it everywhere at once (js/shell/manifest.json).
 */
import {LANG} from './i18n.js';
import {DEMOS, demoUrl} from './datasets.js';
import {decodeHomes, homesPath, peopleWithin, peopleAtPlaces, roundPeople} from './residents.js';
import {createBrief} from './brief.js';
import {createZones} from './zones.js';
import {COMING_PATH, decodeComing, comingAt, comingHtml, comingSource, comingLines, createPointer} from './coming.js';
import {numberText, compactText, unitFor, periodLabel, dateLabel, direction, directionLabel, partsOf, trendFromPack, chipsOf, isMeasured, TREND_SCHEMA} from './trend.js';

export const MARKET_SCHEMA = 'citymeter-market/1';
export const MARKET_BASE = '../administrativearea/';

/* --- vocabulary --- */

const table = text => Object.freeze(text.split(' ').map(x => `#${x}`));
/** LDS 0.9.7 (color-srgb-10), exact: a level among peers, a price tier, an age. */
export const LUT = Object.freeze({
  count: table('F4F0E7 EEEDE5 E8EBE3 E3E8E1 DDE5DF D7E3DD D1E0DB CBDDD9 C5DAD7 C0D8D6 BAD5D4 B4D2D2 AED0D0 A8CDCE A2CACC 9CC8CA 96C5C8 90C2C6 8ABFC4 83BDC2 7DBAC0 78B3BC 73ADB8 6EA7B4 69A0B0 649AAC 5F93A8 5A8DA4 5587A0 50809C 4C7A98 477494 436E90 3E688C 3A6288 355C84 315680 2D507C 294A78 254474 213E70'),
  price: table('F4F4DD EEF2DC E8EFDA E2EDD9 DCEBD8 D6E8D6 D0E6D5 C9E3D4 C3E1D2 BDDFD1 B7DCD0 B0DACE AAD7CD A4D5CC 9DD3CA 97D0C9 90CEC8 89CBC6 82C9C5 7BC6C3 74C4C2 70BFBC 6CBBB7 68B6B1 63B2AC 5FADA6 5BA9A1 57A59B 53A096 4F9C91 4B978B 479386 438F81 3F8B7C 3B8676 368271 327E6C 2E7A67 2A7562 25715D 216D58'),
  age: table('F5F0DF F1EDDE ECEBDD E8E8DC E3E5DB DFE2DA DAE0D9 D6DDD8 D2DAD7 CDD8D6 C9D5D5 C4D2D4 C0D0D3 BCCDD2 B7CAD1 B3C7D0 AEC5CF AAC2CE A6BFCD A1BDCC 9DBACB 99B6C3 95B2BB 91AEB4 8DA9AC 89A5A4 85A19D 819D95 7D998E 7A9586 76917F 728D77 6E8970 6B8468 678061 637C59 607851 5C744A 597042 556C3A 526832'),
});
export const sampleOf = (lut, p) => LUT[lut][Math.max(0, Math.min(40, Math.round((Number(p) || 0) * 0.4)))];

/** The age bands of `p`: [key, from, to (null: and over), its forecast group]. */
export const BANDS = Object.freeze([['a0_4', 0, 4, 'y0'], ['a5_9', 5, 9, 'y0'], ['a10_14', 10, 14, 'y0'], ['a15_19', 15, 19, 'y1'], ['a20_24', 20, 24, 'y1'],
  ['a25_34', 25, 34, 'y1'], ['a35_44', 35, 44, 'y1'], ['a45_59', 45, 59, 'y1'], ['a60_69', 60, 69, 'y2'], ['a70', 70, null, 'y2']]);
export const GROUPS = Object.freeze({t: ['ทุกอายุ', 'All ages'], y0: ['0–14 ปี', '0–14'], y1: ['15–59 ปี', '15–59'], y2: ['60 ปีขึ้นไป', '60 and over']});
const LEADS = {'population-age-0-14': 'y0', 'population-age-15-59': 'y1', 'population-female-15-59': 'y1', 'population-age-60-plus': 'y2'};

/** Every threshold of the answer: the author's judgement, and the method says so. */
export const LIMITS = Object.freeze({
  change: 5,        // % residents or the main ages grow or fall to the forecast
  changeTH: 1.5,    // the same for the whole country
  upper: 80,        // place 0–100 from which a price tier or a day group stands out
  lower: 20,        // place 0–100 under which residents and density are thin
  far: 0.5,         // under this part of the range's lower edge: check on site first
  stretch: 1.5,     // residents that change the answer are named up to this × today's
  brandShare: 0.5,  // one brand's share of the places, from `brandFrom` places on
  brandFrom: 4,
  least: 4,         // places here before “more than the similar areas” is an obstacle
  tier: 3,          // dear places here before a price level is an opportunity
  crowd: 100,       // people or rooms by day before a group is one
  neighbours: 2,    // usual neighbours here before “none of these yet” is a line
  weekdays: 0.8,    // share of likely demand on Monday–Friday (even week: 0.71)
  weekends: 0.4,    // share on Saturday and Sunday (even week: 0.29)
  single: 0.6,      // one place's share of a group within a distance
  pinned: 0.9,      // share of a register with a point before “none nearby” is a finding
  shown: 2,         // lines per list
});

/** Pictograms (Material Symbols Rounded, a subset); a dataset's stands under its path. */
const GLYPH = Object.fromEntries(('home:E9B2 students:F233 luggage:F235 fee:EF63 compare:E915 date:E878 up:E8E5 down:E8E3 flat:E8E4 distance:E41C people:F8D9 area:E55B condominium:EA40 hotel:EFDF housingestate:E58A industrialestate:EBB8 landexpropriation:E55B landsale:E55B office:F1D0 '
  + 'shophouserent:EA12 shophousesale:EA12 shoppingcenter:E54C apparel:EF7B bank:E2EB beautyclinic:E0A7 beautystores:EF9D camera:E412 carservice:EA56 cinematheatre:E404 company:E943 factory:EBBC fitness:EB43 furniture:EFED goldshops:E8E0 grocery:E8CC hobbystores:E7C8 luxurybrands:EAD5 '
  + 'marketfoodcourt:EA12 massagespa:EB4C nail:E764 nonbank:EF63 opticalshops:F6EE pet:E91D pharmacy:E550 playground:EA52 restaurant:E56C salonbarber:E14E sportstores:EA26 touristdestination:EF75 artsedutainment:EA36 governmentoffice:E84F hospital:E548 park:EA63 road:EF3B school:E80C temple:EAB3 transit:E570 university:EA3E').split(' ').map(x => x.split(':')));
export const iconCode = role => GLYPH[String(role).split('.')[0]] || 'F20E';

/* --- small helpers --- */

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const finite = Number.isFinite, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), sum = list => list.reduce((s, v) => s + (v || 0), 0), last = list => list[list.length - 1];
/** L(th, en) picks; .t escapes; .of reads a pack's word; .note and .sub are lines. */
const wordsIn = lang => {
  const L = (th, en) => (lang === 'en' ? en : th);
  return Object.assign(L, {t: (th, en) => esc(L(th, en)), of: (x, key = '') => (!x ? '' : typeof x === 'string' ? x : key ? L(x[`${key}Th`], x[`${key}En`]) : Array.isArray(x) ? L(x[0], x[1]) : L(x.th, x.en)) || '',
    note: (th, en) => `<p class="mk-note">${esc(L(th, en))}</p>`, sub: (th, en) => `<p class="mk-sub">${esc(L(th, en))}</p>`});
};
const nw = html => `<span class="mk-nw">${html}</span>`;
const ico = role => `<i class="mk-ico" aria-hidden="true">&#x${iconCode(role)};</i>`;
export const round3 = v => { if (!finite(v) || !v) return v; const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(v))) - 2); return Math.round(v / step) * step; };
export const signed = p => { const a = Math.abs(p), t = a >= 9.95 ? Math.round(a) : Math.round(a * 10) / 10; return `${t === 0 ? '' : p > 0 ? '+' : '−'}${t}%`; };
const whole = share => (share > 0 && share < 0.005 ? '<1%' : `${Math.round(share * 100)}%`);
const when = (v, lang) => (/^\d{4}-\d\d-\d\d/.test(v) ? dateLabel(v, lang) : /^\d{4}(-\d\d)?$/.test(v) ? periodLabel(String(v), lang) : String(v ?? ''));

/* --- names of places and peers --- */

/** 'KKN/D/4001' → {level: 'D', province: 'KKN', at}; the country is 'TH'. */
export function placeOf(at) {
  const m = /^(?:(TH)|([A-Z]{3})(?:\/([DS])\/(\d{4}|\d{6}))?)$/.exec(String(at || ''));
  return m && (m[1] ? {level: 'TH', province: '', at: 'TH'} : {level: m[3] || 'P', province: m[2], at: m[0]});
}
const NOUN = {TH: ['ประเทศ', 'ประเทศ', 'country', 'countries'], P: ['จังหวัด', 'จังหวัด', 'province', 'provinces'], D: ['อำเภอ', 'อำเภอและเขต', 'district', 'districts'], S: ['ตำบล', 'ตำบลและแขวง', 'subdistrict', 'subdistricts']};
export const areaNoun = (level, province, lang) => (lang === 'en' ? NOUN[level][2] : province === 'BKK' && level === 'D' ? 'เขต' : province === 'BKK' && level === 'S' ? 'แขวง' : NOUN[level][0]);
export const peerNoun = (level, lang) => NOUN[level][lang === 'en' ? 3 : 1];
export function areaName(at, rec, lang) {
  const p = placeOf(at);
  if (!rec || !p) return '';
  if (lang === 'en') return rec.e || rec.n || '';
  return p.level === 'TH' ? 'ประเทศไทย' : p.at === 'BKK' ? 'กรุงเทพมหานคร' : `${areaNoun(p.level, p.province, 'th')}${String(rec.n || '').replace(/^(จังหวัด|อำเภอ|เขต|ตำบล|แขวง)/, '')}`;
}

/* --- a value among its peers --- */

/** A value on a table of 41 samples → its middle rank 0–100. */
export function percentileOf(scale, v) {
  const q = scale?.q, end = q?.length - 1;
  if (!(end > 0) || !finite(v)) return null;
  if (v < q[0]) return 0;
  if (v > q[end]) return 100;
  let lo = 0, hi = end;
  while (q[lo] < v) lo++;
  while (q[hi] > v) hi--;
  return ((lo <= hi ? (lo + hi) / 2 : hi + (v - q[hi]) / (q[lo] - q[hi])) * 100) / end;
}
export const stepOf = (p, v = 1) => (v > 0 && p != null ? Math.min(5, Math.floor(p / 20) + 1) : 0);
export function standing(p, lang, scale = null, level = '') {
  const L = wordsIn(lang), n = Math.min(99, Math.round(p)), of = scale ? `${numberText(scale.n, lang)} ${peerNoun(level, lang)}${scale.n < {P: 77, D: 928, S: 7436}[level] * 0.9 ? L('ที่มีข้อมูล', ' with data') : ''}` : '';
  const w = p >= 99.95 ? L('มากที่สุด', 'the most') : p < 0.5 ? L('น้อยที่สุด', 'the fewest') : p >= 45 && p <= 55 ? L('ราวกลาง', 'about the middle') : p > 50 ? L(`มากกว่า ${n}%`, `more than ${n}%`) : L(`มากกว่าเพียง ${n}%`, `more than just ${n}%`);
  return !of ? w : L(`${w}${/%$/.test(w) ? ' ของ' : 'ใน'} ${of}`, `${w} of ${of}`);
}
const scaleOf = (index, level, field) => index?.scale?.[level]?.[field] ?? null;
/** A record by name, once: counts follow `index.order`, ranges `index.ranged`, by threes. */
export function openRecord(rec, index, level) {
  if (!rec || rec.open) return rec;
  const named = (list, order, read) => (Array.isArray(list) ? Object.fromEntries((order || []).map((id, i) => [id, read(list, i)])) : list || {});
  const x = named(rec.x, index.ranged?.[level], (l, i) => l.slice(3 * i, 3 * i + 3));
  return Object.assign(rec, {open: true, c: named(rec.c, index.order?.[level === 'S' ? 'S' : 'D'], (l, i) => l[i] ?? null), x: Object.fromEntries(Object.entries(x).filter(([, r]) => r.length === 3 && r.every(finite))),
    d: rec.d || {}, w: rec.w || {}, pt: rec.pt && {y: index.people?.past?.y, ...rec.pt}});
}
export const countOf = (rec, id) => { const v = rec?.c?.[id]; return finite(v) ? v : null; };
const FIELD = {pop: r => r.p?.[0], density: r => (r.k > 0 && r.p ? r.p[0] / r.k : null), students: r => r.d.st, university: r => r.d.un, workers: r => r.d.fw, rooms: r => r.d.rm, beds: r => r.d.bd, work: r => (countOf(r, 'office') || 0) + (countOf(r, 'governmentoffice.office') || 0)};
export const fieldValue = (rec, field) => (field.startsWith('c:') ? countOf(rec, field.slice(2)) : FIELD[field]?.(rec) ?? null);

/* --- who is here --- */

/** Groups, each in its own unit and never added: [table, pictogram, dataset]. */
const GROUP = {pop: ['pop', 'home', 'population'], st: ['students', 'students', 'school'], un: ['university', 'university', 'university'], fw: ['workers', 'factory', 'factory'], of: ['c:office', 'office', 'office'], tr: ['', 'transit', 'transit'], vi: ['', 'luggage', 'administrativearea'],
  rm: ['rooms', 'hotel', 'hotel'], tp: ['c:touristdestination', 'touristdestination', 'touristdestination'], op: ['', 'hospital', 'hospital'], sc: ['c:shoppingcenter', 'shoppingcenter', 'shoppingcenter'], mk: ['c:marketfoodcourt', 'marketfoodcourt', 'marketfoodcourt']};
const PEOPLE = ['st', 'un', 'fw'], TILES = [['res', 'home', 'คนอยู่', 'Living here', ['pop']], ['day', 'students', 'คนมาเรียนและทำงาน', 'Come to study and work', ['st', 'un', 'fw', 'of', 'tr']], ['vis', 'luggage', 'ผู้มาเยือน', 'Visitors', ['vi', 'rm', 'tp', 'op']], ['ctr', 'shoppingcenter', 'ศูนย์และตลาด', 'Centres and markets', ['sc', 'mk']]];
const valueOf = (rec, id) => (id === 'pop' ? rec.p?.[0] : rec.d[id] ?? (GROUP[id][0].startsWith('c:') ? countOf(rec, GROUP[id][0].slice(2)) : null)) ?? null;
export function readGroup(id, rec, index, level) {
  const v = valueOf(rec, id), scale = GROUP[id][0] ? scaleOf(index, level, GROUP[id][0]) : null;
  return {id, v, scale, p: v > 0 ? percentileOf(scale, v) : null};
}
export function peopleTiles(rec, index, level, cfg) {
  return TILES.map(([key, icon, th, en, ids]) => {
    const here = ids.map(id => readGroup(id, rec, index, level)).filter(g => g.v > 0), first = (cfg?.core?.day || []).map(id => here.find(g => g.id === id)).find(Boolean) || here.filter(g => PEOPLE.includes(g.id)).sort((a, b) => b.v - a.v)[0] || here[0];
    return {key, icon, th, en, here: first ? [first, ...here.filter(g => g !== first).sort((a, b) => (b.p ?? -1) - (a.p ?? -1))] : []};
  });
}
export function agesOf(rec, cfg) {
  const want = cfg?.core?.ages || [], all = BANDS.map(([key, from, to, group], i) => ({key, from, to, group, v: rec?.p?.[i + 1] ?? null, core: want.includes(key)})), total = sum(all.map(b => b.v));
  if (!(total > 0)) return null;
  const core = all.filter(b => b.core), v = sum(core.map(b => b.v)), runs = [];
  for (const b of core) { if (last(runs)?.to === b.from - 1) last(runs).to = b.to; else runs.push({from: b.from, to: b.to}); }
  return {total, bands: all.map(b => ({...b, share: (b.v || 0) / total})), core: core.length && core.length < BANDS.length ? {v, share: v / total, runs} : null, women: want.includes('f15_59') ? rec.p[11] ?? null : null};
}
export function leadGroup(cfg, ages) {
  const named = (cfg?.trends || []).map(id => LEADS[id]).find(Boolean);
  return named || (ages?.core && ['y0', 'y1', 'y2'].find(g => sum(ages.bands.filter(b => b.core && b.group === g).map(b => b.v)) >= 0.6 * ages.core.v)) || 't';
}
export const agesText = (runs, lang) => { const L = wordsIn(lang); return runs.map(r => (r.to == null ? L(`${r.from} ปีขึ้นไป`, `${r.from} and over`) : `${r.from}–${r.to}${L(' ปี', '')}`)).join(L(' และ ', ' and ')); };
/** A group's measured years; `t` is everyone with an age in the register, as the forecast counts. */
export function pastOf(rec, group) {
  const pt = rec?.pt, parts = ['y0', 'y1', 'y2'], at = i => (group === 't' ? (parts.every(g => finite(pt[g]?.[i])) ? sum(parts.map(g => pt[g][i])) : null) : pt[group]?.[i]);
  return (pt?.y || []).map((y, i) => [y, at(i)]).filter(x => finite(x[1]));
}
export function aheadOf(rec, group) {
  const [from, base] = last(pastOf(rec, group)) || [], f = rec?.pf?.[group], [low, value, high] = Array.isArray(f) ? f : [null, f, null];
  return finite(value) && base > 0 ? {group, from, base, year: rec.pf.y, value, low, high, pct: (value / base - 1) * 100} : null;
}

/* --- purchasing power --- */

const PRICE = {co: {d: 'condominium', scale: 'condo_upper', mid: 'cm', short: 'คอนโด', word: ['ราคาประเมิน', 'appraised ']}, re: {d: 'restaurant', scale: 'rest_upper', cut: 300}, ht: {d: 'hotel', scale: 'hotel_upper', mid: 'hm', short: 'ที่พัก'}, he: {d: 'housingestate'},
  ps: {d: 'school', scale: 'private_share', of: w => w.ps && [w.ps[2] - w.ps[0] - w.ps[1], w.ps[0], w.ps[1]], names: [['รัฐ', 'เอกชน', 'นานาชาติ'], ['Public', 'Private', 'International']], upper: 1, share: true, least: 300, hero: ['อยู่โรงเรียนเอกชนหรือนานาชาติ', 'at private or international schools']},
  sm: {d: 'grocery', scale: 'supermarket_upper', of: w => w.sm && [w.sm[1], w.sm[0]], names: [['ทั่วไป', 'ระดับบน'], ['Other', 'Upmarket']], upper: 1, hero: ['ของซูเปอร์มาร์เก็ตระดับบน', 'of upmarket supermarkets']}, lx: {d: 'luxurybrands', scale: 'luxury', one: true, hero: ['ของแบรนด์หรู', 'of luxury brands']},
  or: {d: 'office', scale: 'office_rent', one: true, quiet: true, hero: ['ค่ากลางของค่าเช่าที่ประกาศ', 'middle asking rent']}};
export function priceSignals(rec, index, level, cfg, lang) {
  const w = rec.w, L = wordsIn(lang), core = cfg?.core?.price || [], shown = [], missing = [], rank = k => (core.includes(k) ? core.indexOf(k) : 99);
  for (const [key, s] of Object.entries(PRICE)) {
    // homes by tier once the Condominium page counts them, else the condominiums themselves
    const real = key === 'co' && !index.price?.co?.ready ? 'cr' : key, set = index.price?.[real] || {}, list = s.one ? (w[key] > 0 && set.unitTh ? [w[key]] : null) : s.of ? s.of(w) : w[real], n = sum(list || []), name = L.of(set);
    if (!(n > 0)) { if (!s.one && name) missing.push(name); continue; }
    const from = s.one ? 0 : set.upper ?? s.upper, words = s.names ? L(...s.names) : L(set.tiersTh, set.tiersEn) || [], upper = sum(list.slice(from)), v = w[s.mid]?.[0] ?? w[s.mid], per = L.of(set, 'per'), cut = `${numberText(s.cut || set.cuts?.[from - 1], lang)} ${per}`, scale = scaleOf(index, level, s.scale), tiers = s.one ? null : list.map((x, i) => ({word: words[i], n: x, upper: i >= from}));
    shown.push({key, d: s.d, name, per, what: L.of(set, 'what'), asOf: set.asOf, covers: level === 'TH' && set.covers?.provinces.length, unit: x => L(set.unitTh, unitFor(x, set.unitEn, 'en')), tiers, n, upper, share: s.share, own: Boolean(s.hero), core: core.includes(key), quiet: s.quiet, scale,
      hero: s.hero ? L(...s.hero) : s.cut ? L(`ราคาเกิน ${cut}`, `over ${cut}`) : L(`${s.word?.[0] || 'ราคา'} ${cut} ขึ้นไป`, `${s.word?.[1] || ''}at ${cut} or more`), p: upper > 0 && n >= (s.least || 0) ? percentileOf(scale, s.share ? (100 * upper) / n : upper) : null, mid: finite(v) ? [v, L.of(index.price?.[s.mid], 'unit')] : null});
  }
  return {shown: shown.sort((a, b) => rank(a.key) - rank(b.key) || (b.p ?? -1) - (a.p ?? -1)), missing};
}
/** The official survey: a province's income, its region's income classes. Never a district's own. */
export function householdOf(rec, index) {
  const w = rec?.w || {}, P = index?.price || {}, ic = P.ic || {};
  return finite(w.in) ? {income: w.in, year: P.in?.asOf, classes: Array.isArray(w.ic) && ic.to ? w.ic : null, to: ic.to, tiers: [ic.tiersTh, ic.tiersEn], region: ic.regions?.[w.rg], classYear: ic.asOf} : null;
}
/** Modelled spending of the registered residents at the named region's average. Never sales. */
export function spendOf(rec, province, index, cfg) {
  const S = index?.spending, x = S?.categories?.[(cfg?.spend || [])[0]], w = province?.w, rg = x?.baht?.[w?.rg] > 0 ? w.rg : 'TH', baht = x?.baht?.[rg];
  return baht > 0 && w?.hs > 0 && rec?.p?.[0] > 0 ? {million: ((rec.p[0] / w.hs) * baht) / 1e6, baht, region: (S.regions || index.price?.ic?.regions)?.[rg], year: S.asOf, th: x.th, en: x.en} : null;
}

/* --- competition and support --- */

const comparable = cfg => cfg?.grade === 'A' || cfg?.grade === 'B';
/** None, or far too few, is a finding only where the register is complete and the page's other rows (`own.also`) hold none. */
export const proven = (cfg, own) => cfg?.grade === 'A' && own?.also === 0;
/** The count against the 20 areas most alike: lo–hi is their middle half, in whole numbers. */
export function rivalsOf(rec, index, level, id, own, apart = false) {
  const cfg = index?.datasets?.[id] || {}, fair = comparable(cfg) && !apart, counted = countOf(rec, id), n = counted, placed = level === 'TH' || !cfg.count?.compare || cfg.count.compare.includes(level), [lo, mid, hi] = ((fair && placed && counted != null && rec.x?.[id]) || []).map(Math.round);
  const pop = rec?.p?.[0], per10k = n > 0 && pop > 0 && !apart && cfg.count?.rate !== false ? (n * 1e4) / pop : null, scale = scaleOf(index, level, `c10k:${id}`), side = lo == null ? null : counted < lo ? 'under' : counted > hi ? 'over' : 'in';
  return {n: placed || n > 0 ? n : null, placed, atLeast: cfg.grade === 'C' || !placed, out: rec?.c?.[id] === null, fit: fair && placed, apart, lo, mid, hi, side, far: side === 'under' && counted < lo * LIMITS.far, per10k, scale, p10k: per10k == null || !fair || !placed ? null : percentileOf(scale, per10k)};
}
export function brandsOf(own, n) {
  const list = (own?.brands || []).map(([name, v]) => ({name: String(name || '').trim(), n: v})).filter(b => b.name && b.n > 0).sort((a, b) => b.n - a.n), total = Math.max(n || 0, sum(list.map(b => b.n))), top = list.slice(0, 4);
  return list.length ? {top: top.map(b => ({...b, share: b.n / total})), others: list.length - top.length, rest: total - sum(top.map(b => b.n)), total} : null;
}
const setName = (index, id, L) => { const [d, k] = id.split('.'), x = index.datasets?.[d]; return L.of(k ? x?.kinds?.[k] : x) || (d === 'resident' ? L('คนที่อาศัยอยู่ในอาคาร', 'Residents by building') : undefined); };
export const nearOf = (rec, index, level, cfg) => (cfg?.near || []).filter(x => !x.mall && setName(index, x.id, wordsIn('en'))).slice(0, 8).map(x => {
  const n = countOf(rec, x.id), p = n > 0 ? percentileOf(scaleOf(index, level, `c:${x.id}`), n) : null;
  return {...x, n, state: n == null ? 'unknown' : !n ? 'none' : p != null && p < LIMITS.lower ? 'few' : 'here'};
});
const LOAD = {school: [r => r.d.st, r => countOf(r, 'school'), 'นักเรียนต่อโรงเรียน 1 แห่ง', 'Students per school'], hospital: [r => r.p?.[0], r => r.d.bd, 'คนอยู่ต่อเตียงโรงพยาบาล 1 เตียง', 'Residents per hospital bed']};
export function loadOf(recs, id, cfg, lang) {
  const [top, bottom, th, en] = LOAD[id] || [r => r.p?.[0], r => countOf(r, id), `คนอยู่ต่อ${cfg.th} 1 ${cfg.unitTh || 'แห่ง'}`, `Residents per ${unitFor(1, cfg.unitEn || 'places', 'en')}`];
  return {label: [th, en], rows: recs.map(x => { const a = top(x.rec), b = bottom(x.rec); return {...x, v: a > 0 && b > 0 ? a / b : null}; }).filter(x => x.v != null)};
}

/* --- the week --- */

const WEEK = [0, 1, 2, 3, 4, 5, 6], MIDDLE = [0.25, 0.25, 0.45, 0.65, 0.83, 0.97], hh = h => `${String(h).padStart(2, '0')}:00`;
/** The 7 × 24 grid: the base pattern plus each rule at the strength of its signal here. */
export function weekOf(rec, index, level) {
  const H = index?.hours, on = [];
  if (!H?.base) return null;
  const raw = WEEK.flatMap(d => H.base[d > 4 ? 'weekend' : 'weekday']), strength = sig => {
    const {count, field} = H.groups?.[sig] || {}, v = count ? countOf(rec, count) : fieldValue(rec, field || ''), {from, span} = H.strength.level;
    return level === 'TH' || !(v > 0) ? 0 : count ? last(H.strength.count.filter(([n]) => v >= n))?.[1] || 0 : clamp(((percentileOf(scaleOf(index, level, field), v) ?? from) - from) / span, 0, 1);
  };
  for (const rule of H.rules) {
    const st = Math.round((rule.sig ? strength(rule.sig) : 1) * 100) / 100;
    if (!(st > 0)) continue;
    on.push([rule, st]);
    for (const p of rule.parts) for (const d of p.days) for (let h = p.from; h < p.to; h++) raw[d * 24 + h] += st * p.d;
  }
  const top = Math.max(H.floor, ...raw), share = raw.map(v => Math.max(H.floor, v) / top);
  return {share, digits: share.map(v => 1 + H.cuts.filter(c => v >= c).length).join(''), rules: on};
}
export const weekOfDigits = digits => (/^[0-5]{168}$/.test(digits || '') ? {share: [...digits].map(c => MIDDLE[c]), digits: digits.replace(/0/g, '1'), rules: []} : null);
/** The best hours for a kind of place: the area's week × when people use it; three runs at most. */
export function bestHours(week, hours) {
  const out = [];
  for (const [days, use] of [[WEEK.slice(0, 5), hours?.weekday], [WEEK.slice(5), hours?.weekend]]) {
    if (!week || !use) continue;
    const v = use.map((u, h) => (u / 4) * sum(days.map(d => week.share[d * 24 + h])) / days.length), top = Math.max(...v);
    for (let h = 0, start = -1; h <= 24; h++) {
      const good = h < 24 && top > 0 && v[h] >= top * 0.88;
      if (good && start < 0) start = h;
      if (!good && start >= 0) { out.push({days, from: start, to: h, score: Math.max(...v.slice(start, h))}); start = -1; }
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 3);
}
export const aroundIn = (week, run) => week.rules.filter(([rule]) => rule.sig).map(([rule, st]) => [rule, st * Math.max(0, ...rule.parts.filter(p => p.days.some(d => run.days.includes(d))).map(p => (p.d * Math.max(0, Math.min(p.to, run.to) - Math.max(p.from, run.from))) / (run.to - run.from)))])
  .filter(x => x[1] > 0.02).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
export function weekdayShare(week, hours) {
  const v = week && hours ? week.share.map((s, i) => s * (i >= 120 ? hours.weekend : hours.weekday)[i % 24]) : [], all = sum(v);
  return all > 0 ? sum(v.slice(0, 120)) / all : null;
}
export const daysText = (days, H, lang, long = false) => [...new Set([days[0], last(days)])].map(d => H.days[d][(long ? 2 : 0) + (lang === 'en' ? 1 : 0)]).join('–');
export const hoursText = (r, lang) => `${hh(r.from)}–${hh(r.to)}${lang === 'en' ? '' : ' น.'}`;

/* --- opportunity, obstacle, risk --- */

/** A province's series in plain words (a flow by its first part), and what it means to a business. */
const PLAIN = {'births-deaths': ['เด็กเกิดใหม่', 'Births'], companies: ['นิติบุคคลจดทะเบียนใหม่', 'New companies'], moves: ['คนย้ายเข้า', 'New arrivals']};
const MEANS = {births: ['ลูกค้าเด็กเล็กรุ่นต่อไป', 'the next small children'], companies: ['กิจการใหม่ที่อาจเป็นลูกค้า', 'new businesses to serve'], visitors: ['ลูกค้าจากนอกพื้นที่', 'customers from outside'], vehicles: ['คนที่พร้อมซื้อของชิ้นใหญ่', 'people ready for a big purchase'], employment: ['คนมีรายได้ประจำ', 'people with a wage'],
  moves: ['ลูกค้าหน้าใหม่', 'new customers'], electricity: ['บ้านและกิจการที่ใช้งานอยู่', 'homes and businesses in use'], local: ['งบที่ท้องถิ่นใช้ได้', 'local budgets'], condo: ['ห้องใหม่ที่จะมีคนอยู่', 'new homes to fill'], health: ['คนที่ดูแลคนไข้และสั่งยา', 'who treat and prescribe']};
export function trendRows(docs, at, lang) {
  const L = wordsIn(lang);
  return docs.flatMap(doc => {
    if (doc?.schema !== TREND_SCHEMA || !(doc.areas?.[at] || []).some(p => isMeasured(p[2]))) return [];
    const part = partsOf(doc)?.[0]?.id, {id, th, en} = doc.measure, name = L(...(PLAIN[id] || [th.replace(/ \(.*| รย\..*|ทุกประเภทตาม.*|รายปี$| ในจังหวัด$/, ''), en.replace(/ \(.*|, types? .*| by year$| in the province$/, '')])), chip = chipsOf(doc, at, {part}).includes('5y') ? '5y' : 'all';
    return [{id, doc, at, chip, name: name + (at === 'TH' ? '' : L('ทั้งจังหวัด', ' in the province')), means: L.of(MEANS[id.split('-')[0]]), d: direction(doc, at, {chip, part})}];
  });
}
const changeAt = level => (level === 'TH' ? LIMITS.changeTH : LIMITS.change);
const spanText = (d, L) => (d.grain === 'month' ? L('(12 เดือนล่าสุดเทียบ 12 เดือนก่อน)', '(latest 12 months against the 12 before)') : L(`(ปี ${when(d.latest.end, 'th')} เทียบปี ${when(d.base.start, 'th')})`, `(${d.latest.end} against ${d.base.start})`));
const whoOf = (g, L) => (g === 't' ? L('คนอยู่', 'residents') : L(`คนอายุ ${GROUPS[g][0]}`, `people aged ${GROUPS[g][1]}`));
const groupWord = (g, {index, L}) => { const d = index.day?.[g.id], name = d ? '' : setName(index, GROUP[g.id]?.[2] || '', L); return g.id === 'pop' ? L('คน', 'people') : d ? L(d.th, unitFor(g.v, d.en.toLowerCase(), 'en')) : L(name, name.toLowerCase()); };
/** The three lists: `pre` stands before the number, `lead` is the number, `line` the rest. */
const verdict = () => {
  const lists = {opportunity: [], obstacle: [], risk: []};
  return {say: (kind, id, to, strength, lead, line, pre = '') => lists[kind].push({id, to, strength, pre, lead, line}),
    done: flip => ({...Object.fromEntries(Object.entries(lists).map(([k, l]) => [k, l.sort((a, b) => b.strength - a.strength).slice(0, LIMITS.shown)])), flip})};
};
function sharedLines(v, {rec, level, L, lang, group, cfg, num, unit}, count, where = '') {
  for (const g of new Set([group, 't'])) {
    const a = aheadOf(rec, g), up = a?.pct > 0;
    if (!a || Math.abs(a.pct) < changeAt(level) || (up && g !== group)) continue;
    const to = num(round3(a.value)), y = when(a.year, lang);
    v.say(up ? 'opportunity' : 'risk', `ahead-${g}`, 'change', Math.abs(a.pct) / 25 + (g === group ? 0.2 : 0), signed(a.pct), L(`${up ? 'เป็น' : 'เหลือ'}ราว ${to} คนในปี ${y} (ประมาณการ)`, `to about ${to} by ${y} (projected)`), whoOf(g, L) + where);
  }
  if (cfg.grade === 'C' && count > 0) v.say('risk', 'register', 'rivals', 0.25, `${L('อย่างน้อย', 'At least')} ${num(count)} ${unit(count)}`, L('ทะเบียนยังเก็บเพิ่มอยู่ ของจริงอาจมีมากกว่านี้', 'the register is still growing, there may be more'));
}
const bandText = (r, num) => (r.lo === r.hi ? num(r.hi) : `${num(r.lo)}–${num(r.hi)}`);
/** What would change the answer: the nearest edge of the range of the dataset's own count and the residents that would put it there; else the main ages turning. */
export function flipOf({rivals: r, rec, level, group, cfg, L, num, unit, own, name}) {
  const k = v => `${num(v)} ${unit(v)}`, a = aheadOf(rec, group), f = r.n / (r.side === 'over' ? r.hi : r.lo), pop = rec.p?.[0], people = pop > 0 && f < LIMITS.stretch && f > 1 / LIMITS.stretch ? num(round3(pop * f)) : '', more = r.hi + 1 - r.n, less = r.n + 1 - r.lo;
  if (r.side && r.hi > 0 && (cfg.mode === 'market' || r.side === 'under')) {
    if (r.far && !proven(cfg, own)) return L(`พบ${name}จริงตั้งแต่ ${k(r.lo)}ขึ้นไป`, `${k(r.lo)} or more are found on site`);
    if (r.side === 'over') return cfg.lasting ? people && L(`คนอยู่เพิ่มถึงราว ${people} คน`, `residents reach about ${people}`) : r.n - r.hi > r.n / 3 ? '' : L(`${name}ลดลงราว ${k(r.n - r.hi)}${people && ` หรือคนอยู่เพิ่มถึงราว ${people} คน`}`, `there are about ${num(r.n - r.hi)} fewer ${unit(r.n - r.hi)}${people && `, or residents reach about ${people}`}`);
    if (r.side === 'under') return L(`มี${name}เพิ่มราว ${k(r.lo - r.n)}${people && ` หรือคนอยู่ลดเหลือราว ${people} คน`}`, `there are about ${num(r.lo - r.n)} more ${unit(r.lo - r.n)}${people && `, or residents fall to about ${people}`}`);
    return more <= less || !r.lo || cfg.lasting ? L(`มี${name}เพิ่มราว ${k(more)} จนเกิน ${k(r.hi)}`, `there are about ${num(more)} more ${unit(more)}, past ${num(r.hi)}`) : L(`${name}ลดลงราว ${k(less)} จนต่ำกว่า ${k(r.lo)}`, `there are about ${num(less)} fewer ${unit(less)}, under ${num(r.lo)}`);
  }
  return !a || Math.abs(a.pct) < changeAt(level) ? '' : L(`${whoOf(group, L)}${a.pct < 0 ? 'กลับมาเพิ่มขึ้น' : 'เริ่มลดลง'} (ตอนนี้ประมาณการ ${signed(a.pct)} ถึงปี ${when(a.year, 'th')})`, `${whoOf(group, L)} start to ${a.pct < 0 ? 'grow' : 'fall'} (now projected ${signed(a.pct)} to ${a.year})`);
}
export function verdictOf(m) {
  const {rec, index, level, cfg, L, lang, prices, rivals: r, near, tiles, week, trends, noun, many, name, num, unit, brands, own} = m, X = LIMITS, v = verdict(), of = x => standing(x.p, lang, x.scale, level), sure = proven(cfg, own), here = near.filter(x => x.state === 'here'), core = cfg.core || {};
  if (cfg.mode !== 'base' && r.n != null) {
    const lead = `${num(r.n)} ${unit(r.n)}`, band = r.side && `${bandText(r, num)} ${unit(r.hi)}`, peers = (th, en) => L(`${th}${noun}ที่คล้ายกันที่สุด ${m.alike} แห่ง ซึ่งส่วนใหญ่มี ${band}`, `${en} the ${m.alike} most similar ${many}, most with ${band}`);
    if (r.side === 'over' && r.n >= X.least && cfg.mode === 'market') v.say('obstacle', 'count', 'rivals', (r.n - r.hi) / Math.max(1, r.hi) + 0.3, lead, peers('มากกว่า', 'more than'));
    if (r.side === 'under' && (!r.far || sure)) v.say('opportunity', 'count', 'rivals', (r.lo - r.n) / r.lo + 0.3, lead, peers('น้อยกว่า', 'fewer than'));
    else if (r.far || (!r.n && !sure && r.side !== 'in' && cfg.grade !== 'C' && !(cfg.grade === 'A' && cfg.mode === 'service'))) v.say('risk', 'check', 'rivals', r.side === 'in' ? 0.2 : 0.5, lead, L(`${r.n ? `น้อยกว่า${noun}ที่คล้ายกันมาก` : `ยังไม่พบในทะเบียน${own?.also > 0 ? ` แต่มีอีก ${num(own.also)} รายการที่ยังไม่นับ` : ''}`} ตรวจของจริงก่อน${band ? ` (${noun}ที่คล้ายกันส่วนใหญ่มี ${band})` : ''}`,
      `${r.n ? `far fewer than similar ${many}` : `in the register${own?.also > 0 ? `, and ${num(own.also)} more records are not counted` : ''}`}: check on site first${band ? ` (similar ${many} mostly have ${band})` : ''}`));
    if (!r.n && sure && here.length >= X.neighbours) v.say('opportunity', 'near', 'rivals', 0.4 + here.length / 20, L(`${here.length} จาก ${near.length} อย่าง`, `${here.length} of ${near.length}`), L(`ที่มักอยู่ใกล้${name}มีที่นี่แล้ว แต่ยังไม่มี${name}`, `kinds of place that usually stand near are here, but no ${name} yet`));
  }
  sharedLines(v, m, r.n);
  // prices and day groups: the ones this dataset lives on; any, while its settings name none
  for (const x of prices.shown) if (!x.quiet && x.p >= X.upper && (x.core || !core.price || cfg.mode === 'base')) x.upper >= X.tier && !(x.d === m.id && PRICE[x.key].one) && v.say('opportunity', `price-${x.key}`, 'price', (x.p - X.upper) / 40 + (x.core ? 0.35 : 0), `${num(x.upper)} ${x.unit(x.upper)}`, `${x.hero}${L(' ', ', ')}${of(x)}`, x.own ? '' : L(PRICE[x.key].short || setName(index, x.d, L), ''));
  for (const g of tiles.flatMap(t => t.here)) if (g.p >= X.upper && g.v >= X.crowd && [...PEOPLE, 'rm'].includes(g.id) && (cfg.mode === 'base' || (core.day?.includes(g.id) ?? true))) v.say('opportunity', `day-${g.id}`, 'who', (g.p - X.upper) / 40 + 0.3, `${num(g.v)} ${groupWord(g, m)}`, of(g));
  const pop = readGroup('pop', rec, index, level), dens = fieldValue(rec, 'density'), dp = percentileOf(scaleOf(index, level, 'density'), dens);
  if (pop.p != null && dp != null && pop.p < X.lower && dp < X.lower) v.say('obstacle', 'thin', 'who', (X.lower - pop.p) / X.lower + 0.2, `${num(pop.v)} ${L('คน', 'people')}`, L(`อยู่ที่นี่ ${of(pop)} และอยู่ห่างกัน ${num(dens)} คนต่อ ตร.กม.`, `live here, ${of(pop)}, ${num(dens)} to a km²`));
  const b = brands?.top[0], all = brands?.total;
  if (all >= X.brandFrom && b.share >= X.brandShare) v.say('obstacle', 'brand', 'rivals', b.share, whole(b.share), L(`เป็นแบรนด์เดียวคือ ${b.name} (${num(b.n)} จาก ${num(all)} ${unit(all)})`, `are one brand, ${b.name} (${num(b.n)} of ${num(all)})`));
  const wd = cfg.mode === 'market' ? weekdayShare(week, cfg.hours) : null, days = wd >= X.weekdays && wd < 0.995 ? [wd, 'วันจันทร์–ศุกร์ วันหยุด', 'Monday–Friday, so weekends'] : wd != null && 1 - wd >= X.weekends ? [1 - wd, 'วันเสาร์–อาทิตย์ วันธรรมดา', 'Saturday and Sunday, so weekdays'] : null;
  if (days) v.say('obstacle', 'week', 'week', Math.abs(wd - 0.71) * 3, whole(days[0]), L(`ของช่วงที่น่าจะขายได้อยู่ใน${days[1]}จึงน่าจะเงียบ (สมมติฐาน)`, `of the likely demand falls on ${days[2]} look quiet (hypothesis)`));
  if (rec.d.un >= 2 * Math.max(rec.d.st || 0, rec.d.fw || 0, 1000) && countOf(rec, 'university') === 1) v.say('risk', 'single', 'who', 0.6, `${num(rec.d.un)} ${L('นักศึกษา', 'students')}`, L('ของมหาวิทยาลัยแห่งเดียว เป็นกลุ่มใหญ่สุดตอนกลางวัน ที่นี่จึงขึ้นกับที่นั่น', 'of one university are the largest group by day: this place depends on it'));
  for (const t of trends) if (t.d.state === 'down' && finite(t.d.pct)) v.say('risk', `trend-${t.id}`, 'change', -t.d.pct / 40, signed(t.d.pct), spanText(t.d, L), t.name);
  return v.done(flipOf(m));
}

/* --- marks and lines shared by the blocks --- */

const meter = p => { const s = stepOf(p); return `<span class="mk-meter" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => `<i${i <= s ? ` class="on" style="background:${sampleOf('count', p)}"` : ''}></i>`).join('')}</span>`; };
const level5 = (p, words) => (p == null ? '' : `<span class="mk-lv">${meter(p)}<span>${esc(words)}</span></span>`);
const hero = (n, rest) => `<p class="mk-hero"><b>${esc(n)}</b> ${rest}</p>`;
const linkTo = (id, at, lang, more = '') => {
  const d = DEMOS.find(x => x.path === id.split('.')[0]), q = d && [at && at !== 'TH' && d.at ? `at=${at}` : '', more, lang === 'en' && d.en ? 'lang=en' : ''].filter(Boolean).join('&');
  return d ? `${demoUrl(d)}${q ? `?${q}` : ''}` : '';
};
/** The blocks: pictogram, title, word of the jump row. A service asks “พอไหม”. */
const PART = {who: ['people', 'ใครอยู่ที่นี่', 'Who is here', 'ใครอยู่', 'People'], price: ['fee', 'กำลังซื้อ', 'Purchasing power', 'กำลังซื้อ', 'Prices'], rivals: ['compare', 'แข่งขันและเกื้อกูล', 'Competition and support', 'แข่งขัน', 'Rivals'], enough: ['compare', 'พอไหม', 'Is there enough?', 'พอไหม', 'Enough?'],
  around: ['distance', 'รอบจุดนี้', 'Around this point', 'รอบจุด', 'Around'], inside: ['condominium', 'ในอาคารนี้', 'In this building', 'ในอาคาร', 'Inside'], week: ['date', 'ช่วงไหนน่าจะคึก', 'When it is likely busy', 'ช่วงคึก', 'Hours'], change: ['up', 'จากอดีตถึงอนาคต', 'From the past ahead', 'อนาคต', 'Ahead'], ahead: ['road', 'สิ่งที่จะเปิด ขยาย หรือปิด', 'What opens, grows or closes', 'โครงการ', 'Plans']};
const partOf = (key, cfg) => PART[key === 'rivals' && cfg?.mode === 'service' ? 'enough' : key];
/** What a dataset is, before its packs are read, so that no word at the top of a page changes when they come (their own `mode`; a test of Administrative Area holds the two together). One without a row is a market whose places are no shops. */
export const KINDS = Object.freeze({service: 'artsedutainment governmentoffice hospital park school temple transit university', base: 'administrativearea commercialdistrict landexpropriation population road',
  shop: 'apparel beautystores camera carservice furniture goldshops grocery hobbystores luxurybrands massagespa nail opticalshops pet pharmacy restaurant salonbarber sportstores'});
export const AHEAD = 2030;   // the year the packs' projection ends in, held by the same test
const kindOf = id => Object.keys(KINDS).find(k => ` ${KINDS[k]} `.includes(` ${id} `)) || 'market';
const block = ({L, cfg}, key, tag, body, src, title = '') => { const [icon, th, en] = partOf(key, cfg); return `<section class="mk-block" id="mk-${key}" data-block="${key}" aria-labelledby="mk-${key}-h"><h4 class="mk-h" id="mk-${key}-h" tabindex="-1">${ico(icon)}<span>${esc(title || L(th, en))}</span>${tag ? `<span class="mk-badge">${esc(tag)}</span>` : ''}</h4>${body}<p class="mk-src">${esc(src)}</p></section>`; };
const source = ({index, L, lang, boundary}, ids, first = '') => { const names = [...new Set(ids)].map(id => setName(index, id, L)).filter(Boolean), rest = names.length - 4; return [first, names.length ? `${names.slice(0, 4).join(', ')}${rest > 0 ? L(` และอีก ${rest} ชุด`, ` and ${rest} more`) : ''} ${L('ใน CityMETER รวมชุดเมื่อ', 'in CityMETER, put together on')} ${when(index.builtOn, lang)} ${L('(วันที่ของแต่ละชุดอยู่ท้ายส่วนนี้)', '(each set’s own date is at the end)')}` : '', boundary].filter(Boolean).join(' · '); };
const rowsHtml = (cls, rows) => `<ul class="mk-rows${cls}">${rows.map(([label, share, n, more = '', main]) => `<li${main ? ' class="is-main"' : ''}><span>${label}</span><i aria-hidden="true">${share == null ? '' : `<u style="width:${Math.max(2, Math.round(share * 100))}%"></u>`}</i><b>${esc(n)}</b>${more ? `<small>${esc(more)}</small>` : ''}</li>`).join('')}</ul>`;
const switchHtml = (label, kind, list, on) => `<div class="mk-switch" role="group" aria-label="${esc(label)}">${list.map(([v, t]) => `<button type="button" data-mk="${kind}" data-value="${v}" aria-pressed="${v === on}">${esc(t)}</button>`).join('')}</div>`;
const ANSWER = ['', 'โอกาส · อุปสรรค · ความเสี่ยง', 'Opportunity · obstacle · risk'], LISTS = [['opportunity', 'โอกาส', 'Opportunity'], ['obstacle', 'อุปสรรค', 'Obstacle'], ['risk', 'ความเสี่ยง', 'Risk']];
const lineHtml = (x, before = '') => `<button type="button" class="mk-line-to" data-mk="go" data-value="${x.to}"><span>${before}${x.pre ? `${esc(x.pre)} ` : ''}<b>${esc(x.lead)}</b> ${esc(x.line)}</span></button>`;
/** The strongest finding of some lists; what a register lacks is none. */
const strongest = (verdict, kinds) => kinds.flatMap(kind => verdict[kind].map(x => ({...x, kind}))).filter(x => x.id !== 'register' && x.id !== 'check').sort((a, b) => b.strength - a.strength)[0];
function verdictBlock({verdict: v, L}) {
  const none = LISTS.filter(([k]) => !v[k].length);
  return `<section class="mk-verdict" aria-labelledby="mk-verdict-h"><h4 class="mk-h" id="mk-verdict-h"><span>${L.t(...ANSWER.slice(1))}</span><span class="mk-badge">${L.t('ข้อสรุปจากข้อมูล', 'Inference')}</span></h4><ul class="mk-lists">${LISTS.filter(([k]) => v[k].length).map(([k, th, en]) => `<li class="is-${k}"><h5><i class="mk-cue" aria-hidden="true"></i>${L.t(th, en)}</h5>${v[k].map(x => lineHtml(x)).join('')}</li>`).join('')}</ul>${none.length ? `<p class="mk-note">${L.t(`${none.map(x => x[1]).join(' · ')}: ยังไม่พบข้อที่เด่นพอ`, `${none.map((x, i) => (i ? x[2].toLowerCase() : x[2])).join(', ')}: nothing stands out enough`)}</p>` : ''}${v.flip ? `<p class="mk-flip">${L.t(`คำตอบนี้จะเปลี่ยนเมื่อ${v.flip}`, `This answer changes when ${v.flip}`)}</p>` : ''}</section>`;
}

/* --- the blocks of an area --- */

function whoBlock(m) {
  const {tiles, ages, rec, index, level, cfg, L, lang, num, group} = m, lv = p => level5(p, p == null ? '' : standing(p, lang)), fig = (v, unit, big) => `<span class="mk-fig${big ? '' : ' is-small'}"><b>${esc(v >= 1e7 ? compactText(v, lang) : num(v))}</b> ${esc(unit)}</span>`, dens = fieldValue(rec, 'density');
  const tile = t => {
    const [first, ...more] = t.here, small = more.map(g => [GROUP[g.id][1], fig(g.v, groupWord(g, m)), g.p]);
    if (t.key === 'res' && dens > 0) small.push(['area', fig(dens < 10 ? Math.round(dens * 10) / 10 : Math.round(dens), L('คนต่อ ตร.กม.', 'to a km²')), percentileOf(scaleOf(index, level, 'density'), dens)]);
    return `<li class="mk-tile">${ico(first ? GROUP[first.id][1] : t.icon)}<span class="mk-name">${L.t(t.th, t.en)}</span>${first ? `<span class="mk-first">${fig(first.v, groupWord(first, m), true)}${lv(first.p)}</span>` : `<span class="mk-state">${L.t('ยังไม่พบในชุดข้อมูล', 'Not found in the datasets yet')}</span>`}${small.length ? `<ul class="mk-more">${small.map(([icon, html, p]) => `<li>${ico(icon)}${html}${lv(p)}</li>`).join('')}</ul>` : ''}</li>`;
  };
  const n = scaleOf(index, level, 'pop')?.n, ux = num(rec.d.ux);
  let strip = '';
  if (ages) {
    const words = b => `${agesText([b], lang)} ${num(b.v)} ${L('คน', 'people')} (${whole(b.share)})`, c = ages.core, year = aheadOf(rec, 'y2')?.year;
    const cell = g => { const a = aheadOf(rec, g); return `<li${g === group ? ' class="is-core"' : ''}><span>${L.t(...GROUPS[g])}</span><b>${whole(sum(ages.bands.filter(b => b.group === g).map(b => b.share)))}</b>${a ? `<small>${ico(a.pct > 1 ? 'up' : a.pct < -1 ? 'down' : 'flat')}${esc(signed(a.pct))}</small>` : ''}</li>`; };
    strip = `<div class="mk-ages">${L.sub(`อายุของคนอยู่${year ? ` และจำนวนที่เปลี่ยนถึงปี ${when(year, 'th')} (ประมาณการ)` : ''}`, `Ages of the residents${year ? ` and their change to ${year} (projected)` : ''}`)}<div class="mk-strip" role="img" aria-label="${esc(ages.bands.map(words).join(' · '))}">${ages.bands.map(b => `<i${b.core && c ? ' class="is-core"' : ''} title="${esc(words(b))}" style="flex-grow:${b.share.toFixed(4)};background:${sampleOf('age', (((b.to ?? 85) + b.from) / 2) * 100 / 85)}"></i>`).join('')}</div><ul class="mk-cells">${['y0', 'y1', 'y2'].map(cell).join('')}</ul>`
      + (c ? `<p class="mk-core"><b>${L.t(`วัยหลักของ${cfg.th}: ${agesText(c.runs, lang)}`, `Main ages for ${cfg.en.toLowerCase()}: ${agesText(c.runs, lang)}`)}</b> ${nw(esc(`${num(c.v)} ${L('คน', 'people')} (${whole(c.share)})`))}${ages.women ? ` · ${nw(L.t(`ผู้หญิง 15–59 ปี ${num(ages.women)} คน`, `${num(ages.women)} women aged 15–59`))}` : ''}</p>` : '') + (cfg.whoTh ? L.note(`${cfg.whoTh} (ดุลยพินิจของผู้จัดทำ)`, `${cfg.whoEn} (the author’s judgement)`) : '') + '</div>';
  }
  return block(m, 'who', '', `<ul class="mk-tiles">${tiles.map(tile).join('')}</ul>${n ? `<p class="mk-key">${meter(50)}<span>${L.t(`ระดับเทียบ ${num(n)} ${peerNoun(level, 'th')}ทั่วประเทศ น้อย → มาก · แต่ละกลุ่มนับคนละหน่วย ไม่บวกกัน`, `Level among ${num(n)} ${m.many} nationwide, low → high · each group in its own unit, never added`)}</span></p>` : ''}${rec.d.ux > 0 ? L.note(`ยังไม่รวมนักศึกษาของมหาวิทยาลัย ${ux} แห่งที่นี่ เพราะแหล่งบอกเป็นรายจังหวัด`, `Students of ${ux} universities here are left out: the source gives them by province`) : ''}${strip}`,
    source(m, tiles.flatMap(t => t.here.map(g => GROUP[g.id][2])).filter(id => id !== 'population'), `${L('ทะเบียนราษฎร', 'Civil register')} ${when(m.month, lang)}`));
}

function priceBlock(m) {
  const {prices: {shown, missing}, level, L, lang, num, noun, home, spend, province} = m, tint = (list, i) => `background:${sampleOf('price', (i * 100) / (list.length - 1))}`, head = (icon, name, mid = '') => `<li class="mk-price"><p class="mk-phead">${ico(icon)}<span class="mk-name">${esc(name)}</span>${mid}</p>`, year = y => (lang === 'en' && y > 2400 ? y - 543 : y);
  // a column a tier: `--h` is its height, and its number stands on it
  const columns = list => { const top = Math.max(...list.map(t => t.n)); return `<ul class="mk-cols">${list.map((t, i) => `<li${t.upper ? ' class="up"' : ''} style="--h:${t.n ? Math.max(2, Math.round((t.n / top) * 48)) : 0}px"><b>${esc(num(t.n))}</b><i style="${tint(list, i)}" aria-hidden="true"></i><span>${esc(t.word)}</span></li>`).join('')}</ul>`; };
  const bar = (list, unit = '') => { const words = t => `${t.word} ${num(t.n)}${unit}`; return `<div class="mk-bar" role="img" aria-label="${esc(list.map(words).join(' · '))}">${list.map((t, i) => (t.n ? `<i title="${esc(words(t))}" style="flex-grow:${t.n};${tint(list, i)}"></i>` : '')).join('')}</div><p class="mk-ends" aria-hidden="true"><span>${esc(list[0].word)}</span><span>${esc(last(list).word)}</span></p>`; };
  const item = (x, i) => { const per = x.per + (x.covers ? L(` · เฉพาะ ${x.covers} จังหวัดที่มีข้อมูลราคา`, ` · only the ${x.covers} provinces with price data`) : ''); return head(x.d, x.name, x.mid ? `<span class="mk-mid">${L.t('ค่ากลาง', 'middle')} <b>${esc(num(x.mid[0]))}</b> ${esc(x.mid[1])}</span>` : '')
    + (x.upper ? hero(`${num(x.upper)} ${x.unit(x.upper)}`, `${x.share ? `(${whole(x.upper / x.n)}) ` : ''}${esc(x.hero)}`) : `<p class="mk-hero">${L.t(`ยังไม่พบ${x.hero}`, `None found ${x.hero}`)}</p>`) + (x.p == null ? '' : level5(x.p, standing(x.p, lang, x.scale, level))) + (!x.tiers ? '' : i < 2 ? columns(x.tiers) + (x.per ? L.note(per, per) : '') : bar(x.tiers)) + '</li>'; };
  let first = '';
  // the slot for what residents spend on this kind of goods: the average is the region's, and says so
  if (spend) first = head('fee', L(spend.th, spend.en)) + `<p class="mk-hero">${L.t('คนในทะเบียนที่นี่ใช้จ่ายหมวดนี้ราวเดือนละ', 'Registered residents here spend about')} <b>${esc(num(round3(spend.million)))} ${L.t('ล้านบาท', 'million baht')}</b> ${L.t('(แบบจำลอง)', 'a month on this (model)')}</p>`
    + L.note(`คิดจากค่าเฉลี่ยครัวเรือน${L.of(spend.region)} ${num(spend.baht)} บาทต่อเดือน ปี ${spend.year}${level === 'TH' ? '' : ` ไม่ใช่ค่าของ${noun}นี้เอง`} และไม่ใช่ยอดขายของร้านที่นี่`, `From the household average (${L.of(spend.region)}) of ${num(spend.baht)} baht a month in ${year(spend.year)}${level === 'TH' ? '' : `, not this ${noun}’s own figure`}; never the sales of the shops here`) + '</li>';
  if (home) {
    const list = home.classes?.map((v, i) => ({n: v || 0, word: L(...home.tiers)[i]})), rich = list && num(+sum(list.slice(home.to.indexOf(30000) + 1).map(x => x.n)).toFixed(1)), where = L.of(home.region);
    first += head('fee', L('รายได้ครัวเรือน', 'Household income')) + hero(`${num(home.income)} ${L('บาท', 'baht')}`, L.t(`ต่อเดือน เฉลี่ยทั้ง${province ? m.nameOf(province) : 'ประเทศ'} ปี ${home.year}`, `a month on average, ${m.nameOf(province || 'TH')}, ${year(home.year)}`))
      + (list ? L.note(`${rich}% ของครัวเรือน${where}มีรายได้เกิน 30,000 บาทต่อเดือน (ปี ${home.classYear})`, `${rich}% of households (${where}) have more than 30,000 baht a month (${year(home.classYear)})`) + bar(list, '%') : '') + L.note('ค่าประมาณจากการสำรวจของสำนักงานสถิติแห่งชาติ', 'Survey estimate, National Statistical Office') + '</li>';
  }
  const rest = missing.length - 4, none = missing.slice(0, 4).join(', ') + (rest > 0 ? L(` และอีก ${rest}`, ` and ${rest} more`) : '');
  return block(m, 'price', L('อ่านจากระดับราคา', 'read from price levels'), `<ul class="mk-prices">${first}${shown.map(item).join('')}</ul>${none ? L.note(`ยังไม่มีราคาพอจะบอก: ${none}`, `Not enough prices to say: ${none}`) : ''}`, source(m, shown.map(x => x.d)));
}

function rangeHtml(r, {L, num}) {
  const max = Math.max(r.n, r.hi) * 1.12 || 1, x = v => +((v / max) * 100).toFixed(1), most = L(`ส่วนใหญ่ ${bandText(r, num)} · ค่ากลาง ${num(r.mid)}`, `most ${bandText(r, num)} · middle ${num(r.mid)}`);
  return `<div class="mk-range"><span class="mk-here" style="--x:${x(r.n)}">${L.t('ที่นี่', 'here')} <b>${esc(num(r.n))}</b></span><span class="mk-line"><i class="mk-band" style="left:${x(r.lo)}%;width:${Math.max(1, x(r.hi) - x(r.lo)).toFixed(1)}%"></i><i class="mk-tick" style="left:${x(r.mid)}%"></i><i class="mk-dot" style="left:${x(r.n)}%"></i></span><span class="mk-here is-most" style="--x:${((x(r.lo) + x(r.hi)) / 2).toFixed(1)}">${esc(most)}</span></div>`;
}
const NEAR = {here: ['มี', ''], few: ['มีน้อย', 'few:'], none: ['ไม่พบ', 'none'], unknown: ['ยังไม่มีข้อมูล', 'no data']};
const nearHtml = ({L, lang, index, at, num, cfg, level}, list, tail = () => '') => (!list.length ? '' : `${level === 'TH' ? L.sub(`มักอยู่ใกล้${cfg.th}`, 'Usually near these places') : L.sub(`มักอยู่ใกล้${cfg.th} ที่นี่มีไหม`, 'Usually near these places: is it here?')}<ul class="mk-near">${list.map(x => `<li class="is-${x.state}"><a href="${esc(linkTo(x.id, at, lang))}">${ico(x.id)}<span>${esc(setName(index, x.id, L))}</span>${level === 'TH' ? '' : `<small>${esc([L(...NEAR[x.state]), x.n ? num(x.n) : ''].filter(Boolean).join(' ') + tail(x))}</small>`}</a></li>`).join('')}</ul>`);
function rivalBlock(m) {
  const {rivals: r, cfg, id, level, L, lang, noun, many, near, brands, load, names, num, alike, rec, own, unit, parent, province} = m, above = parent?.u?.[id], base = r.per10k >= 0.1 ? 1e4 : r.per10k >= 0.01 ? 1e5 : 1e6, rate = (r.per10k * base) / 1e4, per = rate < 10 ? +rate.toFixed(1) : num(rate), like = (th, en) => L.t(`${th}${noun}ที่คล้ายกัน`, `${en} similar ${many}`);
  if (cfg.mode === 'base') return '';
  const say = !r.n ? L.t('ยังไม่พบในทะเบียน', 'in the register') : r.side === 'over' ? like('มากกว่า', 'more than') : r.side === 'under' ? like('น้อยกว่า', 'fewer than') : r.side ? like('ใกล้เคียง', 'about as many as') : level === 'TH' ? L.t('ทั้งประเทศ', 'in the country') : L.t('ที่นี่', 'here');
  const head = r.out ? L.note(...[['ทะเบียนนี้ยังไม่ครอบคลุมพื้นที่นี้ จึงไม่บอกว่ามีหรือขาด', cfg.covers?.th], ['This register does not cover this area yet, so it says neither how many nor how few', cfg.covers?.en]].map(x => x.filter(Boolean).join(' · '))) : r.n == null ? L.note(`ยังไม่พบใน${noun}นี้ แต่บางรายการยังไม่รู้${noun} จึงยังบอกไม่ได้ว่าไม่มี`, `None found here yet, but some records have no known ${m.level === 'S' ? 'subdistrict' : 'district'}, so this does not mean none`)
    : hero(`${r.atLeast && r.n ? L('อย่างน้อย ', 'At least ') : ''}${num(r.n)} ${unit(r.n)}`, `${say} · ${esc(L(cfg.th, cfg.en))}`) + (r.side ? rangeHtml(r, m) : '') + (r.n || proven(cfg, own) || (cfg.grade === 'A' && cfg.mode === 'service') ? '' : L.note('ไม่พบในทะเบียนไม่ได้แปลว่าไม่มี ตรวจของจริงก่อน', 'None in the register does not mean none on the street: check on site first'))
      + (r.apart ? `<p class="mk-note">${esc(L.of(cfg.apart))}</p>` : '') + (r.side && names.length ? `<p class="mk-note">${L.t(`คล้ายที่สุดใน ${num(alike)} แห่ง: `, `Most alike of the ${num(alike)}: `)}${names.map(x => `<a href="${esc(x.href)}" data-mk="open" data-at="${esc(x.at)}">${esc(x.name)}</a>`).join(' · ')}</p>` : r.fit && rec.sx ? L.note(`ยังไม่มี${noun}ที่คล้ายพอจะเทียบ`, `No ${many} are alike enough to compare`) : '')
      + (r.per10k > 0 ? `<p class="mk-rate"><span>${L.t(`${per} ${unit(1)}ต่อคนอยู่ ${num(base)} คน`, `${per} per ${num(base)} residents`)}</span>${r.p10k == null ? '' : level5(r.p10k, standing(r.p10k, lang, r.scale, level))}</p>` : '')
      + (!r.atLeast ? '' : cfg.grade === 'C' ? `<p class="mk-note">${esc(L.of(cfg.gradeWhy))}</p>` : L.note(`บางรายการยังไม่รู้${noun} จึงนับเป็นขอบล่างและไม่เทียบกับที่อื่น`, `Some records have no known ${noun}, so this is a lower bound and is not compared`))
      + (above ? L.note(`อีก ${num(above)} ${unit(1)}รู้แค่ระดับ${areaNoun(level === 'S' ? 'D' : 'P', province, 'th')}`, `${num(above)} more are known only by ${level === 'S' ? 'district' : 'province'}`) : '');
  const rows = load?.rows || [], top = Math.max(...rows.map(x => x.v)), serve = rows.length ? L.sub(...load.label) + rowsHtml('', rows.map(x => [x.at === m.at ? L.t('ที่นี่', 'Here') : esc(m.nameOf(x.at)), x.v / top, `${r.atLeast ? '≤ ' : ''}${num(x.v < 100 ? Math.round(x.v * 10) / 10 : Math.round(x.v))}`, '', x.at === m.at])) : '';
  const brand = !brands || own?.listed ? '' : L.sub('แบรนด์ที่มีมากที่สุดที่นี่', 'The brands with the most places here') + rowsHtml(' has-more', [...brands.top.map((x, i) => [esc(x.name), x.share, num(x.n), whole(x.share), !i]), ...(brands.rest > 0 ? [[brands.others ? L.t(`อีก ${num(brands.others)} แบรนด์และร้านอื่น`, `${num(brands.others)} more brands and others`) : L.t('ที่ไม่ระบุแบรนด์', 'without a brand'), null, num(brands.rest), whole(brands.rest / brands.total)]] : [])]);
  return block(m, 'rivals', '', `${head}${serve}${brand}${nearHtml(m, near)}`, source(m, near.map(x => x.id), `${L(cfg.sourceTh, cfg.sourceEn) || setName(m.index, id, L)} ${when(own?.asOf || cfg.asOf, lang)}`));
}

/** The grid in five neutral tones; each best run is one frame laid over it. The same week in words for a screen reader. */
export function gridHtml(week, best, H, lang) {
  const L = wordsIn(lang), rows = WEEK.map(d => week.digits.slice(d * 24, d * 24 + 24)), alike = [];
  for (const d of WEEK) { if (rows[d] === rows[d - 1]) last(alike).push(d); else alike.push([d]); }
  const runs = row => [...row].reduce((out, c, h) => { if (last(out)?.c === c) last(out).to = h + 1; else out.push({c, from: h, to: h + 1}); return out; }, []);
  return `<div class="mk-week" aria-hidden="true"><div class="mk-7x24"><b></b>${[0, 6, 12, 18].map(h => `<span>${hh(h).slice(0, 2)}</span>`).join('')}${H.days.map((d, i) => `<b>${L.t(d[0], d[1])}</b>${[...rows[i]].map((c, h) => `<i class="g${c}" title="${esc(`${L(d[2], d[3])} ${hh(h)} · ${L(...H.levels[c])}`)}"></i>`).join('')}`).join('')}</div><div class="mk-7x24 mk-wins">${best.map(r => `<i style="grid-area:${r.days[0] + 2}/${r.from + 2}/${last(r.days) + 3}/${r.to + 2}"></i>`).join('')}</div></div>`
    + `<ul class="mk-sr">${alike.map(days => `<li>${esc(`${daysText(days, H, lang, true)}: ${runs(rows[days[0]]).map(r => `${hh(r.from)}–${hh(r.to)} ${L(...H.levels[r.c])}`).join(', ')}`)}</li>`).join('')}</ul><ul class="mk-tones">${H.levels.slice(1).map((l, i) => `<li><i class="g${i + 1}" aria-hidden="true"></i>${L.t(...l)}</li>`).join('')}${best.length ? `<li><i class="on" aria-hidden="true"></i>${L.t('ช่วงที่เหมาะ', 'best hours')}</li>` : ''}</ul>`;
}
function weekBlock(m) {
  const {week, best, cfg, L, lang, where, index: {hours: H}} = m;
  if (!week) return '';
  const rows = best.map(r => { const who = aroundIn(week, r).map(x => L.of(x)).join(' · '); return `<li>${ico('date')}<b>${esc(daysText(r.days, H, lang))} ${nw(esc(hoursText(r, lang)))}</b>${who ? `<span>${esc(who)}</span>` : ''}</li>`; }).join('');
  return block(m, 'week', L.of(H.label), `${rows ? `${cfg.mode === 'service' ? L.sub(`ช่วงที่คนน่าจะมา${cfg.th}มาก`, `When most people are likely to come: ${cfg.en.toLowerCase()}`) : L.sub(`ช่วงที่น่าจะเหมาะกับ${cfg.th}`, `Hours that look best for ${cfg.en.toLowerCase()}`)}<ul class="mk-hours">${rows}</ul>` : ''}${gridHtml(week, best, H, lang)}`, L(`เทียบกับชั่วโมงที่คึกที่สุดของ${where}เอง ไม่ใช่จำนวนคน`, `Relative to the busiest hour of ${where} itself, not people counted`));
}

export function aheadChart(rec, group, lang) {
  const a = aheadOf(rec, group), L = wordsIn(lang), known = pastOf(rec, group), now = last(known), band = finite(a?.low);
  if (!now) return '';
  const pts = [...known, ...(a ? [[a.year, a.value]] : [])], all = [...pts.map(p => p[1]), ...(band ? [a.low, a.high] : [])], lo = Math.min(...all), span = Math.max(...all) - lo || 1, x = yr => +(((yr - pts[0][0]) / Math.max(1, last(pts)[0] - pts[0][0])) * 100).toFixed(1), y = v => +(94 - ((v - lo) / span) * 70).toFixed(1), at = (yr, v) => `${x(yr)},${y(v)}`, path = a && `${at(...now)} ${at(a.year, a.value)}`;
  const mark = ([yr, v], i) => { const next = a && i === known.length, left = `left:${x(yr)}%`; return `<i class="mk-pt${next ? ' is-next' : ''}" style="${left};top:${y(v)}%"></i><b style="${left};top:${y(next && band ? a.high : v)}%">${esc(v >= 1e6 ? compactText(v, lang) : numberText(next ? round3(v) : v, lang))}</b><span style="${left}">${esc(when(yr, lang))}</span>`; };
  return `<figure class="mk-chart"><div class="mk-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${a ? `<rect class="mk-zone" x="${x(now[0])}" width="${100 - x(now[0])}" height="100"/>` : ''}${band ? `<polygon class="mk-fan" points="${at(...now)} ${at(a.year, a.low)} ${at(a.year, a.high)}"/>` : ''}<polyline class="mk-past" points="${known.map(p => at(...p)).join(' ')}"/>${a ? `<polyline class="mk-halo" points="${path}"/><polyline class="mk-ahead" points="${path}"/>` : ''}</svg>${pts.map(mark).join('')}</div>`
    + `<ul class="mk-tones"><li><i class="is-past"></i>${L.t('วัดจริง ตามทะเบียน', 'Measured, civil register')}</li>${a ? `<li><i class="is-next"></i>${L.t('ประมาณการ (แบบจำลอง)', 'Projected (model)')}</li>` : ''}${band ? `<li><i class="is-fan"></i>${L.t('ช่วงที่ค่าจริงน่าจะอยู่ 8 ใน 10 ครั้ง', 'where the real figure should fall 8 times in 10')}</li>` : ''}</ul></figure>`;
}
export function aheadText(rec, group, lang, where = '') {
  const L = wordsIn(lang), now = last(pastOf(rec, group)), a = aheadOf(rec, group), n = v => numberText(round3(v), lang), who = whoOf(group, L), range = finite(a?.low) ? L(` ช่วง ${n(a.low)}–${n(a.high)}`, `, range ${n(a.low)}–${n(a.high)}`) : '';
  return !now ? '' : `${who[0].toUpperCase()}${who.slice(1)}${where} ${numberText(now[1], lang)}${group === 't' ? L(` คน (ปี ${when(now[0], 'th')} นับเฉพาะคนที่มีอายุในทะเบียน)`, ` (${now[0]}, those with an age in the register)`) : L(` คน (ปี ${when(now[0], 'th')})`, ` (${now[0]})`)}` + (a ? L(` · ปี ${when(a.year, 'th')} น่าจะราว ${n(a.value)} คน (${signed(a.pct)}${range})`, ` · about ${n(a.value)} in ${a.year} (${signed(a.pct)}${range})`) : L(' · ยังไม่มีประมาณการของพื้นที่นี้', ' · no projection for this area'));
}
function changeBlock(m) {
  const {rec, L, lang, point} = m, trends = point ? [] : m.trends, has = Object.keys(GROUPS).filter(g => pastOf(rec, g).length), g = has.includes(m.group) ? m.group : has[0], year = has.map(k => aheadOf(rec, k)?.year).find(Boolean), rows = trends.filter(t => ['up', 'down', 'flat'].includes(t.d.state));
  return block(m, 'change', year ? L('มีประมาณการ', 'with a projection') : '', (g ? `${has.length > 1 ? switchHtml(L('ช่วงอายุในกราฟ', 'Ages in the chart'), 'group', has.map(k => [k, L(...GROUPS[k])]), g) : ''}<p class="mk-say">${esc(aheadText(rec, g, lang, point ? L(`ใน${m.area}`, ` in ${m.area}`) : ''))}</p>${aheadChart(rec, g, lang)}` : L.note('ยังไม่มีข้อมูลย้อนหลังของพื้นที่นี้', 'No past figures for this area yet'))
    + (rows.length ? `<ul class="mk-trends">${rows.map(t => `<li>${ico(t.d.state)}<span>${esc(t.name)} <b>${esc(finite(t.d.pct) ? signed(t.d.pct) : directionLabel(t.d, lang))}</b> ${esc(spanText(t.d, L))}${t.means ? `<small>${esc(t.means)}</small>` : ''}</span></li>`).join('')}</ul>` : ''),
    source(m, [], `${L('ทะเบียนราษฎร', 'Civil register')} ${when(m.month, lang)}${year ? L(' และแบบจำลองของหน้า Population', ' and the model of the Population page') : ''}`), year ? L(`จากอดีตถึงปี ${when(year, 'th')}`, `From the past to ${year}`) : L('จากอดีตถึงวันนี้', 'From the past to today'));
}

/** What its owners, the agencies and the press say is coming, late, just opened or closed (js/shell/coming.js). */
function aheadBlock(m) {
  const c = m.coming, {L, lang} = m;
  return !c ? '' : block(m, 'ahead', '', comingHtml(c, {lang, ico, where: m.area, view: m.at3, pressed: m.pressed, own: m.id}), comingSource(c, lang));
}

function methodHtml(m) {
  const {L, lang, cfg, index, id, point, prices, near, skip} = m, has = k => !skip.includes(k), trends = point || !has('change') ? [] : m.trends, ids = point ? (has('around') ? [id, ...point.around.map(x => x.id)] : []) : [id, ...(has('who') ? Object.values(GROUP).map(g => g[2]) : []), ...(has('price') ? prices.shown.map(x => x.d) : [])], dated = (name, source, at) => `${name}: ${source} ${when(at, lang)}`;
  const from = x => { const d = index.datasets?.[x], g = index.day?.[Object.keys(GROUP).find(k => GROUP[k][2] === x)]; return d?.sourceTh ? dated(L.of(d), L(d.sourceTh, d.sourceEn), d.asOf) : g?.source ? dated(L.of(d), g.source, g.asOf) : ''; };
  const items = {
    price: !point && has('price') && [L('ราคาบอกระดับของที่มีที่นี่ ไม่ใช่รายได้ของคนที่นี่', 'Prices show the level on offer here, not what people earn'), ...prices.shown.filter(x => x.what).map(x => `${x.name}: ${x.what} (${when(x.asOf, lang)})`)],
    rivals: has(point ? 'around' : 'rivals') && [!point && L.of(index.similar), !point && L('“ส่วนใหญ่” คือครึ่งกลางของกลุ่มนั้น', '“most” is the middle half of them'), (point?.near || near).length && L('“มักอยู่ใกล้” คือพบใน 300 ม. บ่อยกว่าที่คาด เป็นข้อสังเกต ไม่ใช่สาเหตุ', '“usually near” is found within 300 m more often than expected: an observation, never a cause'), cfg.gradeWhy && `${L('ทะเบียนเกรด', 'register of grade')} ${cfg.grade}: ${L.of(cfg.gradeWhy)}`],
    week: has('week') && [L('รูปแบบพื้นฐานของย่าน ปรับตามคนและสถานที่ที่มีที่นี่ คูณกับเวลาที่คนใช้สถานที่ชนิดนี้', 'A base pattern shifted by the people and places here, times the hours people use this kind of place'), L.of(index.hours, 'never'), L.of(cfg.hoursBasis)],
    verdict: m.answers && [L(`เกณฑ์ของผู้จัดทำ: จำนวนอยู่นอกครึ่งกลางของพื้นที่ที่คล้ายกัน คนเปลี่ยนตั้งแต่ ${LIMITS.change}% (ทั้งประเทศ ${LIMITS.changeTH}%) ระดับบนหรือคนกลางวันติดหนึ่งในห้าที่มากที่สุด แบรนด์เดียวถือครึ่งขึ้นไป หรือแนวโน้มของจังหวัดลดลง`, `The author’s thresholds: a count outside the middle half of the similar areas, residents changing by ${LIMITS.change}% or more (${LIMITS.changeTH}% for the country), an upper tier or a daytime group in the top fifth, one brand with half or more, or a falling series of the province`)],
    change: has('change') && [L.of(index.people?.forecast)],
    ahead: m.coming && [L('กำลังสร้าง คือมีสัญญาหรือเห็นงานก่อสร้าง', 'Being built: a contract or work on site was found'), L('ประกาศแล้ว คือมีผู้บอกปี แต่ยังไม่พบว่าลงมือ', 'announced: someone gave a year, no work was found'), L('เลยกำหนด คือถึงวันที่บอกไว้แล้ว แต่ยังไม่พบว่าเปิด', 'late: the date given has passed and no opening was found'), L('สถานีในสายเดียวกันรวมเป็นหนึ่งรายการ', 'the stations of one line are one row'), L('ปีของทุกรายการมาจากแหล่งที่แนบ ไม่มีการคาดการณ์หรือให้คะแนนโดย CityMETER', 'every year is from the source beside it; CityMETER adds no forecast and no score')],
    sources: [dated(L('คนอยู่', 'Residents'), L.of(index.people, 'source'), index.month), ...[...new Set(ids)].map(from), ...trends.map(({doc: {measure, source: s}}) => dated(L.of(measure), String(s?.name || '').split(/ \(|\s·\s/)[0], String(s?.retrievedAt || '').slice(0, 10)))],
  }, title = k => (k === 'sources' ? ['', 'แหล่งข้อมูล', 'Sources'] : k === 'verdict' ? ANSWER : partOf(k, cfg));
  return `<details class="mk-fold"><summary>${L.t('วิธีอ่าน วิธีคิด และแหล่งข้อมูล', 'How to read this, how it is made, and sources')}</summary><dl>${Object.entries(items).filter(x => x[1]).map(([k, d]) => `<dt>${L.t(...title(k).slice(1, 3))}</dt><dd>${esc(d.filter(Boolean).join(' · '))}</dd>`).join('')}</dl></details>`;
}

/* --- a point: what is around it, what is in its building --- */

/** points/<CODE>.json → every set south to north; coordinates are steps of 1e-5 degree. */
export function decodePoints(json) {
  if (json?.schema !== MARKET_SCHEMA || !json.sets) throw new Error(`not ${MARKET_SCHEMA}`);
  const read = all => Object.fromEntries(Object.entries(all || {}).map(([id, s]) => {
    const at = [];
    for (let i = 0, x = 0, y = 0; i < s.xy.length / 2; i++) at.push([(x += s.xy[2 * i]) / 1e5, (y += s.xy[2 * i + 1]) / 1e5, s.w?.[i], s.k?.[i]]);
    at.sort((a, b) => a[1] - b[1]);
    return [id, {n: at.length, lon: Float64Array.from(at, p => p[0]), lat: Float64Array.from(at, p => p[1]), w: s.w && at.map(p => p[2]), k: s.k && at.map(p => p[3])}];
  }));
  return {sets: read(json.sets), edge: read(json.edge?.sets), edgeM: json.edge?.m || 0, edgeFar: json.edge?.far || {}, hoods: json.hoods || [], venues: json.venues || [], memo: new Map()};
}
const M_DEG = 111320, kx = lat => M_DEG * Math.cos((lat * Math.PI) / 180);
/** What of a set lies within `m` metres. `self` leaves out the point on the very spot; `fast` reads only the band of latitude, without the nearest. */
export function within(set, lon, lat, m, self = false, fast = false) {
  const out = {n: 0, w: 0, top: 0, m: Infinity}, k = kx(lat), end = set?.n || 0;
  let i = 0;
  if (fast) for (let b = end; i < b;) { const c = (i + b) >> 1; if ((set.lat[c] - lat) * M_DEG < -m) i = c + 1; else b = c; }
  for (; i < end; i++) {
    const dy = (set.lat[i] - lat) * M_DEG, dx = (set.lon[i] - lon) * k, d = Math.sqrt(dx * dx + dy * dy);
    if (fast && dy > m) break;
    if (fast && (dx > m || dx < -m)) continue;
    if (self && d < 2) { self = false; continue; }
    out.m = Math.min(out.m, d);
    if (d <= m) { const w = set.w?.[i] || 0; out.n++; out.w += w; out.top = Math.max(out.top, w); }
  }
  return out;
}
/** A point is compared with at most this many places of its dataset, taken evenly. */
const SAMPLE = 600, stepIn = n => Math.max(1, Math.ceil(n / SAMPLE));
export function atEveryPlace(points, id, target, m, weight = false) {
  const key = [id, target, m, weight].join(), from = points.sets[id], to = [points.sets[target], points.edge?.[target]], values = [];
  if (!points.memo.has(key)) {
    for (let i = 0; i < (to.some(x => x?.n) ? from?.n : 0); i += stepIn(from.n)) values.push(sum(to.map((x, k) => within(x, from.lon[i], from.lat[i], m, id === target && !k, true)[weight ? 'w' : 'n'])));
    points.memo.set(key, values.sort((a, b) => a - b));
  }
  return points.memo.get(key);
}
export const rankIn = (list, v) => (list?.length ? ((list.filter(x => x < v).length + list.filter(x => x === v).length / 2) * 100) / list.length : null);
function pointsOf(points, index, id, side = 'sets') {
  const [d, kind] = id.split('.'), all = points[side], set = all[d], k = Object.keys(index.datasets?.[d]?.kinds || {}).indexOf(kind), pick = a => a.filter((v, i) => set.k[i] === k);
  return !kind || !set?.k ? set : (all[id] ||= {n: pick(set.k).length, lon: pick(set.lon), lat: pick(set.lat), w: null, k: null});
}
/** What comes near a point: [dataset, the group its weight counts]. */
/** Places that bring people: their day group or price group in the datasets' settings, and what one and several are called. */
const BRINGS = {university: ['un', 'มหาวิทยาลัย', 'university', 'universities'], office: ['of', 'สำนักงาน', 'office', 'offices'], transit: ['tr', 'สถานีระบบราง', 'rail station', 'rail stations'], hospital: ['op', 'สถานพยาบาล', 'hospital', 'hospitals'], restaurant: ['re', 'ร้านอาหาร', 'restaurant', 'restaurants']};
const aroundWord = (x, m) => (x.w > 0 ? groupWord({id: x.group, v: x.w}, m) : BRINGS[x.id] ? m.L(BRINGS[x.id][1], BRINGS[x.id][x.n > 1 ? 3 : 2]) : setName(m.index, x.id, m.L));
const AROUND = [['school', 'st'], ['university'], ['factory', 'fw'], ['office'], ['hotel', 'rm'], ['hospital', 'bd'], ['transit'], ['restaurant']];
/** People living within reach, and for each place of the kind on this page: against the other places of the kind in the province, counted the same way. */
export function homesModel({homes, points, id, lon, lat, reach, same = 0, self = true}) {
  const live = homes ? peopleWithin(homes, lon, lat, reach) : null;
  if (live == null) return null;
  const set = points.sets[id], enough = (set?.n || 0) >= 20, key = [id, 'homes', reach].join(), per = `${key},per`, step = stepIn(set?.n || 0);
  if (enough && !points.memo.has(key)) {
    const all = peopleAtPlaces(homes, set, reach, SAMPLE), ratio = [];
    for (let i = 0; i < set.n; i += step) { const v = peopleWithin(homes, set.lon[i], set.lat[i], reach); if (v != null) ratio.push(v / (1 + within(set, set.lon[i], set.lat[i], reach, true, true).n)); }
    points.memo.set(key, all).set(per, ratio.sort((a, b) => a - b));
  }
  const places = same + (self ? 1 : 0), each = places ? live / places : null;
  return {n: live, say: roundPeople(live), p: enough ? rankIn(points.memo.get(key), live) : null, places, per: each == null ? null : roundPeople(each), perP: enough && each != null ? rankIn(points.memo.get(per), each) : null};
}
export function pointModel({index, points, place, id, reach, homes = null, knows = () => true}) {
  const cfg = index.datasets[id], {lon, lat} = place, k = kx(lat), total = points.sets[id]?.n || 0, sum = (a, b) => ({n: a.n + b.n, w: a.w + b.w, top: Math.max(a.top, b.top), m: Math.min(a.m, b.m)}), far = (x, y) => Math.hypot((x - lon) * k, (y - lat) * M_DEG);
  // what is near: this province and, within 3 km of its line, the neighbours (`edge`); compared with what the places of this province have near them, counted the same way
  const read = (target, weight = false) => { const x = sum(within(points.sets[target], lon, lat, reach, target === id && place.self !== false), within(points.edge[target], lon, lat, reach)), v = weight ? x.w : x.n; return {...x, v, p: total >= 20 ? rankIn(atEveryPlace(points, id, target, reach, weight), v) : null}; };
  const near = (cfg.near || []).filter(x => !x.mall && pointsOf(points, index, x.id)?.n).slice(0, 8).map(x => { const r = sum(within(pointsOf(points, index, x.id), lon, lat, reach), within(pointsOf(points, index, x.id, 'edge'), lon, lat, reach)); return {...x, n: r.n, m: r.m, state: r.n ? 'here' : 'none'}; });
  const around = AROUND.filter(([t]) => t !== id && knows(t) && (points.sets[t] || points.edge[t])).map(([t, group]) => { const c = read(t), w = group && (points.sets[t] || points.edge[t]).w ? read(t, true) : null; return {id: t, group, n: c.n, m: c.m, w: w?.v || 0, top: w?.top || 0, p: (w || c).p}; });
  const menu = [points.sets, points.edge].map(x => x.restaurant).flatMap(R => (R?.w ? [...R.w].filter((v, i) => v && far(R.lon[i], R.lat[i]) <= reach) : [])), hoods = points.hoods.map(h => ({h, m: far(h[3], h[4])})).sort((a, b) => a.m - b.m), mine = place.hoodId && hoods.find(x => x.h[0] === place.hoodId), close = hoods[0];
  const rivals = read(id);
  return {rivals, homes: homesModel({homes, points, id, lon, lat, reach, same: rivals.n, self: place.self !== false}), near, around, none: !points.sets[id] && !points.edge[id], menu: menu.length ? {n: menu.length, upper: menu.filter(v => v >= 3).length} : null, hood: mine ? {...mine, inside: true} : close?.m <= Math.max(400, Math.sqrt((close.h[5] || 0) / Math.PI)) ? close : null,
    venue: (place.venueId && points.venues.find(v => v[0] === place.venueId)) || null, peers: Math.ceil(total / stepIn(total)), total};
}
const metres = (m, L) => (m < 5 ? L('ที่จุดเดียวกัน', 'at the same point') : m < 1000 ? `${Math.round(m / 10) * 10} ${L('ม.', 'm')}` : `${+(m / 1000).toFixed(1)} ${L('กม.', 'km')}`);
const among = ({point, L, lang, num, unit}, p) => L(`${standing(p, lang)} ของ ${num(point.peers)} ${unit(1)}ที่เทียบในจังหวัด`, `${standing(p, lang)} of the ${num(point.peers)} compared in the province`);
const others = ({L, num, unit, loose, self}, n) => (loose && !n ? L(`ยังไม่พบ${unit(1)}${self ? 'อื่น' : ''}ที่มีพิกัด`, `No ${self ? 'other ' : ''}${unit(0)} with a point`) : `${loose ? L('อย่างน้อย ', 'At least ') : ''}${num(n)} ${L(`${unit(n)}${self ? 'อื่น' : ''}`, `${self ? 'other ' : ''}${unit(n)}`)}`);
const OTHER = {services: ['บริการ', 'Services'], other: ['อื่น ๆ', 'Other']};
function aroundBlock(m) {
  const {point: p, cfg, id, L, lang, reach, index, num, unit, province, loose, registered} = m, r = p.rivals, d = metres(reach, L), far = x => (finite(x.m) ? `${L('ใกล้สุด', 'nearest')} ${metres(x.m, L)}` : ''), h = p.hood?.h;
  const row = x => `<li>${ico(x.id)}<span class="mk-fig is-small"><b>${esc(num(x.w || x.n))}</b> ${esc(aroundWord(x, m))} <small>${esc(x.w ? L(`จาก ${num(x.n)} แห่ง`, `at ${num(x.n)} ${x.n > 1 ? 'places' : 'place'}`) : x.id === 'restaurant' && p.menu ? L(`ราคาเกิน 300 บาท ${num(p.menu.upper)} จาก ${num(p.menu.n)} ร้านที่มีราคา`, `${num(p.menu.upper)} of the ${num(p.menu.n)} with a price are over 300 baht`) : far(x))}</small></span>${x.p == null ? '' : level5(x.p, standing(x.p, lang))}</li>`, live = p.homes, lives = live ? `<li>${ico('home')}<span class="mk-fig is-small"><b>${live.say ? `≈ ${esc(num(live.say))}` : esc(L('ไม่ถึง 10', 'under 10'))}</b> ${esc(L('คนที่อาศัยอยู่', 'people living here'))} <small>${esc(L('ค่าประมาณจากทะเบียนราษฎรและอาคาร', 'estimated from the civil register and buildings'))}</small></span>${live.p == null ? '' : level5(live.p, standing(live.p, lang))}</li>${live.per && live.places > 1 && !loose && m.cfg.mode === 'market' ? `<li>${ico('compare')}<span class="mk-fig is-small"><b>≈ ${esc(num(live.per))}</b> ${esc(L(`คนต่อ${m.name} 1 ${unit(1)}`, `people for each ${unit(1)}`))} <small>${esc(L(`หารด้วย ${num(live.places)} ${unit(live.places)}ใน ${d}`, `over ${num(live.places)} ${unit(live.places)} within ${d}`))}</small></span>${live.perP == null ? '' : level5(live.perP, standing(live.perP, lang))}</li>` : ''}` : '', rows = lives + p.around.filter(x => x.n).map(row).join('');
  return block(m, 'around', '', switchHtml(L('ระยะจากจุดนี้', 'Distance from this point'), 'reach', m.reaches.map(v => [v, metres(v, L)]), reach)
    + (p.none ? `<p class="mk-note">${esc(L.of(index.points?.leftOut?.[id]) || L(`ยังไม่มี${m.name}ที่มีพิกัดในจังหวัดนี้`, `No ${m.name} with a point in this province yet`))}</p>`
      : hero(others(m, r.n), `${L.t(`ใน ${d}`, `within ${d}`)}${finite(r.m) ? ` · ${esc(far(r))}` : ''}`) + (r.p == null ? '' : level5(r.p, among(m, r.p)))
        + (loose && registered > p.total ? L.note(`นับเฉพาะที่มีพิกัด ${num(p.total)} จาก ${num(registered)} ${unit(1)}ของจังหวัด`, `Only the ${num(p.total)} of the province’s ${num(registered)} with a point are counted`) : '') + (m.beyond ? L.note(cfg.covers?.th || '', cfg.covers?.en || '') : ''))
    + (rows ? `${L.sub('คนและสถานที่รอบจุดนี้', 'People and places around this point')}<ul class="mk-more">${rows}</ul>` : '') + nearHtml(m, p.near, x => (finite(x.m) ? ` · ${metres(x.m, L)}` : ''))
    + (h ? L.sub(...(p.hood.inside ? ['ย่านที่จุดนี้อยู่', 'The neighbourhood it stands in'] : ['ย่านที่ใกล้ที่สุด', 'The nearest neighbourhood'])) + `<p class="mk-say"><a href="${esc(linkTo('commercialdistrict', province, lang, `f.neighborhood=${encodeURIComponent(h[0])}`))}">${L.t(h[1], h[2] || h[1])}</a>${finite(h[6]) ? ` ${level5(h[6], L(`ระดับราคา ${num(h[6])}/100`, `price level ${num(h[6])}/100`))}` : ''}</p>` : ''),
    source(m, [id, ...(p.homes ? ['resident'] : []), ...p.around.filter(x => x.n).map(x => x.id)], reach <= m.points.edgeM ? L('ระยะเส้นตรง', 'Straight-line distances') : m.points.edgeM ? L(`ระยะเส้นตรง นอกจังหวัดนับถึง ${metres(m.points.edgeM, L)}`, `Straight-line distances, up to ${metres(m.points.edgeM, L)} beyond the province line`) + (m.points.edgeFar[id] >= reach ? L(` (${m.name}นับครบ)`, ` (all ${m.name.toLowerCase()})`) : '') : L('ระยะเส้นตรง นับเฉพาะในจังหวัดเดียวกัน', 'Straight-line distances, places of the same province only')));
}
function insideBlock(m) {
  const {point: {venue: v}, own, L, lang, index, id, cfg, num, unit, province} = m, words = L.of(own?.building), list = Object.entries({...v?.[7], ...(own?.inside ? {[id]: own.inside} : {})}).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), same = own?.inside || v?.[7]?.[id] || 0;
  return !v && !words ? '' : block(m, 'inside', '', (words ? `<p class="mk-say">${esc(words)}</p>` : '') + (v ? hero(`${num(v[6])} ${L('ร้าน', 'stores')}`, `${L.t('ในรายชื่อของ', 'on the list of')} <a href="${esc(linkTo('shoppingcenter', province, lang, `e=venue:${encodeURIComponent(v[0])}`))}">${L.t(v[1], v[2] || v[1])}</a>`)
    + (same || m.points.venues.some(x => x[7]?.[id]) ? `<p class="mk-say">${same ? L.t(`${cfg.th}ในศูนย์นี้ ${num(same)} ${unit(same)}`, `${num(same)} ${unit(same)} in this centre`) : L.t(`ยังไม่พบ${cfg.th}ในรายชื่อของศูนย์นี้`, `No ${m.name} on this centre’s list`)}</p>` : '') + rowsHtml('', list.slice(0, 8).map(([k, n]) => [esc(OTHER[k] ? L(...OTHER[k]) : setName(index, k, L) || k), n / list[0][1], num(n), '', k === id])) : ''), v ? source({...m, boundary: ''}, ['shoppingcenter']) : '');
}
/** The lists for a point. A gap is claimed only where nearly the whole register has a point (`loose` is false). */
export function pointVerdict(m) {
  const {point: {rivals: r, near, around, none}, points, cfg, id, L, reach, num, unit, own, loose, name} = m, X = LIMITS, v = verdict(), d = metres(reach, L), sure = !loose && proven(cfg, own), here = near.filter(x => x.n), market = cfg.mode === 'market' && !none, lead = others(m, r.n), rest = p => L(`ใน ${d} ${among(m, p)}`, `within ${d}, ${among(m, p)}`), top = market && r.n && r.p >= X.upper && (!loose || m.point.total >= m.registered / 2);
  if (market && !r.n && sure && here.length >= X.neighbours) v.say('opportunity', 'near', 'around', 0.8 + here.length / 20, `${num(here.length)} ${L('อย่าง', 'kinds')}`, L(`ที่มักอยู่ใกล้${name}มีใน ${d} แต่ยังไม่มี${name}อื่น`, `of place that usually stand near are within ${d}, with no other ${name}`));
  else if (market && !loose && r.n && r.p <= X.lower) v.say('opportunity', 'count', 'around', 0.5, lead, rest(r.p));
  else if (market && !r.n && !sure) v.say('risk', 'check', 'around', 0.3, lead, L(`ใน ${d} ตรวจของจริงก่อน`, `within ${d}: check on site first`));
  if (top) v.say('obstacle', 'count', 'around', (r.p - X.upper) / 20 + 0.4, lead, rest(r.p));
  // the draws: people where a register counts them, else the places that bring them
  const wants = cfg.core && [...(cfg.core.day || []), ...(cfg.core.price || [])], word = x => aroundWord(x, m), weight = x => (x.p - X.upper) / 40 + (x.w > 0 ? 0.05 : 0);
  const draws = around.filter(x => (x.w ? x.w >= X.crowd : x.n >= (/^[ut]/.test(x.id) ? 1 : X.tier)) && x.p >= X.upper && (wants ? wants.includes(x.group) || wants.includes(BRINGS[x.id]?.[0]) : x.w > 0)).sort((a, b) => weight(b) - weight(a)).slice(0, X.shown);
  for (const x of draws) {
    v.say('opportunity', `day-${x.id}`, 'around', weight(x), `${num(x.w || x.n)} ${word(x)}`, rest(x.p));
    if (x.w >= 500 && x.n > 1 && x.top / x.w >= X.single && x.group !== 'rm') v.say('risk', 'single', 'around', x.top / x.w / 2, whole(x.top / x.w), L(`ของ${word(x)}ใน ${d} อยู่ที่เดียว จุดนี้จึงขึ้นกับที่นั่น`, `of the ${word(x)} within ${d} are at one place: this point depends on it`));
  }
  const live = m.point.homes, homely = market && cfg.core?.ages && live?.say >= X.crowd;
  if (homely && !loose && live.places > 1 && live.perP >= X.upper) v.say('opportunity', 'homes', 'around', (live.perP - X.upper) / 30 + 0.2, L(`≈ ${num(live.per)} คน`, `≈ ${num(live.per)} people`), L(`อาศัยอยู่ต่อ${name} 1 ${unit(1)} ${rest(live.perP)}`, `live here for each ${unit(1)} ${rest(live.perP)}`));
  else if (homely && live.p >= X.upper) v.say('opportunity', 'homes', 'around', (live.p - X.upper) / 40, L(`≈ ${num(live.say)} คน`, `≈ ${num(live.say)} people`), L(`อาศัยอยู่ ${rest(live.p)}`, `live ${rest(live.p)}`));
  else if (market && cfg.core?.ages && live && live.p != null && live.p <= X.lower) v.say('risk', 'homes', 'around', (X.lower - live.p) / 40 + 0.1, live.say ? L(`≈ ${num(live.say)} คน`, `≈ ${num(live.say)} people`) : L('ไม่ถึง 10 คน', 'Under 10 people'), L(`อาศัยอยู่ ${rest(live.p)}`, `live ${rest(live.p)}`));
  comingLines(v, m);
  sharedLines(v, m, r.n, L(`ใน${m.area}`, ` in ${m.area}`));
  const all = top ? atEveryPlace(points, id, id, reach) : [], k = r.n - all[Math.floor((all.length * X.upper) / 100)] + 1;
  return v.done(top && !cfg.lasting && k > 0 && k <= r.n / 3 ? L(`${name}${m.self ? 'อื่น' : ''}ใน ${d} ลดลงราว ${num(k)} ${unit(k)}`, `there are about ${num(k)} fewer ${m.self ? 'other ' : ''}${unit(k)} within ${d}`) : '');
}

/* --- the reader of a page --- */

const isPoint = v => finite(v?.lon) && finite(v?.lat);
/** What the page's market section reads now: the area or the point on screen (js/shell/keep.js keeps it). */
let onScreen = null;
export const viewNow = () => over || onScreen;
/** What lies over the view (an open neighbourhood of a business, js/shell/zones.js): it is what a reader keeps and compares. */
let over = null;
export const setViewOver = v => { over = v; };
const addressOf = (province, level, code) => (!code ? '' : String(code).includes('/') ? String(code) : `${province}/${level}/${code}`);

/**
 * One reader per page: `fetchJSON(url)` is the page's own loader, `dataset` the demo's path, `tag` its cache tag, `nameOf(at)`
 * its names {n, e} of an area the packs do not hold, `onOpen(at)` opens an area without leaving the page. A view is an area
 * {code: 'TH' | 'KKN' | 'KKN/D/4001' | 'KKN/S/400101', own: {brands: [[name, n], …], also}} or a point {lon, lat, province,
 * district, subdistrict, venueId, hoodId, own: {building, also}}. `ensure(view)` loads what it needs, `sectionHTML` and
 * `placeHTML` write it, `headline` gives one sentence or '', `mount(panel, view)` does all of it in a page, with a strip under
 * the page's own answer that says what the section found and leads there.
 */
export function createMarket({fetchJSON = url => fetch(url).then(r => { if (!r.ok) throw new Error(`${r.status} ${url}`); return r.json(); }), base = MARKET_BASE, dataset, lang = LANG, wait = 30000, tag = '', nameOf: pageName = null, onOpen = null} = {}) {
  const files = new Map(), L = wordsIn(lang), chosen = {reach: null, group: null}, pointer = createPointer({lang}), INDEX = 'market/index.json', COUNTRY = 'market/TH.json';
  /** One file, asked for once; late is failed for the reader and kept when it comes. */
  function file(path, decode) {
    const old = files.get(path);
    if (old && old.state !== 'failed') return old.promise;      // a file the site does not hold is not asked for again
    const f = {state: 'loading', value: null}, got = Promise.resolve().then(() => fetchJSON(`${base}data/${path}${tag ? `?v=${tag}` : ''}`)).then(json => { f.value = decode(json); f.state = 'ready'; });
    files.set(path, f);
    let timer;
    return (f.promise = Promise.race([got, new Promise((_, no) => { timer = setTimeout(() => no(new Error('late')), wait); })])
      .catch(e => { if (f.state !== 'ready') { f.state = e?.status === 404 || /\b404\b/.test(e?.message) ? 'absent' : 'failed'; globalThis.console?.warn('market', path, e?.message || e); } }).then(() => { clearTimeout(timer); return f.state === 'ready'; }));
  }
  const ready = path => (files.get(path)?.state === 'ready' ? files.get(path).value : null), checked = key => json => { if (json?.schema !== MARKET_SCHEMA || !json[key]) throw new Error(`not ${MARKET_SCHEMA}`); return json; };
  const provinceOf = v => placeOf(isPoint(v) ? v.province : v.code)?.province, packOf = v => (isPoint(v) || v.code.includes('/') ? `market/areas/${provinceOf(v)}.json` : COUNTRY), pointsPath = v => `market/points/${provinceOf(v)}.json`;
  const needs = v => [[INDEX, checked('datasets')], [packOf(v), checked('areas')], ...(isPoint(v) ? [[pointsPath(v), decodePoints]] : [])], known = v => (isPoint(v) ? placeOf(v.province)?.level === 'P' : Boolean(placeOf(v?.code)));
  const absent = () => files.get(INDEX)?.state === 'absent', stateOf = v => { const s = known(v) ? needs(v).map(([p]) => (files.get(p)?.state || 'idle').replace('absent', 'failed')) : ['none']; return ['failed', 'loading', 'idle', 'none'].find(x => s.includes(x)) || 'ready'; };
  const settings = () => ready(INDEX)?.datasets?.[dataset], trendIds = () => (settings()?.trends || []).filter(id => !LEADS[id] && id !== 'population').slice(0, 3), record = (pack, at) => openRecord(pack?.areas?.[at], ready(INDEX), placeOf(at)?.level);

  /** The packs a view cannot be read without; then, quietly, the extras. */
  async function need(v) {
    if (!known(v)) return false;
    const ok = (await Promise.all(needs(v).map(([p, decode]) => file(p, decode)))).every(Boolean);
    return ok && Boolean(isPoint(v) || ready(packOf(v)).areas[v.code]);
  }
  const more = v => (isPoint(v) ? [[homesPath(provinceOf(v)), decodeHomes]] : [...trendIds().map(id => [`trend/${id}.json`, json => trendFromPack(json, id)]), ...(settings()?.mode === 'service' ? [[COUNTRY, checked('areas')]] : [])]).concat(v.skip?.includes('ahead') ? [] : [[COMING_PATH, decodeComing]]), extras = v => Promise.all(more(v).map(([p, decode]) => file(p, decode)));
  /** Everything the answer rests on is in, or will not come. */
  const settled = v => stateOf(v) === 'ready' && more(v).every(([p]) => /ready|failed|absent/.test(files.get(p)?.state));
  const ensure = async v => (await need(v)) && (await extras(v), true);

  function model(v) {
    const cfg = settings(), pack = v && stateOf(v) === 'ready' && ready(packOf(v)), index = ready(INDEX);
    if (!pack || !cfg) return null;
    const at = isPoint(v) ? [addressOf(v.province, 'S', v.subdistrict), addressOf(v.province, 'D', v.district), v.province].find(a => pack.areas[a]) : v.code, packed = record(pack, at), rec = packed && finite(v.own?.count) ? {...packed, c: {...packed.c, [dataset]: v.own.count}} : packed;
    if (!rec) return null;
    const {level, province} = placeOf(at), own = v.own || null, noun = areaNoun(level, province, lang), num = x => numberText(finite(x) && x % 1 && Math.abs(x) >= 10 ? Math.round(x) : x, lang), unit = n => L(cfg.unitTh || 'แห่ง', unitFor(n, cfg.unitEn || 'places', 'en')), above = province || 'TH';
    const recAt = a => record(pack.areas[a] ? pack : ready(COUNTRY), a), nameOf = a => (a === 'TH' ? L('ทั้งประเทศ', 'Thailand') : areaName(a, recAt(a) || pageName?.(a), lang)), similar = c => (level === 'P' ? c : `${index.provinces?.[String(c).slice(0, 2)]}/${level}/${c}`);
    const ages = agesOf(rec, cfg), apart = Boolean(cfg.apart?.provinces.includes(province)), rivals = rivalsOf(rec, index, level, dataset, own, apart), week = weekOf(rec, index, level), area = areaName(at, rec, lang), trends = trendRows(trendIds().map(id => ready(`trend/${id}.json`)).filter(Boolean), above, lang);
    const m = {skip: v.skip || [], answers: v.answer !== false, index, rec, level, cfg, id: dataset, at, province, noun, many: peerNoun(level, 'en'), name: L(cfg.th, cfg.unitEn || 'places'), own, L, lang, num, unit, nameOf, area, where: area, month: index.month, ages, rivals, week, trends, alike: rec.s?.length || 20,
      parent: recAt(level === 'S' ? `${province}/D/${at.slice(-6, -2)}` : level === 'D' ? province : ''), tiles: peopleTiles(rec, index, level, cfg), group: chosen.group || leadGroup(cfg, ages), best: bestHours(week, cfg.hours), prices: priceSignals(rec, index, level, cfg, lang), near: nearOf(rec, index, level, cfg), brands: brandsOf(own, rivals.n),
      home: householdOf(recAt(above), index), spend: spendOf(rec, recAt(above), index, cfg), load: cfg.mode === 'service' && !apart ? loadOf([...new Set([at, above, 'TH'])].map(a => ({at: a, rec: a === at ? rec : recAt(a)})).filter(x => x.rec), dataset, cfg, lang) : null,
      names: (rec.s || []).slice(0, 3).map((c, i) => { const a = similar(c), n = rec.sn?.[i]; return {at: a, name: n ? areaName(a, {n: n[0], e: n[1]}, lang) : nameOf(a), href: `?at=${a}${lang === 'en' ? '&lang=en' : ''}`}; }).filter(x => x.name),
      boundary: level === 'TH' ? '' : L(`ขอบเขต${noun} CityMETER`, `${noun[0].toUpperCase()}${noun.slice(1)} boundaries: CityMETER`)};
    if (isPoint(v)) {
      const points = ready(pointsPath(v)), reaches = [...new Set(cfg.reachM || [500, 1000, 3000])].sort((a, b) => a - b), reach = reaches.includes(chosen.reach) ? chosen.reach : cfg.reach || Math.max(1000, cfg.reachM?.[0] || 0), knows = d => packed.c?.[d] !== null, point = pointModel({index, points, place: v, id: dataset, reach, homes: ready(homesPath(province)), knows}), registered = countOf(recAt(province), dataset) || 0;
      const [place, grid] = [point.venue, point.hood?.h].map(x => [x, weekOfDigits(x?.[8])]).find(x => x[1]) || [];
      Object.assign(m, {points, reach, reaches, point, registered, self: v.self !== false, beyond: !knows(dataset), loose: cfg.grade === 'C' || !knows(dataset) || point.total < registered * LIMITS.pinned}, grid && {week: grid, best: bestHours(grid, cfg.hours), where: L(place[1], place[2] || place[1])});
    }
    Object.assign(m, {coming: v.skip?.includes('ahead') ? null : comingAt(ready(COMING_PATH), isPoint(v) ? {lon: v.lon, lat: v.lat, province, district: String(v.district || '')} : {code: at}), at3: isPoint(v) ? {lon: v.lon, lat: v.lat} : null, pressed: pointer.now()});
    m.verdict = isPoint(v) ? pointVerdict(m) : verdictOf(m);
    return m;
  }

  const shell = (title, side, body, busy = false) => `<section class="panel-section mk" aria-labelledby="mk-title"${busy ? ' aria-busy="true"' : ''}><div class="section-heading"><h3 id="mk-title" tabindex="-1">${ico('area')}${esc(title)}</h3>${side ? `<span class="hint">${esc(side)}</span>` : ''}</div>${body}</section>`;
  const kind = kindOf(dataset), keysOf = v => (isPoint(v) ? ['around', 'week', 'change', 'ahead'] : ['who', 'price', ...(kind === 'base' ? [] : ['rivals']), 'week', 'change', 'ahead']).filter(k => !v.skip?.includes(k));
  const titleOf = v => { const shop = kind !== 'service' && kind !== 'base'; return L(shop ? 'อ่านตลาด' : 'อ่านพื้นที่', shop ? 'Reading the market' : 'Reading the area') + (isPoint(v) ? L('รอบจุดนี้', ' around this point') : L(shop ? 'ที่นี่' : 'นี้', ' here')); };
  const jump = k => { const [icon, , , th, en] = partOf(k, settings()); return `${ico(icon)}<span>${L.t(th, en)}</span>`; };
  function waiting(v) {
    const s = stateOf(v);
    return s === 'failed' ? shell(titleOf(v), '', `<p class="mk-say">${L.t('โหลดส่วนนี้ไม่สำเร็จ ส่วนอื่นของหน้ายังใช้ได้', 'This part did not load; the rest of the page works')}</p><button type="button" data-mk="retry">${L.t('ลองอีกครั้ง', 'Try again')}</button>`)
      : s === 'ready' || s === 'none' ? '' : shell(titleOf(v), '', `<p class="mk-sr" role="status">${L.t('กำลังโหลด', 'Loading')}</p><ul class="mk-frame">${keysOf(v).map(k => `<li>${jump(k)}<i></i></li>`).join('')}</ul>`, true);
  }
  const whole5 = (v, m, all, blocks = Object.fromEntries(Object.entries(all).filter(([k, h]) => h && !v.skip?.includes(k)))) => shell(titleOf(v), m.area, `${v.answer === false ? '' : verdictBlock(m)}${Object.keys(blocks).length < 2 ? '' : `<nav class="mk-jump" aria-label="${L.t('ไปที่หัวข้อ', 'Go to a part')}">${Object.keys(blocks).map(k => `<button type="button" data-mk="go" data-value="${k}">${jump(k)}</button>`).join('')}</nav>`}${Object.values(blocks).join('')}${methodHtml(m)}`);
  const html = (v, m) => (!m ? waiting(v) : whole5(v, m, isPoint(v) ? {around: aroundBlock(m), inside: insideBlock(m), week: weekBlock(m), change: changeBlock(m), ahead: aheadBlock(m)} : {who: whoBlock(m), price: priceBlock(m), rivals: rivalBlock(m), week: weekBlock(m), change: changeBlock(m), ahead: aheadBlock(m)}));
  const sectionHTML = v => html(v, model(v)), placeHTML = (v, {reach} = {}) => { if (reach) chosen.reach = Number(reach); return html(v, model(v)); };
  /** The strip: what stands out most for and against, then the way to the section. While that is not known, and where the page answers itself: the way, and what waits there. */
  function peekHTML(v, m = settled(v) ? model(v) : null) {
    const rows = m && v.answer !== false ? [['opportunity'], ['obstacle', 'risk']].map(kinds => strongest(m.verdict, kinds)).filter(Boolean) : [], keys = keysOf(v), year = m && !aheadOf(m.rec, 't') ? L('ที่ผ่านมา', 'the years before') : L(`ถึงปี ${when(AHEAD, 'th')}`, `to ${AHEAD}`), alike = kind === 'base' ? '' : kind === 'shop' ? L('ร้านแบบเดียวกัน', 'similar shops') : L('ที่แบบเดียวกัน', 'similar places');
    const says = {who: L('คน', 'people'), price: L('ราคา', 'prices'), rivals: kind === 'service' ? L('พอกับคนไหม', 'enough for them') : alike, around: [L('คน', 'people'), alike].filter(Boolean).join(' · '), week: L('ช่วงเวลา', 'hours'), change: keys.some(k => k !== 'change' && k !== 'ahead') ? year : L(`จำนวนคน${year}`, `people ${year}`), ahead: m?.coming?.n ? L(`${numberText(m.coming.n, lang)} โครงการ`, `${numberText(m.coming.n, lang)} ${m.coming.n === 1 ? 'project' : 'projects'}`) : ''};
    return `${rows.length ? `<ul class="mk-tops">${rows.map(x => `<li class="is-${x.kind}">${lineHtml(x, `<i class="mk-cue" aria-hidden="true"></i><small>${L.t(...LISTS.find(l => l[0] === x.kind).slice(1))}</small> `)}</li>`).join('')}</ul>` : ''}<button type="button" class="mk-read" data-mk="read"><b>${esc(titleOf(v).replace(/^Reading/, 'Read'))} <span aria-hidden="true">↓</span></b>${rows.length ? '' : `<small>${esc(keys.map(k => says[k]).filter(Boolean).join(' · '))}</small>`}</button>`;
  }
  function headline(v) {
    const m = model(v), all = m ? LISTS.flatMap(([k]) => m.verdict[k]).filter(f => f.id !== 'register' && f.id !== 'check') : [], x = all.find(f => f.id === 'count') || all.sort((a, b) => b.strength - a.strength)[0];
    return x ? `${m.area}: ${[x.pre, x.lead, x.line].filter(Boolean).join(' ')}` : '';
  }

  /* the parts that touch the page: the section, and the strip that says it is there */
  let host = null, strip = null, seen = null, back = null, scroller = null, view = null, shown = '', soon = false, late = false, opened = false;
  const keyOf = v => JSON.stringify(v), light = () => Boolean(navigator.connection?.saveData || document.documentElement.dataset.lean);
  /** New words in an element; the focus stays on the control or the heading that had it. */
  function write(el, text) {
    const on = el.contains(document.activeElement) ? document.activeElement : null, {mk, value} = on?.closest('[data-mk]')?.dataset || {}, same = mk ? `[data-mk="${mk}"]${value ? `[data-value="${value}"]` : ''}` : on?.id ? `#${on.id}` : '';
    el.innerHTML = text;
    if (same) el.querySelector(same)?.focus({preventScroll: true});
  }
  /** The strip again. Out of sight above the reader it waits until it is seen, so that nothing on the screen moves. */
  function peek(m = model(view), now = false) {
    late = !now && strip.getBoundingClientRect().bottom < scroller.getBoundingClientRect().top;
    if (!late) write(strip, stateOf(view) === 'ready' && !m ? '' : peekHTML(view, settled(view) ? m : null));
  }
  function draw(now) { const m = model(view); write(host, html(view, m)); peek(m, now); }
  /** What the strip says is read ahead, once the page has started and the browser is idle; never on a saved connection or a lean page. */
  async function ahead() {
    soon = false;
    const key = shown;
    if (!key || !strip.isConnected) return;
    const got = await ensure(view);
    if (absent()) { host.remove(); strip.remove(); return; }
    if (!got || key !== shown) return;
    if (host.querySelector('[aria-busy]')) draw(); else peek();
  }
  function later() {
    if (soon || light() || view.answer === false || settled(view)) return;
    soon = true;
    const go = () => (globalThis.requestIdleCallback ? requestIdleCallback(ahead, {timeout: 4000}) : setTimeout(ahead, 2000));
    if (performance.getEntriesByName('citymeter:ready').length) go(); else addEventListener('citymeter:ready', go, {once: true});
  }
  async function load() {
    const key = keyOf(view), same = () => key === keyOf(view);
    if (stateOf(view) !== 'ready') { const going = need(view); draw(); await going; if (absent()) { host.remove(); strip.remove(); return; } if (!same()) return; draw(); }
    if (stateOf(view) === 'ready' && (await extras(view)).length && same()) draw();
  }
  function press(event) {
    const b = event.target.closest?.('[data-mk]'), {mk, value, at} = b?.dataset || {};
    if (mk === 'retry') load();
    if (mk === 'reach' || mk === 'group') { chosen[mk] = mk === 'reach' ? Number(value) : value; draw(); }
    if (mk === 'place' && view) {
      // one row on the map at a time, and the same press takes it away; the page is not written again, so open folds stay open
      const was = pointer.now() === value, c = model(view)?.coming, item = c && [...c.ahead.flatMap(([, list]) => list), ...c.late, ...c.past].find(x => x.row.id === value);
      if (was) pointer.clear(); else if (item) pointer.show(item, isPoint(view) ? view : null);
      host.querySelectorAll('[data-mk="place"]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.value === pointer.now())));
    }
    if (mk === 'open' && onOpen && !event.metaKey && !event.ctrlKey && !event.shiftKey) { event.preventDefault(); onOpen(at); }
    const to = mk === 'read' ? host : mk === 'go' ? host.querySelector(`#mk-${value}`) : null;
    if (to) { to.scrollIntoView({block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); to.querySelector('h3, h4')?.focus({preventScroll: true}); }
  }
  /** A block of the page that shows what the section shows stands under it, closed: its heading opens it, and it stays as the reader left it. */
  function closed(block) {
    if (block.compareDocumentPosition(host) & 4) host.after(block);      // 4: the section comes after it
    const head = [...block.children].find(e => e.matches('.section-heading'));
    if (!head) return;                                                   // folded already: the page did not write it again
    const [d, s, rest] = ['details', 'summary', 'div'].map(tag => document.createElement(tag));
    s.append(head); rest.append(...block.childNodes); d.append(s, rest); block.append(d);
    d.className = 'mk-own'; d.open = opened; d.addEventListener('toggle', () => { opened = d.open; });
  }
  /** Call it at the end of the page's own render, every time; `view` null takes the section away. It stands before `before`, else at the end, and loads when it comes near the screen. The strip stands after the block that holds the page's own answer, on an open place between its name and its facts, or after `after`; `fold` names a block of the page that shows the same people. */
  function mount(panel, next, {before = '[data-market], #ctx-trend, .panel-foot', after = '', fold = ''} = {}) {
    onScreen = next && known(next) ? next : null;
    if (!panel || !known(next) || absent()) { host?.remove(); strip?.remove(); shown = ''; return null; }      // absent: this site publishes no market layer
    if (!host) {
      [host, strip] = ['mk-host', 'mk mk-peek'].map(name => { const e = document.createElement('div'); e.className = name; if (lang === 'en') e.dataset.i18nSkip = ''; e.addEventListener('click', press); return e; });
      document.fonts?.load?.('300 20px "CityMETER Market Icons"', '\uE80C').then(l => l.length && host.classList.add('has-icons')).catch(() => {});
      const watch = (run, more) => (typeof IntersectionObserver === 'function' ? new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) run(); }, more) : null);
      seen = watch(() => { seen.disconnect(); load(); }, {rootMargin: '600px'}); back = watch(() => { if (late) peek(); }); back?.observe(strip);
    }
    const mark = [...panel.querySelectorAll(keysOf(next).every(k => k === 'change' || k === 'ahead') && panel.querySelector('#ctx-trend') ? '#ctx-trend' : before)].find(e => !host.contains(e));
    scroller = panel.closest('#panel') || panel.parentElement;
    if (mark?.matches('[data-market]')) mark.append(host); else panel.insertBefore(host, mark ? [...panel.children].find(c => c.contains(mark)) : null);
    const holds = s => [...panel.children].find(c => c !== strip && !c.contains(host) && (c.matches(s) || c.querySelector(s))), own = isPoint(next) ? ['.detail-head', '.aha, .aha-card'] : ['.aha, .aha-card', '.detail-head'], top = after ? holds(after) : holds(own[0]) || holds(own[1]), under = (top?.nextElementSibling === strip ? strip : top)?.nextElementSibling;
    const head = !after && isPoint(next) && holds('.detail-head') ? panel.querySelector('.detail-head') : null;
    let facts = head?.matches('.aha') ? null : [...head?.children || []].find(e => e.matches('h2') || e.querySelector('h2'))?.nextElementSibling;
    while (facts && (facts === strip || facts.matches('p, .chip-list'))) facts = facts.nextElementSibling;
    if (facts) head.insertBefore(strip, facts); else if (under && under !== host) top.after(strip); else strip.remove();
    host.style.setProperty('--mk-top', `${Math.max(0, ...[...scroller.children].filter(e => getComputedStyle(e).position === 'sticky').map(e => e.offsetHeight))}px`);
    if (fold) panel.querySelectorAll(fold).forEach(closed);
    const key = keyOf(next);
    if (key === shown) return host;
    if (keyOf({...next, own: 0}) !== keyOf({...view, own: 0})) { chosen.group = null; pointer.clear(); }
    view = next; shown = key;
    strip.classList.toggle('is-tall', view.answer !== false && !light());
    draw(true);
    if (stateOf(view) === 'ready' || !seen) load(); else { seen.disconnect(); seen.observe(host); later(); }
    return host;
  }
  // What the section found, as pictures first: the cards stand in the strip (js/shell/brief.js).
  const reader = {ensure, sectionHTML, placeHTML, peekHTML, headline, model, state: stateOf, mount(panel, next, options) { const on = mount(panel, next, options); cards.after(panel, on ? next : null); zones.after(panel, on ? next : null); return on; }}, cards = createBrief(reader, {lang});
  // Where this kind of business gathers, and the neighbourhood that is open (js/shell/zones.js).
  const zones = createZones({pack: async (path, decode) => ((await file(path, decode)) ? ready(path) : null), dataset, lang, setView: setViewOver});
  return reader;
}
