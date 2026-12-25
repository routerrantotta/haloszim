/**
 * A router működése (3. réteg), gyártófüggetlenül:
 *   - ARP (IPv4) és szomszédfelderítés (ND, IPv6): ki melyik MAC-címen érhető el,
 *   - csomagtovábbítás a routing tábla alapján (mag/utvonal.js): TTL / hop limit csökkentése,
 *     leghosszabb egyező előtag, következő ugrás,
 *   - ICMP-hibaüzenetek: „Time exceeded” (lejárt a TTL – ebből dolgozik a traceroute) és
 *     „Destination unreachable” (nincs útvonal),
 *   - a routernek szóló csomagok: ping-válasz, RIP / RIPng (mag/rip.js), OSPF (mag/ospf.js),
 *     EIGRP (mag/eigrp.js), BGP (mag/bgp.js – egyetlen „bgp” protokollú csomag a TCP 179 helyett),
 *     a router saját TCP-szolgáltatásai (Cisco: VTY – telnet 23, ssh 22; MikroTik: a /ip service portjai),
 *   - csomagszűrés (mag/tuzfal.js): Cisco ACL és ZBF, MikroTik /ip firewall filter (input, forward, output).
 *
 * Valódi viselkedés, amit érdemes tudni: ha a router még nem ismeri a következő ugrás MAC-címét,
 * elküldi az ARP-kérdést, de az éppen továbbítandó csomagot eldobja. Ezért vész el gyakran az első
 * ping („.!!!!”). A szimulátor is így működik. IPv6-ban (szomszédfelderítés, ND) a router a
 * csomagot a válaszig sorba teszi.
 *
 * A csomagok (a keret „adat” része):
 *   IPv4: { forrasIp, celIp, ttl, protokoll: 'icmp'|'udp'|'tcp', icmp?: {tipus, kod?, sorszam?, eredeti?}, udp?: {port, forrasPort?, adat},
 *           tcp?: {forrasPort, celPort, jelzok}, keses }
 *   IPv6: { forras, cel, hop, protokoll: 'icmpv6'|'udp', icmp?: {…, cel? (ND)}, udp?, keses }
 * A címek szövegesek (IPv6-nál egységes, nagybetűs rövid alakban). A „keses” a csomag eddigi
 * valódi késleltetése ms-ban (a soros vonal lassú) – ebből számol a ping és a traceroute időt.
 */

import { SZORAS, ujKeretAzon } from './ethernet.js';
import { ipSzam, ipSzoveg, prefixHossz, halozatSzam } from './ip.js';
import {
  ipv6Elemez, ipv6Normal, ipv6Szoveg, ipv6EgyHalozat, linkLocalE, csoportcimE, solicitedNode, ipv6CsoportMac,
} from './ipv6.js';
import { keres4, keres6, portFent, portLinkLocal, ipv6Engedelyezve, NULL0 } from './utvonal.js';
import { ripFogad4, ripFogad6 } from './rip.js';
import { ospfFogad } from './ospf.js';
import { eigrpFogad } from './eigrp.js';
import { bgpFogad } from './bgp.js';
import { l3Portok, tovabbitE } from './l3.js';
import { aclDont, zbfDont, ctRogzit, mtSzur, protokollja, portjai, icmpSzam, csomagMeret } from './tuzfal.js';
import { junosDont } from './junos-szuro.js';
import { zonaDont, zonaHelyi, zonaRogzit } from './junos-biztonsag.js';
import { natElott, natUtan, natArpCim } from './nat.js';
import { erkezoAlinterfesz } from './alinterfesz.js';
import { dhcpRouterFogad } from './dhcp.js';
import { netflowRogzit } from './netflow.js';
import { routerFelugyelet } from './felugyelet.js';
import { fhrpFogad, fhrpArp, fhrpNd, fhrpMacSajat, fhrpSajatIp4, fhrpSajatIp6 } from './fhrp.js';

/** A routernek szóló IPv4-csoportcímek: RIPv2, OSPF (minden router, DR-ek), EIGRP. */
const CSOPORT4 = ['224.0.0.9', '224.0.0.5', '224.0.0.6', '224.0.0.10', '224.0.0.2', '224.0.0.18', '224.0.0.102'];

/** A router által indított csomagok TTL-je (IOS: 255). */
export const ROUTER_TTL = 255;
/** Ennyi időnként küldhet a router „Destination unreachable” üzenetet (IOS: 500 ms). */
export const ELERHETETLEN_KORLAT = 500;
/** A router pingje ennyit vár egy válaszra (IOS: 2 s). */
export const ROUTER_PING_VARAKOZAS = 2000;

const belso = new WeakMap();
function allapot(r) {
  let a = belso.get(r);
  if (!a) belso.set(r, (a = { varok: new Map(), sorszam: 1, utolsoElerhetetlen: -Infinity, ndSor: new Map(), arpSor: new Map() }));
  return a;
}

/** Csoportcímes (multicast) Ethernet-cím-e. */
function csoportMac(mac) {
  return mac.startsWith('01005e') || mac.startsWith('3333');
}

function port(r, nev) {
  return l3Portok(r).find((p) => p.nev === nev);
}

/** Egy keret elküldése egy porton (a router saját MAC-címével). */
export function keretKuld(h, r, p, celMac, tipus, adat) {
  h.kuld(r, p, { azon: ujKeretAzon(), forrasMac: p.mac, celMac, tipus, adat });
}

// ---------------------------------------------------------------------------
// Címek
// ---------------------------------------------------------------------------

/** A router saját IPv4-címe-e (működő interfészen). */
export function sajat4(r, ip) {
  return l3Portok(r).some((p) => p.ip === ip && portFent(p)) || fhrpSajatIp4(r, ip);
}

/** A router saját IPv6-címe-e (a link-local csak a beérkezés portján számít). */
function sajat6(r, cel, bePort) {
  const c = ipv6Elemez(cel);
  if (!c) return false;
  if (linkLocalE(c)) {
    const ll = bePort && portLinkLocal(bePort);
    return !!ll && ipv6Szoveg(ll) === cel;
  }
  return l3Portok(r).some((p) => portFent(p) && p.ipv6.some((x) => x.cim === cel)) || fhrpSajatIp6(r, cel);
}

/** A port első globális IPv6-címe (vagy a link-local, ha nincs globális). */
export function portForras6(p) {
  if (p.ipv6.length) return p.ipv6[0].cim;
  const ll = portLinkLocal(p);
  return ll ? ipv6Szoveg(ll) : null;
}

// ---------------------------------------------------------------------------
// ARP és ND
// ---------------------------------------------------------------------------

function arpKerdez(h, r, p, celIp) {
  // MikroTik: arp=disabled | reply-only – az interfész nem kérdez (csak a statikus /ip arp sorok használhatók).
  if (p.arp === 'disabled' || p.arp === 'reply-only') return;
  keretKuld(h, r, p, SZORAS, 'arp', { muvelet: 'keres', kuldoMac: p.mac, kuldoIp: p.ip, celMac: '000000000000', celIp });
  arpNaplo(r, `IP ARP: creating incomplete entry for IP address: ${celIp} interface ${p.nev}`, `IP ARP: sent req src ${p.ip} ${macPontos(p.mac)}, dst ${celIp} 0000.0000.0000 ${p.nev}`);
}

/** Cisco gyári ARP-időkorlát: 4 óra (az „arp timeout” parancs másodpercben állítja). */
export const ARP_IDOKORLAT_CISCO = 14400;

/** Meddig érvényes egy dinamikus ARP-bejegyzés (ms; 0 = nem évül el). MikroTiken a gyári „auto” itt nem évül el. */
export function arpIdoHatar(r, p) {
  if (p && p.arpIdo != null) return p.arpIdo * 1000;
  return r.gyarto === 'mikrotik' ? 0 : ARP_IDOKORLAT_CISCO * 1000;
}

/**
 * Egy következő ugrás MAC-címe az ARP-táblából, a porton. A dinamikus bejegyzés a lejárat után törlődik,
 * a statikus (arp … arpa, /ip arp add) a port hálózatában mindig érvényes.
 */
export function arpKeres(h, r, p, ip) {
  const b = r.arpTabla[ip];
  if (!b) return null;
  if (b.statikus) return portHalozataban(p, ip) ? b : null;
  if (b.port !== p.nev) return null;
  const hatar = arpIdoHatar(r, p);
  if (hatar && h.ora.ido - b.ido >= hatar) {
    delete r.arpTabla[ip];
    return null;
  }
  return b;
}

function macPontos(mac) {
  return `${mac.slice(0, 4)}.${mac.slice(4, 8)}.${mac.slice(8, 12)}`;
}

/** A „debug arp” és a „debug ip icmp” sorai (Cisco; a MikroTik log-ja külön). */
function arpNaplo(r, ...sorok) {
  if (r.gyarto === 'mikrotik' || !r.debug || !r.debug.arp || !r.halozat) return;
  for (const s of sorok) r.halozat.naplo(r, s);
}

function icmpNaplo(r, szoveg) {
  if (r.gyarto === 'mikrotik' || !r.debug || !r.debug.icmp || !r.halozat) return;
  r.halozat.naplo(r, szoveg);
}

function ndKerdez(h, r, p, cel) {
  const c = ipv6Elemez(cel);
  const sn = solicitedNode(c);
  const forras = ipv6Szoveg(portLinkLocal(p));
  keretKuld(h, r, p, ipv6CsoportMac(sn), 'ipv6', {
    forras, cel: ipv6Szoveg(sn), hop: 255, protokoll: 'icmpv6', icmp: { tipus: 'ns', cel }, keses: 0,
  });
}

/**
 * IPv4-csomag küldése egy porton egy következő ugrásnak. Ha a MAC még ismeretlen, ARP-kérdést
 * küld, és a csomagot eldobja (mint a valódi router). Igazat ad, ha a csomag elment.
 */
function kuld4Porton(h, r, p, kovetkezo, csomag) {
  const b = arpKeres(h, r, p, kovetkezo);
  if (b) {
    keretKuld(h, r, p, b.mac, 'ipv4', csomag);
    return true;
  }
  if (r.gyarto === 'mikrotik') {
    // A RouterOS (Linux) néhány csomagot sorba tesz, amíg az ARP-válasz meg nem jön: az első ping sem vész el.
    const a = allapot(r);
    const kulcs = `${p.nev}|${kovetkezo}`;
    let sor = a.arpSor.get(kulcs);
    if (sor) {
      if (sor.csomagok.length >= 3) return false;
      sor.csomagok.push(csomag);
      return true;
    }
    sor = { csomagok: [csomag], idozito: null };
    a.arpSor.set(kulcs, sor);
    sor.idozito = h.ora.utemez(ND_VARAKOZAS, () => a.arpSor.delete(kulcs));
    arpKerdez(h, r, p, kovetkezo);
    return true;
  }
  arpKerdez(h, r, p, kovetkezo);
  return false;
}

/** Ennyi ideig várnak a csomagok a szomszéd címének feloldására (IPv6, ms). */
const ND_VARAKOZAS = 3000;

/**
 * IPv6-csomag küldése. Ha a szomszéd MAC-címe még ismeretlen, a router szomszédkérdést (NS) küld,
 * és a csomagot addig sorba teszi (legfeljebb 3-at) – IPv6-ban a router nem dobja el rögtön.
 */
function kuld6Porton(h, r, p, kovetkezo, csomag) {
  const b = r.ndTabla[kovetkezo];
  if (b && b.port === p.nev) {
    keretKuld(h, r, p, b.mac, 'ipv6', csomag);
    return true;
  }
  const a = allapot(r);
  const kulcs = `${p.nev}|${kovetkezo}`;
  let sor = a.ndSor.get(kulcs);
  if (sor) {
    if (sor.csomagok.length >= 3) return false;
    sor.csomagok.push(csomag);
    return true;
  }
  sor = { csomagok: [csomag], idozito: null };
  a.ndSor.set(kulcs, sor);
  sor.idozito = h.ora.utemez(ND_VARAKOZAS, () => a.ndSor.delete(kulcs));
  ndKerdez(h, r, p, kovetkezo);
  return true;
}

/** Egy IPv6-szomszéd megismerése; a rá váró csomagok elindulnak. */
function ndTanul(h, r, p, cim, mac) {
  r.ndTabla[cim] = { mac, port: p.nev, ido: h.ora.ido };
  const a = allapot(r);
  const kulcs = `${p.nev}|${cim}`;
  const sor = a.ndSor.get(kulcs);
  if (!sor) return;
  a.ndSor.delete(kulcs);
  h.ora.lemond(sor.idozito);
  for (const cs of sor.csomagok) keretKuld(h, r, p, mac, 'ipv6', cs);
}

/**
 * Egy, a router által indított IPv4-csomag elküldése (útvonal-kereséssel).
 * @returns {boolean} – elment-e
 */
export function routerKuld4(h, r, celIp, adat, { forrasIp, ttl = ROUTER_TTL, szuretlen = false } = {}) {
  const ut = keres4(r, ipSzam(celIp));
  if (!ut || ut.port === NULL0) return false;
  const p = port(r, ut.port);
  const csomag = { forrasIp: forrasIp || p.ip, celIp, ttl, keses: 0, ...adat };
  if (!szuretlen && !szuroKi(h, r, p, csomag)) return false;
  return kuld4Porton(h, r, p, ipSzoveg(ut.kovetkezo), csomag);
}

/** Egy, a router által indított IPv6-csomag elküldése. */
export function routerKuld6(h, r, cel, adat, { forras, hop = 64 } = {}) {
  const c = ipv6Elemez(cel);
  const ut = keres6(r, c);
  if (!ut || ut.port === NULL0) return false;
  const p = port(r, ut.port);
  const src = forras || (linkLocalE(c) ? ipv6Szoveg(portLinkLocal(p)) : portForras6(p));
  return kuld6Porton(h, r, p, ipv6Szoveg(ut.kovetkezo), { forras: src, cel, hop, keses: 0, ...adat });
}

// ---------------------------------------------------------------------------
// ICMP-hibaüzenetek
// ---------------------------------------------------------------------------

function hibaUzenet(csomag) {
  return csomag.icmp && (csomag.icmp.tipus === 'ido-lejart' || csomag.icmp.tipus === 'elerhetetlen');
}

/** Az ICMP-hibaüzenetbe kerülő eredeti fejléc (a feladó ebből tudja, melyik csomagjáról van szó). */
export function eredetiFejlec(csomag) {
  const pp = portjai(csomag);
  return {
    sorszam: csomag.icmp && csomag.icmp.sorszam, forrasIp: csomag.forrasIp, celIp: csomag.celIp,
    protokoll: csomag.protokoll, forrasPort: pp ? pp.forras : undefined, celPort: pp ? pp.cel : undefined,
  };
}

/**
 * ICMP-hibaüzenet a feladónak. kod: a „Destination unreachable” kódja (0 = hálózat, 3 = port, 13 = adminisztratív tiltás).
 * A „Destination unreachable” üzeneteket a router ritkítja (IOS: legfeljebb 500 ms-onként egyet).
 */
function icmpHiba4(h, r, bePort, csomag, tipus, kod = 0, forrasIp = null) {
  if (hibaUzenet(csomag) || !bePort.ip) return;
  if (tipus === 'elerhetetlen') {
    const a = allapot(r);
    if (h.ora.ido - a.utolsoElerhetetlen < ELERHETETLEN_KORLAT) return;
    a.utolsoElerhetetlen = h.ora.ido;
  }
  const icmp = { tipus, eredeti: eredetiFejlec(csomag) };
  if (kod) icmp.kod = kod;
  if (tipus === 'ido-lejart') icmpNaplo(r, `ICMP: time exceeded (time to live) sent to ${csomag.forrasIp} (dest was ${csomag.celIp})`);
  else icmpNaplo(r, `ICMP: dst (${csomag.celIp}) ${ELERHETETLEN_SZOVEG[kod] || 'unreachable'} sent to ${csomag.forrasIp}`);
  routerKuld4(h, r, csomag.forrasIp, { protokoll: 'icmp', icmp, keses: csomag.keses || 0 }, { forrasIp: forrasIp || bePort.ip });
}

const ELERHETETLEN_SZOVEG = { 0: 'net unreachable', 1: 'host unreachable', 3: 'port unreachable', 13: 'administratively prohibited' };

function icmpHiba6(h, r, bePort, csomag, tipus) {
  if (hibaUzenet(csomag)) return;
  if (tipus === 'elerhetetlen') {
    const a = allapot(r);
    if (h.ora.ido - a.utolsoElerhetetlen < ELERHETETLEN_KORLAT) return;
    a.utolsoElerhetetlen = h.ora.ido;
  }
  const eredeti = { sorszam: csomag.icmp && csomag.icmp.sorszam, forras: csomag.forras, cel: csomag.cel };
  routerKuld6(h, r, csomag.forras, { protokoll: 'icmpv6', icmp: { tipus, eredeti }, keses: csomag.keses || 0 },
    { forras: portForras6(bePort) });
}

// ---------------------------------------------------------------------------
// Fogadás
// ---------------------------------------------------------------------------

/**
 * Egy keret megérkezett a router egyik portjára.
 * @param {import('./halozat.js').Halozat} h
 */
export function routerFogad(h, r, p, keret) {
  // Al-interfész (router-on-a-stick): a 802.1Q-címke dönti el, melyik virtuális port kapja a keretet.
  const fizikai = p;
  const al = erkezoAlinterfesz(r, p, keret);
  if (al === undefined) {
    return h.eldob(r, p, keret, `${r.hostname}: a ${p.nev} porton nincs al-interfész a ${keret.vlan}-s VLAN címkéjéhez – a router eldobta a keretet.`);
  }
  if (al) {
    p = al;
    const { vlan, ...cimke_nelkul } = keret;
    keret = cimke_nelkul;
  }
  if (keret.celMac !== p.mac && keret.celMac !== SZORAS && !csoportMac(keret.celMac) && !fhrpMacSajat(r, p, keret.celMac)) return;
  if (!portFent(p)) return;
  h.esemeny({ tipus: 'fogadva', eszkoz: r, port: fizikai, keret });

  if (keret.tipus === 'arp') return arpFogad(h, r, p, keret.adat);
  if (keret.tipus === 'ipv4') return ipv4Fogad(h, r, p, keret.adat, keret);
  if (keret.tipus === 'ipv6') return ipv6Fogad(h, r, p, keret);
  return undefined;
}

/** Proxy ARP: a router a saját MAC-jével felel egy másik hálózatba tartozó cím kérdésére, ha tud oda útvonalat. */
function proxyArpE(r, p, arp) {
  if (arp.muvelet !== 'keres' || arp.celIp === p.ip || !tovabbitE(r)) return false;
  if (r.gyarto === 'mikrotik' ? p.arp !== 'proxy-arp' : p.proxyArp === false) return false;
  if (portHalozataban(p, arp.celIp)) return false; // a saját hálózat címére nem „proxizik”
  const ut = keres4(r, ipSzam(arp.celIp));
  return !!ut && ut.port !== NULL0 && ut.port !== p.nev;
}

function arpFogad(h, r, p, arp) {
  if (!p.ip || arp.kuldoIp === '0.0.0.0') return;
  if (p.arp === 'disabled') return;
  arpNaplo(r, `IP ARP: rcvd ${arp.muvelet === 'keres' ? 'req' : 'rep'} src ${arp.kuldoIp} ${macPontos(arp.kuldoMac)}, dst ${arp.celIp} ${p.nev}`);
  // Gratuitous ARP: a feladó a saját címét hirdeti (kuldoIp = celIp). Csak a meglévő bejegyzést frissíti,
  // újat nem tanul és nem válaszol rá. Ha a router saját címét hirdeti valaki más: címütközés.
  if (arp.kuldoIp === arp.celIp) {
    if (arp.kuldoIp === p.ip && arp.kuldoMac !== p.mac) {
      h.naplo(r, `%IP-4-DUPADDR: Duplicate address ${p.ip} on ${p.nev}, sourced by ${macPontos(arp.kuldoMac)}`);
      return;
    }
    const b = r.arpTabla[arp.kuldoIp];
    if (b && !b.statikus && b.port === p.nev) {
      b.mac = arp.kuldoMac;
      b.ido = h.ora.ido;
    }
    return;
  }
  // Cisco NAT: a kimenő oldali alhálózatba eső nyilvános (statikus / pool) címekre is a router válaszol.
  // FHRP: a virtuális IP-címre csak az aktív (master, AVG) router válaszol – a virtuális MAC-címmel.
  const virt = arp.muvelet === 'keres' && arp.celIp !== p.ip ? fhrpArp(r, p, arp.celIp, arp.kuldoMac) : null;
  const proxy = !virt && proxyArpE(r, p, arp);
  if (arp.celIp !== p.ip && !virt && !proxy && !natArpCim(r, p, arp.celIp)) return;
  const regi = r.arpTabla[arp.kuldoIp];
  // reply-only: csak az ismert (statikus, vagy DHCP-ből add-arp-pal felvett) IP–MAC párnak felel, és semmit nem tanul.
  if (p.arp === 'reply-only' && !(regi && regi.statikus && regi.mac === arp.kuldoMac)) {
    if (arp.muvelet === 'keres') h.eldob(r, p, { tipus: 'arp', adat: arp }, `${r.hostname}: arp=reply-only, és a(z) ${arp.kuldoIp} – ${macPontos(arp.kuldoMac)} pár nincs az ARP-táblában, ezért nem válaszol.`);
    return;
  }
  // Statikus sort a dinamikus tanulás nem írja felül.
  if (!(regi && regi.statikus)) {
    r.arpTabla[arp.kuldoIp] = { mac: arp.kuldoMac, port: p.nev, ido: h.ora.ido };
  }
  const sor = allapot(r).arpSor.get(`${p.nev}|${arp.kuldoIp}`);
  if (sor) {
    allapot(r).arpSor.delete(`${p.nev}|${arp.kuldoIp}`);
    h.ora.lemond(sor.idozito);
    for (const cs of sor.csomagok) keretKuld(h, r, p, arp.kuldoMac, 'ipv4', cs);
  }
  if (arp.muvelet === 'keres') {
    const adat = { muvelet: 'valasz', kuldoMac: virt ? virt.mac : p.mac, kuldoIp: arp.celIp, celMac: arp.kuldoMac, celIp: arp.kuldoIp };
    arpNaplo(r, `IP ARP: sent rep src ${arp.celIp} ${macPontos(adat.kuldoMac)}, dst ${arp.kuldoIp} ${macPontos(arp.kuldoMac)} ${p.nev}${proxy ? ' (proxy)' : ''}`);
    if (virt) h.kuld(r, p, { azon: ujKeretAzon(), forrasMac: virt.forrasMac, celMac: arp.kuldoMac, tipus: 'arp', adat });
    else keretKuld(h, r, p, arp.kuldoMac, 'arp', adat);
  }
}

function ipv4Fogad(h, r, p, cs, keret) {
  // DHCP: a címet még nem ismerő (ip address dhcp) port is fogadja, a szórást a szerver / relay dolgozza fel.
  if (cs.protokoll === 'udp' && cs.udp.dhcp) {
    if (dhcpRouterFogad(h, r, p, cs)) return;
  }
  if (!p.ip) return; // IP-cím nélküli porton a router nem dolgoz fel IPv4-et
  // Cisco: a bejövő ACL még az útkeresés előtt dönt – a routernek szóló csomagokról is.
  if (!szuroBe(h, r, p, cs)) return;
  // NAT: a célcím (vissza)fordítása még az útkeresés előtt.
  const nat = natElott(h, r, p, cs);
  cs = nat.cs;
  if (cs.celIp === '255.255.255.255' || CSOPORT4.includes(cs.celIp) || sajat4(r, cs.celIp)) {
    if (!szuroHelyi(h, r, p, cs)) return;
    return helyi4(h, r, p, cs, keret);
  }
  if (cs.protokoll === 'ospf' || cs.protokoll === 'eigrp') return; // ezek a csomagok nem mennek tovább
  // Továbbítás (a Cisco L3 switch csak az „ip routing” után routol)
  if (!tovabbitE(r)) return h.eldob(r, p, { tipus: 'ipv4', adat: cs }, `${r.hostname}: az „ip routing” nincs bekapcsolva, ezért a switch nem továbbítja a csomagot a(z) ${cs.celIp} felé.`);
  const ttl = cs.ttl - 1;
  if (ttl <= 0) return icmpHiba4(h, r, p, cs, 'ido-lejart');
  const ut = keres4(r, ipSzam(cs.celIp));
  if (!ut) {
    h.eldob(r, p, { tipus: 'ipv4', adat: cs }, `${r.hostname}: nincs útvonal ide: ${cs.celIp} – a router eldobta a csomagot.`);
    return icmpHiba4(h, r, p, cs, 'elerhetetlen');
  }
  if (ut.port === NULL0) {
    h.eldob(r, p, { tipus: 'ipv4', adat: cs }, `${r.hostname}: a(z) ${cs.celIp} címre csak az összevont (auto-summary) útvonal illik, `
      + 'az pedig a Null0 interfészre megy – a router eldobta a csomagot.');
    return icmpHiba4(h, r, p, cs, 'elerhetetlen');
  }
  const ki = port(r, ut.port);
  const kov = ipSzoveg(ut.kovetkezo);
  // Tűzfal (Cisco ZBF + kimenő ACL, MikroTik forward lánc) és a forráscím fordítása.
  const forditas = (c) => {
    const e = natUtan(h, r, p, ki, c, nat.terv);
    if (e.cs) return e.cs;
    h.eldob(r, p, { tipus: 'ipv4', adat: c }, `${r.hostname} (NAT): ${e.ok} – a csomag (${csomagLeiras(c)}) eldobva.`);
    icmpHiba4(h, r, p, c, 'elerhetetlen', 1);
    return null;
  };
  const tovabb = szuroAt(h, r, p, ki, cs, forditas);
  if (!tovabb) return;
  netflowRogzit(h, r, p, ki, cs);
  if (!kuld4Porton(h, r, ki, kov, { ...tovabb, ttl })) {
    h.eldob(r, ki, { tipus: 'ipv4', adat: cs }, `${r.hostname} még nem ismeri ${kov} MAC-címét: ARP-kérdést küldött, ezt a csomagot pedig eldobta.`);
  }
}

function helyi4(h, r, p, cs, keret) {
  if (cs.protokoll === 'icmp') {
    const t = cs.icmp.tipus;
    if (t === 'echo-keres') {
      icmpNaplo(r, `ICMP: echo reply sent, src ${cs.celIp}, dst ${cs.forrasIp}, topology BASE, dscp 0 topoid 0`);
      routerKuld4(h, r, cs.forrasIp, { protokoll: 'icmp', icmp: { tipus: 'echo-valasz', sorszam: cs.icmp.sorszam }, keses: cs.keses || 0 },
        { forrasIp: cs.celIp });
      return;
    }
    const sorszam = t === 'echo-valasz' ? cs.icmp.sorszam : cs.icmp.eredeti && cs.icmp.eredeti.sorszam;
    if (t === 'echo-valasz') icmpNaplo(r, `ICMP: echo reply rcvd, src ${cs.forrasIp}, dst ${cs.celIp}, topology BASE, dscp 0 topoid 0`);
    else if (t === 'ido-lejart') icmpNaplo(r, `ICMP: time exceeded rcvd from ${cs.forrasIp}`);
    else if (t === 'elerhetetlen') icmpNaplo(r, `ICMP: dst (${cs.celIp}) ${ELERHETETLEN_SZOVEG[cs.icmp.kod || 0] || 'unreachable'} rcv from ${cs.forrasIp}`);
    const v = allapot(r).varok.get(sorszam);
    if (v) v({ tipus: t, kitol: cs.forrasIp, ttl: cs.ttl, keses: cs.keses || 0 });
    return;
  }
  if (cs.protokoll === 'udp' && (cs.udp.ntp || cs.udp.snmp) && routerFelugyelet(h, r, cs)) return;
  if (cs.protokoll === 'udp' && cs.udp.port === 520) ripFogad4(h, r, p, cs);
  else if (cs.protokoll === 'udp' && sajat4(r, cs.celIp)) icmpHiba4(h, r, p, cs, 'elerhetetlen', 3, cs.celIp);
  if (cs.protokoll === 'tcp' && sajat4(r, cs.celIp)) routerTcp(h, r, p, cs);
  if (cs.protokoll === 'ospf') ospfFogad(h, r, p, cs, 4, keret.forrasMac);
  if (cs.protokoll === 'eigrp') eigrpFogad(h, r, p, cs, 4, keret.forrasMac);
  if (cs.protokoll === 'bgp' && sajat4(r, cs.celIp)) bgpFogad(h, r, p, cs);
  if (cs.protokoll === 'hsrp' || cs.protokoll === 'vrrp' || cs.protokoll === 'glbp') fhrpFogad(h, r, p, cs, 4);
}

function ipv6Fogad(h, r, p, keret) {
  const cs = keret.adat;
  if (!ipv6Engedelyezve(p)) return;
  // Szomszédfelderítés
  if (cs.protokoll === 'icmpv6' && cs.icmp.tipus === 'ns') {
    const virt = fhrpNd(r, p, cs.icmp.cel, keret.forrasMac);
    if (!virt && !sajat6(r, cs.icmp.cel, p)) return;
    ndTanul(h, r, p, cs.forras, keret.forrasMac);
    const na = {
      forras: cs.icmp.cel, cel: cs.forras, hop: 255, protokoll: 'icmpv6', icmp: { tipus: 'na', cel: cs.icmp.cel }, keses: 0,
    };
    if (virt) {
      na.icmp.mac = virt.mac;
      h.kuld(r, p, { azon: ujKeretAzon(), forrasMac: virt.forrasMac, celMac: keret.forrasMac, tipus: 'ipv6', adat: na });
    } else {
      keretKuld(h, r, p, keret.forrasMac, 'ipv6', na);
    }
    return;
  }
  if (cs.protokoll === 'icmpv6' && cs.icmp.tipus === 'na') {
    ndTanul(h, r, p, cs.icmp.cel, cs.icmp.mac || keret.forrasMac);
    return;
  }
  const c = ipv6Elemez(cs.cel);
  if (csoportcimE(c) || sajat6(r, cs.cel, p)) return helyi6(h, r, p, cs, keret);
  if (!r.ipv6Routing) return; // IPv6-továbbítás nélkül (no ipv6 unicast-routing) a router nem továbbít
  const hop = cs.hop - 1;
  if (hop <= 0) return icmpHiba6(h, r, p, cs, 'ido-lejart');
  const ut = keres6(r, c);
  if (!ut) {
    h.eldob(r, p, { tipus: 'ipv6', adat: cs }, `${r.hostname}: nincs útvonal ide: ${cs.cel} – a router eldobta a csomagot.`);
    return icmpHiba6(h, r, p, cs, 'elerhetetlen');
  }
  if (ut.port === NULL0) {
    h.eldob(r, p, { tipus: 'ipv6', adat: cs }, `${r.hostname}: a(z) ${cs.cel} címre csak összevont útvonal illik (Null0) – a router eldobta a csomagot.`);
    return icmpHiba6(h, r, p, cs, 'elerhetetlen');
  }
  const ki = port(r, ut.port);
  const kov = ipv6Szoveg(ut.kovetkezo);
  if (!kuld6Porton(h, r, ki, kov, { ...cs, hop })) {
    h.eldob(r, ki, { tipus: 'ipv6', adat: cs }, `${r.hostname} még nem ismeri ${kov} MAC-címét, és már túl sok csomag vár rá – ezt eldobta.`);
  }
}

function helyi6(h, r, p, cs, keret) {
  // Aki szól hozzánk, azt megjegyezzük (a válaszhoz kell a MAC-címe).
  if (cs.forras && linkLocalE(ipv6Elemez(cs.forras))) ndTanul(h, r, p, cs.forras, keret.forrasMac);
  if (cs.protokoll === 'icmpv6') {
    const t = cs.icmp.tipus;
    if (t === 'echo-keres') {
      routerKuld6(h, r, cs.forras, { protokoll: 'icmpv6', icmp: { tipus: 'echo-valasz', sorszam: cs.icmp.sorszam }, keses: cs.keses || 0 },
        { forras: cs.cel });
      return;
    }
    const sorszam = t === 'echo-valasz' ? cs.icmp.sorszam : cs.icmp.eredeti && cs.icmp.eredeti.sorszam;
    if (t === 'echo-valasz') icmpNaplo(r, `ICMP: echo reply rcvd, src ${cs.forrasIp}, dst ${cs.celIp}, topology BASE, dscp 0 topoid 0`);
    else if (t === 'ido-lejart') icmpNaplo(r, `ICMP: time exceeded rcvd from ${cs.forrasIp}`);
    else if (t === 'elerhetetlen') icmpNaplo(r, `ICMP: dst (${cs.celIp}) ${ELERHETETLEN_SZOVEG[cs.icmp.kod || 0] || 'unreachable'} rcv from ${cs.forrasIp}`);
    const v = allapot(r).varok.get(sorszam);
    if (v) v({ tipus: t, kitol: cs.forras, ttl: cs.hop, keses: cs.keses || 0 });
    return;
  }
  if (cs.protokoll === 'udp' && cs.udp.port === 521) ripFogad6(h, r, p, cs);
  if (cs.protokoll === 'ospf') ospfFogad(h, r, p, cs, 6, keret.forrasMac);
  if (cs.protokoll === 'eigrp') eigrpFogad(h, r, p, cs, 6, keret.forrasMac);
  if (cs.protokoll === 'hsrp' || cs.protokoll === 'vrrp' || cs.protokoll === 'glbp') fhrpFogad(h, r, p, cs, 6);
}

// ---------------------------------------------------------------------------
// Csomagszűrés (ACL, ZBF, MikroTik tűzfal) – a döntés a mag/tuzfal.js-ben
// ---------------------------------------------------------------------------

/** A csomag rövid leírása a szimulátor üzeneteihez (pl. „TCP 192.168.20.5:49152 → 192.168.30.10:80”). */
export function csomagLeiras(cs) {
  const pp = portjai(cs);
  const proto = protokollja(cs).toUpperCase();
  if (pp) return `${proto} ${cs.forrasIp}:${pp.forras} → ${cs.celIp}:${pp.cel}`;
  if (cs.protokoll === 'icmp') {
    const nev = { 'echo-keres': 'echo', 'echo-valasz': 'echo-reply', elerhetetlen: 'unreachable', 'ido-lejart': 'time-exceeded' }[cs.icmp.tipus];
    return `ICMP ${nev || cs.icmp.tipus} ${cs.forrasIp} → ${cs.celIp}`;
  }
  return `${proto} ${cs.forrasIp} → ${cs.celIp}`;
}

/** Egy ACL-sor naplózása (log): az IOS az első csomagot rögtön, utána 5 percenként összesítve írja ki. */
function aclNaplo(h, r, nev, d, cs) {
  const a = allapot(r);
  if (!a.aclNaplo) a.aclNaplo = new Map();
  const pp = portjai(cs);
  const kulcs = `${nev}|${d.ace ? d.ace.sorszam : 'x'}|${cs.forrasIp}|${cs.celIp}|${protokollja(cs)}|${pp ? pp.cel : ''}`;
  const utolso = a.aclNaplo.get(kulcs);
  if (utolso !== undefined && h.ora.ido - utolso < 300000) return;
  a.aclNaplo.set(kulcs, h.ora.ido);
  const mit = d.engedi ? 'permitted' : 'denied';
  const proto = protokollja(cs);
  if (pp) {
    h.naplo(r, `%SEC-6-IPACCESSLOGP: list ${nev} ${mit} ${proto} ${cs.forrasIp}(${pp.forras}) -> ${cs.celIp}(${pp.cel}), 1 packet`);
  } else if (proto === 'icmp') {
    const ic = icmpSzam(cs);
    h.naplo(r, `%SEC-6-IPACCESSLOGDP: list ${nev} ${mit} icmp ${cs.forrasIp} -> ${cs.celIp} (${ic.tipus}/${ic.kod}), 1 packet`);
  } else {
    h.naplo(r, `%SEC-6-IPACCESSLOGNP: list ${nev} ${mit} ${proto} ${cs.forrasIp} -> ${cs.celIp}, 1 packet`);
  }
}

/** Egy ACL alkalmazása; tiltásnál eldobja a csomagot, és (IOS-módra) ICMP „administratively prohibited” üzenetet küld. */
function aclAlkalmaz(h, r, p, nev, irany, cs, valaszPort = p, hibaCs = cs) {
  if (r.gyarto === 'juniper') return junosAlkalmaz(h, r, p, nev, irany, cs, valaszPort, hibaCs);
  const d = aclDont(r, nev, cs);
  if (d.ace && d.ace.log) aclNaplo(h, r, nev, d, cs);
  if (d.engedi) return true;
  const sor = d.ace ? `a(z) ${d.ace.sorszam}. sora (${d.ace.muvelet === 'deny' ? 'deny' : d.ace.muvelet})` : 'a lista végén álló rejtett tiltás (deny any)';
  h.eldob(r, p, { tipus: 'ipv4', adat: cs }, `${r.hostname}: a(z) ${p.nev} interfész ${irany === 'in' ? 'bejövő' : 'kimenő'} „${nev}” ACL-jének `
    + `${sor} eldobta a csomagot (${csomagLeiras(cs)}).`);
  if (valaszPort && valaszPort.ip) icmpHiba4(h, r, valaszPort, hibaCs, 'elerhetetlen', 13);
  return false;
}

/** Junos tűzfalszűrő: a discard csendben dob el, a reject ICMP-üzenetet küld. */
function junosAlkalmaz(h, r, p, nev, irany, cs, valaszPort, hibaCs) {
  const d = junosDont(r, nev, cs, { meret: csomagMeret(cs) });
  if (d.engedi) return true;
  const sor = d.term ? `a(z) „${d.term.nev}” termje (${d.reject ? 'reject' : 'discard'})` : 'a szűrő végén álló rejtett discard';
  h.eldob(r, p, { tipus: 'ipv4', adat: cs }, `${r.hostname}: a(z) ${p.nev} interfész ${irany === 'in' ? 'input' : 'output'} „${nev}” szűrőjében `
    + `${sor} eldobta a csomagot (${csomagLeiras(cs)}).`);
  if (d.reject && valaszPort && valaszPort.ip) icmpHiba4(h, r, valaszPort, hibaCs, 'elerhetetlen', 13);
  return false;
}

/** Junos: a routernek szóló csomagokra a lo0 bejövő szűrője is hat. */
const lo0Szuro = (r) => r.portok.find((p) => p.nev === 'lo0' && p.aclBe);

/** Bejövő szűrés (Cisco: az interfész bejövő ACL-je – a routernek szóló csomagokra is). */
function szuroBe(h, r, p, cs) {
  if (r.gyarto === 'mikrotik' || !p.aclBe) return true;
  return aclAlkalmaz(h, r, p, p.aclBe, 'in', cs);
}

/** A ZBF döntésének végrehajtása (naplózás, állapottábla, eldobás). */
function zbfAlkalmaz(h, r, beP, kiP, cs, hol) {
  if (!r.zbf) return true;
  const d = zbfDont(h, r, beP, kiP, cs);
  if (d.engedi) {
    if (d.inspect) ctRogzit(h, r, cs, { gyarto: 'cisco', zbf: { zp: d.zp, osztaly: d.osztaly, szabalyzat: d.szabalyzat } });
    else if (d.ismert) ctRogzit(h, r, cs, { gyarto: 'cisco', letrehoz: false });
    return true;
  }
  if (d.log || d.nincsPar) {
    const pp = portjai(cs) || { forras: 0, cel: 0 };
    const proto = protokollja(cs);
    const zp = d.zp || `${d.zi}-${d.zo}`;
    if (d.log) {
      h.naplo(r, `%FW-6-DROP_PKT: Dropping ${proto} session ${cs.forrasIp}:${pp.forras} ${cs.celIp}:${pp.cel} on zone-pair ${zp} class ${d.osztaly} with ip ident 0`);
    }
  }
  h.eldob(r, beP || kiP, { tipus: 'ipv4', adat: cs }, `${r.hostname} (ZBF, ${hol}): ${d.ok} – a csomag (${csomagLeiras(cs)}) csendben eldobva.`);
  return false;
}

/** A routernek szóló csomag szűrése: Cisco ZBF (zóna → self), MikroTik input lánc. */
function szuroHelyi(h, r, p, cs) {
  if (r.gyarto === 'mikrotik') return mtAlkalmaz(h, r, 'input', p, null, cs);
  if (r.gyarto === 'juniper') {
    const z = zonaHelyi(h, r, p.nev, cs);
    if (!z.engedi) {
      h.eldob(r, p, { tipus: 'ipv4', adat: cs }, `${r.hostname}: ${z.ok} – a csomag (${csomagLeiras(cs)}) eldobva.`);
      return false;
    }
    const lo = lo0Szuro(r);
    return lo ? junosAlkalmaz(h, r, lo, lo.aclBe, 'in', cs, p, cs) : true;
  }
  return zbfAlkalmaz(h, r, p, null, cs, 'a routernek szól');
}

/**
 * Átmenő csomag szűrése: Cisco ZBF → NAT → kimenő ACL, MikroTik forward lánc → NAT (srcnat).
 * A továbbítandó (lefordított) csomagot adja vissza, vagy null-t, ha eldobta.
 */
function szuroAt(h, r, be, ki, cs, forditas) {
  if (r.gyarto === 'mikrotik') return mtAlkalmaz(h, r, 'forward', be, ki, cs) ? forditas(cs) : null;
  if (!zbfAlkalmaz(h, r, be, ki, cs, `${be.nev} → ${ki.nev}`)) return null;
  if (r.gyarto === 'juniper') {
    const z = zonaDont(h, r, be.nev, ki.nev, cs);
    if (!z.engedi) {
      h.eldob(r, be, { tipus: 'ipv4', adat: cs }, `${r.hostname}: ${z.ok} – a csomag (${csomagLeiras(cs)}) csendben eldobva.`);
      return null;
    }
    zonaRogzit(h, r, cs);
  }
  const uj = forditas(cs);
  if (!uj) return null;
  if (ki.aclKi && !aclAlkalmaz(h, r, ki, ki.aclKi, 'out', uj, be, cs)) return null;
  return uj;
}

/** A router saját csomagja: Cisco ZBF (self → zóna), MikroTik output lánc. A kimenő ACL a saját csomagot nem szűri. */
function szuroKi(h, r, ki, cs) {
  if (r.gyarto === 'mikrotik') return mtAlkalmaz(h, r, 'output', null, ki, cs);
  if (r.gyarto === 'juniper') zonaRogzit(h, r, cs);
  return zbfAlkalmaz(h, r, null, ki, cs, 'a router küldi');
}

/** A MikroTik tűzfal döntésének végrehajtása (reject: ICMP-üzenet vagy TCP RST). */
function mtAlkalmaz(h, r, lanc, be, ki, cs) {
  const d = mtSzur(h, r, lanc, cs, be && be.nev, ki && ki.nev);
  if (d.engedi) return true;
  h.eldob(r, be || ki, { tipus: 'ipv4', adat: cs }, `${r.hostname}: a tűzfal ${lanc} láncában ${d.ok} (${csomagLeiras(cs)}, connection-state=${d.allapot}).`);
  if (lanc !== 'output' && be) {
    if (d.rst) {
      const pp = portjai(cs);
      routerKuld4(h, r, cs.forrasIp, { protokoll: 'tcp', tcp: { forrasPort: pp.cel, celPort: pp.forras, jelzok: 'RA' } },
        { forrasIp: cs.celIp, szuretlen: true });
    } else if (d.icmpKod !== undefined) {
      icmpHiba4(h, r, be, cs, 'elerhetetlen', d.icmpKod);
    }
  }
  return false;
}

/**
 * „Száraz” szűrőpróba: átengedné-e a router ezt az ÚJ kapcsolatot (első csomagot)? Nem küld semmit,
 * a számlálókat és az állapottáblát nem módosítja. A be- és kimenő interfészt a routing tábla adja.
 * @param {{forrasIp: string, celIp: string, protokoll: 'tcp'|'udp'|'icmp', port?: number}} p
 * @returns {{engedi: boolean, ok: string}}
 */
export function szuroProba(h, r, { forrasIp, celIp, protokoll, port: celPort }) {
  const cs = { forrasIp, celIp, ttl: 64, protokoll };
  if (protokoll === 'tcp') cs.tcp = { forrasPort: 49999, celPort, jelzok: 'S' };
  else if (protokoll === 'udp') cs.udp = { port: celPort, forrasPort: 49999 };
  else cs.icmp = { tipus: 'echo-keres', sorszam: 0 };
  const beUt = keres4(r, ipSzam(forrasIp));
  const be = beUt && beUt.port !== NULL0 ? port(r, beUt.port) : null;
  // NAT: a Cisco bejövő ACL még az eredeti címet látja, a továbbiak a lefordítottat.
  const szurt = be ? natElott(h, r, be, cs, { szaraz: true }).cs : cs;
  const helyi = sajat4(r, szurt.celIp);
  const kiUt = helyi ? null : keres4(r, ipSzam(szurt.celIp));
  const ki = kiUt && kiUt.port !== NULL0 ? port(r, kiUt.port) : null;
  if (!be) return { engedi: false, ok: `${r.hostname} nem tudja, melyik interfészén érkezne a(z) ${forrasIp} csomagja (nincs útvonal)` };
  if (!helyi && !ki) return { engedi: false, ok: `${r.hostname}-nek nincs útvonala ide: ${celIp}` };
  if (r.gyarto === 'mikrotik') {
    const d = mtSzur(h, r, helyi ? 'input' : 'forward', szurt, be.nev, ki && ki.nev, { szaraz: true });
    if (!d.engedi) return { engedi: false, szabaly: d.szabaly, ok: `a(z) ${helyi ? 'input' : 'forward'} lánc ${d.szabaly && d.szabaly.komment ? `„${d.szabaly.komment}” szabálya` : 'egyik szabálya'} tiltja` };
    if (helyi && protokoll === 'tcp' && !routerFigyel(r, celPort, forrasIp)) return { engedi: false, ok: `a router ${celPort}-es szolgáltatása nem engedi be (/ip service)` };
    return { engedi: true, szabaly: d.szabaly, ok: d.szabaly ? `a(z) ${d.szabaly.lanc} lánc ${d.szabaly.komment ? `„${d.szabaly.komment}” szabálya` : 'egyik szabálya'} engedi` : 'egyik szabály sem tiltja' };
  }
  if (r.gyarto === 'juniper') {
    const lo = helyi && lo0Szuro(r);
    const lanc = [[be, be.aclBe, 'input', cs], lo ? [lo, lo.aclBe, 'input', szurt] : null, ki && [ki, ki.aclKi, 'output', szurt]];
    for (const [p, nev, irany, c] of lanc.filter((x) => x && x[1])) {
      const d = junosDont(r, nev, c, { szamol: false });
      if (!d.engedi) return { engedi: false, ok: `a(z) ${p.nev} ${irany} „${nev}” szűrője tiltja${d.term ? ` (${d.term.nev} term)` : ' (rejtett discard)'}` };
    }
    if (helyi || ki) {
      const z = helyi ? zonaHelyi(h, r, be.nev, szurt, { szaraz: true }) : zonaDont(h, r, be.nev, ki.nev, szurt, { szaraz: true });
      if (!z.engedi) return { engedi: false, ok: z.ok };
    }
    if (helyi && protokoll === 'tcp' && !routerFigyel(r, celPort, forrasIp)) return { engedi: false, ok: `a router nem figyel a ${celPort}-es porton` };
    return { engedi: true, ok: 'a szűrők és a zónaszabályok átengedik' };
  }
  if (be.aclBe) {
    const d = aclDont(r, be.aclBe, cs, { szamol: false });
    if (!d.engedi) return { engedi: false, ok: `a(z) ${be.nev} bejövő ${be.aclBe} ACL-je tiltja${d.ace ? ` (${d.ace.sorszam}. sor)` : ' (rejtett deny)'}` };
  }
  const z = zbfDont(h, r, be, ki, szurt, { szamol: false });
  if (!z.engedi) return { engedi: false, ok: `a ZBF tiltja: ${z.ok}` };
  if (ki && ki.aclKi) {
    const d = aclDont(r, ki.aclKi, szurt, { szamol: false });
    if (!d.engedi) return { engedi: false, ok: `a(z) ${ki.nev} kimenő ${ki.aclKi} ACL-je tiltja${d.ace ? ` (${d.ace.sorszam}. sor)` : ' (rejtett deny)'}` };
  }
  if (helyi && protokoll === 'tcp' && !routerFigyel(r, celPort, forrasIp)) {
    return { engedi: false, ok: r.vty && r.vty.accessClass ? `a VTY-vonalak access-class ${r.vty.accessClass} szabálya nem engedi be` : `a router nem figyel a ${celPort}-es porton` };
  }
  return { engedi: true, ok: z.zp ? `a(z) ${z.zp} zónapár engedi (${z.osztaly}: ${z.muvelet})` : 'átmegy' };
}

// ---------------------------------------------------------------------------
// A router saját TCP-szolgáltatásai (távoli kezelés)
// ---------------------------------------------------------------------------

/** A MikroTik gyárilag bekapcsolt szolgáltatásai (/ip service): név → port. */
export const MT_SZOLGALTATASOK = { ftp: 21, ssh: 22, telnet: 23, www: 80, winbox: 8291, api: 8728, 'api-ssl': 8729 };

/**
 * Figyel-e a router ezen a TCP-porton, és beengedi-e a feladót.
 * Cisco: a VTY-vonalak (telnet 23, ssh 22; transport input; access-class); MikroTik: a /ip service portjai.
 */
export function routerFigyel(r, port, forrasIp) {
  if (r.gyarto === 'mikrotik') {
    const sz = (r.mtSzolgaltatasok || []).find((x) => x.port === port);
    if (!sz || sz.letiltva) return false;
    // address=: csak ezekről a címekről/hálózatokról lehet kapcsolódni
    if (!sz.cimek) return true;
    const n = ipSzam(forrasIp);
    return sz.cimek.split(',').some((c) => {
      const [cim, h] = c.split('/');
      const hossz = h === undefined ? 32 : Number(h);
      const m = hossz === 0 ? 0 : (0xffffffff << (32 - hossz)) >>> 0;
      return ((n & m) >>> 0) === ((ipSzam(cim) & m) >>> 0);
    });
  }
  if (r.gyarto === 'juniper') return !!(r.junosSzolgaltatas && ((port === 23 && r.junosSzolgaltatas.telnet) || (port === 22 && r.junosSzolgaltatas.ssh)));
  const v = r.vty || { transport: 'all', accessClass: '' };
  const proto = port === 23 ? 'telnet' : port === 22 ? 'ssh' : null;
  if (!proto) return false;
  // Ha a feladat valósághű SSH-t kér: RSA-kulcs nélkül a 22-es port zárva van.
  if (proto === 'ssh' && r.sshSzigoru && !(r.biztonsag && r.biztonsag.rsaBit)) return false;
  if (v.transport === 'none' || (v.transport !== 'all' && !v.transport.split(' ').includes(proto))) return false;
  if (v.accessClass) {
    const d = aclDont(r, v.accessClass, { forrasIp, celIp: '0.0.0.0', protokoll: 'tcp', tcp: { forrasPort: 0, celPort: port, jelzok: 'S' } });
    if (!d.engedi) return false;
  }
  return true;
}

/** Egy, a routernek szóló TCP-szegmens: kapcsolódás (SYN → SYN-ACK vagy RST), bontás (FIN → FIN-ACK). */
function routerTcp(h, r, p, cs) {
  const t = cs.tcp;
  const j = t.jelzok || '';
  const valasz = (jelzok) => routerKuld4(h, r, cs.forrasIp, { protokoll: 'tcp', tcp: { forrasPort: t.celPort, celPort: t.forrasPort, jelzok } },
    { forrasIp: cs.celIp });
  if (j.includes('R')) return;
  if (j === 'S') {
    if (routerFigyel(r, t.celPort, cs.forrasIp)) valasz('SA');
    else {
      if (r.gyarto !== 'mikrotik' && r.vty && r.vty.accessClass && (t.celPort === 22 || t.celPort === 23)) {
        h.eldob(r, p, { tipus: 'ipv4', adat: cs }, `${r.hostname}: a VTY-vonalak „access-class ${r.vty.accessClass} in” szabálya nem engedi be `
          + `a(z) ${cs.forrasIp} gépet – a router bontja a kapcsolatot (RST).`);
      }
      valasz('RA');
    }
    return;
  }
  if (j.includes('F')) valasz('FA');
}

// ---------------------------------------------------------------------------
// A router saját pingje és traceroute-ja
// ---------------------------------------------------------------------------

/**
 * Egyetlen echo a routerről.
 *   { fajta: 'valasz', kitol, keses } | { fajta: 'ido-lejart', kitol, keses } | { fajta: 'elerhetetlen', kitol }
 *   | { fajta: 'idotullepes' }
 * @param {string} cel – IPv4 vagy IPv6 cím (szövegesen)
 * @param {{ttl?: number, varakozas?: number, forras?: string}} [b] – forras: a ping forráscíme (ping … source)
 */
export function routerPing(h, r, cel, cb, { ttl, varakozas = ROUTER_PING_VARAKOZAS, forras = null } = {}) {
  const a = allapot(r);
  const v6 = cel.includes(':');
  const celNormal = v6 ? ipv6Normal(cel) : cel;
  if (v6 ? sajat6(r, celNormal, null) : sajat4(r, celNormal)) {
    return h.ora.utemez(1, () => cb({ fajta: 'valasz', kitol: celNormal, keses: 0 }));
  }
  const sorszam = a.sorszam++;
  let kesz = false;
  const vege = (e) => {
    if (kesz) return;
    kesz = true;
    a.varok.delete(sorszam);
    h.ora.lemond(idozito);
    cb(e);
  };
  const idozito = h.ora.utemez(varakozas, () => vege({ fajta: 'idotullepes' }));
  a.varok.set(sorszam, (v) => {
    if (v.tipus === 'echo-valasz') vege({ fajta: 'valasz', kitol: v.kitol, keses: v.keses, ttl: v.ttl });
    else if (v.tipus === 'ido-lejart') vege({ fajta: 'ido-lejart', kitol: v.kitol, keses: v.keses });
    else vege({ fajta: 'elerhetetlen', kitol: v.kitol, keses: v.keses });
  });
  if (v6) {
    routerKuld6(h, r, celNormal, { protokoll: 'icmpv6', icmp: { tipus: 'echo-keres', sorszam } }, { hop: ttl || 64, forras: forras || undefined });
  } else {
    routerKuld4(h, r, celNormal, { protokoll: 'icmp', icmp: { tipus: 'echo-keres', sorszam } }, { ttl: ttl || ROUTER_TTL, forrasIp: forras || undefined });
  }
  return idozito;
}

/** Az ARP- és ND-bejegyzések törlése egy portról (pl. a link leesésekor). */
export function szomszedTorol(r, portNev) {
  for (const t of [r.arpTabla, r.ndTabla]) {
    for (const k of Object.keys(t)) if (t[k].port === portNev && !t[k].statikus) delete t[k];
  }
}

/** Egy IPv4-cím a port hálózatában van-e (pl. a RIP forrásellenőrzéséhez). */
export function portHalozataban(p, ip) {
  if (!p.ip) return false;
  const hl = prefixHossz(p.maszk);
  return halozatSzam(ipSzam(p.ip), hl) === halozatSzam(ipSzam(ip), hl);
}

export { ipv6EgyHalozat };
