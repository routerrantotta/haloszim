/**
 * Csomagszűrés: ACL (nyelvtan, kimenetek, működés), ZBF, MikroTik tűzfal, kapcsolatkövetés,
 * és a gépek új próbái (telnet, nslookup).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { konfigbol, feladatTeszt } from './segito.js';
import { Munkamenet } from '../src/cli/terminal-munkamenet.js';
import { iosRouter } from '../src/gyartok/ios/index.js';
import { ujRouter4331 } from '../src/modell/router.js';
import { Ora } from '../src/mag/ido.js';
import { aceElemez, aceSzoveg } from '../src/gyartok/ios/acl-nyelvtan.js';
import { tcpKapcsolodik, dnsKerdez, egyPing } from '../src/mag/vegpont.js';
import { ctAllapot, ctLista, aclDont } from '../src/mag/tuzfal.js';
import { szuroProba } from '../src/mag/router.js';
import { PcMunkamenet } from '../src/cli/pc-munkamenet.js';

void konfigbol;

function routerMm() {
  const mm = new Munkamenet({ szemelyiseg: iosRouter, eszkoz: ujRouter4331({ hostname: 'R1' }), ora: new Ora() });
  const fut = (...sorok) => {
    let k = [];
    for (const s of sorok) k = mm.bevitel(s).kimenet.filter((x) => typeof x === 'string');
    return k;
  };
  fut('enable', 'configure terminal');
  return { mm, fut, r: mm.eszkoz };
}

/** Egy próba eredménye a szimulált órán (a hálózatot lépteti, amíg kész nincs). */
function proba(f, fn) {
  let e = null;
  fn((x) => { e = x; });
  for (let i = 0; i < 40 && !e; i++) f.lep(1000);
  return e;
}

test('ACL-nyelvtan: standard és kiterjesztett sor, a wildcard a cím „nem érdekel” bitjeit elhagyja', () => {
  const a = aceElemez(['192.168.10.77', '0.0.0.255'], true);
  assert.ok(a.ok);
  assert.equal(aceSzoveg({ muvelet: 'permit', ...a.ace }, true, 'show'), 'permit 192.168.10.0, wildcard bits 0.0.0.255');
  const b = aceElemez('tcp any host 192.168.30.10 eq 80 log'.split(' '), false);
  assert.equal(aceSzoveg({ muvelet: 'permit', ...b.ace }, false), 'permit tcp any host 192.168.30.10 eq www log');
  const c = aceElemez('udp any eq domain host 192.168.30.11'.split(' '), false);
  assert.equal(c.ace.forrasPort.a, 53);
  assert.ok(aceElemez('tcp any host'.split(' '), false).vege, 'hiányos sor');
  assert.equal(aceElemez('tcp foo any'.split(' '), false).index, 1, 'a hiba helye');
});

test('show access-lists: sorszámok, deny-igazítás, a standard listában a host-sorok elöl; a running-config blokkjai', () => {
  const { fut } = routerMm();
  fut('access-list 10 remark teszt', 'access-list 10 deny 192.168.20.0 0.0.0.255', 'access-list 10 permit any',
    'ip access-list standard SZV', 'deny 192.168.20.0 0.0.0.255', 'permit any', '5 deny host 10.1.1.1');
  const k = fut('do show access-lists');
  assert.deepEqual(k.slice(0, 3), ['Standard IP access list 10', '    10 deny   192.168.20.0, wildcard bits 0.0.0.255', '    20 permit any']);
  assert.equal(k[4], '    5 deny   10.1.1.1');
  const rc = fut('do show running-config');
  assert.ok(rc.includes('access-list 10 remark teszt'));
  assert.ok(rc.includes('ip access-list standard SZV'));
});

test('ACL-szerkesztés: no access-list N … az egész listát törli; dupla sorszám; a lefedett host-sor hibát ad', () => {
  const { fut, r } = routerMm();
  fut('access-list 10 deny 192.168.20.0 0.0.0.255', 'access-list 10 permit any');
  fut('no access-list 10 deny 192.168.20.0 0.0.0.255');
  assert.equal(r.acl['10'], undefined, 'a teljes lista törlődött');
  fut('ip access-list standard A', 'deny 192.168.20.0 0.0.0.255', 'permit any');
  assert.deepEqual(fut('10 deny any'), ['% Duplicate sequence number']);
  assert.match(fut('15 deny host 192.168.20.5')[0], /part of the existing rule at sequence num 10/);
  fut('ip access-list resequence A 100 5');
  assert.deepEqual(r.acl.A.sorok.map((s) => s.sorszam), [100, 105]);
  assert.deepEqual(fut('ip access-list extended A'), ['% A named standard IP access list with this name already exists']);
});

test('ACL-döntés: első egyezés, rejtett tiltás, established, nem létező lista átenged', () => {
  const { fut, r } = routerMm();
  fut('ip access-list extended X', 'permit tcp any 192.168.30.0 0.0.0.255 established', 'permit udp any host 10.0.0.1 eq domain');
  const tcp = (jelzok) => ({ forrasIp: '1.1.1.1', celIp: '192.168.30.5', protokoll: 'tcp', tcp: { forrasPort: 80, celPort: 50000, jelzok } });
  assert.equal(aclDont(r, 'X', tcp('S')).engedi, false, 'SYN: nincs ACK');
  assert.equal(aclDont(r, 'X', tcp('SA')).engedi, true, 'SYN-ACK: established');
  assert.equal(aclDont(r, 'X', { forrasIp: '1.1.1.1', celIp: '10.0.0.1', protokoll: 'udp', udp: { port: 53, forrasPort: 5000 } }).engedi, true);
  assert.equal(aclDont(r, 'X', { forrasIp: '1.1.1.1', celIp: '10.0.0.1', protokoll: 'icmp', icmp: { tipus: 'echo-keres' } }).engedi, false, 'rejtett tiltás');
  assert.equal(aclDont(r, 'NINCS', tcp('S')).engedi, true, 'nem létező ACL: átenged');
});

test('acl-gyak (Cisco): a tiltott csomagra a router ICMP 3/13-mal válaszol; a gép telnetje és nslookup-ja', () => {
  const f = feladatTeszt('acl-gyak');
  const r1 = f.mm('R1');
  for (const s of ['configure terminal', 'ip access-list extended V', 'deny tcp any host 192.168.30.10 eq www', 'permit ip any any',
    'interface g0/0/1', 'ip access-group V in', 'end']) r1.bevitel(s);
  const h = f.halozat;
  const vendeg = f.eszkoz('VENDEG-PC');
  proba(f, (k) => egyPing(h, vendeg, '192.168.30.10', k)); // ARP-ok
  proba(f, (k) => egyPing(h, vendeg, '192.168.30.11', k));
  const t = proba(f, (k) => tcpKapcsolodik(h, vendeg, '192.168.30.10', 80, k));
  assert.equal(t.fajta, 'elerhetetlen');
  assert.equal(t.kod, 13);
  assert.equal(proba(f, (k) => tcpKapcsolodik(h, vendeg, '192.168.30.10', 443, k)).fajta, 'kapcsolodott');
  assert.equal(proba(f, (k) => tcpKapcsolodik(h, vendeg, '192.168.30.10', 22, k)).fajta, 'elutasitva', 'zárt port: RST');
  assert.equal(proba(f, (k) => dnsKerdez(h, vendeg, '192.168.30.11', 'web.ceg.lan', k)).cim, '192.168.30.10');
  assert.equal(proba(f, (k) => dnsKerdez(h, vendeg, '192.168.30.11', 'nincs.ceg.lan', k)).fajta, 'nincs');
  // A PC parancssora
  const pc = new PcMunkamenet({ eszkoz: vendeg, halozat: h });
  const sorok = [];
  for (const e of pc.bevitel('telnet 192.168.30.10 80').kimenet) if (e && e.folyamat) e.folyamat((x) => sorok.push(x), () => {});
  f.lep(20000);
  assert.ok(sorok.includes('Could not open connection to the host, on port 80: Connect failed'));
  assert.ok(sorok.some((x) => x.includes('administratively prohibited')));
});

test('VTY: az access-class csak a megengedett gépet engedi telnetezni', () => {
  const f = feladatTeszt('acl-gyak');
  const r1 = f.mm('R1');
  for (const s of ['configure terminal', 'ip access-list standard ADMIN', 'permit host 192.168.10.10', 'line vty 0 4', 'access-class ADMIN in', 'end']) r1.bevitel(s);
  const h = f.halozat;
  assert.equal(proba(f, (k) => tcpKapcsolodik(h, f.eszkoz('ADMIN-PC'), '192.168.10.1', 23, k)).fajta, 'kapcsolodott');
  assert.equal(proba(f, (k) => tcpKapcsolodik(h, f.eszkoz('IRODA-PC'), '192.168.10.1', 23, k)).fajta, 'elutasitva');
  assert.ok(f.sw('R1', 'show running-config').includes(' access-class ADMIN in'));
});

test('ZBF: zónák között alapból semmi, az inspect visszaengedi a választ, a zónán kívüli interfész sem forgalmaz', () => {
  const f = feladatTeszt('zbf-gyak');
  const r1 = f.mm('R1');
  const h = f.halozat;
  const r = f.eszkoz('R1');
  for (const s of ['configure terminal', 'zone security BELSO', 'zone security KULSO', 'class-map type inspect match-any CM', 'match protocol tcp',
    'match protocol icmp', 'policy-map type inspect PM', 'class type inspect CM', 'inspect', 'exit', 'exit',
    'zone-pair security BK source BELSO destination KULSO', 'service-policy type inspect PM', 'interface g0/0/0', 'zone-member security BELSO',
    'interface s0/1/0', 'zone-member security KULSO', 'end']) r1.bevitel(s);
  const iroda = f.eszkoz('IRODA-PC');
  const ip = iroda.ip;
  assert.equal(szuroProba(h, r, { forrasIp: ip, celIp: '198.51.100.80', protokoll: 'tcp', port: 80 }).engedi, true);
  assert.equal(szuroProba(h, r, { forrasIp: '198.51.100.80', celIp: ip, protokoll: 'icmp' }).engedi, false);
  assert.match(szuroProba(h, r, { forrasIp: ip, celIp: '192.168.30.10', protokoll: 'tcp', port: 80 }).ok, /nincs zónában/);
  proba(f, (k) => egyPing(h, iroda, '198.51.100.80', k));
  assert.equal(proba(f, (k) => tcpKapcsolodik(h, iroda, '198.51.100.80', 80, k)).fajta, 'kapcsolodott');
  assert.ok(ctLista(h, r).some((e) => e.zbf && e.zbf.zp === 'BK' && e.proto === 'tcp'));
  assert.ok(f.sw('R1', 'show policy-map type inspect zone-pair sessions').some((s) => / tcp SIS_OPEN/.test(s)));
  assert.equal(proba(f, (k) => egyPing(h, f.eszkoz('NET'), ip, k)).fajta, 'idotullepes', 'kívülről: eldobva');
  // A router (self zóna) alapból szabad: a soros címe pingelhető kívülről.
  assert.equal(proba(f, (k) => egyPing(h, f.eszkoz('NET'), '203.0.113.1', k)).fajta, 'valasz');
});

test('ZBF-parancsok: hibaüzenetek, class-default csak drop/pass, running-config blokkok', () => {
  const { fut } = routerMm();
  assert.deepEqual(fut('zone-pair security X source A destination B'), ['% Zone A not found']);
  fut('zone security A', 'exit', 'interface g0/0/0');
  assert.deepEqual(fut('zone-member security NINCS'), ['% Zone NINCS not found']);
  fut('zone-member security A', 'exit', 'policy-map type inspect PM', 'class class-default');
  assert.deepEqual(fut('inspect'), ['% inspect action is not supported for class-default']);
  assert.deepEqual(fut('class type inspect NINCS'), ['% inspect class-map NINCS not configured']);
  const rc = fut('do show running-config');
  assert.ok(rc.includes('policy-map type inspect PM'));
  assert.ok(rc.includes(' zone-member security A'));
  assert.ok(fut('do show zone security').includes('zone self'));
});

test('MikroTik: saját lánc (jump/return), reject tcp-reset, place-before, print stats where, export', () => {
  const f = feladatTeszt('acl-gyak', null, 'mikrotik');
  const h = f.halozat;
  const r = f.eszkoz('R1');
  f.sw('R1', '/ip firewall filter add chain=forward action=jump jump-target=v in-interface=ether3',
    '/ip firewall filter add chain=v action=reject reject-with=tcp-reset protocol=tcp dst-port=80',
    '/ip firewall filter add chain=v action=return',
    '/ip firewall filter add chain=forward action=drop in-interface=ether3 protocol=icmp place-before=0 comment=elso');
  assert.equal(r.mtSzurok[0].komment, 'elso');
  const vendeg = f.eszkoz('VENDEG-PC');
  assert.equal(proba(f, (k) => tcpKapcsolodik(h, vendeg, '192.168.30.10', 80, k)).fajta, 'elutasitva', 'tcp-reset: RST a routertől');
  assert.equal(proba(f, (k) => tcpKapcsolodik(h, vendeg, '192.168.30.10', 443, k)).fajta, 'kapcsolodott', 'return után a forward lánc engedi');
  assert.equal(proba(f, (k) => egyPing(h, vendeg, '192.168.30.10', k)).fajta, 'idotullepes');
  const stats = f.sw('R1', '/ip firewall filter print stats where chain=v');
  assert.equal(stats.filter((s) => /^\s+\d+\s+v\s/.test(s)).length, 2);
  assert.ok(f.sw('R1', '/export').some((s) => s === 'add action=reject chain=v dst-port=80 protocol=tcp reject-with=tcp-reset'));
  f.sw('R1', '/ip firewall filter move 0');
  assert.equal(r.mtSzurok[r.mtSzurok.length - 1].komment, 'elso', 'move cél nélkül: a végére');
});

test('MikroTik kapcsolatkövetés: new / established / invalid; /ip firewall connection print; /ip service address', () => {
  const f = feladatTeszt('acl-gyak', null, 'mikrotik');
  const h = f.halozat;
  const r = f.eszkoz('R1');
  const cs = { forrasIp: '1.2.3.4', celIp: '192.168.10.5', protokoll: 'tcp', tcp: { forrasPort: 80, celPort: 40000, jelzok: 'A' } };
  assert.equal(ctAllapot(h, r, cs), 'invalid', 'kéretlen ACK');
  assert.equal(ctAllapot(h, r, { ...cs, tcp: { ...cs.tcp, jelzok: 'S' } }), 'new');
  const iroda = f.eszkoz('IRODA-PC');
  assert.equal(proba(f, (k) => tcpKapcsolodik(h, iroda, '198.51.100.80', 80, k)).fajta, 'kapcsolodott');
  assert.ok(f.sw('R1', '/ip firewall connection print').some((s) => /SAC tcp\s+192\.168\.10\.\d+:\d+\s+198\.51\.100\.80:80\s+established/.test(s)));
  f.sw('R1', '/ip service set telnet address=192.168.10.10/32');
  assert.equal(proba(f, (k) => tcpKapcsolodik(h, iroda, '192.168.10.1', 23, k)).fajta, 'elutasitva');
  assert.equal(proba(f, (k) => tcpKapcsolodik(h, f.eszkoz('ADMIN-PC'), '192.168.10.1', 23, k)).fajta, 'kapcsolodott');
  assert.ok(f.sw('R1', '/export').includes('set telnet address=192.168.10.10/32'));
});

test('A ? súgó az ACL-sor közepén is a következő lehetőségeket mutatja', () => {
  const { mm } = routerMm();
  const k = mm.sugo('access-list 110 permit tcp any host 1.1.1.1 ').kimenet.join('\n');
  assert.match(k, /eq/);
  assert.match(k, /established/);
  assert.match(k, /<cr>/);
  assert.equal(mm.kiegeszit('access-list 110 permit tcp any host 1.1.1.1 eq ww'), 'access-list 110 permit tcp any host 1.1.1.1 eq www ');
});
