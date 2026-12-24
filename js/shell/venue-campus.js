/**
 * The whole campus of a venue in 3D, for every demo whose rows stand inside a mall.
 *
 * One source and one finder for the family. The source is the site file CityMETER · Shopping Center publishes
 * (data/venue-sites.json: one interior point per building of a checked multi-building site), read once from the sibling
 * folder when a venue is first looked at. The finder is the one of that demo: the buildings are the basemap's own
 * OpenStreetMap buildings (OpenFreeMap z14 tiles), and CityMETER Building V4 only where OpenStreetMap has none, inside
 * the units data/building-units/ names.
 *
 *  - A venue with a checked site shows every building of the site; a venue without one shows the building its own point
 *    stands in. Never by name, never the nearest building further away, never a guess: a point no building holds draws
 *    nothing, and `stateOf` says so.
 *  - A site never draws another venue's building (`near`: the points of other venues round it).
 *  - Heights are the basemap's or the model's: context for the picture, never a measurement. A shop's unit is not drawn.
 *  - A site file that does not load leaves the venue on its own building; nothing else changes.
 *
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {lonLatToTile, tileToLonLat, parseVectorTile} from './mvt.js';
import {createBuildingUnitStore, cmTileUrl, CM_SOURCE_LAYER} from './building-units.js';

/** Where CityMETER · Shopping Center publishes its data, from the page of a sibling demo. */
export const CAMPUS_BASE = '../shoppingcenter/data/';
/** A site point further than this from the venue's own point is left out. */
export const SITE_MAX_M = 600;
/** Below this zoom no building is drawn, so nothing is read. */
export const CAMPUS_MIN_ZOOM = 13.5;

/* ---------- tiles ---------- */

const DEFAULT_CM_HEIGHT_M = 3;
function cmHeight(properties = {}) {
  const h = Number(properties.height_m);
  return Number.isFinite(h) && h > 0 ? h : DEFAULT_CM_HEIGHT_M;
}

/** [west, south, east, north] of a tile. */
export function tileBox(tile) {
  const [w, n] = tileToLonLat(0, 0, tile, 4096), [e, s] = tileToLonLat(4096, 4096, tile, 4096);
  return [w, s, e, n];
}

/** One reader of the CityMETER building tiles: a failed read is forgotten, so the next ask tries again. */
export function createCmTileLoader({fetchImpl = (...a) => fetch(...a), max = 96} = {}) {
  const cache = new Map();
  return function load(request) {
    const key = request.key || `${request.tile.z}/${request.tile.x}/${request.tile.y}|${request.tileUnit?.id}`;
    if (cache.has(key)) return cache.get(key);
    const task = (async () => {
      const url = cmTileUrl(request.tile, request.tileUnit, request.tileType);
      if (!url) throw new Error('no CityMETER tile url');
      const r = await fetchImpl(url);
      if (!r.ok) throw new Error(`CityMETER tile ${key} ${r.status}`);
      const buf = await r.arrayBuffer();
      return buf.byteLength ? parseVectorTile(buf).layers[CM_SOURCE_LAYER] || {extent: 4096, features: []} : {extent: 4096, features: []};
    })();
    cache.set(key, task);
    task.catch(() => cache.delete(key));
    if (cache.size > max) cache.delete(cache.keys().next().value);
    return task;
  };
}

/* ---------- which building stands for which ---------- */

/** OpenMapTiles render_height when a building has no height or levels tag. */
export const OSM_DEFAULT_HEIGHT_M = 5;
export const isDefaultOsmHeight = (height, base = 0) => Number(height) === OSM_DEFAULT_HEIGHT_M && !Number(base);
/** A CityMETER building with this share of its footprint under OSM buildings is a building OSM already draws. */
export const COVER_MIN = 0.3;

export const CM_GAP_M = 20;

export const CM_ARTIFACT_HEIGHT_M = 15;
export const CM_ARTIFACT_AREA_M2 = 300;
export const isNarrowTall = c => Number(c.height) >= CM_ARTIFACT_HEIGHT_M && c.areaM2 < CM_ARTIFACT_AREA_M2;
/** An outline lower than its tallest part by more than this is the podium the parts stand on. */
export const PODIUM_MARGIN_M = 3;
/** A vertex counts as a corner when the outline turns there by more than this (collinear points add no detail). */

/** Corners of a closed ring (any planar frame): vertices where the outline turns by more than CORNER_TURN_DEG. */

export function chooseSource(o, {inside = [], host = null} = {}) {
  const take = inside.length ? inside : host ? [host] : [];
  const c = inside.length ? inside.reduce((a, b) => (b.areaM2 > a.areaM2 ? b : a)) : host;
  const height = c && isDefaultOsmHeight(o.height, o.base) && Number.isFinite(c.height) && c.height > 0 ? c.height : null;
  return {use: 'osm', take, height, rule: take.length ? 'osm-first' : 'osm-only'};
}

/**
 * The podium height of an OSM building mapped in parts, or null. OSM's Simple 3D Buildings scheme gives the outline
 * either the height of the whole building (its tallest part) or its own base mass; only the second is drawn: a real
 * height (not the default) lower than the tallest part by more than PODIUM_MARGIN_M. outline, parts: {height, base}.
 */
export function podiumHeight(outline, parts = []) {
  const h = Number(outline?.height);
  if (!(h > 0) || isDefaultOsmHeight(h, outline.base) || Number(outline.base) > 0 || !parts.length) return null;
  const top = Math.max(...parts.map(p => Number(p.height) || 0));
  return h < top - PODIUM_MARGIN_M ? h : null;
}

/** Up to k × k grid points inside a closed ring (any planar frame), for coverage tests; the ring's own interior first. */
export function ringSamples(ring, k = 5) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of ring) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
  const out = [];
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      const p = [w + ((e - w) * (i + 0.5)) / k, s + ((n - s) * (j + 0.5)) / k];
      if (pointInRing(p, ring)) out.push(p);
    }
  }
  return out;
}

/** Share of `samples` that `covered(point)` says stand in an OSM building (0 without samples). */
export function coveredShare(samples, covered) {
  if (!samples.length) return 0;
  let hit = 0;
  for (const p of samples) if (covered(p)) hit++;
  return hit / samples.length;
}

/* ---------- another venue's building ---------- */

export const GUARD_PIN_M = 3;
export const FOOTPRINT_SHARE = 0.3;
const SAMPLES = 6;
const frame = lat => ({kx: 111320 * Math.cos((lat * Math.PI) / 180), ky: 110574});
function edgeDistanceM(p, ring) {
  const {kx, ky} = frame(p[1]);
  let best = Infinity;
  for (let i = 0; i < ring.length - 1; i++) {
    const ax = (ring[i][0] - p[0]) * kx, ay = (ring[i][1] - p[1]) * ky, bx = (ring[i + 1][0] - p[0]) * kx, by = (ring[i + 1][1] - p[1]) * ky;
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

const inPart = (p, part) => pointInRing(p, part.outer) && !(part.holes || []).some(h => pointInRing(p, h));
const boxesTouch = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/**
 * Why a building found for a site is another venue's ({id, why: 'pin' | 'host'}), or null: another venue's point stands in
 * it (or within GUARD_PIN_M of its edge), or it and another venue's checked footprint cover each other.
 */
export function otherVenueOf(part, ex) {
  if (!ex || !Array.isArray(part?.outer) || part.outer.length < 4) return null;
  const box = bboxOf(part.outer);
  const {kx, ky} = frame((box[1] + box[3]) / 2);
  const padX = (GUARD_PIN_M + 1) / kx, padY = (GUARD_PIN_M + 1) / ky;
  for (const {id, point} of ex.pins || []) {
    if (point[0] < box[0] - padX || point[0] > box[2] + padX || point[1] < box[1] - padY || point[1] > box[3] + padY) continue;
    if (inPart(point, part) || edgeDistanceM(point, part.outer) <= GUARD_PIN_M) return {id, why: 'pin'};
  }
  let samples = null;
  for (const host of ex.hosts || []) {
    if (!boxesTouch(box, host.bbox)) continue;
    samples ||= ringSamples(part.outer, SAMPLES).filter(p => !(part.holes || []).some(h => pointInRing(p, h)));
    if (coveredShare(samples, p => pointInRing(p, host.ring)) >= FOOTPRINT_SHARE
      || coveredShare(ringSamples(host.ring, SAMPLES), p => inPart(p, part)) >= FOOTPRINT_SHARE) return {id: host.ids[0], why: 'host'};
  }
  return null;
}

/* ---------- the building a point stands in ---------- */

export const PIN_TOLERANCE_M = 3;
export const MAX_PART_AREA_M2 = 150000;
export const MIN_PART_AREA_M2 = 12;
export const DRAW_OFFSET_M = 0.8;
export const DRAW_LIFT_M = 0.4;
export const MIN_DISPLAY_HEIGHT_M = 3;
export const PIN_TILE_ZOOM = 14;
const CELL_DEG = 0.0015;
const DEEP_M = 0.6;

const RAD = Math.PI / 180;
// Height annotations keep the indexed part's identity for pin/site deduplication.
const sourcePartOf = new WeakMap();
/** Metres per degree of longitude / latitude at a latitude (local equirectangular frame). */
export const metresPerDegree = lat => ({kx: 111320 * Math.cos(lat * RAD), ky: 110574});

function ringArea(ring, kx, ky) {
  let a = 0;
  for (let i = 0, n = ring.length - 1; i < n; i++) a += ring[i][0] * kx * ring[i + 1][1] * ky - ring[i + 1][0] * kx * ring[i][1] * ky;
  return a / 2;
}

function bboxOf(ring) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of ring) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
  return [w, s, e, n];
}

export function pointInRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Shortest distance in metres from a lon/lat point to a ring's edges. */
export function distanceToRingM(point, ring) {
  const {kx, ky} = metresPerDegree(point[1]);
  let best = Infinity;
  for (let i = 0; i < ring.length - 1; i++) {
    const ax = (ring[i][0] - point[0]) * kx, ay = (ring[i][1] - point[1]) * ky;
    const bx = (ring[i + 1][0] - point[0]) * kx, by = (ring[i + 1][1] - point[1]) * ky;
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

const insidePart = (point, part) => pointInRing(point, part.outer) && !part.holes.some(h => pointInRing(point, h));

/** A point well inside a part (not on its boundary): the pin, the centroid, or a diagonal midpoint. */
export function interiorPoint(part) {
  const r = part.outer, n = r.length - 1;
  let cx = 0, cy = 0;
  for (let i = 0; i < n; i++) { cx += r[i][0]; cy += r[i][1]; }
  const c = [cx / n, cy / n];
  if (insidePart(c, part)) return c;
  for (let k = 2; k < n; k++) {
    const m = [(r[0][0] + r[k][0]) / 2, (r[0][1] + r[k][1]) / 2];
    if (insidePart(m, part)) return m;
  }
  return [r[0][0], r[0][1]];
}

/**
 * Polygon parts of querySourceFeatures output. Keeps z14 pieces only when z14 is loaded (a
 * retained parent tile would duplicate them); the tile comes from tileOf(). Each part: {fid, tile, outer, holes, bbox,
 * areaM2, height, base, hide3d}.
 */
/** Tile of a querySourceFeatures result: MapLibre 5 sets `tile: {z, x, y}`; older builds had _z/_x/_y. */
export const tileOf = f => (f?.tile && Number.isFinite(f.tile.z) ? f.tile : Number.isFinite(f?._z) ? {z: f._z, x: f._x, y: f._y} : null);

export function explodeParts(features, {zoom = PIN_TILE_ZOOM} = {}) {
  const list = Array.isArray(features) ? features : [];
  const hasZoom = list.some(f => tileOf(f)?.z === zoom);
  const parts = [];
  for (const f of list) {
    if (!f || (hasZoom && tileOf(f)?.z !== zoom)) continue;
    let g;
    try { g = f.geometry; } catch { continue; }
    if (!g) continue;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    const p = f.properties || {};
    const height = Number(p.render_height), base = Number(p.render_min_height) || 0;
    const t = tileOf(f);
    const tile = t ? `${t.z}/${t.x}/${t.y}` : '';
    for (const poly of polys) {
      const outer = poly?.[0];
      if (!Array.isArray(outer) || outer.length < 4) continue;
      const bbox = bboxOf(outer);
      const {kx, ky} = metresPerDegree((bbox[1] + bbox[3]) / 2);
      const holes = poly.slice(1).filter(h => Array.isArray(h) && h.length >= 4);
      const areaM2 = Math.abs(ringArea(outer, kx, ky)) - holes.reduce((s, h) => s + Math.abs(ringArea(h, kx, ky)), 0);
      parts.push({fid: f.id ?? null, tile, outer, holes, bbox, areaM2, height: Number.isFinite(height) ? height : null, base, hide3d: p.hide_3d === true});
    }
  }
  return parts;
}

/** Uniform grid over part bounding boxes. */
export function indexParts(parts, cell = CELL_DEG) {
  const grid = new Map();
  parts.forEach((part, i) => {
    const [w, s, e, n] = part.bbox;
    for (let ix = Math.floor(w / cell); ix <= Math.floor(e / cell); ix++) {
      for (let iy = Math.floor(s / cell); iy <= Math.floor(n / cell); iy++) {
        const key = `${ix}:${iy}`;
        const bucket = grid.get(key);
        if (bucket) bucket.push(i); else grid.set(key, [i]);
      }
    }
  });
  return {parts, grid, cell};
}

function candidatesInBox(index, [w, s, e, n]) {
  const out = new Set();
  const {grid, cell} = index;
  for (let ix = Math.floor(w / cell); ix <= Math.floor(e / cell); ix++) {
    for (let iy = Math.floor(s / cell); iy <= Math.floor(n / cell); iy++) for (const i of grid.get(`${ix}:${iy}`) || []) out.add(i);
  }
  return [...out].map(i => index.parts[i]).filter(p => p.bbox[0] <= e && p.bbox[2] >= w && p.bbox[1] <= n && p.bbox[3] >= s);
}

/**
 * True when a vertex or an edge midpoint of one part lies inside the other at least `minM`
 * from its edges: a real overlap (a tile piece and its continuation share a buffer strip),
 * not a shared wall. Midpoints matter: a piece clipped at a tile edge has its clip vertices on
 * the building's own walls, but the middle of the clip edge is inside the building.
 */
export function deepOverlap(a, b, minM = DEEP_M) {
  const probes = ring => ring.slice(0, -1).flatMap((v, i) => [v, [(v[0] + ring[i + 1][0]) / 2, (v[1] + ring[i + 1][1]) / 2]]);
  const test = (from, into) => probes(from.outer).some(v => insidePart(v, into) && distanceToRingM(v, into.outer) >= minM && into.holes.every(h => distanceToRingM(v, h) >= minM));
  return test(a, b) || test(b, a);
}

const sizeOK = p => p.areaM2 >= MIN_PART_AREA_M2 && p.areaM2 <= MAX_PART_AREA_M2;
/** Two tile pieces of one building carry the same height and base (OpenMapTiles render_height / render_min_height). */
const samePieceHeight = (a, b) => (a.height ?? null) === (b.height ?? null) && (a.base || 0) === (b.base || 0);
const BAND_SAMPLES = 10;          // a 10 × 10 grid over the strip two neighbouring tiles share
const PIECE_INSIDE_SHARE = 0.9;   // a continuation lies inside the venue's piece across the shared strip
const tileXY = key => { const [, x, y] = String(key || '').split('/').map(Number); return Number.isFinite(x) && Number.isFinite(y) ? {x, y} : null; };

/**
 * How a piece `q` of a neighbouring tile sits on the venue's piece `m` across the strip both tiles hold (each tile is
 * clipped with a buffer, so a building cut by the tile edge appears in both tiles over that strip). The strip runs
 * across the tile edge: the two pieces' overlap in x for an east/west neighbour, in y for a north/south one, both for
 * a corner. Returns {iou, inside}: the shared share of the strip area either piece covers, and the share of q's strip
 * area inside m. The same building's two pieces coincide there (iou ≈ 1); a tower OpenStreetMap draws over a podium
 * covers only part of it.
 */
export function stripFit(m, q) {
  const a = tileXY(m.tile), b = tileXY(q.tile);
  const across = {x: !a || !b || a.x !== b.x, y: !a || !b || a.y !== b.y};
  const w = across.x ? Math.max(m.bbox[0], q.bbox[0]) : Math.min(m.bbox[0], q.bbox[0]);
  const e = across.x ? Math.min(m.bbox[2], q.bbox[2]) : Math.max(m.bbox[2], q.bbox[2]);
  const s = across.y ? Math.max(m.bbox[1], q.bbox[1]) : Math.min(m.bbox[1], q.bbox[1]);
  const n = across.y ? Math.min(m.bbox[3], q.bbox[3]) : Math.max(m.bbox[3], q.bbox[3]);
  if (!(w < e && s < n)) return {iou: 0, inside: 0};
  let inM = 0, inQ = 0, both = 0;
  for (let i = 0; i < BAND_SAMPLES; i++) {
    for (let j = 0; j < BAND_SAMPLES; j++) {
      const p = [w + ((e - w) * (i + 0.5)) / BAND_SAMPLES, s + ((n - s) * (j + 0.5)) / BAND_SAMPLES];
      const im = insidePart(p, m), iq = insidePart(p, q);
      if (im) inM++;
      if (iq) inQ++;
      if (im && iq) both++;
    }
  }
  const either = inM + inQ - both;
  return {iou: either ? both / either : 0, inside: inQ ? both / inQ : 0};
}

function continuations(m, index, taken) {
  const fits = [];
  for (const q of candidatesInBox(index, m.bbox)) {
    if (taken.has(q) || !q.tile || q.tile === m.tile || q.hide3d || !sizeOK(q) || !samePieceHeight(m, q) || !deepOverlap(m, q)) continue;
    const fit = stripFit(m, q);
    if (fit.inside >= PIECE_INSIDE_SHARE) fits.push({q, iou: fit.iou});
  }
  const kept = [];
  for (const {q} of fits.sort((x, y) => y.iou - x.iou)) if (!kept.some(k => k.tile === q.tile && deepOverlap(k, q))) kept.push(q);
  return kept;
}
/** One podium part per outline piece (the same object for every point of a site, so it is drawn once). */
const podiums = new WeakMap();
function podiumPart(outline, height) {
  let p = podiums.get(outline);
  if (!p || p.height !== height) { p = {...outline, hide3d: false, podium: true, height, base: 0}; podiums.set(outline, p); }
  return p;
}

/**
 * The building parts a pin stands in. Returns {parts, method: 'inside' | 'edge'} or null.
 * index: from indexParts(explodeParts(features)).
 */
export function matchVenue(point, index, {toleranceM = PIN_TOLERANCE_M} = {}) {
  if (!Array.isArray(point) || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) return null;
  const {kx, ky} = metresPerDegree(point[1]);
  const dLon = toleranceM / kx, dLat = toleranceM / ky;
  const near = candidatesInBox(index, [point[0] - dLon, point[1] - dLat, point[0] + dLon, point[1] + dLat]).filter(sizeOK);
  let method = 'inside';
  let containing = near.filter(p => insidePart(point, p));
  if (!containing.length) {
    const edge = near.map(p => ({p, d: distanceToRingM(point, p.outer)})).filter(x => x.d <= toleranceM).sort((a, b) => a.d - b.d);
    if (!edge.length) return null;
    containing = [edge[0].p];
    method = 'edge';
  }
  const outlines = containing.filter(p => p.hide3d).sort((a, b) => a.areaM2 - b.areaM2);
  let members = containing.filter(p => !p.hide3d);
  const viaOutline = outlines.length > 0;
  if (outlines.length) {
    const outline = outlines[0];
    // The outline's pieces in the neighbouring tiles (the same OSM id, overlapping in the tile buffer): the parts of
    // every piece belong to the building.
    const pieces = [outline, ...candidatesInBox(index, outline.bbox).filter(q => q.hide3d && q !== outline && q.fid != null
      && q.fid === outline.fid && q.tile !== outline.tile && deepOverlap(outline, q))];
    const inside = pieces.flatMap(o => candidatesInBox(index, o.bbox).filter(p => !p.hide3d && sizeOK(p) && insidePart(interiorPoint(p), o)));
    members = [...new Set([...members, ...inside])];
    // inside it). Samyan Mitrtown: a 22 m podium and towers of 114 m and 180 m, where OpenMapTiles draws a 5 m slab.
    const h = podiumHeight(outline, members);
    if (h) members = [...pieces.map(o => podiumPart(o, h)), ...members.filter(p => (p.base || 0) > 0 || (p.height ?? 0) > h + 0.5)];
    if (!members.length) members = [outline];
  }
  // The same building continued in a neighbouring tile (tiles are clipped with a buffer): see continuations(). Another
  // over the Parade podium, 5 m against 33 m, and over the podiums of Post 1928 and The Storeys at the same 5 m).
  const all = new Set(members);
  for (const m of members) {
    if (!m.tile || m.podium) continue;
    for (const q of continuations(m, index, all)) all.add(q);
  }
  return {parts: [...all], method, ...(viaOutline ? {viaOutline: true} : {})};
}

/**
 * Parts of one CityMETER Building V4 tile (decoded MVT layer `building-detail`, read for one tile unit). The API sends
 * every building that touches the tile whole, so a part is the whole building (no tile continuation); `seen` keeps
 * one copy of a building two tiles or tile units share. Each part: {fid: null, tile: '', outer, holes, bbox, areaM2,
 * height (height_m, model estimate), base: 0, hide3d: false, source: 'cm'}.
 */
export function cmParts(layer, tile, seen = new Set()) {
  const parts = [];
  if (!layer?.features?.length) return parts;
  const extent = layer.extent || 4096;
  for (const f of layer.features) {
    if (f.type !== 3) continue;
    const height = cmHeight(f.properties);
    let current = null, outerSign = 0;
    for (const raw of f.rings()) {
      const ring = raw.map(([px, py]) => tileToLonLat(px, py, tile, extent));
      if (ring.length < 4) continue;
      const first = ring[0], last = ring[ring.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) ring.push([first[0], first[1]]);
      // A feature's first ring is an outer; rings winding the same way are further outers, the other way its holes
      // (MVT outers are clockwise as drawn, in tile space and on the map alike).
      const bbox = bboxOf(ring);
      const {kx, ky} = metresPerDegree((bbox[1] + bbox[3]) / 2);
      const area = ringArea(ring, kx, ky);
      if (!area) continue;
      if (!outerSign) outerSign = Math.sign(area);
      if (Math.sign(area) === outerSign || !current) {
        const key = `${ring.length}|${ring[0][0].toFixed(7)},${ring[0][1].toFixed(7)}|${ring[1][0].toFixed(7)},${ring[1][1].toFixed(7)}`;
        if (seen.has(key)) { current = {skip: true}; continue; }
        seen.add(key);
        current = {fid: null, tile: '', outer: ring, holes: [], bbox, areaM2: Math.abs(area), height, base: 0, hide3d: false, source: 'cm'};
        parts.push(current);
      } else if (!current.skip) {
        current.holes.push(ring);
        current.areaM2 -= Math.abs(area);
      }
    }
  }
  return parts;
}

/** z14 tiles a point needs from CityMETER: its own, and a neighbour when the point is within `edgeM` of its edge. */
export function pointTiles([lon, lat], {edgeM = PIN_TOLERANCE_M + 2} = {}) {
  const t = lonLatToTile(lon, lat, PIN_TILE_ZOOM);
  const [w, s, e, n] = tileBox(t);
  const {kx, ky} = metresPerDegree(lat);
  const out = [t];
  const dx = (lon - w) * kx < edgeM ? -1 : (e - lon) * kx < edgeM ? 1 : 0;
  const dy = (n - lat) * ky < edgeM ? -1 : (lat - s) * ky < edgeM ? 1 : 0;
  if (dx) out.push({z: t.z, x: t.x + dx, y: t.y});
  if (dy) out.push({z: t.z, x: t.x, y: t.y + dy});
  if (dx && dy) out.push({z: t.z, x: t.x + dx, y: t.y + dy});
  return out;
}

/** CityMETER requests of a point in a zone: one per tile and tile unit of the zone meeting it. */
export function cmRequestsFor(point, zone) {
  const out = [];
  for (const tile of pointTiles(point)) {
    const tb = tileBox(tile);
    for (const tu of zone.tileUnits || []) {
      if (tu.bbox[0] <= tb[2] && tb[0] <= tu.bbox[2] && tu.bbox[1] <= tb[3] && tb[1] <= tu.bbox[3]) {
        out.push({tile, zone, tileUnit: tu, tileType: zone.tileType, key: `${tile.z}/${tile.x}/${tile.y}|${tu.id}`});
      }
    }
  }
  return out;
}

/** Shortest distance in metres between two lon/lat rings (0 when a vertex of one lies inside the other). */
export function ringDistanceM(a, b) {
  let best = Infinity;
  for (const [from, to] of [[a, b], [b, a]]) {
    for (const v of from) {
      if (pointInRing(v, to)) return 0;
      best = Math.min(best, distanceToRingM(v, to));
    }
  }
  return best;
}

export function osmStandingFor(c, osm) {
  const cand = candidatesInBox(osm, c.bbox).filter(o => o.areaM2 >= MIN_PART_AREA_M2);
  if (!cand.length) return null;
  const at = interiorPoint(c);
  const direct = cand.find(o => insidePart(at, o)) || cand.find(o => insidePart(interiorPoint(o), c));
  if (direct) return direct;
  const samples = ringSamples(c.outer);
  if (coveredShare(samples, p => cand.some(o => insidePart(p, o))) < COVER_MIN) return null;
  let best = null, hits = 0;
  for (const o of cand) {
    const n = samples.filter(p => insidePart(p, o)).length;
    if (n > hits) { best = o; hits = n; }
  }
  return best;
}

/** The OSM buildings (and outlines of buildings mapped in parts) within `gapM` of a CityMETER building. */
export function osmNear(c, osm, gapM = CM_GAP_M) {
  const {kx, ky} = metresPerDegree((c.bbox[1] + c.bbox[3]) / 2);
  const dLon = gapM / kx, dLat = gapM / ky, [w, s, e, n] = c.bbox;
  return candidatesInBox(osm, [w - dLon, s - dLat, e + dLon, n + dLat])
    .filter(o => o.areaM2 >= MIN_PART_AREA_M2 && ringDistanceM(c.outer, o.outer) <= gapM);
}

export function cmArtifact(c, osm) {
  const near = osmNear(c, osm);
  return near.length > 0 && (isNarrowTall(c) || near.some(o => o.hide3d));
}

/** An OSM part with the default height (no height or levels tag) takes the CityMETER height of the same building. */
function withCmHeights(match, cm) {
  if (!cm || !match.parts.some(p => isDefaultOsmHeight(p.height, p.base))) return match;
  const parts = match.parts.map(p => {
    if (!isDefaultOsmHeight(p.height, p.base)) return p;
    const inside = candidatesInBox(cm, p.bbox).filter(c => sizeOK(c) && insidePart(interiorPoint(c), p));
    const at = interiorPoint(p);
    const host = inside.length ? null : candidatesInBox(cm, [at[0], at[1], at[0], at[1]]).filter(c => sizeOK(c) && insidePart(at, c)).sort((a, b) => a.areaM2 - b.areaM2)[0] || null;
    const choice = chooseSource({areaM2: p.areaM2, height: p.height, base: p.base}, {inside, host});
    if (!choice.height) return p;
    const annotated = {...p, height: choice.height, heightFrom: 'cm'};
    sourcePartOf.set(annotated, sourcePartOf.get(p) || p);
    return annotated;
  });
  return {...match, parts};
}

export function matchInUnit(point, osm, cm, {main = true, ...options} = {}) {
  const fromOsm = matchVenue(point, osm, options);
  if (fromOsm?.viaOutline) return {...fromOsm, rule: 'osm-parts'};
  if (fromOsm?.method === 'inside') return withCmHeights({...fromOsm, rule: 'osm-first'}, cm);
  const fromCm = matchVenue(point, cm, options);
  if (fromCm) {
    const c = fromCm.parts.filter(p => insidePart(point, p)).sort((a, b) => b.areaM2 - a.areaM2)[0] || fromCm.parts[0];
    const same = osmStandingFor(c, osm);
    const viaSame = same ? matchVenue(interiorPoint(same), osm, options) : null;
    if (viaSame) return withCmHeights({...viaSame, method: fromCm.method, rule: viaSame.viaOutline ? 'osm-parts' : 'osm-first'}, cm);
    if (!main && cmArtifact(c, osm)) return fromOsm ? withCmHeights({...fromOsm, rule: 'osm-first'}, cm) : null;
    return {...fromCm, source: 'cm', rule: 'cm-fallback'};
  }
  return fromOsm ? withCmHeights({...fromOsm, rule: 'osm-first'}, cm) : null;
}

/* ---------- display shapes ---------- */

function segmentIntersection(p1, p2, p3, p4) {
  const d = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0]);
  if (Math.abs(d) < 1e-12) return null;
  const t = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / d;
  return [p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])];
}

/**
 * Grow a closed lon/lat ring by d metres away from its own interior (negative d shrinks it).
 * Mitred corners, bevelled beyond 2.5·d so a spike never shoots out.
 */
export function growRingM(ring, d) {
  const pts = ring.slice(0, -1), n = pts.length;
  if (n < 3 || !d) return ring.map(p => [p[0], p[1]]);
  const lat0 = pts[0][1], lon0 = pts[0][0];
  const {kx, ky} = metresPerDegree(lat0);
  const xy = pts.map(([x, y]) => [(x - lon0) * kx, (y - lat0) * ky]);
  let area = 0;
  for (let i = 0; i < n; i++) { const a = xy[i], b = xy[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const s = area > 0 ? 1 : -1; // counter-clockwise (y up): interior on the left, outward on the right
  const normals = [];
  for (let i = 0; i < n; i++) {
    const a = xy[i], b = xy[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    normals.push([(s * dy) / len, (-s * dx) / len]);
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = xy[(i + n - 1) % n], p = xy[i], next = xy[(i + 1) % n];
    const nPrev = normals[(i + n - 1) % n], nNext = normals[i];
    const a1 = [prev[0] + nPrev[0] * d, prev[1] + nPrev[1] * d], a2 = [p[0] + nPrev[0] * d, p[1] + nPrev[1] * d];
    const b1 = [p[0] + nNext[0] * d, p[1] + nNext[1] * d], b2 = [next[0] + nNext[0] * d, next[1] + nNext[1] * d];
    const x = segmentIntersection(a1, a2, b1, b2);
    if (x && Math.hypot(x[0] - p[0], x[1] - p[1]) <= 2.5 * Math.abs(d)) out.push(x);
    else { out.push(a2); out.push(b1); }
  }
  const lonlat = out.map(([x, y]) => [lon0 + x / kx, lat0 + y / ky]);
  lonlat.push([lonlat[0][0], lonlat[0][1]]);
  return lonlat;
}

/**
 * GeoJSON features for one venue's matched parts, in the property shape buildings.js draws
 * (render_as extrusion, display_height_m / display_base_m) plus the pin semantics.
 */
export const PIN_SOURCES = Object.freeze({
  osm: {role: 'pin_building_basemap', heightStatus: 'basemap_render_height', source: 'OpenMapTiles building (OpenFreeMap) © OpenStreetMap contributors'},
  cm: {role: 'pin_building_citymeter', heightStatus: 'citymeter_model_estimate', source: 'CityMETER Building V4'},
  osmCmHeight: {role: 'pin_building_basemap', heightStatus: 'citymeter_model_estimate', source: 'OpenMapTiles building (OpenFreeMap) © OpenStreetMap contributors · height: CityMETER Building V4'},
});
export function pinFeatures(venueId, match) {
  if (!match?.parts?.length) return [];
  return match.parts.map((part, i) => {
    const kind = PIN_SOURCES[part.source === 'cm' ? 'cm' : part.heightFrom === 'cm' ? 'osmCmHeight' : 'osm'];
    const height = Number.isFinite(part.height) && part.height > 0 ? part.height : null;
    const base = Math.max(0, part.base || 0);
    const top = Math.max(base + MIN_DISPLAY_HEIGHT_M, height ?? MIN_DISPLAY_HEIGHT_M);
    return {
      type: 'Feature',
      // Exact rings: js/buildings.js draws them rounded and offset outward (at least DRAW_OFFSET_M).
      geometry: {type: 'Polygon', coordinates: [part.outer.map(p => [p[0], p[1]]), ...part.holes.map(h => h.map(p => [p[0], p[1]]))]},
      properties: {
        host_id: `pin:${venueId}:${i}`, venue_ids: [venueId], selected_venue_ids: [venueId],
        geometry_role: kind.role, render_as: 'extrusion', match_method: part.site ? 'site' : match.method,
        // The point (0 = the pin, k = the k-th site point) whose building this part belongs to: the panel counts these.
        site_point: Number.isInteger(part.point) ? part.point : 0,
        ...(part.podium ? {podium: true} : {}),
        height_status: kind.heightStatus, height_m: height, base_m: base,
        display_height_m: top + DRAW_LIFT_M, display_base_m: base,
        source: kind.source,
      },
      // Exact source rings, for the massing tiers to recognise the same building.
      _ring: part.outer,
    };
  });
}

/* ---------- live installer ---------- */

export function installPinBuildings(map, {sourceId = 'openmaptiles', minZoom = PIN_TILE_ZOOM, onChange = null, limit = 3000, cm = null} = {}) {
  let rows = [], enabled = true, disposed = false, timer = 0, signature = '';
  const cache = new Map(); // venueId → match | null (every point decided)
  const partial = new Map(); // venueId → match | null: the pin decided, a site point still waits for its tile
  const cmTiles = new Map(); // request key → parts[] (loaded) | null (failed) ; pending keys are in `loading`
  const loading = new Set();

  function emit() {
    const byVenue = new Map();
    const features = [];
    let fromCm = 0;
    for (const r of rows) {
      if (!cache.has(r.id) && !partial.has(r.id)) continue;
      const match = cache.has(r.id) ? cache.get(r.id) : partial.get(r.id);
      byVenue.set(r.id, match ? match.method : null);
      if (match) {
        features.push(...pinFeatures(r.id, match));
        if (match.parts.some(p => p.source === 'cm' || p.heightFrom === 'cm')) fromCm++;
      }
    }
    // A partial venue (site points still waiting for a tile) counts its parts too, so a site that grows is drawn as it
    // grows; before 0.1.13 only final results were counted and a partial site stayed at its first snapshot.
    const next = [...byVenue].map(([id, m]) => `${id}:${m || '-'}:${(cache.has(id) ? cache.get(id) : partial.get(id))?.parts?.length || 0}${cache.has(id) ? '' : '~'}`).join('|');
    if (next === signature) return;
    signature = next;
    if (typeof onChange === 'function') { try { onChange({byVenue, features, cm: fromCm}); } catch (e) { console.warn('Pin buildings', e); } }
  }

  /** CityMETER parts of a point in a zone: null while a tile is still loading (it is requested). */
  function cmIndexFor(point, zone) {
    const requests = cmRequestsFor(point, zone);
    let waiting = false;
    const parts = [], seen = new Set();
    for (const q of requests) {
      if (cmTiles.has(q.key)) {
        const layerParts = cmTiles.get(q.key);
        if (layerParts) for (const p of layerParts) {
          const key = `${p.outer.length}|${p.outer[0][0].toFixed(7)},${p.outer[0][1].toFixed(7)}`;
          if (!seen.has(key)) { seen.add(key); parts.push(p); }
        }
        continue;
      }
      waiting = true;
      if (loading.has(q.key) || typeof cm?.load !== 'function') continue;
      loading.add(q.key);
      Promise.resolve(cm.load(q))
        .then(layer => { cmTiles.set(q.key, cmParts(layer, q.tile)); })
        .catch(() => { cmTiles.set(q.key, null); })
        .finally(() => { loading.delete(q.key); while (cmTiles.size > 160) cmTiles.delete(cmTiles.keys().next().value); if (!disposed) schedule(); });
    }
    return waiting ? null : indexParts(parts);
  }

  function recompute() {
    if (disposed || !enabled || !map.getSource(sourceId)) return;
    if (map.getZoom() < minZoom) { emit(); return; }
    const bounds = map.getBounds();
    const visible = rows.filter(r => !cache.has(r.id) && bounds.contains([r.lon, r.lat]));
    for (const id of [...partial.keys()]) if (!rows.some(r => r.id === id)) partial.delete(id);
    if (!visible.length) { emit(); return; }
    let features;
    try { features = map.querySourceFeatures(sourceId, {sourceLayer: 'building'}); } catch { return; }
    const parts = explodeParts(features, {zoom: PIN_TILE_ZOOM});
    const index = indexParts(parts);
    const read = new Set(parts.map(p => p.tile));
    for (const r of visible) {
      // A venue in a province whose CityMETER units are not known yet waits for them (one small file).
      if (cm && typeof cm.settled === 'function' && !cm.settled(r.province)) continue;
      const points = [[r.lon, r.lat], ...(Array.isArray(r.points) ? r.points.filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) : [])];
      let pending = false, pinPending = false, method = null;
      const all = [], taken = new Set();
      points.forEach((point, k) => {
        const zone = cm && typeof cm.zoneAt === 'function' ? cm.zoneAt(point) : null;
        let match;
        if (zone) {
          const cmIndex = cmIndexFor(point, zone);
          if (!cmIndex) { pending = true; if (k === 0) pinPending = true; return; }
          match = matchInUnit(point, index, cmIndex, {main: k === 0});
        } else match = matchVenue(point, index);
        const t = lonLatToTile(point[0], point[1], PIN_TILE_ZOOM);
        // "No building here" is only known when the point's own z14 tile was read; a distant part of a pitched view
        // may still be drawn from a coarser tile.
        if (!match && !read.has(`${t.z}/${t.x}/${t.y}`)) { pending = true; if (k === 0) pinPending = true; return; }
        if (!match) return;
        if (k === 0) method = match.method;
        for (const part of match.parts) {
          const sourcePart = sourcePartOf.get(part) || part;
          if (taken.has(sourcePart)) continue;
          if (k > 0 && r.exclude && otherVenueOf(part, r.exclude)) continue;
          taken.add(sourcePart);
          all.push(k === 0 ? {...part, point: 0} : {...part, site: true, point: k});
        }
      });
      const result = all.length ? {parts: all, method: method || 'site', sitePoints: points.length - 1} : null;
      // The pin's own building shows as soon as it is known; site points in tiles not read yet join it later.
      if (pending) { if (!pinPending) partial.set(r.id, result); continue; }
      partial.delete(r.id);
      cache.set(r.id, result);
    }
    while (cache.size > limit) cache.delete(cache.keys().next().value);
    emit();
  }
  const schedule = () => { clearTimeout(timer); timer = setTimeout(recompute, 160); };
  const onIdle = () => schedule();
  map.on('idle', onIdle);

  function update(next = {}) {
    if ('rows' in next) rows = (next.rows || []).filter(r => r && Number.isFinite(r.lon) && Number.isFinite(r.lat));
    if ('enabled' in next) enabled = Boolean(next.enabled);
    emit();
    schedule();
  }
  /** Forget the matches of venues whose province's units just arrived (they may now stand in a CityMETER unit). */
  function invalidate(predicate = () => true) {
    for (const r of rows) if ((cache.has(r.id) || partial.has(r.id)) && predicate(r)) { cache.delete(r.id); partial.delete(r.id); }
    schedule();
  }
  function dispose() {
    disposed = true;
    clearTimeout(timer);
    map.off('idle', onIdle);
  }
  /** 'inside' | 'edge' | 'site' when matched, null when the pin's tile was read and no building is there, undefined when not read yet. */
  const stateOf = id => (cache.has(id) ? (cache.get(id)?.method || null) : partial.has(id) ? (partial.get(id)?.method || null) : undefined);
  return {update, dispose, recompute, invalidate, stateOf, get size() { return cache.size; }};
}

/* ---------- the campus ---------- */

const metresBetween = (a, b) => { const {kx, ky} = metresPerDegree((a[1] + b[1]) / 2); return Math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * ky); };
const isPoint = p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);

/** The site file as Map(venue id → {points, near, n, source, url, checkedOn}); a broken entry is left out. */
export function sitesFrom(doc) {
  const out = new Map();
  for (const [id, site] of Object.entries(doc?.sites || {})) {
    const points = (Array.isArray(site?.points) ? site.points : []).filter(isPoint);
    if (points.length) out.set(id, {points, near: (Array.isArray(site.near) ? site.near : []).filter(isPoint), n: Number(site.n) || points.length,
      source: String(site.source || ''), url: site.url || '', checkedOn: site.checkedOn || ''});
  }
  return out;
}

/**
 * The site a building belongs to, by the checked site points standing in it: for a page whose rows name no mall. Two sites
 * in one building: the one with more points in it, then the smaller id. '' when no site point stands there: never the
 * nearest site, never a name.
 */
export function siteInRing(ring, sites) {
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  for (const [x, y] of ring || []) { west = Math.min(west, x); east = Math.max(east, x); south = Math.min(south, y); north = Math.max(north, y); }
  let best = '', most = 0;
  for (const [id, site] of sites || []) {
    let n = 0;
    for (const p of site.points) if (p[0] >= west && p[0] <= east && p[1] >= south && p[1] <= north && pointInRing(p, ring)) n++;
    if (n > most || (n && n === most && id < best)) { best = id; most = n; }
  }
  return best;
}

/**
 * A venue as the finder reads it: its point, province, site points (within SITE_MAX_M of a venue's own point; all of them
 * for a shop placed by its building) and what the site must not draw (`near`: the points of other venues round it, as the
 * site file states them). venue: {id, siteId?, locate?, lon, lat, province?}.
 */
export function campusRow(venue, site) {
  const at = [venue.lon, venue.lat];
  const points = (site?.points || []).filter(p => venue.locate || metresBetween(p, at) <= SITE_MAX_M);
  const near = site?.near || [];
  return {id: venue.id, lon: venue.lon, lat: venue.lat, province: venue.province || '', ...(points.length ? {points} : {}),
    ...(points.length && near.length ? {exclude: {pins: near.map((point, i) => ({id: `near:${i}`, point})), hosts: []}} : {})};
}

/** The core of a found building (`_ring`) is this much smaller than its outline: a neighbour that only shares a wall is not it. */
export const CORE_INSET_M = 0.6;
/**
 * The found parts of a venue as map features: drawn a little larger and higher than the basemap's own copy; `_ring` is the
 * core the page's grey context layers leave out. `match_method` 'site': a building of the site, not the one the venue's own
 * point stands in. `mall`: the id the page knows the mall by; `site`: the checked site's id, '' without one.
 */
export function campusFeatures(venue, found, mall = venue.id, site = '') {
  return found.map((f, i) => {
    const {_ring, ...plain} = f;
    return {...plain, id: `campus:${venue.id}:${i}`,
      geometry: {type: 'Polygon', coordinates: [growRingM(f.geometry.coordinates[0], DRAW_OFFSET_M), ...f.geometry.coordinates.slice(1)]},
      properties: {...f.properties, host_id: `campus:${venue.id}:${f.properties.site_point}`, geometry_role: 'venue_campus_building',
        venue_ids: [venue.id], mall_ids: mall ? [mall] : [], site_id: site, venue_names: [venue.label || ''], outlet_ids: venue.rowIds || []},
      _ring: growRingM(_ring || f.geometry.coordinates[0], -CORE_INSET_M)};
  });
}

/**
 * Draws nothing itself: it finds the buildings and hands them over.
 *   const campus = installVenueCampus(map, {fetchJSON, onChange});
 *   campus.update({venues: [{id, siteId, label, lon, lat, province, rowIds}]});
 * `venues`: every venue of the rows on view (id = the page's own venue id; siteId = its id in the site file, when it differs).
 * A page whose rows name no mall gives each row's own point with `locate: true`: once the building the point stands in is
 * known, the site with a checked point in that building is the row's site; rows of one site share its buildings. `rings`:
 * outlines the page already knows the row to be in (a mall's published footprint), asked first.
 * Nothing is read before a venue is on screen from CAMPUS_MIN_ZOOM.
 * `onChange({features, byVenue})` fires when the found set changes. `stateOf(id)`: undefined while the tiles are not read,
 * else {buildings, site, siteId, fromSite, checkedOn, url} (`site`: buildings the checked site holds, 0 without one).
 */
export function installVenueCampus(map, {fetchJSON, base = CAMPUS_BASE, sourceId = 'openmaptiles', onChange = null, onError = () => {}} = {}) {
  let venues = [], sites = null, sitesTask = null, disposed = false, features = [], byVenue = new Map(), pushed = null, said = '';
  let groups = new Map();        // venue the finder looks for → itself with the rows of every venue it stands for
  const leadOf = new Map();      // venue id → the venue of its group
  const placed = new Map();      // venue id (`locate`) → site id, '' when its building holds no site point
  const kept = new Map();        // venue id → its last found parts, shown while a wider search of it runs
  const load = createCmTileLoader();
  const units = createBuildingUnitStore({base: `${base}building-units/`, fetchJSON, onLoad: () => finder.invalidate(), onError: () => finder.recompute()});
  const siteIdOf = v => (v.locate ? placed.get(v.id) || '' : v.siteId || v.id);
  const siteOf = v => sites?.get(siteIdOf(v)) || null;
  const finder = installPinBuildings(map, {
    sourceId, cm: {settled: code => units.settled(code), zoneAt: point => units.zoneAt(point), load},
    onChange: result => {
      const found = new Map();
      for (const f of result.features) { const id = f.properties.venue_ids[0]; if (!found.has(id)) found.set(id, []); found.get(id).push(f); }
      const wider = new Set();
      for (const v of groups.values()) {
        if (found.has(v.id)) kept.set(v.id, found.get(v.id));
        else if (finder.stateOf(v.id) !== undefined) kept.delete(v.id);
        if (!v.locate || placed.has(v.id) || !found.has(v.id)) continue;
        const own = found.get(v.id).find(f => f.properties.site_point === 0);
        placed.set(v.id, own ? siteInRing(own._ring, sites) : '');
        if (placed.get(v.id)) wider.add(v.id);
      }
      // A shop's own building is known now, so its site is too: look again, for the whole site, after this answer is shown.
      if (wider.size) queueMicrotask(() => { if (!disposed) { finder.invalidate(r => wider.has(r.id)); hand(); } });
      publish();
    },
  });
  /** Hand the page what is known now, when it differs from what it has: other buildings, or other rows in the same ones. */
  function publish() {
    const shown = [...groups.values()].filter(v => kept.has(v.id));
    const next = shown.map(v => `${v.id}:${kept.get(v.id).length}:${v.locate ? siteIdOf(v) : ''}:${(v.rowIds || []).join()}`).join('|');
    if (next === said) return;
    said = next;
    features = shown.flatMap(v => campusFeatures(v, kept.get(v.id), v.locate ? siteIdOf(v) : v.id, siteOf(v) ? siteIdOf(v) : ''));
    byVenue = new Map(shown.map(v => [v.id, new Set(kept.get(v.id).map(f => f.properties.site_point)).size]));
    if (typeof onChange === 'function') onChange({features, byVenue});
  }
  /** The venues the finder looks for: one each, and one for all the shops placed in the same site. */
  function group() {
    const first = new Map();
    groups = new Map(); leadOf.clear();
    for (const v of venues) {
      const site = v.locate ? siteIdOf(v) : '', lead = site ? first.get(site) : null;
      if (lead) { groups.get(lead).rowIds.push(...(v.rowIds || [])); leadOf.set(v.id, lead); continue; }
      if (site) first.set(site, v.id);
      groups.set(v.id, {...v, rowIds: [...(v.rowIds || [])]});
      leadOf.set(v.id, v.id);
    }
    for (const id of [...kept.keys()]) if (!groups.has(id)) kept.delete(id);
  }
  function hand() {
    for (const v of venues) if (v.locate && v.rings?.length && !placed.has(v.id)) { const id = v.rings.map(r => siteInRing(r, sites)).find(Boolean); if (id) placed.set(v.id, id); }
    group(); finder.update({rows: [...groups.values()].map(v => campusRow(v, siteOf(v))), enabled: true}); publish();
  }
  /** The venues on screen, from the zoom buildings are drawn at. */
  function onScreen() {
    if (!venues.length || map.getZoom() < CAMPUS_MIN_ZOOM) return [];
    const bounds = map.getBounds();
    return venues.filter(v => bounds.contains([v.lon, v.lat]));
  }
  /** The site file, once; a page that cannot read it goes on with the venues' own buildings. */
  function readSites() {
    sitesTask ||= Promise.resolve().then(() => fetchJSON(`${base}venue-sites.json`))
      .then(doc => { sites = sitesFrom(doc); }).catch(e => { sites = new Map(); onError(e); })
      .then(() => { if (!disposed) check(); });
  }
  /** Read what the venues on screen need (site file, the building units of their provinces) and hand them to the finder. */
  function check() {
    if (disposed) return;
    const seen = onScreen();
    if (seen.length && !sites) { readSites(); return; }
    if (seen.length) units.ensureMany(seen.map(v => v.province).filter(Boolean));
    if (!sites || pushed === venues) return;
    pushed = venues;
    hand();
  }
  const same = (a, b) => a.length === b.length && a.every((v, i) => v.id === b[i].id && v.lon === b[i].lon && v.lat === b[i].lat && (v.rowIds || []).join() === (b[i].rowIds || []).join());
  function update(next = {}) {
    if (disposed) return;
    if ('venues' in next) {
      const list = (next.venues || []).filter(v => v && v.id && Number.isFinite(v.lon) && Number.isFinite(v.lat));
      if (same(list, venues)) return;
      venues = list;
    }
    check();
  }
  /** What is known of a venue's buildings: undefined while its tiles are not read. */
  function stateOf(id) {
    const v = venues.find(x => x.id === id), lead = leadOf.get(id), known = lead ? finder.stateOf(lead) : undefined;
    if (!v || known === undefined) return undefined;
    const site = siteOf(v);
    return {buildings: byVenue.get(lead) || 0, site: site?.n || 0, siteId: site ? siteIdOf(v) : '', fromSite: Boolean(site), checkedOn: site?.checkedOn || '', url: site?.url || ''};
  }
  map.on('moveend', check);
  function dispose() { disposed = true; map.off('moveend', check); finder.dispose(); features = []; }
  return {update, stateOf, dispose, recompute: () => finder.recompute(), features: () => features.slice(), siteFor: id => sites?.get(id) || null};
}

/* ---------- the campus of the open place, for a page without a layer of mall buildings ---------- */

export const CAMPUS_LAYER = 'venue-campus';
/** Two levels above any building camera: MapLibre 5.6.2 throws below that under a pitched camera (geojson-vt allows 24). */
const GEOJSON_MAXZOOM = 24;
/**
 * Finder and layer in one: the checked site of the place being looked at, in the data colour, true ground and roof heights.
 *   const campus = installSiteCampus(map, {fetchJSON, beforeId, colors: () => ({fill}), onChange});
 *   campus.update({places: [{id, siteId?, rings?, lon, lat, province, rowIds, label}], hosts: [ring, …]});
 * `places`: the open shop, or the rows of the open mall ([] closes it); without a `siteId` a place is placed by the building
 * it stands in. `hosts`: the published footprints the page draws for it: they stay, and only the other buildings of the
 * site join them. A place in no checked site draws nothing here: the page shows its own building as before.
 * `features()`: what is drawn, for the page's x-ray and camera; `rings()`: the cores its grey layers leave out.
 */
export function installSiteCampus(map, {fetchJSON, base = CAMPUS_BASE, beforeId = undefined, colors = () => ({}), onChange = null, onError = () => {}} = {}) {
  let hosts = [], drawn = [], found = [], disposed = false, busy = false;
  const empty = {type: 'FeatureCollection', features: []};
  map.addSource(CAMPUS_LAYER, {type: 'geojson', data: empty, maxzoom: GEOJSON_MAXZOOM});
  map.addLayer({id: CAMPUS_LAYER, type: 'fill-extrusion', source: CAMPUS_LAYER, minzoom: CAMPUS_MIN_ZOOM, paint: {'fill-extrusion-color': colors().fill || '#347DA8',
    'fill-extrusion-base': ['get', 'display_base_m'], 'fill-extrusion-height': ['get', 'display_height_m'], 'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': true}}, beforeId && map.getLayer(beforeId) ? beforeId : undefined);
  const finder = installVenueCampus(map, {fetchJSON, base, onError, onChange: ({features}) => { found = features; draw(); }});
  const inHosts = f => hosts.some(ring => pointInRing(interiorPoint({outer: f._ring, holes: []}), ring));
  /** Redraw; the page hears of it unless it is the one asking (update), when it reads features() next. */
  function draw() {
    if (disposed) return;
    const next = found.filter(f => f.properties.site_id && !(hosts.length && (f.properties.match_method !== 'site' || inHosts(f))));
    if (next.length === drawn.length && next.every((f, i) => f === drawn[i])) return;
    drawn = next;
    map.getSource(CAMPUS_LAYER)?.setData({type: 'FeatureCollection', features: drawn.map(({_ring, ...f}) => f)});
    if (!busy && typeof onChange === 'function') onChange({features: drawn});
  }
  function update(next = {}) {
    if (disposed) return;
    if ('hosts' in next) hosts = (next.hosts || []).filter(r => Array.isArray(r) && r.length >= 4);
    const fill = colors().fill;
    if (fill && map.getLayer(CAMPUS_LAYER)) map.setPaintProperty(CAMPUS_LAYER, 'fill-extrusion-color', fill);
    busy = true;
    try {
      if ('places' in next) finder.update({venues: (next.places || []).map(p => (p.siteId ? p : {...p, locate: true}))});
      draw();
    } finally { busy = false; }
  }
  function dispose() {
    disposed = true; finder.dispose(); drawn = []; found = [];
    try { if (map.getLayer(CAMPUS_LAYER)) map.removeLayer(CAMPUS_LAYER); if (map.getSource(CAMPUS_LAYER)) map.removeSource(CAMPUS_LAYER); } catch { /* the style is already gone */ }
  }
  return {update, dispose, features: () => drawn.slice(), rings: () => drawn.map(f => f._ring), stateOf: id => finder.stateOf(id)};
}
