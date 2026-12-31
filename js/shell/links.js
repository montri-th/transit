/**
 * citymeter-shell · the short, lasting link of a view (0.11.0).
 *
 *   https://citymeter.pages.dev/<kind>/<demo>/<id>[/<any words>]
 *
 * Seven kinds, one for each thing people send each other:
 *   brand     /brand/apparel/uniqlo            a brand and where its outlets are
 *   group     /group/restaurant/<id>           a company or group and its places
 *   place     /place/hotel/<id>                one place of a register: a shop, a hotel, a school, a listing …
 *   venue     /venue/SC-001245                 a shopping centre; /venue/apparel/<id> its shops of one kind
 *   campus    /campus/<id>                     a campus of a university
 *   district  /district/CMN-TH-0001            a commercial neighbourhood; /district/bank/<id> what one demo finds there, or a
 *                                              neighbourhood of that demo's own kind of business (an id Z…, js/shell/zones.js)
 *   area      /area/BKK/D/1039                 a province, district, subdistrict or local authority, in the page that has a view of it; /area/hotel/KKN one demo of it
 * The id is the register's stable key, so a link keeps working when a name changes; words after the id are for the
 * reader's eye only and are never read. The site answers a short link with the demo's own address (`toQuery`), and the
 * demo writes the short link of what it shows (`permalink`). A view with filters of its own has no short link: its full
 * address is the link, on the same site.
 *
 * Pure: no page, no network. The site's own server code reads this same file.
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {splitRef} from './url.js';
import {parseAt, formatAt} from './area-path.js';

export const SITE = 'https://citymeter.pages.dev';
export const LINK_KINDS = Object.freeze(['brand', 'group', 'place', 'venue', 'campus', 'district', 'area']);

/** The demo a kind means when the link names none. */
const HOME = Object.freeze({venue: 'shoppingcenter', campus: 'university', district: 'commercialdistrict', area: 'administrativearea'});
/** Administrative Area has a view of provinces, local authorities and the khwaeng of Bangkok; every other district and subdistrict opens in Population. */
const homeOf = (kind, at = null) => (kind === 'area' && at && (at.kind === 'D' || (at.kind === 'S' && at.province !== 'BKK')) ? 'population' : HOME[kind]);
/** The `e` kind that `place` stands for in each demo (a demo not listed: `store`). */
export const MAIN_ITEM = Object.freeze({hotel: 'hotel', hospital: 'facility', school: 'school', office: 'office', governmentoffice: 'office', factory: 'factory',
  industrialestate: 'estate', condominium: 'record', housingestate: 'site', artsedutainment: 'place', park: 'park', temple: 'place', marketfoodcourt: 'place',
  touristdestination: 'attraction', shophouserent: 'listing', shophousesale: 'listing', shoppingcenter: 'venue', transit: 'station', university: 'site',
  landexpropriation: 'decree', company: 'building', road: 'section', landsale: 'listing', condosale: 'listing', condorent: 'listing', housesale: 'listing'});
/** Where a demo keeps its brand or its group when that is a filter and no `n`: demo → parameter. */
const BRAND_FILTER = Object.freeze({grocery: 'f.brand', fitness: 'f.brand', pharmacy: 'f.brand', restaurant: 'f.brand', hotel: 'f.brand'});
const GROUP_FILTER = Object.freeze({shoppingcenter: 'f.operator', hotel: 'f.chain', factory: 'f.group'});
/** Parameters that change how a view is drawn, never what it is about: a short link leaves them out. */
const LOOKS = new Set(['d', 'lang', 'v3d', 'cam', 'camx', 'view', 'focus', 'lean', 'retry']);

/** The id of a neighbourhood of one kind of business: Z and the place in eight letters. */
const ZONE = /^[ZA][0-9a-z]{8}$/;      // Z… a neighbourhood of one kind of business, A… a place of shops outside the registry of neighbourhoods (Commercial District)
const main = demo => MAIN_ITEM[demo] || 'store';
/** An id in a path: letters of every script are escaped, “:” and “,” stay as they are. */
const seg = text => encodeURIComponent(text).replace(/%3A/gi, ':').replace(/%2C/gi, ',');
const unseg = text => { try { return decodeURIComponent(text); } catch { return text; } };

/** Words for the end of a link: Latin letters and digits only, at most 48, '' when there are too few to read. */
export function slugOf(name) {
  const s = String(name || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '');
  return s.length >= 3 ? s : '';
}

/**
 * What an address of the shared grammar is about: {kind, id, item} — the open place first, then the network, then the
 * neighbourhood, then the area; `rest` names the filters that a short link cannot say. null for a start page.
 */
export function subjectOf(demo, search) {
  const q = new URLSearchParams(String(search || '').replace(/^\?/, '')), used = new Set(LOOKS);
  const take = (...keys) => { for (const k of keys) used.add(k); };
  const brandKey = BRAND_FILTER[demo], groupKey = GROUP_FILTER[demo], e = splitRef(q.get('e')), n = splitRef(q.get('n')), at = parseAt(q.get('at')), hood = q.get('f.neighborhood');
  const zone = q.get('z');
  let out = null;
  if (ZONE.test(zone || '')) {
    // A neighbourhood of this kind of business lies over the view it was opened from: it is the subject.
    take('z', 'e', 'at', 'n', 'f.neighborhood', 'f.province', brandKey, groupKey);
    out = {kind: 'district', id: zone};
  } else if (e) {
    // What is open is the subject: the area and the network the reader came through are only the way there.
    take('e', 'at', 'n', 'f.neighborhood', 'f.province', brandKey, groupKey);
    out = e.kind === 'venue' || (demo === 'restaurant' && e.kind === 'land') ? {kind: 'venue', id: e.id} : demo === 'university' && e.kind === 'site' ? {kind: 'campus', id: e.id}
      : demo === 'university' && e.kind === 'uni' ? {kind: 'group', id: e.id} : e.kind === main(demo) ? {kind: 'place', id: e.id} : {kind: 'place', id: e.id, item: e.kind};
  } else if (n && (n.kind === 'brand' || n.kind === 'company')) { take('n'); out = {kind: n.kind === 'brand' ? 'brand' : 'group', id: n.id}; }
  else if (brandKey && q.get(brandKey)) { take(brandKey); out = {kind: 'brand', id: q.get(brandKey)}; }
  else if (groupKey && q.get(groupKey) && demo !== 'factory') { take(groupKey); out = {kind: 'group', id: q.get(groupKey)}; }
  else if (hood) { take('f.neighborhood', 'f.province', 'at'); out = {kind: 'district', id: hood}; }
  else if (at) { take('at'); if (at.kind !== 'P') take('f.province'); out = {kind: 'area', id: formatAt(at)}; }
  const rest = [...new Set(q.keys())].filter(k => !used.has(k) && q.get(k));
  return out ? {...out, rest} : rest.length ? {kind: '', id: '', rest} : null;
}

/** The link to send for the view on screen: short when the view is one thing, the full address on the site when filters shape it. */
export function permalink(demo, search, {site = SITE, name = '', lang = 'th'} = {}) {
  const s = subjectOf(demo, search), tail = lang === 'en' ? '?lang=en' : '';
  if (!s) return `${site}/${demo}/${tail}`;
  if (s.rest.length || s.item || !s.kind) {
    const q = new URLSearchParams(String(search || '').replace(/^\?/, ''));
    for (const k of ['cam', 'camx', 'v3d', 'lean', 'retry']) q.delete(k);
    return `${site}/${demo}/?${[...q].map(([k, v]) => `${encodeURIComponent(k)}=${seg(v).replace(/%2F/gi, '/')}`).join('&')}`;
  }
  const where = homeOf(s.kind, s.kind === 'area' ? parseAt(s.id) : null) === demo ? '' : `/${demo}`;
  if (s.kind === 'area') return `${site}/area${where}/${s.id}${tail}`;
  const words = slugOf(name);
  return `${site}/${s.kind}${where}/${seg(s.id)}${words && words !== s.id.toLowerCase() ? `/${words}` : ''}${tail}`;
}

/** The picture of a shared link, on the same site: '/og/venue/shoppingcenter/SC-001245.png'; a view shaped by filters has its demo's own. */
export function picturePath(demo, search, lang = 'th') {
  const s = subjectOf(demo, search), en = lang === 'en' ? '.en' : '';
  return s && s.kind && !s.item ? `/og/${s.kind}/${demo}/${s.kind === 'area' ? s.id : seg(s.id)}${en}.png` : `/og/demo/${demo}${en}.png`;
}

/**
 * A short link's path → the demo and its address: '/venue/SC-001245/centralworld' → {demo: 'shoppingcenter', query:
 * 'e=venue:SC-001245'}. `demos`: the paths of the demos on the site. null when the path is no short link.
 */
export function toQuery(path, demos) {
  const parts = String(path || '').split('/').filter(Boolean).map(unseg), kind = parts.shift();
  if (!LINK_KINDS.includes(kind) || !parts.length) return null;
  // As far as the words of the path make an area: what follows is for the eye.
  const known = new Set(demos), named = known.has(parts[0]) ? parts.shift() : '', at = kind === 'area' && parts.length ? parseAt(parts.slice(0, 3).join('/')) || parseAt(parts[0]) : null, demo = named || homeOf(kind, at);
  if (!demo || !known.has(demo) || !parts.length) return null;
  const q = new URLSearchParams();
  if (kind === 'area') {
    if (!at) return null;
    q.set('at', formatAt(at));
  } else {
    const id = parts[0];
    if (kind === 'brand') BRAND_FILTER[demo] ? q.set(BRAND_FILTER[demo], id) : q.set('n', `brand:${id}`);
    if (kind === 'group') demo === 'university' ? q.set('e', `uni:${id}`) : GROUP_FILTER[demo] ? q.set(GROUP_FILTER[demo], id) : q.set('n', `company:${id}`);
    if (kind === 'place') q.set('e', `${main(demo)}:${id}`);
    // Restaurants keeps two sets of places: its own sheet (RV-, RX-) and the centres of the Land set.
    if (kind === 'venue') q.set('e', `${demo === 'restaurant' && !/^R[VX]-/.test(id) ? 'land' : 'venue'}:${id}`);
    if (kind === 'campus') q.set('e', `site:${id}`);
    if (kind === 'district') q.set(ZONE.test(id) ? 'z' : 'f.neighborhood', id);
  }
  return {demo, kind, query: [...q].map(([k, v]) => `${k}=${seg(v).replace(/%2F/gi, '/')}`).join('&')};
}
