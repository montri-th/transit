/**
 * citymeter-shell · places kept, compared and sent on (0.11.0).
 *
 * After the answer, one invitation at a time, for what the reader is doing just then (`momentOf`): keep this place, keep
 * another, compare the two, send the comparison, come back to what was kept, go on in CityMETER, talk to the team. What
 * the reader puts in stays in this browser (localStorage) and is never sent anywhere (only how many times something was kept or
 * compared is counted, js/shell/tally.js); every demo of the site reads the
 * same list. A page that cannot store simply shows no invitation to keep.
 *
 * The comparison reads the same packs as the market section (data/market of Administrative Area): people living, students,
 * workers, rooms and places within 1 km of each point, or the record of each area, the largest difference first.
 *
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {LANG} from './i18n.js';
import {DEMOS, demoUrl, currentDemo} from './datasets.js';
import {productionHref, parseAt} from './area-path.js';
import {subjectOf, SITE} from './links.js';
import {onAddress, openAddress} from './url.js';
import {MARKET_BASE, MARKET_SCHEMA, decodePoints, within, openRecord, fieldValue, placeOf, viewNow} from './market.js';
import {decodeHomes, homesPath, peopleWithin, roundPeople} from './residents.js';
import {tally} from './tally.js';

export const KEPT_KEY = 'citymeter:kept', VISITS_KEY = 'citymeter:visits', MAX_KEPT = 12, CONTACT = 'hello@landometer.com';
const L = (th, en) => (LANG === 'en' ? en : th);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const num = n => Number(n).toLocaleString('en-US');

/* ---- what is kept, in this browser only ---- */

export function createStore(storage) {
  const read = (key, empty) => { try { const v = JSON.parse(storage.getItem(key) || 'null'); return v ?? empty; } catch { return empty; } };
  const write = (key, value) => { try { storage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
  const list = () => { const v = read(KEPT_KEY, []); return Array.isArray(v) ? v.filter(x => x && x.d && typeof x.q === 'string' && x.t) : []; };
  return {
    list,
    has: item => list().some(x => x.d === item.d && x.q === item.q),
    add(item) { const all = list().filter(x => !(x.d === item.d && x.q === item.q)); all.push(item); return write(KEPT_KEY, all.slice(-MAX_KEPT)); },
    remove(item) { return write(KEPT_KEY, list().filter(x => !(x.d === item.d && x.q === item.q))); },
    visits: () => ({days: 0, last: '', ...read(VISITS_KEY, {})}),
    /** One more day this browser came: → the visits, with `last` the day before this one. */
    visit(today) { const v = read(VISITS_KEY, {}), last = v.last || ''; if (last !== today) write(VISITS_KEY, {days: (v.days || 0) + 1, last: today, before: last}); return {days: last === today ? v.days || 1 : (v.days || 0) + 1, last: last === today ? v.before || '' : last}; },
  };
}

/**
 * The view on screen as something to keep: {d, q, t, at, lon, lat, p, on}, or null for a page with nothing open. An area
 * is kept by its own name (`area`: the last step of the trail), not by the title of the page (“นักเรียน เขตคลองเตย”),
 * because it will stand beside others in a table about more than this page's subject.
 */
export function itemOf({demo, search, title, view, today, area = ''}) {
  const s = demo && subjectOf(demo.path, search);
  if (!s || !s.kind) return null;
  const q = new URLSearchParams(search);
  for (const k of ['d', 'lang', 'v3d', 'cam', 'camx', 'focus', 'view', 'lean', 'retry', 'cmp']) q.delete(k);
  const point = Number.isFinite(view?.lon) && Number.isFinite(view?.lat);
  return {d: demo.path, q: [...q].map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%2F/gi, '/').replace(/%3A/gi, ':')}`).join('&'), t: (s.kind === 'area' && String(area).trim()) || String(title).replace(/\s*·\s*CityMETER\s*$/, '').trim(), k: s.kind,
    ...(point ? {lon: view.lon, lat: view.lat, p: view.province || ''} : view?.code && view.code !== 'TH' ? {at: view.code} : s.kind === 'area' ? {at: s.id} : {}), on: today};
}

/* ---- which invitation, and when ---- */

/**
 * The one invitation of the moment. Pure.
 *   subject   something is open; isKept: it is in the list; kept: how many are; pair: two of one sort can be compared
 *   arrived   the reader came by a link someone sent, for the first time, and has not moved on yet
 *   compared  a comparison was opened in this session; comparing: one is open; days: days this browser came; views: views
 *             opened in this session; fresh: a kept place has newer data; canKeep: the browser stores
 */
export function momentOf({subject = false, isKept = false, kept = 0, pair = false, arrived = false, compared = false, days = 1, views = 1, fresh = false, canKeep = true} = {}) {
  if (!canKeep) return subject ? 'deeper' : '';
  if (kept >= 3 && (compared || days >= 3)) return 'talk';
  if (pair && !compared) return 'compare';
  if (!subject) return kept ? (fresh ? 'fresh' : 'back') : '';
  if (arrived && !kept) return 'yours';
  if (!isKept) return views >= 6 && !kept ? 'deeper' : 'keep';
  return compared ? 'deeper' : 'another';
}
/** Two or more kept places can always be compared: when the invitation says something else, or was closed, a quiet button under the list does it. */
export const offersCompare = ({pair = 0, moment = '', hushed = false} = {}) => pair >= 2 && (moment !== 'compare' || hushed);

/* ---- the comparison ---- */

const isPoint = x => Number.isFinite(x?.lon) && Number.isFinite(x?.lat);
/** Which kept places can stand side by side: the last ones that are all points, else all areas. */
export function comparable(list, most = 4) {
  const points = list.filter(isPoint), areas = list.filter(x => !isPoint(x) && x.at), level = areas.length && placeOf(areas.at(-1).at)?.level, same = areas.filter(x => placeOf(x.at)?.level === level);
  const last = list.at(-1), first = last && isPoint(last) ? [points, same] : [same, points];
  return (first.find(x => x.length >= 2) || []).slice(-most);
}
/** [what is read, its words, how: w the weight of the places, n how many there are]. */
const AROUND = [['school', 'w', 'นักเรียน', 'Students', 'คน', 'people'], ['factory', 'w', 'คนงานโรงงาน', 'Factory workers', 'คน', 'people'], ['hotel', 'w', 'ห้องพัก', 'Hotel rooms', 'ห้อง', 'rooms'], ['hospital', 'w', 'เตียงโรงพยาบาล', 'Hospital beds', 'เตียง', 'beds'],
  ['office', 'n', 'อาคารสำนักงาน', 'Office buildings', 'แห่ง', 'places'], ['transit', 'n', 'สถานีระบบราง', 'Rail stations', 'สถานี', 'stations'], ['shoppingcenter', 'n', 'ศูนย์การค้า', 'Shopping centres', 'แห่ง', 'places'], ['condominium', 'n', 'คอนโดมิเนียม', 'Condominiums', 'โครงการ', 'projects'],
  ['restaurant', 'n', 'ร้านอาหาร', 'Restaurants', 'ร้าน', 'places'], ['grocery', 'n', 'ร้านของชำและสะดวกซื้อ', 'Grocery and convenience stores', 'ร้าน', 'stores'], ['bank', 'n', 'สาขาธนาคาร', 'Bank branches', 'สาขา', 'branches'], ['pharmacy', 'n', 'ร้านยา', 'Pharmacies', 'ร้าน', 'stores']];
const FIELDS = [['pop', 'คนในทะเบียน', 'Registered people', 'คน', 'people'], ['density', 'คนต่อตารางกิโลเมตร', 'People per square kilometre', 'คน', 'people'], ['students', 'นักเรียน', 'Students', 'คน', 'people'], ['workers', 'คนงานโรงงาน', 'Factory workers', 'คน', 'people'], ['rooms', 'ห้องพัก', 'Hotel rooms', 'ห้อง', 'rooms'], ['beds', 'เตียงโรงพยาบาล', 'Hospital beds', 'เตียง', 'beds'],
  ['c:restaurant', 'ร้านอาหาร', 'Restaurants', 'ร้าน', 'places'], ['c:grocery', 'ร้านของชำและสะดวกซื้อ', 'Grocery and convenience stores', 'ร้าน', 'stores'], ['c:office', 'อาคารสำนักงาน', 'Office buildings', 'แห่ง', 'places'], ['c:shoppingcenter', 'ศูนย์การค้า', 'Shopping centres', 'แห่ง', 'places'], ['c:bank', 'สาขาธนาคาร', 'Bank branches', 'สาขา', 'branches']];

/** How far apart two or more values stand: 0 the same, larger the further. A missing value is no difference. */
export function spreadOf(values) {
  const v = values.filter(Number.isFinite);
  if (v.length < 2) return -1;
  const top = Math.max(...v), low = Math.min(...v);
  return top === low ? 0 : Math.log((top + 1) / (low + 1));
}
/** The rows of a comparison, the largest difference first; a row nobody has is left out. Pure. */
export function rankRows(rows) {
  return rows.filter(r => r.values.some(v => Number.isFinite(v) && v > 0)).map(r => ({...r, spread: spreadOf(r.values)})).sort((a, b) => b.spread - a.spread);
}

export function createReader({fetchJSON = url => fetch(url).then(r => { if (!r.ok) throw new Error(`${r.status} ${url}`); return r.json(); }), base = MARKET_BASE} = {}) {
  const files = new Map(), file = (path, decode) => { if (!files.has(path)) files.set(path, fetchJSON(`${base}data/${path}`).then(decode).catch(e => { console.warn('compare', path, e?.message || e); return null; })); return files.get(path); };
  const checked = json => { if (json?.schema !== MARKET_SCHEMA) throw new Error(`not ${MARKET_SCHEMA}`); return json; };
  const both = (a, b, x, m) => { const p = a ? within(a, x.lon, x.lat, m) : null, q = b ? within(b, x.lon, x.lat, m) : null; return p || q ? {n: (p?.n || 0) + (q?.n || 0), w: (p?.w || 0) + (q?.w || 0)} : null; };
  /** → {kind: 'points' | 'areas', rows: [{th, en, unit, unitEn, values, about}]} */
  async function read(items, m = 1000) {
    if (items.every(isPoint)) {
      const packs = await Promise.all(items.map(x => Promise.all([file(`market/points/${x.p}.json`, decodePoints), file(homesPath(x.p), decodeHomes)])));
      const homes = {th: 'คนที่อาศัยอยู่ โดยประมาณ', en: 'People living there, estimated', unit: 'คน', unitEn: 'people', about: true, values: items.map((x, i) => roundPeople(peopleWithin(packs[i][1], x.lon, x.lat, m)))};
      const rows = AROUND.map(([id, how, th, en, unit, unitEn]) => ({th, en, unit, unitEn, values: items.map((x, i) => { const p = packs[i][0]; if (!p) return null; const r = both(p.sets[id], p.edge?.[id], x, m); return r ? r[how] : null; })}));
      return {kind: 'points', m, rows: rankRows([homes, ...rows])};
    }
    const index = await file('market/index.json', checked), recs = await Promise.all(items.map(async x => { const place = placeOf(x.at), pack = await file(x.at.includes('/') ? `market/areas/${place.province}.json` : 'market/TH.json', checked); return openRecord(pack?.areas?.[x.at], index, place.level); }));
    return {kind: 'areas', names: recs.map(r => [r?.n || '', r?.e || '']), rows: rankRows(FIELDS.map(([field, th, en, unit, unitEn]) => ({th, en, unit, unitEn, values: recs.map(r => { const v = r ? fieldValue(r, field) : null; return Number.isFinite(v) ? Math.round(v) : null; })})))};
  }
  return {read};
}

/** The places by their names in the reader's language: one kept on a page in the other language takes the name of its record. Pure. */
export function inLanguage(items, names, lang = LANG) {
  return items.map((x, i) => { const [th, en] = names?.[i] || [], thai = /[\u0E00-\u0E7F]/.test(x.t), t = lang === 'en' ? (thai ? en : '') : thai ? '' : th; return t ? {...x, t} : x; });
}

/** The sentence that opens a comparison: what sets the places apart most. '' when nothing does. */
export function sayDifference(items, rows, lang = LANG) {
  const r = rows[0], en = lang === 'en';
  if (!r || !(r.spread > 0.2)) return en ? 'These places are much alike in what is counted here' : 'ที่เหล่านี้ใกล้เคียงกันในทุกเรื่องที่นับได้';
  const known = r.values.map((v, i) => ({v, i})).filter(x => Number.isFinite(x.v)).sort((a, b) => b.v - a.v), top = known[0], low = known.at(-1);
  return en ? `The largest difference is ${r.en.toLowerCase()}: ${items[top.i].t} has ${num(top.v)}, ${items[low.i].t} ${num(low.v)}`
    : `ต่างกันมากที่สุดที่${r.th}: ${items[top.i].t} ${num(top.v)} ${r.unit} · ${items[low.i].t} ${num(low.v)} ${r.unit}`;
}

/* ---- on the page ---- */

const demoNamed = path => DEMOS.find(d => d.path === path);
const hrefOf = item => { const d = demoNamed(item.d); return d ? `${demoUrl(d)}?${item.q}${LANG === 'en' ? '&lang=en' : ''}` : '#'; };
/** A comparison as a link: this demo's page with the places in `cmp`. */
export const compareLink = (demo, items) => `${SITE}/${demo}/?cmp=${encodeURIComponent(items.map(x => [x.d, x.q, x.t, ...(isPoint(x) ? [x.lon.toFixed(5), x.lat.toFixed(5), x.p] : [x.at])].map(encodeURIComponent).join('~')).join('!'))}`;
/** `cmp` of an address → the places; [] when it is not one of ours. */
export function readCompare(text) {
  return String(text || '').split('!').map(part => part.split('~').map(v => { try { return decodeURIComponent(v); } catch { return ''; } })).filter(v => v.length >= 4 && demoNamed(v[0]) && v[2])
    .map(([d, q, t, a, b, p]) => (p ? {d, q, t, lon: Number(a), lat: Number(b), p} : {d, q, t, at: a})).filter(x => isPoint(x) || parseAt(x.at)).slice(0, 4);
}

const BOOKMARK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M7 4.2h10a1 1 0 0 1 1 1V20l-6-4-6 4V5.2a1 1 0 0 1 1-1z"/></svg>';

/** Put the keep button beside the share button and the invitation under the answer. */
export function installKeep({doc = document, win = window, share = null} = {}) {
  const panel = doc.getElementById('panel'), panelView = doc.getElementById('panel-view'), demo = currentDemo(win.location.pathname);
  if (!panel || !panelView || !demo || doc.getElementById('next-step')) return null;
  let storage = null, session = null;
  try { storage = win.localStorage; storage.setItem('citymeter:probe', '1'); storage.removeItem('citymeter:probe'); session = win.sessionStorage; } catch { storage = null; }
  const store = createStore(storage || {getItem: () => null, setItem: () => { throw new Error('no storage'); }}), today = new Date().toISOString().slice(0, 10), visits = storage ? store.visit(today) : {days: 1, last: ''};
  const flag = name => { try { return session?.getItem(`citymeter:${name}`) || ''; } catch { return ''; } }, setFlag = (name, v) => { try { session?.setItem(`citymeter:${name}`, v); } catch { /* the session is not kept */ } };
  const from = (() => { try { return doc.referrer ? new URL(doc.referrer).host : ''; } catch { return ''; } })(), landed = Boolean(subjectOf(demo.path, win.location.search)?.kind) && from !== win.location.host && !flag('views');
  let views = Number(flag('views')) || 0, lastSubject = '', fresh = [], reader = null, dialog = null;

  const section = doc.createElement('section');
  section.id = 'next-step'; section.className = 'next-step'; section.hidden = true; section.setAttribute('aria-labelledby', 'next-title');
  panelView.after(section);
  const keepButton = doc.createElement('button');
  keepButton.type = 'button'; keepButton.className = 'share-button keep-button'; keepButton.hidden = true;
  if (storage && share?.button) share.button.before(keepButton);

  const now = () => itemOf({demo, search: win.location.search, title: doc.title, view: viewNow(), today, area: panel.querySelector('[aria-current="location"]')?.textContent || ''});
  const at = () => { const a = viewNow()?.code || ''; const q = parseAt(new URLSearchParams(win.location.search).get('at')); return q || (parseAt(a) || (viewNow()?.province ? parseAt(viewNow().province) : null)); };
  const production = () => productionHref('', at());

  /** The words of each moment: [heading, line, action, what it does]. */
  const WORDS = {
    yours: () => [L('ดูพื้นที่ของคุณแบบเดียวกัน', 'See your own area the same way'), L('พิมพ์ชื่อจังหวัด เขต ย่าน หรือสถานที่ที่คุณสนใจ', 'Type a province, a district, a neighbourhood or a place'), L('ค้นหาพื้นที่ของฉัน', 'Find my area'), 'find'],
    keep: () => [L('กำลังเทียบหลายที่อยู่ใช่ไหม', 'Weighing several places?'), L('เก็บที่นี่ไว้ แล้วเปิดอีกที่ เราจะบอกว่าต่างกันตรงไหน', 'Keep this one, open another, and see what sets them apart'), L('เก็บที่นี่ไว้เทียบ', 'Keep this place'), 'keep'],
    another: () => [L('เก็บแล้ว ต่อไปเลือกอีกที่', 'Kept. Now choose another'), L('เปิดที่ที่สองแล้วกดเก็บ จะได้เห็นความต่างทันที', 'Open a second place and keep it to see the difference'), L('หาอีกที่', 'Find another'), 'find'],
    compare: n => [L(`เทียบ ${n} ที่ที่เก็บไว้`, `Compare the ${n} places you kept`), L('คน โรงเรียน ที่ทำงาน ร้าน และการเดินทางรอบแต่ละที่ เรียงจากต่างมากไปน้อย', 'People, schools, work, shops and stations around each, the largest difference first'), L('เทียบเลย', 'Compare'), 'compare'],
    fresh: () => [L('ที่ที่คุณเก็บไว้มีข้อมูลใหม่', 'A place you kept has newer data'), fresh.map(x => x.t).slice(0, 2).join(' · '), L('ดูว่าเปลี่ยนอย่างไร', 'See what changed'), 'open-fresh'],
    back: n => [L('ทำต่อจากที่ค้างไว้', 'Pick up where you left off'), L(`คุณเก็บไว้ ${n} ที่ในเครื่องนี้`, `You kept ${n} ${n > 1 ? 'places' : 'place'} in this browser`), L('เปิดที่ล่าสุด', 'Open the latest'), 'open-last'],
    deeper: () => [L('ดูพื้นที่นี้ต่อใน CityMETER', 'Go on with this area in CityMETER'), L('ข้อมูลเมืองชุดอื่นของพื้นที่เดียวกัน อยู่ในที่เดียว', 'Other city data of the same area, in one place'), L('เปิด CityMETER', 'Open CityMETER'), 'production'],
    talk: () => [L('คุยกับทีม Landometer เรื่องทำเลเหล่านี้', 'Talk to the Landometer team about these places'), L('เราจะเห็นรายการที่คุณเก็บไว้ในอีเมล และช่วยอ่านต่อจากตรงนั้น', 'Your list goes in the email, so we can start from there'), L('เขียนอีเมล', 'Write an email'), 'talk'],
  };
  const chips = (list, pair = 0) => (list.length ? `<ul class="next-kept" aria-label="${esc(L('ที่ที่เก็บไว้', 'Places kept'))}">${list.slice().reverse().map(x => `<li><a href="${esc(hrefOf(x))}"><span translate="no">${esc(x.t)}</span> <small>${esc(demoNamed(x.d)?.name || '')}</small></a><button type="button" data-next="drop" data-d="${esc(x.d)}" data-q="${esc(x.q)}" aria-label="${esc(L(`เอา ${x.t} ออก`, `Remove ${x.t}`))}">×</button></li>`).join('')}</ul>${pair ? `<p class="next-again"><button type="button" class="btn quiet" data-next="compare">${esc(L(`เทียบ ${pair} ที่`, `Compare ${pair} places`))}</button></p>` : ''}<p class="next-note">${esc(L('รายการนี้อยู่ในเบราว์เซอร์เครื่องนี้เท่านั้น', 'This list stays in this browser'))}</p>` : '');
  const mail = list => { const lines = list.map(x => `- ${x.t}: ${hrefOf(x)}`).join('\n'); return `mailto:${CONTACT}?subject=${encodeURIComponent(L(`ขอคุยเรื่องทำเล ${list.length} แห่ง`, `About ${list.length} locations`))}&body=${encodeURIComponent(L(`สวัสดีครับ/ค่ะ ทีม Landometer\n\nกำลังดูทำเลเหล่านี้อยู่\n${lines}\n\nโจทย์คือ: `, `Hello Landometer team,\n\nI am looking at these places:\n${lines}\n\nWhat I need to decide: `))}`; };

  /** The invitations the reader closed: they stay closed until this visit ends. */
  const closed = name => flag('closed').split(' ').includes(name);

  let shown = '';
  function draw() {
    const item = now(), list = store.list(), pair = comparable(list), isKept = item ? store.has(item) : false;
    keepButton.hidden = !item;
    if (item) {
      keepButton.setAttribute('aria-pressed', String(isKept));
      const label = isKept ? L('เก็บแล้ว', 'Kept') : L('เก็บ', 'Keep');
      if (keepButton.dataset.label !== label) { keepButton.dataset.label = label; keepButton.innerHTML = `${BOOKMARK}<span>${esc(label)}</span>`; keepButton.setAttribute('aria-label', isKept ? L('เอาที่นี่ออกจากรายการที่เก็บไว้', 'Remove this place from the ones kept') : L('เก็บที่นี่ไว้เทียบ', 'Keep this place to compare')); }
    }
    const moment = momentOf({subject: Boolean(item), isKept, kept: list.length, pair: pair.length >= 2, arrived: landed && views <= 1, compared: flag('compared') === '1', days: visits.days, views, fresh: fresh.length > 0, canKeep: Boolean(storage)});
    const again = offersCompare({pair: pair.length, moment, hushed: Boolean(moment) && closed(moment)}) ? pair.length : 0;
    const words = moment && WORDS[moment](moment === 'compare' ? pair.length : list.length), html = !words ? '' : closed(moment) ? (list.length ? `<h3 id="next-title">${esc(L('ที่ที่เก็บไว้', 'Places kept'))}</h3>${chips(list, again)}` : '') : `<button type="button" class="next-close" data-next="hush" aria-label="${esc(L('ปิดคำแนะนำนี้', 'Close this suggestion'))}">×</button><h3 id="next-title">${esc(words[0])}</h3>${words[1] ? `<p>${esc(words[1])}</p>` : ''}<div class="next-actions">${words[3] === 'production' ? `<a class="btn primary" href="${esc(production())}">${esc(words[2])}</a>` : words[3] === 'talk' ? `<a class="btn primary" href="${esc(mail(list))}">${esc(words[2])}</a>` : `<button type="button" class="btn primary" data-next="${words[3]}">${esc(words[2])}</button>`}</div>${chips(list, again)}`;
    if (html === shown) return;
    shown = html;
    section.innerHTML = html;
    section.dataset.moment = closed(moment) ? '' : moment;
    section.hidden = !html;
  }

  function toggle() {
    const item = now();
    if (!item) return;
    if (store.has(item)) store.remove(item); else { store.add(item); tally('keep'); }
    if (!store.has(item)) setFlag('compared', '');
    draw();
    const live = doc.getElementById('announcement');
    if (live) live.textContent = store.has(item) ? L(`เก็บ ${item.t} แล้ว`, `Kept ${item.t}`) : L(`เอา ${item.t} ออกแล้ว`, `Removed ${item.t}`);
  }
  const find = () => { const box = doc.getElementById('find-input') || doc.getElementById('search'); box?.focus(); box?.scrollIntoView?.({block: 'center'}); };

  /* the comparison, in a dialog of its own */
  async function compare(items) {
    tally('compare');
    if (!dialog) {
      dialog = doc.createElement('dialog');
      dialog.className = 'compare-dialog'; dialog.setAttribute('aria-labelledby', 'compare-title');
      doc.body.append(dialog);
      dialog.addEventListener('click', async event => {
        if (event.target === dialog) { dialog.close(); return; }
        const b = event.target.closest('[data-next]');
        if (event.target.closest('a[href^="mailto:"]')) tally('team');
        if (b?.dataset.next === 'close') dialog.close();
        if (b?.dataset.next === 'send') {
          const url = compareLink(demo.path, dialog.items), title = dialog.items.map(x => x.t).join(L(' เทียบกับ ', ' and '));
          if (win.matchMedia?.('(pointer: coarse)').matches && win.navigator.share) { try { await win.navigator.share({title, text: title, url}); tally('send'); return; } catch (e) { if (e?.name === 'AbortError') return; } }
          let done = false;
          try { await win.navigator.clipboard.writeText(url); done = true; tally('send'); } catch { done = false; }
          dialog.querySelector('.share-said').textContent = done ? L('คัดลอกลิงก์ของการเทียบนี้แล้ว', 'The link to this comparison is copied') : url;
        }
      });
      dialog.addEventListener('close', () => { draw(); });
    }
    dialog.items = items;
    const head = `<div class="share-head"><h2 id="compare-title">${esc(L(`เทียบ ${items.length} ที่`, `${items.length} places compared`))}</h2><button type="button" class="btn quiet" data-next="close">${esc(L('ปิด', 'Close'))}</button></div>`;
    dialog.innerHTML = `${head}<p class="compare-say" role="status">${esc(L('กำลังอ่านรอบแต่ละที่', 'Reading around each place'))}</p>`;
    if (!dialog.open) dialog.showModal?.();
    reader ||= createReader();
    let got = null;
    try { got = await reader.read(items); } catch (e) { console.warn('compare', e); }
    if (dialog.items !== items) return;
    if (!got?.rows.length) { dialog.innerHTML = `${head}<p class="compare-say">${esc(L('อ่านข้อมูลของที่เหล่านี้ไม่สำเร็จ ลองอีกครั้งภายหลัง', 'These places could not be read; try again later'))}</p>`; return; }
    const named = inLanguage(items, got.names);
    const cell = (v, r) => (Number.isFinite(v) ? `${r.about && v === 0 ? L('น้อยกว่า 10', 'under 10') : num(v)} <small>${esc(L(r.unit, r.unitEn))}</small>` : `<span class="hint">${esc(L('ไม่มีข้อมูล', 'no data'))}</span>`);
    const best = r => { const v = r.values.filter(Number.isFinite), top = Math.max(...v); return r.spread > 0.05 ? top : NaN; };
    dialog.innerHTML = `${head}<p class="compare-say">${esc(sayDifference(named, got.rows))}</p>
<div class="table-scroll"><table class="compare-table"><thead><tr><th scope="col">${esc(got.kind === 'points' ? L('ในระยะ 1 กม.', 'Within 1 km') : L('ทั้งพื้นที่', 'In the whole area'))}</th>${named.map(x => `<th scope="col"><a href="${esc(hrefOf(x))}" translate="no">${esc(x.t)}</a></th>`).join('')}</tr></thead>
<tbody>${got.rows.map(r => `<tr><th scope="row">${esc(L(r.th, r.en))}</th>${r.values.map(v => `<td${v === best(r) ? ' class="is-most"' : ''}>${cell(v, r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
<p class="next-note">${esc(got.kind === 'points' ? L('ระยะเส้นตรง · นับเฉพาะรายการที่มีพิกัดในชุดข้อมูล CityMETER · จำนวนคนอยู่เป็นค่าประมาณจากทะเบียนราษฎรและอาคาร ไม่ใช่คนเดินผ่าน', 'Straight-line distance · only places with a point in the CityMETER datasets · people living there are estimated from the civil register and buildings, not passers-by') : L('นับจากชุดข้อมูล CityMETER ในขอบเขตเดียวกันของแต่ละพื้นที่', 'Counted from the CityMETER datasets inside each area'))}</p>
<div class="next-actions"><button type="button" class="btn primary" data-next="send">${esc(L('ส่งให้ทีมดู', 'Send to the team'))}</button><a class="btn" href="${esc(mail(items))}">${esc(L('ถามทีม Landometer', 'Ask the Landometer team'))}</a></div><p class="share-said" role="status" aria-live="polite"></p>`;
    setFlag('compared', '1');
  }

  section.addEventListener('click', event => {
    const b = event.target.closest('[data-next]'), what = b?.dataset.next, list = store.list(), way = event.target.closest('a[href]')?.href || '';
    if (way) tally(way.startsWith('mailto:') ? 'team' : /^https:\/\/(www\.)?landometer\.com\//.test(way) ? 'more' : 'next');
    if (what === 'find' || what === 'open-last' || what === 'open-fresh') tally('next');
    if (what === 'keep') toggle();
    if (what === 'hush') { setFlag('closed', `${flag('closed')} ${section.dataset.moment}`.trim()); draw(); (keepButton.hidden || !keepButton.isConnected ? doc.getElementById('panel-view') : keepButton)?.focus?.({preventScroll: true}); }
    if (what === 'find') find();
    if (what === 'compare') compare(comparable(list));
    if (what === 'drop') { store.remove({d: b.dataset.d, q: b.dataset.q}); setFlag('compared', ''); draw(); }
    if (what === 'open-last' || what === 'open-fresh') { const x = what === 'open-fresh' ? fresh[0] : list.at(-1); if (x) { if (x.d === demo.path && openAddress(x.q)) return; win.location.assign(hrefOf(x)); } }
  });
  keepButton.addEventListener('click', toggle);
  win.addEventListener?.('storage', e => { if (e.key === KEPT_KEY) draw(); });

  /** A kept place whose demo has data newer than the day it was kept, read from each demo's own freshness file. */
  async function lookForNews() {
    const list = store.list();
    if (!list.length || visits.last === '' || win.navigator.connection?.saveData) return;
    const demos = [...new Set(list.map(x => x.d))].slice(0, 6), newest = new Map();
    await Promise.all(demos.map(async d => { try { const j = await (await fetch(`${demoUrl(demoNamed(d))}data/freshness.json`)).json(); newest.set(d, (j.sources || []).map(s => String(s.newest || '')).filter(v => /^\d{4}-\d{2}/.test(v)).sort().at(-1) || ''); } catch { /* the demo says nothing */ } }));
    fresh = list.filter(x => (newest.get(x.d) || '') > (x.on || '9999'));
    if (fresh.length) draw();
  }

  let soon = 0;
  const later = () => { win.clearTimeout(soon); soon = win.setTimeout(() => {
    const s = win.location.search;
    if (s !== lastSubject) { lastSubject = s; views += 1; setFlag('views', String(views)); }
    draw();
  }, 60); };
  onAddress(later);
  win.addEventListener?.('citymeter:ready', () => {
    later();
    const shared = readCompare(new URLSearchParams(win.location.search).get('cmp'));
    if (shared.length >= 2) compare(shared);
    (win.requestIdleCallback || (fn => win.setTimeout(fn, 3000)))(lookForNews);
  }, {once: true});
  return {draw, toggle, compare, store};
}
