/**
 * Transit · stations by เขต/อำเภอ and แขวง/ตำบล (js/sublevel.js says who stands where). Pure: no DOM, no map.
 *
 * A station is counted as everywhere on the page: one record of one line's stop (DATA_METHOD.md §2), at its reference
 * point. Lines run through many districts, so a line is never counted into one: an open area names the lines that stop in it.
 */
import {buildCountClasses, classify} from './scales.js';
import {provinceByCode} from './provinces-list.js';
import {assignSubareas, levelWord} from './shell/subareas.js';
import {esc, num, metricTile, swatch, statusPill, thaiDate} from './panel.js';

const COLLATOR = new Intl.Collator('th', {numeric: true});
const pct = (part, whole) => (!whole ? '' : part && Math.round((part / whole) * 100) === 0 ? 'ไม่ถึง 1%' : `${num(Math.round((part / whole) * 100))}%`);

/** The district of every station of a province, by its own point: '' without a point, or with one outside the province its record states. */
export function placeStations(stations, store, province, pointOf) {
  const rows = stations.filter(s => s.provinceCode === province && s.area === undefined);
  const {placeOf} = assignSubareas(rows, store, {provinceOf: s => s.provinceCode, districtOf: () => '', codeOf: () => '', pointOf});
  for (const s of rows) s.area = placeOf.get(s).district || '';
}

/** Stations per area in the page's own classes: the model js/sublevel.js, the map and its key read. */
export function buildStationModel(rows, index, {metric = 'stations'} = {}) {
  const n = new Map(index.areas.map(a => [a.id, 0]));
  for (const r of rows) if (n.has(r.area)) n.set(r.area, n.get(r.area) + 1);
  const classes = buildCountClasses([...n.values()]);
  return {metric, classes, zeroCount: 0, noDataCount: 0, areas: index.areas.map(a => { const c = classify(n.get(a.id), classes); return {id: a.id, name: a.name, value: n.get(a.id), count: n.get(a.id), state: c.state, fill: c.fill}; })};
}

/** The districts of a province by their stations, in the shape js/sublevel.js#subListHtml reads. `districts`: those of the outlines; `rows`: stations under the filters. */
export function buildDistrictLevel(rows, province, districts) {
  const areas = districts.map(d => ({id: d.code, name: d.name, nameEn: d.nameEn, province})), known = new Set(areas.map(a => a.id)), mine = rows.filter(r => r.provinceCode === province), none = mine.filter(r => !known.has(r.area)).length;
  const by = new Map(buildStationModel(mine, {areas}).areas.map(a => [a.id, {...a, state: a.value ? 'measured' : none ? 'unknown' : 'zero'}]));
  return {kind: 'D', metric: 'stations', province, areas, count: mine.length, total: mine.length, get: id => by.get(id) || null, lost: {count: none, value: none, noPoint: 0, conflict: 0, outside: none}};
}

/** The rank of a district among those of its province that hold a station: {rank, of}; null without one. */
export function districtRank(level, id) {
  const held = level.areas.map(a => level.get(a.id)).filter(a => a.value > 0), own = level.get(id)?.value || 0;
  return own ? {rank: held.filter(a => a.value > own).length + 1, of: held.length} : null;
}

/**
 * An open district, or an open subdistrict (`sub`: js/sublevel.js#subView): its stations by status, the lines that stop
 * in it (`lines`: js/profile-model.js#rankLines over its stations), its subdistricts (`subareas`) and the stations.
 */
export function renderStationArea({area, stations, summary, lines = [], total = 0, rank = null, lost = 0, sub = null, subareas = '', asOf = ''}) {
  const level = sub ? 'S' : 'D', word = levelWord(level, area.province), province = provinceByCode(area.province)?.th || area.province;
  const up = sub ? `<button type="button" class="link-button" data-action="select-area" data-id="${esc(sub.district)}">${esc(sub.over)}</button> · ` : '';
  const line = [sub ? sub.rank : rank ? `อันดับ ${num(rank.rank)} จาก ${num(rank.of)} ${word}ที่มีสถานี` : '', stations.length ? `${pct(stations.length, total)} ของสถานีใน${sub ? sub.over : province}` : ''].filter(Boolean).join(' · ');
  const empty = stations.length ? '' : sub?.note || `<div class="empty-note" role="note"><strong>${lost ? `ยังไม่พบสถานีที่ระบุ${word}นี้ได้` : `ไม่พบสถานีใน${word}นี้ตามตัวกรอง`}</strong>${lost ? `<span>อีก ${num(lost)} สถานีของจังหวัดนี้มีพิกัดอยู่นอกขอบเขต</span>` : ''}</div>`;
  const max = Math.max(1, ...lines.map(l => l.stations)), list = [...stations].sort((a, b) => COLLATOR.compare(a.name, b.name));
  return `<section class="detail-head station-area">
      <button type="button" class="btn quiet back" data-action="back">กลับ</button>
      <p class="eyebrow">${word} · ${up}<button type="button" class="link-button" data-action="select-province" data-id="${esc(area.province)}">${esc(province)}</button></p>
      <h2>${esc(`${word}${area.name}`)}</h2>${area.nameEn ? `<p class="subtle">${esc(area.nameEn)}</p>` : ''}
      ${stations.length ? `<div class="metrics compact">${metricTile(summary.operating, 'เปิดให้บริการ', 'station')}${metricTile(summary.construction, 'กำลังก่อสร้าง', 'construction')}${metricTile(summary.lines, 'สาย', 'line')}${metricTile(summary.interchanges, 'จุดเปลี่ยนสาย', 'interchange')}</div>` : ''}
      ${line ? `<p class="subtle">${esc(line)}</p>` : ''}${empty}
    </section>
    ${subareas}${lines.length ? `<section class="panel-section station-area"><div class="section-heading"><h3>สายที่จอดใน${word}นี้</h3><span class="hint">${num(lines.length)} สาย</span></div>
    <ol class="rank-list">${lines.map((l, i) => `<li><button type="button" class="rank-row" data-action="select-line" data-id="${esc(l.id)}" aria-label="${esc(l.name)} ${num(l.stations)} สถานีใน${word}นี้">
        <span class="rank-index data-number" aria-hidden="true">${i + 1}</span><span class="rank-name">${swatch(l, {construction: l.status === 'construction'})} ${esc(l.name)}<small>${esc(l.systemName || '')}</small></span>
        <span class="rank-track" aria-hidden="true"><span class="rank-fill" style="width:${Math.max(3, Math.round((l.stations / max) * 100))}%;background:${esc(l.fill || 'var(--scale-count-3)')}"></span></span><span class="rank-value data-number" aria-hidden="true">${num(l.stations)}</span></button></li>`).join('')}</ol></section>` : ''}
    ${list.length ? `<section class="panel-section station-area"><div class="section-heading"><h3>สถานี</h3><span class="hint">${num(list.length)} สถานี</span></div><ul class="outlet-list">${list.map(s => `<li><button type="button" class="station-row" data-action="select-station" data-id="${esc(s.id)}">
      <span class="station-seq" aria-hidden="true">${esc(s.codes?.[0] || '')}</span><span class="station-text"><strong>${esc(s.name)}</strong><span>${esc(s.nameEn || '')}</span></span>${s.status !== 'operating' ? statusPill(s.status) : ''}</button></li>`).join('')}</ul></section>` : ''}
    <p class="hint panel-foot">CityMETER Transit · ข้อมูล ${esc(thaiDate(asOf))} · ขอบเขต${word}: CityMETER</p>`;
}
