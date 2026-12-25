/**
 * The family of this demo: routes and lines. Every number of its 3D scene (how see-through the grey buildings are, corner,
 * lift, fade, camera and frame on open) comes from the family's preset in js/shell/scene.js; no page file types one.
 */
import {sceneFor} from './shell/scene.js';
const LINE = sceneFor('line');
/**
 * A route is the subject of this family, a building only its surroundings: near or far, at rest or while a station or a
 * road is open, every grey building is see-through. A near one stands halfway between the preset's quiet tier and its
 * neighbour of an open place, so the city still reads as a city and never competes with the line.
 */
const near = (LINE.greys.rest.city + LINE.greys.open.focus) / 2;
const tiers = Object.freeze({city: LINE.greys.rest.city, focus: near, between: near});
const greys = Object.freeze({rest: tiers, open: tiers});
export const LOOK = Object.freeze({...LINE, greys, grey: (state = 'rest') => greys[state] || greys.rest});
