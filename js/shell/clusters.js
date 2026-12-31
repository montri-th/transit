/**
 * citymeter-shell · the clusters of one line of business (0.13.0).
 *
 * A shop stands with other shops along a street. A factory stands with the makers of its value chain over many subdistricts, and a
 * new company is known by the subdistrict of its address only. So for these two a neighbourhood is a cluster: subdistricts that touch,
 * where one line of business is clearly thicker than its share of the whole country (`data/market/clusters/<dataset>.json` of
 * Administrative Area, `citymeter-clusters/1`; DATA_METHOD.md §30 there). The page of industrial estates reads the factories' file:
 * which clusters hold an estate.
 *
 * js/shell/zones.js puts them on the page as it does the neighbourhoods of shops: the section, the sheet at `?z=<id>`, the outline.
 * This file says what is in them. Nobody here is known to buy from anybody: standing together is an observation of addresses, and
 * the page says so.
 * Pure but for `clusterParts`, which writes HTML from what the others return.
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {numberText, periodLabel, dateLabel} from './trend.js';

export const CLUSTERS_SCHEMA = 'citymeter-clusters/1';
/** The pages whose kind gathers in clusters. */
export const CLUSTERED = Object.freeze(['factory', 'company', 'industrialestate']);
/** An estate is read against the clusters of factories. */
const readsOf = dataset => (dataset === 'industrialestate' ? 'factory' : dataset);
export const clustersPath = dataset => `market/clusters/${readsOf(dataset)}.json`;

/** The pack → {…, clusters: [{id, province, …}], byId, group}. */
export function decodeClusters(json) {
  if (json?.schema !== CLUSTERS_SCHEMA) throw new Error('not a pack of clusters');
  const clusters = json.clusters.map(r => Object.fromEntries(json.fields.map((f, i) => [f, r[i]])));
  return {...json, clusters, byId: new Map(clusters.map(c => [c.id, c])), group: new Map(json.groups.map(g => [g.id, g]))};
}

/** The clusters that reach into an area: 'TH', 'SKN', 'SKN/D/7401', 'SKN/S/740117'. `digits`: {'74': 'SKN'}, the provinces by the first two digits of their areas. */
export function reaching(clusters, at, digits = {}) {
  const [p, level, code] = String(at || 'TH').split('/');
  if (p === 'TH') return clusters;
  const head = level && code ? code : Object.keys(digits).find(k => digits[k] === p);
  return head ? clusters.filter(c => c.areas.some(a => a.startsWith(head))) : clusters.filter(c => c.province === p);
}

/** Registered people of the area it stands in (S subdistrict, D district, C every subdistrict of a cluster): since December 2018, and
 *  to December 2030 as projected (the middle of the range). '' when there is no history. */
export function sayChange(change, province, lang = 'th') {
  const [level, past, ahead] = change || [], num = v => numberText(v, lang), sign = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v))}%`, bkk = province === 'BKK';
  if (past == null) return '';
  const [th, en] = level === 'C' ? ['พื้นที่ทั้งหมดนี้', 'this whole area'] : level === 'D' ? [bkk ? 'เขตนี้' : 'อำเภอนี้', 'this district'] : [bkk ? 'แขวงนี้' : 'ตำบลนี้', 'this subdistrict'];
  return lang === 'en' ? `Registered people of ${en}: ${sign(past)} since December 2018${ahead == null ? '' : `, and ${sign(ahead)} expected by December 2030`}`
    : `คนในทะเบียนของ${th} ${sign(past)} จาก ธ.ค. 2561 ถึงล่าสุด${ahead == null ? '' : ` และคาดว่า ${sign(ahead)} ถึง ธ.ค. 2573`}`;
}

const pct = (n, of) => (of ? Math.round((100 * n) / of) : 0);

/**
 * Everything the page says of one cluster. Pure: {name, group, n, unit, size, thick, stages, missing, largest, beside, estates, years, people, change}.
 * `stages`: the steps of the chain that stand here, with the share each has in the whole country; `missing`: the steps the country
 * has and this place has not, a tenth of the chain or more.
 */
export function readCluster(data, c, lang = 'th') {
  const L = (th, en) => (lang === 'en' ? en : th), num = v => numberText(v, lang), g = data.group.get(c.group), line = L(g.th, g.en), factory = Boolean(data.stages);
  const of = L(factory ? `โรงงาน${g.th}` : `บริษัทตั้งใหม่สาย${g.th}`, factory ? `factories of ${g.en.toLowerCase()}` : `new companies in ${g.en.toLowerCase()}`);
  const national = (g.stages || []).reduce((s, v) => s + v, 0), here = (c.stages || []).reduce((s, v) => s + v, 0);
  const steps = (data.stages || []).map(([id, th, en], i) => ({id, name: L(th, en), n: c.stages?.[i] || 0, share: pct(c.stages?.[i] || 0, here), usual: pct(g.stages?.[i] || 0, national)})).filter(s => s.n || s.usual);
  const years = (c.years || []).map((n, i) => ({year: data.years[i], n, part: i === data.years.length - 1}));
  return {
    id: c.id, name: (lang === 'en' && c.nameEn) || c.name, group: line, n: num(c.n), unit: factory ? L('โรงงาน', c.n === 1 ? 'factory' : 'factories') : L('บริษัทตั้งใหม่', 'new companies'),
    size: c.size ? L(`คนงาน ${num(c.size)} คนตามทะเบียน`, `${num(c.size)} workers on the register`) : '',
    wide: c.areas.length > 1 ? L(`${num(c.areas.length)} ตำบลหรือแขวงที่ติดกัน รวม ${num(c.km2)} ตร.กม.`, `${num(c.areas.length)} subdistricts that touch, ${num(c.km2)} sq km in all`) : L(`ตำบลหรือแขวงเดียว ${num(c.km2)} ตร.กม.`, `one subdistrict, ${num(c.km2)} sq km`),
    thick: factory ? L(`${of}มีส่วนแบ่งในโรงงานทั้งหมดที่นี่ ${num(c.lift)} เท่าของทั้งประเทศ และ ${num(c.share)}% ของสายนี้ทั้งประเทศอยู่ที่นี่`, `The share of ${of} among all factories here is ${num(c.lift)} times that of the whole country, and ${num(c.share)}% of the chain stands here`)
      : L(`${of}มีส่วนแบ่งในบริษัทตั้งใหม่ทั้งหมดที่นี่ ${num(c.lift)} เท่าของทั้งประเทศ และ ${num(c.share)}% ของสายนี้ทั้งประเทศจดทะเบียนที่นี่`, `The share of ${of} among all new companies here is ${num(c.lift)} times that of the whole country, and ${num(c.share)}% of the line is registered here`),
    stages: steps.filter(s => s.n), missing: here ? steps.filter(s => !s.n && s.usual >= 10).map(s => s.name) : [],
    largest: (c.largest || []).map(([name, workers, sites]) => ({name, workers: L(`${num(workers)} คน`, `${num(workers)} workers`) + (sites > 1 ? L(` · ${num(sites)} โรงงาน`, ` · ${num(sites)} factories`) : '')})), beside: c.beside.filter(([id]) => data.group.has(id)).map(([id, n]) => ({name: L(data.group.get(id).th, data.group.get(id).en), n: num(n)})),
    estates: (c.estates || []).map(([th, en]) => (lang === 'en' && en) || th), years, people: c.people ? L(`คนในทะเบียนราว ${num(c.people)} คนในพื้นที่ทั้งหมดนี้`, `about ${num(c.people)} registered people in all of it`) : '', change: sayChange(c.change, c.province, lang)};
}

/** The share of a line inside its clusters, and what a cluster is, in one paragraph. Pure. */
export function sayCluster(data, lang = 'th') {
  const L = (th, en) => (lang === 'en' ? en : th), num = v => numberText(v, lang), r = data.rule, km = m => num(m / 1000), factory = Boolean(data.stages);
  return factory
    ? L(`คลัสเตอร์คือตำบลที่ติดกัน ซึ่งโรงงานของห่วงโซ่เดียวกันในระยะ ${km(r.nearM)} กม. (ห่วงโซ่จากไร่และฟาร์ม ${km(r.nearFarmM)} กม.) มีส่วนแบ่งตั้งแต่ ${num(r.lift)} เท่าของทั้งประเทศ และมีตั้งแต่ ${num(r.least)} โรงงาน กว้างไม่เกิน ${km(r.mostM)} กม. จากจุดที่หนาแน่นที่สุด (จากไร่และฟาร์ม ${km(r.mostFarmM)} กม.) นับ ${num(data.counted)} โรงงาน จัดห่วงโซ่ได้ ${num(data.read)} โรงงาน ${data.note[0]} ${data.apart[0]} อยู่ใกล้กันไม่ได้แปลว่าซื้อขายกัน`,
      `A cluster is subdistricts that touch, where the factories of one chain within ${km(r.nearM)} km (${km(r.nearFarmM)} km for the chains of farms) have ${num(r.lift)} times their share of the whole country or more, ${num(r.least)} factories or more, no farther than ${km(r.mostM)} km from the thickest spot (${km(r.mostFarmM)} km for farms). ${num(data.counted)} factories are counted, ${num(data.read)} of them read as a chain. ${data.note[1]}. ${data.apart[1]}. Standing near does not say that they trade`)
    : L(`คลัสเตอร์คือตำบลที่ติดกัน ซึ่งบริษัทตั้งใหม่ของสายธุรกิจเดียวกันในระยะ ${km(r.nearM)} กม. มีส่วนแบ่งตั้งแต่ ${num(r.lift)} เท่าของทั้งประเทศ และมีตั้งแต่ ${num(r.least)} บริษัท กว้างไม่เกิน ${km(r.mostM)} กม. จากจุดที่หนาแน่นที่สุด นับบริษัทที่จดทะเบียนตั้งใหม่ ${num(data.counted)} บริษัทตั้งแต่ปี ${num(lang === 'en' ? data.years[0] : data.years[0] + 543).replace(/,/g, '')} ตามที่ตั้งที่จดทะเบียน ซึ่งอาจไม่ใช่ที่ทำงานจริง อยู่ใกล้กันไม่ได้แปลว่าซื้อขายกัน`,
      `A cluster is subdistricts that touch, where the new companies of one line of business within ${km(r.nearM)} km have ${num(r.lift)} times their share of the whole country or more, ${num(r.least)} companies or more, no farther than ${km(r.mostM)} km from the thickest spot. ${num(data.counted)} companies registered since ${data.years[0]} are counted at their registered address, which need not be where they work. Standing near does not say that they trade`);
}

/* ---------- for the page ---------- */
/** The parts js/shell/zones.js puts together: what is in the list, the sheet, the card and the outline of a cluster. */
export function clusterParts({dataset, lang, L, num, esc, pack, placeOfId, decodeRing, metres, inside, map: mapOn, now}) {
  const estate = dataset === 'industrialestate', factory = readsOf(dataset) === 'factory', cfg = () => now().index?.datasets?.[readsOf(dataset)];
  const called = c => (lang === 'en' && c.nameEn) || c.name, group = c => now().data.group.get(c.group), rings = c => (c.lines ||= c.ring.split(' ').map(decodeRing)), unit = () => (factory ? L('โรงงาน', 'factories') : L('บริษัทตั้งใหม่', 'new companies'));
  const title = c => L(`คลัสเตอร์${group(c).th}`, `A cluster of ${group(c).en.toLowerCase()}`), shut = L('ปิดคลัสเตอร์นี้', 'Close this cluster'), size = c => (c.size ? L(`คนงาน ${num(c.size)} คน`, `${num(c.size)} workers`) : '');
  let only = '';
  const all = data => (estate ? data.clusters.filter(c => c.estates.length) : data.clusters), shown = data => all(data).filter(c => !only || c.group === only);
  const holds = (data, lon, lat) => all(data).filter(c => rings(c).some(r => inside(r, lon, lat)));
  /** The cluster of an id. One that a later round moved is found by its place: the letters hold it. */
  function find(data, id) {
    if (data.byId.has(id)) return data.byId.get(id);
    const at = placeOfId(id);
    if (!at) return null;
    const near = data.clusters.map(c => ({c, m: metres(at[0], at[1], c.lon, c.lat)})).filter(x => x.m < 3000).sort((a, b) => a.m - b.m)[0];
    return near?.c || null;
  }
  const row = c => `<li><button type="button" data-mz="open" data-id="${esc(c.id)}"${now().open?.id === c.id ? ' aria-current="true"' : ''}><b>${num(c.n)}</b><span>${esc(called(c))}<small>${esc([L(group(c).th, group(c).en), size(c)].filter(Boolean).join(' · '))}</small></span></button></li>`;
  const more = (list, open) => (list.length > open ? `<button type="button" class="mz-more" data-mz="more">${esc(L(`ดูอีก ${num(Math.min(35, list.length - open))} แห่ง`, `${num(Math.min(35, list.length - open))} more`))}</button>` : '');
  const note = data => `<details class="mb-fold"><summary>${esc(L('ที่มาและวิธีอ่าน', 'Sources and how to read this'))}</summary><p class="mk-note">${esc(sayCluster(data, lang))}</p><p class="mk-src">${esc(sources())}</p></details>`;
  const day = () => dateLabel(now().data.asOf, lang) || periodLabel(now().data.asOf, lang) || '—';
  /** Dataset, source, date and boundary of what the section says. */
  const sources = () => { const {index} = now(), th = factory ? cfg().sourceTh : 'ทะเบียนนิติบุคคลตั้งใหม่ กรมพัฒนาธุรกิจการค้า ผ่าน CityMETER · Company', en = factory ? cfg().sourceEn : 'register of new juristic persons, Department of Business Development, through CityMETER · Company'; return L(`${th} · ข้อมูล ณ ${day()} · คนในทะเบียน: ${index.people?.sourceTh || ''} ${periodLabel(index.month, lang)} · ขอบคือเขตตำบลหรือแขวงที่ติดกัน เป็นคลัสเตอร์ร่าง ไม่ใช่เขตปกครองหรือเขตส่งเสริม`, `${en} · as of ${day()} · registered people: ${index.people?.sourceEn || ''} ${periodLabel(index.month, lang)} · the outline is that of subdistricts that touch: a draft cluster, not an administrative or a promotion area`); };

  function list() {
    const {data, view, index, all: drawn, more: open} = now(), point = Number.isFinite(view?.lon) && Number.isFinite(view?.lat), at = view?.code || view?.subdistrict && `${view.province}/S/${String(view.subdistrict).split('/').pop()}` || view?.province || 'TH';
    const head = estate ? L('คลัสเตอร์โรงงานที่มีนิคมอยู่ข้างใน', 'Factory clusters that hold an estate') : factory ? L('คลัสเตอร์โรงงาน', 'Where factories of one chain gather') : L('คลัสเตอร์บริษัทตั้งใหม่', 'Where new companies of one line gather');
    const top = `<div class="section-heading"><h3 id="mz-title" tabindex="-1">${esc(head)}</h3></div>`;
    if (point) {
      const here = holds(data, view.lon, view.lat);
      return `${top}${here.length ? `<p class="mz-say">${esc(L(`ที่นี่อยู่ในพื้นที่ของ ${num(here.length)} คลัสเตอร์`, `This place lies in ${here.length === 1 ? 'one cluster' : `${num(here.length)} clusters`}`))}</p><ol class="mz-list">${here.slice(0, open ? 40 : 4).map(row).join('')}</ol>${more(here, open ? 40 : 4)}` : `<p class="mz-say">${esc(L('ที่นี่อยู่นอกทุกคลัสเตอร์', 'This place lies outside every cluster'))}</p>`}${note(data)}`;
    }
    const here = reaching(all(data), at, index.provinces), groups = data.groups.map(g => ({...g, here: here.filter(c => c.group === g.id).length})).filter(g => g.here);
    if (only && !groups.some(g => g.id === only)) only = '';
    const kept = here.filter(c => !only || c.group === only), g = only && data.group.get(only), inside_ = kept.reduce((s, c) => s + c.n, 0), nation = at === 'TH' && !estate;
    if (!here.length) return `${top}<p class="mz-say">${esc(L('ในพื้นที่นี้ไม่พบสายธุรกิจใดหนาแน่นกว่าทั้งประเทศจนเป็นคลัสเตอร์', 'No line of business here is thick enough against the whole country to be a cluster'))}</p>${note(data)}`;
    const pick = `<p class="mz-pick"><label for="mz-group">${esc(factory ? L('ห่วงโซ่', 'Value chain') : L('สายธุรกิจ', 'Line of business'))}</label><select id="mz-group" data-mz="group"><option value="">${esc(L(`ทุกสาย (${num(here.length)})`, `All (${num(here.length)})`))}</option>${groups.map(x => `<option value="${esc(x.id)}"${x.id === only ? ' selected' : ''}>${esc(`${L(x.th, x.en)} (${num(x.here)})`)}</option>`).join('')}</select></p>`;
    const lead = `<p class="mz-say"><b>${num(kept.length)}</b> ${esc(L(`คลัสเตอร์ รวม ${num(inside_)} ${unit()}`, `cluster${kept.length > 1 ? 's' : ''}, ${num(inside_)} ${unit()}`))}${nation ? esc(g ? L(` คือ ${pct(g.inside, g.n)}% ของสายนี้ทั้งประเทศ`, `, ${pct(g.inside, g.n)}% of this line in the whole country`) : L(` คือ ${pct(data.inside, data.read)}% ของที่จัดสายได้`, `, ${pct(data.inside, data.read)}% of those read as a line`)) : ''}</p>`;
    const outline = mapOn() ? `<button type="button" class="mz-all" data-mz="all" aria-pressed="${drawn}">${esc(drawn ? L('ซ่อนขอบคลัสเตอร์บนแผนที่', 'Hide the outlines') : L('แสดงขอบคลัสเตอร์บนแผนที่', 'Show the outlines on the map'))}</button>` : '';
    return `${top}${pick}${lead}<ol class="mz-list">${kept.slice(0, open ? 40 : 5).map(row).join('')}</ol>${more(kept, open ? 40 : 5)}${outline}${note(data)}`;
  }

  function sheet() {
    const {data, open} = now(), r = readCluster(data, open, lang), line = (t, body) => (body ? `<div><dt>${esc(t)}</dt><dd>${body}</dd></div>` : ''), most = Math.max(...r.years.map(y => y.n), 1);
    const bars = r.stages.length ? `<ul class="mz-likes">${r.stages.map(s => `<li><span>${esc(s.name)}</span><b>${num(s.n)}</b><span class="mz-bars" aria-hidden="true"><i class="is-own" style="inline-size:${Math.max(1, s.share)}%"></i><i style="inline-size:${Math.max(1, s.usual)}%"></i></span><small>${esc(L(`${s.share}% ของที่นี่ ทั้งประเทศ ${s.usual}%`, `${s.share}% of those here, ${s.usual}% in the whole country`))}</small></li>`).join('')}</ul>${r.missing.length ? `<p class="mz-note">${esc(L(`ไม่พบขั้น${r.missing.join(' และ')}ที่นี่`, `No ${r.missing.join(' or ').toLowerCase()} here`))}</p>` : ''}` : '';
    const years = r.years.length ? `<ul class="mz-likes">${r.years.map(y => `<li><span>${esc(`${lang === 'en' ? y.year : y.year + 543}${y.part ? L(` ถึง ${periodLabel(data.asOf, lang)}`, ` to ${periodLabel(data.asOf, lang)}`) : ''}`)}</span><b>${num(y.n)}</b><span class="mz-bars" aria-hidden="true"><i class="is-own" style="inline-size:${Math.max(1, Math.round((100 * y.n) / most))}%"></i></span></li>`).join('')}</ul>` : '';
    return `<div class="mz-top"><p class="mz-kind">${esc(title(open))}</p><button type="button" class="mz-x" data-mz="close" aria-label="${esc(shut)}">✕</button></div><h2 id="mz-name" tabindex="-1">${esc(r.name)}</h2><p class="mz-note">${esc(L('ชื่อร่าง เรียกตามอำเภอที่มีมากที่สุดในคลัสเตอร์', 'Draft name, after the district that holds most of it'))}</p><p class="mz-lead"><b>${esc(r.n)}</b> ${esc(r.unit)}${r.size ? ` · ${esc(r.size)}` : ''} <span>${esc(r.wide)}</span></p><dl>`
      + line(L('รวมกันแน่นแค่ไหน', 'How thick it is'), `<p>${esc(r.thick)}</p>`)
      + line(L('มีขั้นไหนของห่วงโซ่', 'Which steps of the chain are here'), bars)
      + line(L('เปิดใหม่ปีละกี่บริษัท', 'New companies a year'), years)
      + line(L('บริษัทที่คนงานมากที่สุด', 'The companies with most workers'), r.largest.length ? `<ul class="mz-places">${r.largest.map(f => `<li>${esc(f.name)}<small>${esc(f.workers)}</small></li>`).join('')}</ul>` : '')
      + line(L('อยู่กับอะไร', 'What stands there'), `${r.estates.length ? `<p class="mz-chips">${r.estates.map(e => `<span>${esc(e)}</span>`).join('')}</p>` : ''}${r.beside.length ? `<p class="mz-chips">${r.beside.map(b => `<span>${esc(b.name)} <b>${b.n}</b></span>`).join('')}<small>${esc(factory ? L('ห่วงโซ่อื่นที่เด่นในพื้นที่เดียวกัน', 'other chains that stand out in the same area') : L('สายธุรกิจอื่นที่เด่นในพื้นที่เดียวกัน', 'other lines that stand out in the same area'))}</small></p>` : ''}${r.people ? `<p>${esc(r.people)}</p>` : ''}`)
      + line(L('กำลังเปลี่ยนไปทางไหน', 'Where it is heading'), r.change ? `<p>${esc(r.change)}</p>` : '')
      + `</dl><p class="mz-do"><button type="button" data-mz="share">${esc(L('แชร์คลัสเตอร์นี้', 'Share this cluster'))}</button></p><p class="mz-note">${esc(L('อยู่ใกล้กันไม่ได้แปลว่าซื้อขายกัน', 'Standing near does not say that they trade'))}</p><p class="mk-src">${esc(sources())}</p>`;
  }

  return {load: () => pack(clustersPath(dataset), decodeClusters), title, called, unit, count: c => c.n, rings, find, shown, list, sheet, zoomMost: 13, zoomLeast: 5, read: L('อ่านคลัสเตอร์นี้', 'Read it'), shut,
    cardLine: c => [`${num(c.n)} ${unit()}`, size(c)].filter(Boolean).join(' · '), choose: value => { if (value === only) return false; only = value; return true; }};
}
