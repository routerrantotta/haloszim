/** Címfordítás (NAT / PAT): működés mindkét gyártón, a bemutatókon túli esetek. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt } from './segito.js';
import { egyPing, tcpKapcsolodik } from '../src/mag/vegpont.js';
import { natBejegyzesek } from '../src/mag/nat.js';
import { ellenoriz } from '../src/feladat/ellenorzo.js';

const NET = '192.0.2.80';
const proba = (f, fn) => { let e = null; fn((x) => { e = x; }); f.lep(15000); return e.fajta; };
const ping = (f, honnan, ip, opc) => proba(f, (cb) => egyPing(f.halozat, f.eszkoz(honnan), ip, cb, opc));
const tcp = (f, honnan, ip, port) => proba(f, (cb) => tcpKapcsolodik(f.halozat, f.eszkoz(honnan), ip, port, cb));

function pat(gyarto) {
  const f = feladatTeszt('nat-1', null, gyarto);
  if (gyarto === 'mikrotik') f.sw('R1', '/ip firewall nat add chain=srcnat out-interface=ether1 action=masquerade');
  else {
    f.sw('R1', 'configure terminal', 'interface g0/0/0', 'ip nat inside', 'interface g0/0/1', 'ip nat outside', 'exit',
      'access-list 1 permit 192.168.10.0 0.0.0.255', 'ip nat inside source list 1 interface g0/0/1 overload', 'end');
  }
  return f;
}

for (const gyarto of ['cisco', 'mikrotik']) {
  test(`PAT (${gyarto}): NAT nélkül nincs válasz, vele igen; az egyforma ping-azonosítók nem keverednek; traceroute is működik`, () => {
    assert.equal(ping(feladatTeszt('nat-1', null, gyarto), 'PC1', NET), 'idotullepes');
    const f = pat(gyarto);
    ping(f, 'PC1', NET);
    ping(f, 'PC2', NET);
    const e = [];
    egyPing(f.halozat, f.eszkoz('PC1'), NET, (x) => e.push(x.fajta));
    egyPing(f.halozat, f.eszkoz('PC2'), NET, (x) => e.push(x.fajta));
    f.lep(1000);
    assert.deepEqual(e, ['valasz', 'valasz']);
    const portok = natBejegyzesek(f.halozat, f.eszkoz('R1')).map((b) => b.forditott.sport);
    assert.equal(new Set(portok).size, portok.length);
    assert.equal(ping(f, 'PC1', NET, { ttl: 2 }), 'ttl-lejart');
  });
}

test('dinamikus NAT (Cisco): a pool elfogyása után a következő gép nem jut ki; használatban lévő szabály nem törölhető', () => {
  const f = feladatTeszt('nat-1');
  f.sw('R1', 'configure terminal', 'interface g0/0/0', 'ip nat inside', 'interface g0/0/1', 'ip nat outside', 'exit',
    'access-list 1 permit 192.168.10.0 0.0.0.255', 'ip nat pool P 198.51.100.3 198.51.100.3 prefix-length 29', 'ip nat inside source list 1 pool P', 'end');
  assert.equal(tcp(f, 'PC1', NET, 80), 'kapcsolodott');
  assert.notEqual(tcp(f, 'PC2', NET, 80), 'kapcsolodott');
  assert.match(f.sw('R1', 'configure terminal', 'no ip nat inside source list 1 pool P').join('\n'), /in use/);
  f.sw('R1', 'end', 'clear ip nat translation *', 'configure terminal');
  assert.deepEqual(f.sw('R1', 'no ip nat inside source list 1 pool P'), []);
});

test('hibakereső feladat: javítás előtt a célok nem teljesülnek', () => {
  for (const gyarto of ['cisco', 'mikrotik']) {
    const f = feladatTeszt('nat-2', null, gyarto);
    let e = null;
    ellenoriz(f, { kesz: (x) => { e = x; } });
    f.lep(300000);
    assert.ok(e.filter((x) => !x.ok).length >= 4, gyarto);
  }
});

test('hairpin (MikroTik): szabály nélkül belülről a nyilvános cím nem megy', () => {
  const f = pat('mikrotik');
  f.sw('R1', '/ip firewall nat add chain=dstnat dst-address=203.0.113.1 protocol=tcp dst-port=80 action=dst-nat to-addresses=192.168.10.10');
  assert.notEqual(tcp(f, 'PC1', '203.0.113.1', 80), 'kapcsolodott');
  f.sw('R1', '/ip firewall nat add chain=srcnat src-address=192.168.10.0/24 dst-address=192.168.10.10 out-interface=ether2 action=masquerade');
  assert.equal(tcp(f, 'PC2', '203.0.113.1', 80), 'kapcsolodott');
});
