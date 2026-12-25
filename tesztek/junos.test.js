/**
 * Junos-szerű parancssor: jelölt konfiguráció, commit, rollback, trunk-viselkedés.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt, fut } from './segito.js';
import { ellenoriz } from '../src/feladat/ellenorzo.js';

const E = 'unit 0 family ethernet-switching';

function lab() {
  const f = feladatTeszt('vlan-1', null, 'juniper');
  f.ipk();
  for (const n of ['SW1', 'SW2']) {
    f.sw(n, 'configure', 'set vlans IRODA vlan-id 10', 'set vlans RAKTAR vlan-id 20',
      `set interfaces ge-0/0/0 ${E} vlan members IRODA`, `set interfaces ge-0/0/1 ${E} vlan members 20`,
      `set interfaces ge-0/0/23 ${E} interface-mode trunk`, `set interfaces ge-0/0/23 ${E} vlan members [ IRODA RAKTAR ]`);
  }
  return f;
}

const sw1 = (f) => f.eszkoz('SW1');
const port = (f, n) => sw1(f).portok.find((p) => p.nev === n);

test('a set csak commit után hat', () => {
  const f = lab();
  assert.equal(sw1(f).vlanok[10], undefined);
  assert.equal(port(f, 'ge-0/0/23').mod, 'access');
  assert.ok(f.sw('SW1', 'commit').includes('commit complete'));
  assert.equal(sw1(f).vlanok[10].nev, 'IRODA');
  assert.equal(port(f, 'ge-0/0/0').accessVlan, 10);
  assert.deepEqual(port(f, 'ge-0/0/23').engedett, [10, 20]);
});

test('rollback 1 + commit visszaállítja az előzőt', () => {
  const f = lab();
  f.sw('SW1', 'commit', 'set interfaces ge-0/0/23 disable', 'commit');
  assert.equal(port(f, 'ge-0/0/23').leallitva, true);
  f.sw('SW1', 'rollback 1', 'commit');
  assert.equal(port(f, 'ge-0/0/23').leallitva, false);
});

test('hibás konfiguráció nem érvényesül', () => {
  const f = lab();
  const ki = f.sw('SW1', `set interfaces ge-0/0/5 ${E} vlan members NINCS`, 'commit');
  assert.ok(ki.some((s) => s.includes('No vlan matches vlan tag NINCS')));
  assert.equal(sw1(f).vlanok[10], undefined);
});

test('commit confirmed: megerősítés nélkül visszaáll, megerősítve marad', () => {
  const f = lab();
  f.sw('SW1', 'commit confirmed 1');
  assert.ok(sw1(f).vlanok[10]);
  f.lep(61000);
  assert.equal(sw1(f).vlanok[10], undefined);
  const g = lab();
  g.sw('SW1', 'commit confirmed 1', 'commit');
  g.lep(61000);
  assert.ok(sw1(g).vlanok[10]);
});

test('egyértékű utasítás felülíródik, delete és show | compare', () => {
  const f = lab();
  f.sw('SW1', 'commit', 'set vlans IRODA vlan-id 11');
  const ki = f.sw('SW1', 'show | compare');
  assert.ok(ki.includes('[edit vlans IRODA]'), ki.join('\n'));
  assert.ok(ki.some((s) => /^-\s+vlan-id 10;/.test(s)) && ki.some((s) => /^\+\s+vlan-id 11;/.test(s)), ki.join('\n'));
  assert.ok(f.sw('SW1', 'delete vlans NINCSEN').includes('warning: statement not found'));
});

test('rövidítés, edit, hibajelzés, súgó, Tab, kilépés', () => {
  const f = lab();
  f.sw('SW1', 'commit', 'edit interfaces ge-0/0/2', `set ${E} vlan members IRODA`, 'top', 'commit and-quit');
  assert.equal(port(f, 'ge-0/0/2').accessVlan, 10);
  const mm = f.mm('SW1');
  assert.ok(fut(mm, 'sh conf | display set').includes('set vlans IRODA vlan-id 10'));
  assert.ok(fut(mm, 'show vlanz').some((s) => s.includes('syntax error')));
  assert.ok(mm.sugo('show ').kimenet.some((s) => s.includes('vlans')));
  assert.equal(mm.kiegeszit('conf'), 'configure ');
  fut(mm, 'configure', 'set system host-name X', 'exit');
  assert.ok(mm.prompt().startsWith('Exit with uncommitted'));
  fut(mm, 'yes');
  assert.equal(mm.prompt(), 'root@SW1> ');
});

test('két VLAN a trunkon át: a feladat minden célja teljesül', () => {
  const f = lab();
  for (const n of ['SW1', 'SW2']) f.sw(n, 'commit');
  f.lep(10000);
  let e = null;
  ellenoriz(f, { kesz: (x) => { e = x; } });
  f.lep(120000);
  assert.ok(e && e.every((c) => c.ok), JSON.stringify(e));
});
