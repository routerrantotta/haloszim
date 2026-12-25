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

import { ujOspf, ujOspfPort } from './router.js';
import { ujRouter4331, ujRouterPort } from './router.js';
import { ujAlinterfesz } from '../mag/alinterfesz.js';
import { maszkSzoveg, ipSzam, halozatSzam } from '../mag/ip.js';
import { mtUtSzinkron } from './mikrotik.js';
import { MT_SZOLGALTATASOK } from '../mag/router.js';
import { ipv6Elemez, ipv6Szoveg, ipv6Halozat, eui64LinkLocal } from '../mag/ipv6.js';
import { csoportKeres, csoportLetrehoz, csoportTorol, vmac, fhrpValtozott } from '../mag/fhrp.js';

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
    mtOspf: { peldanyok: [], teruletek: [], tartomanyok: [], sablonok: [] },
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
    /** DHCP: /ip pool, /ip dhcp-server [network | lease], /ip dhcp-relay, /ip dhcp-client (mag/dhcp.js) */
    mtPoolok: [],
    mtDhcpHalozatok: [],
    mtDhcpSzerverek: [],
    mtLeasek: [],
    mtRelayk: [],
    mtDhcpKliensek: [],
    /** /interface vrrp: { nev, interfesz, vrid, prio, interval (ms), preempt, auth, jelszo, verzio, v3proto, komment, letiltva } */
    vrrpIfek: [],
    /** /ipv6 address: { cim, hossz, interfesz, komment, letiltva } */
    ipv6Cimek: [],
    /** /ipv6 route (statikus): { dst: '2001:db8:20::/64', gateway, komment, letiltva } */
    mtUtak6: [],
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
  mtIpv6Szinkron(r);
  const valtozott = [];
  for (const p of r.portok) {
    const c = r.ipCimek.find((x) => x.interfesz === p.nev && !x.letiltva);
    const k = (r.mtDhcpKliensek || []).find((x) => x.interfesz === p.nev && !x.letiltva && x.berlet);
    const ip = c ? c.cim : k ? k.berlet.ip : '';
    const maszk = c ? maszkSzoveg(c.hossz) : k ? k.berlet.maszk : '';
    if (p.ip !== ip || p.maszk !== maszk) {
      p.ip = ip;
      p.maszk = maszk;
      for (const k of Object.keys(r.arpTabla)) if (r.arpTabla[k].port === p.nev) delete r.arpTabla[k];
      valtozott.push(p);
    }
  }
  mtVrrpSzinkron(r);
  mtOspfSzinkron(r);
  return valtozott;
}

/**
 * A /ipv6 address és /ipv6 route listából a portok IPv6-címei és a statikus IPv6-útvonalak.
 * A RouterOS IPv6-forgalomirányítása akkor él, ha van IPv6-cím (a link-local cím ilyenkor magától megvan).
 */
export function mtIpv6Szinkron(r) {
  const vrrpNevek = new Set((r.vrrpIfek || []).map((v) => v.nev));
  for (const p of r.portok) {
    const sajat = (r.ipv6Cimek || []).filter((x) => x.interfesz === p.nev && !x.letiltva);
    p.ipv6 = sajat.map((x) => ({ cim: ipv6Szoveg(ipv6Elemez(x.cim)), hossz: x.hossz }));
    const vrrpn = (r.vrrpIfek || []).some((v) => v.interfesz === p.nev && v.verzio === 3 && v.v3proto === 'ipv6');
    p.ipv6Be = sajat.length > 0 || vrrpn;
  }
  void vrrpNevek;
  r.ipv6Routing = (r.ipv6Cimek || []).length > 0 || (r.vrrpIfek || []).some((v) => v.v3proto === 'ipv6');
  r.statikus6 = [];
  for (const u of r.mtUtak6 || []) {
    if (u.letiltva) continue;
    const m = /^(.+)\/(\d+)$/.exec(u.dst);
    const c = m && ipv6Elemez(m[1]);
    if (!c) continue;
    const prefix = `${ipv6Szoveg(ipv6Halozat(c, Number(m[2])))}/${m[2]}`;
    const e = { prefix };
    const gw = u.gateway.split('%');
    if (ipv6Elemez(gw[0])) {
      e.kovetkezo = ipv6Szoveg(ipv6Elemez(gw[0]));
      if (gw[1]) e.interfesz = gw[1];
    } else e.interfesz = u.gateway;
    if (u.tav !== undefined) e.ad = u.tav;
    r.statikus6.push(e);
  }
}

/**
 * A /interface vrrp lista → az FHRP-mag VRRP-csoportjai a szülő porton. A virtuális címek a vrrp-interfészre
 * tett /ip address és /ipv6 address bejegyzések. A MikroTik saját csoportjait a `mtVrrp` mező jelzi.
 */
export function mtVrrpSzinkron(r) {
  const kell = new Set();
  for (const e of r.vrrpIfek || []) {
    const p = r.portok.find((x) => x.nev === e.interfesz && !x.al) || r.portok.find((x) => x.nev === e.interfesz);
    if (!p) continue;
    const csalad = e.verzio === 3 && e.v3proto === 'ipv6' ? 6 : 4;
    let g = p.fhrp && p.fhrp.csoportok.find((x) => x.mtVrrp === e.nev);
    if (g && (g.szam !== e.vrid || g.csalad !== csalad)) {
      csoportTorol(p, g);
      g = null;
    }
    if (!g) {
      g = csoportKeres(p, 'vrrp', e.vrid, csalad) || csoportLetrehoz(p, 'vrrp', e.vrid, csalad);
      g.mtVrrp = e.nev;
    }
    kell.add(g);
    g.prio = e.prio;
    g.hello = e.interval;
    g.preempt = e.preempt;
    g.leallitva = !!e.letiltva;
    g.v3 = e.verzio === 3;
    g.hitelesites = e.auth === 'none' ? null : { mod: e.auth === 'ah' ? 'md5' : 'text', kulcs: e.jelszo };
    const c4 = (r.ipCimek || []).find((x) => x.interfesz === e.nev && !x.letiltva);
    g.vip4 = csalad === 4 && c4 ? c4.cim : '';
    if (csalad === 6) {
      const lista = (r.ipv6Cimek || []).filter((x) => x.interfesz === e.nev && !x.letiltva).map((x) => ({ cim: ipv6Szoveg(ipv6Elemez(x.cim)), hossz: x.hossz }));
      if (!lista.some((x) => x.cim.toUpperCase().startsWith('FE80'))) {
        // A RouterOS a virtuális link-local címet a virtuális MAC-ból képzi (EUI-64).
        lista.unshift({ cim: ipv6Szoveg(eui64LinkLocal(vmac(p, g, 6))), hossz: 64 });
      }
      g.vip6 = lista;
    } else g.vip6 = [];
  }
  for (const p of r.portok) {
    if (!p.fhrp) continue;
    for (const g of [...p.fhrp.csoportok]) if (g.mtVrrp && !kell.has(g)) csoportTorol(p, g);
  }
  if (r.halozat) fhrpValtozott(r.halozat, r);
}

/** A router konfigurációjának mély másolata (Safe Mode). */
export function mtRouterMentes(r) {
  const m = JSON.parse(JSON.stringify({
    hostname: r.hostname, ipCimek: r.ipCimek, mtUtak: r.mtUtak, cimListak: r.cimListak, bgpPeldanyok: r.bgpPeldanyok, bgpKapcsolatok: r.bgpKapcsolatok, mtRoutingSzurok: r.mtRoutingSzurok, mtNat: r.mtNat, vlanIfek: r.vlanIfek, vrrpIfek: r.vrrpIfek, ipv6Cimek: r.ipv6Cimek, mtUtak6: r.mtUtak6,
    mtPoolok: r.mtPoolok, mtDhcpHalozatok: r.mtDhcpHalozatok, mtDhcpSzerverek: r.mtDhcpSzerverek, mtRelayk: r.mtRelayk, mtDhcpKliensek: r.mtDhcpKliensek,
    mtStatikusLeasek: (r.mtLeasek || []).filter((l) => !l.dinamikus),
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
  r.vrrpIfek = m.vrrpIfek || [];
  r.ipv6Cimek = m.ipv6Cimek || [];
  r.mtUtak6 = m.mtUtak6 || [];
  r.mtPoolok = m.mtPoolok || [];
  r.mtDhcpHalozatok = m.mtDhcpHalozatok || [];
  r.mtDhcpSzerverek = m.mtDhcpSzerverek || [];
  r.mtRelayk = m.mtRelayk || [];
  r.mtDhcpKliensek = m.mtDhcpKliensek || [];
  r.mtLeasek = [...(m.mtStatikusLeasek || []), ...(r.mtLeasek || []).filter((l) => l.dinamikus)];
  mtUtSzinkron(r);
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

/**
 * A /routing ospf beállításaiból a motor OSPF-folyamatai (r.ospf: v2, r.ospf6: v3) és az interfészek OSPF-mezői.
 * A RouterOS-ben az interfész-sablon (interface-template) köti az interfészt a területhez.
 */
export function mtOspfSzinkron(r) {
  const c = r.mtOspf;
  if (!c) return;
  for (const cs of [4, 6]) {
    const kulcs = cs === 4 ? 'ospf' : 'ospf6';
    const peld = c.peldanyok.find((p) => p.verzio === (cs === 4 ? '2' : '3') && !p.letiltva);
    for (const p of r.portok) p[kulcs] = ujOspfPort();
    if (!peld) {
      r[kulcs] = null;
      continue;
    }
    const o = ujOspf(1);
    o.mtNev = peld.nev;
    o.routerId = peld.routerId || '';
    o.alapUtvonal = peld.alapUtvonal === 'always' ? 'always' : peld.alapUtvonal === 'if-installed' ? 'originate' : '';
    for (const mit of (peld.redistribute || '').split(',').filter(Boolean)) o.ujraeloszt[mit] = { metrika: null };
    const teruletek = c.teruletek.filter((t) => t.peldany === peld.nev && !t.letiltva);
    const szama = (nev) => {
      const t = teruletek.find((x) => x.nev === nev);
      return t ? ipSzam(t.areaId) >>> 0 : null;
    };
    for (const t of teruletek) {
      const T = ipSzam(t.areaId) >>> 0;
      if (T === 0) continue;
      o.teruletek[T] = {
        tipus: t.tipus === 'default' ? '' : t.tipus, nincsOsszegzes: !!t.nincsOsszegzes, alapKoltseg: t.alapKoltseg ?? 1,
        nssaAlap: false, tartomanyok: [], virtualLink: [],
      };
    }
    for (const x of c.tartomanyok) {
      const T = szama(x.terulet);
      if (T === null || x.letiltva || !x.prefix || x.prefix.includes(':') !== (cs === 6)) continue;
      if (!o.teruletek[T]) o.teruletek[T] = { tipus: '', nincsOsszegzes: false, alapKoltseg: 1, nssaAlap: false, tartomanyok: [], virtualLink: [] };
      o.teruletek[T].tartomanyok.push({ prefix: x.prefix, nemHirdet: x.hirdet === false, koltseg: x.koltseg });
    }
    for (const s of c.sablonok) {
      const T = szama(s.terulet);
      if (T === null || s.letiltva) continue;
      if (s.tipus === 'virtual-link') {
        const at = szama(s.vlTerulet);
        if (at === null || !s.vlSzomszed || !o.teruletek[at]) continue;
        o.teruletek[at].virtualLink.push(s.vlSzomszed);
        continue;
      }
      const halozatok = (s.halozatok || '').split(',').filter((h) => h && h.includes(':') === (cs === 6));
      for (const p of r.portok) {
        const nevvel = (s.interfeszek || []).includes(p.nev);
        const cimmel = cs === 4 && p.ip && halozatok.some((h) => {
          const [cim, hossz] = h.split('/');
          return halozatSzam(ipSzam(p.ip), Number(hossz)) === halozatSzam(ipSzam(cim), Number(hossz));
        });
        if (!nevvel && !cimmel) continue;
        if (p[kulcs].folyamat !== null) continue;
        Object.assign(p[kulcs], {
          folyamat: 1, terulet: T, koltseg: s.koltseg || 1, prioritas: s.prioritas ?? 128,
          halozatTipus: s.tipus === 'ptp' ? 'point-to-point' : '',
        });
        if (s.passziv) o.passziv.push(p.nev);
      }
    }
    r[kulcs] = o;
    if (cs === 6) r.ipv6Routing = true;
  }
}
