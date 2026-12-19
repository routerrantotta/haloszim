import test from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt } from './segito.js';
import { PcMunkamenet } from '../src/cli/pc-munkamenet.js';

/** Egy parancs kimenete szövegként (a futó folyamatot is végigjátssza). */
function ki(f, nev, ...sorok) {
  const out = [];
  const e = f.eszkoz(nev);
  const pc = e.tipus === 'pc';
  const mm = pc ? ((f._pc = f._pc || new Map()).get(nev) || (f._pc.set(nev, new PcMunkamenet({ eszkoz: e, halozat: f.halozat })), f._pc.get(nev))) : f.mm(nev);
  for (const s of sorok) {
    out.push(`> ${s}`);
    for (const k of mm.bevitel(s).kimenet) {
      if (typeof k === 'string') out.push(k);
      else if (k && k.folyamat) {
        let kesz = false;
        k.folyamat((...x) => out.push(...x), () => { kesz = true; });
        for (let i = 0; i < 400 && !kesz; i++) f.halozat.ora.lep(1000);
      }
    }
    f.halozat.ora.lep(2000);
  }
  return out.join('\n');
}

const ciscoF = (azon = 'retegek-1') => feladatTeszt(azon, null, 'cisco');
const mtF = (azon = 'retegek-1') => feladatTeszt(azon, null, 'mikrotik');

test('Cisco: statikus ARP megjelenik, a clear arp-cache nem törli, a rossz MAC megakasztja a pinget', () => {
  const f = ciscoF();
  ki(f, 'R1', 'configure terminal', 'arp 192.168.20.10 aaaa.bbbb.cccc arpa', 'end');
  assert.match(ki(f, 'R1', 'show ip arp 192.168.20.10'), /192\.168\.20\.10\s+-\s+aaaa\.bbbb\.cccc\s+ARPA/);
  assert.match(ki(f, 'PC1', 'ping 192.168.20.10'), /Request timed out|Destination host unreachable/);
  ki(f, 'R1', 'clear arp-cache');
  assert.match(ki(f, 'R1', 'show ip arp'), /aaaa\.bbbb\.cccc/);
  ki(f, 'R1', 'configure terminal', 'no arp 192.168.20.10 aaaa.bbbb.cccc arpa', 'end', 'clear arp-cache');
  assert.doesNotMatch(ki(f, 'R1', 'show ip arp'), /aaaa\.bbbb\.cccc/);
  ki(f, 'PC2', 'ping 192.168.20.10');
  assert.match(ki(f, 'PC2', 'ping 192.168.20.10'), /Reply from 192\.168\.20\.10/);
});

test('Cisco: az ARP-időkorlát lejáratja a tanult sort, a statikusat nem', () => {
  const f = ciscoF();
  ki(f, 'R1', 'configure terminal', 'interface g0/0/1', 'arp timeout 10', 'end');
  assert.match(ki(f, 'R1', 'show interfaces g0/0/1'), /ARP Timeout 00:00:10/);
  ki(f, 'PC1', 'ping 192.168.20.10', 'ping 192.168.20.10');
  assert.match(ki(f, 'R1', 'show ip arp'), /192\.168\.20\.10/);
  f.halozat.ora.lep(30000);
  assert.doesNotMatch(ki(f, 'R1', 'show ip arp'), /192\.168\.20\.10/);
});

test('Cisco: ping kapcsolók (repeat, size, ttl) és a TTL-lejárat jele', () => {
  const f = feladatTeszt('retegek-2', null, 'cisco');
  ki(f, 'R3', 'configure terminal', 'ip route 0.0.0.0 0.0.0.0 10.23.0.1', 'end');
  const k = ki(f, 'R1', 'ping 10.2.2.10 repeat 2', 'ping 10.2.2.10 repeat 3 size 200 ttl 2');
  assert.match(k, /Sending 3, 200-byte ICMP Echos/);
  assert.match(k, /&&&/);
  assert.match(k, /Success rate is 0 percent \(0\/3\)/);
});

test('Cisco: traceroute és tracert végigmegy a három routeren', () => {
  const f = feladatTeszt('retegek-2', null, 'cisco');
  ki(f, 'R3', 'configure terminal', 'ip route 0.0.0.0 0.0.0.0 10.23.0.1', 'end');
  const k = ki(f, 'PC1', 'ping 10.2.2.10', 'tracert 10.2.2.10');
  for (const ip of ['10.1.1.1', '10.12.0.2', '10.23.0.2', '10.2.2.10']) assert.match(k, new RegExp(ip.replace(/\./g, '\\.')));
  assert.match(k, /Trace complete/);
});

test('a hiányzó visszaút miatt a tracert a harmadik ugrásnál csillagokat ír', () => {
  const f = feladatTeszt('retegek-2', null, 'cisco');
  const k = ki(f, 'PC1', 'tracert 10.2.2.10');
  assert.match(k, /10\.12\.0\.2/);
  assert.match(k, /3\s+\*\s+\*\s+\*/);
});

test('PC: ping -i TTL lejáratja a csomagot, arp -s/-d/-a működik', () => {
  const f = feladatTeszt('retegek-2', null, 'cisco');
  ki(f, 'R3', 'configure terminal', 'ip route 0.0.0.0 0.0.0.0 10.23.0.1', 'end');
  ki(f, 'PC1', 'ping 10.2.2.10');
  assert.match(ki(f, 'PC1', 'ping -n 1 -i 2 10.2.2.10'), /Reply from 10\.12\.0\.2: TTL expired in transit/);
  ki(f, 'PC1', 'arp -s 10.1.1.77 aa-bb-cc-dd-ee-ff');
  assert.match(ki(f, 'PC1', 'arp -a'), /10\.1\.1\.77\s+aa-bb-cc-dd-ee-ff\s+static/);
  ki(f, 'PC1', 'arp -d 10.1.1.77');
  assert.doesNotMatch(ki(f, 'PC1', 'arp -a'), /10\.1\.1\.77/);
});

test('proxy ARP: a hibás maszkú gép csak bekapcsolt proxy ARP mellett éri el a másik hálózatot', () => {
  const f = ciscoF();
  f.eszkoz('PC1').maszk = '255.255.0.0';
  const be = ki(f, 'PC1', 'ping 192.168.20.10', 'ping 192.168.20.10');
  assert.match(be, /Reply from 192\.168\.20\.10/);
  const g = ciscoF();
  g.eszkoz('PC1').maszk = '255.255.0.0';
  ki(g, 'R1', 'configure terminal', 'interface g0/0/0', 'no ip proxy-arp', 'end');
  assert.doesNotMatch(ki(g, 'PC1', 'ping 192.168.20.10', 'ping 192.168.20.10'), /Reply from 192\.168\.20\.10/);
});

test('MikroTik: /ip arp statikus sor, módosíthatatlan dinamikus sor, törlés', () => {
  const f = mtF();
  ki(f, 'PC1', 'ping 192.168.10.1');
  const t = ki(f, 'R1', '/ip arp add address=192.168.20.10 mac-address=aa:bb:cc:dd:ee:ff interface=ether2', '/ip arp print');
  assert.match(t, /192\.168\.20\.10\s+AA:BB:CC:DD:EE:FF\s+ether2/);
  assert.match(t, /D\s+192\.168\.10\.\d+/);
  assert.match(ki(f, 'R1', '/export'), /add address=192\.168\.20\.10 interface=ether2 mac-address=AA:BB:CC:DD:EE:FF/);
  assert.match(ki(f, 'PC1', 'ping 192.168.20.10'), /Request timed out|unreachable/);
  ki(f, 'R1', '/ip arp remove [find address=192.168.20.10]');
  assert.doesNotMatch(ki(f, 'R1', '/ip arp print'), /AA:BB:CC:DD:EE:FF/);
});

test('MikroTik: arp= és arp-timeout= az ethernet-porton, hibás érték elutasítva', () => {
  const f = mtF();
  ki(f, 'R1', '/interface ethernet set ether1 arp=proxy-arp arp-timeout=2m');
  const p = f.eszkoz('R1').portok.find((x) => x.nev === 'ether1');
  assert.equal(p.arp, 'proxy-arp');
  assert.equal(p.arpIdo, 120);
  assert.match(ki(f, 'R1', '/interface ethernet set ether1 arp=bad'), /does not match/);
  assert.match(ki(f, 'R1', '/export'), /set \[ find default-name=ether1 \] arp=proxy-arp arp-timeout=2m/);
});

test('MikroTik: /tool traceroute és /ping ttl= size=', () => {
  const f = feladatTeszt('retegek-2', null, 'mikrotik');
  ki(f, 'R3', '/ip route add dst-address=0.0.0.0/0 gateway=10.23.0.1');
  const t = ki(f, 'R1', '/tool traceroute 10.2.2.10');
  assert.match(t, /1\s+10\.12\.0\.2/);
  assert.match(t, /2\s+10\.23\.0\.2/);
  assert.match(t, /3\s+10\.2\.2\.10/);
  assert.match(ki(f, 'R1', '/ping 10.2.2.10 ttl=2 count=2'), /10\.23\.0\.2\s+TTL exceeded/);
  assert.match(ki(f, 'R1', '/ping 10.2.2.10 size=300 count=1'), /\s300\s+126\s/);
});

test('ARP-célok: statikus sor, időkorlát, proxy ARP', async () => {
  const { allapotCel } = await import('../src/feladat/ellenorzo.js');
  const f = ciscoF();
  const stat = { tipus: 'arp-statikus', eszkoz: 'R1', ip: '192.168.20.10', mac: 'aaaabbbbcccc' };
  assert.equal(allapotCel(f, stat).ok, false);
  assert.equal(allapotCel(f, { ...stat, nincs: true, mac: undefined }).ok, true);
  ki(f, 'R1', 'configure terminal', 'arp 192.168.20.10 aaaa.bbbb.cccc arpa', 'interface g0/0/0', 'arp timeout 120', 'no ip proxy-arp', 'end');
  assert.equal(allapotCel(f, stat).ok, true);
  assert.equal(allapotCel(f, { tipus: 'arp-idokorlat', eszkoz: 'R1', port: 'GigabitEthernet0/0/0', mp: 120 }).ok, true);
  assert.equal(allapotCel(f, { tipus: 'arp-idokorlat', eszkoz: 'R1', port: 'GigabitEthernet0/0/1', mp: 120 }).ok, false);
  assert.equal(allapotCel(f, { tipus: 'proxy-arp', eszkoz: 'R1', port: 'GigabitEthernet0/0/0', be: false }).ok, true);
  assert.equal(allapotCel(f, { tipus: 'proxy-arp', eszkoz: 'R1', port: 'GigabitEthernet0/0/1', be: false }).ok, false);
});
