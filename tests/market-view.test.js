// The section “อ่านตลาด” (js/shell/market.js) in this page: its files are loaded, marketView() says what is on screen in
// addresses the packs of CityMETER · Administrative Area hold, and the section is mounted where the panel is written.
// Written by the script that puts the section into every demo: PAGES is this page's own table, the rest is the same everywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'), json = path => JSON.parse(read(path));

/** `world`: the names marketView() uses, around the invented place below. A name the page gives up fails here, on purpose. */
const PAGES = [
  {dir: '', dataset: 'transit', item: 'station', levels: 'PDS', deep: true, other: "another view", mounts: 1, areas: '', modes: {"P": "overview", "D": "area", "S": "sub"},
    centre: false, keeps: {},
    head: true, fold: "", first: '',
    world: w => ({...w.shop, $: () => ({value: w.province}), currentStation: () => { const r = w.record(w.panel.id); return r && {...r, provinceCode: r.province}; }, displayPoint: s => (s.longitude ? [s.longitude, s.latitude] : null), state: {panel: w.panel}})},
];

/** Every area of the packs: a province, its districts, and the subdistricts of each. */
const PACKS = new Set(['TH']), LETTERS = new Map();
for (const line of `10BKK 01:1-12 02:1-4,6 03:1-8 04:1-5 05:2,8 06:1,8 07:1-4 08:1-5 09:5,10 10:1-2 11:1-6 12:3-4 13:1-3 14:1,6 15:1-7 16:1-2 17:1-2,4 18:1-4 19:1-5,7 20:4-7,9 21:5,7 22:1-2,6-10 23:2-3 24:1-2 25:1-4 26:1-2 27:1,4-5 28:1-3 29:1-2 30:1-5 31:1-3 32:1-3 33:1-3 34:1-3 35:1-4 36:2,4-5 37:1-4 38:1-2 39:1-3 40:1-4 41:1-2 42:1-3 43:1-2 44:1-3 45:1-4 46:1-5 47:2-3 48:1-2 49:1-2 50:2-5
11SPK 01:1-4,8,10-17 02:1-8 03:1-4,8-9 04:1-15 05:1-5 06:1-3
12NBI 01:1-10 02:1-9 03:1-6 04:1-8 05:1-7 06:1-12
13PTE 01:1-14 02:1-7 03:1-6 04:1-7 05:1-7 06:1-8 07:1-11
14AYA 01:1-21 02:1-10 03:1-12 04:1-23 05:1-16 06:1-18 07:1-17 08:1-16 09:1-8 10:1-7 11:1-10 12:1-17 13:1-6 14:1-11 15:1-12 16:1-5
15ATG 01:1-14 02:1-9 03:1-8 04:1-15 05:1-7 06:1-15 07:1-5
16LRI 01:1-12,14-25 02:1-9 03:1-10,18,20,22 04:1-12,14,17-19,22 05:1-11 06:1-22 07:1-6 08:1-5 09:1-5 10:1-6 11:1-6
17SBR 01:1-8 02:1-8 03:1-6 04:1-7 05:1-4 06:1-10
18CNT 01:1-9 02:1-7 03:1-4,6-7,11 04:1-7 05:1-8 06:1-2,5-9,11 07:1-4 08:1-3
19SRI 01:1,5-14 02:1-13,15 03:1-18 04:1-6 05:1-9 06:1-9 07:1-4 08:1-4 09:1-9 10:1-12 11:1-2,4-5,7,9 12:1-3 13:1-6
20CBI 01:1-18 02:1-8 03:1-5 04:1-8 05:1-11 06:1-11,13-18,20-22 07:1-8 08:1 09:1-5 10:1-6 11:1-2
21RYG 01:1-15 02:1-3 03:1-13,17-18 04:1-4 05:1-7 06:1-6 07:1-4 08:1-4
22CTI 01:1-11 02:1-12 03:1-9,11-14,24 04:1-2,4,9-10 05:1-4,6,8 06:1-7 07:1-5 08:1-5 09:1-6 10:1-5
23TRT 01:1-14 02:1-3 03:1-8 04:1-5 05:1-3,7 06:1-2 07:1-2
24CCO 01:1-19 02:1,4,8-14 03:1-10 04:1-12 05:1-17 06:1-8 07:1-3 08:1-3,5 09:1-4 10:1-2 11:1-5
25PRI 01:1-13 02:1-14 03:1-6 06:1-9 07:1-9 08:1-10 09:1-4
26NYK 01:1-13 02:1-7 03:1-10 04:1-11
27SKW 01:1-6,8,11 02:1-7 03:1-2,6-7,9 04:1,3,5-6 05:1-11 06:1-13 07:1-4 08:1-4 09:1-3
30NMA 01:1-25 02:1-12 03:1-6 04:1-10 05:1-4 06:1,3-5,7,10-11,13 07:1-10 08:1-13,15,17-18 09:1-9,14 10:1-16 11:1-7 12:1,3-4,6-8,14-15,20,24 13:1,3-4,6-10,13-15,17-18 14:1-7,9-12,16-20 15:1-12 16:1-10 17:1-5,10,14,16-17 18:1-11 19:1-5 20:1-12 21:1-12 22:1-9 23:1-5 24:1-5 25:1-5 26:1-4 27:1-4 28:1-5 29:1-4 30:1-4 31:1-5 32:1-5
31BRM 01:1-6,8,12-14,17-20,22,25-28 02:1-7 03:1-11 04:1,3,5-6,8,13-18,24-27 05:1-10 06:1,3-4,7,10-11 07:1-3,5-8,10,13-16,18-21 08:1-9 09:1-3,6-7,9-10 10:1-16 11:1-6,9-12,14-15 12:1-5 13:1-5 14:1-7 15:1-5 16:1-8 17:1-4 18:1-6 19:1-5 20:1-3 21:1-4 22:1-4 23:1-5
32SRN 01:1-7,9-14,16,18-22,25-26 02:1-9 03:1-10 04:1-9 05:1-18 06:1,4-7,10 07:1-6,9,11,13-16 08:1-7 09:1-15 10:1-2,6-13,15,17 11:1-5 12:1-10 13:1-6 14:1-4 15:1-5 16:1-5 17:1-5
33SSK 01:1-7,11-12,15-16,18-19,21-24,27 02:1-7 03:1-15,20 04:1-3,5-9,11-16,19-21,23-25 05:1-11,13,15,17-18,21-22,24-28 06:1-6 07:1-10 08:1-12 09:1-3,6-15 10:1-8,10-12,14-18,22,24-25 11:1-2 12:1-6 13:1-5 14:1-7 15:1-6 16:1-8 17:1-7 18:1-3 19:1-5 20:1-5 21:1-5 22:1-4
34UBN 01:1,4-5,7-9,11-13,16,19-20 02:1-11 03:1-5 04:1-18 05:1,3-4,7-8,10-13 07:1-2,4,6,8-13,15-17,20-21,23 08:1-6 09:1,3-4,6-7,9,11 10:1-8 11:1-23 12:1-5 14:1-14 15:1-2,4-5,7-8,10-11,15-16,18,20-22,24,26 19:1-2,4-7,9-14,18-19 20:1-6 21:1-6 22:1-9 24:1-4 25:1-6 26:2-6 29:1-3 30:1-4 31:1-4 32:1-4 33:1-4
35YST 01:1-18 02:1-5 03:1-9 04:1-13 05:1-5 06:1-10 07:1-4 08:2-3,5-7,10-14 09:1-5
36CPM 01:1-19 02:1-6 03:1-9 04:1-10,12 05:1-4,7-9,11 06:1-3,5-7,10-11,13 07:1-7 08:1-5 09:1-5 10:1-11 11:1-5 12:1-10 13:1-8 14:1-4 15:1-4 16:1-3
37ACR 01:1-19 02:1-5 03:1-7 04:1-4 05:1-6 06:1-8 07:1-7
38BKN 01:1-12 02:1-7 03:1-7 04:1-9 05:1-6 06:1-4 07:1-5 08:1-3
39NBP 01:1-15 02:1-2,5-7,9-11,13 03:1-10 04:1-12 05:1-8 06:1-5
40KKN 01:1-18 02:1-7 03:1-5 04:1-10 05:1-12 06:1-10 07:1-12 08:1-6 09:1-2,5-7,9-12 10:1-2,5,9-11,13-14,16-17 11:1-4 12:1,3-13 13:1-5 14:1-6 15:1-12 16:1,4-7,10,12-14,16-17 17:1-7,10 18:1-8 19:1-5 20:1-5 21:1-5 22:1-4 23:1-3 24:1-4 25:1-5 29:1-3
41UDN 01:1-21 02:1-7 03:1-8 04:1-4,6-7,9-11,13-16 05:1-6 06:1-2,5-7,9-12,14,17-18 07:1-4 08:1-4 09:1-7 10:1-6 11:1-13 17:1-13 18:1-2,5-7,10,12 19:1-11 20:1-6 21:1-4 22:1-4 23:1-3 24:1-4 25:1-3
42LEI 01:1-14 02:1-4 03:1-8 04:1-6 05:1-10 06:1-5 07:1-6 08:1-6 09:1-6,10-13 10:1,5,7,10 11:1-2,4-6 12:1-5 13:1-4 14:1-3
43NKI 01:1-11,13,16-19 02:1-10 05:1-4,6-9,13,21-22 07:1,3-5 08:1-5 14:1-3 15:1-5 16:1-5 17:1-3
44MKM 01:1-14 02:1-5 03:1-17 04:1-10 05:1,3,5-8,11-12 06:1-2,4-8,10-11,13,15-16,18-20 07:1-10 08:1-5,9-10,12,15-20 09:1-15 10:1-9 11:1-7 12:1-5 13:1-4
45RET 01:1-6,8-10,17-18,20,23-25 02:1-13 03:1-8 04:1-12 05:1-4,6-7,10,15,17,20,22,24 06:1-7,11-15,17 07:1-14 08:1-9 09:1-9 10:1-18 11:1-15 12:1-5 13:1-5 14:1-10 15:1-4 16:1-8 17:1-8 18:1-6 19:1-4 20:1-5
46KSN 01:1-9,11,13,15-17,19-21 02:1-5 03:1-5,8,10-11 04:1-3 05:1-12 06:1-3,6,8,11 07:1-15 08:1-9 09:1-8 10:1-2,5-7,9 11:1-6 12:1-9 13:1-8 14:1-4 15:1-4 16:1-5 17:1-5 18:1-5
47SNK 01:1-4,6-7,9,11-13,15-18,20-21 02:1-5 03:1,3,5 04:1-10 05:1-5 06:1-5 07:1-4 08:1-14 09:1-4 10:1-9 11:1-8 12:1,3-4,6-8,10-17,20-21 13:1-4 14:1-4 15:1-4 16:1-5 17:1-5 18:1-4
48NPM 01:1-15 02:1-8 03:1-6,11-12,14 04:1-4,8-9 05:1-12 06:1-5,7-9 07:1-9,12-13,15 08:1-9 09:1-6 10:1-7 11:1-3 12:1-4
49MDH 01:1-13 02:1-7 03:1-7 04:1-6 05:3-8,11-12,14 06:1-5 07:1-6
50CMI 01:1-16 02:3-7,9 03:1-5,7-8 04:1-7 05:1-14 06:1-13 07:1-11 08:1-5 09:1,3-6,10-12 10:1-7 11:1-11 12:1-8,10,14-15 13:1-6,10-13 14:1-12 15:1-11 16:1-6 17:1-6 18:1-6 19:1-12 20:1-3 21:1-4 22:1-5 23:1-6 24:1-4 25:1-3
51LPN 01:1-13,16-17 02:1-6 03:1-5 04:1-6,8-9 05:1-3 06:1-8,11 07:1-2 08:1-3
52LPG 01:1-19 02:1-5 03:1-9 04:1-4 05:1-10 06:1-7 07:1-8 08:1-8 09:1-4 10:1-8,10-11 11:1-4 12:1-7 13:1-5
53UTT 01:1-17 02:1-5 03:1-5,7-8 04:1-7 05:1-4 06:1-4 07:1-11 08:1-8 09:1-4
54PRE 01:1-20 02:1,4-10,13-15 03:1-9 04:1-12 05:1-5 06:1-8 07:1-7 08:1-6
55NAN 01:1-9,16-17 02:2-6 03:1-4 04:1-7 05:1-6,9-14 06:1-10 07:1-17 08:1-4 09:1-4,8-9 10:1-4 11:1-3 12:1-2,4-5 13:1-3 14:1-7 15:1-2
56PYO 01:1-2,4-8,10-16,18 02:1-7 03:1,6-14 04:1-3 05:1-12 06:1-7 07:1-6 08:1-5 09:1-3
57CRI 01:1-7,11-16,18,20-21 02:2-4,6,8 03:1-5,8,10 04:1-5,9-13 05:1-15 06:1-3,5-6 07:1-6,8,10-13 08:1-6 09:1-6,8-9 10:1-7 11:1-7 12:1-5 13:1-4 14:1-3 15:1-4 16:1-5 17:1-3 18:1-3
58MSN 01:1-6,9 02:1-6 03:1-7 04:1-6,8 05:1-8 06:1-6 07:1-4
60NSN 01:1-17 02:1-9 03:1-12 04:1-9 05:1-13 06:1-5 07:1-10 08:1-10 09:1-8 10:1-11 11:1-10,16-17 12:1-7 13:1,3-5 14:1 15:1-2
61UTI 01:1-14 02:1-10 03:1-5 04:1-10 05:1-9 06:1-7,9-14 07:1-6 08:1-3
62KPT 01:1-7,10-15,17-19 02:1-7 03:1-4 04:3-13 05:1-2,4-9,13,16 06:1-10 07:1-7 08:1-3 09:1-3 10:1-4 11:1-3
63TAK 01:1-9,11-15 02:1-7 03:1-6 04:1-6 05:1-6 06:1-10 07:1-5 08:1-6 09:1-3
64STI 01:1-10 02:1-7 03:1-10 04:1-11 05:1-11 06:1-13 07:1-14 08:1-5 09:1-5
65PLK 01:1-20 02:1-11 03:1-6 04:1-11 05:1-9 06:1-12 07:1-6 08:1-11 09:1-7
66PCT 01:1-13,15,19-20 02:1-4 03:1-7 04:1-13 05:1-9,14 06:1-8,11-13 07:1-3,6-7 08:1-4 09:1-5 10:1-5 11:1-5 12:1-4
67PNB 01:1-17 02:1-6,8-10 03:1-23 04:1-9 05:1-14 06:1-7 07:1-13 08:1-9 09:1-4 10:1-5 11:1-7
70RBR 01:1-22 02:1-6 03:1-2,4,7 04:1-13 05:1-15 06:1-7 07:1-19 08:1-12 09:1-3 10:1-3
71KRI 01:1-11,13,16 02:1-7 03:1-3,5,8-9 04:1-6 05:1-17 06:1-13 07:1-7 08:1-3 09:1-6,11-12 10:1-7 11:1-4 12:1-3 13:1-4
72SPB 01:1-20 02:1-14 03:1-7 04:1-14 05:1-9 06:1-5 07:1-15 08:1-7 09:1-13 10:1-6
73NPT 01:1-25 02:1-15 03:1-24 04:1-8 05:1-15 06:1-16 07:1-3
74SKN 01:1-18 02:1-10 03:1-12
75SKM 01:1-11 02:1-13 03:1-12
76PBI 01:1-24 02:1-10 03:1-4 04:1-9 05:1-7,11-15 06:1-18 07:1-10 08:1-6
77PKN 01:1-6 02:1-4,6-7 03:1-6 04:1-7 05:1-5 06:1-2,4,7-9 07:1-7 08:1-5
80NST 01:1-3,6-8,12-16,18-22 02:1-5 03:1-5 04:1,3-7,9-10,15-16 05:1-5 06:1,3-7,10-13 07:1-11 08:1-4,6-7,9-11,13 09:1-13 10:1-3 11:1-7 12:1-18 13:1-6 14:1-9 15:1-3 16:1-11 17:1-4 18:1-3 19:1-6 20:1-4 21:1-4 22:1-3 23:1-4
81KBI 01:1-3,5-6,11,15-18 02:1-6 03:1-5 04:1-7 05:1-9 06:1-4 07:1-4 08:1-8
82PNA 01:1-9 02:1-3 03:1-5 04:1-7 05:1-8 06:1-3,5 07:1-6 08:1-6
83PKT 01:1-8 02:1-3 03:1-6
84SNI 01:1-11 02:1-13 03:1-4 04:1-7 05:1-3 06:1-9 07:1-6 08:1-3,6-10 09:1-4 10:1-6 11:1-6 12:1-11 13:1-4 14:1-5 15:1-5 16:1-7 17:1-16 18:1-4 19:1-2
85RNG 01:1-9 02:1-7 03:1-5 04:1-7 05:1-2
86CPN 01:1-17 02:1-10 03:1-7 04:1-13 05:1-4 06:1-4 07:1-11 08:1-4
90SKA 01:1-6 02:1-11 03:1-14 04:1-10 05:1-7 06:1-9 07:1-12 08:1-4 09:1-4,9 10:1-9 11:1-5,7-8,11-14,16,18 12:1-4 13:1-4 14:1-4 15:1-11 16:1-4
91STN 01:1-12 02:1-4 03:1-3 04:1-4 05:1-6 06:1-5 07:1-2
92TRG 01:1,4-10,13-15,17-20 02:1-14 03:1-8 04:1-4,7,9-13 05:1-5 06:1-2,5-11,14-17,19-21 07:1-5 08:1-6 09:1-5 10:1-3
93PLG 01:1,3-15 02:1-5 03:1-2,5-7 04:1-3 05:1-2,4-6,8-13,16 06:1-7 07:1-3 08:1-4,6 09:1-3 10:1-4 11:1-4
94PTN 01:1-13 02:1-8,11,13-15 03:1-12 04:1-10 05:1-13 06:1-4 07:1-11 08:1-4 09:1-18 10:1-12 11:1-3 12:1-3
95YLA 01:1-4,6,8-12,14-16,18 02:1-5 03:1-6 04:1-4 05:1-4,6-8 06:1-16 07:1-2 08:1-4
96NWT 01:1-7 02:1-8 03:1-6 04:1-6 05:1-2,6-10 06:1-9 07:1-6 08:1-6 09:1-5 10:1-4 11:1-6 12:1-4 13:1-3`.split('\n')) {
  const [head, ...districts] = line.split(' '), number = head.slice(0, 2), province = head.slice(2);
  PACKS.add(province); LETTERS.set(number, province);
  for (const d of districts) {
    const [code, subs] = d.split(':');
    PACKS.add(`${province}/D/${number}${code}`);
    for (const run of subs.split(',').filter(Boolean)) for (let [a, b = a] = run.split('-').map(Number); a <= b; a++) PACKS.add(`${province}/S/${number}${code}${String(a).padStart(2, '0')}`);
  }
}

/** One invented province: a listing with a point (`item`), one without (`none`), four rows of which three count. */
function world({mode, id = '', level = '', province = ''}) {
  const spot = {item: {longitude: 102.83, latitude: 16.43}, none: {longitude: null, latitude: null}}, has = (r, ...keys) => keys.some(k => Number.isFinite(r?.[k]));
  const like = more => k => (spot[k] ? {id: k, ...spot[k], ...more} : null), short = more => k => (spot[k] ? {id: k, key: k, lon: spot[k].longitude ?? undefined, lat: spot[k].latitude ?? undefined, ...more} : null);
  const tally = (rows, key) => [...rows.reduce((m, r) => m.set(key(r), (m.get(key(r)) || 0) + 1), new Map())], hasPoint = r => has(r, 'longitude', 'lon');
  const row = (name, letters, district, area, counts = true) => ({id: name, brand: counts ? 'A' : '', letters, district, area, mallId: letters === 'KKN' && district === '4001' ? 'SC-1' : '', dup: !counts, licensed: counts});
  const four = [row('a', 'KKN', '4001', '400101'), row('b', 'KKN', '4002', '400201'), row('c', 'CBI', '2001', '200101'), row('d', 'KKN', '4001', '400101', false)], thai = {KKN: 'Khon Kaen', CBI: 'Chon Buri'};
  const sel = {province: province || level ? 0 : -1, district: level ? 0 : -1, unit: -1, sub: level === 'S' ? '400101' : ''};
  const model = {provinces: [{abbr: 'KKN'}, {abbr: 'CBI'}], districts: [{code: '4001', p: 0}, {code: '4002', p: 0}, {code: '2001', p: 1}], rows: four.filter(r => !r.dup).map((r, i) => ({brand: r.brand, d: i, p: r.letters === 'KKN' ? 0 : 1}))};
  return {
    panel: {mode, id}, level, province, tally,
    record: like({province: 'KKN', area: '4001'}), record3: like({province: 'KKN', district: '4001', area: '400101'}), home: like({province: 'KKN', district: '4001'}),
    tower: short({p: 'KKN', d: '4001', s: '400101'}), centre: short({provinceCode: 'KKN', districtCode: '4001', scId: 'SC-1', located: true}),
    district: code => (code === '4001' ? {id: code, province: 'KKN'} : null), sub: code => (code === '400101' ? {id: code, code, province: 'KKN'} : null),
    area: level ? {province: 'KKN', level, code: level === 'D' ? '4001' : '400101'} : null, placed: new Map([['item', {district: '4001', sub: '400101'}], ['none', {district: '4001', sub: ''}], ...four.map(r => [r.id, {district: r.district, sub: r.area}])]),
    rows: four.map(r => ({...r, brand: 'A', province: thai[r.letters]})), rows3: four.map(r => ({...r, province: r.letters, brand: r.brand ? {name: r.brand} : null})), rowsD: four.map(r => ({...r, province: r.letters, area: r.district, brand: {name: 'A'}})),
    codes: {values: () => ({province}), hasPoint},
    places: {currentVenue: () => (mode === 'venue' ? {id: 'uuid-1', province: 'Khon Kaen', point: {...spot.item, externalId: 'SC-1'}} : null), areaById: () => ({properties: {id: 'CMN-1', center: [102.83, 16.43], provinceCode: 'KKN'}})},
    deep: {provinceOfCode: code => LETTERS.get(String(code).slice(0, 2)), openArea: () => (level ? {} : null), areaCode: () => (level === 'S' ? '400101' : '4001')},
    deepState: {selectedArea: level ? '4001' : '', selectedSub: level === 'S' ? '400101' : '', sub: level === 'S' ? '400101' : '', area: {district: level ? '4001' : '', sub: level === 'S' ? '400101' : ''}},
    shop: {$: () => ({value: thai[province] || ''}), provinceByName: n => ({'Khon Kaen': {code: 'KKN'}, 'Chon Buri': {code: 'CBI'}})[n], selectedProvinceCode: () => province, hasPoint, rowById: like({province: 'Khon Kaen', mallId: 'SC-1'})},
    model: {M: () => model, hasPoint, rowByKey: k => ({item: {key: k, lon: 102.83, lat: 16.43, p: 0, d: 0, sub: '400101'}, none: {key: k, p: 0, d: 0, sub: ''}})[k], areaRows: (rows, s) => rows.filter(r => (s.district >= 0 ? r.d === s.district : s.province < 0 || r.p === s.province)),
      trendAt: (m, s) => (s.unit >= 0 ? '' : s.district >= 0 ? `${m.provinces[m.districts[s.district].p].abbr}/D/${m.districts[s.district].code}` : s.province >= 0 ? m.provinces[s.province].abbr : 'TH'), state: {panel: {mode, id}, sel}},
  };
}

/** The areas the page itself lists, as [province, code]; '' where it takes them from Administrative Area's own outlines. */
const byColumn = (t, id, province) => t[id].map((code, i) => [province ? t[province][i] : LETTERS.get(code.slice(0, 2)), code]), byRow = (t, code = 0) => t.rows.map(r => [LETTERS.get(String(r[code]).slice(0, 2)), String(r[code])]);
const OWN = {
  'area-index': () => { const j = json('data/area-index.json'), wrong = j.provinces.filter(p => LETTERS.get(p.code) !== p.id); assert.deepEqual(wrong, []); return [...byColumn(j.areas, 'id'), ...(j.districts ? byColumn(j.districts, 'id') : [])]; },
  restaurant: () => ['areas', 'districts'].flatMap(f => json(`data/${f}.geojson`).features.map(x => [x.properties.province, x.properties.id])),
  shoppingcenter: () => json('data/districts.geojson').features.map(x => [x.properties.province, x.properties.code]),
  model: () => { const j = json('data/areas.json'), wrong = j.provinces.rows.filter(r => LETTERS.get(r[0]) !== r[1]); assert.deepEqual(wrong, []); return byRow(j.districts, j.districts.fields.indexOf('code')); },
  company: () => { const j = json('data/index.json'); return [...byColumn(j.districts, 'code', 'p'), ...byColumn(j.units, 'code', 'p')]; },
  population: () => Object.keys(json('data/areas.json').names).filter(k => k.includes('/')).map(k => [k.slice(0, 3), k.slice(6)]),
  admin: () => { const u = json('data/index.json').units; return u.code.flatMap((c, i) => (u.kind[i] === 'S' ? [[u.province[i], c]] : [])); },
};
const address = (province, code) => `${province}/${String(code).length === 6 ? 'S' : 'D'}/${code}`;

for (const page of PAGES) {
  const app = read(`${page.dir}js/app.js`), html = read(`${page.dir}index.html`), where = `${page.dir}js/app.js`;
  const text = /^function marketView\(\) \{\n[\s\S]*?^\}\n/m.exec(app)?.[0];
  const viewOf = at => {
    const w = world(at), own = page.world(w), names = page.deep ? {...own, ...w.deep, state: {...own.state, ...w.deepState}} : own;
    return new Function(...Object.keys(names), `${text}return marketView();`)(...Object.values(names));
  };
  /** What the page keeps to itself there: its own answer (`answer: false`), the blocks it draws itself (`skip`). */
  const keeps = (v, [answer, skip] = [], what) => assert.deepEqual([v.answer ?? null, v.skip ?? null], [answer ?? null, skip ?? null], `${what}: what the page has itself`);
  const known = (code, what) => assert.ok(PACKS.has(code), `${what}: the packs hold no area ${JSON.stringify(code)}`);

  test(`${page.dataset}: the page loads the section, asks for its own dataset and mounts it where the panel is written`, () => {
    const tag = /src="js\/app\.js\?v=([^"]+)"/.exec(html)?.[1];
    assert.ok(tag, 'the page has a cache tag');
    assert.ok(html.includes(`<link rel="stylesheet" href="market.css?v=${tag}">`), 'index.html links market.css');
    for (const f of ['datasets', 'i18n', 'market', 'trend']) assert.ok(html.includes(`"./js/shell/${f}.js":`) && html.includes(`./js/shell/${f}.js?v=${tag}"`), `the import map names js/shell/${f}.js`);
    assert.match(app, /^import \{createMarket\} from '\.\/shell\/market\.js';$/m);
    assert.deepEqual([...app.matchAll(/createMarket\(\{fetchJSON(?:: \w+)?, dataset: '([a-z]+)'\}\)/g)].map(m => m[1]), [page.dataset], 'one reader, of this dataset');
    assert.ok(text, `${where} has marketView()`);
    assert.equal(app.split('market.mount(').length - 1, page.mounts, 'the section is mounted wherever the panel is written');
    assert.equal(app.split(/market\.mount\([^;]*, marketView\(\)(?:, \{(?:(?:, )?(?:before|after|fold): '[^']+')+\})?\);/).length - 1, page.mounts, 'and every mount asks marketView()');
  });

  test(`${page.dataset}: the strip has the page’s own answer to stand under, and what shows the same people is closed under the section`, () => {
    const own = readdirSync(new URL(`../${page.dir}js/`, import.meta.url)).filter(f => f.endsWith('.js')).map(f => read(`${page.dir}js/${f}`)).join('\n'), written = c => new RegExp(`class="(?:[^"]* )?${c}(?![\\w-])`).test(own);
    assert.ok(written('aha') || written('aha-card'), 'an area has its answer in .aha: without it the strip has no place');
    for (const [, names] of app.matchAll(/marketView\(\), \{[^}\n]*after: '([^']+)'/g)) for (const c of names.split(', ')) assert.ok(written(c.slice(1)), `the place the page names for the strip, ${c}`);
    assert.equal(written('detail-head'), page.head, 'an open place has its heading in .detail-head');
    assert.deepEqual([...app.matchAll(/marketView\(\), \{fold: '([^']+)'\}/g)].map(m => m[1]), page.fold ? Array(page.mounts).fill(page.fold) : [], 'the block of the same people, and no other');
    if (page.first) assert.match(app, new RegExp(`context: \\{docs: new Map\\(\\)[^}\\n]* view: '${page.first}'`), 'the page’s own series begin with one that is not those people');
  });

  test(`${page.dataset}: what is on screen is said in areas the packs hold`, () => {
    const mode = page.modes, brands = v => v.own?.brands?.reduce((n, [, k]) => n + k, 0);
    for (const [name, at, want, rows] of [['the country', {mode: 'overview'}, 'TH', 3], ['a province', {mode: mode.P, id: mode.P === 'overview' ? '' : 'KKN', province: 'KKN'}, 'KKN', 2],
      ...(page.levels.includes('D') ? [['a district', {mode: mode.D, id: '4001', level: 'D', province: 'KKN'}, 'KKN/D/4001', 1]] : []), ...(page.levels.includes('S') ? [['a subdistrict', {mode: mode.S, id: '400101', level: 'S', province: 'KKN'}, 'KKN/S/400101', 1]] : [])]) {
      const v = viewOf(at);
      assert.equal(v?.code, want, name);
      known(v.code, name);
      if (v.own?.brands) assert.equal(brands(v), rows, `${name}: brands are counted over what counts there, and only there`);
      keeps(v, (at.level && page.keeps.below) || page.keeps.area, name);
    }
    if (page.item) {
      const v = viewOf({mode: page.item, id: 'item'}), none = viewOf({mode: page.item, id: 'none'});
      assert.deepEqual([v?.lon, v?.lat], [102.83, 16.43], 'an open place is read round its point');
      known(v.province, 'its province');
      for (const code of [v.district, v.subdistrict].filter(Boolean)) known(address(v.province, code), 'its area');
      if (none?.code) known(none.code, 'a place without a point is read by the area it is known to stand in');
      if (page.keeps.item) keeps(v, page.keeps.item, 'an open place');
    }
    if (page.centre) {
      const inside = v => v.own?.inside, c = viewOf({mode: 'venue', id: 'uuid-1'}), h = viewOf({mode: 'neighborhood', id: 'CMN-1'}), shop = viewOf({mode: page.item, id: 'item'});
      assert.deepEqual([c.lon, c.lat, c.province, c.venueId, c.self], [102.83, 16.43, 'KKN', 'SC-1', false], 'an open centre is read round its point, and is no shop itself');
      assert.deepEqual([h.lon, h.lat, h.province, h.hoodId, h.self], [102.83, 16.43, 'KKN', 'CMN-1', false], 'so is an open neighbourhood');
      if (/isAdditive/.test(text)) assert.deepEqual([inside(c), inside(shop)], [1, 1], 'the page’s own number of its shops in the centre: what enters its totals');
    }
    if (page.other) assert.equal(viewOf({mode: page.other, id: 'x'}), null, 'a view that is no place takes the section away');
  });

  if (page.areas) test(`${page.dataset}: every area the page lists has a pack`, () => {
    const list = OWN[page.areas](), lost = list.map(([p, c]) => address(p, c)).filter(a => !PACKS.has(a));
    assert.ok(list.length >= 90, `${list.length} areas read`);
    assert.deepEqual(lost.slice(0, 5), []);
  });
}

/** As much of a panel as the strip needs: blocks in their order, found by their class or their tag (`h2:` before the name). */
class Block {
  constructor(name = '') { const [tag, rest] = name.includes(':') ? name.split(':') : ['div', name]; Object.assign(this, {tag, className: rest, children: [], dataset: {}, parentElement: null, offsetHeight: 0, style: {setProperty() {}}, classList: {add() {}, toggle() {}}}); }
  get nextElementSibling() { const l = this.parentElement?.children || []; return l[l.indexOf(this) + 1] || null; }
  remove() { const l = this.parentElement?.children; if (l) l.splice(l.indexOf(this), 1); this.parentElement = null; }
  insertBefore(b, ref) { b.remove(); this.children.splice(ref ? this.children.indexOf(ref) : this.children.length, 0, b); b.parentElement = this; }
  after(b) { b.remove(); this.parentElement.insertBefore(b, this.nextElementSibling); }
  contains(b) { for (let x = b; x; x = x.parentElement) if (x === this) return true; return false; }
  matches(s) { return s.split(',').map(x => x.trim()).some(x => (x[0] === '.' ? this.className.split(' ').includes(x.slice(1)) : x === this.tag)); }
  querySelectorAll(s) { return this.children.flatMap(c => [...(c.matches(s) ? [c] : []), ...c.querySelectorAll(s)]); }
  querySelector(s) { return this.querySelectorAll(s)[0] || null; }
  getBoundingClientRect() { return {top: 0, bottom: 0}; }
  closest() { return null; }
  addEventListener() {}
}

test('the strip: right after the page’s own answer, once, and gone with the view', async () => {
  const {createMarket} = await import('../js/shell/market.js'), was = {warn: console.warn, document: globalThis.document, style: globalThis.getComputedStyle};
  console.warn = () => {}; globalThis.document = {createElement: () => new Block(), documentElement: {dataset: {}}, activeElement: null}; globalThis.getComputedStyle = () => ({position: ''}); globalThis.navigator ??= {};
  try {
    const market = createMarket({dataset: PAGES[0].dataset, lang: 'th', wait: 5, fetchJSON: async () => { throw new Error('no network in tests'); }}), panel = new Block('panel-view'); new Block('panel').insertBefore(panel, null);
    const write = (...names) => { for (const c of [...panel.children]) c.remove(); for (const n of names) panel.insertBefore(new Block(n), null); }, order = () => panel.children.map(c => c.className);
    for (const code of ['TH', 'KKN', 'KKN']) { write('lead', 'aha', 'list', 'panel-foot'); market.mount(panel, {code}); assert.deepEqual(order(), ['lead', 'aha', 'mk mk-peek', 'list', 'mk-host', 'panel-foot']); }
    market.mount(panel, {code: 'KKN/D/4001'}); assert.deepEqual(order(), ['lead', 'aha', 'mk mk-peek', 'list', 'mk-host', 'panel-foot'], 'the panel as it was: still one strip');
    assert.match(panel.children[2].innerHTML, /data-mk="read"/, 'it leads to the section');
    write('detail-head', 'list', 'panel-foot'); market.mount(panel, {lon: 102.83, lat: 16.43, province: 'KKN'}); assert.deepEqual(order(), ['detail-head', 'mk mk-peek', 'list', 'mk-host', 'panel-foot'], 'an open place: under its heading');
    const head = new Block('detail-head'); for (const n of ['h2:name', 'p:badges', 'dl:facts']) head.insertBefore(new Block(n), null); write('list', 'panel-foot'); panel.insertBefore(head, panel.children[0]);
    for (let i = 0; i < 2; i++) market.mount(panel, {lon: 102.83, lat: 16.43 + i, province: 'KKN'}); assert.deepEqual([head.children.map(c => c.className), order()], [['name', 'badges', 'mk mk-peek', 'facts'], ['detail-head', 'list', 'mk-host', 'panel-foot']], 'with its facts: between the name and them');
    write('lead', 'list', 'panel-foot'); market.mount(panel, {code: 'TH'}); assert.deepEqual(order(), ['lead', 'list', 'mk-host', 'panel-foot'], 'no answer to stand under: no strip');
    write('aha', 'list', 'panel-foot'); market.mount(panel, {code: 'KKN'}); market.mount(panel, null); assert.deepEqual(order(), ['aha', 'list', 'panel-foot']);
    await new Promise(r => setTimeout(r, 20));
  } finally { console.warn = was.warn; globalThis.document = was.document; globalThis.getComputedStyle = was.style; }
});
