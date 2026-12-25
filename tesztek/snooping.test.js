/** DHCP snooping és Dynamic ARP Inspection (v0.29): a motor viselkedése. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt, fut } from './segito.js';
import { PcMunkamenet } from '../src/cli/pc-munkamenet.js';

const GW = '192.168.10.1';

function halozat(azon, gyarto = 'cisco') {
  const f = feladatTeszt(azon, null, gyarto);
  f.lep(20000); // a betöltéskori DHCP-kérések lefutnak
  const pck = new Map();
  f.pc = (nev, sor) => {
    if (!pck.has(nev)) pck.set(nev, new PcMunkamenet({ eszkoz: f.eszkoz(nev), halozat: f.halozat }));
    const ki = [];
    for (const e of pck.get(nev).bevitel(sor).kimenet) {
      if (e && e.folyamat) e.folyamat((s) => ki.push(s), () => {});
      else if (typeof e === 'string') ki.push(e);
    }
    f.lep(20000);
    return ki.join('\n');
  };
  return f;
}

test('snooping nélkül a hamis DHCP-szerver nyer, snoopinggal nem', () => {
  const f = halozat('snoop-1');
  f.pc('TAMADO', 'hamis-dhcp be');
  f.pc('PC1', 'ipconfig /renew');
  assert.equal(f.eszkoz('PC1').atjaro, '192.168.10.66');
  fut(f.mm('SW1'), 'en', 'conf t', 'ip dhcp snooping', 'ip dhcp snooping vlan 10', 'no ip dhcp snooping information option', 'int g0/1', 'ip dhcp snooping trust', 'end');
  f.pc('PC1', 'ipconfig /renew');
  assert.equal(f.eszkoz('PC1').atjaro, GW);
  assert.equal(f.eszkoz('SW1').snoop.kotesek.length, 1);
  const run = fut(f.mm('SW1'), 'show running-config').join('\n');
  for (const sor of ['ip dhcp snooping vlan 10', 'no ip dhcp snooping information option', 'ip dhcp snooping trust']) assert.ok(run.includes(sor), sor);
  assert.match(fut(f.mm('SW1'), 'show ip dhcp snooping binding').join('\n'), /Total number of bindings: 1/);
});

test('Option 82: a router eldobja, az „ip dhcp relay information trust-all” után elfogadja', () => {
  const f = halozat('snoop-1');
  fut(f.mm('SW1'), 'en', 'conf t', 'ip dhcp snooping', 'ip dhcp snooping vlan 10', 'int g0/1', 'ip dhcp snooping trust', 'end');
  f.pc('PC1', 'ipconfig /renew');
  assert.match(f.eszkoz('PC1').ip, /^169\.254\./);
  fut(f.mm('R1'), 'en', 'conf t', 'ip dhcp relay information trust-all', 'end');
  f.pc('PC1', 'ipconfig /renew');
  assert.equal(f.eszkoz('PC1').atjaro, GW);
});

test('rate limit: err-disabled, no shutdown egymagában nem hozza vissza', () => {
  const f = halozat('snoop-1');
  const sw = f.mm('SW1');
  fut(sw, 'en', 'conf t', 'ip dhcp snooping', 'ip dhcp snooping vlan 10', 'int f0/3', 'ip dhcp snooping limit rate 5', 'end');
  f.pc('TAMADO', 'dhcp-arasztas 20');
  const p = f.eszkoz('SW1').portok.find((x) => x.nev === 'FastEthernet0/3');
  assert.equal(p.errdisabled, 'dhcp-rate-limit');
  fut(sw, 'conf t', 'int f0/3', 'no shutdown', 'end');
  assert.equal(p.errdisabled, 'dhcp-rate-limit');
  fut(sw, 'conf t', 'int f0/3', 'shutdown', 'no shutdown', 'end');
  assert.ok(!p.errdisabled);
});

test('DAI: a kézi IP-jű gép csak ARP ACL-lel éri el az átjárót', () => {
  const f = halozat('dai-1');
  const sw = f.mm('SW1');
  fut(sw, 'en', 'conf t', 'ip arp inspection vlan 10', 'int g0/1', 'ip arp inspection trust', 'end');
  assert.match(f.pc('PC1', `ping ${GW}`), /Lost = 0/);
  assert.match(f.pc('SRV', `ping ${GW}`), /Destination host unreachable/);
  fut(sw, 'conf t', 'arp access-list SRV-ACL', 'permit ip host 192.168.10.5 mac host 0200.0000.0a05', 'exit', 'ip arp inspection filter SRV-ACL vlan 10', 'end');
  f.pc('SRV', 'arp -d');
  assert.match(f.pc('SRV', `ping ${GW}`), /Lost = 0/);
  assert.match(fut(sw, 'show ip arp inspection').join('\n'), /SRV-ACL/);
  assert.match(fut(sw, 'show running-config').join('\n'), /arp access-list SRV-ACL\n permit ip host 192\.168\.10\.5 mac host 0200\.0000\.0a05/);
});

test('MikroTik reply-only: az ARP-hamisítás nem írja át a router tábláját', () => {
  const f = halozat('dai-1', 'mikrotik');
  const pc1 = f.eszkoz('PC1');
  f.pc('TAMADO', `arp-hamisitas ${GW} ${pc1.ip}`);
  assert.equal(f.eszkoz('R1').arpTabla[pc1.ip].mac, f.eszkoz('TAMADO').mac);
  fut(f.mm('R1'), '/ip dhcp-server set dhcp-lan add-arp=yes', '/interface ethernet set ether1 arp=reply-only');
  f.pc('PC1', 'ipconfig /renew');
  f.pc('TAMADO', 'arp -d');
  f.pc('TAMADO', `arp-hamisitas ${GW} ${pc1.ip}`);
  assert.equal(f.eszkoz('R1').arpTabla[pc1.ip].mac, pc1.mac);
  assert.match(fut(f.mm('R1'), '/ip arp print').join('\n'), /H/);
});
