/**
 * citymeter-shell · every place on screen stands in its building (0.11.0).
 *
 * While nothing is open, a close view colours the buildings of the page's own places: the building a pin stands in, else
 * the nearest within 25 m (js/shell/venue-campus.js installPlaceBuildings finds and draws them). As soon as one place is
 * open these give way, so that only the open one has colour (js/shell/scene.js). Buildings are looked for from the middle
 * of the view outwards, a few at a time, so the map keeps moving.
 *
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {installPlaceBuildings} from './venue-campus.js';
import {LANG} from './i18n.js';

/** Buildings are drawn from this zoom; at most this many places are looked for, fewer on a phone. */
export const LIT_ZOOM = 14.6, LIT_MOST = 220, LIT_PHONE = 90, LIT_LAYER = 'lit-buildings';
const STEP = 40;

/**
 * The places of a view, nearest to its middle first. Pure.
 *   places  [{id, lon, lat, …}]; view: {west, south, east, north, lon, lat}
 */
export function nearestFirst(places, view, most = LIT_MOST) {
  const k = Math.cos((view.lat * Math.PI) / 180), out = [];
  for (const p of places) if (p.lon >= view.west && p.lon <= view.east && p.lat >= view.south && p.lat <= view.north) out.push({p, d: ((p.lon - view.lon) * k) ** 2 + (p.lat - view.lat) ** 2});
  return out.sort((a, b) => a.d - b.d).slice(0, most).map(x => x.p);
}

/**
 *   places    view → the page's places that pass its filters: [{id, lon, lat, province, rowIds?, label?, color?}]; [] while one is open
 *   fetchJSON, scene, beforeId, colors   as for installPlaceBuildings
 *   onSelect({id, placeIds, rowIds, event})   a press on a building: `id` is the place whose point is nearest to it
 *   legend    the element of the map's key that gets a line for these buildings while there are any; for a page whose key has none
 *   onChange  the coloured buildings changed: the page's grey buildings leave `rings()` out
 * → {update(), rings(), dispose(), at(point): is a coloured building under a point of the screen}
 */
export function installLitPlaces(map, {places, fetchJSON, scene = null, beforeId = undefined, colors, onSelect = null, onChange = null, legend = null, minZoom = LIT_ZOOM, onError = e => console.warn('Buildings unavailable', e?.message || e)} = {}) {
  const phone = globalThis.matchMedia?.('(max-width: 760px)').matches || Boolean(document.documentElement.dataset.lean), most = phone ? LIT_PHONE : LIT_MOST;
  const ink = colors || (() => { const s = getComputedStyle(document.documentElement); return {fill: s.getPropertyValue('--map-active-layer').trim(), near: s.getPropertyValue('--map-selected-stroke').trim()}; });
  let list = [], shown = 0, timer = 0, sign = '', disposed = false, told = 0, drawn = '';
  /** Say it once a burst: the buildings come tile by tile. */
  const key = legend && Object.assign(document.createElement('span'), {className: 'legend-lit', hidden: true, title: LANG === 'en' ? 'The building the pin stands in, or the nearest one within 25 metres' : 'อาคารที่หมุดตั้งอยู่ หรือหลังที่ใกล้ที่สุดในระยะ 25 เมตร'});
  if (key) { key.innerHTML = `<i class="legend-building" aria-hidden="true"></i><span>${LANG === 'en' ? 'Buildings of the pins' : 'อาคารของหมุด'}</span>`; key.dataset.i18nSkip = ''; legend.append(key); }
  const tell = () => { if (!told && !disposed) told = setTimeout(() => { told = 0; const now = layer.features().map(f => f.properties?.place_ids?.join('+') || '').join(); if (now !== drawn && !disposed) { drawn = now; if (key) key.hidden = !now; onChange?.(); } }, 140); };
  // A press on a building belongs to the place nearest to it, and to nothing under it (the family's marks on the event).
  const press = onSelect && (({rowIds, placeIds, event}) => {
    const e = event?.originalEvent || {};
    if (e.__citymeterHandled || e.__citymeterVenueBuildingHandled) return;
    e.__citymeterHandled = e.__citymeterVenueBuildingHandled = true;
    const at = event?.lngLat, ids = new Set(placeIds), near = list.filter(p => ids.has(p.id)).sort((a, b) => (at ? (a.lon - at.lng) ** 2 + (a.lat - at.lat) ** 2 - (b.lon - at.lng) ** 2 - (b.lat - at.lat) ** 2 : 0))[0];
    onSelect({id: near?.id ?? placeIds[0], placeIds, rowIds, event});
  });
  const layer = installPlaceBuildings(map, {layerId: LIT_LAYER, locateSites: false, fetchJSON, beforeId, scene, colors: ink, onError, onSelect: press, onChange: tell});
  function more() {
    if (disposed || shown >= list.length) return;
    shown = Math.min(list.length, shown + STEP);
    layer.update({places: list.slice(0, shown)});
    tell();
    if (shown < list.length) timer = setTimeout(more, 60);
  }
  function update() {
    if (disposed) return;
    const b = map.getBounds(), c = map.getCenter(), view = {west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth(), lon: c.lng, lat: c.lat};
    list = map.getZoom() < minZoom ? [] : nearestFirst(places(view) || [], view, most).map(p => ({rowIds: [p.id], label: '', ...p}));
    const next = list.map(p => p.id).join();
    if (next === sign) return;
    sign = next;
    clearTimeout(timer);
    shown = 0;
    if (list.length) more(); else { layer.update({places: []}); tell(); }
  }
  const moved = () => update();
  map.on('moveend', moved);
  return {update, features: () => layer.features(), rings: () => layer.rings(), stateOf: id => layer.stateOf(id),
    at: point => Boolean(map.getLayer(LIT_LAYER)) && map.queryRenderedFeatures([point.x, point.y], {layers: [LIT_LAYER]}).length > 0,
    dispose() { disposed = true; key?.remove(); clearTimeout(timer); clearTimeout(told); map.off('moveend', moved); layer.dispose(); }};
}
