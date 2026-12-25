/** IOS alapbeállítás és SSH: mentés, újraindítás, jelszavak, running-config, SSH-hibák. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt, fut } from './segito.js';
import { PcMunkamenet } from '../src/cli/pc-munkamenet.js';

const uj = () => feladatTeszt('alap-1');
const szoveg = (k) => k.join('\n');

test('reload mentés nélkül: a beállítások elvesznek; mentés után megmaradnak', () => {
  const f = uj();
  const mm = f.mm('R1');
  fut(mm, 'conf t', 'hostname R1', 'interface g0/0/0', 'ip address 192.168.10.1 255.255.255.0', 'no shutdown', 'end');
  fut(mm, 'reload', 'no', '');
  assert.equal(mm.eszkoz.hostname, 'Router');
  assert.equal(mm.eszkoz.portok[0].ip, '');
  assert.equal(mm.eszkoz.portok[0].leallitva, true);
  fut(mm, '', 'enable', 'conf t', 'hostname R1', 'interface g0/0/0', 'ip address 192.168.10.1 255.255.255.0', 'no shutdown', 'end', 'write');
  fut(mm, 'conf t', 'hostname MAS', 'end', 'reload', 'no', '');
  assert.equal(mm.eszkoz.hostname, 'R1');
  assert.equal(mm.eszkoz.portok[0].ip, '192.168.10.1');
  assert.equal(mm.eszkoz.portok[0].leallitva, false);
});

test('show startup-config, running-config: jelszavak, banner (több sorban), vonalak', () => {
  const f = uj();
  const mm = f.mm('R1');
  assert.match(szoveg(fut(mm, 'show startup-config')), /not present/);
  fut(mm, 'conf t', 'security passwords min-length 8');
  assert.match(szoveg(fut(mm, 'enable secret rovid')), /too short/);
  fut(mm, 'enable secret Titok123!', 'line console 0', 'password Konzol123!', 'login', 'exit', 'service password-encryption',
    'banner motd #', 'Elso sor', 'Masodik#', 'end');
  const rc = szoveg(fut(mm, 'show running-config'));
  assert.match(rc, /enable secret 5 \$1\$/);
  assert.match(rc, /banner motd \^CElso sor\nMasodik\^C/);
  assert.match(rc, /line con 0\n password 7 [0-9A-F]+\n login\n/);
  assert.doesNotMatch(rc, /Titok123|Konzol123/);
});

test('konzol és enable jelszó: rossz jelszóval nem enged be', () => {
  const f = uj();
  const mm = f.mm('R1');
  fut(mm, 'conf t', 'enable secret Titok123!', 'line console 0', 'password Konzol123!', 'login', 'end', 'exit', '');
  assert.equal(mm.prompt(), 'Password: ');
  assert.ok(mm.rejtett());
  fut(mm, 'rossz', 'Konzol123!', 'enable', 'a', 'b', 'c');
  assert.equal(mm.mod, 'felhasznalo');
});

test('SSH: kulcs nélkül elutasít, rossz jelszóval Permission denied; a kulcshoz gépnév és domain kell', () => {
  const f = uj();
  const mm = f.mm('R1');
  assert.match(szoveg(fut(mm, 'conf t', 'crypto key generate rsa')), /hostname/);
  assert.match(szoveg(fut(mm, 'hostname R1', 'crypto key generate rsa')), /domain-name/);
  fut(mm, 'interface g0/0/0', 'ip address 192.168.10.1 255.255.255.0', 'no shutdown', 'exit', 'username admin privilege 15 secret Rendszer123!');
  const pc = new PcMunkamenet({ eszkoz: f.eszkoz('PC1'), halozat: f.halozat });
  const ssh = () => {
    const ki = [];
    for (const e of pc.bevitel('ssh -l admin 192.168.10.1').kimenet) if (e.folyamat) e.folyamat((s) => ki.push(s), () => {});
    f.lep(20000);
    return szoveg(ki);
  };
  assert.match(ssh(), /Connection refused/);
  fut(mm, 'ip domain-name ceg.lan', 'crypto key generate rsa', '2048', 'line vty 0 4', 'login local', 'transport input ssh', 'end');
  ssh();
  assert.ok(pc.rejtett());
  assert.match(szoveg(pc.bevitel('rossz').kimenet), /Permission denied/);
  pc.bevitel('Rendszer123!');
  assert.equal(pc.prompt(), 'R1#');
  assert.match(szoveg(pc.bevitel('exit').kimenet), /closed/);
  assert.equal(pc.prompt(), 'C:\\>');
});

test('MikroTik: az utolsó teljes jogú felhasználó nem tiltható le', () => {
  const f = feladatTeszt('alap-1', null, 'mikrotik');
  const mm = f.mm('R1');
  fut(mm, '/user disable admin');
  assert.equal(f.eszkoz('R1').mtFelhasznalok[0].letiltva, false);
});
