/**
 * No link to GitHub on the page or in the documents it opens (owner, 25 December 2026). The same bytes in every demo.
 * A source kept on GitHub is named in words. The repository of the demo stays in handoff/product-brief.json, for tools.
 */
import assert from 'node:assert/strict';
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {test} from 'node:test';

const at = p => new URL(`../${p}`, import.meta.url), read = p => readFileSync(at(p), 'utf8');
const pages = ['', 'industrialestate/'].filter(p => existsSync(at(`${p}index.html`)));
const GITHUB = /\/\/(?:[\w-]+\.)*github(?:usercontent)?\.com/i;

test('the page has no link to GitHub', () => {
  for (const p of pages) {
    const html = read(`${p}index.html`);
    assert.ok(!GITHUB.test(html), `${p}index.html`);
    assert.ok(!/GitHub\s*<\/a>/i.test(html), `${p}index.html`);
  }
});

test('no module draws one, and an address that comes with the data is checked for it', () => {
  for (const p of pages) for (const f of readdirSync(at(`${p}js/`)).filter(name => name.endsWith('.js'))) {
    const code = read(`${p}js/${f}`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/^\s*repository: ['"][^'"]*['"],?$/gm, '');
    assert.ok(!GITHUB.test(code), `${p}js/${f}`);
    for (const m of code.matchAll(/u\.protocol === 'https:'[^\n;]*\? u\.href/g)) assert.match(m[0], /github\(usercontent\)\?/, `${p}js/${f}: ${m[0]}`);
  }
});

test('the documents the page opens have no link to our repositories', () => {
  for (const p of pages) for (const f of ['PRODUCT_STATEMENT.md', 'DATA_METHOD.md', 'llms.txt']) {
    if (existsSync(at(p + f))) assert.ok(!/github\.com\/montri-th/i.test(read(p + f)), p + f);
  }
});
