/** Port security (v0.28): a motor és a parancsok viselkedése. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt, fut } from './segito.js';
import { PcMunkamenet } from '../src/cli/pc-munkamenet.js';
import { macTabla } from '../src/mag/kapcsolas.js';

const SRV = '192.168.10.100';

function halozat(azon = 'portsec-1', gyarto = 'cisco') {
  const f = feladatTeszt(azon, null, gyarto);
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
const port = (f, i = 0) => f.eszkoz('SW1').portok[i];
const vedett = (...tovabbi) => {
  const f = halozat();
  fut(f.mm('SW1'), 'conf t', 'int f0/1', 'switchport mode access', 'switchport port-security', ...tovabbi, 'end');
  return f;
};

test('dinamikus módú porton a port security visszautasítva', () => {
  const f = halozat('portsec-2');
  const ki = fut(f.mm('SW1'), 'conf t', 'int f0/5', 'switchport port-security');
  assert.deepEqual(ki, ['Command rejected: FastEthernet0/5 is a dynamic port.']);
});

test('shutdown: idegen MAC letiltja a portot; csak shutdown + no shutdown hozza vissza', () => {
  const f = vedett('switchport port-security mac-address sticky');
  assert.match(f.pc('PC1', `ping ${SRV}`), /Lost = 0/);
  f.pc('PC1', 'mac-csere 0200.0000.0099');
  assert.match(f.pc('PC1', `ping ${SRV}`), /Lost = 4/);
  assert.equal(port(f).errdisabled, 'psecure-violation');
  assert.equal(port(f).fent, false);
  const sw = f.mm('SW1');
  assert.match(fut(sw, 'show port-security interface fa0/1').join('\n'), /Secure-shutdown[\s\S]*Violation Count +: 1/);
  assert.match(fut(sw, 'show interfaces status err-disabled').join('\n'), /Fa0\/1 .*psecure-violation/);
  f.pc('PC1', 'mac-csere vissza');
  fut(sw, 'conf t', 'int f0/1', 'no shutdown', 'end');
  f.lep(5000);
  assert.equal(port(f).errdisabled, 'psecure-violation');
  fut(sw, 'conf t', 'int f0/1', 'shutdown', 'no shutdown', 'end');
  f.lep(5000);
  assert.equal(port(f).fent, true);
  assert.match(f.pc('PC1', `ping ${SRV}`), /Lost = 0/);
});

test('restrict számol, protect nem; a port mindkettőnél fent marad', () => {
  for (const [mod, szamol] of [['restrict', true], ['protect', false]]) {
    const f = vedett(`switchport port-security violation ${mod}`);
    f.pc('PC1', `ping ${SRV}`);
    f.pc('PC1', 'mac-arasztas 10');
    assert.equal(port(f).fent, true);
    assert.equal(port(f).ps.sertes > 0, szamol, mod);
    assert.ok(!macTabla(f.eszkoz('SW1')).some((b) => b.mac.startsWith('0666')), 'a kitalált címek nem kerülnek a MAC-táblába');
  }
});

test('a dinamikus cím a link leesésekor elvész, a sticky megmarad és bekerül a konfigurációba', () => {
  const dinamikus = vedett();
  dinamikus.pc('PC1', `ping ${SRV}`);
  fut(dinamikus.mm('SW1'), 'conf t', 'int f0/1', 'shutdown', 'no shutdown', 'end');
  assert.equal(port(dinamikus).ps.cimek.length, 0);

  const sticky = vedett('switchport port-security mac-address sticky');
  sticky.pc('PC1', `ping ${SRV}`);
  fut(sticky.mm('SW1'), 'conf t', 'int f0/1', 'shutdown', 'no shutdown', 'end');
  assert.equal(port(sticky).ps.cimek.length, 1);
  assert.match(fut(sticky.mm('SW1'), 'show running-config interface fa0/1').join('\n'), /mac-address sticky 0200\.0000\.0a01/);
});

test('aging: a dinamikus cím az idő leteltével törlődik', () => {
  const f = vedett('switchport port-security aging time 1');
  f.pc('PC1', `ping ${SRV}`);
  assert.equal(port(f).ps.cimek.length, 1);
  f.lep(61000);
  fut(f.mm('SW1'), 'show port-security');
  assert.equal(port(f).ps.cimek.length, 0);
});

test('errdisable recovery: a megadott idő után magától visszajön', () => {
  const f = vedett();
  const sw = f.mm('SW1');
  fut(sw, 'conf t', 'errdisable recovery cause psecure-violation', 'errdisable recovery interval 60', 'end');
  f.pc('PC1', `ping ${SRV}`);
  f.pc('PC1', 'mac-csere 0200.0000.0099');
  f.pc('PC1', `ping ${SRV}`);
  f.pc('PC1', 'mac-csere vissza');
  assert.equal(port(f).errdisabled, 'psecure-violation');
  f.lep(60000);
  assert.equal(port(f).errdisabled, null);
  assert.equal(port(f).fent, true);
});

test('MikroTik: a bridge-szűrő megállítja az idegen gépet, és az export tartalmazza', () => {
  const f = halozat('portsec-1', 'mikrotik');
  const sw = f.mm('SW1');
  fut(sw, '/interface bridge filter add chain=forward in-interface=ether1 src-mac-address=!02:00:00:00:0A:01/FF:FF:FF:FF:FF:FF action=drop comment="PC1 csak"');
  assert.match(f.pc('PC1', `ping ${SRV}`), /Lost = 0/);
  f.pc('PC1', 'mac-csere 0200.0000.0099');
  assert.match(f.pc('PC1', `ping ${SRV}`), /Lost = 4/);
  assert.ok(f.eszkoz('SW1').hidSzurok[0].csomag > 0);
  assert.match(fut(sw, '/interface bridge export').join('\n'), /\/interface bridge filter\n.*src-mac-address=!02:00:00:00:0A:01/);
  assert.match(fut(sw, '/interface bridge filter print').join('\n'), /chain=forward action=drop in-interface=ether1/);
});

test('MikroTik: a hibakeresős feladat az elején tényleg hibás', () => {
  const f = halozat('portsec-gyak', 'mikrotik');
  for (const pc of ['PC1', 'PC2']) assert.doesNotMatch(f.pc(pc, `ping ${SRV}`), /TTL=/, pc);
  assert.match(f.pc('PC3', `ping ${SRV}`), /TTL=/, 'PC3 elér, de nincs védve');
});
