/**
 * BGP: a bgp-1 feladat hálózatán, Cisco (IOS-szerű) és MikroTik (RouterOS-szerű) routerekkel.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt } from './segito.js';
import { allapotCel } from '../src/feladat/ellenorzo.js';
import { bgpSzomszedok, bgpBejegyzes, bgpAllapot } from '../src/mag/bgp.js';
import { rosIdo } from '../src/gyartok/routeros/menuk-router.js';

/** Az alap Cisco-konfiguráció R1-en és R2-n (R3 a kiinduló állapotában marad). */
function ciscoAlap(f) {
  f.sw('R1', 'conf t', 'router bgp 65001', 'bgp router-id 1.1.1.1', 'neighbor 10.0.12.2 remote-as 65002',
    'neighbor 10.0.13.2 remote-as 65003', 'network 192.168.10.0 mask 255.255.255.0', 'end');
  f.sw('R2', 'conf t', 'router bgp 65002', 'bgp router-id 2.2.2.2', 'neighbor 10.0.12.1 remote-as 65001',
    'neighbor 10.0.23.2 remote-as 65003', 'network 192.168.20.0 mask 255.255.255.0', 'end');
  f.lep(20000);
}

function ciscoJavit(f) {
  f.sw('R3', 'conf t', 'router bgp 65003', 'no network 192.168.0.0 mask 255.255.0.0', 'network 192.168.30.0 mask 255.255.255.0', 'end');
  f.lep(5000);
}

function naplot(f) {
  const sorok = [];
  f.halozat.figyel((e) => { if (e.tipus === 'naplo') sorok.push(`${e.eszkoz.hostname} ${e.sor}`); });
  return sorok;
}

test('kiinduló állapot: R3 BGP-je fut, a szomszédai Active-ok, a hibás /16-os hálózat nem megy ki', () => {
  const f = feladatTeszt('bgp-1');
  f.lep(20000);
  const sz = bgpSzomszedok(f.eszkoz('R3'));
  assert.deepEqual(sz.map((n) => n.allapot), ['Active', 'Active']);
  assert.deepEqual(bgpAllapot(f.eszkoz('R3')).sajatok, []);
  const ki = f.sw('R3', 'show ip bgp summary');
  assert.ok(ki.some((s) => /^10\.0\.13\.1\s+4\s+65001\s+0\s+0\s+1\s+0\s+0 never\s+Active$/.test(s)), ki.join('\n'));
  assert.equal(allapotCel(f, { tipus: 'bgp', eszkoz: 'R3', halozatok: ['192.168.30.0/24'] }).ok, false);
  assert.ok(f.sw('R3', 'show running-config').includes(' network 192.168.0.0 mask 255.255.0.0'));
});

test('Cisco: a szomszédságok felépülnek, naplóüzenetekkel', () => {
  const f = feladatTeszt('bgp-1');
  const naplo = naplot(f);
  ciscoAlap(f);
  for (const [r, c] of [['R1', '10.0.12.2'], ['R1', '10.0.13.2'], ['R2', '10.0.12.1'], ['R2', '10.0.23.2'], ['R3', '10.0.13.1'], ['R3', '10.0.23.1']]) {
    assert.equal(allapotCel(f, { tipus: 'bgp-szomszed', eszkoz: r, cim: c }).ok, true, `${r} – ${c}`);
  }
  assert.ok(naplo.some((s) => /^R1 .*%BGP-5-ADJCHANGE: neighbor 10\.0\.13\.2 Up/.test(s)));
  const ki = f.sw('R1', 'show ip bgp summary');
  assert.equal(ki[0], 'BGP router identifier 1.1.1.1, local AS number 65001');
  assert.ok(ki.some((s) => /^10\.0\.12\.2\s+4\s+65002\s+\d+\s+\d+\s+\d+\s+0\s+0 \d\d:\d\d:\d\d\s+1$/.test(s)), ki.join('\n'));
});

test('Cisco: a network csak pontos egyezéssel hirdet; javítás után minden LAN mindenhol', () => {
  const f = feladatTeszt('bgp-1');
  ciscoAlap(f);
  assert.equal(bgpBejegyzes(f.eszkoz('R1'), '192.168.30.0/24'), null);
  ciscoJavit(f);
  assert.equal(allapotCel(f, { tipus: 'bgp', eszkoz: 'R3', as: 65003, routerId: '3.3.3.3', halozatok: ['192.168.30.0/24'], nincsHalozat: ['192.168.0.0/16'] }).ok, true);
  for (const r of ['R1', 'R2', 'R3']) {
    for (const h of ['192.168.10.0/24', '192.168.20.0/24', '192.168.30.0/24']) assert.ok(bgpBejegyzes(f.eszkoz(r), h), `${r}: ${h}`);
  }
  const t = f.sw('R1', 'show ip bgp');
  assert.ok(t.includes(' *>  192.168.10.0     0.0.0.0                  0         32768 i'), t.join('\n'));
  assert.ok(t.includes(' *>  192.168.20.0     10.0.12.2                0             0 65002 i'), t.join('\n'));
  assert.ok(t.includes(' *                    10.0.13.2                              0 65003 65002 i'), t.join('\n'));
  const rt = f.sw('R1', 'show ip route bgp');
  assert.ok(rt.some((s) => /^B\s+192\.168\.20\.0\/24 \[20\/0\] via 10\.0\.12\.2, \d\d:\d\d:\d\d$/.test(s)), rt.join('\n'));
});

test('Cisco: hurokvédelem – a saját hálózat nem jön vissza, a debug kiírja az elutasítást', () => {
  const f = feladatTeszt('bgp-1');
  const naplo = naplot(f);
  ciscoAlap(f);
  ciscoJavit(f);
  const b = bgpBejegyzes(f.eszkoz('R1'), '192.168.10.0/24');
  assert.equal(b.utak.length, 1);
  assert.equal(b.utak[0].honnan, null);
  f.sw('R2', 'debug ip bgp updates');
  f.sw('R1', 'clear ip bgp *');
  f.lep(20000);
  assert.ok(naplo.some((s) => s.startsWith('R2 ') && s.includes('DENIED due to: AS-PATH contains our own AS')), naplo.join('\n'));
});

test('Cisco: hibatűrés – a link kiesésekor a hosszabb úton megy tovább, visszakapcsolva újra a rövidebben', () => {
  const f = feladatTeszt('bgp-1');
  ciscoAlap(f);
  ciscoJavit(f);
  f.sw('R1', 'conf t', 'int g0/0/1', 'shutdown');
  f.lep(3000);
  assert.equal(allapotCel(f, { tipus: 'bgp-ut', eszkoz: 'R1', halozat: '192.168.20.0/24', asPath: '65003 65002', kovetkezo: '10.0.13.2' }).ok, true);
  assert.equal(allapotCel(f, { tipus: 'utvonal', eszkoz: 'R2', halozat: '192.168.10.0/24', kod: 'B', kovetkezo: '10.0.23.2' }).ok, true);
  f.sw('R1', 'no shutdown', 'end');
  f.lep(15000);
  assert.equal(allapotCel(f, { tipus: 'bgp-ut', eszkoz: 'R1', halozat: '192.168.20.0/24', asPath: '65002', kovetkezo: '10.0.12.2' }).ok, true);
});

test('Cisco: rossz remote-as → NOTIFICATION, nincs szomszédság; neighbor shutdown → Idle (Admin)', () => {
  const f = feladatTeszt('bgp-1');
  const naplo = naplot(f);
  f.sw('R1', 'conf t', 'router bgp 65001', 'neighbor 10.0.13.2 remote-as 65009', 'end');
  f.lep(10000);
  assert.ok(naplo.some((s) => s.startsWith('R1 ') && s.includes('%BGP-3-NOTIFICATION: sent to neighbor 10.0.13.2 passive 2/2 (peer in wrong AS) 2 bytes FDEB')), naplo.join('\n'));
  assert.ok(naplo.some((s) => s.startsWith('R3 ') && s.includes('%BGP-3-NOTIFICATION: received from neighbor 10.0.13.1')), naplo.join('\n'));
  assert.notEqual(bgpSzomszedok(f.eszkoz('R1'))[0].allapot, 'Established');
  f.sw('R1', 'conf t', 'router bgp 65001', 'neighbor 10.0.13.2 remote-as 65003', 'end');
  f.lep(10000);
  assert.equal(allapotCel(f, { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '10.0.13.2', as: 65003 }).ok, true);
  f.sw('R1', 'conf t', 'router bgp 65001', 'neighbor 10.0.13.2 shutdown', 'end');
  f.lep(2000);
  assert.ok(f.sw('R1', 'show ip bgp summary').some((s) => s.startsWith('10.0.13.2') && s.endsWith('Idle (Admin)')));
  assert.ok(naplo.some((s) => s.startsWith('R1 ') && s.includes('neighbor 10.0.13.2 Down Admin. shutdown')));
  assert.ok(naplo.some((s) => s.startsWith('R3 ') && s.includes('neighbor 10.0.13.1 Down BGP Notification received')));
});

test('Cisco: hibaüzenetek, running-config, súgó', () => {
  const f = feladatTeszt('bgp-1');
  assert.deepEqual(f.sw('R1', 'conf t', 'router bgp 65001', 'neighbor 10.0.12.2 shutdown'), ['% Specify remote-as or peer-group commands first']);
  assert.deepEqual(f.sw('R1', 'exit', 'router bgp 65005'), ['BGP is already running; AS is 65001']);
  f.sw('R1', 'router bgp 65001', 'bgp router-id 1.1.1.1', 'neighbor 10.0.12.2 remote-as 65002', 'network 192.168.10.0', 'end');
  const rc = f.sw('R1', 'show running-config');
  const i = rc.indexOf('router bgp 65001');
  assert.deepEqual(rc.slice(i, i + 5), ['router bgp 65001', ' bgp router-id 1.1.1.1', ' bgp log-neighbor-changes', ' network 192.168.10.0', ' neighbor 10.0.12.2 remote-as 65002']);
  const mm = f.mm('R1');
  f.sw('R1', 'conf t', 'router bgp 65001');
  assert.equal(mm.prompt(), 'R1(config-router)#');
  const sugo = mm.sugo('nei').kimenet.join('\n');
  assert.ok(sugo.includes('neighbor'), sugo);
  assert.deepEqual(f.sw('R1', 'end', 'show ip bgp 192.168.99.0'), ['% Network not in table']);
});

// ---------------------------------------------------------------------------
// MikroTik
// ---------------------------------------------------------------------------

function mtAlap(f) {
  f.sw('R1', '/routing bgp instance add name=bgp1 as=65001 router-id=1.1.1.1',
    '/routing bgp connection add name=toR2 instance=bgp1 remote.address=10.0.12.2 remote.as=65002 local.role=ebgp output.network=bgp-networks',
    '/routing bgp connection add name=toR3 instance=bgp1 remote.address=10.0.13.2 remote.as=65003 local.role=ebgp output.network=bgp-networks',
    '/ip firewall address-list add list=bgp-networks address=192.168.10.0/24');
  // rövidítve is
  f.sw('R2', '/rou bgp ins add name=bgp1 as=65002 router-id=2.2.2.2',
    '/rou bgp con add name=toR1 ins=bgp1 remote.address=10.0.12.1 remote.as=65001 local.role=ebgp output.network=bgp-networks',
    '/rou bgp con add name=toR3 ins=bgp1 remote.address=10.0.23.2 remote.as=65003 local.role=ebgp output.network=bgp-networks',
    '/ip fi add add list=bgp-networks address=192.168.20.0/24');
  f.lep(20000);
}

test('MikroTik: kapcsolatok, címlista (a hálózat címét tárolja), routing tábla a tartalék utakkal', () => {
  const f = feladatTeszt('bgp-1', null, 'mikrotik');
  assert.ok(f.sw('R3', '/ip firewall address-list print').some((s) => s.includes('bgp-networks  192.168.0.0/16')));
  mtAlap(f);
  assert.equal(allapotCel(f, { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '10.0.12.2', as: 65002 }).ok, true);
  assert.equal(allapotCel(f, { tipus: 'bgp', eszkoz: 'R1', as: 65001, routerId: '1.1.1.1', halozatok: ['192.168.10.0/24'] }).ok, true);
  const s = f.sw('R1', '/routing bgp session print');
  assert.equal(s[0], 'Flags: E - ESTABLISHED');
  assert.ok(s.some((x) => x.startsWith(' 0 E name="toR2" instance=bgp1')), s.join('\n'));
  f.sw('R3', '/ip firewall address-list set [find list=bgp-networks] address=192.168.30.0/24');
  f.lep(5000);
  const rt = f.sw('R1', '/ip route print');
  assert.equal(rt[0], 'Flags: D - DYNAMIC; A - ACTIVE; c - CONNECT, b - BGP');
  assert.ok(rt.some((x) => /^ {2}DAb 192\.168\.20\.0\/24\s+10\.0\.12\.2\s+main\s+20$/.test(x)), rt.join('\n'));
  assert.ok(rt.some((x) => /^ {2}D b 192\.168\.20\.0\/24\s+10\.0\.13\.2\s+main\s+20$/.test(x)), rt.join('\n'));
  const d = f.sw('R1', '/routing route print detail').join('\n');
  assert.ok(d.includes('.as-path="65003,65002"'), d);
  const adv = f.sw('R1', '/routing bgp advertisements print').join('\n');
  assert.ok(adv.includes('peer=toR2 dst=192.168.10.0/24') && adv.includes('as-path=sequence 65001'), adv);
});

test('MikroTik: hibatűrés az interfész letiltásával; ping a router saját címéről', () => {
  const f = feladatTeszt('bgp-1', null, 'mikrotik');
  mtAlap(f);
  f.sw('R1', '/interface disable ether2');
  f.lep(3000);
  assert.equal(allapotCel(f, { tipus: 'utvonal', eszkoz: 'R1', halozat: '192.168.20.0/24', kod: 'B', kovetkezo: '10.0.13.2' }).ok, true);
  f.sw('R1', '/interface enable ether2');
  f.lep(15000);
  assert.equal(allapotCel(f, { tipus: 'bgp-ut', eszkoz: 'R1', halozat: '192.168.20.0/24', asPath: '65002' }).ok, true);
  // A router pingje a LAN-címéről (a link címét R2 nem ismeri – azt a BGP nem hirdeti).
  const mm = f.mm('R1');
  const kim = [];
  for (const e of mm.bevitel('/ping 192.168.20.10 count=3 src-address=192.168.10.1').kimenet) {
    if (e && e.folyamat) e.folyamat((s) => kim.push(s), () => {});
  }
  f.lep(10000);
  // Az első csomag elveszhet (ARP a PC2 felé), a többinek meg kell jönnie.
  assert.ok(kim.some((s) => /received=[23] /.test(s)), kim.join('\n'));
  assert.ok(kim.some((s) => /^\s+\d 192\.168\.20\.10\s+56\s+\d+ /.test(s)), kim.join('\n'));
});

test('MikroTik: a kötelező local.role-t megkérdezi, hibás példánynév, export', () => {
  const f = feladatTeszt('bgp-1', null, 'mikrotik');
  const mm = f.mm('R1');
  f.sw('R1', '/routing bgp instance add name=bgp1 as=65001');
  assert.deepEqual(f.sw('R1', '/routing bgp connection add name=x instance=nincs remote.address=10.0.12.2'), ['input does not match any value of instance']);
  f.sw('R1', '/routing bgp connection add name=toR2 instance=bgp1 remote.address=10.0.12.2 remote.as=65002');
  assert.equal(mm.prompt(), 'local.role: ');
  f.sw('R1', 'ebgp');
  const ex = f.sw('R1', '/export');
  assert.ok(ex.includes('/routing bgp connection'));
  assert.ok(ex.includes('add instance=bgp1 local.role=ebgp name=toR2 remote.address=10.0.12.2 remote.as=65002'), ex.join('\n'));
  assert.ok(ex.includes('add as=65001 name=bgp1'), ex.join('\n'));
  assert.ok(ex.includes('# model = RB5009UG+S+'));
});

test('RouterOS időtartam-formátum', () => {
  assert.equal(rosIdo(180000), '3m');
  assert.equal(rosIdo(4070), '4s70ms');
  assert.equal(rosIdo(0), '0s');
  assert.equal(rosIdo(90061500), '1d1h1m1s500ms');
});
