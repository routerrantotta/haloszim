/**
 * NTP, syslog, SNMP: a működés és a hibás esetek.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt } from './segito.js';
import { munkamenetKeszit } from '../src/gyartok/index.js';
import { PcMunkamenet } from '../src/cli/pc-munkamenet.js';

function kornyezet(azon, gyarto = 'cisco') {
  const f = feladatTeszt(azon, null, gyarto);
  const mmek = new Map();
  const ir = (nev, ...sorok) => {
    const e = f.eszkoz(nev);
    if (!mmek.has(nev)) mmek.set(nev, e.tipus === 'pc' ? new PcMunkamenet({ eszkoz: e, halozat: f.halozat }) : munkamenetKeszit(e, f.halozat.ora));
    const ki = [];
    for (const s of sorok) {
      for (const k of mmek.get(nev).bevitel(s).kimenet) {
        if (k && k.folyamat) {
          k.folyamat((x) => ki.push(x), () => {});
          f.lep(5000);
        } else ki.push(k);
      }
    }
    f.lep(15000);
    return ki.join('\n');
  };
  return { f, ir };
}

const CISCO = ['enable', 'configure terminal'];

test('NTP: rossz kulccsal nincs szinkron, jó kulccsal van; R2 R1-től stratum 4-et mutat', () => {
  const { f, ir } = kornyezet('felugyelet-1');
  ir('R1', ...CISCO, 'ntp authentication-key 1 md5 rossz', 'ntp trusted-key 1', 'ntp authenticate', 'ntp server 192.168.20.10 key 1');
  assert.equal(f.eszkoz('R1').ntp.szinkron, null);
  assert.match(ir('R1', 'do show ntp status'), /unsynchronized/);
  ir('R1', 'ntp authentication-key 1 md5 Ora2027');
  assert.match(ir('R1', 'do show ntp status'), /synchronized, stratum 3, reference is 192\.168\.20\.10/);
  assert.match(ir('R1', 'do show clock'), /^\d\d:\d\d:\d\d\.\d{3} UTC Mon Jan 4 2027/);
  ir('R2', ...CISCO, 'ntp server 10.0.0.1');
  assert.match(ir('R2', 'do show ntp status'), /stratum 4, reference is 10\.0\.0\.1/);
});

test('NTP: a szerver törlése után nincs szinkron', () => {
  const { f, ir } = kornyezet('felugyelet-1');
  ir('R1', ...CISCO, 'ntp server 192.168.20.10');
  assert.ok(f.eszkoz('R1').ntp.szinkron);
  ir('R1', 'no ntp server 192.168.20.10');
  assert.equal(f.eszkoz('R1').ntp.szinkron, null);
});

test('syslog: errors szinten a portváltozás (5-ös) nem megy el, notifications szinten igen', () => {
  const { f, ir } = kornyezet('felugyelet-1');
  ir('R1', ...CISCO, 'logging host 192.168.20.10', 'logging trap errors', 'interface g0/0/1', 'shutdown', 'exit');
  const srv = f.eszkoz('SRV');
  assert.ok(!(srv.syslogNaplo || []).some((e) => /LINK-5/.test(e.szoveg)));
  ir('R1', 'logging trap notifications', 'interface g0/0/1', 'no shutdown', 'shutdown', 'exit');
  assert.equal(srv.syslogNaplo.filter((e) => /LINK-5-CHANGED/.test(e.szoveg)).length, 1, 'egyszer érkezik meg');
  assert.match(ir('R1', 'do show logging'), /Trap logging: level notifications/);
  assert.match(ir('SRV', 'naplo'), /notifications/);
});

test('SNMP (Cisco): jó community, rossz community, ACL, v3 rossz jelszó', () => {
  const { ir } = kornyezet('felugyelet-2');
  ir('R1', ...CISCO, 'access-list 10 permit host 192.168.20.10', 'snmp-server community RRolvaso RO 10', 'snmp-server group G v3 priv', 'snmp-server user u G v3 auth sha jelszo123 priv aes 128 titok123');
  assert.match(ir('SRV', 'snmpget -v 2c -c RRolvaso 192.168.20.1 sysName'), /STRING: R1/);
  assert.match(ir('SRV', 'snmpget -v 2c -c rossz 192.168.20.1 sysName'), /Timeout/);
  assert.match(ir('PC1', 'snmpget -v 2c -c RRolvaso 192.168.20.1 sysName'), /Timeout/);
  const v3 = (a) => `snmpget -v 3 -u u -l authPriv -a SHA -A ${a} -x AES -X titok123 192.168.20.1 sysName`;
  assert.match(ir('SRV', v3('jelszo123')), /STRING: R1/);
  assert.match(ir('SRV', v3('nemjo1234')), /Authentication failure/);
});

test('SNMP (MikroTik): a public alapból válaszol, a read-access=no után nem; trap a port tiltásakor', () => {
  const { f, ir } = kornyezet('felugyelet-2', 'mikrotik');
  ir('R1', '/snmp set enabled=yes');
  assert.match(ir('SRV', 'snmpget -v 2c -c public 192.168.20.1 sysName'), /STRING: R1/);
  ir('R1', '/snmp community set public read-access=no');
  assert.match(ir('SRV', 'snmpget -v 2c -c public 192.168.20.1 sysName'), /Timeout/);
  ir('R1', '/snmp set trap-target=192.168.20.10 trap-version=2 trap-generators=interfaces', '/interface disable ether2', '/interface enable ether2');
  const trapek = f.eszkoz('SRV').trapek.map((t) => t.fajta);
  assert.ok(trapek.includes('linkDown') && trapek.includes('linkUp'), trapek.join());
  assert.match(ir('SRV', 'trapek'), /linkDown/);
  assert.match(ir('R1', '/log print'), /ether2 link down/);
});

test('ismeretlen vagy hibás snmp-parancs a használatot írja ki', () => {
  const { ir } = kornyezet('felugyelet-2');
  assert.match(ir('SRV', 'snmpget'), /Használat/);
  assert.match(ir('SRV', 'snmpwalk -v 2c -c x 1.2.3.4 nincsilyen'), /Használat/);
});
