/**
 * citymeter-shell · the neighbourhoods of one kind of business (0.11.0).
 *
 * Every shop demo asks the same three questions of its own kind: where do these shops gather, what do they gather with, and
 * where is that place heading? The packs of Administrative Area answer them for the whole country, one file per kind
 * (`data/market/zones/<dataset>.json`, `citymeter-zones/1`; DATA_METHOD.md §23 there). This module puts them on the page:
 *
 *   the section   where the kind gathers in the area on view, what it likes to stand near (against every other business of the
 *                 same district), and the places that look the same and have none yet
 *   the sheet     one open neighbourhood: how its shops gather, what stands there, what is changing; `?z=<id>`, with a short
 *                 link of its own (/district/<demo>/<id>), a picture, and a place in the reader's list like any other view
 *   the map       the outline of the open one, or of every one on request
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

export const ZONES_SCHEMA = 'citymeter-zones/1';
/** The kinds that have neighbourhoods of their own. Optical Shops keeps the groups its own page makes. */
export const ZONED = Object.freeze('apparel bank beautyclinic beautystores camera carservice cinematheatre fitness furniture goldshops grocery hobbystores hotel luxurybrands marketfoodcourt massagespa nail nonbank office pet pharmacy playground restaurant salonbarber sportstores'.split(' '));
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
  return {...json, zones, openings, likes: (json.likes?.rows || []).map(r => record(json.likes.fields, r)), said: (json.said || []).map(([slot, th, en, source, year, url]) => ({slot, th, en, source, year, url})), byId: new Map(zones.map(z => [z.id, z]))};
}

/** The outline of a neighbourhood, closed: [[lon, lat], …]. In the pack it is an encoded polyline ([lat, lon], steps of 0.00001°). */
export function ringOf(zone) {
  if (zone.line) return zone.line;
  const out = [], at = [0, 0]; let i = 0, k = 0;
  while (i < zone.ring.length) {
    let shift = 0, v = 0, c;
    do { c = zone.ring.charCodeAt(i++) - 63; v |= (c & 31) << shift; shift += 5; } while (c >= 32);
    at[k] += v & 1 ? ~(v >> 1) : v >> 1;
    if (k) out.push([at[1] / 1e5, at[0] / 1e5]);
    k = 1 - k;
  }
  return (zone.line = [...out, out[0]]);
}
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
  let lo = [-180, -90], hi = [180, 90], even = true;
  for (const ch of id.slice(1)) { const v = HASH.indexOf(ch); if (v < 0) return null; for (let b = 4; b >= 0; b--) { const i = even ? 0 : 1, mid = (lo[i] + hi[i]) / 2; if ((v >> b) & 1) lo[i] = mid; else hi[i] = mid; even = !even; } }
  const near = zoneAt(data, (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2);
  return near && near.m < 600 ? near.zone : null;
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
const UNIT = {bank: ['สาขา', 'branches'], nonbank: ['สาขา', 'branches'], fitness: ['สาขา', 'clubs'], hotel: ['ที่พัก', 'places to stay'], office: ['อาคาร', 'buildings'], carservice: ['ศูนย์บริการ', 'service centres'], marketfoodcourt: ['แห่ง', 'places'], cinematheatre: ['แห่ง', 'venues'], playground: ['แห่ง', 'places'], beautyclinic: ['คลินิก', 'clinics']};
export const unitOf = (dataset, lang) => (UNIT[dataset] || ['ร้าน', 'shops'])[lang === 'en' ? 1 : 0];
const NAMED = {estate: ['นิคมอุตสาหกรรม', 'industrial estate'], centre: ['ศูนย์การค้า', 'centre'], market: ['ตลาด', 'market'], station: ['สถานี', 'station'], hospital: ['โรงพยาบาล', 'hospital'], university: ['มหาวิทยาลัย', 'university']};

/** Where a name comes from. Only `r` is a neighbourhood of the central registry; the others are drafts that borrow the name of what stands there. */
const NAME_BY = {c: ['ชื่อร่าง เรียกตามศูนย์การค้าที่อยู่ในย่าน', 'Draft name, after the centre that stands here'], m: ['ชื่อร่าง เรียกตามตลาดที่ใกล้สุด', 'Draft name, after the nearest market'], s: ['ชื่อร่าง เรียกตามสถานีที่ใกล้สุด', 'Draft name, after the nearest station'], w: ['ชื่อร่าง เรียกตามถนน', 'Draft name, after the street'], a: ['ชื่อร่าง เรียกตามตำบลหรือแขวง', 'Draft name, after the subdistrict']};

/** Everything the page says of one neighbourhood. Pure: {name, lead, gather, stands, places, beside, people, change, soon, brands}. */
export function readZone(data, zone, {lang = 'th', cfg = null, nameOf = x => x} = {}) {
  const L = (th, en) => (lang === 'en' ? en : th), num = v => numberText(v, lang), many = unitOf(data.dataset, lang), called = z => (lang === 'en' && z.nameEn) || z.name;
  const span = zone.span, like = data.likes.find(l => l.what === zone.how), th = cfg?.th || '', kind = L(th, cfg?.en || '');
  const wide = span < 40 ? L('ในที่เดียวกัน', 'at one spot') : L(`ในระยะราว ${num(span)} ม.`, `over about ${num(span)} m`);
  const lead = {n: num(zone.shops), what: `${many}${zone.brands ? L(` · ${num(zone.brands)} แบรนด์`, ` · ${num(zone.brands)} brands`) : ''}`, wide};
  const gather = zone.how === 'centre' ? L(`${zone.inCentre}% อยู่ในศูนย์การค้า ไม่ได้เรียงกันตามถนน`, `${zone.inCentre}% stand inside a centre, not along a street`)
    : zone.how === 'street' ? L(`เรียงกันเองตามถนนและซอย ไม่ได้อยู่ใกล้ตลาด ศูนย์การค้า หรือสถานที่ใหญ่แห่งใดเกินครึ่ง`, 'They line ordinary streets: no market, centre or other large place is near most of them')
      : L(`เกินครึ่ง${/^(มี|ย่าน)/.test(say(zone.how, 0, 'th')) ? 'อยู่ตรงที่' : 'อยู่'}${say(zone.how, 0, 'th').replace(/^ย่าน/, 'เป็นย่าน')}`, `More than half stand ${say(zone.how, 0, 'en')}`);
  const norm = like && like.sure && like.lift >= 1.15 ? L(`ทั่วประเทศ ${Math.round(like.share * 100)}% ของ${th}อยู่${say(like.what, 0, 'th')} ธุรกิจอื่นในอำเภอเดียวกัน ${Math.round(like.expected * 100)}%`, `Across the country ${Math.round(like.share * 100)}% of ${kind.toLowerCase()} stand ${say(like.what, 0, 'en')}, against ${Math.round(like.expected * 100)}% of other businesses in the same districts`) : '';
  const places = zone.anchors.map(([k, name, en, m]) => ({kind: L(...NAMED[k]), name: (lang === 'en' && en) || name, m: num(m)}));
  const beside = zone.beside.map(([id, n]) => ({id, name: nameOf(id), n: num(n)}));
  const [level, past, ahead] = zone.change || [], sign = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v))}%`, bkk = zone.province === 'BKK', area = level === 'D' ? L(bkk ? 'เขตนี้' : 'อำเภอนี้', 'this district') : L(bkk ? 'แขวงนี้' : 'ตำบลนี้', 'this subdistrict');
  const change = past == null ? '' : L(`คนในทะเบียนของ${area} ${sign(past)} จาก ธ.ค. 2561 ถึงล่าสุด${ahead == null ? '' : ` และคาดว่า ${sign(ahead)} ถึง ธ.ค. 2573`}`, `Registered people of ${area}: ${sign(past)} since December 2018${ahead == null ? '' : `, and ${sign(ahead)} expected by December 2030`}`);
  const soon = zone.soon.map(([name, en, line, lineEn]) => L(`สถานี${name} (${line}) กำลังก่อสร้างใน 1 กม.`, `${en || name} station (${lineEn || line}) is being built within 1 km`));
  return {id: zone.id, name: called(zone), draft: NAME_BY[zone.by] ? L(...NAME_BY[zone.by]) : '', lead, gather, norm, places, beside, people: zone.people ? L(`คนอาศัยราว ${num(zone.people)} คนใน 1 กม.`, `about ${num(zone.people)} people live within 1 km`) : '', change, soon, brands: zone.top.map(([b, n]) => ({name: lang === 'en' ? b.split(' / ').find(x => !/[ก-๙]/.test(x)) || b : b, n: num(n)})), hood: zone.hood || ''};
}

/** One line about how the kind gathers with its own. */
export function sayGathering(data, {lang = 'th', cfg = null} = {}) {
  const L = (th, en) => (lang === 'en' ? en : th), g = data.gather || {}, th = cfg?.th || '', en = cfg?.en || 'These shops', at = g.ratio ? g.ratio[2] : null, times = at ? (Math.round(at * 10) / 10).toFixed(1).replace(/\.0$/, '') : '';
  if (g.how === 'gathers') return L(`${th}เกาะกลุ่มกันเอง: รอบแต่ละแห่ง ช่วง 75–150 ม. มีพวกเดียวกัน ${times} เท่าของที่ควรมี และยังมากกว่าปกติไปถึง ${numberText(g.reachM, lang)} ม.`, `${en} gather with their own kind: 75–150 m from each there are ${times} times as many as expected, and still more than usual ${numberText(g.reachM, lang)} m away`);
  if (g.how === 'apart') return L(`${th}เว้นระยะจากพวกเดียวกัน: รอบแต่ละแห่ง ช่วง 75–150 ม. มีพวกเดียวกัน ${times} เท่าของที่ควรมี จึงกระจุกเฉพาะตรงที่คนหนาแน่น`, `${en} keep apart from their own kind: 75–150 m from each there are ${times} times as many as expected, so they gather only where people do`);
  if (g.how === 'like others') return L(`${th}ไม่ได้เกาะพวกเดียวกันมากกว่าธุรกิจอื่น กระจุกตรงที่ร้านอื่นก็อยู่`, `${en} do not gather with their own kind more than other businesses do`);
  return L(`${th}มีพิกัดน้อย ยังบอกไม่ได้ว่าเกาะกลุ่มกันไหม`, `Too few ${en.toLowerCase()} have a position to say whether they gather`);
}

/** How the outline was drawn: by the buildings the shops stand among, or round the shops where the building file has too few of them. */
const EDGE = {b: ['ขอบย่านเลาะตามอาคาร (CityMETER Building V4) เผื่อออกราว 11 ม.', 'the outline follows the buildings (CityMETER Building V4), about 11 m outside them'], p: ['ขอบย่านลากรอบร้าน เพราะแถวนี้ยังมีรูปอาคารไม่ครบ', 'the outline is drawn round the shops, because few buildings are on file here']};

/* ================================================= the page ================================================= */
const GEOJSON_MAXZOOM = 24;
const SOURCE = 'mz-zones', ONE = 'mz-one', LAYERS = ['mz-all', 'mz-one-fill', 'mz-one-case', 'mz-one-line', 'mz-label'];

/** One per page, made by `createMarket`. `pack(path, decode)` is its loader; `after(panel, view)` is called when a view is mounted. */
export function createZones({pack, dataset, lang = LANG, setView = () => {}}) {
  const L = (th, en) => (lang === 'en' ? en : th), num = v => numberText(v, lang), lean = () => Boolean(navigator.connection?.saveData || document.documentElement.dataset.lean);
  let data = null, index = null, state = 'idle', panel = null, view = null, open = null, all = false, more = false, section = null, sheet = null, card = null, seen = null, flown = '', closed = '';
  if (!ZONED.includes(dataset)) return {after() {}, now: () => null};
  const cfg = () => index?.datasets?.[dataset], nameOf = id => L(index?.datasets?.[id]?.th || id, index?.datasets?.[id]?.en || id), kind = () => L(cfg()?.th || '', cfg()?.en || ''), unit = () => unitOf(dataset, lang);
  const asked = () => { const id = new URLSearchParams(globalThis.location?.search || '').get('z') || ''; return ZONE_ID.test(id) ? id : ''; };
  const called = z => (lang === 'en' && z.nameEn) || z.name;

  async function load() {
    if (state === 'ready' || state === 'loading') return;
    state = 'loading';
    [index, data] = await Promise.all([pack('market/index.json', j => j), pack(zonesPath(dataset), decodeZones)]);
    state = data && index ? 'ready' : 'failed';
    sync(); draw();
  }

  /* ---- the list ---- */
  const bar = (v, own) => `<i class="${own ? 'is-own' : ''}" style="inline-size:${Math.max(1, Math.round(v * 100))}%"></i>`;
  const likesHTML = () => {
    const good = data.likes.filter(l => l.sure && l.lift >= 1.2 && l.share >= 0.1).slice(0, 4), poor = data.likes.filter(l => l.sure && l.lift <= 0.75 && l.expected >= 0.1).slice(-1);
    if (!good.length && !poor.length) return '';
    return `<h4>${esc(L(`${cfg().th}ชอบอยู่ตรงไหน`, `Where ${kind().toLowerCase()} like to stand`))}</h4><p class="mz-key"><span><i class="is-own"></i>${esc(kind())}</span><span><i></i>${esc(L('ธุรกิจทุกชนิดในอำเภอเดียวกัน', 'every business of the same districts'))}</span></p><ul class="mz-likes">${[...good, ...poor].map(l => `<li><span>${esc(say(l.what, 0, lang))}</span><b>${Math.round(l.share * 100)}%</b><span class="mz-bars" aria-hidden="true">${bar(l.share, true)}${bar(l.expected)}</span><small>${esc(L(`ธุรกิจอื่น ${Math.round(l.expected * 100)}%`, `others ${Math.round(l.expected * 100)}%`))}</small></li>`).join('')}</ul>`;
  };
  const rowHTML = z => { const how = z.how === 'street' ? '' : L(z.how === 'centre' ? 'ในศูนย์การค้า' : `ใกล้${say(z.how, 1, 'th')}`, z.how === 'centre' ? 'in a centre' : `near ${say(z.how, 1, 'en')}`); return `<li><button type="button" data-mz="open" data-id="${esc(z.id)}"${open?.id === z.id ? ' aria-current="true"' : ''}><b>${num(z.shops)}</b><span>${esc(called(z))}<small>${esc([`${num(z.shops)} ${unit()}`, how].filter(Boolean).join(' · '))}</small></span></button></li>`; };
  const openingHTML = o => `<li><button type="button" data-mz="fly" data-lon="${o.lon}" data-lat="${o.lat}"><span>${esc(called(o))}<small>${esc([L('มี', 'has ') + o.because.slice(0, 3).map(b => (WHAT[b] ? say(b, 1, lang) : nameOf(b))).join(L(' ', ', ')), o.people ? L(`คนอาศัยราว ${num(o.people)} คนใน 1 กม.`, `about ${num(o.people)} residents within 1 km`) : '', L(`ใกล้สุดห่าง ${num(Math.round(o.nearestM / 100) / 10)} กม.`, `nearest ${num(Math.round(o.nearestM / 100) / 10)} km away`), o.unplaced ? L(`ทั้งอำเภอมีอีก ${num(o.unplaced)} แห่งที่ไม่มีพิกัด`, `${num(o.unplaced)} more in the district have no position`) : ''].filter(Boolean).join(' · '))}</small></span></button></li>`;
  function listHTML() {
    const at = view?.code || view?.subdistrict && `${view.province}/S/${String(view.subdistrict).split('/').pop()}` || view?.province || 'TH', point = Number.isFinite(view?.lon) && Number.isFinite(view?.lat), here = point ? inArea(data.zones, view.province) : inArea(data.zones, at), openings = point ? [] : inArea(data.openings, at);
    const held = here.reduce((s, z) => s + z.shops, 0), least = data.gather.least, near = point && zoneAt(data, view.lon, view.lat), shown = here.slice(0, more ? 40 : 5);
    let lead;
    if (point) lead = !near ? '' : near.within ? `<p class="mz-say">${esc(L('ที่นี่อยู่ในย่าน', 'This place stands in'))} <button type="button" class="mz-link" data-mz="open" data-id="${esc(near.zone.id)}">${esc(called(near.zone))}</button> <small>${esc(`${num(near.zone.shops)} ${unit()}`)}</small></p>`
      : `<p class="mz-say">${esc(L('ที่นี่อยู่นอกย่าน ใกล้สุดคือ', 'This place stands outside them. The nearest is'))} <button type="button" class="mz-link" data-mz="open" data-id="${esc(near.zone.id)}">${esc(called(near.zone))}</button> <small>${esc(near.m < 950 ? `${num(Math.round(near.m / 10) * 10)} ${L('ม.', 'm')}` : `${num(Math.round(near.m / 100) / 10)} ${L('กม.', 'km')}`)}</small></p>`;
    else if (!here.length) lead = `<p class="mz-say">${esc(L(`ในพื้นที่นี้ไม่พบจุดที่${cfg().th}อยู่ใกล้กันตั้งแต่ ${least} แห่ง`, `No spot here holds ${least} or more ${unit()} close together`))}</p>`;
    else lead = `<p class="mz-say"><b>${num(here.length)}</b> ${esc(L(`ย่าน รวม ${num(held)} ${unit()}`, `neighbourhood${here.length > 1 ? 's' : ''}, ${num(held)} ${unit()}`))}${at === 'TH' ? esc(L(` คือ ${Math.round((100 * data.inside) / data.placed)}% ของที่มีพิกัด`, `, ${Math.round((100 * data.inside) / data.placed)}% of those with a position`)) : ''}</p>`;
    const list = here.length && !point ? `<ol class="mz-list">${shown.map(rowHTML).join('')}</ol>${here.length > shown.length ? `<button type="button" class="mz-more" data-mz="more">${esc(L(`ดูอีก ${num(Math.min(35, here.length - shown.length))} ย่าน`, `${num(Math.min(35, here.length - shown.length))} more`))}</button>` : ''}` : '';
    const map = mapNow() && here.length ? `<button type="button" class="mz-all" data-mz="all" aria-pressed="${all}">${esc(all ? L('ซ่อนเส้นย่านบนแผนที่', 'Hide the outlines') : L('แสดงเส้นย่านบนแผนที่', 'Show the outlines on the map'))}</button>` : '';
    const empty = openings.length ? `<h4>${esc(L(`คล้ายย่านที่มี${cfg().th} แต่ยังไม่พบใน 500 ม.`, `Like the places that have ${kind().toLowerCase()}, with none within 500 m`))}</h4><ol class="mz-list is-open">${openings.slice(0, more ? 12 : 3).map(openingHTML).join('')}</ol>` : '';
    const how = L(`นับ${cfg().th} ${num(data.placed)} แห่งที่มีพิกัด จาก ${num(data.counted)} แห่ง ย่านคือ ${least} แห่งขึ้นไปจาก 2 แบรนด์ขึ้นไป ที่อยู่ห่างกันไม่เกิน ${num(data.gather.linkM)} ม. ต่อเนื่องกันจากจุดที่หนาแน่นสุด สิ่งที่อยู่ใกล้กันเป็นข้อสังเกตจากตำแหน่ง ไม่ใช่สาเหตุ และไม่บอกยอดขายหรือจำนวนลูกค้า`, `${num(data.placed)} of ${num(data.counted)} ${unit()} have a position. A neighbourhood is ${least} or more of two brands or more, each within ${num(data.gather.linkM)} m of the next, grown from its most crowded spot. What stands near is an observation, not a cause, and says nothing of sales or visitors`);
    const fit = data.fit && openings.length ? L(` ที่คล้ายกันเลือกด้วยแบบจำลองจาก ${num(data.fit.areas)} ย่านธุรกิจ ซึ่งแยกย่านที่มีกับไม่มี${cfg().th}ถูก ${Math.round(data.fit.auc * 100)} จาก 100 คู่`, ` The look-alikes come from a model over ${num(data.fit.areas)} business areas; it tells an area that has one from an area that has none in ${Math.round(data.fit.auc * 100)} of 100 pairs`) : '';
    const told = !point && data.said.length ? `<details class="mb-fold"><summary>${esc(L('แบรนด์และงานวิจัยบอกเรื่องทำเลว่าอย่างไร', 'What brands and research say of the site'))}</summary><ul class="mz-said">${data.said.map(s => `<li>${esc(L(s.th, s.en))} <a href="${esc(s.url)}" target="_blank" rel="noopener">${esc([s.source, s.year].filter(Boolean).join(' · '))}</a></li>`).join('')}</ul><p class="mk-note">${esc(L('ตัวอย่างของแบรนด์หรือแหล่งนั้น ไม่ใช่กฎของทั้งธุรกิจ อ่านเมื่อ 30 ธ.ค. 2569', 'Examples of that brand or source, not a rule for the trade. Read on 30 December 2026'))}</p></details>` : '';
    const [sure, on, by, none] = data.bound || [], tied = data.bound ? L(` ก่อนลากขอบ ${unit()}ในย่านผูกกับอาคารก่อน: อาคารที่ตรวจแล้ว ${num(sure)} แห่ง อาคารที่หมุดตั้งอยู่ ${num(on)} แห่ง หลังใกล้สุดไม่เกิน 25 ม. ${num(by)} แห่ง ยังไม่มีอาคาร ${num(none)} แห่ง`, ` Before an outline is drawn each of them is tied to its building: ${num(sure)} to one that has been checked, ${num(on)} to the one it stands in, ${num(by)} to the nearest within 25 m, ${num(none)} to none`) : '';
    return `<div class="section-heading"><h3 id="mz-title" tabindex="-1">${esc(L(`ย่านของ${cfg().th}`, `Where ${kind().toLowerCase()} gather`))}</h3></div>${lead}${list}${map}${point ? '' : `<p class="mz-note">${esc(sayGathering(data, {lang, cfg: cfg()}))}</p>${likesHTML()}${empty}`}${told}<details class="mb-fold"><summary>${esc(L('ที่มาและวิธีนับ', 'Sources and method'))}</summary><p class="mk-note">${esc(how + tied + fit)}</p><p class="mk-src">${esc(sources())}</p></details>`;
  }

  const day = () => dateLabel(data.asOf, lang) || periodLabel(data.asOf, lang) || '—';
  /** Dataset, source, date and boundary of what the section says. */
  const sources = () => L(`${cfg().sourceTh} · ข้อมูล ณ ${day()} · คนในทะเบียน: ${index.people?.sourceTh || ''} ${periodLabel(index.month, lang)} · คนอาศัยรอบย่าน: CityMETER · Resident · ${EDGE[open?.edge || 'b'][0]} เป็นขอบร่าง ไม่ใช่เขตปกครอง`, `${cfg().sourceEn} · as of ${day()} · registered people: ${index.people?.sourceEn || ''} ${periodLabel(index.month, lang)} · residents around: CityMETER · Resident · ${EDGE[open?.edge || 'b'][1]}; a draft, not an administrative area`);

  /* ---- the open one ---- */
  function sheetHTML() {
    const r = readZone(data, open, {lang, cfg: cfg(), nameOf}), hood = r.hood ? `../commercialdistrict/?f.neighborhood=${encodeURIComponent(r.hood)}${lang === 'en' ? '&lang=en' : ''}` : '';
    const line = (t, body) => (body ? `<div><dt>${esc(t)}</dt><dd>${body}</dd></div>` : '');
    return `<div class="mz-top"><p class="mz-kind">${esc(L(`ย่านของ${cfg().th}`, `A neighbourhood of ${kind().toLowerCase()}`))}</p><button type="button" class="mz-x" data-mz="close" aria-label="${esc(L('ปิดย่านนี้', 'Close this neighbourhood'))}">✕</button></div><h2 id="mz-name" tabindex="-1">${esc(r.name)}</h2>${r.draft ? `<p class="mz-note">${esc(r.draft)}</p>` : ''}<p class="mz-lead"><b>${esc(r.lead.n)}</b> ${esc(r.lead.what)} <span>${esc(r.lead.wide)}</span></p><dl>`
      + line(L('เกาะกันอย่างไร', 'How they gather'), `<p>${esc(r.gather)}</p>${r.brands.length > 1 || r.brands[0] ? `<p class="mz-chips">${r.brands.map(b => `<span>${esc(b.name)} <b>${b.n}</b></span>`).join('')}</p>` : ''}`)
      + line(L('อยู่กับอะไร', 'What stands there'), `${r.places.length ? `<ul class="mz-places">${r.places.map(p => `<li>${esc(p.name)}<small>${esc(`${p.kind} · ${p.m} ${L('ม.', 'm')}`)}</small></li>`).join('')}</ul>` : ''}${r.beside.length ? `<p class="mz-chips">${r.beside.map(b => `<span>${esc(b.name)} <b>${b.n}</b></span>`).join('')}<small>${esc(L('ใน 300 ม.', 'within 300 m'))}</small></p>` : ''}${r.people ? `<p>${esc(r.people)}</p>` : ''}${r.norm ? `<p class="mz-note">${esc(r.norm)}</p>` : ''}`)
      + line(L('กำลังเปลี่ยนไปทางไหน', 'Where it is heading'), [r.change, ...r.soon].filter(Boolean).map(t => `<p>${esc(t)}</p>`).join('') || `<p class="mz-note">${esc(L('ยังไม่มีข้อมูลย้อนหลังของพื้นที่นี้', 'No history for this area yet'))}</p>`)
      + `</dl><p class="mz-do"><button type="button" data-mz="share">${esc(L('แชร์ย่านนี้', 'Share this neighbourhood'))}</button>${hood ? `<a href="${hood}">${esc(L('ดูย่านนี้ใน Commercial District', 'See it in Commercial District'))}</a>` : ''}</p><p class="mk-src">${esc(sources())}</p>`;
  }

  /** On a phone the panel is a drawer below the map: a card over the map names the open neighbourhood and opens the drawer at it. */
  function cardOnMap() {
    const own = document.querySelector('#map-aha'), box = own?.closest('.map-panel');
    if (!box) return;
    box.classList.toggle('has-zone', Boolean(open));
    if (!open) { card?.remove(); return; }
    card ||= make('section', 'map-aha mz-card');
    card.setAttribute('aria-label', called(open));
    card.innerHTML = `<div><p class="map-aha-crumb">${esc(L(`ย่านของ${cfg().th}`, `A neighbourhood of ${kind().toLowerCase()}`))}</p><h2>${esc(called(open))}</h2><p>${esc(`${num(open.shops)} ${unit()}${open.brands ? L(` · ${num(open.brands)} แบรนด์`, ` · ${num(open.brands)} brands`) : ''}`)}</p></div><p class="mz-do"><button type="button" data-mz="read">${esc(L('อ่านย่านนี้', 'Read it'))}</button><button type="button" class="mz-x" data-mz="close" aria-label="${esc(L('ปิดย่านนี้', 'Close this neighbourhood'))}">✕</button></p>`;
    if (own.nextElementSibling !== card) own.after(card);
  }

  /* ---- the map ---- */
  const ink = () => { const s = getComputedStyle(document.documentElement), v = n => s.getPropertyValue(n).trim(); return {line: v('--text-primary') || v('--text') || (document.documentElement.dataset.theme === 'dark' ? '#f2f4f7' : '#1c222b'), halo: v('--surface') || v('--bg') || (document.documentElement.dataset.theme === 'dark' ? '#11151c' : '#ffffff')}; };
  function paint(map = mapNow()) {
    if (!map?.getStyle || (!open && !all && !map.getSource(ONE))) return;
    if (!map.style?._loaded) { map.once('style.load', () => paint(map)); return; }
    const feature = z => ({type: 'Feature', properties: {id: z.id, name: `${called(z)}\n${num(z.shops)} ${unit()}`, n: z.shops}, geometry: {type: 'Polygon', coordinates: [ringOf(z)]}}), set = list => ({type: 'FeatureCollection', features: list});
    const point = z => ({type: 'Feature', properties: {id: z.id, name: `${called(z)}\n${num(z.shops)} ${unit()}`, n: z.shops}, geometry: {type: 'Point', coordinates: [z.lon, z.lat]}});
    if (!map.getSource(ONE)) {
      if (!open && !all) return;
      const layers = map.getStyle().layers; let before; for (let i = layers.length - 1; i >= 0 && /^(symbol|circle)$/.test(layers[i].type); i--) before = layers[i].id;
      const {line, halo} = ink(), font = layers.find(l => l.type === 'symbol' && l.layout?.['text-font'])?.layout['text-font'];
      map.addSource(SOURCE, {type: 'geojson', maxzoom: GEOJSON_MAXZOOM, data: set([])}); map.addSource(`${SOURCE}-at`, {type: 'geojson', maxzoom: GEOJSON_MAXZOOM, data: set([])}); map.addSource(ONE, {type: 'geojson', maxzoom: GEOJSON_MAXZOOM, data: set([])});
      map.addLayer({id: 'mz-all', type: 'line', source: SOURCE, minzoom: 9, paint: {'line-color': line, 'line-opacity': 0.75, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.8, 15, 1.6]}}, before);
      map.addLayer({id: 'mz-one-fill', type: 'fill', source: ONE, paint: {'fill-color': line, 'fill-opacity': 0.07}}, before);
      map.addLayer({id: 'mz-one-case', type: 'line', source: ONE, paint: {'line-color': halo, 'line-width': 6, 'line-opacity': 0.8}}, before);
      map.addLayer({id: 'mz-one-line', type: 'line', source: ONE, paint: {'line-color': line, 'line-width': 2.4}}, before);
      map.addLayer({id: 'mz-label', type: 'symbol', source: `${SOURCE}-at`, minzoom: 11, layout: {'text-field': ['get', 'name'], 'text-size': 12, 'symbol-sort-key': ['-', ['get', 'n']], 'text-anchor': 'center', ...(font ? {'text-font': font} : {})}, paint: {'text-color': line, 'text-halo-color': halo, 'text-halo-width': 1.6}});
      map.on('click', 'mz-label', e => { const id = e.features?.[0]?.properties?.id; if (id) show(id); });
    }
    const list = all ? data.zones.filter(z => z.id !== open?.id) : [];
    map.getSource(SOURCE).setData(set(list.map(feature))); map.getSource(`${SOURCE}-at`).setData(set(list.map(point))); map.getSource(ONE).setData(set(open ? [feature(open)] : []));
    if (!map.__mzWatch) { map.__mzWatch = true; map.on('styledata', () => { if ((open || all) && !map.getSource(ONE)) setTimeout(() => paint(map), 60); }); }
  }
  function fly(lon, lat, ring = null) {
    const map = mapNow();
    if (!map?.fitBounds) return;
    const box = map.getContainer().getBoundingClientRect(), side = document.querySelector('#panel, .panel')?.getBoundingClientRect(), under = card?.isConnected && card.offsetParent !== null ? card.getBoundingClientRect() : null, low = side && side.width > box.width * 0.8 && side.top < box.bottom ? Math.min(box.height * 0.6, Math.max(0, box.bottom - side.top)) : under ? Math.max(0, box.bottom - under.top) : 0;
    const pts = ring || [[lon - 0.003, lat - 0.003], [lon + 0.003, lat + 0.003]], xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], {padding: {top: 70, left: 50, right: 50, bottom: 50 + low}, maxZoom: 16.4, duration: still ? 0 : 1400, pitch: map.getPitch(), bearing: map.getBearing()});
  }

  /* ---- state ---- */
  function show(id) { setBeside('z', id); }
  function sync() {
    const id = asked();
    if (id && state !== 'ready') { load(); return; }
    const next = id ? zoneOf(data, id) : null;
    if (next?.id === open?.id) return;
    open = next;
    setTitleOver(open ? `${called(open)} · ${L(`ย่านของ${cfg().th}`, kind())}` : '');
    setView(open ? {lon: open.lon, lat: open.lat, province: open.province, district: open.district, subdistrict: open.subdistrict} : null);
    draw(); cardOnMap(); paint();
    const id0 = open?.id || '', arrive = Boolean(open) && flown !== id0;
    flown = id0;
    // After the page has drawn itself (going back, it frames its own view first): its shops, then the camera, then the keys.
    setTimeout(() => {
      if ((open?.id || '') !== id0) return;
      for (const tell of toggles) tell(Boolean(open));
      if (!open && closed) { (section?.querySelector(`[data-mz="open"][data-id="${closed}"]`) || section?.querySelector('#mz-title'))?.focus({preventScroll: true}); closed = ''; }
      if (arrive) { fly(open.lon, open.lat, ringOf(open)); (sheet?.closest('#panel, .panel') || panel?.parentElement)?.scrollTo?.({top: 0}); sheet?.querySelector('h2')?.focus({preventScroll: true}); }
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
  const make = (tag, name) => { const e = document.createElement(tag); e.className = name; e.addEventListener('click', press); if (lang === 'en') e.dataset.i18nSkip = ''; return e; };
  function draw() {
    if (!panel?.isConnected) return;
    section ||= make('section', 'panel-section mz'); sheet ||= make('section', 'panel-section mz mz-sheet');
    const strip = panel.querySelector('.mk-peek'), host = panel.querySelector('.mk-host');
    if (strip) { if (strip.nextElementSibling !== section) strip.after(section); } else if (host) { if (host.previousElementSibling !== section) host.before(section); } else return;
    section.setAttribute('aria-labelledby', 'mz-title');
    if (state === 'ready') { section.hidden = !view; if (view) section.innerHTML = listHTML(); }
    else if (state === 'idle' && lean() && index !== null) section.innerHTML = '';
    else { section.hidden = state !== 'loading' || !section.innerHTML; }
    if (open && state === 'ready') { sheet.setAttribute('aria-labelledby', 'mz-name'); sheet.innerHTML = sheetHTML(); if (panel.firstElementChild !== sheet) panel.prepend(sheet); } else sheet.remove();
  }
  onAddress(sync);
  return {
    after(next, v) {
      if (!next) return;
      panel = next; if (JSON.stringify(v) !== JSON.stringify(view)) more = false; view = v;
      if (state === 'ready') { sync(); draw(); return; }
      if (asked()) { load(); return; }
      if (state !== 'idle' || lean() || !v) return;
      const go = () => (globalThis.requestIdleCallback ? requestIdleCallback(load, {timeout: 5000}) : setTimeout(load, 2500));
      if (!seen) { seen = true; if (performance.getEntriesByName('citymeter:ready').length) go(); else globalThis.addEventListener?.('citymeter:ready', go, {once: true}); }
    },
    now: () => open,
  };
}
