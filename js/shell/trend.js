/**
 * citymeter-shell · how one figure changed over time, read the same way in every demo (0.7.0, time-series plan TS-02;
 * 0.7.2 a stock read by its averages, a break's definition in English, bars inside their slots; 0.7.3 a vertical axis
 * of round values on hairlines, and every period's values beside its column on a pointer, a tap or the arrow keys;
 * 0.7.4 a percentage only between two positive values, and the parts of a flow read one by one — P-T36; a pack of
 * several trend files of one area in one file, `trendFromPack`).
 *
 * Input: a trend file `citymeter-trend/1` (the hub's docs/time-series/trend.schema.json): one measure, its source, the
 * time axis, the boundary, the definition segments and, per area address `at`, rows [period, value, state(, part)].
 * The rules are the plan's §4.4, the same in every demo:
 *   order      what was measured → the parent area over the same periods → the reading (a word with its counts)
 *   yearly     the latest year against the first year of the window; every year of the window must be measured
 *   monthly    the latest 12 months against the 12 before; at least `minMeasured` (22) of the 24 measured, and a month
 *              is compared only when it and the same month a year earlier are both measured (the count is said when
 *              fewer than 12 pairs remain); a count per period (`measure.stock` false: visitors, new registrations) is
 *              read by its 12-month totals, a stock (`measure.stock` true: people in the registry, shops open) by its
 *              12-month averages — never a sum of levels (0.7.2); the change and the counts are the same either way
 *   flat       a change within ±flatPct (2 %) of the first value, read on the figure as printed, is ทรงตัว
 *   percent    only between two positive values (0.7.4, P-T36): when the first or the last value of a reading is zero or
 *              negative — a net that changes sign, a count that falls to 0 — the change is said in the measure's own
 *              unit (“−19 แห่ง”), never as a percentage; the word and the flat test stay the same
 *   parts      a flow (`measure.parts`: started and closed, registered and dissolved) is read part by part, each with its
 *              own sentence and badge named by the part (`readings`, 0.7.4); the chart keeps the net line
 *   steadiness ต่อเนื่อง ≥ 80 % of the steps go the way of the whole · เป็นส่วนใหญ่ 60–79 % · ขึ้นลงสลับ < 60 %; the
 *              counts are always printed beside the word
 *   words      เพิ่มขึ้น · ทรงตัว · ลดลง · ข้อมูลยังไม่พอ — never a forecast: nothing is drawn after the last measured
 *              period, and no line runs past it
 *   segments   one line per definition; a direction never crosses a segment's edge, an edge on screen is a break mark
 *              with the new definition in the page's language (`definitionEn` in English, 0.7.2)
 *   windows    1 · 5 · 10 years, offered only inside the latest definition, and ทั้งหมด (every segment, broken)
 *   states     EVID-05: a missing value is never 0 and never joined across; preliminary periods carry a label
 *   years      พ.ศ. on Thai pages, ค.ศ. in English; addresses and files keep ค.ศ. (`yyyy`, `yyyy-mm`)
 * Colour: the theme's own tokens through trend.css — lines `--series-N-ink`, bars `--series-N-fill`
 * (landometer-series-10-v8, DATAVIZ-05), states their EVID-05 tokens. This module writes no colour value. A series also
 * differs by its dash and its marker, the legend names it, and every chart comes with a table (DATAVIZ-01). The SVG
 * carries no text, so nothing on a 393 px screen shrinks under the caption size: labels and tips are HTML around it.
 * The axis (0.7.3): at most four round values (1, 2, 2.5 or 5 times a power of ten) from the first to the last hairline,
 * 0 on it for bars, parts and a season, millions as “ล้าน” · “M”, a count never on a fractional step. A bar stands in
 * the middle of its own slot, so the first and the last bar stay inside the chart however few periods there are (0.7.2).
 * An increase is not called good nor a decrease bad: the badge is one neutral style with an arrow, a sign and a word.
 *
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {LANG} from './i18n.js';

export const TREND_SCHEMA = 'citymeter-trend/1';
/**
 * A pack: several trend files of one area in one file, `{schema, area, measures, docs: {measure id: citymeter-trend/1}}`
 * (0.7.4, time-series plan OD-T33 ข — the population files of Administrative Area, one per place instead of five).
 */
export const TREND_PACK_SCHEMA = 'citymeter-trend-pack/1';
/** One measure's trend file out of a pack, or a plain trend file as it is; null when the pack does not hold the measure. */
export const trendFromPack = (json, id) => (json?.schema === TREND_PACK_SCHEMA ? json.docs?.[id] ?? null : json);
export const STATES = Object.freeze(['measured', 'measured_zero', 'no_data', 'out_of_scope', 'suppressed', 'not_yet']);
export const CHIPS = Object.freeze(['1y', '5y', '10y', 'all']);
/** The series a role takes in landometer-series-10-v8 unless the caller says otherwise: the area, its parent, theirs. */
export const ROLE_SERIES = Object.freeze([8, 2, 9]);

const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const YEAR = /^\d{4}$/, MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const CHIP_YEARS = {'1y': 1, '5y': 5, '10y': 10};
const ARROW = {up: '▲', down: '▼', flat: '◆'};
const WORDS = {
  th: {up: 'เพิ่มขึ้น', flat: 'ทรงตัว', down: 'ลดลง', insufficient: 'ข้อมูลยังไม่พอ'},
  en: {up: 'Up', flat: 'Flat', down: 'Down', insufficient: 'Not enough data'},
};
const STEADY = {
  th: {consistent: 'ต่อเนื่อง', mostly: 'เป็นส่วนใหญ่', mixed: 'ขึ้นลงสลับ'},
  en: {consistent: 'consistently', mostly: 'mostly', mixed: 'unevenly'},
};
/** EVID-05 labels as LDS 0.9.7 words them; a measured zero is the numeral. */
const STATE_TEXT = {
  th: {measured_zero: '0', no_data: 'ไม่มีข้อมูล', out_of_scope: 'นอกขอบเขตข้อมูล', suppressed: 'ปิดค่า', not_yet: 'ยังไม่ถึงรอบข้อมูล'},
  en: {measured_zero: '0', no_data: 'No data', out_of_scope: 'Out of scope', suppressed: 'Suppressed', not_yet: 'Not yet available'},
};
const MARKERS = ['circle', 'square', 'triangle', 'diamond'];

const en = lang => lang === 'en';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const round1 = x => Math.round(x * 10) / 10;
const NF = {th: new Intl.NumberFormat('th-TH', {maximumFractionDigits: 2}), en: new Intl.NumberFormat('en-US', {maximumFractionDigits: 2})};

export const isMeasured = state => state === 'measured' || state === 'measured_zero';

/** '2026' → 2026 · '2026-10' → months since year 0 · anything else → null. */
export function periodIndex(period) {
  if (YEAR.test(period)) return Number(period);
  if (MONTH.test(period)) return Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7)) - 1;
  return null;
}

/** The period `steps` grains after `period` (before, when negative), in the same form. */
export function shiftPeriod(period, steps) {
  if (YEAR.test(period)) return String(Number(period) + steps);
  const i = periodIndex(period) + steps;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

/** 2026 → “2569” on a Thai page, “2026” in English · 2026-10 → “ต.ค. 2569” · “Oct 2026”. */
export function periodLabel(period, lang = LANG) {
  if (YEAR.test(period)) return en(lang) ? period : String(Number(period) + 543);
  if (MONTH.test(period)) {
    const year = Number(period.slice(0, 4)), month = Number(period.slice(5, 7)) - 1;
    return en(lang) ? `${EN_MONTHS[month]} ${year}` : `${TH_MONTHS[month]} ${year + 543}`;
  }
  return String(period ?? '');
}
export const spanLabel = (a, b, lang = LANG) => (a === b ? periodLabel(a, lang) : `${periodLabel(a, lang)} – ${periodLabel(b, lang)}`);
/** '2026-12-12' → “12 ธ.ค. 2569” · “12 Dec 2026”. */
export function dateLabel(iso, lang = LANG) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!m) return '';
  return `${Number(m[3])} ${periodLabel(`${m[1]}-${m[2]}`, lang)}`;
}

/** A number with its grouping and a true minus sign: 6165852 → “6,165,852” · −12 → “−12”. */
export function numberText(v, lang = LANG) {
  if (!Number.isFinite(v)) return '';
  const text = NF[en(lang) ? 'en' : 'th'].format(Math.abs(v));
  return v < 0 ? `−${text}` : text;
}
/** A sentence's number: from a million up “57.29 ล้าน” · “57.29 million”, otherwise the full number. */
export function compactText(v, lang = LANG) {
  if (!Number.isFinite(v)) return '';
  if (Math.abs(v) < 1e6) return numberText(v, lang);
  return `${v < 0 ? '−' : ''}${(Math.abs(v) / 1e6).toFixed(2)} ${en(lang) ? 'million' : 'ล้าน'}`;
}
/** “+0.8%” · “−26.3%” (a true minus sign) · “0.0%”. */
export function pctText(p) {
  if (!Number.isFinite(p)) return '';
  const r = round1(p);
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toFixed(1)}%`;
}
/** A change in the measure's own unit when there is no percentage (the first value is 0): “+12”. */
export const deltaText = (d, lang = LANG) => (Number.isFinite(d) ? `${d > 0 ? '+' : ''}${numberText(d, lang)}` : '');

const covers = (segment, period) => period.slice(0, segment.from.length) >= segment.from && period.slice(0, segment.to.length) <= segment.to;

/** The definition segments, or one segment over the file's time axis when it declares none. */
export const segmentsOf = doc => (doc.segments?.length ? doc.segments : [{id: 'all', from: doc.time.start, to: doc.time.end, definition: ''}]);
export const segmentIndex = (doc, period) => segmentsOf(doc).findIndex(s => covers(s, period));

/**
 * One area's points, oldest first: {period, value, state, prelim}. A measure with parts (S3) gives one part, or with
 * no part the net (Σ sign × value) of the periods where every part is measured; elsewhere the net keeps the state that
 * stops it (not_yet, then suppressed, out_of_scope, no_data). A value, and the preliminary mark, are kept only on a measured state.
 */
export function seriesOf(doc, at, part) {
  const rows = doc.areas?.[at] || [];
  const parts = doc.measure?.parts || [];
  const from = doc.time?.preliminaryFrom || null;
  const point = (period, value, state) => ({period, value: isMeasured(state) ? value : null, state, prelim: Boolean(from) && period >= from && isMeasured(state)});
  const byPeriod = (a, b) => periodIndex(a.period) - periodIndex(b.period);
  if (!parts.length || part) return rows.filter(r => !part || r[3] === part).map(r => point(r[0], r[1], r[2])).sort(byPeriod);
  const periods = new Map();
  for (const r of rows) if (parts.some(p => p.id === r[3])) (periods.get(r[0]) || periods.set(r[0], {}).get(r[0]))[r[3]] = r;
  return [...periods].map(([period, cells]) => {
    const states = parts.map(p => cells[p.id]?.[2] || 'no_data');
    if (states.every(isMeasured)) {
      const net = parts.reduce((sum, p) => sum + (p.sign ?? 1) * cells[p.id][1], 0);
      return point(period, net, net === 0 ? 'measured_zero' : 'measured');
    }
    return point(period, null, ['not_yet', 'suppressed', 'out_of_scope', 'no_data'].find(s => states.includes(s)) || 'no_data');
  }).sort(byPeriod);
}

export const lastMeasured = series => [...series].reverse().find(p => isMeasured(p.state)) || null;

/**
 * The window of a range chip, or null when the chip does not fit: {chip, start, end, segment, segIndex}. It ends at the
 * last measured period. 1 · 5 · 10 years go back that many years (12, 60, 120 months) and must stay inside the latest
 * definition; `all` starts at the first period of the file and may span several segments (each its own line).
 */
export function windowOf(doc, at, chip = 'all', {part} = {}) {
  const series = seriesOf(doc, at, part);
  const last = lastMeasured(series);
  if (!last) return null;
  const segments = segmentsOf(doc);
  const segIndex = Math.max(0, segmentIndex(doc, last.period));
  const segment = segments[segIndex];
  if (chip === 'all') return {chip, start: series[0].period, end: last.period, segment, segIndex};
  const years = CHIP_YEARS[chip];
  if (!years) return null;
  const start = shiftPeriod(last.period, MONTH.test(last.period) ? -(12 * years - 1) : -years);
  if (!covers(segment, start) || periodIndex(series[0].period) > periodIndex(start)) return null;
  return {chip, start, end: last.period, segment, segIndex};
}
export const chipsOf = (doc, at, opts) => CHIPS.filter(chip => windowOf(doc, at, chip, opts));

function settle(out, read, [high, middle]) {
  const delta = read.latest.value - read.base.value;
  // the flat test reads the change against the first value; a percentage is printed only between two positive values
  // (0.7.4, P-T36): a net that changes sign (7 → −12 is not “−271.4%”) or a value at or below 0 is said in its unit
  const ratio = read.base.value !== 0 ? (delta / Math.abs(read.base.value)) * 100 : null;
  const pct = read.base.value > 0 && read.latest.value > 0 ? ratio : null;
  const state = ratio === null ? (delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat')
    : Math.abs(round1(ratio)) <= out.flatPct ? 'flat' : ratio > 0 ? 'up' : 'down';
  const same = state === 'up' ? read.steps.up : state === 'down' ? read.steps.down : null;
  const share = same === null || !read.steps.total ? null : (same / read.steps.total) * 100;
  const steady = share === null ? null : share >= high ? 'consistent' : share >= middle ? 'mostly' : 'mixed';
  return {...out, ...read, state, delta, pct, share, steady};
}

/**
 * The reading of one area: {rule, state: up | flat | down | insufficient | none, base, latest, delta, pct, steps
 * {up, down, equal, total}, steady, share, prelim, pairs, grain, reason …}. `span` {start, end} reads another area over
 * the very periods of a first reading (the parent's comparison). A monthly reading ignores the chip: it is always the
 * latest 12 months against the 12 before.
 */
export function direction(doc, at, {chip = 'all', part, span} = {}) {
  const rule = doc.direction?.rule || 'none';
  const out = {rule, flatPct: doc.direction?.flatPct ?? 2};
  if (rule === 'none') return {...out, state: 'none'};
  const steadiness = doc.direction?.consistency || [80, 60];
  const series = seriesOf(doc, at, part);
  const by = new Map(series.map(p => [p.period, p]));
  const last = lastMeasured(series);
  if (!last) return {...out, state: 'insufficient', reason: 'empty'};
  const end = span?.end ?? last.period;
  const endSegment = segmentIndex(doc, end);
  if (rule === 'yearly-first-last') {
    const start = span?.start ?? (chip === 'all' ? series.find(p => segmentIndex(doc, p.period) === endSegment && isMeasured(p.state))?.period : windowOf(doc, at, chip, {part})?.start);
    if (!start) return {...out, state: 'insufficient', reason: 'window'};
    const periods = [];
    for (let p = start; periodIndex(p) <= periodIndex(end); p = shiftPeriod(p, 1)) periods.push(p);
    if (periods.length < 2) return {...out, state: 'insufficient', reason: 'short'};
    if (periods.some(p => segmentIndex(doc, p) !== endSegment)) return {...out, state: 'insufficient', reason: 'break'};
    const missing = periods.filter(p => !isMeasured(by.get(p)?.state));
    if (missing.length) return {...out, state: 'insufficient', reason: 'gap', missing};
    const values = periods.map(p => by.get(p).value);
    const steps = {up: 0, down: 0, equal: 0, total: values.length - 1};
    for (let i = 1; i < values.length; i++) steps[values[i] > values[i - 1] ? 'up' : values[i] < values[i - 1] ? 'down' : 'equal']++;
    return settle(out, {grain: 'year', base: {start, end: start, value: values[0]}, latest: {start: end, end, value: values.at(-1)}, steps,
      prelim: periods.filter(p => by.get(p).prelim).length, pairs: null}, steadiness);
  }
  if (rule === 'monthly-12v12') {
    if (!MONTH.test(end)) return {...out, state: 'insufficient', reason: 'window'};
    const months = Array.from({length: 24}, (_, k) => shiftPeriod(end, k - 23));
    if (months.some(m => { const s = segmentIndex(doc, m); return s >= 0 && s !== endSegment; })) return {...out, state: 'insufficient', reason: 'break'};
    const need = doc.direction?.minMeasured ?? 22;
    const measured = months.filter(m => isMeasured(by.get(m)?.state)).length;
    if (measured < need) return {...out, state: 'insufficient', reason: 'few', measured, need, of: 24};
    const pairs = [];
    for (let k = 0; k < 12; k++) {
      const a = by.get(months[k]), b = by.get(months[k + 12]);
      if (isMeasured(a?.state) && isMeasured(b?.state)) pairs.push([a.value, b.value]);
    }
    const steps = {up: pairs.filter(([a, b]) => b > a).length, down: pairs.filter(([a, b]) => b < a).length, equal: pairs.filter(([a, b]) => b === a).length, total: pairs.length};
    // a count per period adds up over 12 months; a stock is a level, so its 12 months are averaged (the change is the same)
    const stock = doc.measure?.stock === true;
    const sum = i => pairs.reduce((s, pair) => s + pair[i], 0) / (stock ? pairs.length : 1);
    return settle(out, {grain: 'month', stock, base: {start: months[0], end: months[11], value: sum(0)}, latest: {start: months[12], end: months[23], value: sum(1)}, steps,
      prelim: months.filter(m => by.get(m)?.prelim && isMeasured(by.get(m)?.state)).length, pairs: pairs.length,
      decimals: pairs.flat().some(v => !Number.isInteger(v)) ? 1 : 0}, steadiness);
  }
  return {...out, state: 'insufficient', reason: 'rule'};
}

/** “ลดลง · ต่อเนื่อง” · “ทรงตัว” · “Down · consistently”; '' for a reading without a direction rule. */
export function directionLabel(d, lang = LANG) {
  const words = WORDS[en(lang) ? 'en' : 'th'];
  if (!words[d?.state]) return '';
  return d.steady && d.state !== 'flat' ? `${words[d.state]} · ${STEADY[en(lang) ? 'en' : 'th'][d.steady]}` : words[d.state];
}

/** The counts that stand beside the word: “ลดลง 10 ใน 10 ปี” · “ลดลง 5 · เพิ่ม 5” · “สูงกว่าเดือนเดียวกันของปีก่อน 7 ใน 12 เดือน”. */
export function countsText(d, lang = LANG) {
  const s = d?.steps;
  if (!s || !['up', 'down', 'flat'].includes(d.state)) return '';
  const e = en(lang);
  if (d.grain === 'month') {
    const higher = d.state === 'up' || (d.state === 'flat' && (d.delta ?? 0) >= 0);
    const n = higher ? s.up : s.down;
    return e ? `${higher ? 'above' : 'below'} the same month a year earlier in ${n} of ${s.total} months`
      : `${higher ? 'สูงกว่า' : 'ต่ำกว่า'}เดือนเดียวกันของปีก่อน ${n} ใน ${s.total} เดือน`;
  }
  if (d.state === 'up') return e ? `up in ${s.up} of ${s.total} years` : `เพิ่มขึ้น ${s.up} ใน ${s.total} ปี`;
  if (d.state === 'down') return e ? `down in ${s.down} of ${s.total} years` : `ลดลง ${s.down} ใน ${s.total} ปี`;
  const ways = [[e ? 'down' : 'ลดลง', s.down], [e ? 'up' : 'เพิ่ม', s.up]];
  if ((d.delta ?? 0) >= 0) ways.reverse();
  if (s.equal) ways.push([e ? 'unchanged' : 'เท่าเดิม', s.equal]);
  return ways.map(([word, n]) => `${word} ${n}`).join(' · ');
}

/** Why a reading has no direction, in a short phrase. */
export function reasonText(d, lang = LANG) {
  const e = en(lang);
  switch (d?.reason) {
    case 'gap': return e ? `no measured value for ${d.missing.map(p => periodLabel(p, lang)).join(', ')}` : `ไม่มีค่าที่วัดได้ใน ${d.missing.map(p => periodLabel(p, lang)).join(', ')}`;
    case 'few': return e ? `${d.measured} of ${d.of} months measured, at least ${d.need} needed` : `มีค่าที่วัดได้ ${d.measured} จาก ${d.of} เดือน ต้องการอย่างน้อย ${d.need}`;
    case 'break': return e ? 'the periods compared use different definitions' : 'ช่วงที่ต้องเทียบใช้นิยามต่างกัน';
    default: return e ? 'fewer than two measured periods' : 'มีช่วงที่วัดได้ไม่ถึงสองช่วง';
  }
}

/**
 * The panel's one sentence, in the order of the rules: what was measured → the parent over the same periods → the
 * reading. `nameOf(at, lang)` names an area (the demo knows its names); `parent` defaults to the file's `parents`.
 */
export function summaryText(doc, at, {chip = 'all', part, lang = LANG, nameOf = a => a, parent = doc.parents?.[at]} = {}) {
  const e = en(lang);
  const unit = e ? doc.measure.unitEn || doc.measure.unit : doc.measure.unit;
  const net = doc.measure.parts?.length && !part ? (e ? ' (net)' : ' (สุทธิ)') : '';
  const head = `${nameOf(at, lang)} · ${e ? doc.measure.en : doc.measure.th}${net}`;
  const last = lastMeasured(seriesOf(doc, at, part));
  if (!last) return e ? `${head}: no measured value in this file` : `${head}: ยังไม่มีค่าที่วัดได้ในไฟล์นี้`;
  const latest = `${compactText(last.value, lang)} ${unit} (${periodLabel(last.period, lang)}${last.prelim ? (e ? ', preliminary' : ' เบื้องต้น') : ''})`;
  const d = direction(doc, at, {chip, part});
  if (d.state === 'none') return `${head}: ${latest}`;
  if (d.state === 'insufficient') return `${head}: ${e ? 'latest' : 'ล่าสุด'} ${latest} · ${directionLabel(d, lang)}: ${reasonText(d, lang)}`;
  const changeOf = r => (Number.isFinite(r.pct) ? pctText(r.pct) : `${deltaText(r.delta, lang)} ${unit}`);
  const p = parent && doc.areas?.[parent] ? direction(doc, parent, {part, span: {start: d.base.start, end: d.latest.end}}) : null;
  const usable = p && ['up', 'down', 'flat'].includes(p.state) && Number.isFinite(p.delta);
  const against = usable ? (e ? ` · ${nameOf(parent, lang)} over the same ${d.grain === 'month' ? 'months' : 'years'} ${changeOf(p)}` : ` · ${nameOf(parent, lang)}ช่วงเดียวกัน ${changeOf(p)}`) : '';
  const change = changeOf(d);
  const word = `${directionLabel(d, lang)}${d.state === 'flat' ? (e ? ` (within ±${d.flatPct}%)` : ` (เกณฑ์ ±${d.flatPct}%)`) : ''}: ${countsText(d, lang)}`;
  if (d.grain === 'year') {
    const measured = e
      ? `${compactText(d.latest.value, lang)} ${unit} in ${periodLabel(d.latest.end, lang)}, from ${compactText(d.base.value, lang)} in ${periodLabel(d.base.start, lang)} (${change})`
      : `${compactText(d.latest.value, lang)} ${unit}ในปี ${periodLabel(d.latest.end, lang)} จาก ${compactText(d.base.value, lang)} ${unit}ในปี ${periodLabel(d.base.start, lang)} (${change})`;
    return `${head}: ${measured}${against} · ${word}${d.prelim ? (e ? ` · ${d.prelim} preliminary years` : ` · มีตัวเลขเบื้องต้น ${d.prelim} ปี`) : ''}`;
  }
  const shown = v => (d.stock ? Math.round(v * 10 ** d.decimals) / 10 ** d.decimals : v);
  const measured = d.stock
    ? (e ? `average of the latest 12 months (${spanLabel(d.latest.start, d.latest.end, lang)}) ${compactText(shown(d.latest.value), lang)} ${unit}, from ${compactText(shown(d.base.value), lang)} over the 12 months before (${change})`
      : `เฉลี่ย 12 เดือนล่าสุด (${spanLabel(d.latest.start, d.latest.end, lang)}) ${compactText(shown(d.latest.value), lang)} ${unit} จาก ${compactText(shown(d.base.value), lang)} ใน 12 เดือนก่อน (${change})`)
    : e
      ? `latest 12 months (${spanLabel(d.latest.start, d.latest.end, lang)}) ${compactText(d.latest.value, lang)} ${unit}, from ${compactText(d.base.value, lang)} in the 12 months before (${change})`
      : `12 เดือนล่าสุด (${spanLabel(d.latest.start, d.latest.end, lang)}) ${compactText(d.latest.value, lang)} ${unit} จาก ${compactText(d.base.value, lang)} ใน 12 เดือนก่อน (${change})`;
  const prelim = d.prelim ? (e ? ` · ${d.prelim} preliminary months` : ` · มีตัวเลขเบื้องต้น ${d.prelim} เดือน`) : '';
  const pairs = d.pairs < 12 ? (e ? ` · ${d.pairs} months measured in both years` : ` · เทียบ ${d.pairs} เดือนที่มีค่าทั้งสองปี`) : '';
  return `${head}: ${measured}${against} · ${word}${prelim}${pairs}`;
}

/** The badge: an arrow, a signed figure, the word and its counts — never colour alone, one neutral style for all. */
export function badgeHtml(d, {lang = LANG} = {}) {
  if (!d || d.state === 'none') return '';
  if (d.state === 'insufficient') return `<p class="trend-badge" data-trend="insufficient"><span class="trend-word">${esc(directionLabel(d, lang))}</span><span class="trend-counts">${esc(reasonText(d, lang))}</span></p>`;
  const figure = Number.isFinite(d.pct) ? pctText(d.pct) : deltaText(d.delta, lang);
  return `<p class="trend-badge" data-trend="${d.state}"><span class="trend-arrow" aria-hidden="true">${ARROW[d.state]}</span><span class="trend-change data-number">${esc(figure)}</span><span class="trend-word">${esc(directionLabel(d, lang))}</span><span class="trend-counts">${esc(countsText(d, lang))}</span></p>`;
}

/** The parts of a flow (`measure.parts`: started and closed, registered and dissolved), or null for one series. */
export const partsOf = doc => (Array.isArray(doc?.measure?.parts) && doc.measure.parts.length ? doc.measure.parts : null);
/** The file as one part names itself, so the part's sentence says “เริ่ม” or “เลิก”, not the whole measure. */
const asPart = (doc, part) => ({...doc, measure: {...doc.measure, th: part.th ?? doc.measure.th, en: part.en ?? doc.measure.en}});

/**
 * The sentences and the badges of a panel (0.7.4, P-T36): one of each for a series; for a flow one of each per part,
 * named by the part, so a net that changes sign is never the reading — the chart keeps the net line. `opts` as for
 * summaryText; a caller that asks for one `part` gets that part's sentence and badge alone.
 */
export function readings(doc, at, opts = {}) {
  const {lang = LANG, part} = opts;
  const parts = part ? null : partsOf(doc);
  if (!parts) return {summary: `<p class="trend-summary">${esc(summaryText(doc, at, opts))}</p>`, badge: badgeHtml(direction(doc, at, opts), {lang})};
  return {
    summary: parts.map(p => `<p class="trend-summary" data-part="${esc(p.id)}">${esc(summaryText(asPart(doc, p), at, {...opts, part: p.id}))}</p>`).join(''),
    badge: `<div class="trend-part-badges">${parts.map(p => `<div class="trend-part-badge" data-part="${esc(p.id)}"><span class="trend-part-name">${esc(en(lang) ? p.en : p.th)}</span>${badgeHtml(direction(doc, at, {...opts, part: p.id}), {lang})}</div>`).join('')}</div>`,
  };
}

/** The range chips that fit this area's latest definition; nothing when only one would show, or for the 12 months of a season chart. */
export function chipsHtml(doc, at, {chip = 'all', part, lang = LANG} = {}) {
  const ids = doc.display?.chart === 'season' ? [] : chipsOf(doc, at, {part});
  if (ids.length < 2) return '';
  const e = en(lang);
  const label = {'1y': e ? '1 year' : '1 ปี', '5y': e ? '5 years' : '5 ปี', '10y': e ? '10 years' : '10 ปี', all: e ? 'All' : 'ทั้งหมด'};
  return `<div class="trend-chips" role="group" aria-label="${e ? 'Period' : 'ช่วงเวลา'}">${ids.map(id => `<button type="button" class="trend-chip" data-trend-chip="${id}" aria-pressed="${id === chip}">${label[id]}</button>`).join('')}</div>`;
}

/** A value as a table cell reads it: the number, “0” for a measured zero, the EVID-05 label otherwise. */
export const cellText = (point, lang = LANG) => (!point ? STATE_TEXT[en(lang) ? 'en' : 'th'].no_data
  : point.state === 'measured' ? numberText(point.value, lang) : STATE_TEXT[en(lang) ? 'en' : 'th'][point.state] ?? '');

const inWindow = (w, period) => periodIndex(period) >= periodIndex(w.start) && periodIndex(period) <= periodIndex(w.end);

/** The table every chart comes with (DATAVIZ-01): newest period first, one column per area (or per part of an S3, with the net). */
export function tableHtml(doc, at, {chip = 'all', part, lang = LANG, nameOf = a => a, compare} = {}) {
  const e = en(lang);
  const w = windowOf(doc, at, chip, {part});
  if (!w) return '';
  const parts = doc.measure.parts?.length && !part ? doc.measure.parts : null;
  const columns = parts
    ? [...parts.map(p => ({label: e ? p.en : p.th, series: seriesOf(doc, at, p.id)})), {label: e ? 'Net' : 'สุทธิ', series: seriesOf(doc, at)}]
    : areasOf(doc, at, compare).map(a => ({label: nameOf(a, lang), series: seriesOf(doc, a, part)}));
  const maps = columns.map(c => new Map(c.series.map(p => [p.period, p])));
  // the window, and after its end the periods still to come (not_yet): a table says what a chart leaves out
  const periods = [...new Set(columns.flatMap(c => c.series.map(p => p.period)))].filter(p => periodIndex(p) >= periodIndex(w.start)).sort((a, b) => periodIndex(b) - periodIndex(a));
  const unit = e ? doc.measure.unitEn || doc.measure.unit : doc.measure.unit;
  const head = `<tr><th scope="col">${e ? 'Period' : 'ช่วงเวลา'}</th>${columns.map(c => `<th scope="col">${esc(c.label)}</th>`).join('')}</tr>`;
  const prelimMark = `<span class="trend-prelim-mark">${e ? 'preliminary' : 'เบื้องต้น'}</span>`;
  const rows = periods.map(p => {
    const any = maps.map(m => m.get(p)).find(Boolean);
    return `<tr><th scope="row">${esc(periodLabel(p, lang))}${any?.prelim ? ` ${prelimMark}` : ''}</th>${maps.map(m => {
      const point = m.get(p);
      return `<td data-state="${point?.state || 'no_data'}">${esc(cellText(point, lang))}</td>`;
    }).join('')}</tr>`;
  }).join('');
  return `<table class="trend-table"><caption>${esc(e ? doc.measure.en : doc.measure.th)} (${esc(unit)})</caption><thead>${head}</thead><tbody>${rows}</tbody></table>`;
}

/** The small source line under a chart: dataset · source · period and date read · boundary. */
export function sourceHtml(doc, {lang = LANG} = {}) {
  const e = en(lang);
  const time = `${spanLabel(doc.time.start, doc.time.end, lang)}${doc.time.preliminaryFrom ? (e ? `, preliminary from ${periodLabel(doc.time.preliminaryFrom, lang)}` : ` เบื้องต้นตั้งแต่ ${periodLabel(doc.time.preliminaryFrom, lang)}`) : ''}`;
  const read = `${e ? 'read' : 'อ่าน'} ${dateLabel(doc.source.retrievedAt, lang)}`;
  const parts = [e ? doc.measure.en : doc.measure.th, doc.source.name, `${time} · ${read}`, doc.boundary?.version].filter(Boolean);
  return `<p class="trend-source">${parts.map(esc).join(' · ')}</p>`;
}

/** The area, then its parent and theirs from the file (or the caller's list), each only when the file holds it. */
function areasOf(doc, at, compare) {
  const parent = doc.parents?.[at];
  const list = compare ?? [parent, parent && doc.parents?.[parent]];
  return [at, ...list.filter(a => a && a !== at && doc.areas?.[a])];
}

// ---- charts: marks only (no text inside the SVG), labels in HTML around it --------------------------------------------

/** The frame every chart draws on (and a demo's own chart that joins the axis and the tips, 0.7.3). */
export const FRAME = Object.freeze({W: 600, H: 180, PAD: 10});
const {W, H, PAD} = FRAME;
let uid = 0;

function marker(shape, x, y, r = 3.5) {
  const f = n => n.toFixed(1);
  if (shape === 'square') return `<rect class="trend-marker" x="${f(x - r)}" y="${f(y - r)}" width="${f(2 * r)}" height="${f(2 * r)}"/>`;
  if (shape === 'triangle') return `<path class="trend-marker" d="M${f(x)} ${f(y - r - 0.6)}L${f(x + r + 0.6)} ${f(y + r)}L${f(x - r - 0.6)} ${f(y + r)}Z"/>`;
  if (shape === 'diamond') return `<path class="trend-marker" d="M${f(x)} ${f(y - r - 1)}L${f(x + r + 1)} ${f(y)}L${f(x)} ${f(y + r + 1)}L${f(x - r - 1)} ${f(y)}Z"/>`;
  return `<circle class="trend-marker" cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/>`;
}
const keySvg = (n, shape, kind = 'line') => `<svg class="trend-key trend-s${n}" viewBox="0 0 28 12" aria-hidden="true" focusable="false">${kind === 'bar'
  ? '<rect class="trend-bar" x="7" y="1" width="14" height="10"/>'
  : `<line class="trend-line" x1="1" y1="6" x2="27" y2="6"/>${marker(shape, 14, 6, 3)}`}</svg>`;

function frame(w, {slots = false} = {}) {
  const i0 = periodIndex(w.start), i1 = periodIndex(w.end), n = Math.max(1, i1 - i0);
  const step = (W - 2 * PAD) / (i1 - i0 + 1);
  // a line runs from edge to edge; a bar stands in the middle of its own slot, so no bar crosses the chart's edge
  const x = slots ? period => PAD + (periodIndex(period) - i0 + 0.5) * step
    : period => (i1 === i0 ? W / 2 : PAD + ((periodIndex(period) - i0) / n) * (W - 2 * PAD));
  // the column a pointer, a tap or an arrow key reads (0.7.3): a slot, or half the way to the next point on a line
  const half = slots ? step / 2 : (i1 === i0 ? W / 2 : (W - 2 * PAD) / (2 * n));
  return {x, step, i0, i1, half};
}

/** Round steps for an axis: 1, 2, 2.5 and 5 times a power of ten. */
const NICE = [1, 2, 2.5, 5];
const tidy = v => (Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(12)));
/**
 * At most `max` round values that cover [lo, hi] (0.7.3): the axis runs from the first to the last, so every hairline
 * has its label and the top one is never far above the data. A count (`integer`) never gets a fractional step; `zero`
 * keeps 0 on the axis (bars, parts above and below the line, a season).
 */
export function niceTicks(lo, hi, {zero = false, integer = false, max = 4} = {}) {
  if (zero) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  if (!(hi > lo)) {
    const d = Math.abs(lo) * 0.05 || 1;
    if (zero && lo === 0) hi = d; else { lo -= d; hi += d; }
    if (zero) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  }
  const exp = Math.floor(Math.log10((hi - lo) / (max - 1)));
  for (let e = exp - 1; e <= exp + 3; e++) {
    for (const m of NICE) {
      const step = tidy(m * 10 ** e);
      if (integer && !Number.isInteger(step)) continue;
      const a = tidy(Math.floor(lo / step + 1e-9) * step), b = tidy(Math.ceil(hi / step - 1e-9) * step);
      const n = Math.round((b - a) / step) + 1;
      if (n <= max) return {lo: a, hi: b, step, values: Array.from({length: n}, (_, k) => tidy(a + k * step))};
    }
  }
  return {lo, hi, step: hi - lo, values: [lo, hi]};
}
const decimalsOf = v => {
  const text = String(tidy(v));
  const exp = /e-(\d+)$/.exec(text);
  return exp ? Number(exp[1]) : (text.split('.')[1] || '').length;
};
/** The labels of an axis, one format for all of them: millions as “1.75 ล้าน” · “1.75M” when the axis reaches a million. */
export function tickLabels(values, step, lang = LANG) {
  const e = en(lang);
  const big = Math.max(...values.map(v => Math.abs(v))) >= 1e6;
  const scale = big ? 1e6 : 1, digits = Math.min(3, decimalsOf(step / scale));
  const nf = new Intl.NumberFormat(e ? 'en-US' : 'th-TH', {minimumFractionDigits: digits, maximumFractionDigits: digits});
  return values.map(v => (v === 0 ? '0' : `${v < 0 ? '−' : ''}${nf.format(Math.abs(v) / scale)}${big ? (e ? 'M' : ' ล้าน') : ''}`));
}
/** The vertical scale of a chart on round values (0.7.3); `ticks` are the values its hairlines and labels mark. */
export function axisY(values, {zero = false, integer = false} = {}) {
  const t = niceTicks(Math.min(...values), Math.max(...values), {zero, integer});
  return {lo: t.lo, hi: t.hi, step: t.step, ticks: t.values, y: v => PAD + (1 - (v - t.lo) / (t.hi - t.lo)) * (H - 2 * PAD)};
}
/** The hairlines behind the marks; a chart that draws its own zero line skips the hairline at 0. */
export function gridSvg(axis, {skipZero = false} = {}) {
  return `<g class="trend-grid">${axis.ticks.filter(v => !(skipZero && v === 0)).map(v => `<line x1="0" y1="${axis.y(v).toFixed(1)}" x2="${W}" y2="${axis.y(v).toFixed(1)}"/>`).join('')}</g>`;
}
/**
 * The axis labels as HTML beside the chart: gaps that grow in proportion to the distance between hairlines, and a label
 * of no height at each line, so a label sits on its line at any width and never sets the chart's height.
 */
export function yAxisHtml(axis, lang) {
  if (!axis) return '<div class="trend-y" aria-hidden="true"></div>';
  const labels = tickLabels(axis.ticks, axis.step, lang);
  const marks = axis.ticks.map((v, i) => ({y: axis.y(v), label: labels[i]})).sort((a, b) => a.y - b.y);
  let prev = 0, html = '';
  for (const m of marks) {
    html += `<span class="trend-gap" style="flex-grow:${(m.y - prev).toFixed(2)}"></span><span class="trend-tick"><span>${esc(m.label)}</span></span>`;
    prev = m.y;
  }
  return `<div class="trend-y" aria-hidden="true">${html}<span class="trend-gap" style="flex-grow:${(H - prev).toFixed(2)}"></span></div>`;
}

const unitOf = (doc, lang) => (en(lang) ? doc.measure.unitEn || doc.measure.unit : doc.measure.unit) || '';
const stateText = (state, lang) => STATE_TEXT[en(lang) ? 'en' : 'th'][state] ?? STATE_TEXT[en(lang) ? 'en' : 'th'].no_data;
/**
 * An English unit for one (0.7.3): “1 factory”, “1 person”, “1 business”. The files give English units as plurals
 * (`measure.unitEn`); one that is not a plural noun (km, %, million baht) stays as it is, and Thai has no plural.
 */
export function unitFor(value, unit, lang = LANG) {
  if (!en(lang) || Math.abs(value) !== 1 || !unit) return unit;
  if (unit === 'people') return 'person';
  if (/ies$/.test(unit)) return unit.replace(/ies$/, 'y');
  if (/(ss|sh|ch|x)es$/.test(unit)) return unit.replace(/es$/, '');
  return /[^s]s$/.test(unit) ? unit.slice(0, -1) : unit;
}
/** One value as a tip reads it: the full number with its unit, “0” for a measured zero, the EVID-05 label otherwise. */
function valueText(point, unit, lang, {signed = false} = {}) {
  if (!point || !isMeasured(point.state)) return stateText(point?.state || 'no_data', lang);
  const word = unitFor(point.value, unit, lang);
  return `${signed ? deltaText(point.value, lang) || '0' : numberText(point.value, lang)}${word ? ` ${word}` : ''}`;
}
const tipTitle = (period, prelim, lang) => `${periodLabel(period, lang)}${prelim ? (en(lang) ? ' · preliminary' : ' · เบื้องต้น') : ''}`;
/**
 * The columns a reader can point at, tap or step through with the arrow keys (0.7.3): one transparent rect per period
 * from the top to the bottom of the chart, the first and the last reaching the chart's edges; its tip is lines of text.
 */
export function hitsSvg(cells) {
  return `<g class="trend-hits">${cells.map((c, i) => {
    const a = i === 0 ? 0 : Math.max(0, c.a), b = i === cells.length - 1 ? W : Math.min(W, c.b);
    return `<rect class="trend-hit" x="${a.toFixed(1)}" y="0" width="${Math.max(0, b - a).toFixed(1)}" height="${H}" data-tip="${esc(c.tip.join('\n'))}"/>`;
  }).join('')}</g>`;
}

/** The preliminary band and the definition breaks inside a window, behind the marks. */
function context(doc, w, x, step) {
  let out = '';
  const from = doc.time.preliminaryFrom;
  if (from && periodIndex(from) <= periodIndex(w.end)) {
    const a = Math.max(PAD, x(periodIndex(from) < periodIndex(w.start) ? w.start : from) - step / 2);
    out += `<rect class="trend-prelim" x="${a.toFixed(1)}" y="0" width="${(W - a).toFixed(1)}" height="${H}"/>`;
  }
  for (const s of segmentsOf(doc).slice(1)) {
    const at = s.from.length === w.start.length ? s.from : (YEAR.test(w.start) ? s.from.slice(0, 4) : `${s.from}-01`);
    if (periodIndex(at) > periodIndex(w.start) && periodIndex(at) <= periodIndex(w.end)) {
      const bx = x(at) - step / 2;
      out += `<line class="trend-break" x1="${bx.toFixed(1)}" y1="0" x2="${bx.toFixed(1)}" y2="${H}"/>`;
    }
  }
  return out;
}
function notesOf(doc, w, lang, extra = []) {
  const e = en(lang);
  const notes = [...extra];
  const from = doc.time.preliminaryFrom;
  if (from && periodIndex(from) <= periodIndex(w.end)) notes.push(e ? `Shaded: preliminary figures from ${periodLabel(from, lang)}` : `แถบจาง: ตัวเลขเบื้องต้นตั้งแต่ ${periodLabel(from, lang)}`);
  for (const s of segmentsOf(doc).slice(1)) {
    const at = s.from.length === w.start.length ? s.from : (YEAR.test(w.start) ? s.from.slice(0, 4) : `${s.from}-01`);
    if (periodIndex(at) > periodIndex(w.start) && periodIndex(at) <= periodIndex(w.end)) notes.push(e ? `Dashed rule: the definition changes from ${periodLabel(s.from, lang)}${s.definitionEn ? ` (${s.definitionEn})` : ''}; the lines are not joined` : `เส้นประแนวตั้ง: นิยามเปลี่ยนตั้งแต่ ${periodLabel(s.from, lang)} (${s.definition}) จึงไม่ต่อเส้น`);
  }
  return notes;
}
const tMark = (t, w, x) => (t && periodIndex(t) !== null && inWindow(w, t) ? `<line class="trend-t" x1="${x(t).toFixed(1)}" y1="0" x2="${x(t).toFixed(1)}" y2="${H}"/>` : '');
/** Every period of the window, oldest first, from the series given (a period any of them holds). */
const windowPeriods = (w, lists) => [...new Set(lists.flat().map(p => p.period))].filter(p => inWindow(w, p)).sort((a, b) => periodIndex(a) - periodIndex(b));

function lineMarks(doc, at, w, {part, lang, nameOf, compare, series = {}, t}) {
  const e = en(lang);
  const index = doc.display?.transform === 'index';
  const {x, step, half} = frame(w);
  const areas = areasOf(doc, at, compare).map((a, i) => {
    const points = seriesOf(doc, a, part).filter(p => inWindow(w, p.period));
    const bases = new Map();
    const value = p => {
      if (!index) return p.value;
      const s = segmentIndex(doc, p.period);
      if (!bases.has(s)) bases.set(s, points.find(q => segmentIndex(doc, q.period) === s && isMeasured(q.state) && q.value !== 0)?.value ?? null);
      const b = bases.get(s);
      return b ? (p.value / b) * 100 : null;
    };
    return {at: a, i, points, value};
  });
  const lines = areas.map(({at: a, i, points, value}) => {
    const n = series[a] ?? ROLE_SERIES[i] ?? i + 1;
    const runs = [];
    let run = null, seg = null, prev = null;
    for (const p of points) {
      const v = isMeasured(p.state) ? value(p) : null;
      const s = segmentIndex(doc, p.period);
      if (v === null || s !== seg || (prev !== null && periodIndex(p.period) !== periodIndex(prev) + 1)) run = null;
      if (v !== null) { if (!run) runs.push(run = []); run.push([p.period, v]); }
      seg = s; prev = p.period;
    }
    return {at: a, n, shape: MARKERS[i % MARKERS.length], runs};
  }).filter(l => l.runs.length);
  if (!lines.length) return null;
  const all = lines.flatMap(l => l.runs.flat().map(([, v]) => v));
  const axis = axisY(all, {integer: !index && all.every(Number.isInteger)});
  const {y, lo} = axis;
  const marks = lines.map(l => `<g class="trend-series trend-s${l.n}">${l.runs.map(r => (r.length > 1
    ? `<path class="trend-line" d="${r.map(([p, v], k) => `${k ? 'L' : 'M'}${x(p).toFixed(1)} ${y(v).toFixed(1)}`).join('')}"/>` : ''))
    .join('')}${l.runs.map(r => marker(l.shape, x(r.at(-1)[0]), y(r.at(-1)[1]))).join('')}</g>`).join('');
  const unit = unitOf(doc, lang), drawn = areas.filter(a => lines.some(l => l.at === a.at));
  const named = drawn.length > 1;
  const hits = windowPeriods(w, drawn.map(a => a.points)).map(p => {
    const rows = drawn.map(a => {
      const point = a.points.find(q => q.period === p);
      const idx = index && point && isMeasured(point.state) ? a.value(point) : null;
      return `${named ? `${nameOf(a.at, lang)} ` : ''}${valueText(point, unit, lang)}${idx !== null && idx !== undefined ? ` · ${e ? 'index' : 'ดัชนี'} ${numberText(round1(idx), lang)}` : ''}`;
    });
    return {a: x(p) - half, b: x(p) + half, tip: [tipTitle(p, drawn.some(a => a.points.find(q => q.period === p)?.prelim), lang), ...rows]};
  });
  const notes = [];
  if (index) notes.push(e ? 'Index: the first year of each line = 100' : 'ดัชนี: ค่าปีแรกของแต่ละเส้น = 100');
  if (lo > 0 || axis.hi < 0) notes.push(e ? 'The vertical axis does not start at zero' : 'แกนตั้งไม่เริ่มที่ศูนย์');
  return {svg: context(doc, w, x, step) + gridSvg(axis) + marks + tMark(t, w, x), axis, hits,
    legend: lines.map(l => ({key: keySvg(l.n, l.shape), label: nameOf(l.at, lang)})), notes: notesOf(doc, w, lang, notes)};
}

function hatch(id) {
  return `<defs><pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(135)"><rect class="trend-hatch-ground" width="6" height="6"/><line class="trend-hatch" x1="0" y1="0" x2="0" y2="6"/></pattern></defs>`;
}
/** A period with no measured value at the baseline: the hatch (no data) or the outline of its state, never a 0 bar. */
function missingMark(state, x0, width, y0, fill) {
  return `<rect class="trend-missing" data-state="${state}" x="${x0.toFixed(1)}" y="${(y0 - 8).toFixed(1)}" width="${width.toFixed(1)}" height="8"${state === 'no_data' ? ` fill="url(#${fill})"` : ''}/>`;
}

function barMarks(doc, at, w, {part, lang, nameOf, series = {}, t}) {
  const n = series[at] ?? ROLE_SERIES[0];
  const points = seriesOf(doc, at, part).filter(p => inWindow(w, p.period));
  const measured = points.filter(p => isMeasured(p.state));
  if (!measured.length) return null;
  const {x, step} = frame(w, {slots: true});
  const axis = axisY(measured.map(p => p.value), {zero: true, integer: measured.every(p => Number.isInteger(p.value))});
  const {y} = axis;
  const id = `trend-hatch-${++uid}`, width = Math.max(2, step * 0.7), base = y(0);
  const bars = points.map(p => {
    const x0 = x(p.period) - width / 2;
    if (p.state === 'measured_zero') return `<rect class="trend-zero" x="${x0.toFixed(1)}" y="${(base - 1).toFixed(1)}" width="${width.toFixed(1)}" height="2"/>`;
    if (!isMeasured(p.state)) return missingMark(p.state, x0, width, base, id);
    const top = Math.min(y(p.value), base);
    return `<rect class="trend-bar" x="${x0.toFixed(1)}" y="${top.toFixed(1)}" width="${width.toFixed(1)}" height="${Math.max(1, Math.abs(base - y(p.value))).toFixed(1)}"/>`;
  }).join('');
  const unit = unitOf(doc, lang);
  const hits = points.map(p => ({a: x(p.period) - step / 2, b: x(p.period) + step / 2, tip: [tipTitle(p.period, p.prelim, lang), valueText(p, unit, lang)]}));
  return {svg: hatch(id) + context(doc, w, x, step) + gridSvg(axis, {skipZero: true}) + `<line class="trend-axis" x1="0" y1="${base.toFixed(1)}" x2="${W}" y2="${base.toFixed(1)}"/><g class="trend-series trend-s${n}">${bars}</g>` + tMark(t, w, x),
    axis, hits, legend: [{key: keySvg(n, null, 'bar'), label: nameOf(at, lang)}], notes: notesOf(doc, w, lang)};
}

function inoutMarks(doc, at, w, {lang, series = {}, t}) {
  const e = en(lang);
  const parts = doc.measure.parts || [];
  const per = parts.map((p, i) => ({...p, n: series[p.id] ?? [8, 6, 2, 1][i % 4], points: new Map(seriesOf(doc, at, p.id).map(q => [q.period, q]))}));
  const net = seriesOf(doc, at).filter(p => inWindow(w, p.period));
  const periods = net.map(p => p.period);
  if (!net.some(p => isMeasured(p.state))) return null;
  const {x, step} = frame(w, {slots: true});
  const ups = periods.map(p => per.filter(q => (q.sign ?? 1) > 0).reduce((s, q) => s + (q.points.get(p)?.value || 0), 0));
  const downs = periods.map(p => per.filter(q => (q.sign ?? 1) < 0).reduce((s, q) => s + (q.points.get(p)?.value || 0), 0));
  const values = [...ups, ...downs.map(v => -v), ...net.filter(p => isMeasured(p.state)).map(p => p.value)];
  const axis = axisY(values, {zero: true, integer: values.every(Number.isInteger)});
  const {y} = axis;
  const id = `trend-hatch-${++uid}`, width = Math.max(2, step * 0.7), base = y(0);
  const stacks = periods.map((p, k) => {
    const x0 = x(p) - width / 2;
    if (!isMeasured(net[k].state)) return missingMark(net[k].state, x0, width, base, id);
    let upTop = 0, downTop = 0;
    return per.map(q => {
      const v = q.points.get(p)?.value || 0;
      if (!v) return '';
      const sign = (q.sign ?? 1) > 0 ? 1 : -1;
      const from = sign > 0 ? upTop : downTop, to = from + sign * v;
      if (sign > 0) upTop = to; else downTop = to;
      const ya = y(from), yb = y(to);
      return `<rect class="trend-bar trend-s${q.n}" x="${x0.toFixed(1)}" y="${Math.min(ya, yb).toFixed(1)}" width="${width.toFixed(1)}" height="${Math.max(1, Math.abs(ya - yb)).toFixed(1)}"/>`;
    }).join('');
  }).join('');
  const runs = [];
  let run = null, prev = null;
  for (const p of net) {
    if (!isMeasured(p.state) || (prev !== null && periodIndex(p.period) !== periodIndex(prev) + 1)) run = null;
    if (isMeasured(p.state)) { if (!run) runs.push(run = []); run.push(p); }
    prev = p.period;
  }
  const netLine = runs.map(r => (r.length > 1 ? `<path class="trend-line" d="${r.map((p, k) => `${k ? 'L' : 'M'}${x(p.period).toFixed(1)} ${y(p.value).toFixed(1)}`).join('')}"/>` : marker('diamond', x(r[0].period), y(r[0].value)))).join('');
  const unit = unitOf(doc, lang);
  const hits = net.map(p => ({a: x(p.period) - step / 2, b: x(p.period) + step / 2, tip: [tipTitle(p.period, p.prelim, lang),
    ...per.map(q => `${e ? q.en : q.th} ${valueText(q.points.get(p.period), unit, lang)}`), `${e ? 'Net' : 'สุทธิ'} ${valueText(p, unit, lang, {signed: true})}`]}));
  return {svg: hatch(id) + context(doc, w, x, step) + gridSvg(axis, {skipZero: true}) + `<line class="trend-axis" x1="0" y1="${base.toFixed(1)}" x2="${W}" y2="${base.toFixed(1)}"/>${stacks}<g class="trend-series trend-net">${netLine}</g>` + tMark(t, w, x),
    axis, hits,
    legend: [...per.map(q => ({key: keySvg(q.n, null, 'bar'), label: `${e ? q.en : q.th} ${(q.sign ?? 1) > 0 ? (e ? '(above the line)' : '(เหนือเส้น)') : (e ? '(below the line)' : '(ใต้เส้น)')}`})),
      {key: '<svg class="trend-key trend-net" viewBox="0 0 28 12" aria-hidden="true" focusable="false"><line class="trend-line" x1="1" y1="6" x2="27" y2="6"/></svg>', label: e ? 'Net' : 'สุทธิ'}], notes: notesOf(doc, w, lang)};
}

function seasonMarks(doc, at, w, {part, lang, nameOf, series = {}}) {
  const e = en(lang);
  if (!MONTH.test(w.end)) return null;
  const n = series[at] ?? ROLE_SERIES[0];
  const by = new Map(seriesOf(doc, at, part).map(p => [p.period, p]));
  const months = Array.from({length: 12}, (_, k) => shiftPeriod(w.end, k - 11));
  const now = months.map(m => by.get(m)), before = months.map(m => by.get(shiftPeriod(m, -12)));
  const values = [...now, ...before].filter(p => p && isMeasured(p.state)).map(p => p.value);
  if (!values.length) return null;
  const slot = (W - 2 * PAD) / 12, width = slot * 0.6;
  const axis = axisY(values, {zero: true, integer: values.every(Number.isInteger)});
  const {y} = axis;
  const id = `trend-hatch-${++uid}`, base = y(0);
  const marks = months.map((m, k) => {
    const x0 = PAD + k * slot + (slot - width) / 2, p = now[k], q = before[k];
    const bar = !p || !isMeasured(p.state) ? missingMark(p?.state || 'no_data', x0, width, base, id)
      : p.state === 'measured_zero' ? `<rect class="trend-zero" x="${x0.toFixed(1)}" y="${(base - 1).toFixed(1)}" width="${width.toFixed(1)}" height="2"/>`
      : `<rect class="trend-bar${p.prelim ? ' trend-bar-prelim' : ''}" x="${x0.toFixed(1)}" y="${Math.min(y(p.value), base).toFixed(1)}" width="${width.toFixed(1)}" height="${Math.max(1, Math.abs(base - y(p.value))).toFixed(1)}"/>`;
    const tick = q && isMeasured(q.state) ? `<line class="trend-prior" x1="${(x0 - 3).toFixed(1)}" y1="${y(q.value).toFixed(1)}" x2="${(x0 + width + 3).toFixed(1)}" y2="${y(q.value).toFixed(1)}"/>` : '';
    return bar + tick;
  }).join('');
  const unit = unitOf(doc, lang);
  const hits = months.map((m, k) => ({a: PAD + k * slot, b: PAD + (k + 1) * slot,
    tip: [tipTitle(m, now[k]?.prelim, lang), valueText(now[k], unit, lang), `${periodLabel(shiftPeriod(m, -12), lang)} ${valueText(before[k], unit, lang)}`]}));
  return {svg: hatch(id) + gridSvg(axis, {skipZero: true}) + `<line class="trend-axis" x1="0" y1="${base.toFixed(1)}" x2="${W}" y2="${base.toFixed(1)}"/><g class="trend-series trend-s${n}">${marks}</g>`,
    axis, hits, start: months[0], end: months[11],
    legend: [{key: keySvg(n, null, 'bar'), label: `${nameOf(at, lang)} · ${e ? 'latest 12 months' : '12 เดือนล่าสุด'}`},
      {key: '<svg class="trend-key" viewBox="0 0 28 12" aria-hidden="true" focusable="false"><line class="trend-prior" x1="4" y1="6" x2="24" y2="6"/></svg>', label: e ? 'the same month a year earlier' : 'เดือนเดียวกันของปีก่อน'}],
    notes: now.some(p => p?.prelim) ? [e ? 'Bars with a dashed edge: preliminary months' : 'แท่งขอบประ: เดือนที่เป็นตัวเลขเบื้องต้น'] : []};
}

function eventMarks(doc, at, w, {lang, series = {}, t}) {
  const e = en(lang);
  const parts = doc.measure.parts?.length ? doc.measure.parts : [{id: undefined, th: doc.measure.th, en: doc.measure.en}];
  const {x, step, half} = frame(w);
  const lane = (H - 2 * PAD) / parts.length;
  const id = `trend-hatch-${++uid}`;
  let any = false;
  const lists = parts.map(p => seriesOf(doc, at, p.id).filter(q => inWindow(w, q.period)));
  const marks = parts.map((p, i) => {
    const n = series[p.id] ?? ROLE_SERIES[i] ?? i + 1, cy = PAD + lane * (i + 0.5);
    const dots = lists[i].map(q => {
      if (q.state === 'measured') { any = true; return marker(MARKERS[i % MARKERS.length], x(q.period), cy, 5); }
      return isMeasured(q.state) ? '' : missingMark(q.state, x(q.period) - Math.max(2, step * 0.35), Math.max(4, step * 0.7), cy + 4, id);
    }).join('');
    return `<g class="trend-series trend-s${n}"><line class="trend-lane" x1="0" y1="${cy.toFixed(1)}" x2="${W}" y2="${cy.toFixed(1)}"/>${dots}</g>`;
  }).join('');
  if (!any) return null;
  const unit = unitOf(doc, lang);
  const hits = windowPeriods(w, lists).map(period => ({a: x(period) - half, b: x(period) + half, tip: [tipTitle(period, false, lang),
    ...parts.map((p, i) => `${parts.length > 1 ? `${e ? p.en : p.th} ` : ''}${valueText(lists[i].find(q => q.period === period), unit, lang)}`)]}));
  return {svg: hatch(id) + context(doc, w, x, step) + marks + tMark(t, w, x), axis: null, hits,
    legend: parts.map((p, i) => ({key: keySvg(series[p.id] ?? ROLE_SERIES[i] ?? i + 1, MARKERS[i % MARKERS.length]), label: e ? p.en : p.th})),
    notes: notesOf(doc, w, lang, [e ? 'A mark is a period with at least one event; the counts are in the table' : 'หนึ่งจุดคือช่วงที่มีเหตุการณ์อย่างน้อยหนึ่งรายการ จำนวนอยู่ในตาราง'])};
}

const CHARTS = {line: lineMarks, bars: barMarks, inout: inoutMarks, season: seasonMarks, events: eventMarks};

/** The attributes of a chart that tips its columns (0.7.3): one tab stop, named for what it does in the page's language. */
export const plotAttrs = (lang = LANG) => `class="trend-plot" data-tips tabindex="0" role="group" aria-label="${esc(en(lang)
  ? 'Values by period: point at the chart, tap it, or press the left and right arrows' : 'ค่ารายช่วงเวลา: ชี้หรือแตะที่กราฟ หรือกดลูกศรซ้ายขวา')}"`;
/** The tip of a chart: its live region, empty (and not drawn) until a column is read. */
export const TIP_HTML = '<div class="trend-tip" role="status" aria-live="polite"><div class="trend-tip-body"></div></div>';

/**
 * The chart of `doc.display.chart` for one area (a line also draws the parents), with its HTML labels: round values on
 * hairlines on the left (0.7.3), the first and last period below, a legend and notes. `t` marks the period on view.
 * Every period is a column a pointer, a tap or the arrow keys read: its values show beside it (`wireTrendTips`).
 */
export function chartHtml(doc, at, {chip = 'all', part, lang = LANG, nameOf = a => a, compare, series, t} = {}) {
  const w = windowOf(doc, at, chip, {part});
  const kind = CHARTS[doc.display?.chart] ? doc.display.chart : 'line';
  const drawn = w && CHARTS[kind](doc, at, w, {part, lang, nameOf, compare, series, t});
  if (!drawn) return '';
  const e = en(lang);
  const label = summaryText(doc, at, {chip, part, lang, nameOf});
  const legend = drawn.legend.map(l => `<li>${l.key}<span>${esc(l.label)}</span></li>`).join('');
  return `<figure class="trend-figure" data-chart="${kind}"><div ${plotAttrs(lang)}>${yAxisHtml(drawn.axis, lang)}`
    + `<svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}" focusable="false">${drawn.svg}${hitsSvg(drawn.hits)}</svg>`
    + TIP_HTML
    + `<div class="trend-x" aria-hidden="true"><span>${esc(periodLabel(drawn.start || w.start, lang))}</span><span>${esc(periodLabel(drawn.end || w.end, lang))}</span></div></div>`
    + `<ul class="trend-legend">${legend}</ul>${drawn.notes.length ? `<p class="trend-notes">${drawn.notes.map(esc).join(' · ')}</p>` : ''}</figure>`;
}

/**
 * The values of a column beside it (0.7.3): one set of listeners for every chart on a page, installed once when the
 * module loads in a browser. A mouse or a pen shows a column as it passes and hides it on leaving the chart; a tap shows
 * the column it touched until a tap elsewhere; on a focused chart ← → move a column, Home and End jump to the first and
 * the last, Escape hides. The tip sits beside its column inside the chart's own box, never over the map, and is the
 * chart's live region, so a screen reader reads the values too. Any chart can join with `.trend-plot[data-tips]`, a
 * `.trend-tip` and `.trend-hit` rects carrying `data-tip` (lines of text): the projection of Administrative Area does.
 */
export function wireTrendTips(doc = globalThis.document) {
  if (!doc?.addEventListener || doc.__citymeterTrendTips) return false;
  doc.__citymeterTrendTips = true;
  const plotOf = node => node?.closest?.('.trend-plot[data-tips]') || null;
  const activeOf = plot => plot.querySelector('.trend-hit[data-active]');
  const clear = plot => { plot.querySelector('.trend-tip-body')?.replaceChildren(); activeOf(plot)?.removeAttribute('data-active'); };
  const show = (plot, hit) => {
    const tip = plot.querySelector('.trend-tip'), body = tip?.firstElementChild, svg = plot.querySelector('svg');
    if (!hit || !body || !svg) return;
    if (activeOf(plot) !== hit) { activeOf(plot)?.removeAttribute('data-active'); hit.setAttribute('data-active', ''); }
    body.replaceChildren(...String(hit.getAttribute('data-tip') || '').split('\n').map((text, i) => {
      const line = doc.createElement(i ? 'span' : 'strong');
      line.textContent = text;
      return line;
    }));
    const box = svg.getBoundingClientRect(), cell = hit.getBoundingClientRect(), width = body.offsetWidth, gap = 8;
    let x = cell.right - box.left + gap;
    if (x + width > box.width) x = cell.left - box.left - gap - width;
    tip.style.translate = `${Math.round(Math.max(0, Math.min(x, box.width - width)))}px 0`;
  };
  doc.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const hit = event.target?.closest?.('.trend-hit'), plot = plotOf(hit);
    if (plot && activeOf(plot) !== hit) show(plot, hit);
  });
  doc.addEventListener('pointerout', event => {
    if (event.pointerType === 'touch') return;
    const plot = plotOf(event.target);
    if (plot && !plot.contains(event.relatedTarget) && doc.activeElement !== plot) clear(plot);
  });
  doc.addEventListener('click', event => {
    const hit = event.target?.closest?.('.trend-hit'), plot = plotOf(hit);
    for (const other of doc.querySelectorAll('.trend-plot[data-tips]')) if (other !== plot && activeOf(other)) clear(other);
    if (plot) show(plot, hit);
  });
  // capture, so a key the chart uses never also reaches the page's own shortcuts (Escape goes up a level in some demos)
  doc.addEventListener('keydown', event => {
    const plot = event.target;
    if (!plot?.matches?.('.trend-plot[data-tips]')) return;
    if (event.key === 'Escape') {
      if (!activeOf(plot)) return;
      clear(plot);
      event.stopPropagation();
      return;
    }
    const hits = [...plot.querySelectorAll('.trend-hit')], now = hits.indexOf(activeOf(plot));
    const next = {ArrowLeft: now < 0 ? hits.length - 1 : now - 1, ArrowRight: now < 0 ? hits.length - 1 : now + 1, Home: 0, End: hits.length - 1}[event.key];
    if (next === undefined || !hits.length) return;
    event.preventDefault();
    event.stopPropagation();
    show(plot, hits[Math.max(0, Math.min(hits.length - 1, next))]);
  }, true);
  doc.addEventListener('focusin', event => {
    const plot = event.target;
    if (plot?.matches?.('.trend-plot[data-tips]') && !activeOf(plot)) show(plot, [...plot.querySelectorAll('.trend-hit')].at(-1));
  });
  doc.addEventListener('focusout', event => {
    if (event.target?.matches?.('.trend-plot[data-tips]')) clear(event.target);
  });
  return true;
}
if (typeof document !== 'undefined') wireTrendTips(document);

/**
 * The whole panel in the order of the module's layout: the question, the sentence, the chart, the badge, the source
 * line, the table behind “ดูเป็นตาราง”, then the range chips; a flow has a sentence and a badge per part (0.7.4). It places nothing over the map: the demo puts it in its
 * panel, sheet or bottom strip.
 */
export function panelHtml(doc, at, opts = {}) {
  const {lang = LANG} = opts;
  const e = en(lang);
  const question = e ? doc.display?.questionEn : doc.display?.question;
  const read = readings(doc, at, opts);
  return `<section class="trend" data-schema="${TREND_SCHEMA}" data-measure="${esc(doc.measure.id)}" data-scale="${esc(doc.display?.scale || 'landometer-series-10-v8')}">`
    + (question ? `<p class="trend-question">${esc(question)}</p>` : '')
    + read.summary
    + chartHtml(doc, at, opts)
    + read.badge
    + sourceHtml(doc, {lang})
    + `<details class="trend-table-fold"><summary>${e ? 'Show as a table' : 'ดูเป็นตาราง'}</summary>${tableHtml(doc, at, opts)}</details>`
    + chipsHtml(doc, at, opts)
    + '</section>';
}

/** Wires the range chips of a panel: a press calls `render(chip)`, which redraws the panel with that window. */
export function wireTrend(root, render) {
  root?.addEventListener('click', event => {
    const chip = event.target.closest?.('[data-trend-chip]');
    if (chip && root.contains(chip)) render(chip.dataset.trendChip);
  });
}
