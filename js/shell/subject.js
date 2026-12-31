/**
 * citymeter-shell · the brand or the company a view is about (0.11.0).
 *
 * A link to a brand or to a company is about all of its places. While one is on, nothing is in focus by itself: every place
 * is on the map, the first finding says in which provinces most of them are, and a company shows its brands, each a button.
 * It counts what the register holds — never sales, visitors or demand.
 *
 * Pure: rows in, text out. English is written here, so the page's translation leaves it alone (data-i18n-skip).
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {LANG} from './i18n.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const num = n => Number(n || 0).toLocaleString('en-US');
const skip = lang => (lang === 'en' ? ' data-i18n-skip' : '');

/** The one to three provinces that hold half of the places; none when a place more or less would name others. */
export function leading(groups, total) {
  let best = [];
  for (let k = 1; k <= Math.min(3, groups.length); k++) {
    if (k < groups.length && groups[k - 1].n === groups[k].n) continue;
    best = groups.slice(0, k);
    if (best.reduce((s, g) => s + g.n, 0) * 2 >= total) break;
  }
  return best;
}

/**
 * Where the places of one brand or one company are: {total, unknown (places without a province), provinces (how many),
 * areas: [{id, name, n}] (the leading ones, when they hold half of the places), held (places in them), top (the one province
 * with most), most, even}. null without a place.
 */
export function standsIn(rows, {provinceOf = r => r.province, nameOf = id => id} = {}) {
  if (!rows?.length) return null;
  const by = new Map(); let unknown = 0;
  for (const r of rows) { const id = provinceOf(r); if (id) by.set(id, (by.get(id) || 0) + 1); else unknown++; }
  const groups = [...by].map(([id, n]) => ({id, name: nameOf(id) || id, n})).sort((a, b) => b.n - a.n || String(a.name).localeCompare(String(b.name), 'th'));
  const lead = groups.length <= 3 ? groups : leading(groups, rows.length), held = lead.reduce((s, g) => s + g.n, 0), areas = held * 2 >= rows.length ? lead : [], most = groups[0]?.n || 0;
  return {total: rows.length, unknown, provinces: groups.length, areas, held: areas.length ? held : 0, most, top: groups.length > 1 && groups[1].n === most ? null : groups[0] || null, even: groups.every(g => g.n === most)};
}

/** The finding in words: {lead, of, text, under}; “4 จาก 6 แห่งอยู่ใน 2 จังหวัด”. `unit`: [Thai, English for several, English for one]. */
export function standsWords(s, {lang = LANG, unit = ['แห่ง', 'places', 'place']} = {}) {
  const [th, many, one = many.replace(/s$/, '')] = unit, L = (a, b) => (lang === 'en' ? b : a), known = s.total - s.unknown, part = s.unknown ? s.total : 0, of = n => (n === 1 ? one : many);
  const lost = s.unknown ? L(`ไม่ระบุจังหวัด ${num(s.unknown)} ${th}`, `${num(s.unknown)} without a province`) : '', join = (...a) => a.filter(Boolean).join(' · ');
  if (!s.provinces) return {lead: s.total, of: 0, text: L(`${th} ยังไม่ระบุจังหวัด`, `${of(s.total)}, no province said`), under: ''};
  if (s.provinces === 1) return {lead: known, of: part, text: L(`${th}${known > 1 && !part ? 'ทั้งหมด' : ''}อยู่ใน${s.areas[0]?.name || s.top.name}`, `${of(s.total)}${known > 1 && !part ? ', all' : ''} in ${s.areas[0]?.name || s.top.name}`), under: lost};
  if (!s.areas.length || (s.even && s.areas.length < s.provinces)) return {lead: known, of: part, text: L(`${th}กระจายอยู่ใน ${num(s.provinces)} จังหวัด`, `${of(s.total)} spread over ${num(s.provinces)} provinces`),
    under: join(s.even ? L(`จังหวัดละ ${num(s.most)} ${th}`, `${num(s.most)} in each`) : s.top ? L(`มากที่สุดที่${s.top.name} ${num(s.most)} ${th}`, `most in ${s.top.name}, ${num(s.most)}`) : L(`มากที่สุดจังหวัดละ ${num(s.most)} ${th}`, `${num(s.most)} at most in one`), lost)};
  if (s.areas.length === s.provinces) return {lead: known, of: part, text: L(`${th}อยู่ใน ${num(s.provinces)} จังหวัด`, `${of(s.total)} in ${num(s.provinces)} provinces`), under: lost};
  const rest = known - s.held, more = s.provinces - s.areas.length, elsewhere = L(`อีก ${num(rest)} ${th}อยู่ใน ${num(more)} จังหวัด${s.areas.length ? 'อื่น' : ''}`, `${num(rest)} more in ${num(more)} other province${more > 1 ? 's' : ''}`);
  return {lead: s.held, of: s.total, text: s.areas.length === 1 ? L(`${th}อยู่ใน${s.areas[0].name}`, `${many} are in ${s.areas[0].name}`) : L(`${th}อยู่ใน ${num(s.areas.length)} จังหวัด`, `${many} are in ${num(s.areas.length)} provinces`), under: join(elsewhere, lost)};
}
const namesOf = s => (s.areas.length > 1 ? s.areas : []);

/** The finding as the panel's first card. `actions`: the page's own buttons under it. A province named is a button (data-action="select-province"). */
export function standsHTML(s, {lang = LANG, unit, actions = ''} = {}) {
  if (!s) return '';
  const w = standsWords(s, {lang, unit}), en = lang === 'en', named = namesOf(s).length ? `<p class="aha-copy">${namesOf(s).map(a => `<button type="button" class="link-button" data-action="select-province" data-id="${esc(a.id)}">${esc(a.name)}</button> <strong class="data-number">${num(a.n)}</strong>`).join(' · ')}</p>` : '';
  return `<section class="aha is-outlets" aria-label="${en ? 'Where they are' : 'อยู่ที่ไหนบ้าง'}"${skip(lang)}><p class="eyebrow">${en ? 'Where they are' : 'อยู่ที่ไหนบ้าง'}</p>
      <h2><span class="aha-number data-number">${num(w.lead)}${w.of ? `<small> ${en ? 'of' : 'จาก'} ${num(w.of)}</small>` : ''}</span><span class="aha-headline">${esc(w.text)}</span></h2>
      ${named}${w.under ? `<p class="aha-secondary">${esc(w.under)}</p>` : ''}${actions ? `<div class="aha-actions">${actions}</div>` : ''}</section>`;
}

/** The same finding for the card over the map (a phone shows it above the sheet). */
export function standsCard(s, {lang = LANG, unit, crumb = '', action = ''} = {}) {
  if (!s) return '';
  const w = standsWords(s, {lang, unit}), en = lang === 'en';
  return `<div${skip(lang)}>${crumb ? `<p class="map-aha-crumb is-subject">${esc(crumb)}</p>` : ''}<h2>${num(w.lead)}${w.of ? ` ${en ? 'of' : 'จาก'} ${num(w.of)}` : ''} ${esc(w.text)}</h2><p>${namesOf(s).length ? namesOf(s).map(a => `${esc(a.name)} ${num(a.n)}`).join(' · ') : esc(w.under)}</p></div>${action}`;
}

/** Who the view is about: its mark, its name and one line. `kind`, `line`: [Thai, English]. */
export function subjectHead({kind, name, line = ['', ''], mark = '', extra = '', lang = LANG}) {
  if (!name) return '';
  const L = pair => pair[lang === 'en' ? 1 : 0];
  return `<section class="brand-head subject-head${mark ? ' has-logo' : ''}" aria-label="${esc(L(kind))}">${mark}<div><p class="eyebrow"${skip(lang)}>${esc(L(kind))}</p><h2>${esc(name)}</h2>${L(line) ? `<p class="hint"${skip(lang)}>${esc(L(line))}</p>` : ''}</div>${extra}</section>`;
}

/**
 * The company the filters leave: its name and its brands on this page, each with its places; a press opens one brand
 * (data-action="search-brand"). `mark(brand)`: the brand's mark, or '' when the page has none.
 */
export function companyHead(name, rows, {lang = LANG, unit = ['สาขา', 'outlets', 'outlet'], mark = () => ''} = {}) {
  if (!name || !rows?.length) return '';
  const by = new Map(); for (const r of rows) by.set(r.brand, (by.get(r.brand) || 0) + 1);
  const brands = [...by].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))), shown = brands.slice(0, 12);
  const extra = `<ul class="chip-list subject-brands">${shown.map(([b, n]) => `<li><button type="button" class="brand-chip" data-action="search-brand" data-value="${esc(b)}">${mark(b)}<span>${esc(b)}</span> <b class="data-number">${num(n)}</b></button></li>`).join('')}${brands.length > shown.length ? `<li class="hint"${skip(lang)}>${lang === 'en' ? `${num(brands.length - shown.length)} more` : `อีก ${num(brands.length - shown.length)} แบรนด์`}</li>` : ''}</ul>`;
  return subjectHead({kind: ['กลุ่มบริษัท', 'Group of companies'], name, lang, extra, line: [`${num(brands.length)} แบรนด์ · ${num(rows.length)} ${unit[0]}ในหน้านี้`, `${num(brands.length)} brand${brands.length > 1 ? 's' : ''} · ${num(rows.length)} ${rows.length > 1 ? unit[1] : unit[2] || unit[1]} on this page`]});
}
