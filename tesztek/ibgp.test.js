/** iBGP: update-source, full mesh, next-hop-self, LOCAL_PREF (route-map és routing filter). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt } from './segito.js';
import { munkamenetKeszit } from '../src/gyartok/index.js';
import { bgpBejegyzes, bgpSzomszedok, mtSzabalyElemez } from '../src/mag/bgp.js';

/** Parancsok egy eszközön; a kimenet szövegként. */
function futtat(f, nev, sorok) {
  const mm = munkamenetKeszit(f.eszkoz(nev), f.halozat.ora);
  const ki = [];
  for (const s of sorok) ki.push(...mm.bevitel(s).kimenet.filter((x) => typeof x === 'string'));
  f.lep(20000);
  return ki.join('\n');
}

/** A bemutató összes parancsa (a megoldás), eszközönként sorrendben. */
function megold(f) {
  const mmek = new Map();
  for (const l of f.feladat.bemutato) {
    if (!l.be) continue;
    if (!mmek.has(l.eszkoz)) {
      const e = f.eszkoz(l.eszkoz);
      if (e.tipus === 'pc') continue;
      mmek.set(l.eszkoz, munkamenetKeszit(e, f.halozat.ora));
    }
    for (const s of l.be) mmek.get(l.eszkoz).bevitel(s);
    f.lep(20000);
  }
  return mmek;
}

const legjobb = (f, nev, halozat) => bgpBejegyzes(f.eszkoz(nev), halozat).utak.find((u) => u.legjobb);

test('loopback-szomszédság: update-source nélkül mindkét oldalon nem épül fel', () => {
  const f = feladatTeszt('ibgp-1');
  futtat(f, 'R1', ['enable', 'configure terminal', 'router bgp 65000', 'neighbor 2.2.2.2 remote-as 65000']);
  futtat(f, 'R2', ['enable', 'configure terminal', 'router bgp 65000', 'neighbor 1.1.1.1 remote-as 65000']);
  assert.notEqual(bgpSzomszedok(f.eszkoz('R2'))[0].allapot, 'Established');
});

test('a Cisco-megoldás után a running-config tartalmazza az iBGP-beállításokat', () => {
  const f = feladatTeszt('bgp-gyak');
  megold(f);
  const r2 = futtat(f, 'R2', ['enable', 'terminal length 0', 'show running-config', 'show route-map']);
  for (const sor of [' neighbor 1.1.1.1 update-source Loopback0', ' neighbor 1.1.1.1 next-hop-self',
    ' neighbor 203.0.113.5 route-map ISP2-BE in', 'route-map ISP2-BE permit 10', ' set local-preference 200']) {
    assert.ok(r2.includes(sor), sor);
  }
  assert.match(r2, /route-map ISP2-BE, permit, sequence 10/);
  assert.equal(legjobb(f, 'R1', '198.51.100.0/24').localPref, 200);
});

test('nem létező route-map a bejövő irányban mindent eldob', () => {
  const f = feladatTeszt('bgp-gyak');
  megold(f);
  futtat(f, 'R2', ['enable', 'configure terminal', 'no route-map ISP2-BE']);
  assert.equal(legjobb(f, 'R2', '198.51.100.0/24').kovetkezo, '1.1.1.1');
});

test('MikroTik: a megoldás exportja, és az accept nélküli szűrőlánc eldobja az utat', () => {
  const f = feladatTeszt('bgp-gyak', null, 'mikrotik');
  megold(f);
  const exp = futtat(f, 'R2', ['/export']);
  assert.match(exp, /\/routing filter rule\nadd chain=isp2-be rule="set bgp-local-pref 200; accept"/);
  assert.match(exp, /nexthop-choice=force-self/);
  assert.equal(legjobb(f, 'R1', '198.51.100.0/24').kovetkezo, '2.2.2.2');
  futtat(f, 'R2', ['/routing filter rule set 0 rule="set bgp-local-pref 200"']);
  assert.equal(legjobb(f, 'R2', '198.51.100.0/24').kovetkezo, '1.1.1.1');
});

test('a routing filter szabály értelmezése', () => {
  assert.deepEqual(mtSzabalyElemez('set bgp-local-pref 200; accept'), { feltetelek: [], akkor: [['localPref', 200], ['dontes', 'accept']], egyebkent: [] });
  assert.equal(mtSzabalyElemez('if (dst == 1.1.1.1) { accept }'), null);
});
