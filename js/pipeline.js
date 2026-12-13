/**
 * Stations on the way (time-series plan TS-23): what the sources say about the lines under construction, on one time
 * axis, in their own words. A line's `target` (the research sheet's `source_target_dates`, written in the sheet's
 * shorthand) is read through `TARGET_WORDS` into what the source actually states — a target (“เป้าหมาย”), an
 * expectation (“คาดว่า”) or a contract completion (“กำหนดเสร็จตามสัญญา”) — with the year (and month) as written in
 * the Buddhist era and, where the sheet names it, who said it and when. None of these is an opening date and the page
 * never calls one that. A text the table does not know is left out, never shown raw and never guessed: add its
 * reading here (and a test) when the sheet gains a new phrasing.
 *
 * The axis runs from the first construction start the data holds to the latest year a source states; each line is
 * a solid bar from its construction start (when the data has one) to the data's date, then dashed to the years its
 * sources state, with a mark at each. Nothing is drawn after the data's date except those stated years: no count of
 * future stations, no forecast. Counts are stations of the selection: operating, under construction, unverified.
 */
// Self-contained (js/panel.js imports this module for the line's facts): the same helpers as js/panel.js.
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const NUMBER = new Intl.NumberFormat('th-TH', {maximumFractionDigits: 0});
const num = n => NUMBER.format(n);
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
/** “31 ต.ค. 2569” · “ก.ค. 2567” from an ISO date (as js/panel.js#thaiDate). */
const thaiDate = iso => { const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(iso || ''); if (!m) return iso || ''; const y = Number(m[1]) + 543, mo = MONTHS[Number(m[2]) - 1]; return m[3] ? `${Number(m[3])} ${mo} ${y}` : `${mo} ${y}`; };
/** The line's identity swatch, dashed for a line under construction (as js/panel.js#swatch). */
const swatch = line => `<i class="line-swatch is-construction" style="--line-color:${esc(line?.color || '')}" aria-hidden="true"></i>`;

/** The sheet's phrasings → what the source states (years in the Buddhist era as written). */
export const TARGET_WORDS = Object.freeze({
  'กรกฎาคม 2573': [{kind: 'target', year: 2573, month: 7}],
  'มกราคม 2571': [{kind: 'target', year: 2571, month: 1}],
  'พฤศจิกายน 2573': [{kind: 'target', year: 2573, month: 11}],
  '2573 target in DRT27Jul2026;2574 expectation in PDMO2Jul2026': [
    {kind: 'target', year: 2573, by: 'กรมการขนส่งทางราง', on: '2026-07-27'},
    {kind: 'expected', year: 2574, by: 'สำนักงานบริหารหนี้สาธารณะ', on: '2026-07-02'},
  ],
  '2571 target; forecast only': [{kind: 'target', year: 2571}],
  'contract1completion2572;contract2completion2571; forecasts only, not opening': [
    {kind: 'contract', year: 2572, contract: 'สัญญาที่ 1', part: 'บ้านไผ่–หนองพอก'},
    {kind: 'contract', year: 2571, contract: 'สัญญาที่ 2', part: 'หนองพอก–สะพานมิตรภาพ 3'},
  ],
});

/** The word the source uses for each kind of stated date. */
export const KIND_WORD = Object.freeze({target: 'เป้าหมาย', expected: 'คาดว่า', contract: 'กำหนดเสร็จตามสัญญา'});

/** What a line's target text states: [] for no text or a text the table does not know. */
export const targetsOf = text => TARGET_WORDS[String(text || '').trim()] || [];

/** “ก.ค. 2573” · “2571”. */
export const whenText = t => (t.month ? `${MONTHS[t.month - 1]} ${t.year}` : `${t.year}`);

/**
 * One stated date without its kind's word: “ก.ค. 2573” · “2574 (สำนักงานบริหารหนี้สาธารณะ 2 ก.ค. 2569)” ·
 * “สัญญาที่ 1 2572” (with `part`, the contract's stretch: “สัญญาที่ 1 (บ้านไผ่–หนองพอก) 2572”).
 */
export function dateText(t, {part = false} = {}) {
  const who = t.by ? ` (${t.by}${t.on ? ` ${thaiDate(t.on)}` : ''})` : '';
  const contract = t.contract ? `${t.contract}${part && t.part ? ` (${t.part})` : ''} ` : '';
  return `${contract}${whenText(t)}${who}`;
}

/** What a line's sources state, each kind's word once: “กำหนดเสร็จตามสัญญา สัญญาที่ 1 2572 · สัญญาที่ 2 2571”. */
export function saidText(targets, {part = false} = {}) {
  return Object.keys(KIND_WORD).map(kind => {
    const own = targets.filter(t => t.kind === kind);
    return own.length ? `${KIND_WORD[kind]} ${own.map(t => dateText(t, {part})).join(' · ')}` : '';
  }).filter(Boolean).join(' · ');
}

/** The line panel's facts: one <dt> per kind the source states, never “วันเปิด”. '' when nothing is stated. */
export function targetFacts(text) {
  const items = targetsOf(text);
  return Object.keys(KIND_WORD).map(kind => {
    const own = items.filter(t => t.kind === kind);
    return own.length ? `<dt>${KIND_WORD[kind]}</dt><dd>${own.map(t => esc(dateText(t, {part: true}))).join('<br>')}</dd>` : '';
  }).join('');
}

const yearBE = iso => (/^\d{4}/.test(iso || '') ? Number(iso.slice(0, 4)) + 543 : null);
/** A fractional Buddhist-era year for the axis (a month places a mark within its year; a bare year sits at its start). */
const at = (year, month = 1) => year + (month - 1) / 12;
const atISO = iso => { const m = /^(\d{4})-(\d{2})/.exec(iso || ''); return m ? at(Number(m[1]) + 543, Number(m[2])) : null; };

/**
 * The lines under construction in the selection, each with its station counts, construction start, the data's date
 * and what its sources state; sorted by the earliest stated year (lines without one last).
 */
export function buildPipeline(stations, lines, {asOf = ''} = {}) {
  const byLine = new Map();
  for (const s of stations) {
    if (s.status === 'operating') continue;
    for (const id of s.lineIds || []) {
      const c = byLine.get(id) || {construction: 0, unverified: 0};
      if (s.status === 'construction') c.construction += 1; else if (s.status === 'unverified') c.unverified += 1;
      byLine.set(id, c);
    }
  }
  const rows = lines.filter(l => l.status === 'construction' && byLine.get(l.id)?.construction).map(l => ({
    line: l, ...byLine.get(l.id), start: l.startSource || '', targets: targetsOf(l.target),
  }));
  const first = r => Math.min(...r.targets.map(t => at(t.year, t.month || 1)), Infinity);
  rows.sort((a, b) => first(a) - first(b) || a.line.name.localeCompare(b.line.name, 'th'));
  const ends = rows.flatMap(r => r.targets.map(t => at(t.year, t.month || 12)));
  const starts = rows.map(r => atISO(r.start)).filter(Number.isFinite);
  const now = atISO(asOf);
  const from = Math.floor(Math.min(now ?? Infinity, ...starts));
  const to = Math.ceil(Math.max(now ?? -Infinity, ...ends) + 0.01);
  return {rows, asOf, now, from: Number.isFinite(from) ? from : null, to: Number.isFinite(to) ? to : null};
}

/**
 * The section “สถานีที่กำลังมา”: the counts of the selection, the axis, and one row per line under construction
 * (a button that opens the line). '' when the selection holds no station under construction.
 */
export function pipelineSection(p, summary) {
  if (!p?.rows.length || p.from == null || p.to == null || p.now == null) return '';
  const span = p.to - p.from, pct = v => `${(((v - p.from) / span) * 100).toFixed(2)}%`;
  const ticks = [];
  for (let y = Math.ceil(p.from / 5) * 5; y <= p.to; y += 5) ticks.push(y);
  const now = `<p class="pipeline-now"><strong class="data-number">${num(summary.operating)}</strong> เปิดให้บริการ · <strong class="data-number">${num(summary.construction)}</strong> กำลังก่อสร้างใน ${num(p.rows.length)} โครงการ${summary.unverified ? ` · <strong class="data-number">${num(summary.unverified)}</strong> ยังยืนยันไม่ได้` : ''}</p>`;
  const kinds = Object.keys(KIND_WORD).filter(k => p.rows.some(r => r.targets.some(t => t.kind === k)));
  const key = `<ul class="pipeline-key">${kinds.map(k => `<li><i class="pipeline-mark is-${k}" aria-hidden="true"></i>${KIND_WORD[k]}</li>`).join('')}<li><i class="pipeline-now-line" aria-hidden="true"></i>ข้อมูล ${esc(thaiDate(p.asOf))}</li></ul>`;
  const edge = y => (y <= p.from ? ' class="is-first"' : y >= p.to ? ' class="is-last"' : '');
  const axis = `<div class="pipeline-axis" aria-hidden="true">${ticks.map(y => `<span${edge(y)} style="left:${pct(y)}">${y}</span>`).join('')}</div>`;
  const row = r => {
    const start = atISO(r.start);
    const latest = r.targets.length ? Math.max(...r.targets.map(t => at(t.year, t.month || 1))) : null;
    const said = saidText(r.targets);
    const words = [r.start ? `เริ่ม ${thaiDate(r.start)}` : '', said].filter(Boolean).join(' · ');
    const label = `${r.line.name} สถานีใหม่ ${num(r.construction)}${words ? ` · ${words}` : ''}`;
    return `<li><button type="button" class="pipeline-row" data-action="select-line" data-id="${esc(r.line.id)}" aria-label="${esc(label)}">
      <span class="pipeline-name">${swatch(r.line)} ${esc(r.line.short || r.line.name)}<span class="pipeline-count">สถานีใหม่ <span class="data-number">${num(r.construction)}</span></span></span>
      <span class="pipeline-track" aria-hidden="true">${ticks.map(y => `<i class="pipeline-grid" style="left:${pct(y)}"></i>`).join('')}<i class="pipeline-now-line" style="left:${pct(p.now)}"></i>`
      + (start != null ? `<i class="pipeline-built" style="left:${pct(start)};width:calc(${pct(p.now)} - ${pct(start)})"></i>` : '')
      + (latest != null ? `<i class="pipeline-ahead" style="left:${pct(p.now)};width:calc(${pct(latest)} - ${pct(p.now)})"></i>` : '')
      + r.targets.map(t => `<i class="pipeline-mark is-${t.kind}" style="left:${pct(at(t.year, t.month || 1))}"></i>`).join('')
      + `</span><span class="pipeline-words">${esc(words)}</span></button></li>`;
  };
  return `<section class="panel-section pipeline" aria-labelledby="pipeline-title">
    <div class="section-heading"><h3 id="pipeline-title">สถานีที่กำลังมา</h3><span class="hint">ตามถ้อยคำของแหล่ง</span></div>
    ${now}${key}${axis}<ol class="pipeline-list">${p.rows.map(row).join('')}</ol></section>`;
}
