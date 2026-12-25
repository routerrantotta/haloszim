import test from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt } from './segito.js';
import { PcMunkamenet } from '../src/cli/pc-munkamenet.js';

const szoveg = (x) => x.filter((s) => typeof s === 'string').join('\n');

function pc(f, nev, sor) {
  const m = new PcMunkamenet({ eszkoz: f.eszkoz(nev), halozat: f.halozat });
  const ki = [];
  for (const k of m.bevitel(sor).kimenet) {
    if (k && k.folyamat) k.folyamat((x) => ki.push(x), () => {});
    else ki.push(k);
  }
  f.lep(20000);
  return ki.join('\n');
}

test('SPAN: a célport nem vesz részt a normál forgalomban, show monitor és running-config', () => {
  const f = feladatTeszt('span-1');
  f.sw('SW1', 'configure terminal', 'monitor session 1 source interface fa0/1', 'monitor session 1 destination interface fa0/10', 'end');
  assert.match(szoveg(f.sw('SW1', 'show monitor')), /Source Ports[\s\S]*Both\s+: Fa0\/1[\s\S]*Destination Ports\s+: Fa0\/10/);
  assert.match(szoveg(f.sw('SW1', 'show interfaces status')), /Fa0\/10\s.*monitoring/);
  assert.match(szoveg(f.sw('SW1', 'show running-config')), /monitor session 1 source interface Fa0\/1\nmonitor session 1 destination interface Fa0\/10/);
  pc(f, 'PC1', 'ping 192.168.10.12');
  assert.ok(f.eszkoz('MONITOR').elfogott.some((e) => e.tukor && e.proto === 'ICMP'));
  assert.match(pc(f, 'MONITOR', 'elfogas'), /Echo \(ping\) request/);
});

test('SPAN: port- és VLAN-forrás nem keverhető; RSPAN csak remote-span VLAN-nal', () => {
  const f = feladatTeszt('span-1');
  f.sw('SW1', 'configure terminal', 'monitor session 1 source interface fa0/1');
  assert.match(szoveg(f.sw('SW1', 'monitor session 1 source vlan 10')), /Cannot mix/);
  assert.match(szoveg(f.sw('SW1', 'monitor session 2 destination remote vlan 99')), /remote-span/);
});

test('MikroTik: a tükrözés beállításai megjelennek a print és export kimenetben', () => {
  const f = feladatTeszt('span-1', null, 'mikrotik');
  f.sw('SW1', '/interface ethernet switch set switch1 mirror-target=ether10', '/interface ethernet switch port set ether1 mirror-ingress=yes');
  assert.match(szoveg(f.sw('SW1', '/interface ethernet switch print')), /ether10/);
  const exp = szoveg(f.sw('SW1', '/export'));
  assert.match(exp, /mirror-target=ether10/);
  assert.match(exp, /set ether1 mirror-ingress=yes/);
});

test('NetFlow: gyűjtőbe érkezik az adat, rossz verziót eldobja, top talkers és running-config', () => {
  const f = feladatTeszt('netflow-1');
  f.lep(60000); // a linkek és a DTP-egyeztetés beállásáig
  f.sw('R1', 'configure terminal', 'interface g0/0/0', 'ip flow ingress', 'exit', 'ip flow-export destination 192.168.20.10 2055', 'ip flow-export version 5', 'end');
  pc(f, 'PC1', 'forgalom 198.51.100.80 443 5');
  assert.match(pc(f, 'SRV', 'netflow'), /5-ös verzióban/);
  f.sw('R1', 'configure terminal', 'ip flow-export version 9', 'ip flow-top-talkers', 'top 2', 'sort-by bytes', 'end');
  pc(f, 'PC2', 'forgalom 198.51.100.80 8080 40');
  assert.match(pc(f, 'SRV', 'netflow top'), /1\. 192\.168\.10\.12/);
  assert.match(szoveg(f.sw('R1', 'show ip cache flow')), /192\.168\.10\.12\s.*198\.51\.100\.80/);
  assert.match(szoveg(f.sw('R1', 'show ip flow top-talkers')), /2 of 2 top talkers/);
  const rc = szoveg(f.sw('R1', 'show running-config'));
  assert.match(rc, /ip flow ingress/);
  assert.match(rc, /ip flow-export destination 192\.168\.20\.10 2055/);
});

test('MikroTik Traffic Flow: export és print', () => {
  const f = feladatTeszt('netflow-1', null, 'mikrotik');
  f.sw('R1', '/ip traffic-flow set enabled=yes', '/ip traffic-flow target add dst-address=192.168.20.10 port=2055 version=9');
  assert.match(szoveg(f.sw('R1', '/ip traffic-flow print')), /enabled: yes/);
  assert.match(szoveg(f.sw('R1', '/ip traffic-flow target print')), /192\.168\.20\.10/);
  assert.match(szoveg(f.sw('R1', '/export')), /\/ip traffic-flow target\nadd dst-address=192\.168\.20\.10/);
});

test('forgalom-gyak: a háttérforgalomból a PC3 a legnagyobb küldő', () => {
  const f = feladatTeszt('forgalom-gyak');
  f.lep(60000);
  f.sw('R1', 'configure terminal', 'interface g0/0/0', 'ip flow ingress', 'exit', 'ip flow-export destination 192.168.20.10 2055', 'ip flow-export version 9', 'end');
  f.lep(30000);
  assert.match(pc(f, 'SRV', 'netflow top'), /1\. 192\.168\.10\.13/);
});
