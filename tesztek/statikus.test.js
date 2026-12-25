// v0.27: tartalék (floating) útvonal, ECMP, IP SLA / track, check-gateway, IPv6 distance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt } from './segito.js';
import { munkamenetKeszit } from '../src/gyartok/index.js';

function labor(gyarto, azon = 'statikus-1') {
  const f = feladatTeszt(azon, null, gyarto);
  const ms = new Map();
  const be = (nev, ...sorok) => {
    if (!ms.has(nev)) ms.set(nev, munkamenetKeszit(f.eszkoz(nev), f.halozat.ora));
    const ki = [];
    for (const s of sorok) {
      for (const e of ms.get(nev).bevitel(s).kimenet) ki.push(typeof e === 'string' ? e : e.szoveg ?? '');
      f.lep(2000);
    }
    return ki.join('\n');
  };
  return { f, be };
}

test('Cisco: az AD 5-ös tartalék útvonal csak a fő út kiesésekor kerül a táblába', () => {
  const { be } = labor('cisco');
  be('R1', 'enable', 'configure terminal', 'ip route 192.168.50.0 255.255.255.0 10.0.12.2', 'ip route 192.168.50.0 255.255.255.0 10.0.13.2 5');
  assert.match(be('R1', 'do show ip route'), /192\.168\.50\.0\/24 \[1\/0\] via 10\.0\.12\.2/);
  be('R1', 'interface g0/0/1', 'shutdown');
  const t = be('R1', 'do show ip route');
  assert.match(t, /192\.168\.50\.0\/24 \[5\/0\] via 10\.0\.13\.2/);
  be('R1', 'no shutdown');
  assert.match(be('R1', 'do show ip route'), /\[1\/0\] via 10\.0\.12\.2/);
});

test('Cisco: IP SLA + track leveszi a fő útvonalat, ha a távoli cél nem érhető el', () => {
  const { f, be } = labor('cisco');
  be('R3', 'enable', 'configure terminal', 'ip route 0.0.0.0 0.0.0.0 10.0.23.1', 'ip route 0.0.0.0 0.0.0.0 10.0.13.1 5');
  be('R1', 'enable', 'configure terminal',
    'ip route 192.168.50.0 255.255.255.0 10.0.13.2 5',
    'ip route 10.0.23.2 255.255.255.255 10.0.12.2',
    'ip sla 1', 'icmp-echo 10.0.23.2', 'frequency 5', 'exit',
    'ip sla schedule 1 life forever start-time now',
    'track 1 ip sla 1 reachability', 'exit',
    'ip route 192.168.50.0 255.255.255.0 10.0.12.2 track 1');
  f.lep(30000);
  assert.match(be('R1', 'do show ip route'), /\[1\/0\] via 10\.0\.12\.2/);
  be('R2', 'enable', 'configure terminal', 'interface g0/0/1', 'shutdown');
  f.lep(30000);
  assert.match(be('R1', 'do show ip route'), /\[5\/0\] via 10\.0\.13\.2/);
  assert.match(be('R1', 'do show track'), /Reachability is Down/);
  assert.match(be('R1', 'do show running-config'), /ip route 192\.168\.50\.0 255\.255\.255\.0 10\.0\.12\.2 track 1/);
  be('R2', 'no shutdown');
  f.lep(30000);
  assert.match(be('R1', 'do show ip route'), /\[1\/0\] via 10\.0\.12\.2/);
});

test('MikroTik: check-gateway=ping rekurzív útvonalon észreveszi a távoli hibát', () => {
  const { f, be } = labor('mikrotik');
  be('R3', '/ip route add dst-address=0.0.0.0/0 gateway=10.0.23.1', '/ip route add dst-address=0.0.0.0/0 gateway=10.0.13.1 distance=5');
  be('R1', '/ip route add dst-address=192.168.50.0/24 gateway=10.0.13.2 distance=5',
    '/ip route add dst-address=10.0.23.2/32 gateway=10.0.12.2 scope=10',
    '/ip route add dst-address=192.168.50.0/24 gateway=10.0.23.2 target-scope=11 check-gateway=ping');
  f.lep(40000);
  assert.match(be('R1', '/ip route print'), /As\s+192\.168\.50\.0\/24\s+10\.0\.23\.2/);
  be('R2', '/interface disable ether2');
  f.lep(40000);
  assert.match(be('R1', '/ip route print'), /As\s+192\.168\.50\.0\/24\s+10\.0\.13\.2/);
  const exp = be('R1', '/ip route export');
  assert.match(exp, /check-gateway=ping/);
  assert.doesNotMatch(exp, /distance=1\b|scope=30/);
});

test('MikroTik: két egyforma útvonal ECMP, + jelzővel', () => {
  const { be } = labor('mikrotik', 'statikus-2');
  be('R1', '/ip route add dst-address=192.168.50.0/24 gateway=10.0.12.2', '/ip route add dst-address=192.168.50.0/24 gateway=10.0.13.2');
  const t = be('R1', '/ip route print');
  assert.equal((t.match(/As\+\s+192\.168\.50\.0\/24/g) || []).length, 2);
});

test('Cisco IPv6: AD 5-ös tartalék útvonal átveszi a forgalmat', () => {
  const { be } = labor('cisco', 'statikus-3');
  be('R1', 'enable', 'configure terminal', 'ipv6 unicast-routing',
    'ipv6 route 2001:DB8:ACAD:4::/64 2001:DB8:ACAD:12::2', 'ipv6 route 2001:DB8:ACAD:4::/64 2001:DB8:ACAD:13::2 5');
  assert.match(be('R1', 'do show ipv6 route'), /\[1\/0\]/);
  be('R1', 'interface g0/0/1', 'shutdown');
  assert.match(be('R1', 'do show ipv6 route'), /\[5\/0\]/);
});
