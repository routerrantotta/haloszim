/**
 * Trunk (allowed / native VLAN, nonegotiate), al-interfészek (router-on-a-stick) és a két új VLAN-feladat.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt } from './segito.js';
import { ellenoriz } from '../src/feladat/ellenorzo.js';
import { ipBeallit } from '../src/mag/vegpont.js';

function ellenorzes(f) {
  let e = null;
  ellenoriz(f, { kesz: (x) => { e = x; } });
  f.lep(300000);
  return e;
}

/** A feladat megoldása a bemutató parancsaival és PC-adataival. */
function megold(azon, gyarto = 'cisco') {
  const f = feladatTeszt(azon, null, gyarto);
  for (const l of f.feladat.bemutato) {
    if (l.be && f.eszkoz(l.eszkoz).tipus !== 'pc') {
      for (const s of l.be) if (s !== 'enable') f.sw(l.eszkoz, s);
      f.lep(10000);
    }
  }
  for (const s of f.feladat.cimterv) ipBeallit(f.eszkoz(s.eszkoz), { ip: s.ip, maszk: s.maszk, atjaro: s.atjaro });
  f.lep(10000);
  return f;
}

const hibasak = (f) => ellenorzes(f).map((e, i) => (e && !e.ok ? f.feladat.celok[i].tipus : null)).filter(Boolean);

for (const azon of ['roas-1', 'vlan-gyak']) {
  for (const gyarto of ['cisco', 'mikrotik']) {
    test(`${azon} (${gyarto}): a megoldás hibátlan, az üres hálózat nem`, () => {
      assert.deepEqual(hibasak(megold(azon, gyarto)), []);
      assert.ok(hibasak(feladatTeszt(azon, null, gyarto)).length >= 4);
    });
  }
}

test('allowed vlan: a lista lecserélődik, „add” hozzáad; kizárt VLAN nem megy át', () => {
  const f = megold('vlan-gyak');
  f.sw('SW1', 'end', 'conf t', 'int g0/1', 'switchport trunk allowed vlan 30');
  assert.ok(hibasak(f).includes('ping'));
  f.sw('SW1', 'switchport trunk allowed vlan add 10,20', 'end');
  assert.match(f.sw('SW1', 'show running-config').join('\n'), / switchport trunk allowed vlan 10,20,30\n/);
  assert.deepEqual(hibasak(f), ['trunk'], 'a pingek mennek, csak a lista tér el a kérttől');
  f.sw('SW1', 'conf t', 'int g0/1', 'switchport trunk allowed vlan remove 30', 'end');
  assert.deepEqual(hibasak(f), []);
  f.sw('SW1', 'conf t', 'int g0/1', 'no switchport trunk allowed vlan', 'end');
  assert.doesNotMatch(f.sw('SW1', 'show running-config').join('\n'), /allowed vlan/);
});

test('native vlan: eltérésnél naplóüzenet, a running-config és a show kimenet mutatja', () => {
  const f = megold('vlan-gyak');
  assert.match(f.sw('SW1', 'end', 'show interfaces trunk').join('\n'), /Gi0\/1\s+on\s+802\.1q\s+trunking\s+99/);
  assert.match(f.sw('SW1', 'show interfaces g0/1 switchport').join('\n'), /Trunking Native Mode VLAN: 99 \(NATIV\)/);
  const uzenetek = [];
  f.halozat.figyel((e) => { if (e.tipus === 'naplo') uzenetek.push(JSON.stringify(e)); });
  f.sw('SW2', 'conf t', 'int g0/1', 'no switchport trunk native vlan', 'end');
  assert.ok(uzenetek.some((u) => u.includes('NATIVE_VLAN_MISMATCH')));
});

test('al-interfész: encapsulation nélkül nincs IP, rossz VLAN-számmal nincs ping, show kimenetek', () => {
  const f = megold('roas-1');
  assert.match(f.sw('R1', 'end', 'show ip route').join('\n'), /C\s+192\.168\.10\.0\/24 is directly connected, GigabitEthernet0\/0\/0\.10/);
  assert.match(f.sw('R1', 'show running-config').join('\n'), /interface GigabitEthernet0\/0\/0\.10\n encapsulation dot1Q 10\n ip address 192\.168\.10\.1/);
  assert.match(f.sw('R1', 'conf t', 'int g0/0/0.30', 'ip address 192.168.30.1 255.255.255.0').join('\n'), /802\.1Q/);
  f.sw('R1', 'int g0/0/0.10', 'encapsulation dot1Q 33', 'end');
  assert.ok(hibasak(f).includes('ping'));
  f.sw('R1', 'conf t', 'int g0/0/0.10', 'encapsulation dot1Q 10', 'end');
  assert.deepEqual(hibasak(f), []);
  f.sw('R1', 'conf t', 'no interface g0/0/0.10', 'end');
  assert.doesNotMatch(f.sw('R1', 'show running-config').join('\n'), /0\/0\/0\.10/);
  assert.ok(hibasak(f).includes('alinterfesz'));
});

test('al-interfész (MikroTik): a VLAN-interfész törlésével megszűnik a kapcsolat', () => {
  const f = megold('roas-1', 'mikrotik');
  assert.match(f.sw('R1', '/interface vlan print').join('\n'), /vlan10/);
  f.sw('R1', '/interface vlan remove [find name=vlan10]');
  assert.ok(hibasak(f).includes('ping'));
});
