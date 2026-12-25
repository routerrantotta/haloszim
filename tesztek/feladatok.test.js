/**
 * A feladatfájlok formai ellenőrzése: a vizsga és a gyakorló mód csak akkor működik jól,
 * ha a célok szövege tényleg parancs nélküli, és minden teendőnek van parancsa és tippje.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './segito.js';
import { feladatLista, feladatBetolt, feladatGyartok, gyartoValtozat } from '../src/feladat/betolto.js';
import { lepesAlak, idoSzoveg, MODOK } from '../src/nezet/panel.js';
import { feladatValtozat } from '../src/feladat/veletlen.js';

const CELTIPUSOK = ['vlan', 'vlan-nincs', 'access-port', 'trunk', 'alinterfesz', 'pc-ip', 'vtp', 'vtp-szinkron', 'ping', 'szoras',
  'rip', 'ripng', 'ipv6-routing', 'utvonal', 'ospf', 'ospf-szomszed', 'ospf-interfesz', 'ospf-terulet', 'ospf-range', 'ospf-kulso-osszegzes', 'ospf-vlink', 'ospf-utvonal', 'ospf-ujraeloszt', 'kezelo-ip', 'commit-megerositve', 'irb-nincs',
  'eigrp', 'eigrp-szomszed', 'eigrp-topologia', 'bgp', 'bgp-szomszed', 'bgp-ut', 'bgp-nem-hirdet', 'svi', 'routed-port', 'ip-routing',
  'stp-mod', 'stp-gyoker', 'stp-szerep', 'stp-edge', 'stp-guard', 'stp-regio', 'stp-hibaport', 'stp-prioritas', 'stp-koltseg',
  'tcp', 'dns', 'szures', 'acl-interfesz', 'acl-nincs', 'zona', 'zona-letezik', 'zbf-osztaly', 'zbf-szabalyzat', 'zbf-par', 'mt-cimlista', 'mt-lanc',
  'mt-szabaly', 'mt-zaro', 'ec-csatorna', 'ec-hiba', 'ec-hash', 'ec-trunk', 'ec-l3', 'nat', 'nat-oldal', 'arp-statikus', 'arp-idokorlat', 'proxy-arp',
  'fhrp', 'fhrp-szerep', 'glbp-fwd', 'track-obj', 'glbp-terheles',
  'mac-statikus', 'tukor', 'rspan-forras', 'rspan-cel', 'elfogott', 'elfogas-ures', 'flow-interfesz', 'flow-export', 'flow-monitor', 'gyujto', 'top-talkers', 'port-letiltva', 'mac-tanult', 'mac-oregedes', 'link', 'port-mod',
  'gepnev', 'port-ip', 'ssh-belepett', 'mentve', 'ujraindult', 'ios-titkos', 'ios-titkositas', 'ios-minhossz', 'ios-felhasznalo', 'ios-banner', 'ios-konzol', 'ios-domain', 'ios-ssh', 'ios-vty',
  'dhcp-kizart', 'dhcp-pool', 'dhcp-tartomany', 'dhcp-szerver', 'dhcp-fix', 'dhcp-helper', 'mt-pool', 'mt-dhcp-halozat', 'mt-dhcp-szerver', 'mt-lease', 'mt-relay', 'mt-kliens', 'dhcp-kliens', 'dhcp-port', 'dhcp-utvonal',
  'mt-felhasznalo', 'mt-admin-tiltva', 'mt-note', 'mt-service', 'mt-eros-ssh', 'mt-fajl', 'statikus', 'statikus-nincs', 'sla',
  'portsec', 'portsec-cim', 'portsec-sertes', 'portsec-recovery', 'portsec-letiltva', 'mt-rogzites', 'mt-hidszuro', 'hamis-dhcp', 'dhcp-sikertelen', 'snooping', 'trust', 'opt82', 'snoop-korlat', 'snoop-recovery', 'snoop-sertes', 'dai-be', 'dai-acl', 'dai-validate', 'dai-eldobott', 'arp-hamis', 'arp-tiszta', 'mt-snooping', 'mt-trusted', 'mt-add-arp', 'mt-arp-mod', 'mt-statikus-arp',
  'ntp-szinkron', 'ntp-hitelesitett', 'idozona', 'idobelyeg', 'syslog-cel', 'syslog-szint', 'syslog-erkezett', 'snmp-lekerdezes', 'snmp-korlatozott', 'snmp-v3', 'snmp-adat', 'snmp-trap', 'trap-erkezett',
  'junos-root', 'junos-felhasznalo', 'junos-uzenet', 'junos-ssh', 'junos-rescue'];

// Minden feladat minden gyártói változata (pl. a vlan-1 Cisco és MikroTik változata is).
const valtozatok = feladatLista().flatMap((f) => feladatGyartok(f).map((g) => ({ ...gyartoValtozat(f, g), azon: `${f.azon} (${g})` })));

for (const fd of valtozatok) {
  test(`${fd.azon}: a teendők céljai és a leírás parancs nélküliek (vizsga mód)`, () => {
    for (const b of fd.leiras) assert.ok(!b.includes('`'), `leírás: ${b}`);
    for (const l of fd.lepesek.map(lepesAlak)) {
      assert.ok(l.cel.length > 10, 'van cél');
      assert.ok(!l.cel.includes('`'), `a cél ne tartalmazzon parancsot: ${l.cel}`);
      assert.ok(l.parancsok.length > 0, `van parancs (oktató mód): ${l.cel}`);
      assert.ok(l.tippek.length > 0, `van tipp (gyakorló mód): ${l.cel}`);
    }
  });

  test(`${fd.azon}: típus, magyarázat, ismert céltípusok, betölthető`, () => {
    assert.ok(fd.tipus);
    assert.ok(fd.magyarazat && fd.magyarazat.length >= 3);
    for (const c of fd.celok) {
      assert.ok(CELTIPUSOK.includes(c.tipus), c.tipus);
      assert.ok(c.szoveg, 'minden célnak van szövege');
    }
    const f = feladatBetolt(feladatValtozat(fd, null));
    for (const e of fd.topologia.eszkozok) assert.ok(f.eszkoz(e.nev));
  });
}

test('régi formájú (szöveges) teendő is használható', () => {
  assert.deepEqual(lepesAlak('Csináld meg'), { cel: 'Csináld meg', parancsok: '', tippek: [] });
});

test('időkijelzés és módok', () => {
  assert.equal(idoSzoveg(0), '00:00');
  assert.equal(idoSzoveg(65999), '01:05');
  assert.equal(idoSzoveg(3723000), '1:02:03');
  assert.deepEqual(Object.keys(MODOK), ['oktato', 'gyakorlo', 'vizsga']);
});
