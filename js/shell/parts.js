/**
 * citymeter-shell · a register that arrives in parts (0.14.0).
 *
 * The site sends the whole country once: what each place is, the area it is in, its figures, and its point to about one
 * kilometre. What is said of a place itself (its exact point, its address, the pages that say so) is kept in parts, each
 * for some of the provinces, and is read when a reader looks at one of them. A page opened from its repository has the
 * whole file and no parts: every call then answers at once.
 *
 * The site makes the parts when it is put together, and a file kept in parts says so itself:
 *   parts: {v: 1, key, dir, of: {BKK: 0, NBI: 1, …}, box: {BKK: [w, s, e, n], …}, tables: [{at, kind, n, fields?, late?}]}
 *   <dir>/<n>.json: {key, tables: [{i: [first row, then the steps], c: {field: [value, …]}}]}
 * `kind`: the rows are 'objects', 'lists' (their `fields` in order), 'cols' (one list per field; `late`: what an absent
 * one holds until it comes) or 'keyed' (an object that holds something for some of the rows, by row number). `key` is the
 * file the parts were made from: a part of another release is never mixed in.
 *
 * Pure but for the reading itself, which the page hands over. Nothing here draws or writes a word.
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */

export const PARTS_VERSION = 1;
/** From this zoom on a kilometre is seen on the map, so the places in view need their exact points. */
export const EXACT_ZOOM = 9;
/** A place that opens is read with those around it: this far, in degrees (about 5 km). */
export const AROUND = 0.05;
/** A part that could not be read is asked for again after this long; until then the page goes on with what it has. */
export const RETRY_MS = 30000;

/** A part of another release never joins the file of this one: the page starts again, once in a minute at the most. */
export function startAgain(where = globalThis) {
  const key = 'citymeter-parts-again';
  try { if (Date.now() - Number(where.sessionStorage.getItem(key) || 0) < 60000) return false; where.sessionStorage.setItem(key, String(Date.now())); } catch { return false; }
  where.location.reload();
  return true;
}

const tableOf = (json, at) => String(at).split('/').filter(Boolean).reduce((o, k) => o?.[k], json);

/** The fields that come later, as they are until then: a page may read its file at once. */
function holdPlaces(json) {
  for (const {at, kind, n, late} of json.parts.tables) {
    if (kind === 'keyed') { const up = String(at).split('/'), name = up.pop(); tableOf(json, up.join('/'))[name] ||= {}; }
    if (kind === 'cols') { const table = tableOf(json, at); for (const [field, value] of Object.entries(late || {})) table[field] ||= new Array(n).fill(value); }
  }
}

/** Put one part's values into the file it belongs to; returns the row numbers it filled, one list per table. */
export function mergePart(json, part) {
  return (part.tables || []).map((t, k) => {
    const {at, kind, fields} = json.parts.tables[k], table = tableOf(json, at), rows = [];
    let i = 0;
    for (const step of t.i || []) rows.push(i += step);
    if (kind === 'keyed') rows.forEach((r, x) => { table[r] = t.v[x]; });
    else for (const [field, values] of Object.entries(t.c || {})) {
      if (kind === 'cols') rows.forEach((r, x) => { table[field][r] = values[x]; });
      else if (kind === 'lists') { const c = fields.indexOf(field); rows.forEach((r, x) => { if (c < table[r].length) table[r][c] = values[x]; }); }
      else rows.forEach((r, x) => { if (values[x] !== null) table[r][field] = values[x]; });
    }
    return rows;
  });
}

/** Rows a page has made already take the named fields of the same rows made again: the objects stay, whoever holds them. */
export function refill(rows, again, fields, keyOf = r => r.id) {
  const by = new Map(again.map(r => [keyOf(r), r]));
  for (const r of rows) { const now = by.get(keyOf(r)); if (now) for (const f of fields) r[f] = now[f]; }
}

/** Several files read as one, for a page that keeps its register in more than one: the same calls, asked of each. */
export function allParts(list = []) {
  const each = f => Promise.all(list.map(f));
  return {
    list, add: parts => { list.push(parts); return parts; },
    get whole() { return list.every(p => p.whole); },
    has: codes => list.every(p => p.has(codes)),
    need: async codes => (await each(p => p.need(codes))).every(Boolean),
    needAll: async () => (await each(p => p.needAll())).every(Boolean),
    near: points => [...new Set(list.flatMap(p => p.near(points)))],
    within: box => [...new Set(list.flatMap(p => p.within(box)))],
    follow: (map, options) => list.forEach(p => p.follow(map, options)),
  };
}

/**
 * The parts of a file the page has loaded.
 *   has(codes)       whether the places of these provinces are here in full, or cannot be had just now
 *   need(codes)      ask for them; resolves to true when they are here, after the page has taken them in
 *   needAll()        ask for every part (a search over something only the parts say)
 *   near(points)     the provinces whose places reach to within AROUND of these [lon, lat]
 *   within(box)      the provinces whose places reach into [west, south, east, north]
 *   follow(map)      ask for what the map shows, once it is near enough for a kilometre to be seen
 * `onChange(rows)` runs once for the parts that came together (rows: a list of row numbers for each table), `onError`
 * when one could not be read, `onStale` when it belongs to another release (the page starts again).
 */
export function openParts(json, {fetchJSON, base = 'data/', onChange = () => {}, onError = () => {}, onStale = startAgain} = {}) {
  const P = json?.parts?.v === PARTS_VERSION ? json.parts : null, here = new Set(), asked = new Map(), missed = new Map();
  if (P) holdPlaces(json);
  const files = codes => (P ? [...new Set([...codes].flatMap(c => (c === undefined || c === null || c === false ? [] : P.of[c] ?? [])))] : []);
  const waits = name => Date.now() - (missed.get(name) || 0) < RETRY_MS;
  // Parts that arrive together are told of once; whoever asked goes on after the page has taken them in.
  let came = null, told = null;
  const tell = rows => {
    if (came) { rows.forEach((r, k) => { came[k] = (came[k] || []).concat(r); }); return told; }
    came = rows.map(r => r.slice());
    told = new Promise(done => setTimeout(() => { const all = came; came = null; try { onChange(all); } finally { done(); } }, 0));
    return told;
  };
  function read(name) {
    if (here.has(name)) return Promise.resolve(true);
    if (waits(name)) return Promise.resolve(false);
    if (!asked.has(name)) asked.set(name, fetchJSON(`${base}${P.dir}/${name}.json`).then(async part => {
      if (part?.key !== P.key) { missed.set(name, Date.now()); onStale(); return false; }
      const rows = mergePart(json, part);
      await tell(rows);
      here.add(name);
      return true;
    }).catch(error => { missed.set(name, Date.now()); onError(error); return false; }).finally(() => asked.delete(name)));
    return asked.get(name);
  }
  const all = async names => (await Promise.all(names.map(read))).every(Boolean);
  const within = ([w, s, e, n]) => Object.entries(P?.box || {}).filter(([, b]) => b[0] <= e && b[2] >= w && b[1] <= n && b[3] >= s).map(([code]) => code);
  return {
    whole: !P,
    has: codes => files(codes).every(k => here.has(k) || waits(k)),
    need: codes => all(files(codes)),
    needAll: () => all(files(Object.keys(P?.of || {}))),
    near: points => [...new Set(points.flatMap(([x, y]) => (Number.isFinite(x) && Number.isFinite(y) ? within([x - AROUND, y - AROUND, x + AROUND, y + AROUND]) : [])))],
    within,
    /** `pad`: a place just outside the view may be drawn inside it until its exact point is here. */
    follow(map, {zoom = EXACT_ZOOM} = {}) {
      if (!P) return;
      let soon = 0;
      const look = () => { if (map.isMoving() || map.getZoom() < zoom) return; const b = map.getBounds(), pad = 0.01; all(files(within([b.getWest() - pad, b.getSouth() - pad, b.getEast() + pad, b.getNorth() + pad]))); };
      const later = () => { clearTimeout(soon); soon = setTimeout(look, 200); };
      map.on('moveend', later); map.once('idle', later);
    },
  };
}
