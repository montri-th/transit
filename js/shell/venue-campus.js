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
 * Any other place (0.8.0, `installPlaceBuildings`): a page whose rows stand on their own point ties each open pin to its
 * building with one rule for the whole family: the building points the data gives, else the checked site, else the building
 * the point stands in, else the nearest footprint within reach. The nearest one is a likely building, never a confirmed
 * one: it carries its distance, a sign on the ground and its own words (`buildingWords`).
 *
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {lonLatToTile, tileToLonLat, parseVectorTile, tilesForBBox} from './mvt.js';
import {createBuildingUnitStore, cmTileUrl, askWithin, CM_SOURCE_LAYER, CM_WAIT_MS} from './building-units.js';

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
      const r = await fetchImpl(url, askWithin());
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

/** CityMETER requests of a point in a zone: one per tile and tile unit of the zone meeting it. `edgeM`: how far round the point (0.8.0). */
export function cmRequestsFor(point, zone, {edgeM} = {}) {
  const out = [];
  for (const tile of pointTiles(point, {edgeM})) {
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
  plan: {role: 'pin_building_site_plan', heightStatus: 'floors_of_the_site_plan', source: 'The site plan the project publishes'},
  osmCmHeight: {role: 'pin_building_basemap', heightStatus: 'citymeter_model_estimate', source: 'OpenMapTiles building (OpenFreeMap) © OpenStreetMap contributors · height: CityMETER Building V4'},
});
export function pinFeatures(venueId, match) {
  if (!match?.parts?.length) return [];
  return match.parts.map((part, i) => {
    const kind = PIN_SOURCES[part.source === 'plan' ? 'plan' : part.source === 'cm' ? 'cm' : part.heightFrom === 'cm' ? 'osmCmHeight' : 'osm'];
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
        height_status: part.heightFrom === 'default' ? 'map_default_height' : part.heightFrom === 'limited' ? 'model_height_limited' : kind.heightStatus, height_m: height, base_m: base,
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

/* ---------- the building of any place: its own points, a checked site, its point, or the nearest footprint (0.8.0) ---------- */

export const PLACE_LAYER = 'place-buildings';
/** The sign on the ground round a building that is only the nearest one (dashed) or that the data lists (solid). */
export const PLACE_GROUND_LAYER = 'place-buildings-ground';
/** How far from a point that stands in no building its building may be, unless the page or the place says otherwise. */
export const PLACE_REACH_M = 25;
const GROUND_GROW_M = 2.4, DASH_M = 4, GAP_M = 3, ANCHOR_INSET_M = 4;
const TILES_KEPT = 8, CM_TILES_KEPT = 64;

const tileKey = t => `${t.z}/${t.x}/${t.y}`;
const ringsOfPart = part => [part.outer, ...(part.holes || [])];
/** Metres from a point to the walls of a part (its courtyards count); 0 when it stands in it. */
const distanceToPartM = (point, part) => (insidePart(point, part) ? 0 : Math.min(...ringsOfPart(part).map(r => distanceToRingM(point, r))));
/**
 * Buildings no map holds yet, given by the page: `shapes` [{ring: closed [lon, lat] ring, heightM, baseM?, point?}, …] as parts:
 * one building each, or several of one building under one `point` (a tower on a wider base). For a building read from the site
 * plan its project publishes; a shape without a ring or a height is left out.
 */
export function shapeParts(shapes = []) {
  return (Array.isArray(shapes) ? shapes : []).flatMap((s, i) => {
    if (!Array.isArray(s?.ring) || s.ring.length < 4 || !s.ring.every(isPoint) || !(s.heightM > 0)) return [];
    const outer = s.ring.map(p => [p[0], p[1]]), bbox = bboxOf(outer), {kx, ky} = metresPerDegree((bbox[1] + bbox[3]) / 2);
    return [{fid: null, tile: 'plan', outer, holes: [], bbox, areaM2: Math.abs(ringArea(outer, kx, ky)), height: s.heightM, base: s.baseM || 0, hide3d: false, source: 'plan', site: true, point: Number.isInteger(s.point) ? s.point : i}];
  });
}
/** One name per drawn footprint, so two places in one building draw it once. */
const partKey = p => `${p.source === 'cm' ? 'cm' : p.tile}|${p.fid ?? ''}|${p.outer.length}|${p.outer[0].map(v => v.toFixed(7))}|${p.outer[1].map(v => v.toFixed(7))}|${p.podium ? 'podium' : ''}${p.base || 0}`;

/**
 * What a page may not take for the building of a place, in the shape `otherVenueOf` reads: a list of points
 * ([lon, lat] or {id, lon, lat} or {id, point}), or {pins, hosts} as it is.
 */
export function exclusionsFrom(value) {
  if (!value) return null;
  if (!Array.isArray(value)) return value.pins || value.hosts ? value : null;
  const pins = value.map((v, i) => (isPoint(v) ? {id: String(i), point: v} : isPoint(v?.point) ? v : {id: v?.id ?? String(i), point: [v?.lon, v?.lat]})).filter(v => isPoint(v.point));
  return pins.length ? {pins, hosts: []} : null;
}

/**
 * The building nearest to a point that stands in none: {parts, method: 'near', distanceM} or null when no wall is within
 * `reachM`. `osm`, `cm`: indexed parts (`indexParts`); `cm` only inside a CityMETER unit, and from it only the buildings
 * OpenStreetMap does not draw and no modelling artefact, as `matchInUnit` reads a unit. Footprints under
 * MIN_PART_AREA_M2 are no building, and one that holds another place (`exclude`) is that place's.
 */
export function nearestFootprint(point, osm, cm = null, {reachM = PLACE_REACH_M, exclude = null} = {}) {
  if (!(reachM > 0) || !isPoint(point)) return null;
  const {kx, ky} = metresPerDegree(point[1]), dx = reachM / kx, dy = reachM / ky;
  const box = [point[0] - dx, point[1] - dy, point[0] + dx, point[1] + dy];
  const near = [osm, cm].flatMap(index => (index ? candidatesInBox(index, box) : [])).filter(sizeOK)
    .map(part => ({part, d: distanceToPartM(point, part)})).filter(x => x.d <= reachM)
    .sort((a, b) => a.d - b.d || Number(a.part.source === 'cm') - Number(b.part.source === 'cm') || b.part.areaM2 - a.part.areaM2);
  for (const {part, d} of near) {
    const isCm = part.source === 'cm';
    if (isCm && (osmStandingFor(part, osm) || cmArtifact(part, osm))) continue;
    // The whole building the footprint belongs to (its parts, its piece in the next tile), read as for a point standing in it.
    let whole = isCm ? {parts: [part], source: 'cm', rule: 'cm-fallback'} : cm ? matchInUnit(interiorPoint(part), osm, cm) : matchVenue(interiorPoint(part), osm);
    if (!isCm && !whole?.viaOutline && !whole?.parts.some(p => (sourcePartOf.get(p) || p) === part)) whole = {parts: [part]};
    if (exclude && whole.parts.some(p => otherVenueOf(p, exclude))) continue;
    return {...whole, method: 'near', distanceM: d};
  }
  return null;
}

/** Ground area of the parts of one building, m²: parts that overlap (a tower on its podium, two tile pieces) count once. */
export function groundArea(parts, k = 48) {
  if (parts.length === 1) return parts[0].areaM2;
  const boxes = parts.map(p => p.bbox), w = Math.min(...boxes.map(b => b[0])), s = Math.min(...boxes.map(b => b[1])), e = Math.max(...boxes.map(b => b[2])), n = Math.max(...boxes.map(b => b[3]));
  const {kx, ky} = metresPerDegree((s + n) / 2);
  let hit = 0;
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const p = [w + ((e - w) * (i + 0.5)) / k, s + ((n - s) * (j + 0.5)) / k]; if (parts.some(part => insidePart(p, part))) hit++; }
  return (hit / (k * k)) * (e - w) * kx * (n - s) * ky;
}

/**
 * A point of a footprint for the marker: the place's own point when it stands in it, else the point ANCHOR_INSET_M behind
 * the wall that is nearest to it, so on a long row the marker stays in front of the place.
 */
export function anchorIn(part, point = null) {
  const depth = p => (insidePart(p, part) ? Math.min(...ringsOfPart(part).map(r => distanceToRingM(p, r))) : -1);
  if (isPoint(point) && depth(point) >= 0.5) return [point[0], point[1]];
  const inner = [interiorPoint(part), ...ringSamples(part.outer, 17)].map(p => ({p, depth: depth(p)})).filter(x => x.depth > 0);
  if (!inner.length || !isPoint(point)) return inner.sort((a, b) => b.depth - a.depth)[0]?.p || interiorPoint(part);
  const enough = Math.min(ANCHOR_INSET_M, 0.8 * Math.max(...inner.map(x => x.depth)));
  return inner.filter(x => x.depth >= enough).sort((a, b) => metresBetween(a.p, point) - metresBetween(b.p, point))[0].p;
}

/** A closed ring as dashes of `on` metres, `off` metres apart (line strings): drawn on the ground, they grow with the map. */
export function dashedRing(ring, on = DASH_M, off = GAP_M) {
  const {kx, ky} = metresPerDegree(ring[0][1]), out = [];
  let line = [ring[0]], left = on, drawing = true;
  for (let i = 0; i < ring.length - 1; i++) {
    let a = ring[i], length = Math.hypot((ring[i + 1][0] - a[0]) * kx, (ring[i + 1][1] - a[1]) * ky);
    const b = ring[i + 1];
    while (length > left) {
      const t = left / length, m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (drawing) out.push([...line, m]);
      length -= left; drawing = !drawing; left = drawing ? on : off; line = [m]; a = m;
    }
    left -= length;
    if (drawing) line.push(b);
  }
  if (drawing && line.length > 1) out.push(line);
  return out;
}

/** The roof over a set of parts: {heightM, heightKnown, heightFrom}; the map's default height is drawn, never said to be known. */
function heightOf(parts) {
  const tagged = parts.filter(p => p.height > 0 && p.heightFrom !== 'default' && p.heightFrom !== 'limited' && !(p.source !== 'cm' && p.source !== 'plan' && p.heightFrom !== 'cm' && isDefaultOsmHeight(p.height, p.base)));
  const top = (tagged.length ? tagged : parts).reduce((a, b) => ((b.height || 0) > (a.height || 0) ? b : a));
  return {heightM: Number.isFinite(top.height) && top.height > 0 ? top.height : MIN_DISPLAY_HEIGHT_M, heightKnown: tagged.length > 0,
    heightFrom: tagged.length ? (top.source === 'plan' ? 'plan' : top.source === 'cm' || top.heightFrom === 'cm' ? 'citymeter' : 'osm') : 'default'};
}

const WORDS = {
  th: {site: (n, unit) => (n > 1 ? `ทั้ง${unit || 'โครงการ'} ${n} อาคาร` : `อาคารของ${unit || 'โครงการ'}`), listed: n => (n > 1 ? `อาคารตามพิกัดที่บันทึกไว้ ${n} หลัง` : 'อาคารตามพิกัดที่บันทึกไว้'),
    inside: 'อาคารที่หมุดตั้งอยู่', nearest: m => `อาคารที่ใกล้หมุดที่สุด ห่าง ${m} ม. · ยังไม่ยืนยันว่าเป็นหลังนี้`, none: 'ยังไม่พบอาคารในแผนที่ตรงจุดนี้'},
  en: {site: (n, unit) => (n > 1 ? `The whole ${unit || 'site'}, ${n} buildings` : `The building of the ${unit || 'site'}`), listed: n => (n > 1 ? `${n} buildings at the recorded positions` : 'The building at the recorded position'),
    inside: 'The building the pin stands in', nearest: m => `The building nearest to the pin, ${m} m away · not confirmed as this one`, none: 'No building found on the map at this point yet'},
};
/**
 * The status line of a place's building, the same words on every page; '' while its tiles are not read. `state`: what
 * `stateOf` gives; `lang`: 'th' | 'en'; `unit`: the page's word for a site of several buildings (“ศูนย์”, “mall”);
 * `listed`: the page's own words for how its listed points were found, in place of the plain ones.
 */
export function buildingWords(state, {lang = 'th', unit = '', listed = ''} = {}) {
  if (!state) return '';
  const w = WORDS[lang === 'en' ? 'en' : 'th'], count = n => new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'th-TH').format(n);
  if (state.how === 'site') return w.site(count(state.buildings), unit);
  if (state.how === 'listed') return listed || w.listed(count(state.buildings));
  if (state.how === 'nearest') return w.nearest(count(Math.max(1, Math.round(state.distanceM))));
  return state.how === 'inside' ? w.inside : w.none;
}

/**
 * Finder and layer in one for any page whose rows have a point: each place tied to its 3D building.
 *   const places = installPlaceBuildings(map, {fetchJSON, beforeId, colors: () => ({fill, near}), reachM: 25, onChange});
 *   places.update({places: [{id, lon, lat, province, siteId?, points?, shapes?, reachM?, how?, rowIds, label, exclude?}], hosts: [ring, …]});
 * The first rule that finds a building answers, never a name:
 *   listed   `shapes`: the buildings themselves, for those no map holds yet (`shapeParts`); else `points`: one interior
 *            point per building, given by the data (`how`: the data's own word for how it found them, handed back as `basis`)
 *   site     a checked site of several buildings: the one `siteId` names, else (`locateSites`) the one with a checked
 *            point in the building the place stands in; all its buildings, as `installSiteCampus`
 *   inside   the building the point stands in (PIN_TOLERANCE_M at its wall)
 *   nearest  the nearest footprint within `reachM` metres (0: never), with its distance; `exclude`: points of other places
 *            of the page (a list, or a function that gives one when it is needed) whose buildings are not taken
 *   none     nothing within reach
 * Footprints are OpenStreetMap's; CityMETER Building V4 stands in only where the unit rules say so (`matchInUnit`).
 * `province` is the CityMETER code (its units are read first); `color`: a place's own data colour in place of
 * `colors().fill`; `hosts`: footprints the page draws itself, not drawn twice. `locateSites: false`: a page whose places
 * are no shops, so that a condominium over a mall is not read as the whole mall. `layer: false`: a page that draws the
 * found buildings its own way (floor by floor) from features() and rings(); nothing is added to the map.
 * Several places in one building draw it once, with the rows of all of them. Nothing is read before a place is on screen
 * from CAMPUS_MIN_ZOOM.
 *   stateOf(id)   undefined while tiles are not read, else {how, distanceM, buildings, of, areaM2, heightM, heightKnown,
 *                 heightFrom, siteId, checkedOn, basis, source, complete}; `distanceM`: from the point to the building
 *                 (0 inside, up to 3 at its wall); `heightKnown` false: the map's default height, not a height; `source`:
 *                 'osm', 'citymeter' or 'plan' (the page's own `shapes`); `of`: how
 *                 many buildings the list or the site names; `complete` false: some of them stand in tiles not read yet
 *   anchorOf(id)  [lon, lat, roof height in metres] in the building, for the marker (js/shell/camera.js#projectPoint takes
 *                 the three), or null; the record keeps its own point
 *   features()    what is drawn, for the page's camera and x-ray; rings(): the cores its grey layers leave out
 * `layerId`: the name of its layer and source, for a page that keeps two of them (js/shell/lit-places.js).
 * `onChange({features, byPlace})`: the drawn set or a place's state changed; not called back from the page's own update().
 * `onSelect({placeIds, rowIds, feature, event})`: a press on a drawn building.
 * `modelMaxM`: a modelled height above this is not believed (0.9.0: between towers the model gives a temple hall their
 * height); the building is drawn at the map's default height. With a scene a modelled height is also limited by the size
 * of the footprint (scene.js modelHeight). Neither height is said to be known; a height the map states stays as it is.
 */
export function installPlaceBuildings(map, {fetchJSON, base = CAMPUS_BASE, sourceId = 'openmaptiles', beforeId = undefined, colors = () => ({}), reachM = PLACE_REACH_M,
  locateSites = true, layer = true, layerId = PLACE_LAYER, scene = null, modelMaxM = scene?.place.modelMaxM ?? null, onChange = null, onSelect = null, onError = () => {}, loadTile = createCmTileLoader(), waitMs = CM_WAIT_MS} = {}) {
  const groundId = layerId === PLACE_LAYER ? PLACE_GROUND_LAYER : `${layerId}-ground`;
  let places = [], hosts = [], drawn = [], sites = null, sitesTask = null, timer = 0, disposed = false, busy = false, drawnSign = '', stateSign = '';
  const answers = new Map();                        // what was asked (`askOf`) → {how, parts, …, done}
  const osmTiles = new Map(), cmTiles = new Map();  // tile → its parts; a CityMETER tile that failed: null, asked again after the next move
  const cmLoading = new Map(), cmIndexes = new Map();   // a CityMETER tile on its way → when it was asked for
  const units = createBuildingUnitStore({base: `${base}building-units/`, fetchJSON, onLoad: () => { for (const p of places) if (!p.province && answers.has(p.ask)) Object.assign(answers.get(p.ask), {done: false, state: null}); schedule(); }, onError: () => schedule()});

  const believed = a => {
    if (a && (Number.isFinite(modelMaxM) || scene)) a.parts = a.parts.map(part => {
      if (!(part.source === 'cm' || part.heightFrom === 'cm')) return part;
      const most = scene ? scene.modelHeight(part.height, part.areaM2) : part.height, low = Number.isFinite(modelMaxM) && part.height > modelMaxM;
      if (!low && most >= part.height) return part;
      const plain = {...part, height: low ? OSM_DEFAULT_HEIGHT_M : most, heightFrom: low ? 'default' : 'limited'};
      sourcePartOf.set(plain, sourcePartOf.get(part) || part);
      return plain;
    });
    return a;
  };
  const empty = {type: 'FeatureCollection', features: []}, before = beforeId && map.getLayer(beforeId) ? beforeId : undefined;
  const ink = () => { const c = colors() || {}; return {fill: c.fill || '#347DA8', near: c.near || c.fill || '#176B82'}; };
  const fillOf = fill => ['coalesce', ['get', 'color'], fill];
  if (layer) map.addSource(layerId, {type: 'geojson', data: empty, maxzoom: GEOJSON_MAXZOOM});
  if (layer) map.addLayer({id: groundId, type: 'line', source: layerId, minzoom: CAMPUS_MIN_ZOOM, filter: ['==', ['get', 'render_as'], 'ground'],
    paint: {'line-color': ink().near, 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1.5, 17, 2.5, 20, 4]}}, before);
  if (layer) map.addLayer({id: layerId, type: 'fill-extrusion', source: layerId, minzoom: CAMPUS_MIN_ZOOM, filter: ['==', ['get', 'render_as'], 'extrusion'],
    paint: {'fill-extrusion-color': fillOf(ink().fill), 'fill-extrusion-base': ['get', 'display_base_m'], 'fill-extrusion-height': ['get', 'display_height_m'],
      'fill-extrusion-opacity': scene ? scene.place.opacity : 1, 'fill-extrusion-vertical-gradient': true}}, before);
  /**
   * The drawn shape and the lift of a building: the family's scene preset when the page gives one (js/shell/scene.js: the same
   * corner radius, offset and lift as the grey focus tier round it, following the zoom as that tier does), else 0.8.0's own.
   */
  const zoomStep = () => (scene ? Math.floor(map.getZoom()) : 0);
  const drawnShape = part => (scene ? scene.shape({type: 'Polygon', coordinates: [part.outer, ...(part.holes || [])]}, map.getZoom(), part.outer[0][1]).coordinates : null);
  const liftOf = () => (scene ? scene.liftM - DRAW_LIFT_M : 0);

  /* the tiles */

  /** Is this z14 tile of the basemap in hand, also when it holds no building? (its answer has come: MapLibre's own tile, else any feature of it) */
  function inHand(key) {
    const tiles = map.style?.sourceCaches?.[sourceId]?._tiles;
    if (tiles) return Object.values(tiles).some(t => t?.tileID?.canonical && tileKey(t.tileID.canonical) === key && (t.hasData?.() || t.state === 'errored'));
    return ['transportation', 'landuse', 'landcover', 'water', 'place'].some(sourceLayer => { try { return map.querySourceFeatures(sourceId, {sourceLayer}).some(f => { const t = tileOf(f); return t && tileKey(t) === key; }); } catch { return false; } });
  }
  /** The basemap's building parts of some tiles, each tile decoded once: {index, read} (`read`: every tile is in hand). */
  function osmOf(keys, pass) {
    const missing = keys.filter(k => !osmTiles.has(k));
    for (const k of keys) pass.used.add(k);
    if (missing.length && !pass.raw) {
      pass.raw = new Map();
      let features = [];
      try { features = map.querySourceFeatures(sourceId, {sourceLayer: 'building'}) || []; } catch { /* the style is changing */ }
      for (const f of features) { const t = tileOf(f); if (!t || t.z !== PIN_TILE_ZOOM) continue; const k = tileKey(t); if (!pass.raw.has(k)) pass.raw.set(k, []); pass.raw.get(k).push(f); }
    }
    for (const k of missing) if (pass.raw.has(k)) osmTiles.set(k, explodeParts(pass.raw.get(k))); else if (inHand(k)) osmTiles.set(k, []);
    const have = keys.filter(k => osmTiles.has(k)), name = have.join();
    if (!pass.osm.has(name)) pass.osm.set(name, indexParts(have.flatMap(k => osmTiles.get(k))));
    return {index: pass.osm.get(name), read: have.length === keys.length};
  }
  /**
   * CityMETER's buildings for some requests: {index, failed}, or null while a tile is on its way (it is asked for). One that is
   * late (`waitMs`) counts as failed for now: the place stands on the basemap's building meanwhile and is looked at again when
   * the tile has come.
   */
  function cmOf(requests, pass) {
    const waiting = requests.filter(q => !cmTiles.has(q.key));
    for (const q of requests) pass.used.add(q.key);
    for (const q of waiting) {
      if (cmLoading.has(q.key)) continue;
      cmLoading.set(q.key, Date.now());
      const late = setTimeout(schedule, waitMs + 20);
      late?.unref?.();
      Promise.resolve().then(() => loadTile(q)).then(layer => { cmTiles.set(q.key, cmParts(layer, q.tile)); }, e => { cmTiles.set(q.key, null); onError(e); })
        .finally(() => { clearTimeout(late); cmLoading.delete(q.key); schedule(); });
    }
    if (waiting.some(q => Date.now() - cmLoading.get(q.key) < waitMs)) return null;
    const name = requests.map(q => q.key).join(), failed = requests.some(q => !cmTiles.get(q.key));
    if (failed) cmIndexes.delete(name);
    if (!cmIndexes.has(name)) {
      const seen = new Set();       // the service sends a building whole in every tile and unit it touches
      cmIndexes.set(name, indexParts(requests.flatMap(q => cmTiles.get(q.key) || []).filter(p => { const k = partKey(p); return seen.has(k) ? false : seen.add(k); })));
      while (cmIndexes.size > TILES_KEPT) cmIndexes.delete(cmIndexes.keys().next().value);
    }
    const index = cmIndexes.get(name);
    if (failed) cmIndexes.delete(name);
    return {index, failed};
  }

  /* one place */

  /** The building at a point: undefined while a tile it needs is not in hand, null when there is none, else the match. `said.failed`: nothing was found and CityMETER's tiles could not be read. */
  function at(point, pass, {main = true, reach = 0, exclude = null, said = null} = {}) {
    const edgeM = Math.max(reach, PIN_TOLERANCE_M + 2), zone = units.zoneAt(point), cm = zone ? cmOf(cmRequestsFor(point, zone, {edgeM}), pass) : null;
    if (zone && !cm) return undefined;
    let keys = pointTiles(point, {edgeM}).map(tileKey), osm = osmOf(keys, pass);
    const others = reach > 0 ? exclusionsFrom(typeof exclude === 'function' ? exclude() : exclude) : null;
    const find = () => (zone ? matchInUnit(point, osm.index, cm.index, {main}) : matchVenue(point, osm.index))
      || (osm.read && reach > 0 ? nearestFootprint(point, osm.index, cm?.index || null, {reachM: reach, exclude: others}) : null);
    let match = find();
    // Nothing found, or only in CityMETER's tiles: said once the basemap's own tile was read, for its footprints go first.
    if (!osm.read && (!match || match.source === 'cm')) return undefined;
    if (!match) { if (!cm?.failed) return null; if (said) said.failed = true; return undefined; }
    // A building cut by a tile edge: look again with the tiles its pieces reach into.
    let cut = false;
    for (let round = 0; round < 3; round++) {
      const more = [...new Set(match.parts.filter(p => p.tile).flatMap(p => tilesForBBox(p.bbox, PIN_TILE_ZOOM).map(tileKey)))].filter(k => !keys.includes(k));
      if (!more.length) break;
      keys = [...keys, ...more];
      osm = osmOf(keys, pass);
      if (!osm.read) cut = true;
      match = find() || match;
    }
    return {...match, partial: cut || Boolean(cm?.failed)};
  }

  /** The buildings of a list of points, each once: {parts, partial}. `skip`: buildings of others, left out. */
  function ofPoints(points, pass, {first = 0, main, skip = null, into = {parts: [], partial: false}}) {
    const taken = new Set(into.parts.map(p => sourcePartOf.get(p) || p));
    points.forEach((point, i) => {
      const match = at(point, pass, {main});
      if (match === undefined) { into.partial = true; return; }
      if (match?.partial) into.partial = true;
      for (const part of match?.parts || []) {
        const source = sourcePartOf.get(part) || part;
        if (taken.has(source) || (skip && otherVenueOf(part, skip))) continue;
        taken.add(source);
        const own = {...part, site: true, point: first + i};
        sourcePartOf.set(own, source);
        into.parts.push(own);
      }
    });
    return into;
  }

  /** The answer for a place, or null while nothing can be said yet. `done` false: more of it stands in tiles not read. */
  function look(p, pass) {
    if (p.shapes.length) return {how: 'listed', parts: p.shapes, of: p.shapes.length, done: true};
    if (p.points.length) {
      const {parts, partial} = ofPoints(p.points, pass, {main: true});
      if (parts.length) return {how: 'listed', parts, of: p.points.length, done: !partial};
      if (partial) return null;
    }
    const said = {}, at0 = at([p.lon, p.lat], pass, {said}), own = at0 ? at0.parts.map(part => { const q = {...part, point: 0}; sourcePartOf.set(q, sourcePartOf.get(part) || part); return q; }) : [];
    const siteId = p.siteId || (locateSites ? (p.rings || []).map(r => siteInRing(r, sites)).find(Boolean) || own.map(part => siteInRing(part.outer, sites)).find(Boolean) || '' : '');
    const site = siteId ? sites?.get(siteId) : null;
    if (site) {
      const row = campusRow({...p, locate: !p.siteId}, site);
      const {parts, partial} = ofPoints(row.points || [], pass, {first: 1, main: false, skip: row.exclude, into: {parts: own.slice(), partial: at0 === undefined || Boolean(at0?.partial)}});
      if (parts.length) return {how: 'site', parts, of: site.n, siteId, checkedOn: site.checkedOn, done: !partial};
      if (partial) return null;
    }
    if (at0) return {how: 'inside', parts: own, of: 1, done: !at0.partial};
    // CityMETER's service did not answer: the likely building of the basemap is said meanwhile, and asked for again after the next move.
    if (at0 === undefined && !said.failed) return null;
    const near = p.reachM > 0 ? at([p.lon, p.lat], pass, {reach: p.reachM, exclude: p.exclude}) : null;
    if (near === undefined) return null;
    return near ? {how: 'nearest', parts: near.parts.map(part => ({...part, point: 0})), distanceM: near.distanceM, of: 1, done: !near.partial} : {how: 'none', parts: [], of: 0, done: true};
  }

  /* what is known, and what is drawn */

  const buildingsOf = parts => { const by = new Map(); for (const part of parts) by.set(part.point, [...(by.get(part.point) || []), part]); return [...by.values()]; };
  function stateOf(id) {
    const p = places.find(x => x.id === id), a = p && answers.get(p.ask);
    if (!a) return undefined;
    if (!a.state) {
      const buildings = buildingsOf(a.parts), here = [p.lon, p.lat];
      a.state = {how: a.how, distanceM: a.parts.length ? Math.round((a.distanceM ?? Math.min(...a.parts.map(part => distanceToPartM(here, part)))) * 10) / 10 : null, buildings: buildings.length, of: a.of,
        areaM2: Math.round(buildings.reduce((sum, parts) => sum + groundArea(parts), 0)), ...(a.parts.length ? heightOf(a.parts) : {heightM: null, heightKnown: false, heightFrom: ''}),
        siteId: a.siteId || '', checkedOn: a.checkedOn || '', basis: a.how === 'listed' ? p.how || '' : '', source: a.parts.length ? (a.parts.some(part => part.source === 'plan') ? 'plan' : a.parts.some(part => part.source === 'cm') ? 'citymeter' : 'osm') : '', complete: a.done};
    }
    return a.state;
  }
  function anchorOf(id) {
    const p = places.find(x => x.id === id), a = p && answers.get(p.ask);
    if (!a?.parts.length) return null;
    if (!a.anchor) {
      const here = [p.lon, p.lat], part = a.parts.reduce((best, q) => { const d = distanceToPartM(here, q); return !best || d < best.d - 0.01 || (d < best.d + 0.01 && q.areaM2 > best.q.areaM2) ? {q, d} : best; }, null).q;
      const point = anchorIn(part, here), over = a.parts.filter(q => insidePart(point, q));
      a.anchor = [point[0], point[1], Math.max(...(over.length ? over : [part]).map(q => Math.max((q.base || 0) + MIN_DISPLAY_HEIGHT_M, q.height || 0))) + DRAW_LIFT_M];
    }
    return a.anchor.slice();
  }

  /** The drawn buildings, each once, with every place and row it stands for. */
  function built() {
    const byPart = new Map();
    for (const p of places) {
      const a = answers.get(p.ask);
      if (!a?.parts.length) continue;
      pinFeatures(p.id, {parts: a.parts, method: a.how}).forEach((f, i) => {
        const part = a.parts[i], key = partKey(part), known = byPart.get(key);
        if (known) { known.ids.push(p.id); known.rows.push(...p.rowIds); if (a.how === 'inside' || a.how === 'site') known.how = a.how; return; }
        if (hosts.some(ring => pointInRing(interiorPoint(part), ring))) return;
        byPart.set(key, {f, part, p, a, how: a.how, ids: [p.id], rows: [...p.rowIds]});
      });
    }
    return [...byPart].map(([key, {f, part, p, a, how, ids, rows}], i) => ({sign: `${key}:${how}:${p.color || ''}:${ids.join()}:${rows.join()}:${zoomStep()}`, feature: {type: 'Feature', id: `place:${p.id}:${i}`,
      geometry: {type: 'Polygon', coordinates: drawnShape(part) || [growRingM(part.outer, DRAW_OFFSET_M), ...f.geometry.coordinates.slice(1)]},
      properties: {...f.properties, display_height_m: f.properties.display_height_m + liftOf(), host_id: `place:${p.id}:${part.point}`, geometry_role: 'place_building', match_method: how, how, place_ids: ids, venue_ids: ids, selected_venue_ids: ids,
        mall_ids: a.siteId ? [a.siteId] : [], site_id: a.siteId || '', venue_names: [p.label || ''], outlet_ids: [...new Set(rows)], ...(p.color ? {color: p.color} : {})},
      _ring: growRingM(part.outer, -CORE_INSET_M)}}));
  }
  /**
   * The sign on the ground of the buildings that are not confirmed by the point itself: dashed when nearest, solid when
   * listed. With a scene only the nearest one has it: a solid line round each of a hundred buildings hides the buildings.
   */
  const groundOf = features => features.filter(f => f.properties.how === 'nearest' || (f.properties.how === 'listed' && !scene)).map(f => {
    const ring = growRingM(f._ring, GROUND_GROW_M + CORE_INSET_M);
    return {type: 'Feature', properties: {render_as: 'ground', how: f.properties.how, place_ids: f.properties.place_ids}, geometry: f.properties.how === 'nearest' ? {type: 'MultiLineString', coordinates: dashedRing(ring)} : {type: 'LineString', coordinates: ring}};
  });
  /** Redraw, and tell the page what changed unless it is the one asking (update), when it reads features() and stateOf() next. */
  function draw() {
    if (disposed) return;
    const next = built(), sign = next.map(x => x.sign).join('|');
    const states = places.map(p => { const a = answers.get(p.ask); return `${p.id}:${a ? `${a.how}:${a.parts.length}:${a.done}` : ''}`; }).join('|');
    const redraw = sign !== drawnSign, told = redraw || states !== stateSign;
    drawnSign = sign; stateSign = states;
    if (redraw) { drawn = next.map(x => x.feature); map.getSource(layerId)?.setData({type: 'FeatureCollection', features: [...groundOf(drawn), ...drawn.map(({_ring, ...f}) => f)]}); }
    if (told && !busy && typeof onChange === 'function') onChange({features: drawn.slice(), byPlace: new Map(places.map(p => [p.id, stateOf(p.id)]).filter(([, s]) => s))});
  }

  /* reading */

  /** The places on screen, from the zoom buildings are drawn at, whose answer is not final. */
  function open() {
    if (!places.length || map.getZoom() < CAMPUS_MIN_ZOOM) return [];
    const bounds = map.getBounds();
    return places.filter(p => !answers.get(p.ask)?.done && bounds.contains([p.lon, p.lat]));
  }
  function recompute() {
    if (disposed || !map.getSource(sourceId) || map.getZoom() < PIN_TILE_ZOOM) return;
    const todo = open().filter(p => units.settled(p.province) && (sites || !(locateSites || p.siteId)));
    if (!todo.length) return;
    const pass = {raw: null, osm: new Map(), used: new Set()};
    for (const p of todo) { const a = believed(look(p, pass)); if (a) { answers.delete(p.ask); answers.set(p.ask, a); } }
    while (answers.size > 3000) answers.delete(answers.keys().next().value);
    for (const [tiles, most] of [[osmTiles, TILES_KEPT], [cmTiles, CM_TILES_KEPT]]) for (const k of tiles.keys()) if (tiles.size > most && !pass.used.has(k)) tiles.delete(k);
    draw();
  }
  function schedule() { if (disposed) return; clearTimeout(timer); timer = setTimeout(recompute, 160); }
  /** Read what the places on screen need (the site file, once; the building units of their provinces), then look. */
  function check() {
    const todo = disposed ? [] : open();
    if (!todo.length) return;
    if (!sites && (locateSites || todo.some(p => p.siteId))) {
      sitesTask ||= Promise.resolve().then(() => fetchJSON(`${base}venue-sites.json`)).then(doc => { sites = sitesFrom(doc); }, e => { sites = new Map(); onError(e); }).then(() => check());
    }
    units.ensureMany(todo.map(p => p.province)).then(schedule);
    schedule();
  }
  const moved = () => { for (const [k, v] of cmTiles) if (!v) cmTiles.delete(k); check(); };

  /** What is asked for a place: the same words, the same answer. */
  const askOf = p => [p.id, p.lon, p.lat, p.province, p.siteId, p.reachM, p.points.map(q => q.join()).join(';'), (p.rings || []).length, p.shapes.map(partKey).join(';')].join('|');
  function update(next = {}) {
    if (disposed) return;
    if ('hosts' in next) hosts = (next.hosts || []).filter(r => Array.isArray(r) && r.length >= 4);
    if ('places' in next) {
      places = (next.places || []).filter(p => p && p.id != null && Number.isFinite(p.lon) && Number.isFinite(p.lat)).map(p => {
        const q = {...p, province: p.province || '', siteId: p.siteId || '', points: (Array.isArray(p.points) ? p.points : []).filter(isPoint), shapes: shapeParts(p.shapes), reachM: Number.isFinite(p.reachM) ? p.reachM : reachM, rowIds: p.rowIds || []};
        q.ask = askOf(q);
        return q;
      });
    }
    const c = ink();
    if (map.getLayer(layerId)) { map.setPaintProperty(layerId, 'fill-extrusion-color', fillOf(c.fill)); map.setPaintProperty(groundId, 'line-color', c.near); }
    busy = true;
    try { draw(); } finally { busy = false; }
    check();
  }

  const press = event => {
    const f = event.features?.[0];
    const own = f && drawn.find(d => d.properties.host_id === f.properties.host_id);
    if (own) onSelect({placeIds: own.properties.place_ids.slice(), rowIds: own.properties.outlet_ids.slice(), feature: own, event});
  };
  const over = () => { map.getCanvas().style.cursor = 'pointer'; }, out = () => { map.getCanvas().style.cursor = ''; };
  map.on('idle', schedule);
  map.on('moveend', moved);
  const rezoom = () => { if (scene && !disposed) draw(); };
  map.on('zoomend', rezoom);
  if (typeof onSelect !== 'function' || !layer) onSelect = null;
  if (onSelect) { map.on('click', layerId, press); map.on('mouseenter', layerId, over); map.on('mouseleave', layerId, out); }
  function dispose() {
    if (disposed) return;
    disposed = true;
    clearTimeout(timer);
    map.off('idle', schedule); map.off('moveend', moved); map.off('zoomend', rezoom);
    if (onSelect) { map.off('click', layerId, press); map.off('mouseenter', layerId, over); map.off('mouseleave', layerId, out); }
    places = []; drawn = [];
    try { for (const id of [layerId, groundId]) if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(layerId)) map.removeSource(layerId); } catch { /* the style is already gone */ }
  }
  return {update, stateOf, anchorOf, dispose, recompute, features: () => drawn.slice(), rings: () => drawn.map(f => f._ring)};
}
