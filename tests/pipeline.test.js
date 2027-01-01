/**
 * TS-23: stations on the way (js/pipeline.js). Every target text of the data is read into what the source states —
 * a target, an expectation or a contract completion — never an opening date and never the sheet's shorthand; the
 * section counts the selection's stations, draws each line from its start to the data's date, then dashed to the
 * years its sources state; the line panel names each kind once. Reads the published data/transit.json.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TARGET_WORDS, KIND_WORD, targetsOf, saidText, targetFacts, buildPipeline, pipelineSection} from '../js/pipeline.js';
import {summarize} from '../js/model.js';
import {searchEntries} from '../js/find.js';
import {buildLineProfile, buildStationDetail} from '../js/profile-model.js';
import {renderLine, renderOverview, renderStation} from '../js/panel.js';

const data = JSON.parse(readFileSync(new URL('../data/transit.json', import.meta.url), 'utf8'));
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const RAW = /target|forecast|completion|expectation|DRT|PDMO|contract\d/i;

test('every target text of the data has a reading: a new phrasing fails here instead of reaching the page raw', () => {
  const texts = new Set([...data.lines.map(l => l.target), ...data.stations.map(s => s.construction?.target)].filter(t => String(t || '').trim()));
  for (const t of texts) assert.ok(targetsOf(t).length, `no reading for “${t}” — add it to TARGET_WORDS`);
  assert.deepEqual(Object.keys(KIND_WORD), ['target', 'expected', 'contract']);
  assert.ok(Object.values(KIND_WORD).every(w => !/เปิด/.test(w)), 'no kind is called an opening');
  for (const items of Object.values(TARGET_WORDS)) for (const t of items) assert.ok(t.year >= 2570 && t.year <= 2580 && KIND_WORD[t.kind], JSON.stringify(t));
  assert.deepEqual(targetsOf('ไม่รู้จัก'), [], 'an unknown text is left out, never shown raw');
});

test('the 32 stations of Ban Phai–Nakhon Phanom carry a contract completion, never a target or an opening', () => {
  const l = data.lines.find(x => x.id === 'SRT_BANPHAI_NAKHONPHANOM');
  assert.equal(data.stations.filter(s => s.lineIds.includes(l.id)).length, 32);
  assert.equal(saidText(targetsOf(l.target)), 'กำหนดเสร็จตามสัญญา สัญญาที่ 1 2572 · สัญญาที่ 2 2571');
  const facts = targetFacts(l.target);
  assert.ok(facts.includes('<dt>กำหนดเสร็จตามสัญญา</dt>') && !facts.includes('เป้าหมาย') && !/เปิด/.test(facts));
  const byId = new Map(data.stations.map(s => [s.id, s]));
  const html = renderLine(buildLineProfile(l, data.stations, {stationById: byId, lineById: new Map(data.lines.map(x => [x.id, x])), systems: data.systems}));
  assert.ok(text(html).includes('กำหนดเสร็จตามสัญญา สัญญาที่ 1 (บ้านไผ่–หนองพอก) 2572 สัญญาที่ 2 (หนองพอก–สะพานมิตรภาพ 3) 2571'), text(html).slice(0, 400));
  assert.ok(!RAW.test(text(html)) && !/วันเปิด/.test(text(html)), 'no shorthand and no opening date in the line panel');
});

test('a station being built: an English name with who spells it so, and its targets in words, never the shorthand of the sheet', () => {
  const byId = new Map(data.stations.map(s => [s.id, s])), lineById = new Map(data.lines.map(x => [x.id, x]));
  const building = data.stations.filter(s => s.id.startsWith('CONSTCAT:'));
  assert.equal(building.length, 110);
  for (const s of building) {
    assert.ok(/^[A-Z][A-Za-z0-9 ().'-]+$/.test(s.nameEn), `${s.id}: ${s.nameEn}`);
    assert.ok(['operator', 'press', 'rtgs'].includes(s.nameEnFrom), s.id);
    const t = text(renderStation(buildStationDetail(s, {stationById: byId, lineById}), {lineById}));
    assert.ok(!RAW.test(t.replace(s.nameEn, '')) && !/วันเปิดจริง/.test(t), `${s.id}: ${t.slice(0, 400)}`);
    assert.equal(t.includes('ถอดเสียงจากชื่อไทย'), s.nameEnFrom === 'rtgs', s.id);
  }
  const renamed = building.filter(s => s.aka);
  assert.deepEqual(renamed.map(s => `${s.aka[0]} → ${s.name}`).sort(), ['กลางบางซื่อ → กลางกรุงเทพอภิวัฒน์', 'บ้านป่าซาง → ชุมทางบ้านป่าซาง', 'บ้านสันป่าเหียง → สันป่าเหียง', 'บ้านหนองแวงไร่ → ชุมทางหนองแวงไร่'].sort());
  const found = [...searchEntries({data})].find(e => e.id === renamed[0].id);
  assert.deepEqual(found.aka, renamed[0].aka, 'the former name still finds the station');
});

test('the section: the selection\'s counts, one row per line under construction, the stated years in the sources\' words', () => {
  const p = buildPipeline(data.stations, data.lines, {asOf: data.meta.asOf});
  assert.equal(p.rows.length, 7);
  assert.equal(p.rows.reduce((n, r) => n + r.construction, 0), 106);
  assert.equal(p.rows.reduce((n, r) => n + r.unverified, 0), 4);
  assert.deepEqual([p.from, p.to], [2560, 2575]);
  const summary = summarize(data.stations, data.lines, data.complexes);
  const html = pipelineSection(p, summary);
  const t = text(html);
  assert.ok(t.includes('195 เปิดให้บริการ · 106 กำลังก่อสร้างใน 7 โครงการ · 4 ยังยืนยันไม่ได้'), t.slice(0, 200));
  assert.ok(t.includes('ส้ม (ตก) สถานีใหม่ 11 เริ่ม 31 ก.ค. 2567 · เป้าหมาย ก.ค. 2573'));
  assert.ok(t.includes('เป้าหมาย 2573 (กรมการขนส่งทางราง 27 ก.ค. 2569) · คาดว่า 2574 (สำนักงานบริหารหนี้สาธารณะ 2 ก.ค. 2569)'));
  assert.equal((html.match(/class="pipeline-row"/g) || []).length, 7);
  assert.equal((html.match(/class="pipeline-mark is-/g) || []).length - 3, 8, 'a mark per stated date (plus the three of the key)');
  assert.ok(!RAW.test(t) && !/วันเปิด|จะเปิด|เปิดใช้/.test(t), 'no shorthand, no opening date');
  assert.ok(html.indexOf('data-action="select-line"') > 0, 'each row opens its line');
  const mapkabao = p.rows.find(r => r.line.id === 'SRT_MAPKABAO_CHIRA');
  assert.deepEqual(mapkabao.targets, [], 'a line whose sources state no date shows none');
});

test('a selection without a station under construction shows no section; the overview places it after the line ranking', () => {
  const operating = data.stations.filter(s => s.status === 'operating');
  assert.equal(pipelineSection(buildPipeline(operating, data.lines, {asOf: data.meta.asOf}), summarize(operating, data.lines, data.complexes)), '');
  const summary = summarize(data.stations, data.lines, data.complexes);
  const pipeline = pipelineSection(buildPipeline(data.stations, data.lines, {asOf: data.meta.asOf}), summary);
  const html = renderOverview({insight: null, summary, lineRanking: [{id: 'MRT_BLUE', name: 'MRT สายสีน้ำเงิน', stations: 38, status: 'operating'}], provinces: [], asOf: data.meta.asOf, pipeline});
  assert.ok(html.indexOf('line-rank-title') < html.indexOf('pipeline-title') && html.indexOf('pipeline-title') < html.indexOf('panel-foot'));
});
