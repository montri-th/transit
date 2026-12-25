/**
 * citymeter-shell · the look of a 3D scene, one preset per family of demos (0.9.0).
 *
 * The presets are DATA. A page says which family it belongs to and reads every scene number from here: how
 * transparent the grey buildings are in each state, the corner radius, the lift, the fade distances, which camera
 * opens a place, how pins and chips behave. A page never types these numbers itself; the hub's scene check fails a
 * demo whose own files carry one.
 *
 *   const LOOK = sceneFor('shop');                       // 'shop' | 'place' | 'home' | 'ground' | 'area' | 'line': one line in the page's js/look.js
 *   LOOK.grey('open')            → {city, focus, between}   opacity of the grey tiers while a place is open
 *   LOOK.cornerM(zoom, lat)      → corner radius in metres;  LOOK.offsetM(r) → outward offset that keeps the original inside
 *   LOOK.shape(geometry, zoom, lat) → the same polygon, offset and rounded: every in-focus building uses it, so the
 *                                    opened place and its neighbours have one corner
 *   LOOK.paint(map, state, ids)  sets the opacities of the grey tiers and of the place layers ('rest' | 'open')
 *   LOOK.cameraOnOpen(kind, widthM) → the camera preset a place opens with ('eye'; 'model' for a line or a wide campus)
 *   LOOK.shaper(map)             → {shaped(feature), step()}: the same for a page's own lit buildings, kept per zoom step
 *   LOOK.modelHeight(h, areaM2)  → a modelled height as it is drawn (small footprints are never towers)
 *   LOOK.around(points)          → the ring of the solid neighbours round an opened place, for the massing's `regions`
 *   LOOK.frameOnOpen(kind)       → how the camera frames it: {frame, zoom} for a place in a site, {frame: 'building', maxZoom,
 *                                   side} for a building of its own (`side`: the free width kept on each side of it)
 *
 * Drawing order: every layer that carries data (the opened place, a floor stack, linked buildings) is installed BEFORE the
 * grey context (`beforeId` = the first grey layer). A see-through building writes its depth, so whatever is drawn after it
 * and stands behind it is lost; drawn first, the open building shows through everything that stands in front of it.
 *
 * Hard limit of the design system (LDS 0.9.7): a colour that carries data never gets opacity and is the same HEX in
 * both themes. So `place.opacity` and `data.opacity` are 1 in every family and every state; transparency belongs to
 * the grey context tiers only. Out of focus, a data-coloured building is said by outline and label, never by fading.
 *
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {cleanRing, signedArea, offsetRing, roundRing} from './geometry.js';

/** What every family shares (the numbers all 45 copies of js/massing.js carry today). */
const BASE = {
  corner: {px: 4, minM: 3, maxM: 12, offsetMinM: 1, offsetDiv: 2.5, segments: 3, minZoom: 14.5},
  liftM: 0.35,
  fadeM: {near: 500, far: 2200},
  // `quietMinZoom`: the quiet buildings start where a building is looked at; before that they would tint the colours of the areas.
  tiles: {zoom: 14, max: 16, cityMinZoom: 13, quietMinZoom: 14.5, focusMinZoom: 12, minAreaM2: 12},
  greys: {rest: {city: 0.22, focus: 1, between: 0.18}, open: {city: 0.16, focus: 0.62, between: 0.14}},
  tokens: {quiet: '--basemap-massing-quiet', focus: '--basemap-massing-focus', ground: '--basemap-ground', place: '--map-active-layer', edge: '--map-selected-stroke'},
  place: {opacity: 1, rounded: true, outline: false, xray: true, others: 'grey', minOffsetM: 0.8},
  data: {opacity: 1, outOfFocus: 'outline and label'},
  open: {camera: 'eye', frame: 'building', zoom: null, bearing: 'corner', scene: 'open', aroundM: 450, eyeControl: false, wide: {overM: 300, camera: 'model'}},
  // A height model gives a shophouse beside a tower the height of the tower. A modelled height is drawn at most as high as
  // nine in ten buildings of that size stand whose height OpenStreetMap states (central Bangkok and Ubon Ratchathani, about
  // 12,000 buildings, 2026-12-25): a tiny one by its side (4 m + 1.7 × √area), under 300 m² 19 m, under 600 m² 30 m. A height
  // the map states is never limited.
  model: {baseM: 4, perSideM: 1.7, steps: [{underM2: 300, mostM: 19}, {underM2: 600, mostM: 30}]},
  pins: {open: {ringPx: 2.5, ring: '--map-selected-stroke'}, quiet: {scale: 0.55, minPx: 3, fill: '--text-disabled', logo: false}, stand: 'roof'},
  chips: {bg: '--area-label-bg', ink: '--area-label-ink', quiet: 'light', selectedPx: 3, hoverPx: 2},
};

/** What a family changes, and why (one line each). */
export const FAMILIES = Object.freeze({
  // F1 shops and branches: the shop lights its whole mall; the view keeps the neighbourhood, because the question is who stands next to whom.
  // A shop in a building of its own goes closer, by the size of that building, with its street still in view.
  shop: {open: {frame: 'point', zoom: 16, bearing: 28, eyeControl: true, lone: {frame: 'building', maxZoom: 19, side: 0.2}}, place: {others: 'lit', outline: true}, chips: {quiet: 'dark'}},
  // F2 a building or a campus: the camera turns corner-on to the place and fits it; only the opened place is coloured.
  // A place wider than open.wide.overM (a campus) keeps the model camera, with the same quiet, see-through surroundings.
  place: {},
  // F3 housing and listings: as a place; the building may carry a data colour (floors by price), which is opaque in every state.
  home: {place: {data: 'floors or price'}},
  // F4 open grounds: the ground is the subject, so the camera looks down (model) and nothing needs to be see-through.
  // `zoom` holds only for a ground without an outline; with one the camera fits the ground. Halls, pagodas and
  // pavilions: a height model reads them wrong between trees and towers, so a modelled height above `modelMaxM` is not used
  // (installPlaceBuildings); a height the map itself states is.
  // `hides`: how much of the opened ground a grey building may hide before it is drawn see-through: taller than `tallM` 1 %,
  // lower 10 %, one that stands in the outline of the ground 50 %.
  ground: {open: {camera: 'model', frame: 'ground', zoom: 16.5, bearing: 28, scene: 'rest', aroundM: 300, hides: {tallM: 12, tall: 0.01, low: 0.1, own: 0.5}}, place: {ground: 'outline', xray: false, modelMaxM: 0}},
  // F5 neighbourhoods and areas: the opened thing is an outline; buildings inside it are the focus tier, none is coloured.
  area: {open: {camera: 'model', frame: 'area', bearing: 28, scene: 'rest', aroundM: 0}, place: {xray: false, rounded: true}},
  // F6 routes and lines: the route is the subject. A station opens like a place, a section like an area, and every grey
  // building is see-through at rest and while something is open: far ones as on every page, near ones halfway between those
  // and the neighbours of an opened place (0.22 and 0.62). The page puts them under the first layer of its route, and its own
  // scene draws the route only, on a cleared depth buffer, so no building ever stands in front of a station, a rail or a road.
  line: {open: {camera: 'eye', frame: 'point', zoom: 16, bearing: 28, scene: 'rest', aroundM: 450, eyeControl: true, lineCamera: 'model'}, place: {xray: false},
    greys: {rest: {city: 0.22, focus: 0.42, between: 0.42}, open: {city: 0.22, focus: 0.42, between: 0.42}}},
});

const merge = (a, b) => { const out = {...a}; for (const [k, v] of Object.entries(b || {})) out[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(a[k] || {}, v) : v; return out; };
const freeze = o => { for (const v of Object.values(o)) if (v && typeof v === 'object') freeze(v); return Object.freeze(o); };
const RAD = Math.PI / 180;

/** One polygon ([outer, ...holes], lon/lat) offset and rounded in a local metric frame; a hole that closes up is dropped. */
function shapePolygon(poly, radiusM, offsetM, segments) {
  const lon0 = poly[0][0][0], lat0 = poly[0][0][1], kx = 111320 * Math.cos(lat0 * RAD), ky = 110574, out = [];
  poly.forEach((ring, i) => {
    const m = Array.isArray(ring) && ring.length >= 4 ? cleanRing(ring.map(([x, y]) => [(x - lon0) * kx, (y - lat0) * ky])) : null;
    if (!m) { if (i === 0) out.push(ring); return; }
    const sign = Math.sign(signedArea(m)) || 1;
    const grown = offsetM > 0 ? offsetRing(m, offsetM, i === 0 ? sign : -sign) : m;
    const shaped = radiusM > 0 ? roundRing(grown, radiusM, segments, {encloseOffset: offsetM}) : grown;
    const area = signedArea(shaped);
    if (i > 0 && (Math.sign(area) !== sign || Math.abs(area) < 1)) return;
    out.push(shaped.map(([x, y]) => [lon0 + x / kx, lat0 + y / ky]));
  });
  return out;
}

/** The preset of a family with its helpers. An unknown id is an error: a page must not fall back to numbers of its own. */
export function sceneFor(family) {
  if (!Object.hasOwn(FAMILIES, family)) throw new Error(`scene: unknown family "${family}"`);
  const look = merge(BASE, FAMILIES[family]);
  look.family = family;
  look.grey = (state = 'rest') => look.greys[state === 'open' ? 'open' : 'rest'];
  look.cornerM = (zoom, latitude = 13.75) => {
    const mpp = (156543.03392 * Math.cos(latitude * RAD)) / 2 ** Math.max(zoom, look.corner.minZoom);
    return Math.min(look.corner.maxM, Math.max(look.corner.minM, look.corner.px * mpp));
  };
  look.offsetM = r => Math.max(look.corner.offsetMinM, r / look.corner.offsetDiv);
  /** A footprint as an in-focus building is drawn: grown by the offset (at least place.minOffsetM), corners rounded. */
  look.shape = (geometry, zoom, latitude) => {
    if (!geometry || !look.place.rounded) return geometry;
    const r = look.cornerM(zoom, latitude), d = Math.max(look.place.minOffsetM, look.offsetM(r)), s = look.corner.segments;
    if (geometry.type === 'Polygon' && geometry.coordinates?.[0]) return {type: 'Polygon', coordinates: shapePolygon(geometry.coordinates, r, d, s)};
    if (geometry.type === 'MultiPolygon') return {type: 'MultiPolygon', coordinates: geometry.coordinates.filter(p => p?.[0]).map(p => shapePolygon(p, r, d, s))};
    return geometry;
  };
  /**
   * A shaper for a page's own lit buildings: `shaped(feature)` is the same feature offset and rounded as the buildings round
   * it, for the zoom on screen (kept per whole zoom step, so a page can call it on every update). `step()` changes when they
   * have to be drawn again.
   */
  look.shaper = map => {
    const kept = new WeakMap(), step = () => Math.max(Math.floor(map.getZoom()), Math.floor(look.corner.minZoom));
    return {step, shaped: feature => {
      const g = feature?.geometry; if (!g || !look.place.rounded) return feature;
      const at = step(), known = kept.get(g); if (known?.at === at) return {...feature, geometry: known.geometry};
      const first = g.type === 'MultiPolygon' ? g.coordinates?.[0]?.[0]?.[0] : g.coordinates?.[0]?.[0], geometry = look.shape(g, at, first?.[1]);
      kept.set(g, {at, geometry}); return {...feature, geometry};
    }};
  };
  /** A modelled height as it is drawn: on a small footprint never above what a building of that size can have. */
  look.modelHeight = (heightM, areaM2) => {
    const step = areaM2 > 0 ? look.model.steps.find(x => areaM2 < x.underM2) : null;
    return step ? Math.min(heightM, step.mostM, look.model.baseM + look.model.perSideM * Math.sqrt(areaM2)) : heightM;
  };
  /** Opacities of the grey tiers and of the place layers for a state; ids: {city, context, focus, occluder, venue, place: [...]} */
  look.paint = (map, state = 'rest', ids = {}) => {
    const g = look.grey(state), set = (id, v) => { if (id && map.getLayer(id)) map.setPaintProperty(id, 'fill-extrusion-opacity', v); };
    set(ids.city, g.city); set(ids.context, g.city); set(ids.focus, g.focus); set(ids.occluder, g.between);
    for (const id of [ids.venue, ...(ids.place || [])]) set(id, look.place.opacity);
    return g;
  };
  /**
   * The area whose buildings are drawn solid round an opened place, as one closed ring: the box of its points (its pin,
   * its grounds, its buildings) grown by the family's reach, with round corners. Every page gives it to its massing as a
   * focus region, so an opened place always stands among solid neighbours, never on flat footprints. null = no reach.
   */
  look.around = (points, m = look.open.aroundM) => {
    const at = (points || []).filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
    if (!at.length || !(m > 0)) return null;
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
    for (const [x, y] of at) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
    const ky = 110574, kx = 111320 * Math.cos(((s + n) / 2) * RAD), ring = [];
    for (const [x, y, from] of [[e, n, 0], [w, n, 90], [w, s, 180], [e, s, 270]]) for (let k = 0; k <= 6; k++) { const a = (from + k * 15) * RAD; ring.push([x + (m * Math.cos(a)) / kx, y + (m * Math.sin(a)) / ky]); }
    ring.push(ring[0].slice());
    return ring;
  };
  /** The scene a place opens with ('open' = quiet and see-through surroundings) and the camera preset by the kind of thing opened. */
  look.sceneOnOpen = () => look.open.scene;
  look.cameraOnOpen = (kind = 'point', widthM = 0) => (kind === 'line' && look.open.lineCamera ? look.open.lineCamera : look.open.wide && widthM > look.open.wide.overM ? look.open.wide.camera : look.open.camera);
  look.frameOnOpen = (kind = 'point') => (kind === 'lone' && look.open.lone ? look.open.lone : {frame: look.open.frame, zoom: look.open.zoom});
  return freeze(look);
}

/** Every number a hub check compares with a rendered page: {family: {state: {city, focus, between, place}}, …}. */
export function expectations() {
  return Object.fromEntries(Object.keys(FAMILIES).map(f => { const l = sceneFor(f); return [f, {rest: {...l.grey('rest'), place: l.place.opacity}, open: {...l.grey(l.open.scene), place: l.place.opacity}, camera: l.open.camera, zoom: l.open.zoom, corner: l.corner, liftM: l.liftM, fadeM: l.fadeM, tiles: l.tiles}]; }));
}
