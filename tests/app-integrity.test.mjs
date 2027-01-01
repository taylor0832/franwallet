// Every top-level page stays loadable: each local asset it references exists, and each
// classic script it runs at least compiles. Module scripts are left to the browser tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const APP_PAGES = fs.readdirSync('.').filter(f => f.endsWith('.html')).sort();
// Assets a page may reference without shipping them, each with the reason.
const OPTIONAL = {
};
const read = f => fs.readFileSync(f, 'utf8');
const localRefs = html => [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)=["']([^"']+)["'][^>]*>/g)]
  .map(m => m[1].split(/[?#]/)[0])
  .filter(u => u && !/^(?:[a-z]+:|\/\/|#|data:)/i.test(u));

for (const page of APP_PAGES) {
  if (!fs.existsSync(page)) continue;
  const html = read(page);
  test(`${page}: every local script and stylesheet exists`, () => {
    const missing = [...new Set(localRefs(html))].filter(f => !fs.existsSync(f.replace(/^\//, '')) && !OPTIONAL[f]);
    assert.deepEqual(missing, [], `${page} references missing files`);
  });
  test(`${page}: every inline script compiles`, () => {
    // Only scripts a browser runs as classic scripts: modules and data blocks (JSON, templates) are skipped.
    const blocks = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)]
      .filter(m => { const t = m[1].match(/\btype=["']([^"']*)["']/i)?.[1].toLowerCase(); return !t || /^(?:text|application)\/(?:java|ecma)script$/.test(t); });
    blocks.forEach((m, i) => assert.doesNotThrow(() => new vm.Script(m[2], { filename: `${page}#inline-${i}` }), `${page} inline script ${i}`));
  });
  test(`${page}: every referenced local script compiles`, () => {
    for (const f of new Set(localRefs(html).filter(f => f.endsWith('.js') && fs.existsSync(f)))) {
      assert.doesNotThrow(() => new vm.Script(read(f), { filename: f }), f);
    }
  });
}

test('no page references a script twice', () => {
  for (const page of APP_PAGES.filter(p => fs.existsSync(p))) {
    const js = localRefs(read(page)).filter(f => f.endsWith('.js'));
    const dupes = js.filter((f, i) => js.indexOf(f) !== i);
    assert.deepEqual(dupes, [], page);
  }
});
