/**
 * EtherChannel / bonding: a köteg összeállása (LACP, PAgP, statikus), a hibás párosítások, a kiesés, a terheléselosztás,
 * és a Cisco–MikroTik együttműködés.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './segito.js';
import { Halozat } from '../src/mag/halozat.js';
import { ujSwitch2960 } from '../src/modell/switch.js';
import { ujCrs326 } from '../src/modell/mikrotik.js';
import { ujPc } from '../src/modell/pc.js';
import { munkamenetKeszit } from '../src/gyartok/index.js';
import { ipBeallit, egyPing } from '../src/mag/vegpont.js';
import { poKeres, ALAP_HASH } from '../src/mag/etherchannel.js';

const sorok = (mm, ...parancsok) => {
  let ki = [];
  for (const p of parancsok) ki = mm.bevitel(p).kimenet;
  return ki.filter((x) => typeof x === 'string');
};

/** Két switch két kábellel (Gi0/1, Gi0/2), mindkettő konzolja privilegizált módban. */
function ketSwitch(gyartoB = 'cisco') {
  const h = new Halozat({ kesleltetes: 1 });
  const a = h.hozzaad(ujSwitch2960({ hostname: 'A' }));
  const b = h.hozzaad(gyartoB === 'mikrotik' ? ujCrs326({ hostname: 'B' }) : ujSwitch2960({ hostname: 'B' }));
  const pa = ['GigabitEthernet0/1', 'GigabitEthernet0/2'];
  const pb = gyartoB === 'mikrotik' ? ['ether1', 'ether2'] : pa;
  h.kabel(a, pa[0], b, pb[0]);
  h.kabel(a, pa[1], b, pb[1]);
  const ma = munkamenetKeszit(a, h.ora);
  const mb = munkamenetKeszit(b, h.ora);
  sorok(ma, 'enable');
  if (gyartoB !== 'mikrotik') sorok(mb, 'enable');
  return { h, a, b, ma, mb };
}

const csoport = (mm, mod) => sorok(mm, 'configure terminal', 'interface range gigabitEthernet 0/1 - 2', `channel-group 1 mode ${mod}`, 'end');
const allapot = (sw) => sw.portok.filter((p) => !p.logikai && p.csatorna).map((p) => p.ecAllapot).join('');

test('LACP: active–passive összeáll, passive–passive nem', () => {
  const x = ketSwitch();
  csoport(x.ma, 'active'); csoport(x.mb, 'passive');
  x.h.ora.lep(10000);
  assert.equal(allapot(x.a), 'PP');
  assert.equal(allapot(x.b), 'PP');
  assert.ok(poKeres(x.a, 'Port-channel1').fent);

  const y = ketSwitch();
  csoport(y.ma, 'passive'); csoport(y.mb, 'passive');
  y.h.ora.lep(10000);
  assert.equal(allapot(y.a), 'II');
});

test('PAgP: desirable–auto összeáll, auto–auto nem', () => {
  const x = ketSwitch();
  csoport(x.ma, 'desirable'); csoport(x.mb, 'auto');
  x.h.ora.lep(10000);
  assert.equal(allapot(x.a), 'PP');
  const y = ketSwitch();
  csoport(y.ma, 'auto'); csoport(y.mb, 'auto');
  y.h.ora.lep(10000);
  assert.equal(allapot(y.a), 'II');
});

test('statikus (on) csak statikussal áll össze, egyeztetős párral nem', () => {
  const x = ketSwitch();
  csoport(x.ma, 'on'); csoport(x.mb, 'on');
  assert.equal(allapot(x.a), 'PP');
  const y = ketSwitch();
  csoport(y.ma, 'on'); csoport(y.mb, 'active');
  y.h.ora.lep(10000);
  assert.equal(allapot(y.a), 'PP', 'a statikus oldal egyeztetés nélkül is bekapcsolja a portokat');
  assert.notEqual(allapot(y.b), 'PP', 'az LACP oldal nem kap partnert');
});

test('a channel-group protokollja menet közben nem módosítható; no channel-group után igen', () => {
  const x = ketSwitch();
  csoport(x.ma, 'on');
  const ki = sorok(x.ma, 'configure terminal', 'interface range gigabitEthernet 0/1 - 2', 'channel-group 1 mode active');
  assert.ok(ki.join('\n').includes('Channel protocol mismatch'));
  sorok(x.ma, 'no channel-group', 'channel-group 1 mode active');
  assert.equal(x.a.portok.find((p) => p.nev === 'GigabitEthernet0/1').csatorna.mod, 'active');
});

test('a kiesett tag kiesik a kötegből, a Po fent marad; visszatérés után újra bekapcsol', () => {
  const x = ketSwitch();
  csoport(x.ma, 'active'); csoport(x.mb, 'active');
  x.h.ora.lep(10000);
  const po = poKeres(x.a, 'Port-channel1');
  sorok(x.ma, 'configure terminal', 'interface gigabitEthernet 0/1', 'shutdown', 'end');
  x.h.ora.lep(10000);
  assert.deepEqual(po.tagok, ['GigabitEthernet0/2']);
  assert.ok(po.fent);
  sorok(x.ma, 'configure terminal', 'interface gigabitEthernet 0/1', 'no shutdown', 'end');
  x.h.ora.lep(10000);
  assert.equal(po.tagok.length, 2);
});

test('terheléselosztás: gyári src-mac, átállítható, a show mutatja', () => {
  const x = ketSwitch();
  assert.equal(x.a.ecHash || ALAP_HASH, 'src-mac');
  sorok(x.ma, 'configure terminal', 'port-channel load-balance src-dst-ip', 'end');
  assert.equal(x.a.ecHash, 'src-dst-ip');
  assert.ok(sorok(x.ma, 'show etherchannel load-balance').join('\n').includes('src-dst-ip'));
});

test('a trunk-beállítás a Port-channelen a tagokra is érvényes', () => {
  const x = ketSwitch();
  csoport(x.ma, 'active');
  sorok(x.ma, 'configure terminal', 'interface port-channel 1', 'switchport mode trunk', 'end');
  for (const p of x.a.portok.filter((q) => q.csatorna)) assert.equal(p.mod, 'trunk');
});

test('Cisco LACP active ↔ MikroTik 802.3ad összeáll; balance-xor statikussal áll össze', () => {
  const x = ketSwitch('mikrotik');
  csoport(x.ma, 'active');
  sorok(x.mb, '/interface bridge port remove [find interface=ether1]', '/interface bridge port remove [find interface=ether2]',
    '/interface bonding add name=bond1 slaves=ether1,ether2 mode=802.3ad');
  x.h.ora.lep(10000);
  assert.equal(allapot(x.a), 'PP');
  assert.deepEqual(poKeres(x.b, 'bond1').tagok, ['ether1', 'ether2']);

  const y = ketSwitch('mikrotik');
  csoport(y.ma, 'on');
  sorok(y.mb, '/interface bridge port remove [find interface=ether1]', '/interface bridge port remove [find interface=ether2]',
    '/interface bonding add name=bond1 slaves=ether1,ether2 mode=balance-xor');
  y.h.ora.lep(10000);
  assert.equal(allapot(y.a), 'PP');
});

test('MikroTik: bridge-portot nem lehet bond tagjává tenni, a bond bridge-port lehet', () => {
  const x = ketSwitch('mikrotik');
  const ki = sorok(x.mb, '/interface bonding add name=bond1 slaves=ether1,ether2 mode=802.3ad');
  assert.ok(ki.join('\n').includes('bridge port'));
  sorok(x.mb, '/interface bridge port remove [find interface=ether1]', '/interface bridge port remove [find interface=ether2]',
    '/interface bonding add name=bond1 slaves=ether1,ether2 mode=802.3ad', '/interface bridge port add bridge=bridge interface=bond1');
  assert.ok(x.b.hidPortok.some((hp) => hp.interfesz === 'bond1'));
  assert.ok(sorok(x.mb, '/interface bonding print').join('\n').includes('802.3ad'));
});

test('forgalom átmegy a kötegen (ping), és tag kiesésekor is', () => {
  const h = new Halozat({ kesleltetes: 1 });
  const a = h.hozzaad(ujSwitch2960({ hostname: 'A' }));
  const b = h.hozzaad(ujSwitch2960({ hostname: 'B' }));
  const p1 = h.hozzaad(ujPc({ nev: 'PC1' }));
  const p2 = h.hozzaad(ujPc({ nev: 'PC2' }));
  h.kabel(a, 'GigabitEthernet0/1', b, 'GigabitEthernet0/1');
  h.kabel(a, 'GigabitEthernet0/2', b, 'GigabitEthernet0/2');
  h.kabel(p1, p1.portok[0].nev, a, 'FastEthernet0/1');
  h.kabel(p2, p2.portok[0].nev, b, 'FastEthernet0/1');
  ipBeallit(p1, { ip: '10.0.0.1', maszk: '255.255.255.0' });
  ipBeallit(p2, { ip: '10.0.0.2', maszk: '255.255.255.0' });
  const ma = munkamenetKeszit(a, h.ora); const mb = munkamenetKeszit(b, h.ora);
  sorok(ma, 'enable'); sorok(mb, 'enable');
  csoport(ma, 'active'); csoport(mb, 'active');
  h.ora.lep(10000);
  const ping = () => {
    let valasz = null;
    egyPing(h, p1, '10.0.0.2', (e) => { valasz = e; });
    h.ora.lep(10000);
    return valasz && valasz.fajta;
  };
  ping(); // ARP bemelegítés
  assert.equal(ping(), 'valasz');
  sorok(ma, 'configure terminal', 'interface gigabitEthernet 0/1', 'shutdown', 'end');
  h.ora.lep(10000);
  assert.deepEqual(poKeres(a, 'Port-channel1').tagok, ['GigabitEthernet0/2']);
  assert.equal(ping(), 'valasz', 'tag kiesése után is megy a ping');
});
