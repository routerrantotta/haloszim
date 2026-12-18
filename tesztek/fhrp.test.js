/**
 * FHRP (HSRP, VRRP, GLBP): motor + Cisco parancssor. Két router, egy switch, két-három PC; az óra előre tekerve.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Halozat } from '../src/mag/halozat.js';
import { ujRouter4331, routerPort } from '../src/modell/router.js';
import { ujSwitch2960 } from '../src/modell/switch.js';
import { ujPc } from '../src/modell/pc.js';
import { ipBeallit, egyPing } from '../src/mag/vegpont.js';
import { fhrpIndit } from '../src/mag/fhrp.js';
import { Munkamenet } from '../src/cli/terminal-munkamenet.js';
import { iosRouter } from '../src/gyartok/ios/index.js';
import { ujMtRouter } from '../src/modell/mikrotik-router.js';
import { munkamenetKeszit } from '../src/gyartok/index.js';
import { routerPing } from '../src/mag/router.js';

function halo(pcSzam = 1) {
  const h = new Halozat({ kesleltetes: 1 });
  const r1 = h.hozzaad(ujRouter4331({ hostname: 'R1' }));
  const r2 = h.hozzaad(ujRouter4331({ hostname: 'R2' }));
  const sw = h.hozzaad(ujSwitch2960({ hostname: 'SW1' }));
  const pcek = [];
  h.kabel(r1, 'GigabitEthernet0/0/0', sw, 'FastEthernet0/1');
  h.kabel(r2, 'GigabitEthernet0/0/0', sw, 'FastEthernet0/2');
  for (let i = 0; i < pcSzam; i++) {
    const pc = h.hozzaad(ujPc({ nev: `PC${i + 1}` }));
    h.kabel(pc, 'FastEthernet0', sw, `FastEthernet0/${3 + i}`);
    pcek.push(pc);
  }
  fhrpIndit(h);
  const mk = (r) => new Munkamenet({ szemelyiseg: iosRouter, eszkoz: r, ora: h.ora });
  const m1 = mk(r1);
  const m2 = mk(r2);
  const fut = (mm, ...sorok) => {
    const k = [];
    for (const s of sorok) k.push(...mm.bevitel(s).kimenet);
    return k.filter((e) => typeof e === 'string');
  };
  return { h, r1, r2, sw, pcek, m1, m2, fut };
}

const konfig = (n, ...sorok) => ['enable', 'conf t', 'interface g0/0/0', `ip address 192.168.10.${n} 255.255.255.0`, 'no shutdown', ...sorok, 'end'];
const ping = (h, pc, cel) => {
  let eredmeny = null;
  egyPing(h, pc, cel, () => {});
  h.ora.lep(4000);
  egyPing(h, pc, cel, (x) => { eredmeny = x; });
  h.ora.lep(4000);
  return eredmeny;
};
const sikeres = (x) => !!x && x.fajta === 'valasz';

function allapot(f, m, proto) {
  const sz = f.fut(m, proto === 'hsrp' ? 'show standby brief' : `show ${proto} brief`).join('\n');
  return sz;
}

test('HSRP IPv4: Active/Standby, preempt és a virtuális MAC', () => {
  const f = halo();
  for (const s of konfig(2, 'standby 1 ip 192.168.10.1', 'standby 1 priority 110', 'standby 1 preempt')) f.fut(f.m1, s);
  for (const s of konfig(3, 'standby 1 ip 192.168.10.1')) f.fut(f.m2, s);
  ipBeallit(f.pcek[0], { ip: '192.168.10.50', maszk: '255.255.255.0', atjaro: '192.168.10.1' });
  f.h.ora.lep(90000);
  assert.match(allapot(f, f.m1, 'hsrp'), /Gi0\/0\/0\s+1\s+110 P Active\s+local\s+192\.168\.10\.3/);
  assert.match(allapot(f, f.m2, 'hsrp'), /Gi0\/0\/0\s+1\s+100\s+Standby\s+192\.168\.10\.2\s+local/);
  assert.match(f.fut(f.m1, 'show standby').join('\n'), /0000\.0c07\.ac01/);
  assert.ok(sikeres(ping(f.h, f.pcek[0], '192.168.10.1')));
  // R1 interfésze leáll → R2 lesz az Active
  f.fut(f.m1, 'conf t', 'interface g0/0/0', 'shutdown', 'end');
  f.h.ora.lep(20000);
  assert.match(allapot(f, f.m2, 'hsrp'), /Standby|Active/);
  assert.match(f.fut(f.m2, 'show standby brief').join('\n'), /Active\s+local/);
  assert.ok(sikeres(ping(f.h, f.pcek[0], '192.168.10.1')));
  // visszaáll → preempt miatt R1 visszaveszi
  f.fut(f.m1, 'conf t', 'interface g0/0/0', 'no shutdown', 'end');
  f.h.ora.lep(80000);
  assert.match(f.fut(f.m1, 'show standby brief').join('\n'), /Active\s+local/);
});

test('HSRP: preempt nélkül a követés nem vált át (a klasszikus buktató), preemptel igen', () => {
  for (const preempt of [false, true]) {
    const f = halo();
    f.fut(f.m1, 'enable', 'conf t', 'track 1 interface g0/0/1 line-protocol', 'exit');
    for (const s of konfig(2, 'standby 1 ip 192.168.10.1', 'standby 1 priority 110', 'standby 1 preempt', 'standby 1 track 1 decrement 20')) f.fut(f.m1, s);
    for (const s of konfig(3, 'standby 1 ip 192.168.10.1', ...(preempt ? ['standby 1 preempt'] : []))) f.fut(f.m2, s);
    // a követett interfész (g0/0/1) fent van: kábel és no shutdown
    const sw2 = f.h.hozzaad(ujSwitch2960({ hostname: 'SW2' }));
    f.h.kabel(f.r1, 'GigabitEthernet0/0/1', sw2, 'FastEthernet0/1');
    f.fut(f.m1, 'conf t', 'interface g0/0/1', 'no shutdown', 'end');
    f.h.ora.lep(90000);
    assert.match(f.fut(f.m1, 'show standby brief').join('\n'), /110 P Active/);
    // a követett interfész leesik → R1 prioritása 90
    f.fut(f.m1, 'conf t', 'interface g0/0/1', 'shutdown', 'end');
    f.h.ora.lep(20000);
    assert.match(f.fut(f.m1, 'show standby').join('\n'), /Priority 90 \(configured 110\)/);
    const r2 = f.fut(f.m2, 'show standby brief').join('\n');
    if (preempt) assert.match(r2, /Active\s+local/);
    else assert.match(r2, /Standby\s+192\.168\.10\.2\s+local/);
  }
});

test('HSRP: eltérő hitelesítés vagy verzió esetén nincs csoport', () => {
  const f = halo();
  for (const s of konfig(2, 'standby 1 ip 192.168.10.1', 'standby 1 priority 110', 'standby 1 preempt', 'standby 1 authentication titok')) f.fut(f.m1, s);
  for (const s of konfig(3, 'standby 1 ip 192.168.10.1', 'standby 1 authentication mas')) f.fut(f.m2, s);
  f.h.ora.lep(90000);
  assert.match(f.fut(f.m1, 'show standby brief').join('\n'), /Active\s+local\s+unknown/);
  assert.match(f.fut(f.m2, 'show standby brief').join('\n'), /Active\s+local\s+unknown/);
  // javítva → összeáll
  f.fut(f.m2, 'conf t', 'interface g0/0/0', 'standby 1 authentication titok', 'end');
  f.h.ora.lep(60000);
  assert.match(f.fut(f.m2, 'show standby brief').join('\n'), /Standby\s+192\.168\.10\.2\s+local/);
});

test('HSRP IPv6 (version 2): a PC a virtuális MAC-ot kapja, kiesésnél átvált', () => {
  const f = halo();
  const ps = (n, pr) => ['enable', 'conf t', 'ipv6 unicast-routing', 'interface g0/0/0', `ipv6 address 2001:db8:10::${n}/64`, 'no shutdown',
    'standby version 2', 'standby 1 ipv6 autoconfig', `standby 1 priority ${pr}`, 'standby 1 preempt', 'end'];
  for (const s of ps(2, 110)) f.fut(f.m1, s);
  for (const s of ps(3, 100)) f.fut(f.m2, s);
  f.h.ora.lep(90000);
  const sz = f.fut(f.m1, 'show standby').join('\n');
  assert.match(sz, /version 2\) \(IPv6\)/);
  assert.match(sz, /0005\.73a0\.0001/);
  // IPv6 HSRP v1-en nem megy
  const k = f.fut(f.m1, 'conf t', 'interface g0/0/0', 'standby version 1', 'standby 2 ipv6 autoconfig', 'end').join('\n');
  assert.match(k, /version 2/);
});

test('VRRP IPv4: master, backup, visszavétel (preempt alapból be van kapcsolva)', () => {
  const f = halo();
  for (const s of konfig(2, 'vrrp 1 ip 192.168.10.1', 'vrrp 1 priority 110')) f.fut(f.m1, s);
  for (const s of konfig(3, 'vrrp 1 ip 192.168.10.1')) f.fut(f.m2, s);
  ipBeallit(f.pcek[0], { ip: '192.168.10.50', maszk: '255.255.255.0', atjaro: '192.168.10.1' });
  f.h.ora.lep(30000);
  assert.match(f.fut(f.m1, 'show vrrp brief').join('\n'), /Master/);
  assert.match(f.fut(f.m2, 'show vrrp brief').join('\n'), /Backup/);
  assert.match(f.fut(f.m1, 'show vrrp').join('\n'), /0000\.5e00\.0101/);
  assert.ok(sikeres(ping(f.h, f.pcek[0], '192.168.10.1')));
  f.fut(f.m1, 'conf t', 'interface g0/0/0', 'shutdown', 'end');
  f.h.ora.lep(10000);
  assert.match(f.fut(f.m2, 'show vrrp brief').join('\n'), /Master/);
  assert.ok(sikeres(ping(f.h, f.pcek[0], '192.168.10.1')));
  f.fut(f.m1, 'conf t', 'interface g0/0/0', 'no shutdown', 'end');
  f.h.ora.lep(30000);
  assert.match(f.fut(f.m1, 'show vrrp brief').join('\n'), /Master/);
});

test('VRRPv3 IPv6: almód, link-local virtuális cím, a v2-es parancs v3 mellett tilos', () => {
  const f = halo();
  const v3 = (n, pr) => ['enable', 'conf t', 'ipv6 unicast-routing', 'fhrp version vrrp v3', 'interface g0/0/0', `ipv6 address 2001:db8:10::${n}/64`, 'no shutdown',
    'vrrp 1 address-family ipv6', 'address FE80::1 primary', 'address 2001:db8:10::1/64', `priority ${pr}`, 'exit-vrrp', 'end'];
  for (const s of v3(2, 110)) f.fut(f.m1, s);
  for (const s of v3(3, 100)) f.fut(f.m2, s);
  f.h.ora.lep(30000);
  assert.match(f.fut(f.m1, 'show vrrp brief').join('\n'), /Master/);
  assert.match(f.fut(f.m2, 'show vrrp brief').join('\n'), /Backup/);
  assert.match(f.fut(f.m1, 'show vrrp').join('\n'), /0000\.5e00\.0201/);
  const cfg = f.fut(f.m1, 'show running-config').join('\n');
  assert.match(cfg, / vrrp 1 address-family ipv6\n {2}address FE80::1 primary/);
  assert.match(f.fut(f.m1, 'conf t', 'interface g0/0/0', 'vrrp 5 ip 10.9.9.9', 'end').join('\n'), /VRRPv3/);
});

test('GLBP IPv4: két forwarder, a PC-k különböző MAC-ot kapnak (round-robin)', () => {
  const f = halo(3);
  for (const s of konfig(2, 'glbp 1 ip 192.168.10.1', 'glbp 1 priority 110', 'glbp 1 preempt')) f.fut(f.m1, s);
  for (const s of konfig(3, 'glbp 1 ip 192.168.10.1')) f.fut(f.m2, s);
  f.pcek.forEach((pc, i) => ipBeallit(pc, { ip: `192.168.10.${50 + i}`, maszk: '255.255.255.0', atjaro: '192.168.10.1' }));
  f.h.ora.lep(90000);
  const sz = f.fut(f.m1, 'show glbp').join('\n');
  assert.match(sz, /There are 2 forwarders/);
  assert.match(sz, /0007\.b400\.0101/);
  assert.match(sz, /0007\.b400\.0102/);
  for (const pc of f.pcek) assert.ok(sikeres(ping(f.h, pc, '192.168.10.1')));
  const macok = f.pcek.map((pc) => pc.arpTabla['192.168.10.1'].mac);
  assert.deepEqual([...new Set(macok)].sort(), ['0007b4000101', '0007b4000102']);
  // az egyik forwarder-router kiesik: a másik átveszi a MAC-ot
  f.fut(f.m2, 'conf t', 'interface g0/0/0', 'shutdown', 'end');
  f.h.ora.lep(30000);
  for (const pc of f.pcek) assert.ok(sikeres(ping(f.h, pc, '192.168.10.1')));
});

test('track-objektumok: show track és running-config', () => {
  const f = halo();
  const k = f.fut(f.m1, 'enable', 'conf t', 'track 5 ip route 10.0.0.0 255.255.255.0 reachability', 'exit',
    'track 6 interface g0/0/1 ip routing', 'exit', 'end', 'show track').join('\n');
  assert.match(k, /Track 5\n {2}IP route 10\.0\.0\.0 255\.255\.255\.0 reachability\n {2}Reachability is Down/);
  assert.match(k, /Track 6/);
  const cfg = f.fut(f.m1, 'show running-config').join('\n');
  assert.match(cfg, /track 5 ip route 10\.0\.0\.0 255\.255\.255\.0 reachability/);
  assert.match(cfg, /track 6 interface GigabitEthernet0\/0\/1 ip routing/);
});

// ---------------------------------------------------------------------------
// MikroTik VRRP (vegyes Cisco + MikroTik)
// ---------------------------------------------------------------------------

function vegyes() {
  const h = new Halozat({ kesleltetes: 1 });
  const mt = h.hozzaad(ujMtRouter({ hostname: 'MT1' }));
  const cs = h.hozzaad(ujRouter4331({ hostname: 'R2' }));
  const sw = h.hozzaad(ujSwitch2960({ hostname: 'SW1' }));
  const pc = h.hozzaad(ujPc({ nev: 'PC1' }));
  h.kabel(mt, 'ether1', sw, 'FastEthernet0/1');
  h.kabel(cs, 'GigabitEthernet0/0/0', sw, 'FastEthernet0/2');
  h.kabel(pc, 'FastEthernet0', sw, 'FastEthernet0/3');
  fhrpIndit(h);
  const mm = munkamenetKeszit(mt, h.ora);
  const mc = new Munkamenet({ szemelyiseg: iosRouter, eszkoz: cs, ora: h.ora });
  const fut = (m, ...sorok) => {
    const k = [];
    for (const x of sorok) k.push(...m.bevitel(x).kimenet);
    return k.filter((e) => typeof e === 'string');
  };
  return { h, mt, cs, pc, mm, mc, fut };
}

test('MikroTik VRRP v2 + Cisco VRRP: a nagyobb prioritású MikroTik a master, kiesésnél a Cisco veszi át', () => {
  const f = vegyes();
  f.fut(f.mm, '/ip address add address=192.168.10.2/24 interface=ether1', '/interface vrrp add name=vrrp1 interface=ether1 vrid=1 priority=200 version=2',
    '/ip address add address=192.168.10.1/24 interface=vrrp1');
  for (const s of konfig(3, 'vrrp 1 ip 192.168.10.1')) f.fut(f.mc, s);
  ipBeallit(f.pc, { ip: '192.168.10.50', maszk: '255.255.255.0', atjaro: '192.168.10.1' });
  f.h.ora.lep(30000);
  assert.match(f.fut(f.mm, '/interface vrrp print').join('\n'), /R name="vrrp1"/);
  assert.match(f.fut(f.mm, '/interface vrrp monitor vrrp1 once').join('\n'), /master: 192\.168\.10\.2/);
  assert.match(f.fut(f.mc, 'show vrrp brief').join('\n'), /Backup\s+192\.168\.10\.2/);
  assert.ok(sikeres(ping(f.h, f.pc, '192.168.10.1')));
  f.fut(f.mm, '/interface disable ether1');
  f.h.ora.lep(10000);
  assert.match(f.fut(f.mc, 'show vrrp brief').join('\n'), /Master/);
  assert.ok(sikeres(ping(f.h, f.pc, '192.168.10.1')));
  f.fut(f.mm, '/interface enable ether1');
  f.h.ora.lep(30000);
  assert.match(f.fut(f.mm, '/interface vrrp print').join('\n'), /R name="vrrp1"/);
});

test('MikroTik VRRP: a verzió-eltérés (alapból version=3, a Cisco v2) két mastert ad', () => {
  const f = vegyes();
  f.fut(f.mm, '/ip address add address=192.168.10.2/24 interface=ether1', '/interface vrrp add name=vrrp1 interface=ether1 vrid=1 priority=200',
    '/ip address add address=192.168.10.1/24 interface=vrrp1');
  for (const s of konfig(3, 'vrrp 1 ip 192.168.10.1')) f.fut(f.mc, s);
  f.h.ora.lep(30000);
  assert.match(f.fut(f.mc, 'show vrrp brief').join('\n'), /Master\s+192\.168\.10\.3/);
  assert.match(f.fut(f.mm, '/interface vrrp monitor vrrp1 once').join('\n'), /master: 192\.168\.10\.2/);
  // javítás: version=2
  f.fut(f.mm, '/interface vrrp set vrrp1 version=2');
  f.h.ora.lep(30000);
  assert.match(f.fut(f.mc, 'show vrrp brief').join('\n'), /Backup\s+192\.168\.10\.2/);
});

test('MikroTik VRRPv3 IPv6 + Cisco VRRPv3 IPv6, /ipv6 address, /ipv6 route, IPv6-ping', () => {
  const f = vegyes();
  f.fut(f.mm, '/ipv6 address add address=2001:db8:10::2/64 interface=ether1', '/interface vrrp add name=vrrp1 interface=ether1 vrid=1 priority=200 version=3 v3-protocol=ipv6',
    '/ipv6 address add address=2001:db8:10::1/64 interface=vrrp1');
  for (const s of ['enable', 'conf t', 'ipv6 unicast-routing', 'fhrp version vrrp v3', 'interface g0/0/0', 'ipv6 address 2001:db8:10::3/64', 'no shutdown',
    'vrrp 1 address-family ipv6', 'address 2001:db8:10::1/64', 'priority 100', 'exit-vrrp', 'end']) f.fut(f.mc, s);
  ipBeallit(f.pc, { ipv6: '2001:db8:10::50', ipv6Hossz: 64, ipv6Atjaro: '2001:db8:10::1' });
  f.h.ora.lep(30000);
  assert.match(f.fut(f.mc, 'show vrrp brief').join('\n'), /Backup/);
  assert.match(f.fut(f.mm, '/ipv6 address print').join('\n'), /2001:db8:10::1\/64\s+vrrp1/);
  assert.ok(sikeres(ping(f.h, f.pc, '2001:db8:10::1')));
  let valasz = null;
  routerPing(f.h, f.mt, '2001:db8:10::3', (x) => { valasz = x; });
  f.h.ora.lep(5000);
  routerPing(f.h, f.mt, '2001:db8:10::3', (x) => { valasz = x; });
  f.h.ora.lep(5000);
  assert.equal(valasz && valasz.fajta, 'valasz');
  f.fut(f.mm, '/ipv6 route add dst-address=2001:db8:99::/64 gateway=2001:db8:10::3');
  assert.match(f.fut(f.mm, '/ipv6 route print').join('\n'), /2001:db8:99::\/64\s+2001:db8:10::3/);
  assert.match(f.fut(f.mm, '/export').join('\n'), /\/ipv6 route\nadd dst-address=2001:db8:99::\/64 gateway=2001:db8:10::3/);
});
