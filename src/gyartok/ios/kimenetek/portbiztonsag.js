/**
 * Port security kimenetek (2960 jellegű forma). Emlékezetből és a saját lecke alapján – docs/forrasok.md „v0.28”.
 */

import { ps, psCimek, psOregit } from '../../../mag/portbiztonsag.js';
import { macPontos } from '../../../mag/ethernet.js';
import { portKeres } from '../../../modell/switch.js';
import { konfiguracioTorzs } from './running-config.js';

const nagy = (s) => s[0].toUpperCase() + s.slice(1);
const TIPUS = { configured: 'SecureConfigured', sticky: 'SecureSticky', dynamic: 'SecureDynamic' };

export function showPortSecurity(sw) {
  psOregit(sw);
  const s = [
    'Secure Port  MaxSecureAddr  CurrentAddr  SecurityViolation  Security Action',
    '                (Count)       (Count)          (Count)',
    '---------------------------------------------------------------------------',
  ];
  let tobbi = 0;
  for (const p of sw.portok.filter((x) => x.ps && x.ps.be)) {
    const c = p.ps;
    tobbi += Math.max(0, c.cimek.length - 1);
    s.push(`${p.rovid.padStart(11)}  ${String(c.max).padStart(13)}  ${String(c.cimek.length).padStart(11)}  ${String(c.sertes).padStart(17)}         ${nagy(c.mod)}`);
  }
  s.push('---------------------------------------------------------------------------',
    `Total Addresses in System (excluding one mac per port)     : ${tobbi}`,
    'Max Addresses limit in System (excluding one mac per port) : 8192');
  return s;
}

export function showPortSecurityPort(sw, nev) {
  const p = portKeres(sw, nev);
  if (!p || p.virtualis || p.logikai) return ['% Port security is not supported on this interface.'];
  const c = ps(p);
  const cimek = psCimek(sw, p);
  const allapot = !c.be ? 'Secure-down' : p.errdisabled === 'psecure-violation' ? 'Secure-shutdown' : p.fent ? 'Secure-up' : 'Secure-down';
  const sor = (a, b) => `${a.padEnd(27)}: ${b}`;
  return [
    sor('Port Security', c.be ? 'Enabled' : 'Disabled'),
    sor('Port Status', allapot),
    sor('Violation Mode', nagy(c.mod)),
    sor('Aging Time', `${c.agingIdo} mins`),
    sor('Aging Type', nagy(c.agingTipus)),
    sor('SecureStatic Address Aging', 'Disabled'),
    sor('Maximum MAC Addresses', c.max),
    sor('Total MAC Addresses', cimek.length),
    sor('Configured MAC Addresses', cimek.filter((a) => a.tipus === 'configured').length),
    sor('Sticky MAC Addresses', cimek.filter((a) => a.tipus === 'sticky').length),
    sor('Last Source Address:Vlan', c.utolso ? `${macPontos(c.utolso.mac)}:${c.utolso.vlan}` : '0000.0000.0000:0'),
    sor('Security Violation Count', c.sertes),
  ];
}

export function showPortSecurityCimek(sw) {
  psOregit(sw);
  const s = [
    '               Secure Mac Address Table',
    '-----------------------------------------------------------------------------',
    'Vlan    Mac Address       Type                          Ports   Remaining Age',
    '                                                                   (mins)',
    '----    -----------       ----                          -----   -------------',
  ];
  const t = sw.halozat ? sw.halozat.ora.ido : 0;
  let tobbi = 0;
  for (const p of sw.portok.filter((x) => x.ps && x.ps.be)) {
    const c = p.ps;
    tobbi += Math.max(0, c.cimek.length - 1);
    for (const a of c.cimek) {
      const hatra = c.agingIdo && a.tipus === 'dynamic'
        ? String(Math.max(0, Math.ceil(c.agingIdo - (t - (c.agingTipus === 'inactivity' ? a.latott : a.ido)) / 60000))) : '-';
      s.push(`${String(a.vlan || p.accessVlan).padStart(4)}    ${macPontos(a.mac)}    ${TIPUS[a.tipus].padEnd(30)}${p.rovid.padEnd(12)}${hatra.padStart(5)}`);
    }
  }
  s.push('-----------------------------------------------------------------------------',
    `Total Addresses in System (excluding one mac per port)     : ${tobbi}`,
    'Max Addresses limit in System (excluding one mac per port) : 8192');
  return s;
}

export function showErrDisabled(sw) {
  const s = ['', 'Port      Name               Status       Reason               Err-disabled Vlans'];
  for (const p of sw.portok.filter((x) => x.errdisabled)) {
    s.push(`${p.rovid.padEnd(9)} ${''.padEnd(18)} err-disabled ${p.errdisabled}`);
  }
  return s;
}

/** show running-config interface <port> */
export function showRunningPort(sw, nev) {
  const torzs = konfiguracioTorzs(sw);
  const i = torzs.indexOf(`interface ${nev}`);
  if (i < 0) return ['% Invalid input detected.'];
  const blokk = torzs.slice(i, torzs.indexOf('!', i));
  const bajt = blokk.reduce((o, x) => o + x.length + 1, 0);
  return ['Building configuration...', '', `Current configuration : ${bajt} bytes`, '!', ...blokk, 'end', ''];
}
