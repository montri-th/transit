/**
 * citymeter-shell · the neighbourhoods of one kind of business (0.11.0; further kinds, reasons and clusters 0.13.0).
 *
 * Every shop demo asks the same three questions of its own kind: where do these shops gather, what do they gather with, and
 * where is that place heading? The packs of Administrative Area answer them for the whole country, one file per kind
 * (`data/market/zones/<dataset>.json`, `citymeter-zones/1`; DATA_METHOD.md §23 there). This module puts them on the page:
 *
 *   the section   where the kind gathers in the area on view, what it likes to stand near (against every other business of the
 *                 same district), what its shops have round them that other businesses beside them have less of, what
 *                 customers told a survey, and the places that look the same and have none yet
 *   the sheet     one open neighbourhood: how its shops gather, what stands there, what is changing; `?z=<id>`, with a short
 *                 link of its own (/district/<demo>/<id>), a picture, and a place in the reader's list like any other view
 *   the map       the outline of the open one, or of every one on request
 *
 * Factories and new companies gather over whole subdistricts, not along a street: js/shell/clusters.js says what a cluster of
 * them is, and this module puts it on the page the same way.
 *
 * What stands near is an observation, never a cause; a neighbourhood is not sales, visitors or demand, and the page says so.
 * Pure above the line; the parts that touch the page are below it.
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {LANG} from './i18n.js';
import {numberText, dateLabel, periodLabel} from './trend.js';
import {onAddress, setBeside} from './url.js';
import {setTitleOver} from './title.js';
import {mapNow} from './maplibre-guard.js';
import {roomier} from './camera.js';
import {CLUSTERED, clusterParts, sayChange} from './clusters.js';

export const ZONES_SCHEMA = 'citymeter-zones/1';
/** The kinds that have neighbourhoods of their own: 26 of shops and services, then hospitals, sights, condominiums and housing estates (0.13.0). */
export const ZONED = Object.freeze('apparel bank beautyclinic beautystores camera carservice cinematheatre fitness furniture goldshops grocery hobbystores hotel luxurybrands marketfoodcourt massagespa nail nonbank office opticalshops pet pharmacy playground restaurant salonbarber sportstores touristdestination artsedutainment hospital condominium housingestate'.split(' '));
export const zonesPath = dataset => `market/zones/${dataset}.json`;
export const ZONE_ID = /^Z[0-9a-z]{8}$/;
/** Does the address hold an open neighbourhood? The page then lights every shop it has, not only those of its own first finding. */
export const zoneOpen = () => ZONE_ID.test(new URLSearchParams(globalThis.location?.search || '').get('z') || '');
const toggles = new Set();
/** Runs `changed(open)` when a neighbourhood opens over the view and when the open one closes: the page draws its shops again. */
export function watchZone(changed) { let was = zoneOpen(); toggles.add(open => { if (open !== was) { was = open; changed(open); } }); }
const M_LAT = 110574, M_LON = 111320, RAD = Math.PI / 180, HASH = '0123456789bcdefghjkmnpqrstuvwxyz';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const record = (fields, row) => Object.fromEntries(fields.map((k, i) => [k, row[i]]));

/** zones/<dataset>.json → the same with every row as a record, and `byId`. */
export function decodeZones(json) {
  if (json?.schema !== ZONES_SCHEMA || !json.zones) throw new Error(`not ${ZONES_SCHEMA}`);
  const zones = json.zones.map(r => record(json.fields, r)), openings = (json.openings || []).map(r => record(json.openFields, r));
  return {...json, zones, openings, likes: (json.likes?.rows || []).map(r => record(json.likes.fields, r)), said: (json.said || []).map(([slot, th, en, source, year, url]) => ({slot, th, en, source, year, url})),
    why: json.why ? {...json.why, rows: json.why.rows.map(r => record(json.why.fields, r))} : null, asked: (json.asked || []).map(([slot, th, en, whom, source, year, countryTh, countryEn, url]) => ({slot, th, en, whom, source, year, countryTh, countryEn, url})), byId: new Map(zones.map(z => [z.id, z]))};
}

/** An encoded polyline ([lat, lon], steps of 0.00001°) as a closed ring [[lon, lat], …]. */
export function decodeRing(text) {
  const out = [], at = [0, 0]; let i = 0, k = 0;
  while (i < text.length) {
    let shift = 0, v = 0, c;
    do { c = text.charCodeAt(i++) - 63; v |= (c & 31) << shift; shift += 5; } while (c >= 32);
    at[k] += v & 1 ? ~(v >> 1) : v >> 1;
    if (k) out.push([at[1] / 1e5, at[0] / 1e5]);
    k = 1 - k;
  }
  return [...out, out[0]];
}
/** The outline of a neighbourhood, closed: [[lon, lat], …]. */
export const ringOf = zone => (zone.line ||= decodeRing(zone.ring));
const metres = (ax, ay, bx, by) => Math.hypot((ax - bx) * M_LON * Math.cos(ay * RAD), (ay - by) * M_LAT);
const inside = (ring, x, y) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, ay] = ring[i], [bx, by] = ring[j]; if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c; } return c; };

/** The neighbourhood a point stands in, else the nearest one: {zone, m, within}. null when there is none. */
export function zoneAt(data, lon, lat) {
  let best = null;
  for (const zone of data.zones) {
    const m = metres(zone.lon, zone.lat, lon, lat);
    if (m < 1600 && inside(ringOf(zone), lon, lat)) { if (!best?.within || m < best.m) best = {zone, m, within: true}; } else if (!best?.within && (!best || m < best.m)) best = {zone, m, within: false};
  }
  return best;
}

/** The neighbourhood an address names. An id is the place in letters, so an id of an earlier round still finds the one that stands there now. */
export function zoneOf(data, id) {
  if (!ZONE_ID.test(id || '')) return null;
  if (data.byId.has(id)) return data.byId.get(id);
  const at = placeOfId(id), near = at && zoneAt(data, ...at);
  return near && near.m < 600 ? near.zone : null;
}
/** [lon, lat] of an id: the place in letters. */
export function placeOfId(id) {
  let lo = [-180, -90], hi = [180, 90], even = true;
  for (const ch of id.slice(1)) { const v = HASH.indexOf(ch); if (v < 0) return null; for (let b = 4; b >= 0; b--) { const i = even ? 0 : 1, mid = (lo[i] + hi[i]) / 2; if ((v >> b) & 1) lo[i] = mid; else hi[i] = mid; even = !even; } }
  return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
}

/** The rows of an area: 'TH', 'CRI', 'CRI/D/5701', 'CRI/S/570101'. */
export function inArea(rows, at) {
  const [p, level, code] = String(at || 'TH').split('/');
  return p === 'TH' ? rows : rows.filter(z => z.province === p && (!level || (level === 'D' ? z.district === code : level === 'S' ? z.subdistrict === code : true)));
}

/* ---------- the words ---------- */
const WHAT = {
  centre: ['ในศูนย์การค้า', 'in a shopping centre', 'ศูนย์การค้า', 'a shopping centre'], market: ['ใกล้ตลาดใน 300 ม.', 'within 300 m of a market', 'ตลาด', 'a market'], station: ['ใกล้สถานีรถไฟฟ้าใน 500 ม.', 'within 500 m of a rail station', 'สถานีรถไฟฟ้า', 'a rail station'],
  hospital: ['ใกล้โรงพยาบาลใน 400 ม.', 'within 400 m of a hospital', 'โรงพยาบาล', 'a hospital'], university: ['ใกล้มหาวิทยาลัยใน 500 ม.', 'within 500 m of a university', 'มหาวิทยาลัย', 'a university'], school: ['ใกล้โรงเรียนใหญ่ใน 400 ม.', 'within 400 m of a large school', 'โรงเรียนใหญ่', 'a large school'],
  sights: ['ใกล้ที่เที่ยวใน 300 ม.', 'within 300 m of a sight', 'ที่เที่ยว', 'a sight'], hotels: ['ย่านที่พัก 10 แห่งขึ้นไปใน 500 ม.', 'where ten hotels or more stand within 500 m', 'ที่พักหลายแห่ง', 'many hotels'], offices: ['ใกล้อาคารสำนักงาน 2 แห่งขึ้นไปใน 500 ม.', 'with two office buildings or more within 500 m', 'อาคารสำนักงาน', 'office buildings'],
  factories: ['ใกล้โรงงานที่มีคนงานรวม 1,000 คนขึ้นไปใน 1.5 กม.', 'with factories of 1,000 workers or more within 1.5 km', 'โรงงาน', 'factories'], road: ['ติดถนนใหญ่ใน 60 ม.', 'within 60 m of a main road', 'ถนนใหญ่', 'a main road'], homes: ['มีคนอาศัย 15,000 คนขึ้นไปใน 1 กม.', 'with 15,000 residents or more within 1 km', 'บ้านคนจำนวนมาก', 'many homes'],
  street: ['', '', '', '']};
const say = (what, i, lang) => (WHAT[what] || WHAT.street)[lang === 'en' ? i * 2 + 1 : i * 2];
/** What one of a kind is called in a neighbourhood: a register may count its rows as “entries”, a street holds shops. */
const UNIT = {bank: ['สาขา', 'branches'], nonbank: ['สาขา', 'branches'], fitness: ['สาขา', 'clubs'], hotel: ['ที่พัก', 'places to stay'], office: ['อาคาร', 'buildings'], carservice: ['ศูนย์บริการ', 'service centres'], marketfoodcourt: ['แห่ง', 'places'], cinematheatre: ['แห่ง', 'venues'], playground: ['แห่ง', 'places'], beautyclinic: ['คลินิก', 'clinics'],
  touristdestination: ['แห่ง', 'sights'], artsedutainment: ['แห่ง', 'places'], hospital: ['แห่ง', 'hospitals'], condominium: ['โครงการ', 'condominiums'], housingestate: ['โครงการ', 'estates']};
export const unitOf = (dataset, lang) => (UNIT[dataset] || ['ร้าน', 'shops'])[lang === 'en' ? 1 : 0];
const NAMED = {estate: ['นิคมอุตสาหกรรม', 'industrial estate'], centre: ['ศูนย์การค้า', 'centre'], market: ['ตลาด', 'market'], station: ['สถานี', 'station'], hospital: ['โรงพยาบาล', 'hospital'], university: ['มหาวิทยาลัย', 'university']};

/** Where a name comes from. Only `r` is a neighbourhood of the central registry; the others are drafts that borrow the name of what stands there. */
const NAME_BY = {c: ['ชื่อร่าง เรียกตามศูนย์การค้าที่อยู่ในย่าน', 'Draft name, after the centre that stands here'], m: ['ชื่อร่าง เรียกตามตลาดที่ใกล้สุด', 'Draft name, after the nearest market'], s: ['ชื่อร่าง เรียกตามสถานีที่ใกล้สุด', 'Draft name, after the nearest station'], w: ['ชื่อร่าง เรียกตามถนน', 'Draft name, after the street'], a: ['ชื่อร่าง เรียกตามตำบลหรือแขวง', 'Draft name, after the subdistrict'], p: ['ชื่อร่าง เรียกตามโรงพยาบาลที่ใหญ่สุดในย่าน', 'Draft name, after its largest hospital']};

/** Everything the page says of one neighbourhood. Pure: {name, lead, gather, stands, places, beside, people, change, soon, brands}. */
export function readZone(data, zone, {lang = 'th', cfg = null, nameOf = x => x} = {}) {
  const L = (th, en) => (lang === 'en' ? en : th), num = v => numberText(v, lang), many = unitOf(data.dataset, lang), called = z => (lang === 'en' && z.nameEn) || z.name;
  const span = zone.span, like = data.likes.find(l => l.what === zone.how), th = cfg?.th || '', kind = L(th, cfg?.en || '');
  const wide = span < 40 ? L('ในที่เดียวกัน', 'at one spot') : L(`ในระยะราว ${num(span)} ม.`, `over about ${num(span)} m`);
  const lead = {n: num(zone.shops), what: `${many}${zone.brands ? L(` · ${num(zone.brands)} แบรนด์`, ` · ${num(zone.brands)} brands`) : ''}`, wide};
  const gather = zone.how === 'centre' ? L(`${zone.inCentre}% อยู่ในศูนย์การค้า ไม่ได้เรียงกันตามถนน`, `${zone.inCentre}% stand inside a centre, not along a street`)
    : zone.how === 'street' ? (zone.brands == null ? L('อยู่ใกล้กันเอง ไม่มีตลาด ศูนย์การค้า หรือสถานที่ใหญ่แห่งใดอยู่ใกล้เกินครึ่ง', 'They stand near each other: no market, centre or other large place is near most of them')
      : L(`เรียงกันเองตามถนนและซอย ไม่ได้อยู่ใกล้ตลาด ศูนย์การค้า หรือสถานที่ใหญ่แห่งใดเกินครึ่ง`, 'They line ordinary streets: no market, centre or other large place is near most of them'))
      : L(`เกินครึ่ง${/^(มี|ย่าน)/.test(say(zone.how, 0, 'th')) ? 'อยู่ตรงที่' : 'อยู่'}${say(zone.how, 0, 'th').replace(/^ย่าน/, 'เป็นย่าน')}`, `More than half stand ${say(zone.how, 0, 'en')}`);
  const norm = like && like.sure && like.lift >= 1.15 ? L(`ทั่วประเทศ ${Math.round(like.share * 100)}% ของ${th}อยู่${say(like.what, 0, 'th')} ธุรกิจอื่นในอำเภอเดียวกัน ${Math.round(like.expected * 100)}%`, `Across the country ${Math.round(like.share * 100)}% of ${kind.toLowerCase()} stand ${say(like.what, 0, 'en')}, against ${Math.round(like.expected * 100)}% of other businesses in the same districts`) : '';
  const places = zone.anchors.map(([k, name, en, m]) => ({kind: L(...NAMED[k]), name: (lang === 'en' && en) || name, m: num(m)}));
  const beside = zone.beside.map(([id, n]) => ({id, name: nameOf(id), n: num(n)}));
  const change = sayChange(zone.change, zone.province, lang);
  const soon = zone.soon.map(([name, en, line, lineEn]) => L(`สถานี${name} (${line}) กำลังก่อสร้างใน 1 กม.`, `${en || name} station (${lineEn || line}) is being built within 1 km`));
  return {id: zone.id, name: called(zone), draft: NAME_BY[zone.by] ? L(...NAME_BY[zone.by]) : '', lead, gather, norm, places, beside, people: zone.people ? L(`คนอาศัยราว ${num(zone.people)} คนใน 1 กม.`, `about ${num(zone.people)} people live within 1 km`) : '', change, soon, brands: zone.top.map(([b, n, en]) => ({name: lang === 'en' ? en || b.split(' / ').find(x => !/[ก-๙]/.test(x)) || b : b, n: n ? num(n) : ''})), hood: zone.hood || ''};
}

/** (0.15.0) How far the register of a kind reaches when it is drawn on one sheet of a map (`covers.box`): beyond its edge the neighbourhoods are those of chains, and «none here» is not known. '' for every other kind. */
export function sayEdge({lang = 'th', cfg = null} = {}) {
  const c = cfg?.covers;
  return !c?.box ? '' : lang === 'en' ? c.en.charAt(0).toUpperCase() + c.en.slice(1) : c.th;
}

/** One line about how the kind gathers with its own. */
export function sayGathering(data, {lang = 'th', cfg = null} = {}) {
  const L = (th, en) => (lang === 'en' ? en : th), g = data.gather || {}, th = cfg?.th || '', en = cfg?.en || 'These shops', at = g.ratio ? g.ratio[2] : null, times = at ? (Math.round(at * 10) / 10).toFixed(1).replace(/\.0$/, '') : '';
  if (g.how === 'gathers') return L(`${th}เกาะกลุ่มกันเอง: รอบแต่ละแห่ง ช่วง 75–150 ม. มีพวกเดียวกัน ${times} เท่าของที่ควรมี และยังมากกว่าปกติไปถึง ${numberText(g.reachM, lang)} ม.`, `${en} gather with their own kind: 75–150 m from each there are ${times} times as many as expected, and still more than usual ${numberText(g.reachM, lang)} m away`);
  if (g.how === 'apart') return L(`${th}เว้นระยะจากพวกเดียวกัน: รอบแต่ละแห่ง ช่วง 75–150 ม. มีพวกเดียวกัน ${times} เท่าของที่ควรมี จึงกระจุกเฉพาะตรงที่คนหนาแน่น`, `${en} keep apart from their own kind: 75–150 m from each there are ${times} times as many as expected, so they gather only where people do`);
  if (g.how === 'like others') return L(`${th}ไม่ได้เกาะพวกเดียวกันมากกว่าธุรกิจอื่น กระจุกตรงที่ร้านอื่นก็อยู่`, `${en} do not gather with their own kind more than other businesses do`);
  return L(`${th}มีพิกัดน้อย ยังบอกไม่ได้ว่าเกาะกลุ่มกันไหม`, `Too few ${en.toLowerCase()} have a position to say whether they gather`);
}

/** What a shop has round it: measure → [Thai, English, unit th, unit en, digits]. A share is said in per cent. */
const ROUND = {people: ['คนอาศัยใน 1 กม.', 'People living within 1 km'], density: ['คนต่อ ตร.กม. ของตำบล', 'People per sq km of the subdistrict'], young: ['คนอายุ 15–24 ปีในตำบล', 'Aged 15–24 in the subdistrict', '%'], working: ['คนอายุ 25–44 ปีในตำบล', 'Aged 25–44 in the subdistrict', '%'], old: ['คนอายุ 60 ปีขึ้นไปในตำบล', 'Aged 60 or more in the subdistrict', '%'],
  growth: ['คนในทะเบียนของตำบลตั้งแต่ ธ.ค. 2561', 'Registered people of the subdistrict since December 2018', '±%'], students: ['นักเรียนใน 1 กม.', 'School students within 1 km'], beds: ['เตียงโรงพยาบาลใน 1 กม.', 'Hospital beds within 1 km'], workers: ['คนงานโรงงานใน 3 กม.', 'Factory workers within 3 km'], offices: ['อาคารสำนักงานใน 1 กม.', 'Office buildings within 1 km'],
  companies: ['บริษัทตั้งใหม่ต่อ ตร.กม. ของตำบล ตั้งแต่ปี 2565', 'New companies per sq km of the subdistrict since 2022'], rooms: ['ห้องพักโรงแรมใน 1 กม.', 'Hotel rooms within 1 km'], sightsNear: ['ที่เที่ยวใน 1 กม.', 'Sights within 1 km'], condos: ['คอนโดใน 1 กม.', 'Condominiums within 1 km'], plots: ['บ้านในโครงการจัดสรรใน 2 กม.', 'Homes of housing estates within 2 km'],
  market: ['อยู่ใกล้ตลาดใน 300 ม.', 'Within 300 m of a market', '%'], station: ['อยู่ใกล้สถานีรถไฟฟ้าใน 500 ม.', 'Within 500 m of a rail station', '%'], road: ['ติดถนนใหญ่ใน 60 ม.', 'Within 60 m of a main road', '%'], university: ['อยู่ใกล้มหาวิทยาลัยใน 500 ม.', 'Within 500 m of a university', '%']};
/**
 * What the shops of a kind have round them that other businesses beside them have less of (the pack's `why`): each shop is set
 * against two businesses of another kind, in its own district and like it inside or outside a shopping centre. The rows whose
 * middle values differ, the clearest first, then the one that is less, if any. Pure: {title, rows, note} or null.
 */
export function readWhy(data, {lang = 'th', cfg = null, most = 4} = {}) {
  const w = data.why, L = (th, en) => (lang === 'en' ? en : th), th = cfg?.th || '', en = (cfg?.en || 'these shops').toLowerCase();
  if (!w) return null;
  const plain = v => numberText(Math.abs(v) >= 100 ? Number(v.toPrecision(2)) : Math.abs(v) >= 10 ? Math.round(v) : Math.round(v * 10) / 10, lang), told = (v, unit) => (unit === '±%' ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${plain(Math.abs(v))}%` : `${plain(v)}${unit || ''}`);
  const rows = w.rows.filter(r => ROUND[r.what] && told(r.mine, ROUND[r.what][2]) !== told(r.others, ROUND[r.what][2])).map(r => { const top = Math.max(Math.abs(r.mine), Math.abs(r.others), 1e-9); return {what: r.what, more: r.more > 0, text: L(ROUND[r.what][0], ROUND[r.what][1]), mine: told(r.mine, ROUND[r.what][2]), others: told(r.others, ROUND[r.what][2]), own: Math.abs(r.mine) / top, other: Math.abs(r.others) / top}; });
  const kept = [...rows.filter(r => r.more).slice(0, most), ...rows.filter(r => !r.more).slice(0, 1)];
  return {title: L(`รอบ${th}มีอะไรต่างจากธุรกิจอื่น`, `What ${en} have round them that others have not`), rows: kept, note: kept.length
    ? L(`เทียบ ${numberText(w.shops, lang)} แห่งกับธุรกิจชนิดอื่นแห่งละ 2 แห่ง ในอำเภอเดียวกัน และอยู่ในหรือนอกศูนย์การค้าเหมือนกัน ตัวเลขคือค่ากลาง บอกว่ารอบ ๆ มีอะไร ไม่ได้พิสูจน์ว่ามาอยู่เพราะสิ่งนั้น`, `${numberText(w.shops, lang)} of them, each set against two businesses of another kind in its own district, like it inside or outside a shopping centre. The figures are middle values: they say what is there, not why they came`)
    : L(`เทียบ ${numberText(w.shops, lang)} แห่งกับธุรกิจชนิดอื่นในอำเภอเดียวกันแล้ว ไม่พบอะไรรอบ ๆ ที่ต่างชัด ${th}จึงอยู่ตรงที่ธุรกิจอื่นก็อยู่${w.inCentre >= 50 ? ` และ ${w.inCentre}% อยู่ในศูนย์การค้า` : ''}`, `${numberText(w.shops, lang)} of them were set against other businesses of the same districts and nothing round them differs clearly: ${en} stand where other businesses stand${w.inCentre >= 50 ? `, ${w.inCentre}% of them in a shopping centre` : ''}`)};
}
const ASKED = {who: ['ใครมา', 'Who comes'], when: ['มาเมื่อไร', 'When'], far: ['มาจากไหน ไกลแค่ไหน', 'From where, how far'], together: ['มาทำอะไรด้วย', 'What else they do']};
/** What customers told a survey, a study or an interview: one group for one question. Pure: [{title, rows: [{text, whom, from, url}]}]. */
export function readAsked(data, lang = 'th') {
  const L = (th, en) => (lang === 'en' ? en : th);
  return Object.entries(ASKED).map(([slot, [th, en]]) => ({title: L(th, en), rows: data.asked.filter(r => r.slot === slot).map(r => ({text: L(r.th, r.en), whom: lang === 'en' ? '' : r.whom, from: [r.source, r.year, L(r.countryTh, r.countryEn)].filter(Boolean).join(' · '), url: r.url}))})).filter(g => g.rows.length);
}

/** Which records were read, and which were left out, for the kinds read beside the yardstick (the pack's `rule`). */
export function sayRule(data, {lang = 'th', cfg = null} = {}) {
  const r = data.rule, L = (th, en) => (lang === 'en' ? en : th), num = v => numberText(v, lang), th = cfg?.th || '';
  if (!r) return '';
  const beds = r.weigh ? L(` นับโรงพยาบาลศูนย์ เอกชน ชุมชน และโรงพยาบาลรัฐอื่น ไม่นับ รพ.สต. และคลินิก และย่านต้องมีเตียงรวมตั้งแต่ ${num(r.weigh)} เตียง`, ` Regional, private, community and other public hospitals are read, not health centres or clinics, and a neighbourhood holds ${num(r.weigh)} beds or more`) : '';
  return beds + (r.standIns ? L(` ตัด ${num(r.standIns)} ${unitOf(data.dataset, lang)}ที่หมุดเป็นจุดแทนพื้นที่ (จุดเดียวมีเกิน ${num(r.spot)} รายการ) ออก`, ` ${num(r.standIns)} whose pin only stands for an area (more than ${num(r.spot)} on one spot) are left out`) : '')
    + (r.sameSpot ? L(` หลายนิติบุคคลบนจุดเดียวนับเป็นโครงการเดียว จึงรวม ${num(r.sameSpot)} รายการ`, ` Several legal persons on one spot count as one project, which joins ${num(r.sameSpot)} records`) : '')
    + (r.waiting ? L(` ${num(r.waiting)} แห่งใช้จุดที่ยังรอตรวจ จึงเป็นย่านร่างจนกว่า${th}จะตรวจครบ`, ` ${num(r.waiting)} have a point that still waits for a check: a draft until it is done`) : '');
}

/** How the outline was drawn: by the buildings the shops stand among, or round the shops where the building file has too few of them. */
const EDGE = {b: ['ขอบย่านเลาะตามอาคาร (CityMETER Building V4) เผื่อออกราว 11 ม.', 'the outline follows the buildings (CityMETER Building V4), about 11 m outside them'], p: ['ขอบย่านลากรอบจุด เพราะแถวนี้ยังมีรูปอาคารไม่ครบ', 'the outline is drawn round the points, because few buildings are on file here']};

/* ================================================= the page ================================================= */
const GEOJSON_MAXZOOM = 24;
const SOURCE = 'mz-zones', ONE = 'mz-one';

/* ---------- a neighbourhood of shops, for the page ---------- */
function zoneParts({dataset, lang, L, num, pack, map: mapOn, now}) {
  const cfg = () => now().index?.datasets?.[dataset], nameOf = id => L(now().index?.datasets?.[id]?.th || id, now().index?.datasets?.[id]?.en || id), kind = () => L(cfg()?.th || '', cfg()?.en || ''), unit = () => unitOf(dataset, lang);
  const called = z => (lang === 'en' && z.nameEn) || z.name, title = () => L(`ย่านของ${cfg().th}`, `A neighbourhood of ${kind().toLowerCase()}`), shut = L('ปิดย่านนี้', 'Close this neighbourhood');

  /* ---- the list ---- */
  const bar = (v, own) => `<i class="${own ? 'is-own' : ''}" style="inline-size:${Math.max(1, Math.round(v * 100))}%"></i>`;
  const likesHTML = () => {
    const {data} = now(), good = data.likes.filter(l => l.sure && l.lift >= 1.2 && l.share >= 0.1).slice(0, 4), poor = data.likes.filter(l => l.sure && l.lift <= 0.75 && l.expected >= 0.1).slice(-1);
    if (!good.length && !poor.length) return '';
    return `<h4>${esc(L(`${cfg().th}ชอบอยู่ตรงไหน`, `Where ${kind().toLowerCase()} like to stand`))}</h4><p class="mz-key"><span><i class="is-own"></i>${esc(kind())}</span><span><i></i>${esc(L('ธุรกิจทุกชนิดในอำเภอเดียวกัน', 'every business of the same districts'))}</span></p><ul class="mz-likes">${[...good, ...poor].map(l => `<li><span>${esc(say(l.what, 0, lang))}</span><b>${Math.round(l.share * 100)}%</b><span class="mz-bars" aria-hidden="true">${bar(l.share, true)}${bar(l.expected)}</span><small>${esc(L(`ธุรกิจอื่น ${Math.round(l.expected * 100)}%`, `others ${Math.round(l.expected * 100)}%`))}</small></li>`).join('')}</ul>`;
  };
  const rowHTML = z => { const {open} = now(), how = z.how === 'street' ? '' : L(z.how === 'centre' ? 'ในศูนย์การค้า' : `ใกล้${say(z.how, 1, 'th')}`, z.how === 'centre' ? 'in a centre' : `near ${say(z.how, 1, 'en')}`); return `<li><button type="button" data-mz="open" data-id="${esc(z.id)}"${open?.id === z.id ? ' aria-current="true"' : ''}><b>${num(z.shops)}</b><span>${esc(called(z))}<small>${esc([`${num(z.shops)} ${unit()}`, how].filter(Boolean).join(' · '))}</small></span></button></li>`; };
  const openingHTML = o => `<li><button type="button" data-mz="fly" data-lon="${o.lon}" data-lat="${o.lat}"><span>${esc(called(o))}<small>${esc([L('มี', 'has ') + o.because.slice(0, 3).map(b => (WHAT[b] ? say(b, 1, lang) : nameOf(b))).join(L(' ', ', ')), o.people ? L(`คนอาศัยราว ${num(o.people)} คนใน 1 กม.`, `about ${num(o.people)} residents within 1 km`) : '', L(`ใกล้สุดห่าง ${num(Math.round(o.nearestM / 100) / 10)} กม.`, `nearest ${num(Math.round(o.nearestM / 100) / 10)} km away`), o.unplaced ? L(`ทั้งอำเภอมีอีก ${num(o.unplaced)} แห่งที่ไม่มีพิกัด`, `${num(o.unplaced)} more in the district have no position`) : ''].filter(Boolean).join(' · '))}</small></span></button></li>`;
  /** What stands round them more than round the businesses beside them. */
  const whyHTML = () => {
    const w = readWhy(now().data, {lang, cfg: cfg()});
    return w ? `<h4>${esc(w.title)}</h4>${w.rows.length ? `<ul class="mz-likes mz-why">${w.rows.map(r => `<li><span>${esc(r.text)}</span><b>${esc(r.mine)}</b><span class="mz-bars" aria-hidden="true">${bar(r.own, true)}${bar(r.other)}</span><small>${esc(L(`ธุรกิจอื่น ${r.others}`, `others ${r.others}`))}</small></li>`).join('')}</ul>` : ''}<p class="mz-note">${esc(w.note)}</p>` : '';
  };
  /** What customers told somebody who asked them. */
  const askedHTML = () => {
    const groups = readAsked(now().data, lang);
    return groups.length ? `<details class="mb-fold"><summary>${esc(L('ลูกค้าตอบแบบสอบถามว่าอย่างไร', 'What customers told those who asked'))}</summary>${groups.map(g => `<h5>${esc(g.title)}</h5><ul class="mz-said">${g.rows.map(r => `<li>${esc(r.text)} <a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.from)}</a>${r.whom ? `<small>${esc(r.whom)}</small>` : ''}</li>`).join('')}</ul>`).join('')}<p class="mk-note">${esc(L('คำตอบของคนที่แหล่งนั้นถาม ในที่และปีของเขา ไม่ใช่ลูกค้าของทุกร้าน อ่านเมื่อ 31 ธ.ค. 2569', 'What the people that source asked said, there and then; not the customers of every shop. Read on 31 December 2026'))}</p></details>` : '';
  };
  function listHTML() {
    const {data, view, all, more} = now(), at = view?.code || view?.subdistrict && `${view.province}/S/${String(view.subdistrict).split('/').pop()}` || view?.province || 'TH', point = Number.isFinite(view?.lon) && Number.isFinite(view?.lat), here = point ? inArea(data.zones, view.province) : inArea(data.zones, at), openings = point ? [] : inArea(data.openings, at);
    const held = here.reduce((s, z) => s + z.shops, 0), least = data.gather.least, near = point && zoneAt(data, view.lon, view.lat), shown = here.slice(0, more ? 40 : 5);
    let lead;
    if (point) lead = !near ? '' : near.within ? `<p class="mz-say">${esc(L('ที่นี่อยู่ในย่าน', 'This place stands in'))} <button type="button" class="mz-link" data-mz="open" data-id="${esc(near.zone.id)}">${esc(called(near.zone))}</button> <small>${esc(`${num(near.zone.shops)} ${unit()}`)}</small></p>`
      : `<p class="mz-say">${esc(L('ที่นี่อยู่นอกย่าน ใกล้สุดคือ', 'This place stands outside them. The nearest is'))} <button type="button" class="mz-link" data-mz="open" data-id="${esc(near.zone.id)}">${esc(called(near.zone))}</button> <small>${esc(near.m < 950 ? `${num(Math.round(near.m / 10) * 10)} ${L('ม.', 'm')}` : `${num(Math.round(near.m / 100) / 10)} ${L('กม.', 'km')}`)}</small></p>`;
    else if (!here.length) lead = `<p class="mz-say">${esc(L(`ในพื้นที่นี้ไม่พบจุดที่${cfg().th}อยู่ใกล้กันตั้งแต่ ${least} แห่ง`, `No spot here holds ${least} or more ${unit()} close together`))}</p>`;
    else lead = `<p class="mz-say"><b>${num(here.length)}</b> ${esc(L(`ย่าน รวม ${num(held)} ${unit()}`, `neighbourhood${here.length > 1 ? 's' : ''}, ${num(held)} ${unit()}`))}${at === 'TH' ? esc(L(` คือ ${Math.round((100 * data.inside) / data.placed)}% ของที่มีพิกัด`, `, ${Math.round((100 * data.inside) / data.placed)}% of those with a position`)) : ''}</p>`;
    const edge = point ? '' : sayEdge({lang, cfg: cfg()});
    const list = here.length && !point ? `<ol class="mz-list">${shown.map(rowHTML).join('')}</ol>${here.length > shown.length ? `<button type="button" class="mz-more" data-mz="more">${esc(L(`ดูอีก ${num(Math.min(35, here.length - shown.length))} ย่าน`, `${num(Math.min(35, here.length - shown.length))} more`))}</button>` : ''}` : '';
    const map = mapOn() && here.length ? `<button type="button" class="mz-all" data-mz="all" aria-pressed="${all}">${esc(all ? L('ซ่อนเส้นย่านบนแผนที่', 'Hide the outlines') : L('แสดงเส้นย่านบนแผนที่', 'Show the outlines on the map'))}</button>` : '';
    const empty = openings.length ? `<h4>${esc(L(`คล้ายย่านที่มี${cfg().th} แต่ยังไม่พบใน 500 ม.`, `Like the places that have ${kind().toLowerCase()}, with none within 500 m`))}</h4><ol class="mz-list is-open">${openings.slice(0, more ? 12 : 3).map(openingHTML).join('')}</ol>` : '';
    const branded = data.zones.some(z => z.brands != null), how = L(`นับ${cfg().th} ${num(data.placed)} แห่งที่มีพิกัด จาก ${num(data.counted)} แห่ง ย่านคือ ${least} แห่งขึ้นไป${branded ? 'จาก 2 แบรนด์ขึ้นไป' : ''} ที่อยู่ห่างกันไม่เกิน ${num(data.gather.linkM)} ม. ต่อเนื่องกันจากจุดที่หนาแน่นสุด สิ่งที่อยู่ใกล้กันเป็นข้อสังเกตจากตำแหน่ง ไม่ใช่สาเหตุ และไม่บอกยอดขายหรือจำนวนลูกค้า`, `${num(data.placed)} of ${num(data.counted)} ${unit()} have a position. A neighbourhood is ${least} or more${branded ? ' of two brands or more' : ''}, each within ${num(data.gather.linkM)} m of the next, grown from its most crowded spot. What stands near is an observation, not a cause, and says nothing of sales or visitors`);
    const fit = data.fit && openings.length ? L(` ที่คล้ายกันเลือกด้วยแบบจำลองจาก ${num(data.fit.areas)} ย่านธุรกิจ ซึ่งแยกย่านที่มีกับไม่มี${cfg().th}ถูก ${Math.round(data.fit.auc * 100)} จาก 100 คู่`, ` The look-alikes come from a model over ${num(data.fit.areas)} business areas; it tells an area that has one from an area that has none in ${Math.round(data.fit.auc * 100)} of 100 pairs`) : '';
    const told = !point && data.said.length ? `<details class="mb-fold"><summary>${esc(L('แบรนด์และงานวิจัยบอกเรื่องทำเลว่าอย่างไร', 'What brands and research say of the site'))}</summary><ul class="mz-said">${data.said.map(s => `<li>${esc(L(s.th, s.en))} <a href="${esc(s.url)}" target="_blank" rel="noopener">${esc([s.source, s.year].filter(Boolean).join(' · '))}</a></li>`).join('')}</ul><p class="mk-note">${esc(L('ตัวอย่างของแบรนด์หรือแหล่งนั้น ไม่ใช่กฎของทั้งธุรกิจ อ่านเมื่อ 30 ธ.ค. 2569', 'Examples of that brand or source, not a rule for the trade. Read on 30 December 2026'))}</p></details>` : '';
    const [sure, on, by, none] = data.bound || [], tied = data.bound ? L(` ก่อนลากขอบ ${unit()}ในย่านผูกกับอาคารก่อน: อาคารที่ตรวจแล้ว ${num(sure)} แห่ง อาคารที่หมุดตั้งอยู่ ${num(on)} แห่ง หลังใกล้สุดไม่เกิน 25 ม. ${num(by)} แห่ง ยังไม่มีอาคาร ${num(none)} แห่ง`, ` Before an outline is drawn each of them is tied to its building: ${num(sure)} to one that has been checked, ${num(on)} to the one it stands in, ${num(by)} to the nearest within 25 m, ${num(none)} to none`) : '';
    return `<div class="section-heading"><h3 id="mz-title" tabindex="-1">${esc(L(`ย่านของ${cfg().th}`, `Where ${kind().toLowerCase()} gather`))}</h3></div>${lead}${edge ? `<p class="mz-note">${esc(edge)}</p>` : ''}${list}${map}${point ? '' : `<p class="mz-note">${esc(sayGathering(data, {lang, cfg: cfg()}))}</p>${likesHTML()}${whyHTML()}${empty}`}${point ? '' : askedHTML()}${told}<details class="mb-fold"><summary>${esc(L('ที่มาและวิธีนับ', 'Sources and method'))}</summary><p class="mk-note">${esc(how + sayRule(data, {lang, cfg: cfg()}) + tied + fit)}</p><p class="mk-src">${esc(sources())}</p></details>`;
  }

  const day = () => dateLabel(now().data.asOf, lang) || periodLabel(now().data.asOf, lang) || '—';
  /** Dataset, source, date and boundary of what the section says. */
  const sources = () => { const {index, open} = now(); return L(`${cfg().sourceTh} · ข้อมูล ณ ${day()} · คนในทะเบียน: ${index.people?.sourceTh || ''} ${periodLabel(index.month, lang)} · คนอาศัยรอบย่าน: CityMETER · Resident · ${EDGE[open?.edge || 'b'][0]} เป็นขอบร่าง ไม่ใช่เขตปกครอง`, `${cfg().sourceEn} · as of ${day()} · registered people: ${index.people?.sourceEn || ''} ${periodLabel(index.month, lang)} · residents around: CityMETER · Resident · ${EDGE[open?.edge || 'b'][1]}; a draft, not an administrative area`); };

  /* ---- the open one ---- */
  function sheetHTML() {
    const {data, open} = now(), r = readZone(data, open, {lang, cfg: cfg(), nameOf}), hood = r.hood ? `../commercialdistrict/?f.neighborhood=${encodeURIComponent(r.hood)}${lang === 'en' ? '&lang=en' : ''}` : '';
    const line = (t, body) => (body ? `<div><dt>${esc(t)}</dt><dd>${body}</dd></div>` : '');
    return `<div class="mz-top"><p class="mz-kind">${esc(title())}</p><button type="button" class="mz-x" data-mz="close" aria-label="${esc(shut)}">✕</button></div><h2 id="mz-name" tabindex="-1">${esc(r.name)}</h2>${r.draft ? `<p class="mz-note">${esc(r.draft)}</p>` : ''}<p class="mz-lead"><b>${esc(r.lead.n)}</b> ${esc(r.lead.what)} <span>${esc(r.lead.wide)}</span></p><dl>`
      + line(L('เกาะกันอย่างไร', 'How they gather'), `<p>${esc(r.gather)}</p>${r.brands.length > 1 || r.brands[0] ? `<p class="mz-chips">${r.brands.map(b => `<span>${esc(b.name)}${b.n ? ` <b>${b.n}</b>` : ''}</span>`).join('')}</p>` : ''}`)
      + line(L('อยู่กับอะไร', 'What stands there'), `${r.places.length ? `<ul class="mz-places">${r.places.map(p => `<li>${esc(p.name)}<small>${esc(`${p.kind} · ${p.m} ${L('ม.', 'm')}`)}</small></li>`).join('')}</ul>` : ''}${r.beside.length ? `<p class="mz-chips">${r.beside.map(b => `<span>${esc(b.name)} <b>${b.n}</b></span>`).join('')}<small>${esc(L('ใน 300 ม.', 'within 300 m'))}</small></p>` : ''}${r.people ? `<p>${esc(r.people)}</p>` : ''}${r.norm ? `<p class="mz-note">${esc(r.norm)}</p>` : ''}`)
      + line(L('กำลังเปลี่ยนไปทางไหน', 'Where it is heading'), [r.change, ...r.soon].filter(Boolean).map(t => `<p>${esc(t)}</p>`).join('') || `<p class="mz-note">${esc(L('ยังไม่มีข้อมูลย้อนหลังของพื้นที่นี้', 'No history for this area yet'))}</p>`)
      + `</dl><p class="mz-do"><button type="button" data-mz="share">${esc(L('แชร์ย่านนี้', 'Share this neighbourhood'))}</button>${hood ? `<a href="${hood}">${esc(L('ดูย่านนี้ใน Commercial District', 'See it in Commercial District'))}</a>` : ''}</p><p class="mk-src">${esc(sources())}</p>`;
  }

  return {load: () => pack(zonesPath(dataset), decodeZones), title, called, unit, count: z => z.shops, rings: z => [ringOf(z)], find: zoneOf, shown: data => data.zones, list: listHTML, sheet: sheetHTML, zoomMost: 16.4, zoomLeast: 9, read: L('อ่านย่านนี้', 'Read it'), shut,
    cardLine: z => `${num(z.shops)} ${unit()}${z.brands ? L(` · ${num(z.brands)} แบรนด์`, ` · ${num(z.brands)} brands`) : ''}`};
}

let openRings = null;
/** Whether a point lies in the neighbourhood that is open; always, while none is. A page with a tag on every place keeps the tags of those it holds (Condominium), so that its outline can be read. */
export const inOpenZone = (lon, lat) => !openRings || openRings.some(ring => inside(ring, lon, lat));

/** Where an open neighbourhood stands on the map: clear of the legend, above it or beside it, whichever shows it larger; on a phone above the card or the drawer (`low`: how much of the map they take). */
export function zoneRoom(map, bounds, {box, legend = null, low = 0} = {}) {
  const plain = {top: 70, left: 50, right: 50, bottom: 50 + low};
  return low ? plain : roomier(map, bounds, legend?.height > 0 && legend.top < box.bottom ? {...plain, bottom: Math.max(plain.bottom, box.bottom - legend.top + 20)} : plain);
}

/** One per page, made by `createMarket`. `pack(path, decode)` is its loader; `after(panel, view)` is called when a view is mounted. */
export function createZones(options) {
  return ZONED.includes(options.dataset) ? gatherings(options, zoneParts) : CLUSTERED.includes(options.dataset) ? gatherings(options, clusterParts) : {after() {}, now: () => null};
}

/**
 * The section, the sheet and the map of what gathers on this page. `partsOf(tools)` says what it is: {load, title, called, count, unit,
 * rings, find, list, sheet, cardLine, zoomMost, act?}; `tools`: the page's language, numbers and state as they are read here.
 */
function gatherings({pack, dataset, lang = LANG, setView = () => {}}, partsOf) {
  const L = (th, en) => (lang === 'en' ? en : th), num = v => numberText(v, lang), lean = () => Boolean(navigator.connection?.saveData || document.documentElement.dataset.lean);
  let data = null, index = null, state = 'idle', panel = null, view = null, open = null, all = false, more = false, section = null, sheet = null, card = null, seen = null, flown = '', closed = '';
  const asked = () => { const id = new URLSearchParams(globalThis.location?.search || '').get('z') || ''; return ZONE_ID.test(id) ? id : ''; };
  const P = partsOf({dataset, lang, L, num, esc, pack, inArea, placeOfId, decodeRing, metres, inside, map: mapNow, now: () => ({data, index, view, open, all, more})}), called = P.called;

  async function load() {
    if (state === 'ready' || state === 'loading') return;
    state = 'loading';
    [index, data] = await Promise.all([pack('market/index.json', j => j), P.load()]);
    state = data && index ? 'ready' : 'failed';
    sync(false); draw();
  }

  /** On a phone the panel is a drawer below the map: a card over the map names the open neighbourhood and opens the drawer at it. */
  function cardOnMap() {
    const own = document.querySelector('#map-aha'), box = own?.closest('.map-panel');
    if (!box) return;
    box.classList.toggle('has-zone', Boolean(open));
    if (!open) { card?.remove(); return; }
    card ||= make('section', 'map-aha mz-card');
    card.setAttribute('aria-label', called(open));
    card.innerHTML = `<div><p class="map-aha-crumb">${esc(P.title(open))}</p><h2>${esc(called(open))}</h2><p>${esc(P.cardLine(open))}</p></div><p class="mz-do"><button type="button" data-mz="read">${esc(P.read)}</button><button type="button" class="mz-x" data-mz="close" aria-label="${esc(P.shut)}">✕</button></p>`;
    if (own.nextElementSibling !== card) own.after(card);
  }

  /* ---- the map ---- */
  const ink = () => { const s = getComputedStyle(document.documentElement), v = n => s.getPropertyValue(n).trim(); return {line: v('--text-primary') || v('--text') || (document.documentElement.dataset.theme === 'dark' ? '#f2f4f7' : '#1c222b'), halo: v('--surface') || v('--bg') || (document.documentElement.dataset.theme === 'dark' ? '#11151c' : '#ffffff')}; };
  function paint(map = mapNow()) {
    if (!map?.getStyle || (!open && !all && !map.getSource(ONE))) return;
    if (!map.style?._loaded) { map.once('style.load', () => paint(map)); return; }
    const told = z => ({id: z.id, name: `${called(z)}\n${num(P.count(z))} ${P.unit(z)}`, n: P.count(z)}), feature = z => ({type: 'Feature', properties: told(z), geometry: {type: 'MultiPolygon', coordinates: P.rings(z).map(r => [r])}}), set = list => ({type: 'FeatureCollection', features: list});
    const point = z => ({type: 'Feature', properties: told(z), geometry: {type: 'Point', coordinates: [z.lon, z.lat]}});
    if (!map.getSource(ONE)) {
      if (!open && !all) return;
      const layers = map.getStyle().layers; let before; for (let i = layers.length - 1; i >= 0 && /^(symbol|circle)$/.test(layers[i].type); i--) before = layers[i].id;
      const {line, halo} = ink(), font = layers.find(l => l.type === 'symbol' && l.layout?.['text-font'])?.layout['text-font'];
      map.addSource(SOURCE, {type: 'geojson', maxzoom: GEOJSON_MAXZOOM, data: set([])}); map.addSource(`${SOURCE}-at`, {type: 'geojson', maxzoom: GEOJSON_MAXZOOM, data: set([])}); map.addSource(ONE, {type: 'geojson', maxzoom: GEOJSON_MAXZOOM, data: set([])});
      map.addLayer({id: 'mz-all', type: 'line', source: SOURCE, minzoom: P.zoomLeast, paint: {'line-color': line, 'line-opacity': 0.75, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.8, 15, 1.6]}}, before);
      map.addLayer({id: 'mz-one-fill', type: 'fill', source: ONE, paint: {'fill-color': line, 'fill-opacity': 0.07}}, before);
      map.addLayer({id: 'mz-one-case', type: 'line', source: ONE, paint: {'line-color': halo, 'line-width': 6, 'line-opacity': 0.8}}, before);
      map.addLayer({id: 'mz-one-line', type: 'line', source: ONE, paint: {'line-color': line, 'line-width': 2.4}}, before);
      map.addLayer({id: 'mz-label', type: 'symbol', source: `${SOURCE}-at`, minzoom: P.zoomLeast + 2, layout: {'text-field': ['get', 'name'], 'text-size': 12, 'symbol-sort-key': ['-', ['get', 'n']], 'text-anchor': 'center', ...(font ? {'text-font': font} : {})}, paint: {'text-color': line, 'text-halo-color': halo, 'text-halo-width': 1.6}});
      map.on('click', 'mz-label', e => { const id = e.features?.[0]?.properties?.id; if (id) show(id); });
    }
    const list = all ? P.shown(data).filter(z => z.id !== open?.id) : [];
    map.getSource(SOURCE).setData(set(list.map(feature))); map.getSource(`${SOURCE}-at`).setData(set(list.map(point))); map.getSource(ONE).setData(set(open ? [feature(open)] : []));
    if (!map.__mzWatch) { map.__mzWatch = true; map.on('styledata', () => { if ((open || all) && !map.getSource(ONE)) setTimeout(() => paint(map), 60); }); }
  }
  /** The camera to a place. A page that opens on a link may not have its map yet: it is waited for, until the page
   *  has framed its own first view, as long as the same place is open. */
  function fly(lon, lat, points = null, wait = 80) {
    const map = mapNow(), id = open?.id;
    if (wait && !(map?.fitBounds && map.style?._loaded && map._loaded)) { setTimeout(() => { if (open?.id === id) { fly(lon, lat, points, wait - 1); if (mapNow()?.fitBounds) paint(); } }, 250); return; }
    if (!map?.fitBounds) return;
    const box = map.getContainer().getBoundingClientRect(), side = document.querySelector('#panel, .panel')?.getBoundingClientRect(), under = card?.isConnected && card.offsetParent !== null ? card.getBoundingClientRect() : null, low = side && side.width > box.width * 0.8 && side.top < box.bottom ? Math.min(box.height * 0.6, Math.max(0, box.bottom - side.top)) : under ? Math.max(0, box.bottom - under.top) : 0;
    const pts = points || [[lon - 0.003, lat - 0.003], [lon + 0.003, lat + 0.003]], xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bounds = [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]];
    map.fitBounds(bounds, {padding: zoneRoom(map, bounds, {box, low, legend: document.getElementById?.('map-legend')?.getBoundingClientRect()}), maxZoom: P.zoomMost, duration: still ? 0 : 1400, pitch: map.getPitch(), bearing: map.getBearing()});
  }

  /* ---- state ---- */
  function show(id) { setBeside('z', id); }
  /** `again`: files that did not come are asked for once more when the reader opens another address, never by themselves. */
  function sync(again = true) {
    const id = asked();
    if (id && state !== 'ready') { if (again) load(); return; }
    const next = id ? P.find(data, id) : null;
    if (next?.id === open?.id) return;
    open = next; openRings = open ? P.rings(open) : null;
    setTitleOver(open ? `${called(open)} · ${P.title(open)}` : '');
    setView(open ? {lon: open.lon, lat: open.lat, province: open.province, district: open.district, subdistrict: open.subdistrict} : null);
    draw(); cardOnMap(); paint();
    const id0 = open?.id || '', arrive = Boolean(open) && flown !== id0;
    flown = id0;
    // After the page has drawn itself (going back, it frames its own view first): its shops, then the camera, then the keys.
    setTimeout(() => {
      if ((open?.id || '') !== id0) return;
      for (const tell of toggles) tell(Boolean(open));
      if (!open && closed) { (section?.querySelector(`[data-mz="open"][data-id="${closed}"]`) || section?.querySelector('#mz-title'))?.focus({preventScroll: true}); closed = ''; }
      if (arrive) { fly(open.lon, open.lat, P.rings(open).flat()); (sheet?.closest('#panel, .panel') || panel?.parentElement)?.scrollTo?.({top: 0}); sheet?.querySelector('h2')?.focus({preventScroll: true}); }
    });
  }
  function press(event) {
    const b = event.target.closest?.('[data-mz]'), {mz, id, lon, lat} = b?.dataset || {};
    if (!mz) return;
    event.stopPropagation();
    if (mz === 'open') show(id);
    if (mz === 'close') { closed = open?.id || ''; show(''); }
    if (mz === 'fly') fly(Number(lon), Number(lat));
    if (mz === 'more') { more = true; draw(); }
    if (mz === 'all') { all = !all; draw(); paint(); }
    if (mz === 'read') { const drawer = document.querySelector('#mobile-panel'); if (drawer?.getAttribute('aria-expanded') !== 'true') drawer?.click(); setTimeout(() => sheet?.scrollIntoView({block: 'start'}), 60); }
    if (mz === 'share') document.querySelector('[data-share], .share-button, #share')?.click();
  }
  /** A choice in a list (which value chain, which line of business): the list and the outlines follow it. */
  function change(event) { const b = event.target.closest?.('select[data-mz]'); if (b && P.choose?.(b.value)) { more = false; draw(); paint(); section.querySelector('select[data-mz]')?.focus({preventScroll: true}); } }
  const make = (tag, name) => { const e = document.createElement(tag); e.className = name; e.addEventListener('click', press); e.addEventListener('change', change); if (lang === 'en') e.dataset.i18nSkip = ''; return e; };
  /** The button that shows the outlines needs the map, and on a link to a place the section can be here first: it is drawn once more when the map comes. */
  let waiting = 0;
  function untilMap(left = 60) {
    if (waiting || mapNow()) return;
    waiting = setInterval(() => { const map = mapNow(); if (!map && --left) return; clearInterval(waiting); waiting = 0; if (map && !section.querySelector('[data-mz="all"]')) draw(); }, 500);
    waiting.unref?.();
  }
  function draw() {
    if (!panel?.isConnected) return;
    section ||= make('section', 'panel-section mz'); sheet ||= make('section', 'panel-section mz mz-sheet');
    const strip = panel.querySelector('.mk-peek'), host = panel.querySelector('.mk-host');
    if (strip) { if (strip.nextElementSibling !== section) strip.after(section); } else if (host) { if (host.previousElementSibling !== section) host.before(section); } else return;
    section.setAttribute('aria-labelledby', 'mz-title');
    if (state === 'ready') { section.hidden = !view; if (view) section.innerHTML = P.list(); untilMap(); }
    else if (state === 'idle' && lean() && index !== null) section.innerHTML = '';
    else { section.hidden = state !== 'loading' || !section.innerHTML; }
    if (open && state === 'ready') { sheet.setAttribute('aria-labelledby', 'mz-name'); sheet.innerHTML = P.sheet(); if (panel.firstElementChild !== sheet) panel.prepend(sheet); } else sheet.remove();
  }
  onAddress(() => sync());
  return {
    after(next, v) {
      if (!next) return;
      panel = next; if (JSON.stringify(v) !== JSON.stringify(view)) more = false; view = v;
      if (state === 'ready') { sync(); draw(); return; }
      if (asked() && state === 'idle') { load(); return; }
      if (state !== 'idle' || lean() || !v) return;
      const go = () => (globalThis.requestIdleCallback ? requestIdleCallback(load, {timeout: 5000}) : setTimeout(load, 2500));
      if (!seen) { seen = true; if (performance.getEntriesByName('citymeter:ready').length) go(); else globalThis.addEventListener?.('citymeter:ready', go, {once: true}); }
    },
    now: () => open,
  };
}
