/**
 * citymeter-shell · about how many people live around a point (0.11.0).
 *
 * The register says how many people each subdistrict has; CityMETER · Resident places them in the buildings that should be
 * homes. The packs of Administrative Area (`data/market/homes/<PROVINCE>.json`) hold the result as a grid of cells about
 * 150 m wide, with a margin past the province line, so a circle near the line is counted whole. The figure is an estimate:
 * it says where the registered people should be living, not who is there at an hour, and it is rounded to say so.
 *
 * Pure: no page. js/shell/market.js shows it, js/shell/keep.js compares it.
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
export const HOMES_SCHEMA = 'citymeter-homes/1';
export const homesPath = province => `market/homes/${province}.json`;
const M_DEG = 111320, RAD = Math.PI / 180;

/** Base64 of small whole numbers, seven bits a byte, the last byte of each under 128. */
function numbers(text) {
  const raw = typeof atob === 'function' ? atob(text) : Buffer.from(text, 'base64').toString('binary'), out = [];
  for (let i = 0, v = 0, k = 1; i < raw.length; i++) { const b = raw.charCodeAt(i); v += (b & 127) * k; if (b & 128) k *= 128; else { out.push(v); v = 0; k = 1; } }
  return out;
}

/**
 * homes/<CODE>.json → a grid: {lon, lat, dx, dy, nx, ny, people}. `cells`: for each cell with people, in reading order from
 * the south-west, how many cells after the one before, then its people.
 */
export function decodeHomes(json) {
  if (json?.schema !== HOMES_SCHEMA || !json.cells) throw new Error(`not ${HOMES_SCHEMA}`);
  const {origin: [lon, lat], step: [dx, dy], size: [nx, ny]} = json, people = new Float32Array(nx * ny), list = numbers(json.cells);
  for (let i = 0, at = -1; i + 1 < list.length; i += 2) { at += list[i]; people[at] = list[i + 1] / (json.scale || 1); }
  return {lon, lat, dx, dy, nx, ny, people, asOf: json.asOf || ''};
}

/** People living within `m` metres of a point, by the cells of a grid; a cell on the edge counts by how much of it is inside. null off the grid. */
export function peopleWithin(grid, lon, lat, m) {
  if (!grid) return null;
  const kx = M_DEG * Math.cos(lat * RAD), w = grid.dx * kx, h = grid.dy * M_DEG, half = (w + h) / 4;
  const x0 = Math.floor((lon - m / kx - grid.lon) / grid.dx), x1 = Math.floor((lon + m / kx - grid.lon) / grid.dx), y0 = Math.floor((lat - m / M_DEG - grid.lat) / grid.dy), y1 = Math.floor((lat + m / M_DEG - grid.lat) / grid.dy);
  const cx = Math.floor((lon - grid.lon) / grid.dx), cy = Math.floor((lat - grid.lat) / grid.dy);
  if (cx < 0 || cy < 0 || cx >= grid.nx || cy >= grid.ny) return null;
  let sum = 0;
  for (let y = Math.max(0, y0); y <= Math.min(grid.ny - 1, y1); y++) {
    const dy = (grid.lat + (y + 0.5) * grid.dy - lat) * M_DEG;
    for (let x = Math.max(0, x0); x <= Math.min(grid.nx - 1, x1); x++) {
      const n = grid.people[y * grid.nx + x];
      if (!n) continue;
      const d = Math.hypot((grid.lon + (x + 0.5) * grid.dx - lon) * kx, dy);
      sum += n * Math.max(0, Math.min(1, (m - d) / (2 * half) + 0.5));
    }
  }
  return sum;
}

/** An estimate as it is said: two leading figures from 100 on, tens under it, and “under 10”. */
export function roundPeople(n) {
  if (!Number.isFinite(n)) return null;
  if (n < 10) return 0;
  const step = 10 ** Math.max(1, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / step) * step;
}

/** What people around the places of a dataset look like: the figure at up to `most` of them, sorted, for “more than how many of the others”. */
export function peopleAtPlaces(grid, set, m, most = 600) {
  const out = [], n = set?.n || 0, step = Math.max(1, Math.ceil(n / most));
  for (let i = 0; i < n; i += step) { const v = peopleWithin(grid, set.lon[i], set.lat[i], m); if (v != null) out.push(v); }
  return out.sort((a, b) => a - b);
}
