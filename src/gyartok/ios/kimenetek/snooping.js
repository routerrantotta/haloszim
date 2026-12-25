/** A DHCP snooping és a Dynamic ARP Inspection show parancsai (v0.29). */

import { macKettospont } from '../../../mag/dhcp.js';
import { macPontos } from '../../../mag/ethernet.js';
import { snoop, dai, daiStat, DAI_ALAP_LIMIT } from '../../../mag/snooping.js';
import { vlanListaTomor } from './interfaces.js';

const lista = (v) => (v.length ? vlanListaTomor(v) : 'none');
const erdekes = (sw, mezo, limit) => sw.portok.filter((p) => !p.virtualis && (p[mezo] || p[limit] !== undefined));

export function showSnooping(sw) {
  const s = snoop(sw);
  const k = [
    `Switch DHCP snooping is ${s.be ? 'enabled' : 'disabled'}`,
    'Switch DHCP gleaning is disabled',
    'DHCP snooping is configured on following VLANs:', lista(s.vlanok),
    'DHCP snooping is operational on following VLANs:', s.be ? lista(s.vlanok) : 'none',
    'DHCP snooping is configured on the following L3 Interfaces:', '',
    `Insertion of option 82 is ${s.opt82 ? 'enabled' : 'disabled'}`,
    '   circuit-id default format: vlan-mod-port',
    `   remote-id: ${macPontos(sw.mac)} (MAC)`,
    'Option 82 on untrusted port is not allowed',
    `Verification of hwaddr field is ${s.verifyMac ? 'enabled' : 'disabled'}`,
    'Verification of giaddr field is enabled',
    'DHCP snooping trust/rate is configured on the following Interfaces:', '',
    'Interface                  Trusted    Allow option    Rate limit (pps)',
    '-----------------------    -------    ------------    ----------------',
  ];
  for (const p of erdekes(sw, 'snoopTrust', 'snoopLimit')) {
    const igen = p.snoopTrust ? 'yes' : 'no';
    k.push(`${p.nev.padEnd(27)}${igen.padEnd(11)}${igen.padEnd(16)}${p.snoopLimit || 'unlimited'}`);
  }
  return k;
}

export function showSnoopingKotes(sw) {
  const s = snoop(sw);
  const most = sw.halozat ? sw.halozat.ora.ido : 0;
  const k = ['MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface',
    '------------------  ---------------  ----------  -------------  ----  --------------------'];
  for (const b of s.kotesek) {
    const hatra = b.lejar === null ? 'infinite' : String(Math.max(0, Math.round((b.lejar - most) / 1000)));
    k.push(`${macKettospont(b.mac).padEnd(20)}${b.ip.padEnd(17)}${hatra.padEnd(12)}${(b.kezi ? 'static' : 'dhcp-snooping').padEnd(15)}${String(b.vlan).padEnd(6)}${b.port}`);
  }
  k.push(`Total number of bindings: ${s.kotesek.length}`);
  return k;
}

export function showDai(sw) {
  const d = dai(sw);
  const jel = (b) => (b ? 'Enabled' : 'Disabled');
  const k = ['',
    `Source Mac Validation      : ${jel(d.validate.srcMac)}`,
    `Destination Mac Validation : ${jel(d.validate.dstMac)}`,
    `IP Address Validation      : ${jel(d.validate.ip)}`,
    '',
    ' Vlan     Configuration    Operation   ACL Match          Static ACL',
    ' ----     -------------    ---------   ---------          ----------'];
  for (const v of d.vlanok) {
    const f = d.szurok[v];
    k.push(`${String(v).padStart(5)}     ${'Enabled'.padEnd(17)}${'Active'.padEnd(12)}${(f ? f.nev : '').padEnd(19)}${f ? (f.statikus ? 'Yes' : 'No') : ''}`);
  }
  k.push('', ' Vlan     ACL Logging      DHCP Logging      Probe Logging', ' ----     -----------      ------------      -------------');
  for (const v of d.vlanok) k.push(`${String(v).padStart(5)}     ${'Deny'.padEnd(17)}${'Deny'.padEnd(18)}Off`);
  k.push('', ...showDaiStat(sw).slice(1));
  return k;
}

export function showDaiStat(sw) {
  const d = dai(sw);
  const n = (x, w) => String(x).padStart(w);
  const k = ['', ' Vlan      Forwarded        Dropped     DHCP Drops      ACL Drops', ' ----      ---------        -------     ----------      ---------'];
  for (const v of d.vlanok) { const s = daiStat(sw, v); k.push(`${n(v, 5)}${n(s.tovabb, 15)}${n(s.eldobott, 15)}${n(s.dhcpTiltas, 15)}${n(s.aclTiltas, 15)}`); }
  k.push('', ' Vlan   DHCP Permits    ACL Permits  Probe Permits   Source MAC Failures', ' ----   ------------    -----------  -------------   -------------------');
  for (const v of d.vlanok) { const s = daiStat(sw, v); k.push(`${n(v, 5)}${n(s.dhcpEngedely, 15)}${n(s.aclEngedely, 15)}${n(0, 15)}${n(s.srcMacHiba, 22)}`); }
  k.push('', ' Vlan   Dest MAC Failures   IP Validation Failures   Invalid Protocol Data', ' ----   -----------------   ----------------------   ---------------------');
  for (const v of d.vlanok) { const s = daiStat(sw, v); k.push(`${n(v, 5)}${n(s.dstMacHiba, 20)}${n(s.ipHiba, 25)}${n(0, 24)}`); }
  return k;
}

export function showDaiPortok(sw) {
  const d = dai(sw);
  const k = ['', ' Interface        Trust State     Rate (pps)    Burst Interval', ' ---------------  -----------     ----------    --------------'];
  for (const p of sw.portok.filter((x) => !x.virtualis)) {
    const limit = p.daiLimit === undefined ? (p.daiTrust || !d.vlanok.length ? 'None' : DAI_ALAP_LIMIT) : (p.daiLimit || 'None');
    k.push(` ${p.rovid.padEnd(17)}${(p.daiTrust ? 'Trusted' : 'Untrusted').padEnd(16)}${String(limit).padStart(10)}    ${limit === 'None' ? 'N/A' : '             1'}`);
  }
  return k;
}

export function showArpAcl(sw) {
  const k = [];
  for (const [nev, sorok] of Object.entries(sw.arpAclek || {})) {
    k.push(`ARP access list ${nev}`);
    for (const s of sorok) k.push(`    ${s.muvelet} ip host ${s.ip} mac host ${macPontos(s.mac)}`);
  }
  return k;
}

/** A running-config globális sorai. */
export function snoopGlobalisSorok(sw) {
  const s = [];
  const d = sw.dai;
  if (d) {
    if (d.vlanok.length) s.push(`ip arp inspection vlan ${vlanListaTomor(d.vlanok)}`);
    const v = [d.validate.srcMac && 'src-mac', d.validate.dstMac && 'dst-mac', d.validate.ip && 'ip'].filter(Boolean);
    if (v.length) s.push(`ip arp inspection validate ${v.join(' ')}`);
    for (const [vlan, f] of Object.entries(d.szurok)) s.push(`ip arp inspection filter ${f.nev} vlan ${vlan}${f.statikus ? ' static' : ''}`);
  }
  const n = sw.snoop;
  if (n) {
    if (n.vlanok.length) s.push(`ip dhcp snooping vlan ${vlanListaTomor(n.vlanok)}`);
    if (!n.opt82) s.push('no ip dhcp snooping information option');
    if (!n.verifyMac) s.push('no ip dhcp snooping verify mac-address');
    if (n.be) s.push('ip dhcp snooping');
  }
  for (const ok of ['arp-inspection', 'dhcp-rate-limit']) if (sw.snoopRecovery && sw.snoopRecovery[ok]) s.push(`errdisable recovery cause ${ok}`);
  return s;
}

export function snoopPortSorok(p) {
  const s = [];
  if (p.daiTrust) s.push(' ip arp inspection trust');
  if (p.daiLimit !== undefined) s.push(p.daiLimit ? ` ip arp inspection limit rate ${p.daiLimit}` : ' ip arp inspection limit none');
  if (p.snoopLimit) s.push(` ip dhcp snooping limit rate ${p.snoopLimit}`);
  if (p.snoopTrust) s.push(' ip dhcp snooping trust');
  return s;
}
