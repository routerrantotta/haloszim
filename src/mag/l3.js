/**
 * A switchek 3. rétege (L3): amikor egy switch maga is routol.
 *
 * Két fajta „L3-port” van, és a router magja (mag/router.js, mag/utvonal.js) mindkettőt ugyanúgy kezeli,
 * mint egy router portját (ip, maszk, mac, fent):
 *   - ROUTOLT PORT (routed port): egy fizikai port, amely nem kapcsolóport. Ciscón a „no switchport”
 *     teszi ilyenné, MikroTiken az, ha a port nincs bridge-ben, és IP-címet kapott. A keretei nem
 *     mennek át a 2. rétegű kapcsoláson: egyből a routerrész kapja meg őket.
 *   - SVI (Switch Virtual Interface, Cisco) / VLAN-interfész és bridge-interfész (MikroTik): virtuális
 *     port, amely „be van dugva” egy VLAN-ba (vagy a bridge-be). A VLAN gépei ezen át érik el a
 *     switch routerrészét – ez a VLAN alapértelmezett átjárója. A virtuális port kerete a
 *     switch 2. rétegű kapcsolásába megy vissza (kuld).
 *
 * A routolás a switchen is a mag/utvonal.js táblájából megy: C (kapcsolt), L (saját cím), S (statikus).
 */

import { maszkSzoveg } from './ip.js';
import { l3Kapcsolat, hidPortja, cpuKuld } from './hid.js';
import { vlanAktiv, portTagja, sviKuld } from './kapcsolas.js';
import { ujOspfPort } from '../modell/router.js';

/** A routermag által használt, de a switch-portokon alapból nem meglévő mezők. */
function l3Mezok() {
  return {
    ip: '', maszk: '', ipv6: [], linkLocal: '', ipv6Be: false, ripng: '', ripngAlap: '', eigrp6: null,
    ospf: ujOspfPort(), ospf6: ujOspfPort(), mtu: null, mtu6: null, leiras: '',
  };
}

/** A fizikai port kiegészítése az L3-mezőkkel (ha még nincsenek meg rajta). */
export function l3PortKeszit(p) {
  if (!p.ipv6) {
    const m = l3Mezok();
    for (const k of Object.keys(m)) if (!(k in p)) p[k] = m[k];
  }
  return p;
}

/**
 * Az eszköz L3-portjai: ezeken a routermag címet tart, ARP-ot kér, csomagot továbbít.
 *   router: az összes portja;
 *   Cisco L3 switch: a routolt portok + az SVI-k;
 *   MikroTik switch: azok az interfészek, amelyeken van IP-cím (és működhetnek: fizikai port, ha nincs
 *   bridge-ben; bridge- vagy VLAN-interfész);
 *   L2 switch: nincs.
 * @param {Object} r
 * @returns {Object[]}
 */
export function l3Portok(r) {
  if (r.tipus !== 'switch') return r.portok;
  if (r.gyarto === 'mikrotik') return mtL3Portok(r);
  if (!r.l3) return [];
  return [...r.portok.filter((p) => p.routed), ...r.sviK];
}

/** A switch routol-e (a továbbításhoz): a Cisco L3 switchen az „ip routing” kapcsolja be; a RouterOS mindig. */
export function tovabbitE(r) {
  return r.ipRouting !== false;
}

/** Az a fizikai port, amelynek a keretei a routerrészbe mennek (nem a kapcsolóba, nem a bridge-be). */
export function routoltPortE(sw, port) {
  if (sw.gyarto === 'mikrotik') return !port.virtualis && l3Portok(sw).includes(port);
  return !!(sw.l3 && port.routed);
}

// ---------------------------------------------------------------------------
// Cisco: SVI
// ---------------------------------------------------------------------------

/** Az SVI „line protocol” állapota: a VLAN létezik, és legalább egy működő port tagja (autostate). */
function sviFent(sw, svi) {
  if (!vlanAktiv(sw, svi.vlan)) return false;
  return sw.portok.some((q) => !q.routed && !q.leallitva && q.fent && portTagja(sw, q, svi.vlan));
}

/**
 * Új SVI (interface vlan N). Gyári állapot: az 1-es VLAN-é le van kapcsolva (shutdown), a többi be.
 * @param {Object} sw
 * @param {number} vlan
 */
export function ujSvi(sw, vlan) {
  const p = {
    nev: `Vlan${vlan}`, rovid: `Vl${vlan}`, tipus: 'Vlan', szam: String(vlan), vlan, virtualis: true,
    leallitva: vlan === 1, mac: sw.mac, ...l3Mezok(),
  };
  Object.defineProperty(p, 'fent', { get: () => sviFent(sw, p), enumerable: false, configurable: true });
  p.kuld = (keret) => sviKuld(sw.halozat, sw, p, keret);
  return p;
}

/** Egy SVI keresése VLAN-szám szerint. */
export function sviKeres(sw, vlan) {
  return (sw.sviK || []).find((s) => s.vlan === vlan) || null;
}

/** SVI létrehozása, ha még nincs (a portok listájának rendezett sorrendjében). */
export function sviLetrehoz(sw, vlan) {
  let s = sviKeres(sw, vlan);
  if (!s) {
    s = ujSvi(sw, vlan);
    sw.sviK.push(s);
    sw.sviK.sort((a, b) => a.vlan - b.vlan);
  }
  return s;
}

// ---------------------------------------------------------------------------
// MikroTik: IP-cím egy interfészen
// ---------------------------------------------------------------------------

/** @type {WeakMap<Object, Map<string, Object>>} */
const mtVirtualisak = new WeakMap();

function mtVirtualisPort(sw, nev, tipus) {
  const p = {
    nev, rovid: nev, tipus, szam: '', virtualis: true, leallitva: false, ...l3Mezok(),
  };
  Object.defineProperty(p, 'fent', { get: () => !!l3Kapcsolat(sw, nev), enumerable: false, configurable: true });
  Object.defineProperty(p, 'mac', { get: () => { const k = l3Kapcsolat(sw, nev); return k ? k.hid.mac : ''; }, enumerable: false, configurable: true });
  p.kuld = (keret) => cpuKuld(sw, nev, keret);
  return p;
}

function mtL3Portok(sw) {
  let tar = mtVirtualisak.get(sw);
  if (!tar) mtVirtualisak.set(sw, (tar = new Map()));
  const ki = [];
  const hasznalt = new Set();
  for (const c of sw.ipCimek || []) {
    if (c.letiltva || hasznalt.has(c.interfesz)) continue; // egy interfészen egy IPv4-cím számít (egyszerűsítés)
    const fiz = sw.portok.find((p) => p.nev === c.interfesz);
    let p = null;
    if (fiz) {
      if (hidPortja(sw, fiz.nev)) continue; // bridge-portra tett cím nem működik: a port a bridge-hez tartozik
      p = l3PortKeszit(fiz);
    } else {
      const fajta = sw.hidak.some((h) => h.nev === c.interfesz) ? 'bridge' : sw.vlanIfek.some((v) => v.nev === c.interfesz) ? 'vlan' : null;
      if (!fajta) continue;
      p = tar.get(c.interfesz);
      if (!p) tar.set(c.interfesz, (p = mtVirtualisPort(sw, c.interfesz, fajta)));
    }
    p.ip = c.cim;
    p.maszk = maszkSzoveg(c.hossz);
    hasznalt.add(c.interfesz);
    ki.push(p);
  }
  for (const q of sw.portok) {
    if (!hasznalt.has(q.nev) && q.ip) {
      q.ip = '';
      q.maszk = '';
    }
  }
  for (const nev of [...tar.keys()]) if (!hasznalt.has(nev)) tar.delete(nev);
  return ki;
}
