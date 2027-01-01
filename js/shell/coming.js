/**
 * citymeter-shell · what opens, grows or closes around the place on screen, to 2030 (0.15.0; a place names itself “here” in 0.16.0).
 *
 * One list for every demo: Administrative Area's data/market/coming.json (its DATA_METHOD.md, section 29). Stations, roads,
 * shopping centres, hospitals, hotels, estates and offices, each with the year its owner, an agency or the press gave and the page
 * where that was read. An area shows what stands in it; a point what stands within 5 km; the stations of one line are one row.
 * What is being built, what is only announced and what is late are said apart. Nothing is added up into a score, and a list
 * without a row says that it does not hold every project. Pure apart from `createPointer`, which shows a row on the page's map.
 * Part of the shared CityMETER demo shell: edit it everywhere at once (js/shell/manifest.json).
 */
import {numberText, periodLabel, dateLabel} from './trend.js';
import {mapNow} from './maplibre-guard.js';
import {decodeRing, zoneRoom} from './zones.js';

export const COMING_SCHEMA = 'citymeter-coming/1', COMING_PATH = 'market/coming.json', COMING_REACH = 5000;
/** Rows shown before “more”; the changes of the last months fold. */
const MOST = 6;

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const M_DEG = 111320;

export function decodeComing(json) {
  if (json?.schema !== COMING_SCHEMA || !Array.isArray(json.rows) || !Array.isArray(json.sources)) throw new Error(`not ${COMING_SCHEMA}`);
  return json;
}
/** A road's line: an open polyline of steps of 0.00001°, [[lon, lat], …]. */
export const lineOf = text => decodeRing(text).slice(0, -1);
const linesOf = row => (row.paths ||= (row.line || []).map(lineOf));

/* --- what a date and a state mean on a day --- */

/** The last day a date can mean: '2027' → 2027-12-31, '2027-Q2' → 2027-06-30, '2027-02' → 2027-02-28. */
export function endOf(date) {
  const [, year, rest = ''] = /^(\d{4})-?(.*)$/.exec(date), quarter = /^Q([1-4])$/.exec(rest);
  if (/^\d\d-\d\d$/.test(rest)) return date;
  const month = quarter ? quarter[1] * 3 : Number(rest) || 12;
  return `${year}-${String(month).padStart(2, '0')}-${new Date(Date.UTC(Number(year), month, 0)).getUTCDate()}`;
}
/**
 * How a row stands on `today` (YYYY-MM-DD): `gone` closed · `going` a day of closing is given · `left` that day went by, nobody has
 * checked · `here` open · `part` open in part,
 * the rest has a year · `late` its date went by and no opening was found · `moved` put off, with a new year · `building` ·
 * `said` announced or approved, no work seen.
 */
export function standOf({state, open}, today) {
  if (state === 'closed') return 'gone';
  const past = endOf(open) < today;
  if (state === 'closing') return past ? 'left' : 'going';
  if (state === 'opened' || (state === 'opened_partly' && past)) return 'here';
  return state === 'opened_partly' ? 'part' : past ? 'late' : state === 'delayed' ? 'moved' : state === 'building' ? 'building' : 'said';
}

/* --- what belongs to a place --- */

const metresTo = (row, lon, lat) => {
  const k = M_DEG * Math.cos((lat * Math.PI) / 180), at = ([x, y]) => [(x - lon) * k, (y - lat) * M_DEG];
  let best = row.lon == null ? Infinity : Math.hypot(...at([row.lon, row.lat]));
  for (const line of linesOf(row)) for (let i = 1; i < line.length; i++) {
    const [ax, ay] = at(line[i - 1]), [bx, by] = at(line[i]), dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
};
/** The point half way along the longest of some lines. */
export function halfWay(lines) {
  const k = lines.length ? Math.cos((lines[0][0][1] * Math.PI) / 180) : 1, steps = line => line.slice(1).map((p, i) => Math.hypot((p[0] - line[i][0]) * k, p[1] - line[i][1])), all = lines.map(line => [line, steps(line)]), long = ([, a]) => a.reduce((x, y) => x + y, 0);
  const best = all.sort((a, b) => long(b) - long(a))[0];
  if (!best) return null;
  let left = long(best) / 2;
  for (let i = 0; i < best[1].length; i++) { if (left <= best[1][i] || i === best[1].length - 1) { const t = best[1][i] ? left / best[1][i] : 0, [a, b] = [best[0][i], best[0][i + 1]]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; } left -= best[1][i]; }
}
const WAYS = [['เหนือ', 'north'], ['ตะวันออกเฉียงเหนือ', 'north-east'], ['ตะวันออก', 'east'], ['ตะวันออกเฉียงใต้', 'south-east'], ['ใต้', 'south'], ['ตะวันตกเฉียงใต้', 'south-west'], ['ตะวันตก', 'west'], ['ตะวันตกเฉียงเหนือ', 'north-west']];
/** The side of a point another one stands on, of eight. */
export const wayTo = (lon, lat, x, y) => WAYS[Math.round(((Math.atan2((x - lon) * Math.cos((lat * Math.PI) / 180), y - lat) * 180) / Math.PI + 360) / 45) % 8];

const byDate = (a, b) => endOf(a.row.open).localeCompare(endOf(b.row.open));
/** Rows of national reach: the railways, the motorways and expressways, the airports and ports. */
const WIDE = row => ['station', 'airport', 'port'].includes(row.kind) || ['motorway', 'expressway'].includes(row.sub);
const inside = ({province, district, subdistrict}) => row => {
  const at = [[row.p, row.d || ''], ...(row.also || [])].filter(([p]) => p === province);
  return subdistrict ? row.s === subdistrict : district ? at.some(([, d]) => d === district) : at.length > 0;
};
/**
 * What the list holds for a view: {code: 'TH' | 'KKN' | 'KKN/D/4001' | 'KKN/S/400101'} or a point {lon, lat, province, district}.
 * → {point, reach, ahead: [[year, [item, …]], …], late, past, n, building, said, far (the rest of the district of a subdistrict)}.
 * An item: {row, stand, m (metres from the point, or null), n (stations of the line), rows}.
 */
export function comingAt(doc, view, {today = new Date().toISOString().slice(0, 10), reach = COMING_REACH} = {}) {
  const point = Number.isFinite(view?.lon) && Number.isFinite(view?.lat), [province, level, code] = String(view?.code || '').split('/');
  if (!doc || (!point && !province)) return null;
  const area = point ? {province: view.province, district: view.district} : {province, district: level === 'D' ? code : '', subdistrict: level === 'S' ? code : ''};
  const here = province === 'TH' ? WIDE : inside(area), placed = row => row.lon != null || row.line;
  const found = doc.rows.map(row => ({row, m: point && placed(row) ? metresTo(row, view.lon, view.lat) : null}))
    .filter(x => (point ? (x.m == null ? Boolean(view.district) && here(x.row) : x.m <= reach) : here(x.row)))
    .map(x => ({...x, stand: standOf(x.row, today), n: 1, rows: [x.row]})).sort((a, b) => (a.m ?? Infinity) - (b.m ?? Infinity));
  const lines = new Map(), items = [];
  for (const x of found) {
    const key = x.row.kind === 'station' ? `${x.row.sub} ${x.stand}` : '', first = key && lines.get(key);
    if (first) { first.n++; first.rows.push(x.row); } else { items.push(x); if (key) lines.set(key, x); }
  }
  const past = items.filter(x => ['here', 'gone', 'left'].includes(x.stand)).sort((a, b) => byDate(b, a)), late = items.filter(x => x.stand === 'late'), next = items.filter(x => !past.includes(x) && !late.includes(x));
  const years = new Map();
  for (const x of next) { const y = x.row.open.slice(0, 4); years.set(y, [...(years.get(y) || []), x]); }
  const far = area.subdistrict ? doc.rows.filter(row => inside({province, district: area.subdistrict.slice(0, 4)})(row) && row.s !== area.subdistrict && !['here', 'gone', 'left'].includes(standOf(row, today))).length : 0;
  return {point, reach, ahead: [...years].sort(([a], [b]) => a - b).map(([y, list]) => [y, point ? list : list.sort(byDate)]), late, past, n: next.length + late.length,
    building: next.filter(x => ['building', 'part'].includes(x.stand)).length, said: next.filter(x => ['said', 'moved'].includes(x.stand)).length, far, readOn: doc.readOn, lines: doc.lines || {}, sources: doc.sources, wide: province === 'TH'};
}

/* --- its words --- */

/** kind (or kind.sub) → its pictogram in the market's set, what it is called. */
const KIND = {centre: ['shoppingcenter', 'ศูนย์การค้าหรือห้าง', 'shopping centre or store'], office: ['office', 'อาคารสำนักงาน', 'office building'], venue: ['touristdestination', 'สถานที่จัดงานหรือเที่ยว', 'events or leisure'], hotel: ['hotel', 'โรงแรม', 'hotel'],
  hospital: ['hospital', 'โรงพยาบาล', 'hospital'], campus: ['university', 'สถานศึกษา', 'campus'], government: ['governmentoffice', 'หน่วยงานรัฐ', 'office of the state'], airport: ['luggage', 'สนามบิน', 'airport'], port: ['distance', 'ท่าเรือ', 'port'], estate: ['industrialestate', 'นิคมอุตสาหกรรม', 'industrial estate'],
  road: ['road', 'ถนน', 'road'], 'road.bridge': ['road', 'สะพาน', 'bridge'], 'road.junction': ['road', 'ทางแยกหรือทางเข้าออก', 'junction'], 'road.motorway': ['road', 'มอเตอร์เวย์', 'motorway'], 'road.expressway': ['road', 'ทางพิเศษ', 'expressway'], station: ['transit', 'สถานีระบบราง', 'rail station']};
const kindOf = row => KIND[`${row.kind}.${row.sub}`] || KIND[row.kind];
const WHAT = {more: ['ขยาย', 'expansion'], redo: ['ปรับโฉม', 'refit']};
const STAND = {building: ['กำลังสร้าง', 'being built'], said: ['ประกาศแล้ว ยังไม่พบว่าลงมือ', 'announced, no work seen yet'], moved: ['เลื่อนจากกำหนดเดิม', 'put off from its first date'], part: ['เปิดบางส่วนแล้ว', 'open in part'], going: ['จะปิด', 'will close'], left: ['แจ้งไว้ว่าปิด', 'was to close'],
  here: ['เปิดแล้ว', 'open'], gone: ['ปิดแล้ว', 'closed']};
const SIZE = {rooms: ['ห้อง', 'rooms'], beds: ['เตียง', 'beds'], km: ['กม.', 'km'], nla: ['ตร.ม. ให้เช่า', 'sq m to let'], gfa: ['ตร.ม.', 'sq m'], land_rai: ['ไร่', 'rai of land', 'ที่ดิน ']};
const SAID = {developer: ['ปีจากเจ้าของโครงการ', 'year from its owner'], government: ['ปีจากหน่วยงาน', 'year from the agency'], news: ['ปีจากข่าว', 'year from the press']};

const metres = (m, L) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} ${L('ม.', 'm')}` : `${+(m / 1000).toFixed(1)} ${L('กม.', 'km')}`);
/** '2027-Q2' → “ไตรมาส 2 ปี 2570” / “Q2 2027”; `short` leaves out the year, and is '' for a year alone. */
export function dayText(date, lang, short = false) {
  const L = (th, en) => (lang === 'en' ? en : th), [, year, q] = /^(\d{4})-Q([1-4])$/.exec(date) || [];
  if (q) return short ? L(`ไตรมาส ${q}`, `Q${q}`) : L(`ไตรมาส ${q} ปี ${Number(year) + 543}`, `Q${q} ${year}`);
  const text = /^\d{4}-\d\d-\d\d$/.test(date) ? dateLabel(date, lang) : periodLabel(date, lang);
  return !short ? text : date.length === 4 ? '' : text.replace(/\s\d{4}$/, '');
}
/** A name between Thai words: a space where it starts or ends with a Latin letter, a figure or a bracket. */
const among = name => `${/^[A-Za-z0-9(]/.test(name) ? ' ' : ''}${name}${/[A-Za-z0-9)]$/.test(name) ? ' ' : ''}`;
/** The kind of a row that is the page's own place: a centre on the page of centres, a hotel on the page of hotels. */
const OWN = {shoppingcenter: 'centre', hotel: 'hotel', hospital: 'hospital', office: 'office', governmentoffice: 'government', university: 'campus', industrialestate: 'estate', touristdestination: 'venue'};
const nameOf = ({row, n}, lines, L) => {
  const line = row.kind === 'station' && lines[row.sub], name = L(row.th, row.en);
  return !line ? name : n > 1 ? L(`${line.th} · ${n} สถานี`, `${line.en}: ${n} stations`) : L(`สถานี${name} (${line.th})`, `${name} station (${line.en})`);
};

function rowHtml(x, doc, {L, lang, ico, view, pressed, own}) {
  const {row, stand, m, n} = x, seen = row.lon != null || row.line, name = nameOf(x, doc.lines, L), past = ['here', 'gone', 'going', 'left'].includes(stand);
  const first = doc.point && m != null && m < 60 && row.lon != null ? (row.kind === OWN[own] ? L('ที่นี่', 'this place') : L('ไม่ถึง 60 ม.', 'under 60 m')) : doc.point && m != null ? `${metres(m, L)}${row.lon == null ? '' : ` ${L('ทางทิศ', 'to the ')}${L(...wayTo(view.lon, view.lat, row.lon, row.lat))}`}` : doc.point ? L('ในอำเภอเดียวกัน ยังไม่รู้จุด', 'in the same district, its point is not known') : '';
  const day = dayText(row.open, lang, !past && stand !== 'late'), due = day && (row.what in WHAT ? L(` · คาดเสร็จ${/^\D/.test(day) && !/^ไตร/.test(day) ? ' ' : ''}${day}`, `, due ${day}`) : L(` · คาดเปิด${/^ไตร/.test(day) ? '' : ' '}${day}`, `, expected ${day}`));
  const told = past ? L(`${STAND[stand][0]} ${day}`, `${STAND[stand][1]} ${day}`) : stand === 'late' ? L(`เดิมบอกไว้${/^ไตร/.test(day) ? '' : ' '}${day}`, `it was given as ${day}`) : stand === 'part' ? L(`${STAND.part[0]} · คาดเปิดครบ${/^ไตร/.test(day) ? day : ` ${day || `ปี ${periodLabel(row.open, 'th')}`}`}`, `${STAND.part[1]}, all of it expected ${day || row.open}`) : L(...(stand === 'said' && row.state === 'approved' ? ['อนุมัติแล้ว ยังไม่พบว่าลงมือ', 'approved, no work seen yet'] : STAND[stand])) + due;
  const line = row.kind === 'station' ? doc.lines[row.sub] : null, done = line?.done && ['building', 'part', 'moved'].includes(stand) ? L(`${line.done[2]}คืบหน้า ${line.done[0].toFixed(1)}% ณ ${dayText(line.done[1], lang)}`, `${line.done[3]} ${line.done[0].toFixed(1)}% done on ${dayText(line.done[1], lang)}`) : '';
  const facts = [first, row.kind === 'station' ? done : L(kindOf(row)[1], kindOf(row)[2]), row.what in WHAT ? L(...WHAT[row.what]) : '', row.size ? `${L(SIZE[row.unit][2] || '', '')}${numberText(row.size, lang)} ${L(...SIZE[row.unit])}` : '', n > 1 && doc.point ? L(`ใกล้สุด ${row.th}`, `nearest: ${row.en}`) : '', line?.note ? L(line.note.th, line.note.en) : ''].filter(Boolean);
  const read = row.src.map(k => doc.sources[k]).map(([th, en, url, on]) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(L(th, en))}</a>${on ? ` ${esc(dayText(on, lang))}` : ''}`), lone = read.length === 1 && row.by === 'news' ? L(' (แหล่งเดียว)', ' (one source)') : '';
  return `<li>${ico(kindOf(row)[0])}<div>${seen ? `<button type="button" class="mk-at" data-mk="place" data-value="${esc(row.id)}" aria-pressed="${pressed === row.id}">${esc(name)}</button>` : `<b>${esc(name)}</b>`}`
    + `<p class="mk-stand is-${stand}"><i aria-hidden="true"></i>${esc(told)}</p><p>${esc(facts.join(' · '))}</p>`
    + `<p class="mk-from">${past ? '' : `${esc(L(...SAID[row.by]))} · `}${L.t('อ่านจาก', 'read at')} ${read.join(L(' และ ', ' and '))}${esc(lone)}</p></div></li>`;
}
const listHtml = (list, doc, tools) => `<ul class="mk-come">${list.map(x => rowHtml(x, doc, tools)).join('')}</ul>`;
const yearsHtml = (years, doc, tools) => `<ul class="mk-years">${years.map(([y, list]) => `<li><h5>${esc(periodLabel(y, tools.lang))}</h5>${listHtml(list, doc, tools)}</li>`).join('')}</ul>`;

/** One sentence: how many, how sure, and the nearest or the first. */
export function sayComing(doc, {lang = 'th', where = ''} = {}) {
  const L = (th, en) => (lang === 'en' ? en : th), num = v => numberText(v, lang), d = metres(doc.reach, L), next = doc.ahead.flatMap(([, list]) => list), opens = next.filter(x => x.stand !== 'going'), first = doc.point ? opens.reduce((a, b) => (b.m != null && (a?.m ?? Infinity) > b.m ? b : a), null) : opens[0], going = next.length - opens.length;
  const at = doc.wide ? L('ราง มอเตอร์เวย์ ทางพิเศษ สนามบิน และท่าเรือทั้งประเทศ', 'Railways, motorways, expressways, airports and ports of the whole country') : doc.point ? L(`ใน ${d}`, `Within ${d}`) : where;
  if (!doc.n) return L(`${doc.point ? `ใน ${d} ` : where}ยังไม่มีโครงการที่บอกปีในรายการนี้ รายการไม่ครบทุกโครงการ จึงไม่ได้แปลว่าไม่มี`, `No project with a year is on this list ${doc.point ? `within ${d}` : `in ${where}`}; the list does not hold every project, so there may be some`);
  const sure = [doc.building && L(`กำลังสร้าง ${num(doc.building)}`, `${num(doc.building)} being built`), doc.said && L(`ประกาศแล้ว ${num(doc.said)}`, `${num(doc.said)} announced`), doc.late.length && L(`เลยกำหนด ${num(doc.late.length)}`, `${num(doc.late.length)} late`), going && L(`จะปิด ${num(going)}`, `${num(going)} to close`)].filter(Boolean).join(L(' · ', ', '));
  const lead = first && (!doc.point || first.m != null) ? L(` · ${doc.point ? 'ใกล้สุด' : 'เปิดก่อน'} ${nameOf(first, doc.lines, L)} ${doc.point ? `ห่าง ${metres(first.m, L)} ` : ''}ปี ${periodLabel(first.row.open.slice(0, 4), 'th')}`, `; ${doc.point ? 'nearest' : 'first'}: ${nameOf(first, doc.lines, L)}${doc.point ? `, ${metres(first.m, L)},` : ','} ${first.row.open.slice(0, 4)}`) : '';
  return L(`${at} มี ${num(doc.n)} โครงการที่บอกปี (${sure})${lead}`, `${at}: ${num(doc.n)} ${doc.n === 1 ? 'project gives' : 'projects give'} a year (${sure})${lead}`);
}

/** The body of the block. `ico(role)` draws a pictogram of the market's set; `view` is the point the distances start at; `pressed` the row on the map; `own` the page's dataset. */
export function comingHtml(doc, {lang = 'th', ico, where = '', view = null, pressed = '', own = ''}) {
  const L = Object.assign((th, en) => (lang === 'en' ? en : th), {t: (th, en) => esc(lang === 'en' ? en : th)}), tools = {L, lang, ico, view, pressed, own}, opened = doc.past.filter(x => x.stand === 'here'), closed = doc.past.filter(x => x.stand !== 'here');
  // the rows shown at once: the nearest of a point, the first of an area; the rest of them fold, by year as well
  const all = doc.ahead.flatMap(([, list]) => list), shown = new Set((doc.point ? [...all].sort((a, b) => (a.m ?? Infinity) - (b.m ?? Infinity)) : all).slice(0, all.length > MOST + 2 ? MOST : all.length)), part = keep => doc.ahead.map(([y, list]) => [y, list.filter(x => shown.has(x) === keep)]).filter(([, list]) => list.length), rest = all.length - shown.size;
  const fold = (title, body) => `<details class="mk-fold"><summary>${esc(title)}</summary>${body}</details>`, sub = text => `<p class="mk-sub">${esc(text)}</p>`;
  return `<p class="mk-say">${esc(sayComing(doc, {lang, where}))}</p>${shown.size ? yearsHtml(part(true), doc, tools) : ''}${rest ? fold(L(`อีก ${numberText(rest, lang)} โครงการ`, `${numberText(rest, lang)} more`), yearsHtml(part(false), doc, tools)) : ''}`
    + (doc.late.length ? `${sub(L('เลยกำหนดแล้ว ยังไม่พบว่าเปิด', 'Past their date, no opening found'))}${listHtml(doc.late, doc, tools)}` : '')
    + (doc.past.length ? fold([L('เพิ่งเปลี่ยนไป', 'Just changed'), [opened.length && L(`เปิด ${numberText(opened.length, lang)}`, `${numberText(opened.length, lang)} opened`), closed.length && L(`ปิด ${numberText(closed.length, lang)}`, `${numberText(closed.length, lang)} closed`)].filter(Boolean).join(' · ')].join(': '), listHtml(doc.past, doc, tools)) : '')
    + (doc.wide ? `<p class="mk-note">${L.t('เลือกจังหวัดเพื่อดูโครงการทุกชนิด ทั้งศูนย์การค้า โรงพยาบาล โรงแรม และถนนสายย่อย', 'Choose a province for every kind: shopping centres, hospitals, hotels and smaller roads')}</p>` : '')
    + (doc.far ? `<p class="mk-note">${esc(L(`ที่อื่นในอำเภอหรือเขตเดียวกันมีอีก ${numberText(doc.far, lang)} รายการ`, `${numberText(doc.far, lang)} more elsewhere in the same district`))}</p>` : '');
}
/** Where it is from and how far it can be trusted: one line under the block. */
export const comingSource = (doc, lang) => (lang === 'en' ? `Years are those of each row’s source on its day, not a forecast by CityMETER; projects slip · read ${dateLabel(doc.readOn, lang)} · not every project is here${doc.point ? ' · straight-line distances' : ''}`
  : `ปีเป็นของแหล่งในแต่ละแถว ณ วันนั้น ไม่ใช่การคาดการณ์ของ CityMETER และเลื่อนได้ · อ่านเมื่อ ${dateLabel(doc.readOn, lang)} · ไม่ครบทุกโครงการ${doc.point ? ' · ระยะเส้นตรง' : ''}`);

/**
 * What the answer at the top may say of it, for a place that serves people (`v.say` is the verdict's): a new station close by, a big
 * shop close by that went or has a day to go, and for a centre another centre on its way.
 */
export function comingLines(v, {coming: c, L, lang, id, cfg}) {
  if (!c?.point || cfg.mode === 'base') return;
  const next = c.ahead.flatMap(([, list]) => list), near = m => x => x.m != null && x.m <= m, own = id === 'shoppingcenter' ? 60 : -1;      // a centre that closed is no news to itself
  const to = (x, word, en) => L(`${x.m < 60 ? '<60 ม.' : metres(x.m, L)} ถึง${x.row.kind === 'station' ? 'สถานี' : ''}${among(x.row.th)}ที่${word}`, `${x.m < 60 ? '<60 m' : metres(x.m, L)} to ${x.row.en}${x.row.kind === 'station' ? ' station' : ''}, ${en}`);      // the figure leads: the strip shows it large
  const rail = next.filter(near(1000)).find(x => x.row.kind === 'station' && x.stand === 'building'), went = [...next.filter(x => x.stand === 'going'), ...c.past.filter(x => x.stand !== 'here')].filter(near(1000)).find(x => x.row.kind === 'centre' && x.m > own), rival = id === 'shoppingcenter' && next.filter(near(3000)).find(x => x.row.kind === 'centre' && x.row.what === 'new' && x.stand !== 'going' && x.m > 50);
  const day = x => dayText(x.row.open, lang), opens = x => L(`คาดเปิดปี ${periodLabel(x.row.open.slice(0, 4), 'th')}`, `expected in ${x.row.open.slice(0, 4)}`);
  if (rail) v.say('opportunity', 'soon', 'ahead', 0.45, to(rail, 'กำลังสร้าง', 'being built'), opens(rail));
  if (went) v.say('risk', 'went', 'ahead', 0.5, to(went, ...({going: ['จะปิด', 'about to close'], gone: ['ปิดแล้ว', 'closed'], left: ['แจ้งว่าปิด', 'said to have closed']})[went.stand]), went.stand === 'going' ? L(`${day(went)} คนที่มาเพราะที่นั่นอาจไม่ผ่านมาอีก`, `on ${day(went)}: people who come for it may stop passing`) : L(`${day(went)} ดูหน้างานว่าคนยังผ่านแถวนี้เหมือนเดิมไหม`, `on ${day(went)}: check on site whether people still pass`));
  if (rival) v.say('risk', 'rival', 'ahead', 0.42, rival.stand === 'building' ? to(rival, 'กำลังสร้าง', 'being built') : to(rival, 'ประกาศแล้ว', 'announced'), opens(rival));
}

/* --- a row on the page's map --- */

const SOURCE = 'mk-coming';
const GEOJSON_MAXZOOM = 24;      // as every source of the family: MapLibre 5.6.2 throws under a pitched camera above the default
/**
 * One per page: `show(item, view)` draws the row (all stations of a line) and frames it with the place it is read from; `clear()` takes
 * it away. A point is a ring with its name over the pins and names of the page, under its key and controls; a road is a dashed line.
 */
export function createPointer({lang = 'th'} = {}) {
  let shown = null, box = null, flags = [], map = null;
  const set = features => ({type: 'FeatureCollection', features}), lines = () => (shown?.item.rows || []).flatMap(row => linesOf(row).map(line => ({type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: line}})));
  const ink = () => { const s = getComputedStyle(document.documentElement), dark = document.documentElement.dataset.theme === 'dark', v = (n, a, b) => s.getPropertyValue(n).trim() || (dark ? a : b); return {line: v('--text-primary', '#f2f4f7', '#1c222b'), halo: v('--surface-canvas', '#11151c', '#ffffff')}; };
  const follow = () => { for (const f of flags) { const {x, y} = map.project(f.at); f.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; } };
  /** Rings of the points; the nearest station alone is named, a road is named at its middle. */
  function plant() {
    box?.remove(); box = null; flags = []; map?.off?.('move', follow);
    if (!shown || !map) return;
    const first = shown.item.row, at = shown.item.rows.filter(row => row.lon != null).map(row => [[row.lon, row.lat], row === first]);
    if (!at.length) at.push([halfWay(linesOf(first)), true]);
    box = document.createElement('div'); box.className = 'mk-flags'; box.setAttribute('aria-hidden', 'true');
    for (const [lonLat, named] of at) { const el = document.createElement('div'); el.append(document.createElement('i')); if (named) { const b = document.createElement('b'); b.textContent = lang === 'en' ? first.en : first.th; el.append(b); box.append(el); } else box.prepend(el); flags.push({at: lonLat, el}); }
    map.getContainer().append(box); map.on('move', follow); follow();
  }
  function paint() {
    if (!map?.getStyle || (!shown && !map.getSource?.(SOURCE))) return;
    if (!map.style?._loaded) { map.once('style.load', paint); return; }
    const list = lines();
    if (!map.getSource(SOURCE)) {
      if (!list.length) return;
      const {line, halo} = ink(), layout = {'line-cap': 'round', 'line-join': 'round'};
      map.addSource(SOURCE, {type: 'geojson', maxzoom: GEOJSON_MAXZOOM, data: set([])});
      map.addLayer({id: `${SOURCE}-case`, type: 'line', source: SOURCE, layout, paint: {'line-color': halo, 'line-width': 9}});
      map.addLayer({id: `${SOURCE}-line`, type: 'line', source: SOURCE, layout: {'line-join': 'round'}, paint: {'line-color': line, 'line-width': 4, 'line-dasharray': [1.6, 0.9]}});
    }
    map.getSource(SOURCE).setData(set(list));
    if (!map.__mkWatch) { map.__mkWatch = true; map.on('styledata', () => { if (shown && lines().length && !map.getSource(SOURCE)) setTimeout(paint, 60); }); }
  }
  function show(item, view) {
    map = mapNow();
    if (!map?.fitBounds) return false;
    shown = {item};
    // on a phone the panel lies over the map: it closes, as a press on the map's own card would
    const drawer = document.querySelector('#mobile-panel'), open = drawer?.offsetParent && drawer.getAttribute('aria-expanded') === 'true';
    if (open) drawer.click();
    paint(); plant();
    const at = [...item.rows.flatMap(row => [...linesOf(row).flat(), ...(row.lon == null ? [] : [[row.lon, row.lat]])]), ...(view ? [[view.lon, view.lat]] : [])], xs = at.map(p => p[0]), ys = at.map(p => p[1]), pad = at.length > 1 ? 0 : 0.004;
    const bounds = [[Math.min(...xs) - pad, Math.min(...ys) - pad], [Math.max(...xs) + pad, Math.max(...ys) + pad]], still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frame = () => map.fitBounds(bounds, {padding: zoneRoom(map, bounds, {box: map.getContainer().getBoundingClientRect(), legend: document.getElementById('map-legend')?.getBoundingClientRect()}), maxZoom: 15.5, duration: still ? 0 : 1400, pitch: map.getPitch(), bearing: map.getBearing()});
    if (open) setTimeout(frame, 350); else frame();
    return true;
  }
  return {show, clear() { if (shown) { shown = null; paint(); plant(); } }, now: () => shown?.item.row.id || ''};
}
