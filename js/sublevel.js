/**
 * จังหวัด → เขต/อำเภอ → แขวง/ตำบล: the level under the open district of a page whose open district is one selected area.
 *
 * The outlines, the place of a record and the map layers are the family's (js/shell/subareas.js; outlines published by
 * CityMETER · Administrative Area, one province at a time). The figures, the colours and the states are the page's own:
 * its colour model (js/map-layers.js#buildAreaModel) and its district panel are given an index that holds the
 * subdistricts of the open district in place of the districts, so a measure means the same thing at every level.
 * The same bytes in every demo that carries this file; what differs is said by the page (createSubLevel).
 *
 * Counting rule (js/shell/subareas.js#assignSubareas): a record's own subdistrict code first, else its point. A record
 * without either, or with a point in another district than the page counts it in, stays in its district as “ไม่ระบุแขวง”;
 * it is never moved and never dropped, so the subdistricts plus that number are the figure of the district.
 * A subdistrict without a record is a zero only when every record of the district has a place, else it is hatched: one of
 * them may stand there. A record without a recorded value adds nothing and is said apart, as one level up.
 * No figure per square kilometre: the pages that carry this file draw no ratio to an area's size.
 *
 * `opens`: the measures the level can carry (at least 60 in 100 of the records that count have a place); under another
 * measure the page stays at its districts.
 */
import {createSubareaStore, installSubareaLayers, assignSubareas, provinceOfCode, districtOfCode, levelWord, areaName, shareText,
  SUBAREA_LAYERS, SUBAREA_FILL_MAX_ZOOM} from './shell/subareas.js';
import {registerDictionary, registerNames, keepThai} from './shell/i18n.js';
import {productionHref} from './shell/area-path.js';
import {fitPitched} from './shell/camera.js';

export {provinceOfCode, districtOfCode};

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const NUMBER = {th: new Intl.NumberFormat('th-TH', {maximumFractionDigits: 0}), en: new Intl.NumberFormat('en-US', {maximumFractionDigits: 0})};
const lonLat = ring => { const out = []; for (let i = 0; i < ring.length; i += 2) out.push([ring[i] / 1e5, ring[i + 1] / 1e5]); return out; };

/* ---------- figures (pure) ---------- */

/** The page's index with the subdistricts of one district in place of its districts, each as a record of the page ({id, name, label, bbox, feature …}). */
export function subdistrictIndex(store, district, index = {}) {
  const areas = store.unitsOf(district).map(u => ({
    id: u.code, name: u.name, nameEn: u.nameEn, province: u.province, district, km2: u.areaSqm / 1e6, label: u.label, bbox: u.box.map(v => v / 1e5),
    feature: {type: 'Feature', id: u.code, properties: {id: u.code}, geometry: {type: 'MultiPolygon', coordinates: u.shapes.map(p => p.map(lonLat))}},
  }));
  return {...index, areas, byId: new Map(areas.map(a => [a.id, a]))};
}

/** The same row counted in another area: everything else is read from the row itself. */
const rowIn = (row, area) => Object.create(row, {area: {value: area, enumerable: true}});

/**
 * The subdistricts of one district under the page's filters and measure.
 *   rows       the page's rows under the filters (every district's; the district's own are taken here)
 *   buildModel the page's buildAreaModel(rows, index, {metric}) · placeOf(row) → {code, why} · index of subdistrictIndex
 * → {district, province, metric, index, areas, model, get(code) → the page's area with `state` below, rowsOf(code),
 *    rows (every row of the district, each in its subdistrict or in ''), total, count, lost: {count, value, noPoint, outside, conflict}}
 * state: measured · zero (no value there, and it is one) · no_data (records, none with a value) · unknown (no value, and a
 * record of the district may stand there). total and lost are in the measure; count and lost.count are records.
 */
export function buildSubLevel({district, index, rows, metric, buildModel, placeOf}) {
  const units = index.areas, mine = rows.filter(r => r.area === district), by = new Map(units.map(a => [a.id, []]));
  const away = {no_point: [], outside: [], conflict: []}, placed = [];
  for (const r of mine) {
    const {code, why} = placeOf(r);
    if (by.has(code)) { by.get(code).push(r); placed.push(rowIn(r, code)); } else { (away[why] || away.no_point).push(r); placed.push(rowIn(r, '')); }
  }
  /** What some rows come to in the measure, by the page's own rule. */
  const worth = list => (list.length ? Number(buildModel(list.map(r => rowIn(r, '-')), {...index, areas: [{...units[0], id: '-'}], byId: new Map()}, {metric}).areas[0]?.value) || 0 : 0);
  const none = [...away.no_point, ...away.outside, ...away.conflict], lost = {count: none.length, value: worth(none),
    noPoint: worth(away.no_point), outside: worth(away.outside), conflict: worth(away.conflict)};
  const model = buildModel(placed.filter(r => r.area), index, {metric});
  const known = new Map(model.areas.map(a => {
    const state = a.state === 'no_data' ? 'no_data' : a.value > 0 ? 'measured' : lost.count ? 'unknown' : 'zero';
    return [a.id, {...a, value: Number(a.value) || 0, count: by.get(a.id).length, state, fill: state === 'measured' || state === 'zero' ? a.fill : null}];
  }));
  const states = [...known.values()].map(a => a.state);
  return {
    district, province: units[0]?.province || '', metric, index, areas: units, rows: placed, count: mine.length, total: worth(mine), lost,
    // The page's legend reads this model: its zero is a real one only here.
    model: {...model, zeroCount: states.filter(s => s === 'zero').length, noDataCount: 0}, hatched: states.filter(s => s === 'no_data' || s === 'unknown').length,
    get: code => known.get(code) || null, rowsOf: code => by.get(code) || [],
  };
}

/* ---------- words ---------- */

const say = (lang, th, en) => (lang === 'en' ? en : th);
const cap = v => v.charAt(0).toUpperCase() + v.slice(1);
const count = (n, lang) => NUMBER[lang === 'en' ? 'en' : 'th'].format(n);
/** “แขวงคลองเตยเหนือ”; in English the name the outlines give, else the Thai. */
const nameOf = (a, lang, level = 'S') => areaName({level, name: a.name, nameEn: a.nameEn, province: a.province}, lang);
const thaiOnly = (a, lang) => (lang === 'en' && !a.nameEn ? ' lang="th" translate="no"' : '');

/** A subdistrict whose records hold nothing of the measure, while the district holds some that nobody can place: “ยังไม่พบเตียงใน”. */
const notYet = (w, lang) => say(lang, `ยังไม่พบ${w.th}ใน`, `No ${w.en[1]} found yet in`);

/**
 * The ranked list of a level: name, the figure of the measure, its share of the district and the records behind it, with
 * a bar in the subdistrict's own colour on the map; then those without a recorded value, those at nothing, and the
 * records nobody can place, with the reason.
 *   words[metric] = {th, en: [one, many], unknown: [th, en], none: [th, en], counts: [th, en]} · recordOf(metric): the measure that counts its records
 *   counts: what is counted, beside the title (without it, the unit) · names: {district: {th, en}, province: {th, en}} · limit: the rows shown before the rest folds
 * `level.kind` 'D': the districts of a province in the same words (a page whose districts are not a level of its own).
 */
export function subListHtml(level, {lang = 'th', words = {}, recordOf = () => 'count', names = {}, selected = '', limit = Infinity} = {}) {
  if (!level?.count) return '';
  const districts = level.kind === 'D', id = districts ? 'districts' : 'subdistricts', action = districts ? 'select-area' : 'select-sub';
  const w = words[level.metric], r = words[recordOf(level.metric)], records = w === r, aboveName = names[districts ? 'province' : 'district']?.[lang] || '';
  const word = levelWord(level.kind || 'S', level.province, lang), over = districts ? say(lang, 'จังหวัด', 'province') : levelWord('D', level.province, lang);
  const unit = (n, x) => (lang === 'en' ? x.en[n === 1 ? 0 : 1] : x.th), figure = (n, x) => `${count(n, lang)} ${unit(n, x)}`;
  const all = level.areas.map(a => ({a, x: level.get(a.id)})).sort((p, q) => q.x.value - p.x.value || q.x.count - p.x.count || p.a.name.localeCompare(q.a.name, 'th'));
  const held = all.filter(({x}) => x.state === 'measured'), most = Math.max(1, held[0]?.x.value || 0), of = say(lang, `ของ${over}`, `of the ${over}`);
  const row = ({a, x}, i) => {
    const share = shareText(x.value, level.total, lang), more = records ? '' : figure(x.count, r), name = nameOf(a, lang, level.kind);
    return `<li><button type="button" class="subarea-row" data-action="${action}" data-id="${esc(a.id)}"${a.id === selected ? ' aria-current="true"' : ''} aria-label="${esc(`${say(lang, 'อันดับ', 'Rank')} ${count(i + 1, lang)} ${name} ${figure(x.value, w)}, ${share} ${of}${more ? `, ${more}` : ''}`)}"><span class="subarea-rank" aria-hidden="true">${count(i + 1, lang)}</span><span class="subarea-name"><span${thaiOnly(a, lang)}>${esc(lang === 'en' ? name : a.name)}</span><small>${esc(share)} ${esc(of)}${more ? ` · ${esc(more)}` : ''}</small></span><span class="subarea-track" aria-hidden="true"><span class="subarea-bar" style="inline-size:${Math.max(3, Math.round((x.value / most) * 100))}%;background:${esc(x.fill)}"></span></span><span class="subarea-count" aria-hidden="true">${count(x.value, lang)}</span></button></li>`;
  };
  const link = ({a, x}, n = 0) => `<span><button type="button" class="subarea-link" data-action="${action}" data-id="${esc(a.id)}"${thaiOnly(a, lang)}>${esc(lang === 'en' ? nameOf(a, 'en') : a.name)}</button>${n ? ` ${esc(figure(x.count, r))}` : ''}</span>`;
  const fold = (list, title, n = 0) => (list.length ? `<details class="subarea-zero"><summary>${esc(title)} ${count(list.length, lang)} ${esc(lang === 'en' && list.length !== 1 ? `${word}s` : word)}</summary><p>${list.map(x => link(x, n)).join(' ')}</p></details>` : '');
  const at = (state, some) => all.filter(({x}) => x.state === state && Boolean(x.count) === some), {lost} = level;
  const reasons = [[lost.noPoint, 'ไม่มีพิกัดที่ใช้ได้', 'no usable point'], [lost.conflict, `พิกัดอยู่คนละ${over}`, `point in another ${over}`], [lost.outside, 'พิกัดอยู่นอกขอบเขต', 'point outside the outlines']]
    .filter(([n]) => n > 0).map(([n, th, en]) => `${say(lang, th, en)} ${count(n, lang)}`).join(' · ');
  const top = held.slice(0, limit), rest = held.slice(top.length);
  return `<section class="panel-section subarea-block" id="${id}" aria-labelledby="${id}-title"><div class="subarea-heading"><h3 id="${id}-title">${say(lang, `${word}ใน${esc(aboveName)}`, `${cap(word)}s of ${esc(aboveName)}`)}</h3><span class="subarea-hint">${esc(w.counts ? say(lang, ...w.counts) : unit(2, w))}</span></div>
    ${held.length ? `<ol class="subarea-list">${top.map(row).join('')}</ol>` : ''}
    ${rest.length ? `<details class="subarea-zero"><summary>${say(lang, `อีก ${count(rest.length, lang)} ${word}`, `${count(rest.length, lang)} more ${word}${rest.length === 1 ? '' : 's'}`)}</summary><ol class="subarea-list" start="${top.length + 1}">${rest.map((x, i) => row(x, top.length + i)).join('')}</ol></details>` : ''}
    ${fold(at('no_data', true), say(lang, w.unknown?.[0] || '', w.unknown?.[1] || ''), 1)}${fold(at('zero', true), figure(0, w), 1)}${fold(at('unknown', true), notYet(w, lang), 1)}
    ${fold(at('zero', false), say(lang, `ไม่พบ${r.none[0]}`, `No ${r.none[1]} in`))}${fold(at('unknown', false), say(lang, `ยังไม่พบ${r.none[0]}ที่ระบุ${word}ได้`, `No ${r.none[1]} placed yet in`))}
    ${lost.count ? `<p class="subarea-rest"><strong>${say(lang, `ไม่ระบุ${word}`, `${cap(word)} not known`)}</strong> <span class="subarea-number">${count(lost.value, lang)}</span> ${esc(unit(lost.value, w))}${records ? '' : ` · ${esc(figure(lost.count, r))}`}${reasons ? `<small>${esc(reasons)}</small>` : ''}</p>` : ''}</section>`;
}

/**
 * What the page's district panel needs to read as a subdistrict's (`p.sub` in js/panel.js#renderArea): the area above it,
 * its rank among the subdistricts of the district, its production link, and the line for a subdistrict that shows no
 * record while the district still holds some without a place.
 */
export function subView(level, code, {lang = 'th', words = {}, recordOf = () => 'count', names = {}, dataset = ''} = {}) {
  const x = level.get(code), word = levelWord('S', level.province, lang), of = level.areas.map(a => level.get(a.id)).filter(a => a.value > 0), r = words[recordOf(level.metric)], districtName = names.district?.[lang] || '';
  const rank = x.value > 0 ? of.filter(a => a.value > x.value).length + 1 : 0, all = level.areas.length;
  return {
    // The page's own sentences are Thai and go through its translator: these three stay Thai.
    district: level.district, over: names.district?.th || '', province: names.province?.th || '', where: [names.district?.th, names.province?.th].filter(Boolean).join(' '), word: levelWord('S', level.province),
    rank: rank && all > 1 ? say(lang, `อันดับ ${count(rank, lang)} จาก ${count(all, lang)} ${word}ใน${districtName}`, `Rank ${count(rank, lang)} of ${count(all, lang)} subdistricts in ${districtName}`) : '',
    href: productionHref(dataset, {province: level.province, kind: 'S', code}),
    boundary: say(lang, `รหัส${word} ${code} · ขอบเขต${word}ของ CityMETER · Administrative Area`, `Subdistrict code ${code} · subdistrict outline of CityMETER · Administrative Area`),
    note: !x.count && level.lost.count ? `<div class="empty-note" role="note"><strong>${say(lang, `ยังไม่พบ${r.none[0]}ที่ระบุ${word}นี้ได้`, `No ${r.none[1]} placed in this subdistrict yet`)}</strong><span>${say(lang, `อีก ${count(level.lost.count, lang)} ${r.th}ของ${esc(districtName)}ยังระบุ${word}ไม่ได้`, `${count(level.lost.count, lang)} more of ${esc(districtName)} have no known subdistrict`)}</span></div>` : '',
  };
}

/** The hatch of the map's key while the level shows one (js/app.js#renderLegend). */
export const hatchKey = (level, lang = 'th') => (level.hatched ? `<span class="legend-step" title="${esc(say(lang, `ยังไม่ทราบ: ไม่มีค่าที่บันทึก หรือยังมีรายการที่ระบุ${levelWord('S', level.province)}ไม่ได้`, 'Not known: no recorded value, or a record of the district without a known subdistrict'))}"><i class="legend-nodata" aria-hidden="true"></i>${say(lang, 'ยังไม่ทราบ', 'not known')}</span>` : '');

/* ---------- the camera ---------- */

/** Does an outline reach under a box of the screen? `project`: [lng, lat] → {x, y} · `rings`: its closed rings. Pure. */
export function reaches(project, rings, box) {
  const cx = (box.left + box.right) / 2, cy = (box.top + box.bottom) / 2, under = (x, y) => x > box.left && x < box.right && y > box.top && y < box.bottom;
  let odd = false;
  for (const ring of rings) {
    const at = ring.map(p => project(p));
    for (let i = 1; i < at.length; i++) {
      const a = at[i - 1], b = at[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8));
      for (let k = 0; k <= n; k++) if (under(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n)) return true;
      if (a.y > cy !== b.y > cy && cx < ((b.x - a.x) * (cy - a.y)) / (b.y - a.y) + a.x) odd = !odd;
    }
  }
  return odd;      // no edge under the box: it lies inside the outline, or outside it
}
/** At most `most` points of an outline, its extremes among them: enough for a fit, and quick to project. */
export function thin(points, most = 360) {
  if (points.length <= most) return points;
  const step = points.length / most, out = Array.from({length: most}, (_, i) => points[Math.floor(i * step)]);
  for (const k of [0, 1]) out.push(points.reduce((a, p) => (p[k] < a[k] ? p : a)), points.reduce((a, p) => (p[k] > a[k] ? p : a)));
  return out;
}
const outerRings = feature => { const g = feature?.geometry; return g?.type === 'Polygon' ? [g.coordinates[0]] : g?.type === 'MultiPolygon' ? g.coordinates.map(p => p[0]) : []; };
/**
 * The page's own fit of an open area (js/shell/camera.js#fitPitched), kept clear of the map's key: an outline that would lie
 * under it goes above the key or beside it, whichever shows the area larger. `key`: the element over the map, or null.
 */
export function fitArea(map, bounds, {key = null, feature = null, animate = true, duration = 650, padding, points = null, ...more}) {
  const options = {...more, points: points && thin(points)};
  let target = fitPitched(map, bounds, {...options, padding, apply: false});
  if (!target) return null;
  const rings = outerRings(feature).map(r => (r.length > 720 ? [...thin(r, 700).slice(0, 700), r[0]] : r)), k = rings.length && key?.getClientRects().length ? key.getBoundingClientRect() : null;
  if (k) {
    const at = map.getContainer().getBoundingClientRect(), gap = 12, box = {left: k.left - at.left - gap, right: k.right - at.left + gap, top: k.top - at.top - gap, bottom: k.bottom - at.top + gap};
    const start = {center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), padding: map.getPadding()};
    const hidden = camera => { map.jumpTo(camera); const yes = reaches(p => map.project(p), rings, box); map.jumpTo(start); return yes; };
    if (hidden(target)) {
      const free = [{...padding, bottom: Math.max(padding.bottom, at.height - box.top)}, {...padding, left: Math.max(padding.left, box.right)}]
        .filter(p => at.width - p.left - p.right > 160 && at.height - p.top - p.bottom > 120);
      target = free.map(p => fitPitched(map, bounds, {...options, padding: p, apply: false})).filter(c => c && !hidden(c)).sort((a, b) => b.zoom - a.zoom)[0] || target;
    }
  }
  if (animate) map.easeTo({...target, duration}); else map.jumpTo(target);
  return target;
}

/* ---------- the page's level ---------- */

/** The levels of the crumbs in English, for the name a screen reader gives them. */
const PATH = {'ประเทศไทย': 'Thailand', 'จังหวัด': 'Province', 'เขต/อำเภอ': 'District', 'แขวง/ตำบล': 'Subdistrict', 'โครงการ': 'Project', 'วิทยาเขต': 'Campus', 'ย่าน': 'Neighbourhood', 'สถานที่': 'Place', 'อปท./ย่าน': 'Local unit'};

/**
 *   fetchJSON, lang, dataset (the page's production code)
 *   index()        the page's area index · buildModel its colour model · pointOf(row), codeOf(row, store) a row's place
 *   opens(metric)  whether the level can carry a measure · words, recordOf (see subListHtml)
 *   onRead(province), onFail(province, error)   the outlines of a province arrived, or did not
 */
export function createSubLevel({fetchJSON, lang = 'th', dataset = '', index, buildModel, pointOf, codeOf = () => '', opens = () => true, words = {}, recordOf = () => 'count', onRead = null, onFail = null}) {
  const places = new WeakMap(), indexes = new Map();
  // The page's translator meets a subdistrict by its full name (a crumb, a heading, the title); the lists and the chips are written in the page's language.
  if (lang === 'en') registerDictionary({exact: {'แขวง': 'Subdistrict', 'ตำบล': 'Subdistrict', 'แขวง/ตำบล': 'Subdistrict'}, patterns: [[/^เส้นทางพื้นที่: (.+)$/, m => { const path = m[1].split(' › ').map(x => PATH[x]); return path.every(Boolean) ? `Area path: ${path.join(' › ')}` : null; }]]});
  const learn = ({units}) => { registerNames(units.filter(u => u.nameEn).map(u => [areaName(u), u.nameEn])); keepThai(units.filter(u => !u.nameEn).map(u => areaName(u))); };
  const store = createSubareaStore({fetchJSON, onLoad: (code, province) => { if (lang === 'en') learn(province); onRead?.(code); }, onError: (code, error) => onFail?.(code, error)});
  let map = null, layers = null, drawn = null, memo = null, asked = '', panel = null, fillsTo = SUBAREA_FILL_MAX_ZOOM, lit = false, told = null;

  /** Where a row stands: {code, why}, worked out once its province's outlines are here. */
  function placeOf(row) {
    if (!places.has(row)) {
      const {placeOf: at} = assignSubareas([row], store, {provinceOf: r => provinceOfCode(r.area), districtOf: r => r.area, codeOf: r => codeOf(r, store), pointOf});
      if (at.get(row).why === 'unread') return at.get(row);
      places.set(row, at.get(row));
    }
    return places.get(row);
  }
  const indexOf = district => { if (!indexes.has(district)) indexes.set(district, subdistrictIndex(store, district, index())); return indexes.get(district); };
  /** The level of a district; null without one, while its outlines are read, or under a measure it cannot carry. */
  function open(district, rows, metric) {
    if (!district || !opens(metric)) return null;
    // Outlines that did not arrive are asked for again when another district opens, never on every update of the page.
    const province = provinceOfCode(district);
    if (district !== asked || !store.stateOf(province)) { asked = district; store.ensure(province); }
    if (!rows || !store.unitsOf(district).length) return null;      // `rows` null: the page's own records are still on their way
    if (memo?.district !== district || memo.from !== rows || memo.size !== rows.length || memo.metric !== metric) {
      memo = Object.assign(buildSubLevel({district, index: indexOf(district), rows, metric, buildModel, placeOf}), {from: rows, size: rows.length});
    }
    return memo;
  }
  /** Can a subdistrict stay open under a measure? Yes while its outlines are on their way. */
  function holds(code, metric) {
    const state = store.stateOf(provinceOfCode(code));
    return opens(metric) && state !== 'failed' && (state !== 'ready' || store.find(code)?.level === 'S');
  }
  /** A subdistrict as the breadcrumb takes it; null without one, or while its outlines are not read. */
  function crumb(code) {
    const u = code ? store.find(code) : null;
    return u?.level === 'S' ? {id: u.code, name: u.name, province: u.province, district: u.district, districtName: store.find(u.district)?.name || ''} : null;
  }

  /* the map */

  /** A chip says a figure only while its district is wide enough on the screen to read one. */
  function wide(level) {
    const at = level.areas.map(a => a.bbox), [w, s, e, n] = [Math.min(...at.map(b => b[0])), Math.min(...at.map(b => b[1])), Math.max(...at.map(b => b[2])), Math.max(...at.map(b => b[3]))];
    const xy = [[w, s], [e, s], [e, n], [w, n]].map(p => map.project(p)), x = xy.map(p => p.x), y = xy.map(p => p.y);
    return Math.max(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)) >= 150;
  }
  /** Do the subdistricts carry their colours on the map now? */
  const coloured = () => Boolean(layers && drawn?.level && drawn.visible) && map.getZoom() < fillsTo;
  /** While they do the map's key keeps its scale (styles.css `.is-by-subarea`). */
  const mark = () => panel?.classList.toggle('is-by-subarea', coloured());
  /** `level` null hides the layers · `selected`: the open subdistrict, which alone keeps its colour · `chips`: names on the map. */
  function draw({level = null, selected = '', visible = true, chips = true} = {}) {
    drawn = {level, selected, visible, chips};
    if (!layers) return;
    mark(); lit = coloured();
    if (!level || !visible) { layers.update({areas: []}); return; }
    const w = words[level.metric], r = words[recordOf(level.metric)], units = store.unitsOf(level.district), inside = code => !selected || code === selected;
    const figure = (n, x) => `${count(n, lang)} ${lang === 'en' ? x.en[n === 1 ? 0 : 1] : x.th}`, value = code => { const x = level.get(code); return x.state === 'measured' || x.state === 'zero' ? count(x.value, lang) : x.count ? figure(x.count, r) : say(lang, 'ยังไม่ทราบ', 'not known'); };
    drawn.wide = wide(level);
    layers.update({areas: units, countOf: code => level.get(code).value, colorOf: code => level.get(code).fill || '', unplaced: level.lost.count, selected, frame: true, chips: chips && drawn.wide, fill: inside,
      labelled: a => level.get(a.code).count > 0 || a.code === selected, valueText: value,
      titleOf: a => { const x = level.get(a.code); return `${areaName(a, lang)}: ${[x.state === 'measured' || x.state === 'zero' ? figure(x.value, w) : '', w !== r && x.count ? figure(x.count, r) : ''].filter(Boolean).join(' · ') || say(lang, 'ยังไม่ทราบ', 'not known')}`; }});
    // Records without a recorded value: the shared layers know a figure or a zero, so their hatch is set here.
    const fills = map.getLayer(SUBAREA_LAYERS.hatch)?.source, lines = map.getLayer(SUBAREA_LAYERS.zero)?.source;
    for (const a of units) if (level.get(a.code).state === 'no_data' && inside(a.code)) { map.setFeatureState({source: fills, id: a.code}, {filled: false, unknown: true}); map.setFeatureState({source: lines, id: a.code}, {zero: false}); }
  }
  const settled = () => {
    if (drawn?.level && drawn.visible && layers && wide(drawn.level) !== drawn.wide) draw(drawn);
    // Closer in the colours give way to the buildings; further out they come back: the page reads its buildings again.
    if (drawn?.level && coloured() !== lit) { lit = !lit; told?.(lit); }
  };
  return {
    store, open, holds, crumb, placeOf, draw, coloured,
    ensure: district => { asked = district; return store.ensure(provinceOfCode(district)); },
    /** The outline of a district as its subdistricts draw it, for a fit before the page's own frame of it is read; null while they are not. */
    outline: district => { const rings = store.unitsOf(district).flatMap(u => u.shapes.map(p => lonLat(p[0]))), step = Math.max(1, Math.ceil(rings.reduce((n, r) => n + r.length, 0) / 400));
      return rings.length ? {type: 'Feature', properties: {id: district}, geometry: {type: 'MultiPolygon', coordinates: rings.map(r => [r.filter((_, i) => i % step === 0 || i === r.length - 1)])}} : null; },
    crumbOf: (row, metric) => (row?.area && opens(metric) ? crumb(placeOf(row).code) : null),
    listHtml: (level, more) => subListHtml(level, {lang, words, recordOf, ...more}),
    view: (level, code, more) => subView(level, code, {lang, words, recordOf, dataset, ...more}),
    /** The Thai word of the level, for the page's own sentences. */
    word: level => levelWord('S', level.province),
    wordOf: district => (district ? levelWord('S', provinceOfCode(district)) : ''),
    /** The map's key: {name, title, hatch}. `label`: the page's Thai word for the measure. */
    key: (level, label, names) => ({hatch: hatchKey(level, lang), name: say(lang, `${levelWord('S', level.province)} · ${label}`, `Subdistrict · ${cap(words[level.metric].en[1])}`),
      title: say(lang, `${label}รวมต่อ${levelWord('S', level.province)}ใน${names.district.th} · สีเข้ม = มาก`, `${cap(words[level.metric].en[1])} per subdistrict of ${names.district.en} · darker = more`)}),
    waitingHtml: district => `<section class="detail-head"><button type="button" class="btn quiet back" data-action="back">${say(lang, 'กลับ', 'Back')}</button><p class="hint" aria-busy="true">${say(lang, `กำลังอ่านขอบเขต${levelWord('S', provinceOfCode(district))}`, 'Reading the subdistrict outlines')}</p></section>`,
    /**
     * Fills and outlines under the page's first line layer and its district outlines. A press on a fill goes through the page's one
     * click handler (hitTest); a page whose layers take their presses themselves gives `accept` and gets it in `onPick`.
     * `onColours(on)`: the map stopped at a zoom where the colours give way to the buildings, or came back.
     */
    install(target, {container, beforeId, lineBeforeId, onPick, accept = () => false, onColours = null}) {
      map = target; told = onColours;
      layers = installSubareaLayers(map, {container, beforeId, lineBeforeId, onPick, accept, lang});
      panel = container?.closest?.('.map-panel') || null;
      map.on('moveend', settled); map.on('zoom', mark);
      if (drawn) draw(drawn);
    },
    /** Where the fills give way: the relief of a hilly site shows from its own zoom (js/app.js, terrain). */
    fillTo(zoom) { fillsTo = Math.min(zoom, SUBAREA_FILL_MAX_ZOOM); if (map) mark(); for (const id of [SUBAREA_LAYERS.fill, SUBAREA_LAYERS.hatch, SUBAREA_LAYERS.zero]) if (map?.getLayer(id)) map.setLayerZoomRange(id, 0, Math.min(zoom, SUBAREA_FILL_MAX_ZOOM)); },
    hitTest: point => (layers && drawn?.level ? layers.hitTest(point) : ''),
    boxes: () => (layers && drawn?.level ? layers.boxes() : []),
    dispose() { map?.off('moveend', settled); map?.off('zoom', mark); panel?.classList.remove('is-by-subarea'); layers?.dispose(); layers = null; map = null; },
  };
}
