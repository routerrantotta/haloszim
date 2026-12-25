import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt, fut } from './segito.js';
import { zonaDont, portZonaja } from '../src/mag/junos-biztonsag.js';

const P = 'set security policies from-zone trust to-zone untrust policy K ';
const ZONA = [
  'set security zones security-zone trust interfaces ge-0/0/0.0',
  'set security zones security-zone untrust interfaces ge-0/0/1.0',
];

function allit(...sorok) {
  const f = feladatTeszt('nat-1', null, 'juniper');
  const r = f.mm('R1');
  const ki = fut(r, 'configure', ...sorok, 'commit and-quit').join('\n');
  return { f, r, ki };
}

test('zónák nélkül a router mindent továbbít, zónával alapból tilos', () => {
  const { f } = allit();
  const R1 = f.eszkoz('R1');
  const cs = { protokoll: 'icmp', forrasIp: '192.168.10.10', celIp: '192.0.2.80', icmp: { tipus: 'echo-keres' } };
  assert.ok(zonaDont(null, R1, 'ge-0/0/0', 'ge-0/0/1', cs, { szaraz: true }).engedi);
  allit(...ZONA);
  const g = allit(...ZONA);
  const r = g.f.eszkoz('R1');
  assert.equal(portZonaja(r, 'ge-0/0/1'), 'untrust');
  assert.ok(!zonaDont(null, r, 'ge-0/0/0', 'ge-0/0/1', cs, { szaraz: true }).engedi);
});

test('a commit hibát ad hiányzó zónára, címre és poolra', () => {
  assert.match(allit(...['match source-address any', 'match destination-address any', 'match application any', 'then permit'].map((x) => P + x)).ki, /must be defined/);
  assert.match(allit(...ZONA, `${P}match source-address NINCS`, `${P}match destination-address any`, `${P}match application any`, `${P}then permit`).ki, /address NINCS must be defined/);
  const S = 'set security nat source rule-set X ';
  assert.match(allit(...ZONA, `${S}from zone trust`, `${S}to zone untrust`, `${S}rule R match source-address 0.0.0.0/0`, `${S}rule R then source-nat pool P`).ki, /Pool P referenced but not defined/);
});

test('a zónaszabályok a létrehozás sorrendjében érvényesek és látszanak', () => {
  const { r } = allit(...ZONA, ...['Z', 'A'].flatMap((n) => {
    const u = `set security policies from-zone trust to-zone untrust policy ${n} `;
    return [`${u}match source-address any`, `${u}match destination-address any`, `${u}match application any`, `${u}then ${n === 'Z' ? 'permit' : 'deny'}`];
  }));
  const ki = fut(r, 'show configuration security policies').join('\n');
  assert.ok(ki.indexOf('policy Z') >= 0 && ki.indexOf('policy Z') < ki.indexOf('policy A'));
  assert.match(fut(r, 'show security policies').join('\n'), /Policy: Z[\s\S]*Policy: A/);
});

test('a show parancsok lefutnak NAT nélkül is', () => {
  const { r } = allit(...ZONA);
  const ki = (s) => fut(r, s).join('\n');
  assert.match(ki('show security zones'), /Security zone: trust/);
  assert.match(ki('show security nat source summary'), /Total rules: 0/);
  assert.match(ki('show security nat destination summary'), /Total rules: 0/);
  assert.match(ki('show security nat static rule all'), /Total static-nat rules: 0/);
  assert.match(ki('show security flow session'), /Total sessions: 0/);
});
