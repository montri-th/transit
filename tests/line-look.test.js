/** The look of the family of routes: the station, the rail and the road are the subject, every grey building is see-through and under them. Same file in CityMETER · Transit and CityMETER · Road. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {LOOK} from '../js/look.js';
import {sceneFor} from '../js/shell/scene.js';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const app = read('js/app.js'), scene = read('js/scene.js'), look = read('js/look.js');
const rails = existsSync(new URL('../js/map-light.js', import.meta.url));

test('every grey building is see-through, near or far, at rest or while something is open', () => {
  const preset = sceneFor('place').greys;
  for (const state of ['rest', 'open']) {
    const g = LOOK.grey(state);
    assert.deepEqual(g, LOOK.greys[state]);
    assert.ok(g.focus < 0.5 && g.between < 0.5 && g.city < g.focus, `${state}: ${JSON.stringify(g)}`);
    assert.ok(g.focus > preset.rest.city && g.focus < preset.open.focus, 'between the quiet tier and a neighbour of an open place');
  }
  assert.deepEqual(LOOK.grey('rest'), LOOK.grey('open'));
  assert.equal(LOOK.place.opacity, 1, 'what is opened is opaque');
  assert.doesNotMatch(look.replace(/\/\*[\s\S]*?\*\//g, ''), /\b0?\.\d+/, 'no number of its own: the strengths come from the preset');
});

test('the buildings are drawn by the map, under the lines, and the scene draws the subject only', () => {
  const massing = app.slice(app.indexOf('state.massing = installMassing('), app.indexOf('onResult: result', app.indexOf('state.massing = installMassing(')));
  assert.match(massing, rails ? /beforeId: map\.getLayer\(RAIL_LAYERS\.casing\) \? RAIL_LAYERS\.casing : MASSING_BEFORE/ : /beforeId: map\.getLayer\(ROAD_LAYERS\.casing\) \? ROAD_LAYERS\.casing : MASSING_BEFORE/);
  assert.doesNotMatch(massing, /focusRenderer/);
  assert.doesNotMatch(scene, /setContext|rebuildContext|kind: 'context'/);
  assert.match(scene, /renderer\.clearDepth\(\);/, 'no grey building hides the subject');
  assert.doesNotMatch(app, /setContext\(/);
  if (!rails) assert.match(read('js/map-layers.js'), /const under = \(\) => \['focus-massing-3d', 'city-massing', 'road-casing'\]/, 'context roads that arrive late go under the buildings too');
});

test('the hall of the open station is opaque, in the colour and the light an opened building has on every page', {skip: !rails && 'a page of roads'}, async () => {
  const {lit} = await import('../js/map-light.js');
  assert.match(scene, /b\.userData\.stationIds\.includes\(state\.selectedId\)/, 'from whichever of its lines it was opened');
  assert.match(scene, /function openHall\(\)[^\n]*opacity: LOOK\.place\.opacity/);
  assert.match(app, /open: cssVar\('--map-active-layer'/);
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), wall = n => lit(hex('#D9D7CD'), n, 20, 0, 20)[0], roof = lit(hex('#D9D7CD'), [0, 1, 0], 20, 0, 20);
  roof.forEach((v, i) => assert.ok(Math.abs(v * 255 - [218, 215, 206][i]) <= 1.5, 'read from the map at bearing 28, 25 December 2026'));
  assert.ok(roof[0] > wall([-0.47, 0, 0.88]) && wall([-0.47, 0, 0.88]) > wall([0.47, 0, -0.88]), 'roof, then the wall that faces the reader, then the far wall');
});
