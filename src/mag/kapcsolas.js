/**
 * A switch működése (2. réteg), gyártófüggetlenül:
 *   - melyik VLAN-ba tartozik a beérkező keret (access port: a port VLAN-ja;
 *     trunk: a 802.1Q-címke, címke nélkül a natív VLAN),
 *   - MAC-cím tanulása (forrás MAC → port, VLAN-onként), öregedés 300 s után,
 *   - továbbítás: ismert cél → egy port; ismeretlen vagy szórás → az összes többi port
 *     abban a VLAN-ban (elárasztás); trunkon címkével, access porton címke nélkül,
 *   - DTP (egyszerűsítve): a „dynamic auto” port trunk lesz, ha a túloldal trunk vagy
 *     „dynamic desirable”; két „dynamic auto” port között nem lesz trunk. Ha a két switch
 *     VTP-tartományneve különbözik (és egyik sem üres), a dinamikus egyeztetés nem sikerül.
 *   - A VTP-kereteket a switch nem továbbítja, hanem maga dolgozza fel (mag/vtp.js).
 */

import { SZORAS } from './ethernet.js';
import { psFogad, psOregit } from './portbiztonsag.js';
import { snoopFogad, snoopCelSzuro } from './snooping.js';
import { vtpFogad } from './vtp.js';
import { esRag, nevelo } from '../magyar.js';
import { hidUzemmod } from './hid.js';
import { routerFogad } from './router.js';
import { ujKeretAzon } from './ethernet.js';
import { portFent } from './utvonal.js';
import { sviKeres } from './l3.js';
import { stpFogad, stpAllapot, stpHurok } from './stp.js';

/** A MAC-bejegyzések élettartama (az IOS alapértéke 300 másodperc). */
export const MAC_ELETKOR = 300000;

/**
 * A port tényleges (üzemi) módja: 'trunk' vagy 'access'.
 * @param {Object} sw
 * @param {Object} port
 * @returns {'trunk'|'access'}
 */
export function uzemmod(sw, port) {
  if (sw.gyarto === 'mikrotik') return hidUzemmod(sw, port);
  if (port.mod === 'trunk') return 'trunk';
  if (port.mod === 'access') return 'access';
  if (!port.fent || !sw.halozat) return 'access';
  const tul = sw.halozat.szomszed(sw, port);
  // „switchport nonegotiate”: a túloldal nem küld DTP-t, a dinamikus port ezért access marad.
  // DTP-t csak a Cisco-switch beszél (a MikroTik nem): más eszköz felé nincs egyeztetett trunk.
  if (!tul || tul.eszkoz.tipus !== 'switch' || tul.eszkoz.gyarto === 'mikrotik' || tul.eszkoz.gyarto === 'juniper') return 'access';
  if (tul.port.nonegotiate) return 'access';
  const m = tul.port.mod;
  // A DTP a VTP-tartománynevet is elküldi: eltérő nevek esetén nincs egyeztetett trunk.
  const t1 = sw.vtpTartomany;
  const t2 = tul.eszkoz.vtpTartomany;
  if (t1 && t2 && t1 !== t2 && m !== 'trunk') return 'access';
  if (port.mod === 'dinamikus-auto') return m === 'trunk' || m === 'dinamikus-kezdemenyezo' ? 'trunk' : 'access';
  if (port.mod === 'dinamikus-kezdemenyezo') return m === 'access' ? 'access' : 'trunk';
  return 'access';
}

/** Működő VLAN-e ezen a switchen (létezik és támogatott). */
export function vlanAktiv(sw, vlan) {
  const v = sw.vlanok[vlan];
  return !!v && v.tamogatott !== false;
}

/** Átengedi-e a trunk a VLAN-t (switchport trunk allowed vlan; lista nélkül mindet). */
export function vlanEngedett(port, vlan) {
  return !port.engedett || port.engedett.includes(vlan);
}

/** Továbbíthat-e a port az adott VLAN-ban. */
export function portTagja(sw, port, vlan) {
  if (port.routed) return false; // a routolt port nem kapcsolóport: nincs VLAN-ja
  if (uzemmod(sw, port) === 'trunk') return vlanAktiv(sw, vlan) && vlanEngedett(port, vlan);
  return port.accessVlan === vlan;
}

/** A MAC-címek öregedési ideje ms-ban (mac address-table aging-time; 0 = nincs öregedés). */
export function macOregedesIdo(sw) {
  return sw.macOregedes === undefined ? MAC_ELETKOR : sw.macOregedes * 1000;
}

/** Az élő (még el nem öregedett) MAC-bejegyzések; a régieket közben törli. A statikus bejegyzés nem öregszik. */
export function macTabla(sw) {
  if (sw.portok.some((p) => p.ps && p.ps.be && p.ps.agingIdo > 0)) psOregit(sw);
  const ido = sw.halozat ? sw.halozat.ora.ido : 0;
  const el = macOregedesIdo(sw);
  sw.macTabla = (sw.macTabla || []).filter((b) => b.statikus || el === 0 || ido - b.ido < el);
  return sw.macTabla;
}

/** Egy port összes megtanult címének törlése (pl. a link leesésekor); a statikus címek megmaradnak. */
export function macTorolPort(sw, portNev) {
  sw.macTabla = (sw.macTabla || []).filter((b) => b.port !== portNev || b.statikus);
}

/**
 * A dinamikus MAC-címek törlése (clear mac address-table dynamic …).
 * @param {{mac?: string, port?: string, vlan?: number}} [szuro] – ha nincs szűrő, mind törlődik
 * @returns {number} hány bejegyzés törlődött
 */
export function macTorolDinamikus(sw, szuro = {}) {
  const regi = macTabla(sw);
  const marad = regi.filter((b) => b.statikus
    || (szuro.mac !== undefined && b.mac !== szuro.mac)
    || (szuro.port !== undefined && b.port !== szuro.port)
    || (szuro.vlan !== undefined && b.vlan !== szuro.vlan));
  sw.macTabla = marad;
  return regi.length - marad.length;
}

/** Statikus bejegyzés felvétele (mac address-table static …); egy (VLAN, MAC) párra egy bejegyzés lehet. */
export function macStatikusFelvesz(sw, vlan, mac, portNev) {
  sw.macTabla = (sw.macTabla || []).filter((b) => !(b.vlan === vlan && b.mac === mac));
  sw.macTabla.push({ vlan, mac, port: portNev, ido: sw.halozat ? sw.halozat.ora.ido : 0, statikus: true });
}

/** Statikus bejegyzés törlése; igazat ad vissza, ha volt ilyen (és a port egyezik, ha meg van adva). */
export function macStatikusTorol(sw, vlan, mac, portNev) {
  const volt = (sw.macTabla || []).some((b) => b.statikus && b.vlan === vlan && b.mac === mac && (!portNev || b.port === portNev));
  sw.macTabla = (sw.macTabla || []).filter((b) => !(b.statikus && b.vlan === vlan && b.mac === mac && (!portNev || b.port === portNev)));
  return volt;
}

function macTanul(sw, vlan, mac, portNev, ido) {
  const t = macTabla(sw);
  const b = t.find((x) => x.vlan === vlan && x.mac === mac);
  if (b) {
    if (b.statikus) return; // a statikus bejegyzés nem vándorol
    b.port = portNev;
    b.ido = ido;
  } else {
    t.push({ vlan, mac, port: portNev, ido });
  }
}

/**
 * Egy keret megérkezett a switch egyik portjára.
 * @param {import('./halozat.js').Halozat} h
 */
export function kapcsoloFogad(h, sw, port, keret) {
  if (keret.tipus === 'vtp') return vtpFogad(h, sw, port, keret);
  if (keret.tipus === 'stp') return stpFogad(h, sw, port, keret);
  if (stpHurok(sw, keret)) return h.eldob(sw, port, keret, `Hurok: ugyanaz a keret már többször áthaladt a(z) ${sw.hostname} switchen (szórási vihar) – a szimulátor megszakította.`);
  let vlan;
  if (uzemmod(sw, port) === 'trunk') {
    vlan = keret.vlan !== undefined ? keret.vlan : port.nativVlan;
    if (!vlanEngedett(port, vlan)) {
      return h.eldob(sw, port, keret, `${sw.hostname} ${port.rovid}: a trunkon a(z) ${vlan}-s VLAN nincs az átengedettek között (allowed vlan), ezért a keretet eldobta.`);
    }
  } else {
    if (keret.vlan !== undefined) return h.eldob(sw, port, keret, 'Címkés (802.1Q) keret érkezett egy access portra.');
    vlan = port.accessVlan;
  }
  if (!vlanAktiv(sw, vlan)) {
    return h.eldob(sw, port, keret, `${nevelo(vlan) === 'az' ? 'Az' : 'A'} ${esRag(vlan)} VLAN nem létezik ezen a switchen (${sw.hostname}), ezért a keretet eldobta.`);
  }

  // Port security: ismeretlen forrás-MAC a védett porton sértés.
  if (!psFogad(h, sw, port, vlan, keret)) return;

  // STP: blokkolt (vagy csak tanuló) porton nem megy át adatkeret.
  const stpAll = stpAllapot(sw, port, vlan);
  if (stpAll !== 'fwd') {
    if (stpAll === 'lrn' && keret.forrasMac !== SZORAS) macTanul(sw, vlan, keret.forrasMac, port.nev, h.ora.ido);
    return h.eldob(sw, port, keret, `A(z) ${port.rovid} port STP-állapota most ${stpAll === 'lrn' ? 'learning (csak a MAC-címeket tanulja)' : 'blokkolt'}, ezért nem továbbít adatkeretet.`);
  }
  if (keret.forrasMac !== SZORAS) macTanul(sw, vlan, keret.forrasMac, port.nev, h.ora.ido);

  // DHCP snooping és ARP inspection: a gyanús üzenet itt megáll.
  keret = snoopFogad(h, sw, port, vlan, keret);
  if (!keret) return;

  // L3 switch: ha ebben a VLAN-ban van (működő) SVI, a keret a switch routerrészéhez is eljut.
  // A switch saját MAC-címére küldött keret csak oda megy, a kapcsolóba nem kerül vissza.
  const svi = sw.l3 ? sviKeres(sw, vlan) : null;
  if (svi && portFent(svi)) {
    routerFogad(h, sw, svi, { ...keret, vlan: undefined });
    if (keret.celMac === svi.mac) return;
  }

  let kimenok;
  const ismert = keret.celMac !== SZORAS && macTabla(sw).find((b) => b.vlan === vlan && b.mac === keret.celMac);
  if (ismert) {
    if (ismert.port === port.nev) return; // a cél ugyanazon a porton van: nincs mit továbbítani
    kimenok = sw.portok.filter((p) => p.nev === ismert.port);
  } else {
    kimenok = sw.portok.filter((p) => p !== port && !p.csatornaBe);
  }
  kimenok = snoopCelSzuro(h, sw, port, vlan, keret, kimenok.filter((p) => p.fent && portTagja(sw, p, vlan)));

  for (const p of kimenok) {
    if (!p.fent || !portTagja(sw, p, vlan) || stpAllapot(sw, p, vlan) !== 'fwd') continue;
    const trunk = uzemmod(sw, p) === 'trunk';
    const cimke = trunk && vlan !== p.nativVlan ? vlan : undefined;
    h.kuld(sw, p, { ...keret, vlan: cimke });
  }
}

/**
 * Az SVI (a switch routerrésze) küld egy keretet a VLAN-jába: mintha egy porton érkezett volna,
 * csak nincs bemeneti port. Ismert cél-MAC-nál egy portra, egyébként (szórás, ismeretlen) a VLAN
 * minden működő portjára megy.
 * @param {import('./halozat.js').Halozat} h
 */
export function sviKuld(h, sw, svi, keret) {
  if (!h || !portFent(svi)) return;
  const vlan = svi.vlan;
  const ismert = keret.celMac !== SZORAS && macTabla(sw).find((b) => b.vlan === vlan && b.mac === keret.celMac);
  const kimenok = ismert ? sw.portok.filter((p) => p.nev === ismert.port) : sw.portok.filter((p) => !p.csatornaBe);
  for (const p of kimenok) {
    if (!p.fent || !portTagja(sw, p, vlan) || stpAllapot(sw, p, vlan) !== 'fwd') continue;
    const trunk = uzemmod(sw, p) === 'trunk';
    const cimke = trunk && vlan !== p.nativVlan ? vlan : undefined;
    h.kuld(sw, p, { ...keret, azon: keret.azon || ujKeretAzon(), vlan: cimke });
  }
}
