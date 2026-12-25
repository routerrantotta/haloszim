import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt, fut } from './segito.js';
import { junosRegex, junosSzur } from '../src/mag/junos-hazirend.js';

test('Junos AS_PATH-kifejezés: a teljes útra illeszkedik, AS-számonként', () => {
  assert.ok(junosRegex('()').test(''));
  assert.ok(!junosRegex('()').test(' 65001'));
  assert.ok(junosRegex('65001 .*').test(' 65001 65002'));
  assert.ok(!junosRegex('65001').test(' 650011'));
});

test('házirend nélkül BGP-útvonal átmegy, más forrás nem', () => {
  const r = {};
  const u = { halozat: 0, hossz: 24, asPath: [] };
  assert.ok(junosSzur(r, '', { ...u, protokoll: 'bgp' }));
  assert.equal(junosSzur(r, '', { ...u, protokoll: 'direct' }), null);
});

test('external csoportban kötelező a peer-as, és AS-szám nélkül nincs commit', () => {
  const f = feladatTeszt('bgp-1', null, 'juniper');
  const ki = fut(f.mm('R1'), 'configure', 'set protocols bgp group X type external', 'set protocols bgp group X neighbor 10.0.12.2', 'commit').join('\n');
  assert.match(ki, /autonomous-system must be configured/);
  assert.match(ki, /Peer AS number must be configured/);
});
