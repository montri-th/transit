/**
 * CityMETER · Transit · the light of the map, for a building this page draws itself in three.js: the hall of the open
 * station has the tones an opened building has on every other page. Pure.
 */
import {LOOK} from './look.js';

/**
 * The colour of a face as the map lights an extrusion (js/shell/map-style.js: white light of strength 0.32 at [1.15, 205°,
 * 38°], turning with the view), so that a grey building of this scene reads as the grey buildings of every other page.
 * `rgb` is the grey of the family (0…1), `normal` the face in the scene, `y` the height of the vertex on a building from
 * `base` to `top`.
 */
export const LIGHT = Object.freeze({strength: 0.32, position: [1.15, 205, 38], ambient: 0.03});
const [R, AZ, POLAR] = [LIGHT.position[0], (LIGHT.position[1] * Math.PI) / 180, (LIGHT.position[2] * Math.PI) / 180];
const FROM = {east: R * Math.sin(AZ) * Math.sin(POLAR), up: R * Math.cos(POLAR), south: -R * Math.cos(AZ) * Math.sin(POLAR)};
const WALL_MIN = 0.7 + 0.28 * (1 - LIGHT.strength);
export function lit(rgb, [nx, ny, nz], y, base, top, bearing = LOOK.open.bearing) {
  const a = (bearing * Math.PI) / 180, lx = FROM.east * Math.cos(a) - FROM.south * Math.sin(a), lz = FROM.east * Math.sin(a) + FROM.south * Math.cos(a);
  const value = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722, away = 1 - LIGHT.strength;
  let k = away + (Math.max(1 - value + LIGHT.strength, 1) - away) * Math.min(1, Math.max(0, nx * lx + ny * FROM.up + nz * lz));
  if (Math.abs(ny) < 0.5) k *= Math.min(1, Math.max(WALL_MIN, ((y > base + 0.01 ? 1 : 0) + base) * Math.sqrt(top / 150)));   // walls darken to the ground
  return rgb.map(v => Math.min(1, (v + LIGHT.ambient) * k));
}
