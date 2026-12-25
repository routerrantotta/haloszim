/**
 * Junos-szerű switch: IRB, routolt port, RSTP-védelmek és LACP (v0.35).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt } from './segito.js';
import { ellenoriz } from '../src/feladat/ellenorzo.js';

const E = 'unit 0 family ethernet-switching';
const port = (f, sw, n) => f.eszkoz(sw).portok.find((p) => p.nev === n);

test('a friss Juniper-feladatok célai még nem teljesülnek', () => {
  for (const azon of ['svi-1', 'routed-1', 'stp-gyak', 'mt-stp-1', 'stp-3', 'etherchannel-1', 'etherchannel-gyak']) {
    const f = feladatTeszt(azon, null, 'juniper');
    let e = null;
    ellenoriz(f, { kesz: (x) => { e = x; } });
    f.lep(300000);
    assert.ok(e.some((x) => !x.ok), azon);
  }
});

test('irb: l3-interface nélkül nem tartozik VLAN-hoz, vele up és látszik a route-ban', () => {
  const f = feladatTeszt('svi-1', null, 'juniper');
  f.sw('MLS1', 'configure', 'set vlans IRODA vlan-id 10', `set interfaces ge-0/0/0 ${E} vlan members IRODA`,
    'set interfaces irb unit 10 family inet address 192.168.10.1/24', 'commit');
  const irb = () => f.eszkoz('MLS1').sviK[0];
  assert.equal(irb().fent, false);
  f.sw('MLS1', 'set vlans IRODA l3-interface irb.10', 'commit');
  assert.equal(irb().fent, true);
  assert.match(f.sw('MLS1', 'run show route').join('\n'), /irb\.10/);
  assert.match(f.sw('MLS1', 'run show interfaces terse').join('\n'), /irb\.10 +up +up +inet +192\.168\.10\.1\/24/);
  f.sw('MLS1', 'delete interfaces irb', 'commit');
  assert.equal(f.eszkoz('MLS1').sviK.length, 0);
});

test('egy porton nem lehet egyszerre ethernet-switching és inet', () => {
  const f = feladatTeszt('svi-1', null, 'juniper');
  const ki = f.sw('MLS1', 'configure', `set interfaces ge-0/0/5 ${E} interface-mode access`,
    'set interfaces ge-0/0/5 unit 0 family inet address 10.0.0.1/30', 'commit');
  assert.match(ki.join('\n'), /cannot be configured together/);
  assert.equal(port(f, 'MLS1', 'ge-0/0/5').routed, false);
});

test('BPDU-védelem: a letiltás a commit után is megmarad, clear error bpdu oldja fel', () => {
  const f = feladatTeszt('mt-stp-1', null, 'juniper');
  f.sw('SW3', 'configure', 'set protocols rstp interface ge-0/0/10 edge', 'set protocols rstp interface ge-0/0/12 edge',
    'set protocols rstp bpdu-block-on-edge', 'commit');
  f.lep(30000);
  const tiltott = () => ['ge-0/0/10', 'ge-0/0/12'].filter((n) => port(f, 'SW3', n).errdisabled);
  assert.ok(tiltott().length >= 1);
  const nev = tiltott()[0];
  f.sw('SW3', 'set system host-name SW3', 'commit');
  assert.equal(port(f, 'SW3', nev).leallitva, true);
  // A védelem kikapcsolása után a feloldás tartós
  f.sw('SW3', 'delete protocols rstp bpdu-block-on-edge', 'commit', `run clear error bpdu interface ${nev}`);
  assert.equal(port(f, 'SW3', nev).errdisabled, null);
  assert.equal(port(f, 'SW3', nev).leallitva, false);
});

test('LACP: device-count nélkül nincs ae, passive–passive nem áll össze', () => {
  const f = feladatTeszt('etherchannel-gyak', null, 'juniper');
  const tagok = (m) => ['set interfaces ge-0/0/22 ether-options 802.3ad ae0', 'set interfaces ge-0/0/23 ether-options 802.3ad ae0',
    `set interfaces ae0 aggregated-ether-options lacp ${m}`];
  for (const n of ['R1', 'R2']) f.sw(n, 'configure', ...tagok('passive'), 'commit');
  assert.equal(port(f, 'R1', 'ae0'), undefined);
  for (const n of ['R1', 'R2']) f.sw(n, 'set chassis aggregated-devices ethernet device-count 1', 'commit');
  f.lep(10000);
  assert.notEqual(port(f, 'R1', 'ge-0/0/22').ecAllapot, 'P');
  f.sw('R1', 'set interfaces ae0 aggregated-ether-options lacp active', 'commit');
  f.lep(10000);
  assert.equal(port(f, 'R1', 'ge-0/0/22').ecAllapot, 'P');
  assert.match(f.sw('R1', 'run show lacp interfaces').join('\n'), /Partner .*Passive/);
  assert.match(f.sw('R1', 'run show interfaces terse').join('\n'), /ge-0\/0\/22\.0 .*aenet +--> ae0\.0/);
});
