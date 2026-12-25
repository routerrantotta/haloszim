/**
 * DHCP show-kimenetek és running-config sorok (Cisco IOS XE jellegű).
 * A formák emlékezetből készültek – valódi eszközön ellenőrizendők (docs/forrasok.md „v0.26”).
 */

import { ipSzam, ipSzoveg, prefixHossz, halozatSzam } from '../../../mag/ip.js';
import { kizartE, kliensAzon, macPontos, CISCO_BERLET } from '../../../mag/dhcp.js';

const HONAPOK = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Lejárat a szimulált órából (a szimulátor órája itt 2026. március 1-jétől számol). */
function lejaratSzoveg(ms) {
  if (ms === null) return 'Infinite';
  const d = new Date(Date.UTC(2026, 2, 1) + ms);
  const h = d.getUTCHours();
  return `${HONAPOK[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, '0')} ${d.getUTCFullYear()} `
    + `${String(h % 12 || 12).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

const kotesek = (r) => Object.entries(r.dhcpKotesek || {}).sort((a, b) => ipSzam(a[0]) - ipSzam(b[0]));

export function showDhcpBinding(r) {
  const s = ['Bindings from all pools not associated with VRF:',
    'IP address      Client-ID/                 Lease expiration        Type       State      Interface',
    '                Hardware address/', '                User name'];
  for (const [ip, k] of kotesek(r)) {
    s.push(`${ip.padEnd(16)}${kliensAzon(k.mac).padEnd(27)}${lejaratSzoveg(k.lejar).padEnd(24)}${k.fajta.padEnd(11)}${'Active'.padEnd(11)}${k.port}`);
  }
  return s;
}

export function showDhcpPool(r) {
  const s = [];
  const poolok = r.dhcp ? Object.entries(r.dhcp.poolok) : [];
  for (const [nev, p] of poolok) {
    if (!p.halozat && !p.host) continue;
    const ip = p.host ? p.host.ip : p.halozat;
    const h = prefixHossz(p.host ? p.host.maszk : p.maszk);
    const alap = halozatSzam(ipSzam(ip), h);
    const meret = 2 ** (32 - h);
    const elso = p.host ? ipSzam(ip) : alap + 1;
    const utolso = p.host ? ipSzam(ip) : alap + meret - 2;
    const bent = kotesek(r).filter(([x]) => ipSzam(x) >= elso && ipSzam(x) <= utolso).length;
    let kizart = 0;
    for (let n = elso; n <= utolso && n < elso + 4096; n++) if (kizartE(r, ipSzoveg(n >>> 0))) kizart++;
    const osszes = utolso - elso + 1;
    s.push('', `Pool ${nev} :`, ' Utilization mark (high/low)    : 100 / 0', ' Subnet size (first/next)       : 0 / 0',
      ` Total addresses                : ${osszes}`, ` Leased addresses               : ${bent}`,
      ` Excluded addresses             : ${kizart}`, ' Pending event                  : none',
      ' 1 subnet is currently in the pool :',
      ' Current index        IP address range                    Leased/Excluded/Total',
      ` ${ipSzoveg(elso >>> 0).padEnd(21)}${ipSzoveg(elso >>> 0).padEnd(16)} - ${ipSzoveg(utolso >>> 0).padEnd(19)}${bent}     / ${kizart}     / ${osszes}`);
  }
  return s;
}

export function showDhcpStat(r) {
  const t = r.dhcpStat || { discover: 0, offer: 0, request: 0, ack: 0, nak: 0 };
  const sor = (n, v) => `${n.padEnd(21)}${v}`;
  return [sor('Memory usage', 25307), sor('Address pools', r.dhcp ? Object.keys(r.dhcp.poolok).length : 0),
    sor('Database agents', 0), sor('Automatic bindings', kotesek(r).filter(([, k]) => k.fajta !== 'Manual').length),
    sor('Manual bindings', r.dhcp ? Object.values(r.dhcp.poolok).filter((p) => p.host).length : 0),
    sor('Expired bindings', 0), sor('Malformed messages', 0), '',
    sor('Message', 'Received'), sor('BOOTREQUEST', 0), sor('DHCPDISCOVER', t.discover), sor('DHCPREQUEST', t.request),
    sor('DHCPDECLINE', 0), sor('DHCPRELEASE', 0), sor('DHCPINFORM', 0), '',
    sor('Message', 'Sent'), sor('BOOTREPLY', 0), sor('DHCPOFFER', t.offer), sor('DHCPACK', t.ack), sor('DHCPNAK', t.nak)];
}

export function showDhcpUtkozes() {
  return ['IP address        Detection method   Detection time          VRF'];
}

/** A running-config DHCP-sorai (globális rész). */
export function dhcpKonfigSorok(r) {
  const b = r.dhcp;
  if (!b) return [];
  const s = [];
  if (!b.be) s.push('no service dhcp');
  for (const k of b.kizart) s.push(`ip dhcp excluded-address ${k.tol}${k.ig !== k.tol ? ` ${k.ig}` : ''}`);
  for (const [nev, p] of Object.entries(b.poolok)) {
    s.push('!', `ip dhcp pool ${nev}`);
    if (p.halozat) s.push(` network ${p.halozat} ${p.maszk}`);
    if (p.host) s.push(` host ${p.host.ip} ${p.host.maszk}`);
    if (p.clientId) s.push(` client-identifier ${p.clientId.match(/.{1,4}/g).join('.')}`);
    if (p.hwAddr) s.push(` hardware-address ${macPontos(p.hwAddr)}`);
    if (p.atjaro.length) s.push(` default-router ${p.atjaro.join(' ')} `);
    if (p.dns.length) s.push(` dns-server ${p.dns.join(' ')} `);
    if (p.domain) s.push(` domain-name ${p.domain}`);
    if (p.berlet === 'infinite') s.push(' lease infinite');
    else if (p.berlet !== null && p.berlet !== CISCO_BERLET) {
      s.push(` lease ${Math.floor(p.berlet / 86400)} ${Math.floor(p.berlet / 3600) % 24}${p.berlet % 3600 ? ` ${Math.floor(p.berlet / 60) % 60}` : ''}`);
    }
  }
  if (s.length) s.push('!');
  return s;
}
