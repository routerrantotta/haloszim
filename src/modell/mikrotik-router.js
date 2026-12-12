/**
 * MikroTik router eszközmodell (RB5009UG+S+ jellegű: ether1…ether8 és egy SFP+ foglalat –
 * sfp-sfpplus1), RouterOS 7 szerinti beállításokkal.
 *
 * A router 3. rétegbeli működése (ARP, továbbítás, ping, routing tábla, BGP) ugyanaz a gyártófüggetlen
 * mag, mint a Cisco-routeré (mag/router.js, mag/utvonal.js, mag/bgp.js) – ezért a portok a Cisco-
 * router portjainak mezőit kapják (ip, maszk …). Ami RouterOS-specifikus, az a beállítások formája:
 *   - IP-címek: /ip address lista (ipCimek); a portok ip/maszk mezőit ebből számoljuk (szinkron),
 *   - címlisták: /ip firewall address-list (cimListak) – a BGP ebből hirdeti a saját hálózatait,
 *   - BGP: /routing bgp instance (bgpPeldanyok) és /routing bgp connection (bgpKapcsolatok).
 *
 * Gyári állapot: a szimulátorban „üres” konfiguráció (mint a /system reset-configuration
 * no-defaults=yes után): nincs bridge, nincs cím, minden port engedélyezve.
 */

import { ujRouter4331, ujRouterPort } from './router.js';
import { ujAlinterfesz } from '../mag/alinterfesz.js';
import { maszkSzoveg } from '../mag/ip.js';
import { mtUtSzinkron } from './mikrotik.js';
import { MT_SZOLGALTATASOK } from '../mag/router.js';

/** A modell neve (a rajzon és az export fejlécében). */
export const MT_ROUTER_MODELL = 'RB5009UG+S+';

/**
 * @typedef {Object} MtIpCim – /ip address
 * @property {string} cim
 * @property {number} hossz
 * @property {string} interfesz
 * @property {string} komment
 * @property {boolean} letiltva
 */

/**
 * Új, üres konfigurációjú MikroTik router.
 * @param {{hostname?: string}} [b]
 */
export function ujMtRouter(b = {}) {
  const hostname = b.hostname || 'MikroTik';
  const r = ujRouter4331({ hostname });
  const portok = [];
  for (let i = 1; i <= 8; i++) portok.push(ujRouterPort(`mt:${hostname}`, 'ether', String(i), `ether${i}`, `ether${i}`));
  portok.push(ujRouterPort(`mt:${hostname}`, 'sfp-sfpplus', '1', 'sfp-sfpplus1', 'sfp-sfpplus1'));
  // A beépített loopback interfész (RouterOS 7: „lo”) – mindig működik, kábel nem köthető rá.
  const lo = ujRouterPort(`mt:${hostname}`, 'Loopback', '0', 'lo', 'lo');
  lo.fent = true;
  portok.push(lo);
  for (const p of portok) {
    // A RouterOS-ben a portok gyárilag engedélyezve vannak (a Cisco-routeren shutdown).
    p.leallitva = false;
    p.komment = '';
  }
  Object.assign(r, {
    gyarto: 'mikrotik',
    modell: MT_ROUTER_MODELL,
    felhasznalo: 'admin',
    portok,
    mac: portok[0].mac,
    // A switch-menük (interface lista) közös kódja miatt: a routeren nincs bridge és VLAN-interfész.
    hidak: [],
    hidPortok: [],
    hidVlanok: [],
    vlanIfek: [],
    macTabla: [],
    /** @type {MtIpCim[]} /ip address */
    ipCimek: [],
    /** /ip route (statikus): { dst: '192.168.20.0/24', gateway: '10.0.0.2' | interfész, komment, letiltva } */
    mtUtak: [],
    /** /ip firewall address-list: { lista, cim, hossz, komment, letiltva, ido } */
    cimListak: [],
    /** /routing bgp instance: { nev, as, routerId, komment, letiltva } */
    bgpPeldanyok: [],
    /** /routing bgp connection: { nev, peldany, as, remoteCim, remoteAs, szerep, halozatLista, komment, letiltva } */
    bgpKapcsolatok: [],
    /** /routing filter rule: { lanc, szabaly, komment, letiltva } */
    mtRoutingSzurok: [],
    /** /ip firewall filter: a tűzfalszabályok sorrendben (leírás: mag/tuzfal.js, menük: gyartok/routeros/menuk-tuzfal.js) */
    mtSzurok: [],
    /** /ip firewall nat: a címfordító szabályok sorrendben (mag/nat.js) */
    mtNat: [],
    /** /interface list: { nev, komment, letiltva } (a beépített all, none … nincs benne) */
    ifListak: [],
    /** /interface list member: { lista, interfesz, komment, letiltva } */
    ifListaTagok: [],
    /** /log: { ido, temak, uzenet } */
    mtNaplo: [],
    /** /ip service: { nev, port, letiltva, cimek } – a router saját szolgáltatásai (gyárilag mind engedélyezett) */
    mtSzolgaltatasok: Object.entries(MT_SZOLGALTATASOK).map(([nev, port]) => ({ nev, port, letiltva: false, cimek: '' })),
  });
  return r;
}

/**
 * A /interface vlan lista → virtuális portok (al-interfészek) a fizikai portokon. A meglévő port
 * objektum megmarad (a szomszédtábla és a routing protokollok névre hivatkoznak).
 */
export function mtVlanSzinkron(r) {
  const regiek = r.portok.filter((p) => p.al);
  const ujak = [];
  for (const v of r.vlanIfek) {
    const szulo = r.portok.find((p) => p.nev === v.interfesz && !p.al);
    if (!szulo) continue;
    let p = regiek.find((x) => x.nev === v.nev && x.szulo === szulo.nev);
    if (!p) p = ujAlinterfesz(r, szulo, v.nev, v.nev);
    p.vlan = v.vlanId;
    p.leallitva = !!v.letiltva;
    p.komment = v.komment;
    ujak.push(p);
  }
  for (const p of regiek) {
    if (ujak.includes(p)) continue;
    for (const k of Object.keys(r.arpTabla)) if (r.arpTabla[k].port === p.nev) delete r.arpTabla[k];
  }
  r.portok = [...r.portok.filter((p) => !p.al), ...ujak];
}

/**
 * A /ip address listából a portok ip/maszk mezői (a mag ezeket használja). Egy porton az első
 * engedélyezett cím számít (a szimulátor egyszerűsítése: egy interfészen egy IPv4-cím).
 * @returns {Object[]} – azok a portok, amelyeknek a címe megváltozott
 */
export function mtCimSzinkron(r) {
  mtVlanSzinkron(r);
  const valtozott = [];
  for (const p of r.portok) {
    const c = r.ipCimek.find((x) => x.interfesz === p.nev && !x.letiltva);
    const ip = c ? c.cim : '';
    const maszk = c ? maszkSzoveg(c.hossz) : '';
    if (p.ip !== ip || p.maszk !== maszk) {
      p.ip = ip;
      p.maszk = maszk;
      for (const k of Object.keys(r.arpTabla)) if (r.arpTabla[k].port === p.nev) delete r.arpTabla[k];
      valtozott.push(p);
    }
  }
  return valtozott;
}

/** A router konfigurációjának mély másolata (Safe Mode). */
export function mtRouterMentes(r) {
  const m = JSON.parse(JSON.stringify({
    hostname: r.hostname, ipCimek: r.ipCimek, mtUtak: r.mtUtak, cimListak: r.cimListak, bgpPeldanyok: r.bgpPeldanyok, bgpKapcsolatok: r.bgpKapcsolatok, mtRoutingSzurok: r.mtRoutingSzurok, mtNat: r.mtNat, vlanIfek: r.vlanIfek,
  }));
  m.portok = r.portok.filter((p) => !p.al).map((p) => ({ nev: p.nev, leallitva: p.leallitva, komment: p.komment }));
  return m;
}

/** A mentett konfiguráció visszaállítása; a letiltásukat váltó portok listája. */
export function mtRouterVisszaallit(r, m) {
  r.hostname = m.hostname;
  r.ipCimek = m.ipCimek;
  r.mtUtak = m.mtUtak || [];
  mtUtSzinkron(r);
  r.cimListak = m.cimListak;
  r.bgpPeldanyok = m.bgpPeldanyok;
  r.bgpKapcsolatok = m.bgpKapcsolatok;
  r.mtRoutingSzurok = m.mtRoutingSzurok || [];
  r.mtNat = m.mtNat || [];
  r.vlanIfek = m.vlanIfek || [];
  mtVlanSzinkron(r);
  const valtozott = [];
  for (const mp of m.portok) {
    const p = r.portok.find((x) => x.nev === mp.nev);
    p.komment = mp.komment;
    if (p.leallitva !== mp.leallitva) {
      p.leallitva = mp.leallitva;
      valtozott.push(p);
    }
  }
  mtCimSzinkron(r);
  return valtozott;
}
