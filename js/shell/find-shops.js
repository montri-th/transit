/**
 * citymeter-shell · the register of names of a page about shops (0.11.0; js/shell/finder.js reads it).
 *
 * What a reader of such a page means by a name: a commercial neighbourhood, a group of brands, one brand or a chain and where
 * its outlets are, a shopping centre or another place with shops in it, or one outlet. A shop that is its own brand is
 * listed once, as the shop. Which words may come before a name (“ร้านทอง”, “ห้างขายทอง”) and what a brand is called differ
 * from page to page, so each page gives its own.
 *
 * Pure: the page's own data in, entries out; it also runs without a page, where the pictures of shared links are named.
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
const tidy = text => String(text || '').replace(/\s+/g, ' ').trim();
const squash = text => tidy(text).toLocaleLowerCase('th').replace(/[\s'’.\-/&,()]+/g, '');
const enc = v => encodeURIComponent(v).replace(/%3A/gi, ':').replace(/%2C/gi, ',');
const num = n => Number(n).toLocaleString('en-US');

/** The key a brand has in an address: its id in the register, else its name. */
export const brandKey = r => r.brandId || r.brand || '';
/** An outlet as a list names it: its own name when that begins with the brand, else the brand and then the name or the place. */
export const storeTitle = r => { const name = tidy(r.name || r.venue), brand = plainBrand(r.brand); return !brand || squash(name).startsWith(squash(brand)) ? name : tidy(`${brand} ${name}`); };
/** A brand without the register's own remark behind a dash (“เยาวราชสินทวี — เครือที่มี…”). */
export function plainBrand(name) { const s = tidy(name), i = s.indexOf(' — '); return i > 1 ? s.slice(0, i) : s; }

/**
 * The company group behind each brand: the register's own, else the one in data/brand-groups.json (`file`; by brand id, or by name
 * where a page has no ids). It stands on the brand as `operatorGroup` and on every row as `owner`. Changes `data`; safe to repeat.
 */
export function joinGroups(data, file = null) {
  const said = file?.schema === 'citymeter-brand-groups/1' ? file.groups || {} : {}, of = new Map();
  for (const b of data?.brands || []) {
    const s = said[b.id];
    if (!tidy(b.operatorGroup) && s?.group) { b.operatorGroup = s.group; if (s.th) b.operatorGroupTh = s.th; }
    of.set(b.id, tidy(b.operatorGroup));
  }
  for (const r of data?.rows || []) r.owner = of.get(r.brandId) || said[brandKey(r)]?.group || '';
  return data;
}

/**
 *   heads       words a name may begin with that people add or leave out (an array inside: one word said several ways)
 *   hint        what to try when nothing is found
 *   words       {brand: [Thai, English], unit: [Thai, English]}: what a brand of this page is, and what is counted
 *   provinces   the page's list of provinces [{code, th, en}]; segments, segmentShort: its groups
 *   lang        the page's language
 *   isAdditive  row → does it count in a total
 *   isShown     row → is it on the page before any filter is changed: a brand, a company or a centre with none is not offered
 */
export function shopRegister({heads = [], hint = '', words = {}, provinces, segments = {}, segmentShort = {}, isAdditive = r => !r?.nonAdditive, isShown = () => true, lang = 'th'}) {
  const L = (th, en) => (lang === 'en' ? en : th), brandWord = words.brand || ['แบรนด์', 'Brand'], unit = words.unit || ['สาขา', 'outlets'];
  const provinceOf = name => provinces.find(p => p.en === name || p.th === name || p.code === name) || null, provinceName = code => { const p = provinces.find(x => x.code === code); return p ? L(p.th, p.en) : ''; };
  const kinds = [{id: 'hood', level: 'locale', auto: true}, {id: 'segment', auto: true}, {id: 'brand', auto: true}, {id: 'group', auto: true}, {id: 'cluster'}, {id: 'venue'}, {id: 'store'}];

  function* entries({data, neighborhoods, clusters = null}) {
    const rows = data.rows || [];
    for (const f of neighborhoods?.features || []) {
      const q = f.properties || {}, id = f.id || q.id, p = provinces.find(x => x.code === q.provinceCode);
      yield {id, kind: 'hood', name: q.name, nameEn: q.nameEn, aka: q.aliases?.length ? q.aliases : undefined, within: [p?.th, p?.en], province: q.provinceCode || '', area: id, at: q.center};
    }
    const seen = new Set(rows.map(r => r.segment));
    for (const [id, name] of Object.entries(segments)) if (seen.has(id)) yield {id, kind: 'segment', name, aka: segmentShort[id] ? [segmentShort[id]] : undefined};
    const brands = new Map(), groups = new Map(), venues = new Map(), known = new Map((data.brands || []).map(b => [b.id, b]));
    for (const r of rows) {
      if (!isShown(r)) continue;
      const key = brandKey(r);
      if (key) { let b = brands.get(key); if (!b) brands.set(key, (b = {n: 0, rows: 0, name: r.brand, segment: r.segment, provinces: new Set(), first: r})); b.rows++; if (isAdditive(r)) b.n++; const p = provinceOf(r.province)?.code; if (p) b.provinces.add(p); }
      const place = r.mallId || (tidy(r.venue) ? `name:${r.venue}` : '');
      if (place) { if (!venues.has(place)) venues.set(place, []); venues.get(place).push(r); }
    }
    for (const [id, b] of brands) {
      const info = known.get(id) || {}, group = tidy(info.operatorGroup);
      if (group) { const g = groups.get(group) || groups.set(group, {n: 0, brands: 0, provinces: new Set(), th: info.operatorGroupTh || ''}).get(group); g.n += b.n; g.brands++; for (const p of b.provinces) g.provinces.add(p); }
      // A shop that is its own brand is found as the shop.
      if (b.rows > 1) yield {id, kind: 'brand', name: plainBrand(b.name), nameEn: info.nameEn || undefined, aka: [plainBrand(b.name) === tidy(b.name) ? '' : b.name, info.nameTh, ...(info.aliases || [])].filter(Boolean), segment: b.segment, n: b.n, provinces: b.provinces, weight: b.n, group};
    }
    for (const [name, g] of groups) yield {id: name, kind: 'group', name, aka: g.th ? [g.th] : undefined, n: g.n, brands: g.brands, provinces: g.provinces, weight: g.n};
    for (const f of clusters?.features || []) { const q = f.properties; yield {id: q.id, kind: 'cluster', name: q.name, nameEn: q.nameEn, within: [q.district, q.districtEn, provinceName(q.provinceCode)], province: q.provinceCode || '', n: q.shops, weight: q.shops, at: q.center}; }
    const centers = new Map((data.centers || []).map(c => [c.id, c]));
    for (const [key, list] of venues) {
      const r = list[0], c = centers.get(r.mallId), p = provinceOf(r.province) || provinces.find(x => x.code === c?.provinceCode), n = list.filter(isAdditive).length;
      yield {id: key, kind: 'venue', name: tidy(c?.name || r.venue), nameEn: c?.nameEn || undefined, aka: [c?.nameTh, ...new Set(list.map(x => tidy(x.venue)))].filter(Boolean), within: [p?.th, p?.en], province: p?.code || '', mallId: r.mallId || '', venue: r.venue || '', n, weight: n, at: c && Number.isFinite(c.longitude) ? [c.longitude, c.latitude] : undefined};
    }
    for (const r of rows) {
      const p = provinceOf(r.province), c = centers.get(r.mallId);
      yield {id: r.id, kind: 'store', name: storeTitle(r), within: [tidy(r.venue), c?.name, c?.nameEn, r.district, p?.th, p?.en], province: p?.code || '', brand: r.brand, place: tidy(c?.name || r.venue), segment: r.segment, at: Number.isFinite(r.longitude) ? [r.longitude, r.latitude] : undefined};
    }
  }
  function note(e) {
    const province = provinceName(e.province), count = e.n ? `${num(e.n)} ${L(...unit)}` : '';
    if (e.kind === 'hood') return [L('ย่าน', 'Neighbourhood'), province].filter(Boolean).join(' · ');
    if (e.kind === 'segment') return L('กลุ่มร้าน', 'Group of shops');
    if (e.kind === 'brand') return [L(...brandWord), segmentShort[e.segment] || '', count].filter(Boolean).join(' · ');
    if (e.kind === 'group') return [L('กลุ่มบริษัท', 'Company or group'), L(`${num(e.brands)} แบรนด์`, `${num(e.brands)} ${e.brands > 1 ? 'brands' : 'brand'}`), count].filter(Boolean).join(' · ');
    if (e.kind === 'cluster') return [L('กลุ่มร้านใกล้กัน', 'Shops close together'), count, province].filter(Boolean).join(' · ');
    if (e.kind === 'venue') return [e.mallId ? L('ศูนย์การค้า', 'Shopping centre') : L('สถานที่', 'Place'), count, province].filter(Boolean).join(' · ');
    return [segmentShort[e.segment] || L('สาขา', 'Outlet'), e.place, province].filter(Boolean).join(' · ');
  }
  function address(e) {
    if (e.kind === 'hood') return `f.neighborhood=${enc(e.id)}`;
    if (e.kind === 'segment') return `f.segment=${enc(e.id)}`;
    if (e.kind === 'brand') return `n=brand:${enc(e.id)}`;
    if (e.kind === 'group') return `n=company:${enc(e.id)}`;
    if (e.kind === 'cluster') return `f.group=${enc(e.id)}`;
    if (e.kind === 'venue') return e.mallId ? `e=venue:${enc(e.mallId)}` : `f.venue=${enc(e.venue)}`;
    return `e=store:${enc(e.id)}`;
  }
  return {SEARCH_KINDS: kinds, SEARCH_HEADS: [['ศูนย์การค้า', 'ห้าง'], 'สาขา', 'the', ...heads], SEARCH_HINT: hint, searchEntries: entries, searchNote: note, searchAddress: address};
}
