/**
 * A „show running-config” kimenete egy 2960 jellegű switchen (IOS 15.0 jellegű forma).
 *
 * A konfiguráció MINDIG az eszköz állapotából készül, teljes parancsalakkal – mindegy,
 * hogy a tanuló rövidítve vagy kiírva gépelte be a parancsokat (mint a valódi eszközön).
 *
 * Fontos valódi viselkedés: VTP server módban (ez a gyári) a VLAN-ok NEM a running-configban
 * vannak, hanem a VLAN-adatbázisban (vlan.dat), ezért itt nem jelennek meg. Transparent
 * módban viszont igen. Források és a forma leírása: docs/forrasok.md.
 */

import { vlanListaTomor } from './interfaces.js';
import { stpGlobalisSorok, stpMstBlokk, stpPortSorok } from './stp.js';
import { snoopGlobalisSorok, snoopPortSorok } from './snooping.js';
import { spanKonfigSorok } from '../parancsok/megfigyeles.js';
import { macPontos } from '../../../mag/ethernet.js';

/**
 * A konfiguráció törzse (a „!”-től az „end”-ig).
 * @param {import('../../../modell/switch.js').SwitchAllapot} sw
 * @returns {string[]}
 */
export function konfiguracioTorzs(sw) {
  const s = [];
  s.push('!', 'version 15.0', 'no service pad',
    'service timestamps debug datetime msec', 'service timestamps log datetime msec',
    'no service password-encryption', '!');
  s.push(`hostname ${sw.hostname}`, '!');
  s.push('boot-start-marker', 'boot-end-marker', '!', '!');
  s.push('no aaa new-model', 'system mtu routing 1500');
  if (sw.l3 && sw.ipRouting) s.push('ip routing');
  if (sw.ecHash && sw.ecHash !== 'src-mac') s.push(`port-channel load-balance ${sw.ecHash}`);
  if (sw.macOregedes !== undefined) s.push(`mac address-table aging-time ${sw.macOregedes}`);
  for (const b of (sw.macTabla || []).filter((x) => x.statikus && !x.ps).sort((a, c) => a.vlan - c.vlan || a.mac.localeCompare(c.mac))) {
    s.push(`mac address-table static ${macPontos(b.mac)} vlan ${b.vlan} interface ${b.port}`);
  }
  s.push(...snoopGlobalisSorok(sw));
  // A VTP-beállítás a vlan.dat-ban van; a running-configban csak transparent módban látszik.
  if (sw.vtpMod === 'transparent') {
    if (sw.vtpTartomany) s.push(`vtp domain ${sw.vtpTartomany}`);
    s.push('vtp mode transparent');
  }
  s.push('!', '!', '!', '!', '!', '!');
  s.push(...stpGlobalisSorok(sw), '!');
  s.push(...stpMstBlokk(sw));
  s.push('vlan internal allocation policy ascending', '!');

  if (sw.vtpMod === 'transparent') {
    const szamok = Object.keys(sw.vlanok).map(Number).filter((n) => !sw.vlanok[n].gyari).sort((a, b) => a - b);
    for (const n of szamok) {
      s.push(`vlan ${n}`);
      const v = sw.vlanok[n];
      if (v.nev !== 'VLAN' + String(n).padStart(4, '0')) s.push(` name ${v.nev}`);
      if (v.rspan) s.push(' remote-span');
      s.push('!');
    }
  }
  s.push('!', '!', '!', '!', '!');

  // A Port-channel interfészek a fizikai portok előtt állnak (mint az IOS-en).
  const rendezett = [...sw.portok.filter((p) => p.logikai).sort((a, b) => Number(a.szam) - Number(b.szam)), ...sw.portok.filter((p) => !p.logikai)];
  for (const p of rendezett) {
    s.push(`interface ${p.nev}`);
    if (p.routed) {
      s.push(' no switchport');
      s.push(p.ip ? ` ip address ${p.ip} ${p.maszk}` : ' no ip address');
    } else {
      if (p.accessVlan !== 1) s.push(` switchport access vlan ${p.accessVlan}`);
      if (p.nativVlan !== 1) s.push(` switchport trunk native vlan ${p.nativVlan}`);
      if (p.engedett) s.push(` switchport trunk allowed vlan ${p.engedett.length ? vlanListaTomor(p.engedett) : 'none'}`);
      if (p.encapsulation === 'dot1q') s.push(' switchport trunk encapsulation dot1q');
      if (p.mod === 'access') s.push(' switchport mode access');
      else if (p.mod === 'trunk') s.push(' switchport mode trunk');
      else if (p.mod === 'dinamikus-kezdemenyezo') s.push(' switchport mode dynamic desirable');
      if (p.nonegotiate) s.push(' switchport nonegotiate');
    }
    if (p.ps) {
      const c = p.ps;
      if (c.max !== 1) s.push(` switchport port-security maximum ${c.max}`);
      if (c.be) s.push(' switchport port-security');
      if (c.mod !== 'shutdown') s.push(` switchport port-security violation ${c.mod}`);
      if (c.agingIdo) s.push(` switchport port-security aging time ${c.agingIdo}`);
      if (c.agingTipus === 'inactivity') s.push(' switchport port-security aging type inactivity');
      for (const a of c.cimek.filter((x) => x.tipus === 'configured')) s.push(` switchport port-security mac-address ${macPontos(a.mac)}`);
      if (c.sticky) s.push(' switchport port-security mac-address sticky');
      for (const a of c.cimek.filter((x) => x.tipus === 'sticky')) s.push(` switchport port-security mac-address sticky ${macPontos(a.mac)}`);
    }
    s.push(...snoopPortSorok(p));
    if (p.sebessegBeall) s.push(` speed ${p.sebessegBeall}`);
    if (p.duplexBeall) s.push(` duplex ${p.duplexBeall}`);
    if (p.logikai && p.minLinks > 1) s.push(` port-channel min-links ${p.minLinks}`);
    if (p.csatorna) s.push(` channel-group ${p.csatorna.po.replace('Port-channel', '')} mode ${p.csatorna.mod}`);
    s.push(...stpPortSorok(sw, p));
    if (p.leallitva && !p.errdisabled) s.push(' shutdown');
    s.push('!');
  }
  if (sw.l3) {
    for (const v of sw.sviK) {
      s.push(`interface ${v.nev}`);
      s.push(v.ip ? ` ip address ${v.ip} ${v.maszk}` : ' no ip address');
      if (v.leallitva) s.push(' shutdown');
      s.push('!');
    }
  } else {
    s.push('interface Vlan1', ' no ip address', ' shutdown', '!');
  }
  s.push('ip http server', 'ip http secure-server', '!');
  if (sw.l3) {
    for (const r of sw.statikus) s.push(`ip route ${r.halozat} ${r.maszk} ${r.kovetkezo || r.interfesz}`);
    if (sw.statikus.length) s.push('!');
  }
  for (const [nev, sorok] of Object.entries(sw.arpAclek || {})) {
    s.push(`arp access-list ${nev}`);
    for (const x of sorok) s.push(` ${x.muvelet} ip host ${x.ip} mac host ${macPontos(x.mac)}`);
    s.push('!');
  }
  s.push(...spanKonfigSorok(sw));
  s.push('!', '!');
  s.push('line con 0', 'line vty 0 4', ' login', 'line vty 5 15', ' login', '!', 'end');
  return s;
}

/**
 * A teljes kimenet, a fejléccel együtt.
 * @param {import('../../../modell/switch.js').SwitchAllapot} sw
 * @returns {string[]}
 */
export function showRunningConfig(sw) {
  const torzs = konfiguracioTorzs(sw);
  // A bájtszám a konfiguráció szövegének hossza (soronként egy sorvége-jellel).
  const bajt = torzs.reduce((osszeg, sor) => osszeg + sor.length + 1, 0);
  return ['Building configuration...', '', `Current configuration : ${bajt} bytes`, ...torzs, ''];
}
