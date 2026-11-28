/**
 * Feszítőfa (STP): gyökérválasztás, portszerepek, átállási idő, PortFast és a védelmek,
 * MST-régió, MikroTik RSTP/MSTP és a Cisco–MikroTik együttműködés – a stp-*, mt-stp-* feladatokon.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt, fut } from './segito.js';
import { ellenoriz } from '../src/feladat/ellenorzo.js';
import { PcMunkamenet } from '../src/cli/pc-munkamenet.js';
import { stpPortAdat, stpGyoker as gyokerE, stpPel, mstRegioAzon, mstDigest } from '../src/mag/stp.js';

/** A switch gyökérhíd-e az adott példányban (kulcs: v1, c0, m1…). */
const stpGyoker = (sw, kulcs) => { const p = stpPel(sw, kulcs); return !!p && gyokerE(sw, p); };

const pcPing = (f, pc, ip, ms = 15000) => {
  const mm = new PcMunkamenet({ eszkoz: f.eszkoz(pc), halozat: f.halozat });
  const r = mm.bevitel(`ping ${ip}`);
  for (const e of r.kimenet) if (e && e.folyamat) e.folyamat(() => {}, () => {});
  f.lep(ms);
  return f.halozat.ora && true;
};

/** A ping sikerességét az ellenőrző pingjével nézzük (ugyanaz, amit a tanuló is kap). */
function pingMegy(f, honnan, cel) {
  let vege = null;
  const c = { tipus: 'ping', honnan, cel, vart: true, szoveg: 'x' };
  const eredeti = f.feladat.celok;
  f.feladat.celok = [c];
  ellenoriz(f, { kesz: (e) => { vege = e; } });
  f.lep(120000);
  f.feladat.celok = eredeti;
  return !!(vege && vege[0] && vege[0].ok);
}

const blokkolo = (f, kulcs, sw) => f.eszkoz(sw).portok
  .filter((p) => { const a = stpPortAdat(f.eszkoz(sw), kulcs, p.nev); return a && a.allapot === 'blk' && p.fent; })
  .map((p) => p.nev);

test('PVST+: a háromszögben pontosan egy kábel blokkol, a legkisebb MAC-ú switch a gyökér', () => {
  const f = feladatTeszt('stp-1');
  // gyári állapot: SW3 MAC-je a legkisebb → ő a gyökérhíd az 1. VLAN-ban
  assert.ok(stpGyoker(f.eszkoz('SW3'), 'v1'), 'SW3 a gyökér');
  assert.ok(!stpGyoker(f.eszkoz('SW1'), 'v1'));
  const blk = ['SW1', 'SW2', 'SW3'].flatMap((n) => blokkolo(f, 'v1', n).filter((p) => p.startsWith('Gigabit')));
  assert.equal(blk.length, 1, `egy blokkolt trunk-port: ${blk}`);
});

test('PVST+: a prioritás átviszi a gyökérséget (root primary), az átállás után a hálózat működik', () => {
  const f = feladatTeszt('stp-1');
  f.ipk();
  f.sw('SW1', 'conf t', 'spanning-tree vlan 1 root primary', 'end');
  f.lep(60000);
  assert.ok(stpGyoker(f.eszkoz('SW1'), 'v1'), 'SW1 lett a gyökér');
  assert.ok(!stpGyoker(f.eszkoz('SW3'), 'v1'));
  assert.ok(pingMegy(f, 'PC1', 'PC3'), 'a ping megy a fa átrendeződése után');
});

test('Rapid PVST+: a kábelkiesés után másodperceken belül helyreáll, PVST+-ban fél percig áll', () => {
  const rapid = feladatTeszt('stp-2');
  rapid.ipk();
  for (const n of ['SW1', 'SW2', 'SW3']) rapid.sw(n, 'conf t', 'spanning-tree mode rapid-pvst', 'end');
  rapid.lep(30000);
  // a gyökér SW3; SW3 portjai közül a gyökérre vezető kábel kiesik → a tartalék átveszi
  const gyokerPort = rapid.eszkoz('SW1').portok.find((p) => stpPortAdat(rapid.eszkoz('SW1'), 'v1', p.nev)?.szerep === 'gyoker');
  assert.ok(gyokerPort, 'SW1-nek van gyökérportja');
  rapid.sw('SW1', 'conf t', `interface ${gyokerPort.nev}`, 'shutdown', 'end');
  rapid.lep(6000);
  assert.ok(pingMegy(rapid, 'PC1', 'PC3'), 'Rapid PVST+: 6 s után már megy a ping');

  const klassz = feladatTeszt('stp-2');
  klassz.ipk();
  klassz.lep(30000);
  const gp = klassz.eszkoz('SW1').portok.find((p) => stpPortAdat(klassz.eszkoz('SW1'), 'v1', p.nev)?.szerep === 'gyoker');
  klassz.sw('SW1', 'conf t', `interface ${gp.nev}`, 'shutdown', 'end');
  klassz.lep(6000);
  const a = stpPortAdat(klassz.eszkoz('SW1'), 'v1', klassz.eszkoz('SW1').portok.find((p) => p.fent && /Gigabit/.test(p.nev) && p.nev !== gp.nev).nev);
  assert.notEqual(a && a.allapot, 'fwd', 'PVST+: 6 s után a tartalék port még nem továbbít');
  klassz.lep(60000);
  assert.ok(pingMegy(klassz, 'PC1', 'PC3'), 'PVST+: a ~50 s lejárta után megy');
});

test('MST: az alapértelmezett régió ujjlenyomata a Cisco-é (AC36177F…), a név/revízió/leképezés változtatja', () => {
  assert.equal(mstDigest(new Map()), 'AC36177F50283CD4B83821D8AB26DE62');
  const f = feladatTeszt('stp-2');
  f.sw('SW1', 'conf t', 'spanning-tree mst configuration', 'name A', 'revision 1', 'instance 1 vlan 10', 'exit', 'end');
  f.sw('SW2', 'conf t', 'spanning-tree mst configuration', 'name A', 'revision 1', 'instance 1 vlan 10', 'exit', 'end');
  assert.equal(mstRegioAzon(f.eszkoz('SW1')), mstRegioAzon(f.eszkoz('SW2')));
  f.sw('SW2', 'conf t', 'spanning-tree mst configuration', 'revision 2', 'exit', 'end');
  assert.notEqual(mstRegioAzon(f.eszkoz('SW1')), mstRegioAzon(f.eszkoz('SW2')), 'más revízió → más régió');
  f.sw('SW2', 'conf t', 'spanning-tree mst configuration', 'revision 1', 'instance 1 vlan 10,20', 'exit', 'end');
  assert.notEqual(mstRegioAzon(f.eszkoz('SW1')), mstRegioAzon(f.eszkoz('SW2')), 'más VLAN-leképezés → más régió');
});

test('PortFast + BPDU Guard: a patch-kábellel összekötött faliport letiltódik, az errdisable recovery visszakapcsolja és újra letiltja', () => {
  const f = feladatTeszt('stp-3');
  const sw3 = f.eszkoz('SW3');
  const portok = ['FastEthernet0/10', 'FastEthernet0/12'].map((n) => sw3.portok.find((p) => p.nev === n));
  assert.ok(portok.every((p) => !p.errdisabled), 'az elején egyik sem letiltott');
  f.sw('SW3', 'conf t', 'spanning-tree portfast default', 'spanning-tree portfast bpduguard default', 'end');
  f.lep(10000);
  assert.equal(portok.filter((p) => p.errdisabled).length, 1, 'az egyik port err-disabled lett');
  assert.ok(portok.some((p) => p.errdisVolt));
  assert.ok(fut(f.mm('SW3'), 'show interfaces status').join('\n').includes('err-disabled'));
  // a hibás kábel miatt a helyreállítás után újra letiltódik
  f.sw('SW3', 'conf t', 'errdisable recovery cause bpduguard', 'errdisable recovery interval 30', 'end');
  f.lep(40000);
  assert.equal(portok.filter((p) => p.errdisabled).length, 1, 'a helyreállítás után a kábel miatt megint letiltott');
  // a másik hozzáférési port (PC3) nem érintett
  const pc3 = sw3.portok.find((p) => p.nev === 'FastEthernet0/1');
  assert.ok(!pc3.errdisabled);
});

test('Root Guard: a jobb BPDU-t küldő switch mögötti port root-inconsistent lesz, a gyökér marad, a próba után helyreáll', () => {
  const f = feladatTeszt('stp-3');
  f.ipk();
  f.sw('SW1', 'conf t', 'interface gi0/2', 'spanning-tree guard root', 'end');
  f.sw('SW2', 'conf t', 'interface gi0/2', 'spanning-tree guard root', 'end');
  f.lep(20000);
  f.sw('SW3', 'conf t', 'spanning-tree vlan 1 priority 0', 'end');
  f.lep(30000);
  const a1 = stpPortAdat(f.eszkoz('SW1'), 'v1', 'GigabitEthernet0/2');
  assert.equal(a1.rootInk, true, 'SW1 Gi0/2 root-inconsistent');
  assert.ok(stpGyoker(f.eszkoz('SW1'), 'v1'), 'SW1 maradt a gyökér');
  assert.match(fut(f.mm('SW1'), 'show spanning-tree inconsistentports').join('\n'), /Root Inconsistent|Gigabit|Gi0\/2/);
  f.sw('SW3', 'conf t', 'no spanning-tree vlan 1 priority', 'end');
  f.lep(40000);
  const a2 = stpPortAdat(f.eszkoz('SW1'), 'v1', 'GigabitEthernet0/2');
  assert.ok(!a2.rootInk, 'a védelem feloldott');
  assert.equal(a2.allapot, 'fwd');
});

test('MikroTik RSTP: a prioritás kijelöli a gyökeret, a path-cost a tartalék kábelt, a bridge monitor mutatja', () => {
  const f = feladatTeszt('mt-stp-1', null, 'mikrotik');
  f.sw('SW1', '/interface bridge set bridge priority=0x1000');
  f.sw('SW2', '/interface bridge set bridge priority=0x2000');
  f.sw('SW3', '/interface bridge port set [find interface=sfp-sfpplus2] path-cost=100');
  f.lep(30000);
  assert.ok(stpGyoker(f.eszkoz('SW1'), 'c0'), 'SW1 a gyökér');
  assert.equal(stpPortAdat(f.eszkoz('SW3'), 'c0', 'sfp-sfpplus2').szerep, 'alternativ');
  assert.equal(stpPortAdat(f.eszkoz('SW3'), 'c0', 'sfp-sfpplus1').szerep, 'gyoker');
  const ki = f.sw('SW3', '/interface bridge monitor bridge once').join('\n');
  assert.match(ki, /root-bridge: no/);
  assert.match(ki, /root-port: sfp-sfpplus1/);
  assert.match(f.sw('SW1', '/interface bridge monitor bridge once').join('\n'), /root-bridge: yes/);
  assert.ok(pingMegy(f, 'PC1', 'PC3'));
});

test('MikroTik: az edge+bpdu-guard letiltja a patch-kábeles portot', () => {
  const f = feladatTeszt('mt-stp-1', null, 'mikrotik');
  f.sw('SW3', '/interface bridge port set [find interface=ether10] edge=yes bpdu-guard=yes',
    '/interface bridge port set [find interface=ether12] edge=yes bpdu-guard=yes');
  f.lep(10000);
  const ki = f.sw('SW3', '/interface bridge port print').join('\n');
  assert.match(ki, /ether1[02]/);
  const hp = ['ether10', 'ether12'].map((n) => f.eszkoz('SW3').hidPortok.find((x) => x.interfesz === n));
  assert.ok(hp.some((x) => x.stpVolt), 'legalább az egyik port a BPDU Guard miatt letiltott volt');
});

test('Cisco–MikroTik MST: közös régió esetén példányonként külön gyökér; elírt revíziónál szétválnak', () => {
  const f = feladatTeszt('mt-stp-2');
  f.sw('SW1', 'conf t', 'spanning-tree mode mst', 'spanning-tree mst configuration', 'name R', 'revision 2',
    'instance 1 vlan 10', 'instance 2 vlan 20', 'exit', 'end');
  for (const n of ['SW2', 'SW3']) {
    f.sw(n, '/interface bridge set bridge protocol-mode=mstp region-name=R region-revision=2',
      '/interface bridge msti add bridge=bridge identifier=1 vlan-mapping=10',
      '/interface bridge msti add bridge=bridge identifier=2 vlan-mapping=20');
  }
  f.sw('SW1', 'conf t', 'spanning-tree mst 1 priority 4096', 'end');
  f.sw('SW2', '/interface bridge msti set [find identifier=2] priority=0x1000');
  f.lep(60000);
  assert.equal(mstRegioAzon(f.eszkoz('SW1')), mstRegioAzon(f.eszkoz('SW2')));
  assert.equal(mstRegioAzon(f.eszkoz('SW1')), mstRegioAzon(f.eszkoz('SW3')));
  assert.ok(stpGyoker(f.eszkoz('SW1'), 'm1'), 'SW1 az 1. példány gyökere');
  assert.ok(stpGyoker(f.eszkoz('SW2'), 'm2'), 'SW2 a 2. példány gyökere');
  // a két példányban más kábel blokkol
  assert.equal(stpPortAdat(f.eszkoz('SW2'), 'm1', 'sfp-sfpplus2').allapot, 'blk');
  assert.equal(stpPortAdat(f.eszkoz('SW1'), 'm2', 'GigabitEthernet0/2').allapot, 'blk');
  f.ipk();
  assert.ok(pingMegy(f, 'PC1', 'PC3'));
  assert.ok(pingMegy(f, 'PC2', 'PC4'));
  // elírt revízió SW3-on: az SW3 külön régióba kerül
  f.sw('SW3', '/interface bridge set bridge region-revision=3');
  assert.notEqual(mstRegioAzon(f.eszkoz('SW1')), mstRegioAzon(f.eszkoz('SW3')));
});

test('Hurokvédelem: STP nélküli háromszögben a szimulátor megszakítja a szórási vihart (nem fagy le)', () => {
  const f = feladatTeszt('mt-stp-1', null, 'mikrotik');
  for (const n of ['SW1', 'SW2', 'SW3']) f.sw(n, '/interface bridge set bridge protocol-mode=none');
  f.ipk();
  f.lep(30000);
  const hasznal = pcPing(f, 'PC1', '192.168.88.23');
  assert.ok(hasznal);
});

test('Rapid PVST+: PortFast nélküli PC-s port az átállás után még fél percig vár (a sync/agreement nem kap választ)', () => {
  const f = feladatTeszt('stp-2');
  f.ipk();
  for (const n of ['SW1', 'SW2', 'SW3']) f.sw(n, 'conf t', 'spanning-tree mode rapid-pvst', 'end');
  f.sw('SW1', 'conf t', 'interface fa0/1', 'spanning-tree portfast disable', 'end');
  f.lep(30000);
  f.sw('SW1', 'conf t', 'interface gi0/2', 'shutdown', 'end');
  f.lep(6000);
  assert.ok(!pingMegy(f, 'PC1', 'PC3'), 'a PortFast nélküli port még blokkol');
  f.lep(40000);
  assert.ok(pingMegy(f, 'PC1', 'PC3'), 'fél perc múlva megy');
});
