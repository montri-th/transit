/**
 * citymeter-shell · what the market says about the place on screen, as pictures first (0.11.0; tried on Bank and Non-bank).
 *
 * The analysis is js/shell/market.js: `model` and its `verdict`. This file only says it: one card a finding — a number, a
 * few words, one small chart — and the sentence, the comparison and the sources one press away. It writes into the strip
 * and the section the market module puts on the page, so loading, focus and the way down to the section stay there.
 *
 * Colour: a place among its peers stands on the LDS `count` table, all 41 samples (LUT of market.js); a line, a share and
 * a band wear the page's inks. Every mark has its number or its words beside it.
 *
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {LANG} from './i18n.js';
import {DEMOS, demoUrl} from './datasets.js';
import {compactText, numberText, unitFor} from './trend.js';
import {LUT, sampleOf, aheadChart, aheadOf, atEveryPlace, fieldValue, iconCode, pastOf, peerNoun, round3} from './market.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const finite = Number.isFinite, clamp = v => Math.max(0, Math.min(100, v));
const KIND = {opportunity: ['โอกาส', 'Opportunity'], obstacle: ['อุปสรรค', 'Obstacle'], risk: ['ความเสี่ยง', 'Risk'], fact: ['คู่แข่ง', 'Rivals'], check: ['ต้องตรวจเพิ่ม', 'Check on site']};
const DAYS = [['จ', 'M'], ['อ', 'T'], ['พ', 'W'], ['พฤ', 'T'], ['ศ', 'F'], ['ส', 'S'], ['อา', 'S']];

/** “อย่างน้อย 14 สาขาอื่น” → {num: '14+', unit: 'สาขาอื่น'}; “ยังไม่พบสาขาอื่นที่มีพิกัด” → {num: '0', unit: 'สาขาอื่น'}. */
export function figure(lead) {
  const m = /^(อย่างน้อย |At least )?([−+<≤]?(?:≈ )?\d[\d,.]*%?)\s*(.*)$/.exec(String(lead || ''));
  const few = /^(?:ไม่ถึง|Under) (\d+)\s*(.*)$/.exec(String(lead || ''));
  return few ? {num: `<${few[1]}`, unit: few[2]} : m ? {num: `${m[2]}${m[1] ? '+' : ''}`, unit: m[3]} : {num: '0', unit: String(lead || '').replace(/^(ยังไม่พบ|No )/, '').replace(/ที่มีพิกัด$| with a point$/, '')};
}

/** Where a place stands among its peers, the way people say it: under the middle it is “fewer than”, never “more than just”. */
export function among(p, [th, en], lang = LANG) {
  const L = (a, b) => (lang === 'en' ? b : a), n = Math.min(99, Math.max(1, Math.round(p)));
  return p == null ? '' : p >= 99.5 ? L(`มากกว่าเกือบทุก${th}`, `more than almost all ${en}`) : p < 0.5 ? L(`น้อยกว่าเกือบทุก${th}`, `fewer than almost all ${en}`)
    : p > 55 ? L(`มากกว่า ${n}% ของ${th}`, `more than ${n}% of ${en}`) : p < 45 ? L(`น้อยกว่า ${100 - n}% ของ${th}`, `fewer than ${100 - n}% of ${en}`) : L(`ราวกลาง ๆ ของ${th}`, `about the middle of ${en}`);
}

/* ---------- the small charts: each a drawing with its reading beside it ---------- */

const ico = role => `<i class="mk-ico" aria-hidden="true">&#x${iconCode(role)};</i>`;
/** The place on the scale of its peers: 41 LDS samples from few to many, and a pin. */
export const ruler = p => (p == null ? '' : `<span class="mb-ruler" aria-hidden="true"><i class="mb-pin" style="inset-inline-start:${clamp(p).toFixed(1)}%"></i><span class="mb-scale">${LUT.count.map(c => `<i style="background:${c}"></i>`).join('')}</span></span>`);
const ends = L => `<span class="mb-ends" aria-hidden="true"><span>${L('น้อย', 'few')}</span><span>${L('มาก', 'many')}</span></span>`;
/** What was measured, then the projection: a whole line and a broken one, with the number of today and of the year it ends in. */
function line(past, a, lang, names = null) {
  const L = (x, y) => (lang === 'en' ? y : x), pts = a ? [...past, [a.year, a.value]] : past, v = pts.map(p => p[1]), lo = Math.min(...v), span = Math.max(...v) - lo || 1, x0 = pts[0][0], wide = pts[pts.length - 1][0] - x0 || 1;
  const at = ([y, n]) => [((y - x0) / wide) * 100, 34 - ((n - lo) / span) * 28], path = list => list.map(p => at(p).map(n => n.toFixed(1)).join(',')).join(' '), now = past[past.length - 1], end = pts[pts.length - 1];
  const dot = (p, cls = '') => { const [x, y] = at(p); return `<i class="mb-dot${cls}" style="inset-inline-start:${x.toFixed(1)}%;inset-block-start:${y.toFixed(1)}px"></i>`; }, year = y => (lang === 'en' ? y : y + 543), n = x => (x >= 1e6 ? compactText(x, lang) : numberText(round3(x), lang));
  return `<span class="mb-line" aria-hidden="true"><svg viewBox="0 0 100 40" preserveAspectRatio="none"><polyline points="${path(past)}"/>${a ? `<polyline class="is-next" points="${path([now, end])}"/>` : ''}</svg>${dot(a ? now : pts[0])}${dot(end, a ? ' is-next' : '')}</span>`
    + `<span class="mb-ends">${names ? names.map(x => `<span>${esc(x)}</span>`).join('') : `<span><b>${esc(n(a ? now[1] : pts[0][1]))}</b> ${year(a ? now[0] : pts[0][0])}</span><span><b>${a ? L('ราว ', '~') : ''}${esc(n(end[1]))}</b> ${year(end[0])}</span>`}</span>`;
}
/** The measured years of a province series, ten at most; a monthly one as twelve-month sums, the latest last (`months`). */
function seriesPoints(t) {
  const all = (t?.doc?.areas?.[t.at] || []).filter(p => finite(p[1]) && p[2] !== 'no_data'), part = all[0]?.[3], own = all.filter(p => p[3] === part);
  if (/^\d{4}$/.test(String(own[0]?.[0]))) return own.map(p => [Number(p[0]), p[1]]).slice(-10);
  const sums = [];
  for (let end = own.length; end >= 12 && sums.length < 2; end -= 12) sums.unshift([sums.length ? 0 : 1, own.slice(end - 12, end).reduce((s, p) => s + p[1], 0)]);
  return Object.assign(sums, {months: true});
}
const share = v => `<span class="mb-share" aria-hidden="true"><i style="inline-size:${clamp(v * 100).toFixed(1)}%"></i></span>`;
/** Here against the middle half of the areas most like it. */
function range(r, L, num) {
  const top = Math.max(r.n, r.hi) * 1.12 || 1, x = v => +((v / top) * 100).toFixed(1);
  return `<span class="mb-range" aria-hidden="true"><i class="mb-band" style="inset-inline-start:${x(r.lo)}%;inline-size:${Math.max(2, x(r.hi) - x(r.lo)).toFixed(1)}%"></i><i class="mb-dot" style="inset-inline-start:${x(r.n)}%"></i></span><span class="mb-ends"><span>${L('พื้นที่คล้ายกัน', 'similar areas')} <b>${r.lo === r.hi ? num(r.hi) : `${num(r.lo)}–${num(r.hi)}`}</b></span></span>`;
}
const columns = (list, cls = '') => { const top = Math.max(...list.map(x => x.n), 1e-9); return `<span class="mb-cols${cls}" aria-hidden="true">${list.map(x => `<span${x.on ? ' class="is-on"' : ''} title="${esc(x.title || x.word)}"><i style="block-size:${Math.max(x.n ? 2 : 0, Math.round((x.n / top) * 30))}px${x.color ? `;background:${x.color}` : ''}"></i><small>${esc(x.word)}</small></span>`).join('')}</span>`; };

/* ---------- the cards ---------- */

/**
 * The findings of a market model (js/shell/market.js `model`) as cards, strongest first within opportunity, obstacle, risk;
 * then the rivals, when no finding is about them. What only says the register is unfinished is no finding: it goes to the
 * notes. → [{kind, id, to, num, what, cap, chart, icon, say, more}]
 */
export function cardsOf(m, lang = LANG) {
  if (!m) return [];
  const L = (th, en) => (lang === 'en' ? en : th), num = v => numberText(v, lang), P = m.point, out = [];
  const here = P ? (m.reach >= 1000 ? `${m.reach / 1000} ${L('กม.', 'km')}` : `${m.reach} ${L('ม.', 'm')}`) : '', near = P ? L(` ใน ${here}`, ` within ${here}`) : '';
  const own = L(m.cfg?.unitTh || 'แห่ง', m.cfg?.unitEn || 'places'), peers = P ? [`${m.cfg?.unitTh || 'แห่ง'}ในจังหวัด`, `${m.cfg?.unitEn || 'places'} in the province`] : [`${peerNoun(m.level, 'th')}ทั่วประเทศ`, `${peerNoun(m.level, 'en')} nationwide`];
  const rank = (p, of = peers) => ({chart: ruler(p) + ends(L), cap: among(p, of, lang)});
  /** The comparison behind a pin, in numbers: half of them, the most. */
  const spread = (target, weight, unit) => { const v = P ? atEveryPlace(m.points, m.id, target, m.reach, weight) : []; return v.length < 20 ? '' : L(`เทียบกับ ${num(v.length)} ${own}ในจังหวัดที่มีพิกัด: ครึ่งหนึ่งมีไม่เกิน ${num(v[Math.floor(v.length / 2)])} ${unit} มากที่สุด ${num(v[v.length - 1])}`, `Against ${num(v.length)} ${own} of the province with a point: half have ${num(v[Math.floor(v.length / 2)])} ${unit} or fewer, the most ${num(v[v.length - 1])}`); };
  const scaleOf = field => m.index?.scale?.[m.level]?.[field];
  const picture = (x, f) => {
    const [head, ...rest] = x.id.split('-'), key = rest.join('-');
    if (head === 'ahead') { const past = pastOf(m.rec, key), a = aheadOf(m.rec, key); return {what: x.pre || L('คนอยู่ที่นี่', 'residents'), icon: 'people', chart: past.length ? line(past, a, lang) : '', cap: '', more: aheadChart(m.rec, key, lang)}; }
    if (head === 'day' && P) { const r = P.around.find(y => y.id === key); return {what: `${f.unit}${near}`, icon: key, ...rank(r?.p), more: `<p>${esc(spread(key, r?.w > 0, f.unit))}</p>`}; }
    if (head === 'day') { const g = m.tiles.flatMap(t => t.here).find(y => y.id === key); return {what: f.unit, icon: {st: 'school', un: 'university', fw: 'factory', rm: 'hotel'}[key] || 'people', ...rank(g?.p)}; }
    if (head === 'homes' && P?.homes) { const h = P.homes, each = /ต่อ| for each /.test(x.line); return {what: each ? L(`คนอาศัยอยู่ใน ${here} ต่อ${m.cfg.th} 1 ${own}`, `people live within ${here} for each ${unitFor(1, m.cfg.unitEn || 'places', 'en')}`) : L(`คนอาศัยอยู่ใน ${here}`, `people live within ${here}`), icon: 'home', ...rank(each ? h.perP : h.p), more: `<p>${L('ค่าประมาณจากทะเบียนราษฎรและอาคาร ไม่ใช่คนที่เดินผ่าน', 'Estimated from the civil register and buildings; not the people passing by')}</p>`}; }
    if (head === 'count' && P) return {what: `${f.unit}${near}`, icon: m.id, ...rank(P.rivals.p), more: `<p>${esc(spread(m.id, false, own))}</p>`};
    if (head === 'count') return {what: f.unit, icon: m.id, chart: range(m.rivals, L, num), cap: m.rivals.side === 'over' ? L('มากกว่าพื้นที่ที่คล้ายกัน', 'more than similar areas') : L('น้อยกว่าพื้นที่ที่คล้ายกัน', 'fewer than similar areas')};
    if (head === 'price') { const p = m.prices.shown.find(y => y.key === key); const kind = !x.pre ? f.unit : lang === 'en' || x.pre.startsWith(f.unit) ? x.pre : `${f.unit}${x.pre}`; return {what: `${kind} ${p?.hero || ''}`.trim(), icon: p?.d || 'fee', chart: p?.tiers ? columns(p.tiers.map((t, i) => ({n: t.n, word: '', title: `${t.word} ${num(t.n)}`, on: t.upper, color: sampleOf('price', (i * 100) / Math.max(1, p.tiers.length - 1))})), ' is-tiers') + `<span class="mb-ends" aria-hidden="true"><span>${L('ถูก', 'low')}</span><span>${L('แพง', 'high')}</span></span>` : ruler(p?.p) + ends(L), cap: among(p?.p, peers, lang)}; }
    if (head === 'brand') { const b = m.brands.top[0]; return {what: L(`เป็นของ ${b.name}`, `are ${b.name}`), icon: m.id, chart: share(b.share), cap: L(`${num(b.n)} จาก ${num(m.brands.total)} ${own}`, `${num(b.n)} of ${num(m.brands.total)} ${own}`)}; }
    if (head === 'single') { const v = parseFloat(f.num) / 100; return P ? {what: L(`ของ${x.line.replace(/^ของ| อยู่ที่เดียว.*$/g, '')} อยู่ที่เดียว`, x.line.split(':')[0]), icon: 'people', chart: share(v), cap: L('จุดนี้ขึ้นกับที่นั่น', 'this point depends on it')} : {what: f.unit, icon: 'university', chart: '', cap: L('มาจากมหาวิทยาลัยแห่งเดียว', 'all from one university')}; }
    if (head === 'week') { const h = m.cfg.hours, day = DAYS.map((d, i) => ({word: L(...d), n: m.week.share.slice(i * 24, i * 24 + 24).reduce((s, v, k) => s + v * (i > 4 ? h.weekend : h.weekday)[k], 0)})), wd = /จันทร์|Monday/.test(x.line); return {what: wd ? L('ของช่วงขายได้อยู่ใน จ.–ศ.', 'of likely demand is Mon–Fri') : L('ของช่วงขายได้อยู่ใน ส.–อา.', 'of likely demand is Sat–Sun'), icon: 'date', chart: columns(day.map((d, i) => ({...d, on: wd ? i < 5 : i > 4}))), cap: L('สมมติฐาน', 'hypothesis')}; }
    if (head === 'thin') { const v = fieldValue(m.rec, 'density'); return {what: L('อยู่ที่นี่ และอยู่ห่างกัน', 'live here, spread thin'), icon: 'home', ...rank(finite(m.tiles[0]?.here[0]?.p) ? m.tiles[0].here[0].p : 10), more: finite(v) ? `<p>${L(`${num(Math.round(v))} คนต่อ ตร.กม.`, `${num(Math.round(v))} people to a km²`)}</p>` : ''}; }
    if (head === 'near') { const list = (P ? P.near.filter(y => y.n) : m.near.filter(y => y.state === 'here')).slice(0, 6); return {what: L(`มักอยู่ใกล้${m.cfg.th} มีแล้ว`, 'that usually stand near are here'), icon: 'compare', chart: `<span class="mb-icons" aria-hidden="true">${list.map(y => ico(y.id)).join('')}</span>`, cap: L(`แต่ยังไม่พบ${m.cfg.th}${P ? 'อื่น' : ''}`, 'but none of this kind yet')}; }
    if (head === 'trend') { const t = m.trends.find(y => y.id === key), pts = seriesPoints(t), unit = L(t?.doc?.measure?.unit || '', t?.doc?.measure?.unitEn || ''); return {what: x.pre || t?.name || '', icon: 'down', chart: pts.length > 1 ? line(pts, null, lang, pts.months ? L(['12 เดือนก่อน', '12 เดือนล่าสุด'], ['12 months before', 'latest 12 months']) : null) : '', cap: pts.length < 2 ? x.line : pts.months ? '' : unit}; }
    return {what: f.unit, icon: m.id, chart: '', cap: ''};
  };
  const card = (kind, x) => { const f = figure(x.lead), pic = picture(x, f); return {kind: x.id === 'check' ? 'check' : kind, id: x.id, to: x.to, num: f.num, say: [x.pre, x.lead, x.line].filter(Boolean).join(' '), ...pic}; };
  for (const kind of ['opportunity', 'obstacle', 'risk']) for (const x of m.verdict[kind]) if (x.id !== 'register') out.push(card(kind, x));
  if (m.cfg?.mode === 'market' && !out.some(c => c.id === 'count' || c.id === 'check' || c.id === 'near')) {
    const r = P ? P.rivals : m.rivals, n = r?.n;
    if (P && !P.none) out.push({kind: 'fact', id: 'rivals', to: 'around', num: `${num(n)}${m.loose && n ? '+' : ''}`, what: `${L(`${own}${m.self ? 'อื่น' : ''}`, `${m.self ? 'other ' : ''}${own}`)}${near}`, icon: m.id, ...rank(r.p), say: '', more: `<p>${esc(spread(m.id, false, own))}</p>`});
    else if (!P && n > 0) out.push({kind: 'fact', id: 'rivals', to: 'rivals', num: `${num(n)}${r.atLeast ? '+' : ''}`, what: m.level === 'TH' ? L(`${own}ที่พบทั่วประเทศ`, `${own} found in the country`) : L(`${own}ที่พบที่นี่`, `${own} found here`), icon: m.id, chart: r.side ? range(r, L, num) : '', cap: r.side ? L('ใกล้เคียงพื้นที่ที่คล้ายกัน', 'about the same as similar areas') : '', say: ''});
  }
  return out;
}

/** The strip: the cards, each opening on its sentence, and the way to the whole section. */
export function briefHTML(m, {lang = LANG, open = new Set(), title = ''} = {}) {
  const L = (th, en) => (lang === 'en' ? en : th), cards = cardsOf(m, lang);
  const one = c => `<details class="mb-card is-${c.kind}" data-id="${esc(c.id)}"${open.has(c.id) ? ' open' : ''}><summary><span class="mb-kind"><i class="mk-cue" aria-hidden="true"></i>${esc(L(...KIND[c.kind]))}${ico(c.icon)}</span><b class="mb-num">${esc(c.num)}</b><span class="mb-what">${esc(c.what)}</span>${c.chart ? `<span class="mb-chart">${c.chart}</span>` : ''}${c.cap ? `<span class="mb-cap">${esc(c.cap)}</span>` : ''}</summary>`
    + `<div class="mb-more">${c.say ? `<p>${esc(c.say)}</p>` : ''}${c.more || ''}${c.id === 'count' && m.verdict.flip ? `<p>${esc(L(`คำตอบนี้จะเปลี่ยนเมื่อ${m.verdict.flip}`, `This changes when ${m.verdict.flip}`))}</p>` : ''}<button type="button" data-mk="go" data-value="${esc(c.to)}">${L('ดูข้อมูลส่วนนี้ทั้งหมด', 'See all of this part')} <span aria-hidden="true">↓</span></button></div></details>`;
  return `<div class="mb">${cards.length ? `<div class="mb-cards">${cards.map(one).join('')}</div>` : ''}<button type="button" class="mb-all" data-mk="read"><b>${esc(title || L('อ่านตลาดรอบจุดนี้', 'Read the market around this point'))}</b> <span aria-hidden="true">↓</span></button></div>`;
}
const waiting = title => `<div class="mb is-wait"><div class="mb-cards" aria-hidden="true"><span class="mb-card"></span><span class="mb-card"></span></div><button type="button" class="mb-all" data-mk="read"><b>${esc(title)}</b> <span aria-hidden="true">↓</span></button></div>`;

/* ---------- the section under it: the same pictures, and the long lines folded ---------- */

const linkOf = (id, at, lang) => { const d = DEMOS.find(x => x.path === id), q = d && [at && at !== 'TH' && d.at ? `at=${at}` : '', lang === 'en' && d.en ? 'lang=en' : ''].filter(Boolean).join('&'); return d ? `${demoUrl(d)}${q ? `?${q}` : ''}` : ''; };
function tidy(section, m, lang) {
  const L = (th, en) => (lang === 'en' ? en : th);
  section.dataset.mb = '';
  section.querySelector(':scope > .mk-verdict')?.remove();             // the cards above say it
  const block = m?.point && section.querySelector('#mk-around'), list = block?.querySelector('.mk-more'), rows = m?.point?.around.filter(x => x.n) || [];
  const level = block?.querySelector(':scope > .mk-lv');
  if (level) level.outerHTML = `<div class="mb-rank">${ruler(m.point.rivals.p)}${ends(L)}<span class="mb-cap">${esc(among(m.point.rivals.p, [`${m.cfg.unitTh}ในจังหวัด`, `${m.cfg.unitEn} in the province`], lang))}</span></div>`;
  if (list && rows.length === list.children.length) {
    list.classList.add('mb-rows');
    [...list.children].forEach((li, i) => {
      const x = rows[i], fig = li.querySelector('.mk-fig'), small = fig.querySelector('small')?.textContent.trim() || '', name = [...fig.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim(), long = small.length > 24;
      li.innerHTML = `<a href="${esc(linkOf(x.id, m.at, lang))}" title="${esc([small, among(x.p, [`${m.cfg.unitTh}ในจังหวัด`, `${m.cfg.unitEn} in the province`], lang)].filter(Boolean).join(' · '))}">${ico(x.id)}<span class="mb-name">${esc(name)}${small && !long ? ` <small>${esc(small)}</small>` : ''}</span><b>${esc(fig.querySelector('b').textContent)}</b>${ruler(x.p)}</a>`;
    });
    list.insertAdjacentHTML('beforebegin', `<p class="mb-key">${L(`หมุดยิ่งไปทางขวา ยิ่งมีมากกว่า${m.cfg.unitTh}อื่นในจังหวัด`, `The further right the pin, the more there is than around other ${m.cfg.unitEn} of the province`)}</p>`);
  }
  for (const b of section.querySelectorAll('.mk-block')) {
    const notes = [...b.children].filter(e => e.matches('.mk-note, .mk-src'));
    if (!notes.length) continue;
    const d = document.createElement('details'), s = document.createElement('summary');
    d.className = 'mb-fold'; s.textContent = L('ที่มาและวิธีนับ', 'Sources and how it is counted'); d.append(s, ...notes); b.append(d);
  }
}
/** “มากกว่าเพียง 35%” reads backwards: under the middle it is “fewer than 65%”. */
function plain(root) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (/มากกว่าเพียง|more than just/.test(n.data)) n.data = n.data.replace(/มากกว่าเพียง (\d+)%/g, (_, p) => `น้อยกว่า ${100 - p}%`).replace(/more than just (\d+)%/g, (_, p) => `fewer than ${100 - p}%`);
}

/**
 * One per page, made by `createMarket` (js/shell/market.js), which calls `after(panel, view)` when it has mounted a view. It
 * writes its strip and its section again when a file comes or a control is pressed; each time the cards are put back before
 * the browser paints. A page that answers for itself (`view.answer === false`) keeps its own answer and gets no cards.
 */
export function createBrief(market, {lang = LANG} = {}) {
  const open = new Set(), seen = new WeakSet(), lean = () => Boolean(navigator.connection?.saveData || document.documentElement.dataset.lean);
  let view = null, host = null, strip = null, turn = 0;
  const title = () => strip?.querySelector('.mk-read b')?.firstChild?.textContent.trim() || '';
  function paint() {
    const section = host?.firstElementChild, ready = market.state(view) === 'ready';
    if (section && !('mb' in section.dataset) && ready) { tidy(section, market.model(view), lang); plain(section); }
    if (!strip?.isConnected || strip.querySelector(':scope > .mb:not(.is-wait)')) return;
    const words = title() || strip.querySelector('.mb-all b')?.textContent || '', now = ++turn;
    if (ready) market.ensure(view).then(ok => {
      const m = ok && now === turn && market.model(view);
      if (!m || !strip?.isConnected) return;
      strip.innerHTML = briefHTML(m, {lang, open, title: words});
    });
    else if (/loading|idle/.test(market.state(view)) && !lean() && words && !strip.querySelector('.mb')) strip.innerHTML = waiting(words);
  }
  const watch = typeof MutationObserver === 'function' ? new MutationObserver(paint) : null;
  return {after(panel, next) {
    view = next?.answer === false ? null : next; turn++;
    host = panel?.querySelector('.mk-host') || null; strip = panel?.querySelector('.mk-peek') || null;
    for (const e of [host, strip]) if (e && !seen.has(e)) { seen.add(e); watch?.observe(e, {childList: true}); }
    if (strip && !strip.dataset.mb) {
      strip.dataset.mb = '';
      strip.addEventListener('toggle', e => { const id = e.target.dataset?.id; if (id) { if (e.target.open) open.add(id); else open.delete(id); } }, true);
      document.fonts?.load?.('300 20px "CityMETER Market Icons"', '\uE80C').then(l => l.length && strip.classList.add('has-icons')).catch(() => {});
    }
    if (view) paint();
  }};
}
