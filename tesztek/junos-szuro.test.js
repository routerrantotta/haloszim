import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt, fut } from './segito.js';
import { junosDont, portTartomany } from '../src/mag/junos-szuro.js';

const szuro = (from, muvelet = 'accept') => ({
  nev: 't', muvelet, talalat: 0, bajt: 0,
  from: { forras: [], cel: [], protokoll: [], forrasPort: [], celPort: [], icmp: [], established: false, ...from },
});

test('portnevek és tartományok', () => {
  assert.deepEqual(portTartomany('https'), [443, 443]);
  assert.deepEqual(portTartomany('1000-2000'), [1000, 2000]);
  assert.equal(portTartomany('2000-1000'), null);
});

test('az első egyező term dönt, a végén rejtett discard; nem létező szűrő átenged', () => {
  const r = { junosSzurok: { X: [szuro({ protokoll: ['tcp'], celPort: ['http'] })] } };
  const web = { protokoll: 'tcp', forrasIp: '10.0.0.1', celIp: '10.0.0.2', tcp: { forrasPort: 5000, celPort: 80, jelzok: 'S' } };
  assert.ok(junosDont(r, 'X', web).engedi);
  assert.ok(!junosDont(r, 'X', { ...web, tcp: { forrasPort: 5000, celPort: 23, jelzok: 'S' } }).engedi);
  assert.ok(junosDont(r, 'NINCS', web).engedi);
});

test('a termek a létrehozás sorrendjében látszanak, nem névsorban', () => {
  const f = feladatTeszt('acl-gyak', null, 'juniper');
  const r = f.mm('R1');
  const P = 'set firewall family inet filter X term ';
  fut(r, 'configure', `${P}Z then accept`, `${P}A then discard`, 'commit and-quit');
  const ki = fut(r, 'show configuration firewall').join('\n');
  assert.ok(ki.indexOf('term Z') < ki.indexOf('term A'));
});
