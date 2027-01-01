#!/usr/bin/env python3
"""Put a round of public facts into data/transit.json without the research export.

    python3 -I scripts/apply-round.py scripts/rounds/2027-01-01.json [--check]

A round file holds facts read on public pages, each with its page: English names of stations (`names`, by station id, with who
prints that spelling) and the progress of a line being built (`progress`, by line id and measure). The first build
(scripts/build-data.py) reads the export of the research sheet, which is not part of this repository; the sheet holds the same
facts, so the next full build gives the same records.

An English name never replaces one that stands. A Thai name the project has changed (`th`) replaces the one it had (`thWas`), which stays
among the names the search finds (`aka`). A measure replaces the same measure of the same line when its period is later; the line's
headline and its stations follow when the headline is that measure. Nothing else changes.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
args = [a for a in sys.argv[1:] if a != '--check']
path = ROOT / 'data/transit.json'
before = path.read_text(encoding='utf-8')
data, round_ = json.loads(before), json.loads(Path(args[0]).read_text(encoding='utf-8'))
stations, lines = {s['id']: s for s in data['stations']}, {l['id']: l for l in data['lines']}
named = moved = 0
for sid, n in round_['names'].items():
    s = stations.get(sid)
    if s is None:
        sys.exit(f'{sid}: no such station')
    if s.get('nameEn') and s['nameEn'] != n['en']:
        sys.exit(f"{sid}: stands as {s['nameEn']!r}, the round says {n['en']!r}")
    named += s.get('nameEn') != n['en']
    s['nameEn'], s['nameEnFrom'] = n['en'], n['from']
    if n.get('th'):
        if s['name'] not in (n['th'], n['thWas']):
            sys.exit(f"{sid}: stands as {s['name']!r}, the round knows {n['thWas']!r}")
        s['name'], s['aka'] = n['th'], [n['thWas']]
for p in round_['progress']:
    line = lines[p['line']]
    m = next((x for x in line['progressAll'] if x['metric'] == p['metric']), None)
    if m is None:
        sys.exit(f"{p['line']}: no measure {p['metric']!r}")
    if p['period'] < m['period']:
        sys.exit(f"{p['line']}: {p['metric']} stands at a later period")
    moved += (m['value'], m['period']) != (p['value'], p['period'])
    m.update(value=p['value'], period=p['period'], source=p['source'])
    if line['progressMetric'] == p['metric']:
        line.update(progressPercent=p['value'], progressPeriod=p['period'], progressSource=p['source'])
        for s in data['stations']:
            c = s.get('construction')
            if c and p['line'] in s['lineIds'] and c.get('projectMetric') == p['metric']:
                c.update(projectPercent=p['value'], projectPeriod=p['period'], evidence=p['source'] if c.get('evidence') else '')
data['meta']['round'] = {'readOn': round_['readOn'], 'names': len(round_['names']), 'progress': len(round_['progress']), 'file': Path(args[0]).name}
after = json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ('\n' if before.endswith('\n') else '')
if '--check' in sys.argv:
    sys.exit(0 if after == before else 'data/transit.json is not as the round leaves it')
path.write_text(after, encoding='utf-8')
print(f'{named} names, {moved} measures')
