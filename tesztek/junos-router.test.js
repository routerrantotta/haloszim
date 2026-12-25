/** Juniper (Junos-szerű) router: commit-ellenőrzés, show route, preferencia, OSPF-újraindítás. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ujJunosRouter } from '../src/modell/junos-router.js';
import { munkamenetKeszit } from '../src/gyartok/index.js';
import { Ora } from '../src/mag/ido.js';
import { fut } from './segito.js';

function router(...sorok) {
  const r = ujJunosRouter({ hostname: 'R1' });
  const mm = munkamenetKeszit(r, new Ora());
  fut(mm, 'configure', ...sorok);
  return { r, mm };
}

test('a beállítás csak commit után él', () => {
  const { r, mm } = router('set interfaces ge-0/0/0 unit 0 family inet address 10.0.0.1/24');
  assert.equal(r.portok[0].ip, '');
  fut(mm, 'commit');
  assert.equal(r.portok[0].ip, '10.0.0.1');
  assert.equal(r.portok[0].maszk, '255.255.255.0');
});

test('commit-hibák: unit vlan-tagging nélkül, hiányzó policy, két cím', () => {
  const { r, mm } = router('set interfaces ge-0/0/0 unit 10 vlan-id 10', 'set protocols ospf export NINCS',
    'set interfaces ge-0/0/1 unit 0 family inet address 10.0.0.1/24', 'set interfaces ge-0/0/1 unit 0 family inet address 10.0.1.1/24');
  const ki = fut(mm, 'commit').join('\n');
  assert.match(ki, /configuration check-out failed/);
  assert.match(ki, /Only unit 0/);
  assert.match(ki, /referenced but not defined/);
  assert.match(ki, /egy IPv4-cím/);
  assert.equal(r.ospf, null);
});

test('statikus útvonal: preferencia 5, a tartalék saját preferenciával', () => {
  const { r, mm } = router('set routing-options static route 0.0.0.0/0 next-hop 10.0.0.2',
    'set routing-options static route 0.0.0.0/0 qualified-next-hop 10.0.0.3 preference 7', 'commit');
  assert.deepEqual(r.statikus.map((s) => [s.kovetkezo, s.ad]), [['10.0.0.2', 5], ['10.0.0.3', 7]]);
  assert.match(fut(mm, 'show routing-options').join('\n'), /qualified-next-hop 10\.0\.0\.3 \{/);
});

test('OSPF: terület rövid alakban, a stub alapútvonalhoz default-metric kell', () => {
  const { r, mm } = router('set protocols ospf area 1 interface ge-0/0/0', 'set protocols ospf area 1 stub', 'commit');
  assert.equal(r.ospf.teruletek[1].alapKoltseg, null);
  assert.deepEqual([r.portok[0].ospf.terulet, r.portok[0].ospf.prioritas], [1, 128]);
  fut(mm, 'set protocols ospf area 0.0.0.1 stub default-metric 10', 'commit');
  assert.equal(r.ospf.teruletek[1].alapKoltseg, 10);
});
