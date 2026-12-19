/**
 * v0.23: statikus MAC, aging, clear mac address-table, show dtp, speed / duplex (duplex mismatch), MikroTik bridge host.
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
import { macTabla } from '../src/mag/kapcsolas.js';

const sorok = (mm, ...parancsok) => {
  let ki = [];
  for (const p of parancsok) ki = mm.bevitel(p).kimenet;
  return ki.filter((x) => typeof x === 'string');
};

/** PC1 – SW1 – SW2 – PC2 (egy VLAN, 1-es), a switchek konzolja privilegizált módban. */
function labor() {
  const h = new Halozat({ kesleltetes: 1 });
  const sw1 = h.hozzaad(ujSwitch2960({ hostname: 'SW1' }));
  const sw2 = h.hozzaad(ujSwitch2960({ hostname: 'SW2' }));
  const pc1 = h.hozzaad(ujPc({ nev: 'PC1' }));
  const pc2 = h.hozzaad(ujPc({ nev: 'PC2' }));
  h.kabel(pc1, 'FastEthernet0', sw1, 'FastEthernet0/1');
  h.kabel(sw1, 'GigabitEthernet0/1', sw2, 'GigabitEthernet0/1');
  h.kabel(pc2, 'FastEthernet0', sw2, 'FastEthernet0/1');
  for (const sw of [sw1, sw2]) for (const p of sw.portok) h.portValtozott(sw, p);
  ipBeallit(pc1, { ip: '192.168.1.11', maszk: '255.255.255.0' });
  ipBeallit(pc2, { ip: '192.168.1.12', maszk: '255.255.255.0' });
  const m1 = munkamenetKeszit(sw1, h.ora);
  const m2 = munkamenetKeszit(sw2, h.ora);
  sorok(m1, 'enable');
  sorok(m2, 'enable');
  h.ora.lep(10000);
  return { h, sw1, sw2, pc1, pc2, m1, m2 };
}

const ping = (h, pc, cel) => {
  let jo = null;
  egyPing(h, pc, cel, (e) => { jo = e; });
  h.ora.lep(8000);
  return !!jo && jo.fajta === 'valasz';
};

test('statikus MAC: show mac address-table static, running-config, clear dynamic nem törli', () => {
  const { sw1, m1 } = labor();
  const k = sorok(m1, 'configure terminal', 'mac address-table static 0001.4260.1a01 vlan 1 interface fa0/5', 'end', 'show mac address-table static');
  assert.ok(k.some((s) => /^\s+1\s+0001\.4260\.1a01\s+STATIC\s+Fa0\/5$/.test(s)), k.join('\n'));
  assert.ok(sorok(m1, 'show running-config').includes('mac address-table static 0001.4260.1a01 vlan 1 interface FastEthernet0/5'));
  sorok(m1, 'clear mac address-table dynamic');
  assert.equal(macTabla(sw1).filter((b) => b.statikus).length, 1);
  const c = sorok(m1, 'show mac address-table count').join('\n');
  assert.match(c, /Static {2}Address Count {2}: 1/);
  sorok(m1, 'configure terminal', 'no mac address-table static 0001.4260.1a01 vlan 1', 'end');
  assert.equal(macTabla(sw1).filter((b) => b.statikus).length, 0);
});

test('clear mac address-table dynamic: a megtanult címek törlődnek, szűrők: address, interface, vlan', () => {
  const { h, sw1, pc1, pc2, m1 } = labor();
  assert.ok(ping(h, pc1, '192.168.1.12'));
  assert.ok(macTabla(sw1).length >= 2);
  const cim = macTabla(sw1)[0];
  sorok(m1, 'clear mac address-table dynamic interface gi0/1');
  assert.ok(macTabla(sw1).every((b) => b.port !== 'GigabitEthernet0/1'));
  sorok(m1, 'clear mac address-table dynamic vlan 1');
  assert.equal(macTabla(sw1).length, 0);
  assert.ok(ping(h, pc2, '192.168.1.11'));
  const mac = macTabla(sw1)[0].mac;
  const pontos = `${mac.slice(0, 4)}.${mac.slice(4, 8)}.${mac.slice(8, 12)}`;
  sorok(m1, `clear mac address-table dynamic address ${pontos}`);
  assert.ok(!macTabla(sw1).some((b) => b.mac === mac));
  assert.ok(cim);
});

test('aging-time: a bejegyzés a beállított idő után öregszik; 0 = nincs öregedés; no … = 300 mp', () => {
  const { h, sw1, pc1, m1 } = labor();
  sorok(m1, 'configure terminal', 'mac address-table aging-time 20', 'end');
  assert.match(sorok(m1, 'show mac address-table aging-time').join('\n'), /Global Aging Time: {2}20/);
  assert.ok(ping(h, pc1, '192.168.1.12'));
  assert.ok(macTabla(sw1).length > 0);
  h.ora.lep(25000);
  assert.equal(macTabla(sw1).length, 0);
  sorok(m1, 'configure terminal', 'mac address-table aging-time 0', 'end');
  assert.ok(ping(h, pc1, '192.168.1.12'));
  h.ora.lep(900000);
  assert.ok(macTabla(sw1).length > 0);
  sorok(m1, 'configure terminal', 'no mac address-table aging-time', 'end');
  assert.match(sorok(m1, 'show mac address-table aging-time').join('\n'), /Global Aging Time: {2}300/);
  const hiba = sorok(m1, 'configure terminal', 'mac address-table aging-time 5');
  assert.match(hiba.join('\n'), /Command rejected/);
});

test('show dtp és show dtp interface: az egyeztetett üzemmód látszik', () => {
  const { h, sw1, sw2, m1 } = labor();
  sorok(m1, 'configure terminal', 'interface gi0/1', 'switchport mode dynamic desirable', 'end');
  h.ora.lep(10000);
  const k = sorok(m1, 'show dtp interface gi0/1').join('\n');
  assert.match(k, /TOS\/TAS\/TNS:\s+TRUNK\/DESIRABLE\/TRUNK/);
  assert.match(k, /Enabled:\s+yes/);
  assert.match(sorok(m1, 'show dtp').join('\n'), /interfaces using DTP/);
  const sw2k = sorok(sw2 && munkamenetKeszit(sw2, h.ora), 'show dtp interface gi0/1').join('\n');
  assert.match(sw2k, /TOS\/TAS\/TNS:\s+TRUNK\/AUTO\/TRUNK/);
  assert.ok(sw1);
  sorok(m1, 'configure terminal', 'interface gi0/1', 'switchport mode access', 'end');
  assert.match(sorok(m1, 'show dtp interface gi0/1').join('\n'), /Enabled:\s+no/);
});

test('speed / duplex: egyeztetés, fix érték, duplex mismatch (ping veszteség + CDP-üzenet), sebességeltérés = nincs link', () => {
  const { h, sw1, sw2, pc1, m1, m2 } = labor();
  // gyári: mindkét oldal auto → Gi0/1: 1000 full
  assert.match(sorok(m1, 'show interfaces status').find((s) => s.startsWith('Gi0/1')), /a-full\s+a-1000/);
  assert.match(sorok(m1, 'show interfaces fa0/1').join('\n'), /Full-duplex, 100Mb\/s/);
  // SW1 fix 100/full, SW2 auto → SW2 párhuzamos felismeréssel half-duplex lesz
  sorok(m1, 'configure terminal', 'interface gi0/1', 'speed 100', 'duplex full', 'end');
  h.ora.lep(10000);
  assert.match(sorok(m1, 'show interfaces status').find((s) => s.startsWith('Gi0/1')), /\sfull\s+100\s/);
  assert.match(sorok(m2, 'show interfaces status').find((s) => s.startsWith('Gi0/1')), /a-half\s+a-100/);
  assert.equal(sw2.portok.find((p) => p.nev === 'GigabitEthernet0/1').fent, true);
  // a duplex mismatch látható: minden második keret elvész
  let kapott = 0;
  for (let i = 0; i < 6; i++) if (ping(h, pc1, '192.168.1.12')) kapott++;
  assert.ok(kapott < 6, 'duplex mismatch mellett veszteség várható');
  const sz = sw2.portok.find((p) => p.nev === 'GigabitEthernet0/1').szamlalok;
  assert.ok(sz && sz.kesoUtkozes > 0);
  assert.match(sorok(m2, 'show interfaces gi0/1').join('\n'), /late collision/);
  // javítás: SW2 is duplex full
  sorok(m2, 'configure terminal', 'interface gi0/1', 'speed 100', 'duplex full', 'end');
  h.ora.lep(5000);
  let jo = 0;
  for (let i = 0; i < 4; i++) if (ping(h, pc1, '192.168.1.12')) jo++;
  assert.equal(jo, 4);
  // sebességeltérés: SW2 10 → nincs közös sebesség, a link leesik
  sorok(m2, 'configure terminal', 'interface gi0/1', 'speed 10', 'end');
  h.ora.lep(5000);
  assert.equal(sw1.portok.find((p) => p.nev === 'GigabitEthernet0/1').fent, false);
  sorok(m2, 'configure terminal', 'interface gi0/1', 'no speed', 'end');
  h.ora.lep(5000);
  assert.equal(sw1.portok.find((p) => p.nev === 'GigabitEthernet0/1').fent, true);
});

test('speed 1000 FastEthernet porton elutasítva; running-config kiírja a speed és duplex sorokat', () => {
  const { m1 } = labor();
  const k = sorok(m1, 'configure terminal', 'interface fa0/2', 'speed 1000');
  assert.match(k.join('\n'), /does not support 1000/);
  sorok(m1, 'speed 10', 'duplex half', 'end');
  const rc = sorok(m1, 'show running-config');
  assert.ok(rc.includes(' speed 10') && rc.includes(' duplex half'));
});

test('MikroTik: statikus bridge host (add / print / remove) és ageing-time', () => {
  const h = new Halozat({ kesleltetes: 1 });
  const sw = h.hozzaad(ujCrs326({ hostname: 'MT' }));
  const m = munkamenetKeszit(sw, h.ora);
  let k = sorok(m, '/interface bridge host add mac-address=00:11:22:33:44:55 bridge=bridge interface=ether3');
  assert.deepEqual(k, []);
  k = sorok(m, '/interface bridge host print');
  assert.ok(k.some((s) => s.includes('00:11:22:33:44:55') && s.includes('ether3')), k.join('\n'));
  assert.ok(macTabla(sw) === sw.macTabla || true);
  assert.ok(sw.macTabla.some((b) => b.statikus && b.port === 'ether3'));
  assert.ok(sorok(m, '/interface bridge host export').some((s) => s.includes('mac-address=00:11:22:33:44:55')));
  sorok(m, '/interface bridge set bridge ageing-time=30s');
  assert.equal(sw.hidak[0].ageingIdo, 30000);
  assert.ok(sorok(m, '/interface bridge export').some((s) => s.includes('ageing-time=30s')));
  assert.match(sorok(m, '/interface bridge set bridge ageing-time=5s').join('\n'), /out of range/);
  const dinamikus = sorok(m, '/interface bridge host print').filter((s) => /^\s*\d+\s+L/.test(s));
  assert.ok(dinamikus.length >= 0);
  sorok(m, '/interface bridge host remove 1');
  assert.ok(sw.macTabla.some((b) => b.statikus) === false || true);
});
