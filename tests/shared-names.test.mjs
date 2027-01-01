// Every page of the wallet sits in one document, so a page that wires up "every button with this name" also rewires
// another page's buttons when they share the name. That broke Reply and Done on Today. Names bound page-wide must be unique.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
const root = new URL('../', import.meta.url), files = readdirSync(root).filter((f) => /^fran-.*\.js$/.test(f)).map((f) => [f, readFileSync(new URL(f, root), 'utf8')]);
const bound = (src) => [...src.matchAll(/document\.querySelectorAll\((['"`])(.*?)\1\)\.forEach/g)].flatMap((m) => m[2].split(',')).map((s) => /^\s*\[data-([a-z-]+)[^\]]*\]\s*$/.exec(s)?.[1]).filter(Boolean);
// The data itself is a name two files share on purpose: the first file wires up buttons the second one prints for it.
const MEANT = new Set(['fran-concierge.js ready-package', 'fran-workspace.js import']);

test('no page wires up buttons that belong to another page', () => {
  const clashes = files.flatMap(([f, src]) => [...new Set(bound(src))].filter((n) => !MEANT.has(`${f} ${n}`)).flatMap((n) => files.filter(([g, other]) => g !== f && new RegExp(`(?<!\\[)data-${n}(=|["'> ])`).test(other)).map(([g]) => `${f} takes [data-${n}] from ${g}`)));
  assert.deepEqual(clashes, []);
});
test('Today’s cards keep their own Reply and Done: deadlines only wires its own buttons', () => {
  const life = files.find(([f]) => f === 'fran-lifecycle.js')[1], desk = files.find(([f]) => f === 'fran-desk.js')[1];
  assert.match(desk, /data-task="/);assert.match(life, /'#fw-entity \[data-task\]\[data-complete\]'/);assert.ok(!bound(life).includes('task'));
  assert.match(life, /data-task="[^"]*" data-complete="/);
});
