/**
 * Az FHRP (HSRP, VRRP, GLBP) és a track show-kimenetei, valamint a running-config sorai (IOS-szerű).
 * A kimenetek FORMÁJA a valódi eszközt követi; az értékek a szimulált állapotból jönnek (mag/fhrp.js).
 * Valódi eszközön nem ellenőrizve (docs/forrasok.md „v0.22”).
 */

import { macPontos } from '../../../mag/ethernet.js';
import { l3Portok } from '../../../mag/l3.js';
import { ipv6Szoveg } from '../../../mag/ipv6.js';
import {
  fhrpLeiras, csaladok, vmac, vipSzoveg, vip6Lista, trackFent, csoportAllapot, hatasosPrio, HSRP_HELLO, HSRP_HOLD, VRRP_ADV,
} from '../../../mag/fhrp.js';

const ROVID = { GigabitEthernet: 'Gi', Serial: 'Se', Loopback: 'Lo', FastEthernet: 'Fa' };
export const rovidNev = (nev) => nev.replace(/^([A-Za-z]+)/, (m) => ROVID[m] || m);

const mp = (ms) => (ms / 1000).toFixed(3);
const ido = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((x) => String(x).padStart(2, '0')).join(':');
};
const mac = (m) => macPontos(m);
const mpSzoveg = (ms) => (ms % 1000 === 0 ? `${ms / 1000} sec` : `${ms} msec`);
const lejar = (h, t) => (t === null || t === undefined ? '' : ` (expires in ${mp(Math.max(0, t - h.ora.ido))} sec)`);

/** Az eszköz összes (port, csoport, címcsalád) hármasa, port- és csoportszám szerint rendezve. */
function csoportok(r, proto) {
  const l = [];
  for (const p of l3Portok(r)) {
    if (!p.fhrp) continue;
    for (const g of [...p.fhrp.csoportok].filter((x) => x.proto === proto).sort((a, b) => a.szam - b.szam)) {
      const fam = csaladok(g);
      if (!fam.length) l.push({ p, g, fam: null });
      for (const f of fam) l.push({ p, g, fam: f });
    }
  }
  return l;
}

const NEV = { init: 'Init', listen: 'Listen', speak: 'Speak', standby: 'Standby', active: 'Active', backup: 'Backup', master: 'Master' };

// ---------------------------------------------------------------------------
// running-config
// ---------------------------------------------------------------------------

function idozitoSzoveg(g) {
  const egy = (ms) => (ms % 1000 === 0 ? String(ms / 1000) : `msec ${ms}`);
  return `${egy(g.hello)} ${egy(g.hold)}`;
}

/** Egy interfész FHRP-sorai a running-configban. */
export function fhrpInterfeszSorok(p) {
  const s = [];
  if (!p.fhrp) return s;
  if (p.fhrp.hsrpVerzio === 2) s.push(' standby version 2');
  for (const g of p.fhrp.csoportok.filter((x) => x.proto === 'hsrp').sort((a, b) => a.szam - b.szam)) {
    const n = g.szam;
    if (g.vip4) s.push(` standby ${n} ip ${g.vip4}`);
    if (g.vip6Auto) s.push(` standby ${n} ipv6 autoconfig`);
    for (const x of g.vip6) s.push(` standby ${n} ipv6 ${x.cim}/${x.hossz}`);
    if (g.hello !== HSRP_HELLO || g.hold !== HSRP_HOLD) s.push(` standby ${n} timers ${idozitoSzoveg(g)}`);
    if (g.prio !== 100) s.push(` standby ${n} priority ${g.prio}`);
    if (g.preempt) s.push(` standby ${n} preempt${g.preemptKesl ? ` delay minimum ${g.preemptKesl / 1000}` : ''}`);
    if (g.nev) s.push(` standby ${n} name ${g.nev}`);
    if (g.hitelesites) s.push(g.hitelesites.mod === 'md5' ? ` standby ${n} authentication md5 key-string ${g.hitelesites.kulcs}` : ` standby ${n} authentication ${g.hitelesites.kulcs}`);
    for (const t of g.track) s.push(typeof t.obj === 'string' ? ` standby ${n} track ${t.obj} ${t.csokk}` : ` standby ${n} track ${t.obj} decrement ${t.csokk}`);
    if (g.leallitva) s.push(` standby ${n} shutdown`);
  }
  for (const g of p.fhrp.csoportok.filter((x) => x.proto === 'vrrp').sort((a, b) => a.szam - b.szam || a.csalad - b.csalad)) {
    const n = g.szam;
    if (g.v3) {
      s.push(` vrrp ${n} address-family ipv${g.csalad}`);
      if (g.vip4) s.push(`  address ${g.vip4}${g.vip4 === p.ip ? '' : ' primary'}`);
      for (const x of g.vip6) s.push(`  address ${x.cim}${x.cim.toUpperCase().startsWith('FE80') ? ' primary' : `/${x.hossz}`}`);
      if (g.prio !== 100) s.push(`  priority ${g.prio}`);
      if (!g.preempt) s.push('  no preempt');
      else if (g.preemptKesl) s.push(`  preempt delay minimum ${g.preemptKesl / 1000}`);
      if (g.hello !== VRRP_ADV) s.push(`  timers advertise ${g.hello % 1000 === 0 ? g.hello / 1000 : `msec ${g.hello}`}`);
      for (const t of g.track) s.push(`  track ${t.obj} decrement ${t.csokk}`);
      if (g.leiras) s.push(`  description ${g.leiras}`);
      if (g.leallitva) s.push('  shutdown');
      s.push('  exit-vrrp');
      continue;
    }
    if (g.vip4) s.push(` vrrp ${n} ip ${g.vip4}`);
    if (g.leiras) s.push(` vrrp ${n} description ${g.leiras}`);
    if (g.prio !== 100) s.push(` vrrp ${n} priority ${g.prio}`);
    if (!g.preempt) s.push(` no vrrp ${n} preempt`);
    else if (g.preemptKesl) s.push(` vrrp ${n} preempt delay minimum ${g.preemptKesl / 1000}`);
    if (g.hello !== VRRP_ADV) s.push(` vrrp ${n} timers advertise ${g.hello % 1000 === 0 ? g.hello / 1000 : `msec ${g.hello}`}`);
    if (g.hitelesites) s.push(g.hitelesites.mod === 'md5' ? ` vrrp ${n} authentication md5 key-string ${g.hitelesites.kulcs}` : ` vrrp ${n} authentication text ${g.hitelesites.kulcs}`);
    for (const t of g.track) s.push(` vrrp ${n} track ${t.obj} decrement ${t.csokk}`);
    if (g.leallitva) s.push(` vrrp ${n} shutdown`);
  }
  for (const g of p.fhrp.csoportok.filter((x) => x.proto === 'glbp').sort((a, b) => a.szam - b.szam)) {
    const n = g.szam;
    if (g.vip4) s.push(` glbp ${n} ip ${g.vip4}`);
    if (g.vip6Auto) s.push(` glbp ${n} ipv6 autoconfig`);
    for (const x of g.vip6) s.push(` glbp ${n} ipv6 ${x.cim}/${x.hossz}`);
    if (g.hello !== HSRP_HELLO || g.hold !== HSRP_HOLD) s.push(` glbp ${n} timers ${idozitoSzoveg(g)}`);
    if (g.prio !== 100) s.push(` glbp ${n} priority ${g.prio}`);
    if (g.preempt) s.push(` glbp ${n} preempt${g.preemptKesl ? ` delay minimum ${g.preemptKesl / 1000}` : ''}`);
    if (g.terheles !== 'round-robin') s.push(` glbp ${n} load-balancing ${g.terheles}`);
    if (g.alsoKuszob !== null) s.push(` glbp ${n} weighting ${g.suly} lower ${g.alsoKuszob} upper ${g.felsoKuszob === null ? g.suly : g.felsoKuszob}`);
    else if (g.suly !== 100) s.push(` glbp ${n} weighting ${g.suly}`);
    for (const t of g.track) s.push(` glbp ${n} weighting track ${t.obj} decrement ${t.csokk}`);
    if (g.hitelesites) s.push(g.hitelesites.mod === 'md5' ? ` glbp ${n} authentication md5 key-string ${g.hitelesites.kulcs}` : ` glbp ${n} authentication text ${g.hitelesites.kulcs}`);
    if (g.nev) s.push(` glbp ${n} name ${g.nev}`);
    if (g.leallitva) s.push(` glbp ${n} shutdown`);
  }
  return s;
}

/** A track-objektumok sorai a running-config globális részében. */
export function trackKonfigSorok(r) {
  const s = [];
  for (const n of Object.keys(r.trackek || {}).map(Number).sort((a, b) => a - b)) {
    const t = r.trackek[n];
    if (t.tipus === 'sla') s.push(`track ${n} ip sla ${t.sla} reachability`);
    else if (t.tipus === 'vonal') s.push(`track ${n} interface ${t.interfesz} line-protocol`);
    else if (t.tipus === 'ip-routing') s.push(`track ${n} interface ${t.interfesz} ip routing`);
    else if (t.csalad === 6) s.push(`track ${n} ipv6 route ${t.halozat}/${t.hossz} reachability`);
    else s.push(`track ${n} ip route ${t.halozat} ${t.maszk} reachability`);
    s.push('!');
  }
  return s;
}

// ---------------------------------------------------------------------------
// show standby
// ---------------------------------------------------------------------------

function trackSorok(r, g, csokkSzo = 'decrement') {
  return g.track.map((t) => {
    const fent = trackFent(r, t.obj) ? 'Up' : 'Down';
    if (typeof t.obj === 'string') return `    Track interface ${t.obj} state ${fent} ${csokkSzo} ${t.csokk}`;
    return `    Track object ${t.obj} state ${fent} ${csokkSzo} ${t.csokk}`;
  });
}

function hsrpBlokk(h, r, p, g, fam) {
  const l = fhrpLeiras(r, p, g, fam);
  const st = csoportAllapot(g, fam);
  const v2 = p.fhrp.hsrpVerzio === 2;
  const nevAlap = `hsrp-${rovidNev(p.nev)}-${g.szam}`;
  const s = [`${p.nev} - Group ${g.szam}${v2 ? ' (version 2)' : ''}${fam === 6 ? ' (IPv6)' : ''}`];
  s.push(`  State is ${NEV[l.allapot]}`);
  s.push(`    ${l.valtozasok} state change${l.valtozasok === 1 ? '' : 's'}, last state change ${ido(h.ora.ido - l.mikor)}`);
  s.push(`  Virtual IP address is ${l.vip}`);
  const verzioSzoveg = fam === 6 ? 'v2 IPv6 default' : v2 ? 'v2 default' : 'v1 default';
  s.push(`  Active virtual MAC address is ${mac(l.vmac)} (MAC ${l.allapot === 'active' ? 'In Use' : 'Not In Use'})`);
  s.push(`    Local virtual MAC address is ${mac(l.vmac)} (${g.vmacKezi ? 'cfgd' : verzioSzoveg})`);
  s.push(`  Hello time ${mpSzoveg(g.hello)}, hold time ${mpSzoveg(g.hold)}`);
  if (st && st.kovHello !== null) s.push(`    Next hello sent in ${mp(Math.max(0, st.kovHello - h.ora.ido))} secs`);
  if (g.hitelesites) s.push(g.hitelesites.mod === 'md5' ? `  Authentication MD5, key-string "${g.hitelesites.kulcs}"` : `  Authentication text, string "${g.hitelesites.kulcs}"`);
  s.push(g.preempt ? `  Preemption enabled${g.preemptKesl ? `, delay min ${g.preemptKesl / 1000} secs` : ''}` : '  Preemption disabled');
  if (l.allapot === 'active') s.push('  Active router is local');
  else if (l.aktivIp) s.push(`  Active router is ${l.aktivIp}, priority ${l.aktivPrio} (expires in ${mp(Math.max(0, l.aktivLejar - h.ora.ido))} sec)`, `    MAC address is ${mac(l.vmac)}`);
  else s.push('  Active router is unknown');
  if (l.allapot === 'standby') s.push('  Standby router is local');
  else if (l.tartalekIp) s.push(`  Standby router is ${l.tartalekIp}, priority ${l.tartalekPrio}${lejar(h, l.tartalekLejar)}`);
  else s.push('  Standby router is unknown');
  s.push(`  Priority ${l.prio} (configured ${g.prio})`);
  s.push(...trackSorok(r, g));
  s.push(`  Group name is "${g.nev || nevAlap}" (${g.nev ? 'cfgd' : 'default'})`);
  return s;
}

export function showStandby(h, r, szuro = null) {
  const s = [];
  for (const { p, g, fam } of csoportok(r, 'hsrp')) {
    if (szuro && p.nev !== szuro) continue;
    if (!fam) continue;
    s.push(...hsrpBlokk(h, r, p, g, fam));
  }
  return s;
}

export function showStandbyBrief(h, r) {
  const s = ['                     P indicates configured to preempt.', '                     |',
    'Interface   Grp  Pri P State   Active          Standby         Virtual IP'];
  for (const { p, g, fam } of csoportok(r, 'hsrp')) {
    if (!fam) continue;
    const l = fhrpLeiras(r, p, g, fam);
    s.push(`${rovidNev(p.nev).padEnd(11)} ${String(g.szam).padEnd(4)} ${String(l.prio).padEnd(3)} ${g.preempt ? 'P' : ' '} ${NEV[l.allapot].padEnd(7)} ${(l.aktivIp || 'unknown').padEnd(15)} ${(l.tartalekIp || 'unknown').padEnd(15)} ${l.vip}`);
  }
  return s;
}

// ---------------------------------------------------------------------------
// show vrrp
// ---------------------------------------------------------------------------

function vrrpBlokk(h, r, p, g, fam) {
  const l = fhrpLeiras(r, p, g, fam);
  const st = csoportAllapot(g, fam);
  const s = [`${p.nev} - Group ${g.szam}${g.v3 ? ` - Address-Family IPv${fam}` : ''}`];
  if (g.leiras) s.push(`  Description is "${g.leiras}"`);
  s.push(`  State is ${NEV[l.allapot]}`);
  s.push(`  Virtual IP address is ${l.vip}`);
  s.push(`  Virtual MAC address is ${mac(l.vmac)}`);
  s.push(`  Advertisement interval is ${mp(g.hello)} sec`);
  s.push(g.preempt ? `  Preemption enabled${g.preemptKesl ? `, delay min ${g.preemptKesl / 1000} secs` : ''}` : '  Preemption disabled');
  if (g.hitelesites) s.push(`  Authentication ${g.hitelesites.mod === 'md5' ? 'MD5' : 'text'} "${g.hitelesites.kulcs}"`);
  s.push(`  Priority is ${l.prio}`);
  s.push(...trackSorok(r, g).map((x) => x.replace('state', 'is').replace('Track object', 'Track object')));
  if (l.masterIp === 'local') {
    s.push(`  Master Router is ${l.en} (local), priority is ${l.prio}`);
    s.push(`  Master Advertisement interval is ${mp(g.hello)} sec`);
    s.push(`  Master Down interval is ${mp(3 * g.hello + ((256 - l.prio) / 256) * 1000)} sec`);
  } else if (l.masterIp) {
    s.push(`  Master Router is ${l.masterIp}, priority is ${st.master ? st.master.prio : '?'}`);
    s.push(`  Master Advertisement interval is ${mp(st.master ? st.master.hello : g.hello)} sec`);
    s.push(`  Master Down interval is ${mp(3 * (st.master ? st.master.hello : g.hello) + ((256 - l.prio) / 256) * 1000)} sec${st.masterDown !== null ? ` (expires in ${mp(Math.max(0, st.masterDown - h.ora.ido))} sec)` : ''}`);
  } else {
    s.push('  Master Router is unknown');
  }
  return s;
}

export function showVrrp(h, r, szuro = null) {
  const s = [];
  for (const { p, g, fam } of csoportok(r, 'vrrp')) {
    if (szuro && p.nev !== szuro) continue;
    if (!fam) continue;
    s.push(...vrrpBlokk(h, r, p, g, fam), '');
  }
  if (s.length) s.pop();
  return s;
}

export function showVrrpBrief(h, r) {
  const s = ['Interface          Grp Pri Time  Own Pre State   Master addr     Group addr'];
  for (const { p, g, fam } of csoportok(r, 'vrrp')) {
    if (!fam) continue;
    const l = fhrpLeiras(r, p, g, fam);
    const ido4 = Math.round(3 * g.hello + ((256 - l.prio) / 256) * 1000);
    const tulaj = l.prio === 255 ? 'Y' : ' ';
    s.push(`${rovidNev(p.nev).padEnd(18)} ${String(g.szam).padEnd(3)} ${String(l.prio).padEnd(3)} ${String(ido4).padEnd(5)} ${tulaj}   ${g.preempt ? 'Y' : ' '}   ${NEV[l.allapot].padEnd(7)} ${(l.masterIp === 'local' ? l.en : l.masterIp || 'unknown').padEnd(15)} ${l.vip}`);
  }
  return s;
}

// ---------------------------------------------------------------------------
// show glbp
// ---------------------------------------------------------------------------

function glbpBlokk(h, r, p, g, fam) {
  const l = fhrpLeiras(r, p, g, fam);
  const st = csoportAllapot(g, fam);
  const s = [`${p.nev} - Group ${g.szam}${fam === 6 ? ' (IPv6)' : ''}`];
  s.push(`  State is ${NEV[l.allapot]}`);
  s.push(`    ${l.valtozasok} state change${l.valtozasok === 1 ? '' : 's'}, last state change ${ido(h.ora.ido - l.mikor)}`);
  s.push(`  Virtual IP address is ${l.vip}`);
  s.push(`  Hello time ${mpSzoveg(g.hello)}, hold time ${mpSzoveg(g.hold)}`);
  if (st && st.kovHello !== null) s.push(`    Next hello sent in ${mp(Math.max(0, st.kovHello - h.ora.ido))} secs`);
  s.push(`  Redirect time ${g.atiranyitas / 1000} sec, forwarder time-out ${g.idotullepes / 1000} sec`);
  if (g.hitelesites) s.push(g.hitelesites.mod === 'md5' ? `  Authentication MD5, key-string "${g.hitelesites.kulcs}"` : `  Authentication text, string "${g.hitelesites.kulcs}"`);
  s.push(g.preempt ? `  Preemption enabled${g.preemptKesl ? `, min delay ${g.preemptKesl / 1000} sec` : ', min delay 0 sec'}` : '  Preemption disabled');
  if (l.allapot === 'active') s.push('  Active is local');
  else if (l.aktivIp) s.push(`  Active is ${l.aktivIp}, priority ${l.aktivPrio}${lejar(h, l.aktivLejar)}`);
  else s.push('  Active is unknown');
  if (l.allapot === 'standby') s.push('  Standby is local');
  else if (l.tartalekIp) s.push(`  Standby is ${l.tartalekIp}, priority ${l.tartalekPrio}${lejar(h, l.tartalekLejar)}`);
  else s.push('  Standby is unknown');
  s.push(`  Priority ${l.prio} (configured ${g.prio})`);
  s.push(`  Weighting ${l.suly} (configured ${g.suly}), thresholds: lower ${g.alsoKuszob === null ? 1 : g.alsoKuszob}, upper ${g.felsoKuszob === null ? g.suly : g.felsoKuszob}`);
  s.push(...g.track.map((t) => `    Track ${typeof t.obj === 'string' ? `interface ${t.obj}` : `object ${t.obj}`} state ${trackFent(r, t.obj) ? 'Up' : 'Down'} decrement ${t.csokk}`));
  s.push(`  Load balancing: ${g.terheles}`);
  s.push('  Group members:');
  const tagok = [{ ip: l.en, sajat: true, mac: p.mac }, ...[...l.tagok.values()].filter((t) => t.ip !== l.en).map((t) => ({ ip: t.ip, sajat: false, mac: null }))];
  for (const t of tagok) s.push(t.sajat ? `    ${mac(t.mac)} (${t.ip}) local` : `    (${t.ip})`);
  const fw = [...l.kiosztas].sort((a, b) => a.n - b.n);
  s.push(`  There ${fw.length === 1 ? 'is' : 'are'} ${fw.length} forwarder${fw.length === 1 ? '' : 's'} (${fw.filter((x) => (!x.halott && !x.letiltva) || x.takeover).length} active)`);
  for (const f of fw) {
    const sajat = f.ip === l.en;
    const aktiv = !f.halott && !f.letiltva;
    // Ha a forwarder gazdája kiesett, a „Listen” állapotú társ átveszi a virtuális MAC-címet.
    const atvett = !aktiv && f.takeover === l.en;
    s.push(`  Forwarder ${f.n}`);
    s.push(`    State is ${(aktiv && sajat) || atvett ? 'Active' : 'Listen'}`);
    s.push(`    MAC address is ${mac(vmac(p, g, fam, f.n))} (${sajat ? 'default' : 'learnt'})`);
    s.push(`    Owner ID is ${f.ip}`);
    s.push(g.fwdPreempt ? '    Preemption enabled, min delay 30 sec' : '    Preemption disabled');
    s.push(`    Active is ${sajat || atvett ? 'local' : (f.takeover || f.ip)}, weighting ${f.suly === undefined ? 100 : f.suly}`);
  }
  return s;
}

export function showGlbp(h, r, szuro = null) {
  const s = [];
  for (const { p, g, fam } of csoportok(r, 'glbp')) {
    if (szuro && p.nev !== szuro) continue;
    if (!fam) continue;
    s.push(...glbpBlokk(h, r, p, g, fam), '');
  }
  if (s.length) s.pop();
  return s;
}

export function showGlbpBrief(h, r) {
  const s = ['Interface   Grp  Fwd Pri State    Address         Active router   Standby router'];
  for (const { p, g, fam } of csoportok(r, 'glbp')) {
    if (!fam) continue;
    const l = fhrpLeiras(r, p, g, fam);
    s.push(`${rovidNev(p.nev).padEnd(11)} ${String(g.szam).padEnd(4)} ${'-'.padEnd(3)} ${String(l.prio).padEnd(3)} ${NEV[l.allapot].padEnd(8)} ${l.vip.padEnd(15)} ${(l.aktivIp || 'unknown').padEnd(15)} ${l.tartalekIp || 'unknown'}`);
    for (const f of [...l.kiosztas].sort((a, b) => a.n - b.n)) {
      const sajat = f.ip === l.en;
      const aktiv = !f.halott && !f.letiltva;
      const atvett = !aktiv && f.takeover === l.en;
      s.push(`${rovidNev(p.nev).padEnd(11)} ${String(g.szam).padEnd(4)} ${String(f.n).padEnd(3)} ${'-'.padEnd(3)} ${((aktiv && sajat) || atvett ? 'Active' : 'Listen').padEnd(8)} ${mac(vmac(p, g, fam, f.n)).padEnd(15)} ${(sajat || atvett ? 'local' : f.ip).padEnd(15)} -`);
    }
  }
  return s;
}

// ---------------------------------------------------------------------------
// show track
// ---------------------------------------------------------------------------

function trackKovetok(r, n) {
  const l = [];
  for (const p of l3Portok(r)) {
    if (!p.fhrp) continue;
    for (const g of p.fhrp.csoportok) {
      if (g.track.some((t) => t.obj === n)) l.push(`    ${g.proto.toUpperCase()} ${p.nev} ${g.szam}`);
    }
  }
  if (r.statikus.some((x) => x.track === n)) l.push('    Static IP Routing 0');
  return l;
}

export function showTrack(r, szam = null) {
  const s = [];
  for (const n of Object.keys(r.trackek || {}).map(Number).sort((a, b) => a - b)) {
    if (szam !== null && szam !== n) continue;
    const t = r.trackek[n];
    const fent = trackFent(r, n);
    s.push(`Track ${n}`);
    if (t.tipus === 'sla') s.push(`  IP SLA ${t.sla} reachability`, `  Reachability is ${fent ? 'Up' : 'Down'}`);
    else if (t.tipus === 'vonal') s.push(`  Interface ${t.interfesz} line-protocol`, `  Line protocol is ${fent ? 'Up' : 'Down'}`);
    else if (t.tipus === 'ip-routing') s.push(`  Interface ${t.interfesz} IP routing`, `  IP routing is ${fent ? 'Up' : 'Down'}`);
    else if (t.csalad === 6) s.push(`  IPv6 route ${t.halozat}/${t.hossz} reachability`, `  Reachability is ${fent ? 'Up' : 'Down'}`);
    else s.push(`  IP route ${t.halozat} ${t.maszk} reachability`, `  Reachability is ${fent ? 'Up' : 'Down'}`);
    const k = trackKovetok(r, n);
    if (k.length) s.push('  Tracked by:', ...k);
  }
  return s;
}

export { hatasosPrio, vip6Lista, vipSzoveg, ipv6Szoveg };
