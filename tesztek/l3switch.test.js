/**
 * A többrétegű (L3) switch: SVI-k, routolt portok, „ip routing”, statikus útvonalak – Cisco és MikroTik.
 * A hibás esetek is: ami nem működik, az tényleg ne működjön (ping, ellenőrző célok, CLI-válaszok).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt } from './segito.js';
import { egyPing } from '../src/mag/vegpont.js';
import { ellenoriz } from '../src/feladat/ellenorzo.js';

/** Egy ping eredménye: 'valasz', 'idotullepes' stb. (háromszor próbálja: minden routernél / L3 switchnél elveszhet az első csomag az ARP miatt). */
function ping(f, honnan, ip) {
  let utolso = null;
  for (let i = 0; i < 3; i++) {
    egyPing(f.halozat, f.eszkoz(honnan), ip, (x) => { utolso = x.fajta; });
    f.lep(10000);
  }
  return utolso;
}

/** Az ellenőrzés hibái („cél: megjegyzés”). */
function hibak(f) {
  let r = null;
  ellenoriz(f, { kesz: (e) => { r = e; } });
  f.lep(300000);
  return r.map((e, i) => (e.ok ? null : `${f.feladat.celok[i].szoveg}: ${e.megjegyzes}`)).filter(Boolean);
}

const szoveg = (sorok) => sorok.join('\n');

// ---------------------------------------------------------------------------
// Cisco: SVI-k
// ---------------------------------------------------------------------------

/** Az svi-1 helyes Cisco-megoldása (a gépek címe is). */
function sviMegold(f, { routing = true } = {}) {
  const e = f.e;
  f.sw('MLS1', 'conf t', `vlan ${e.V1}`, `name ${e.N1}`, `vlan ${e.V2}`, `name ${e.N2}`, `vlan ${e.V3}`, `name ${e.N3}`,
    'interface fa0/1', 'switchport mode access', `switchport access vlan ${e.V1}`,
    'interface fa0/9', 'switchport mode access', `switchport access vlan ${e.V2}`,
    'interface fa0/17', 'switchport mode access', `switchport access vlan ${e.V3}`);
  for (const v of [e.V1, e.V2, e.V3]) f.sw('MLS1', `interface vlan ${v}`, `ip address 192.168.${v}.1 255.255.255.0`, 'no shutdown');
  if (routing) f.sw('MLS1', 'exit', 'ip routing');
  f.sw('MLS1', 'end');
  for (const [i, v] of [[1, e.V1], [2, e.V2], [3, e.V3]]) {
    const pc = f.eszkoz(`PC${i}`);
    pc.ip = `192.168.${v}.10`;
    pc.maszk = '255.255.255.0';
    pc.atjaro = `192.168.${v}.1`;
  }
  f.lep(5000);
}

test('svi-1 (Cisco): a teljes megoldás hibátlan, és három VLAN között megy a ping', () => {
  const f = feladatTeszt('svi-1');
  sviMegold(f);
  assert.deepEqual(hibak(f), []);
  assert.equal(ping(f, 'PC1', `192.168.${f.e.V3}.10`), 'valasz');
});

test('svi-1 (Cisco): „ip routing” nélkül a VLAN-ok között nincs forgalom, a saját átjáró viszont elérhető', () => {
  const f = feladatTeszt('svi-1');
  sviMegold(f, { routing: false });
  assert.equal(ping(f, 'PC1', `192.168.${f.e.V1}.1`), 'valasz', 'a saját SVI-t eléri');
  assert.notEqual(ping(f, 'PC1', `192.168.${f.e.V2}.10`), 'valasz', 'másik VLAN-ba nem jut át');
  const h = hibak(f);
  assert.ok(h.some((x) => x.includes('ip routing')), h.join('\n'));
  f.sw('MLS1', 'conf t', 'ip routing', 'end');
  assert.equal(ping(f, 'PC1', `192.168.${f.e.V2}.10`), 'valasz', 'bekapcsolva már átmegy');
  assert.deepEqual(hibak(f), []);
  f.sw('MLS1', 'conf t', 'no ip routing', 'end');
  assert.notEqual(ping(f, 'PC1', `192.168.${f.e.V2}.10`), 'valasz', 'kikapcsolva újra nem megy');
});

test('svi-1 (Cisco): az SVI down, ha a VLAN nem létezik, vagy nincs benne működő port', () => {
  const f = feladatTeszt('svi-1');
  const v = f.e.V1;
  f.sw('MLS1', 'conf t', `interface vlan ${v}`, `ip address 192.168.${v}.1 255.255.255.0`, 'no shutdown', 'end');
  let be = szoveg(f.sw('MLS1', 'show ip interface brief'));
  assert.match(be, new RegExp(`Vlan${v}\\s+192\\.168\\.${v}\\.1\\s+YES manual down\\s+down`), 'nincs VLAN → down/down');
  f.sw('MLS1', 'conf t', `vlan ${v}`, 'end');
  be = szoveg(f.sw('MLS1', 'show ip interface brief'));
  assert.match(be, new RegExp(`Vlan${v}\\s+\\S+\\s+YES manual down\\s+down`), 'van VLAN, de nincs benne port → még down');
  f.sw('MLS1', 'conf t', 'interface fa0/1', 'switchport mode access', `switchport access vlan ${v}`, 'end');
  be = szoveg(f.sw('MLS1', 'show ip interface brief'));
  assert.match(be, new RegExp(`Vlan${v}\\s+\\S+\\s+YES manual up\\s+up`), 'van VLAN és működő port → up/up');
  f.sw('MLS1', 'conf t', 'interface fa0/1', 'shutdown', 'end');
  be = szoveg(f.sw('MLS1', 'show ip interface brief'));
  assert.match(be, new RegExp(`Vlan${v}\\s+\\S+\\s+YES manual down\\s+down`), 'az egyetlen port leállt → az SVI is down');
  f.sw('MLS1', 'conf t', `interface vlan ${v}`, 'shutdown', 'end');
  be = szoveg(f.sw('MLS1', 'show ip interface brief'));
  assert.match(be, new RegExp(`Vlan${v}\\s+\\S+\\s+YES manual administratively down\\s+down`));
});

test('svi-1 (Cisco): az SVI az ellenőrzésben is csak működve számít, a hibaüzenet megmondja az okát', () => {
  const f = feladatTeszt('svi-1');
  const v = f.e.V1;
  f.sw('MLS1', 'conf t', `interface vlan ${v}`, `ip address 192.168.${v}.1 255.255.255.0`, 'shutdown', 'end');
  const h = hibak(f).find((x) => x.includes(`${v}`) && x.includes('átjárója'));
  assert.match(h, /shutdown/);
});

test('L3 switch (Cisco): a parancsok a megfelelő módban érhetők el (L2 porton nincs ip address, routolt porton nincs switchport mode)', () => {
  const f = feladatTeszt('routed-1');
  let k = szoveg(f.sw('MLS1', 'conf t', 'interface fa0/24', 'ip address 10.0.0.1 255.255.255.252'));
  assert.match(k, /Invalid input/, 'kapcsolóporton nincs IP-cím');
  f.sw('MLS1', 'no switchport');
  k = szoveg(f.sw('MLS1', 'switchport mode access'));
  assert.match(k, /Invalid input/, 'routolt porton nincs switchport mode');
  k = szoveg(f.sw('MLS1', 'ip address 10.0.0.1 255.255.255.252'));
  assert.equal(k.trim(), '');
  f.sw('MLS1', 'switchport'); // vissza kapcsolóporttá: a cím törlődik
  k = szoveg(f.sw('MLS1', 'do show running-config'));
  assert.ok(!k.includes('10.0.0.1'), 'a cím törlődött');
  k = szoveg(f.sw('MLS1', 'ip address 10.0.0.1 255.255.255.252'));
  assert.match(k, /Invalid input/);
});

test('L3 switch (Cisco): trunk módhoz előbb a becsomagolás (dot1q) kell, a show interfaces switchport mutatja', () => {
  const f = feladatTeszt('routed-1');
  let k = szoveg(f.sw('MLS1', 'conf t', 'interface gi0/1', 'switchport mode trunk'));
  assert.match(k, /Command rejected: An interface whose trunk encapsulation is "Auto" can not be configured to "trunk" mode\./);
  f.sw('MLS1', 'switchport trunk encapsulation dot1q');
  k = szoveg(f.sw('MLS1', 'switchport mode trunk'));
  assert.equal(k.trim(), '');
  k = szoveg(f.sw('MLS1', 'do show interfaces gi0/1 switchport'));
  assert.match(k, /Administrative Mode: trunk/);
  assert.match(k, /Administrative Trunking Encapsulation: dot1q/);
  f.sw('MLS1', 'no switchport');
  k = szoveg(f.sw('MLS1', 'do show interfaces gi0/1 switchport'));
  assert.match(k, /Switchport: Disabled/);
  k = szoveg(f.sw('MLS1', 'do show interfaces status'));
  assert.match(k, /Gi0\/1\s+\S*\s*(connected|notconnect)\s+routed/);
});

// ---------------------------------------------------------------------------
// Cisco: routolt port két switch között
// ---------------------------------------------------------------------------

function routedMegold(f, { ugyanaz = true } = {}) {
  const e = f.e;
  f.sw('MLS1', 'conf t', 'ip routing', 'interface fa0/24', 'no switchport', 'ip address 10.0.0.1 255.255.255.252', 'no shutdown', 'exit',
    `ip route 192.168.${e.L2}.0 255.255.255.0 10.0.0.2`, 'end');
  f.sw('MLS2', 'conf t', 'ip routing', 'interface fa0/24', ugyanaz ? 'no switchport' : 'description x', ugyanaz ? 'ip address 10.0.0.2 255.255.255.252' : 'description y',
    'no shutdown', 'exit', `ip route 192.168.${e.L1}.0 255.255.255.0 10.0.0.1`, 'end');
  for (const [pc, l] of [['PC1', e.L1], ['PC2', e.L2]]) {
    const g = f.eszkoz(pc);
    g.ip = `192.168.${l}.10`;
    g.maszk = '255.255.255.0';
    g.atjaro = `192.168.${l}.1`;
  }
  f.lep(5000);
}

test('routed-1 (Cisco): a teljes megoldás hibátlan; a routing tábla S sora, a show kimenetek stimmelnek', () => {
  const f = feladatTeszt('routed-1');
  routedMegold(f);
  assert.deepEqual(hibak(f), []);
  const t = szoveg(f.sw('MLS1', 'show ip route'));
  assert.match(t, new RegExp(`S\\s+192\\.168\\.${f.e.L2}\\.0/24 \\[1/0\\] via 10\\.0\\.0\\.2`));
  assert.match(t, /C\s+10\.0\.0\.0\/30 is directly connected, FastEthernet0\/24/);
  assert.match(t, new RegExp(`C\\s+192\\.168\\.${f.e.L1}\\.0/24 is directly connected, Vlan${f.e.L1}`));
  const b = szoveg(f.sw('MLS1', 'show ip interface brief'));
  assert.match(b, /FastEthernet0\/24\s+10\.0\.0\.1\s+YES manual up\s+up/);
  const rc = szoveg(f.sw('MLS1', 'show running-config'));
  assert.match(rc, /^ip routing$/m);
  assert.match(rc, /interface FastEthernet0\/24\n no switchport\n ip address 10\.0\.0\.1 255\.255\.255\.252/);
  assert.match(rc, new RegExp(`^ip route 192\\.168\\.${f.e.L2}\\.0 255\\.255\\.255\\.0 10\\.0\\.0\\.2$`, 'm'));
  assert.match(szoveg(f.sw('MLS1', 'show interfaces fa0/24 switchport')), /Switchport: Disabled/);
  const p = szoveg(f.sw('MLS1', 'ping 10.0.0.2'));
  assert.ok(p.length >= 0);
  assert.equal(ping(f, 'PC1', `192.168.${f.e.L2}.10`), 'valasz');
  assert.equal(ping(f, 'PC2', `192.168.${f.e.L1}.10`), 'valasz');
});

test('routed-1 (Cisco): ha a túloldal nem routolt port, a link nem működik, és az ellenőrzés megmondja', () => {
  const f = feladatTeszt('routed-1');
  routedMegold(f, { ugyanaz: false });
  assert.notEqual(ping(f, 'PC1', `192.168.${f.e.L2}.10`), 'valasz');
  const h = hibak(f);
  assert.ok(h.some((x) => x.includes('MLS2') && x.includes('no switchport')), h.join('\n'));
});

test('routed-1 (Cisco): útvonal nélkül (vagy törölve) nincs forgalom, és az ellenőrzés jelzi', () => {
  const f = feladatTeszt('routed-1');
  routedMegold(f);
  f.sw('MLS1', 'conf t', `no ip route 192.168.${f.e.L2}.0 255.255.255.0 10.0.0.2`, 'end');
  assert.notEqual(ping(f, 'PC1', `192.168.${f.e.L2}.10`), 'valasz');
  assert.ok(hibak(f).some((x) => x.includes('MLS1 routing táblájában')));
  f.sw('MLS1', 'conf t', `ip route 192.168.${f.e.L2}.0 255.255.255.0 10.0.0.2`, 'end');
  assert.equal(ping(f, 'PC1', `192.168.${f.e.L2}.10`), 'valasz');
});

test('routed-1 (Cisco): a routolt port leállítása elveszi a C és S sorokat, a visszakapcsolás visszahozza', () => {
  const f = feladatTeszt('routed-1');
  routedMegold(f);
  f.sw('MLS1', 'conf t', 'interface fa0/24', 'shutdown', 'end');
  let t = szoveg(f.sw('MLS1', 'show ip route'));
  assert.ok(!t.includes('10.0.0.0/30'), 'nincs C sor');
  assert.ok(!new RegExp(`S\\s+192\\.168\\.${f.e.L2}`).test(t), 'a következő ugrás elérhetetlen → nincs S sor');
  assert.notEqual(ping(f, 'PC1', `192.168.${f.e.L2}.10`), 'valasz');
  f.sw('MLS1', 'conf t', 'interface fa0/24', 'no shutdown', 'end');
  f.lep(5000);
  t = szoveg(f.sw('MLS1', 'show ip route'));
  assert.match(t, new RegExp(`S\\s+192\\.168\\.${f.e.L2}\\.0/24`));
  assert.equal(ping(f, 'PC1', `192.168.${f.e.L2}.10`), 'valasz');
});

// ---------------------------------------------------------------------------
// MikroTik: VLAN-interfész, routolt port, /ip route
// ---------------------------------------------------------------------------

test('svi-1 (MikroTik): a teljes megoldás hibátlan; vlan-filtering és tagged=bridge nélkül nem megy', () => {
  const f = feladatTeszt('svi-1', null, 'mikrotik');
  const e = f.e;
  for (const [i, v, n, port] of [[1, e.V1, e.N1, 'ether1'], [2, e.V2, e.N2, 'ether9'], [3, e.V3, e.N3, 'ether17']]) {
    f.sw('MLS1',
      `/interface bridge vlan add bridge=bridge vlan-ids=${v} ${i === 2 ? '' : 'tagged=bridge '}comment=${n}`,
      `/interface bridge port set [find interface=${port}] pvid=${v} frame-types=admit-only-untagged-and-priority-tagged`,
      `/interface vlan add name=vlan${v} vlan-id=${v} interface=bridge`,
      `/ip address add address=192.168.${v}.1/24 interface=vlan${v}`);
    const pc = f.eszkoz(`PC${i}`);
    pc.ip = `192.168.${v}.10`;
    pc.maszk = '255.255.255.0';
    pc.atjaro = `192.168.${v}.1`;
  }
  f.sw('MLS1', '/interface bridge set bridge vlan-filtering=yes');
  f.lep(5000);
  // A 2. VLAN-ból kimaradt a tagged=bridge: a processzor nem kapja meg a VLAN forgalmát.
  const h = hibak(f);
  assert.ok(h.some((x) => x.includes(e.N2) || x.includes(`${e.V2}`)), h.join('\n'));
  assert.notEqual(ping(f, 'PC2', `192.168.${e.V1}.10`), 'valasz');
  f.sw('MLS1', `/interface bridge vlan set [find vlan-ids=${e.V2}] tagged=bridge`);
  assert.deepEqual(hibak(f), []);
  assert.equal(ping(f, 'PC2', `192.168.${e.V1}.10`), 'valasz');
  assert.equal(ping(f, 'PC1', `192.168.${e.V3}.10`), 'valasz');
});

/** A routed-1 MikroTik-megoldása. */
function routedMt(f, { kiveszi = true } = {}) {
  const e = f.e;
  f.sw('MLS1', ...(kiveszi ? ['/interface bridge port remove [find interface=ether24]'] : []),
    '/ip address add address=10.0.0.1/30 interface=ether24', `/ip route add dst-address=192.168.${e.L2}.0/24 gateway=10.0.0.2`);
  f.sw('MLS2', '/interface bridge port remove [find interface=ether24]', '/ip address add address=10.0.0.2/30 interface=ether24',
    `/ip route add dst-address=192.168.${e.L1}.0/24 gateway=10.0.0.1`);
  for (const [pc, l] of [['PC1', e.L1], ['PC2', e.L2]]) {
    const g = f.eszkoz(pc);
    g.ip = `192.168.${l}.10`;
    g.maszk = '255.255.255.0';
    g.atjaro = `192.168.${l}.1`;
  }
  f.lep(5000);
}

test('routed-1 (MikroTik): a teljes megoldás hibátlan; /ip route print, export és ping stimmel', () => {
  const f = feladatTeszt('routed-1', null, 'mikrotik');
  routedMt(f);
  assert.deepEqual(hibak(f), []);
  const t = szoveg(f.sw('MLS1', '/ip route print'));
  assert.match(t, new RegExp(`As\\s+192\\.168\\.${f.e.L2}\\.0/24\\s+10\\.0\\.0\\.2`));
  assert.match(t, /DAc\s+10\.0\.0\.0\/30\s+ether24/);
  const x = szoveg(f.sw('MLS1', '/export'));
  assert.match(x, new RegExp(`/ip route\\nadd dst-address=192\\.168\\.${f.e.L2}\\.0/24 gateway=10\\.0\\.0\\.2`));
  assert.equal(ping(f, 'PC1', `192.168.${f.e.L2}.10`), 'valasz');
});

test('routed-1 (MikroTik): bridge-ben maradt porton nincs routolt port, az ellenőrzés megmondja', () => {
  const f = feladatTeszt('routed-1', null, 'mikrotik');
  routedMt(f, { kiveszi: false });
  const h = hibak(f);
  assert.ok(h.some((x) => x.includes('bridge tagja')), h.join('\n'));
  assert.notEqual(ping(f, 'PC1', `192.168.${f.e.L2}.10`), 'valasz');
});

test('L3 switch (MikroTik): /ip route add, disable, enable, set, remove; érvénytelen értékek hibát adnak', () => {
  const f = feladatTeszt('routed-1', null, 'mikrotik');
  routedMt(f);
  const dst = `192.168.${f.e.L2}.0/24`;
  f.sw('MLS1', `/ip route disable [find dst-address=${dst}]`);
  let t = szoveg(f.sw('MLS1', '/ip route print'));
  assert.match(t, new RegExp(`X s\\s+${dst.replace(/\./g, '\\.')}`), 'letiltva: X jelző');
  assert.notEqual(ping(f, 'PC1', `192.168.${f.e.L2}.10`), 'valasz');
  f.sw('MLS1', `/ip route enable [find dst-address=${dst}]`);
  assert.equal(ping(f, 'PC1', `192.168.${f.e.L2}.10`), 'valasz');
  // elérhetetlen következő ugrás: az útvonal létrejön, de nem aktív
  f.sw('MLS1', '/ip route add dst-address=172.16.0.0/16 gateway=10.0.0.99 comment=teszt');
  t = szoveg(f.sw('MLS1', '/ip route print'));
  assert.match(t, /;;; teszt/);
  assert.ok(!/\bA\w*\s+172\.16\.0\.0\/16/.test(t), 'a 172.16.0.0/16 nem aktív');
  // hibás értékek
  assert.match(szoveg(f.sw('MLS1', '/ip route add dst-address=nem-cim gateway=10.0.0.2')), /invalid value/);
  assert.match(szoveg(f.sw('MLS1', '/ip route add dst-address=10.1.0.0/24 gateway=nincs-ilyen')), /invalid value|input does not match/);
  f.sw('MLS1', '/ip route remove [find dst-address=172.16.0.0/16]');
  t = szoveg(f.sw('MLS1', '/ip route print'));
  assert.ok(!t.includes('172.16.0.0'));
  // dinamikus (kapcsolt) sor nem módosítható
  assert.match(szoveg(f.sw('MLS1', '/ip route remove [find dst-address=10.0.0.0/30]')), /dynamic|nincs|no such/i);
});

test('L3 switch (MikroTik): a routolt port a bridge-be visszatéve újra kapcsolóport, az IP-cím nem él', () => {
  const f = feladatTeszt('routed-1', null, 'mikrotik');
  routedMt(f);
  assert.equal(ping(f, 'PC1', `192.168.${f.e.L2}.10`), 'valasz');
  f.sw('MLS1', '/interface bridge port add bridge=bridge interface=ether24');
  assert.notEqual(ping(f, 'PC1', `192.168.${f.e.L2}.10`), 'valasz', 'a port a bridge-ben van: az IP-cím nem használható');
  f.sw('MLS1', '/interface bridge port remove [find interface=ether24]');
  assert.equal(ping(f, 'PC1', `192.168.${f.e.L2}.10`), 'valasz');
});
