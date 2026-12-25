/**
 * Végpont (PC) működése: ARP, IPv4, IPv6 (szomszédfelderítéssel), ICMP (ping, tracert).
 *
 *   - ARP: a gép szórással (broadcast) kérdezi meg, kié egy IP-cím; a gazdája válaszol.
 *     A válaszokat az ARP-gyorstár (pc.arpTabla) megjegyzi.
 *   - IPv6-ban ugyanezt a szomszédfelderítés (ND) végzi: „Neighbor Solicitation” egy csoportcímre,
 *     „Neighbor Advertisement” a válasz (pc.ndTabla).
 *   - Kinek küld? Ha a cél a saját hálózatában van, közvetlenül neki; ha nem, az
 *     alapértelmezett átjárónak. Ha nincs átjáró, a csomag el sem indul.
 *   - ping: ICMP echo request → echo reply. Útközben a routerek hibaüzenetet küldhetnek vissza:
 *     „Time exceeded” (lejárt a TTL – a tracert ebből dolgozik), „Destination net unreachable”.
 *   - TCP-kapcsolódás (telnet <cím> <port>): háromutas kézfogás (SYN → SYN-ACK → ACK); ha a túloldalon
 *     senki nem figyel a porton, RST jön vissza. A kapcsolat egy ideig nyitva marad, aztán a gép bontja (FIN).
 *   - DNS-kérdés (nslookup): UDP 53; a szerver (pc.szolgaltatasok: { proto: 'udp', port: 53, rekordok }) válaszol.
 *   - Szolgáltatások (szerver): pc.szolgaltatasok = [{ proto: 'tcp'|'udp', port, nev, rekordok? }] – ezeken a portokon
 *     a gép válaszol; a zárt TCP-portra RST, a zárt UDP-portra ICMP „port unreachable” megy vissza.
 *
 * A várakozó kérések (függő ARP/ND, ping) egy belső táblában vannak, nem a modellben.
 */

import { SZORAS, ujKeretAzon } from './ethernet.js';
import { egyHalozat } from './ip.js';
import { dhcpKliensFogad } from './dhcp.js';
import { elfogasSor } from './tukrozes.js';
import {
  ipv6Elemez, ipv6Normal, ipv6Szoveg, ipv6EgyHalozat, linkLocalE, eui64LinkLocal, solicitedNode, ipv6CsoportMac,
} from './ipv6.js';

/** Ennyi ideig vár ARP-válaszra (ms). */
export const ARP_VARAKOZAS = 3000;
/** Ennyi ideig vár a ping válaszára (ms; a PC-k alapértéke 4 s). */
export const PING_VARAKOZAS = 4000;
/** A PC által küldött csomagok TTL-je (és IPv6-ban a hop limit). */
export const ALAP_TTL = 128;
/** Ennyi ideig vár a gép a TCP-kapcsolódás válaszára (ms; a valódi gép több SYN-t küld, kb. 21 s-ig próbálkozik). */
export const TCP_VARAKOZAS = 10000;
/** Ennyi ideig marad nyitva egy létrejött telnet-kapcsolat, mielőtt a gép bontja (ms). */
export const TCP_NYITVA = 60000;
/** Ennyi ideig vár egy DNS-válaszra (ms; az nslookup alapértéke 2 s). */
export const DNS_VARAKOZAS = 2000;
/** Az ideiglenes (kliens oldali) portok kezdete. */
export const ELSO_KLIENS_PORT = 49152;

/** @type {WeakMap<Object, {arpVarok: Map, ndVarok: Map, pingVarok: Map, kovetkezoSorszam: number}>} */
const belso = new WeakMap();
function allapot(pc) {
  let a = belso.get(pc);
  if (!a) {
    belso.set(pc, (a = {
      arpVarok: new Map(), ndVarok: new Map(), pingVarok: new Map(), kovetkezoSorszam: 1,
      tcpVarok: new Map(), udpVarok: new Map(), kovetkezoPort: ELSO_KLIENS_PORT, dnsAzon: 1,
    }));
  }
  return a;
}

function nic(pc) {
  return pc.portok[0];
}

function kuld(h, pc, keret) {
  h.kuld(pc, nic(pc), { azon: ujKeretAzon(), forrasMac: pc.mac, ...keret });
}

/** [Szimulátor] „Idegen eszköz”: a PC hálózati kártyája más MAC-címmel jelentkezik (mac = null: vissza a gyárira). */
export function pcMacCsere(pc, mac) {
  if (!pc.gyariMac) pc.gyariMac = pc.mac;
  pc.mac = mac || pc.gyariMac;
  pc.portok[0].mac = pc.mac;
}

/** [Szimulátor] MAC flooding: sok keret, mindegyik más kitalált forrás-MAC-címmel (szórás, 100 ms-onként egy). */
export function pcMacArasztas(h, pc, db, kesz) {
  let i = 0;
  const egy = () => {
    if (i >= db) return kesz && kesz();
    i += 1;
    pc.arasztasSzaml = (pc.arasztasSzaml || 0) + 1;
    const mac = `0666${String(pc.arasztasSzaml).padStart(8, '0')}`;
    kuld(h, pc, { forrasMac: mac, celMac: SZORAS, tipus: 'arp', adat: { muvelet: 'keres', kuldoMac: mac, kuldoIp: '0.0.0.0', celMac: '000000000000', celIp: '0.0.0.0' } });
    return h.ora.utemez(100, egy);
  };
  egy();
}

/** Van-e használható IP-beállítás. */
export function vanIp(pc) {
  return !!pc.ip && !!pc.maszk;
}

/** Van-e IPv6-cím. */
export function vanIpv6(pc) {
  return !!pc.ipv6;
}

/** A PC link-local címe (a MAC-címből, EUI-64), egységes szöveges alakban. */
export function pcLinkLocal(pc) {
  return ipv6Szoveg(eui64LinkLocal(pc.mac));
}

/**
 * Kinek kell elküldeni egy csomagot a célhoz (következő ugrás)?
 * @returns {string|null} – IP-cím, vagy null, ha nincs út (nincs átjáró)
 */
export function kovetkezoUgras(pc, celIp) {
  if (celIp.includes(':')) return kovetkezoUgras6(pc, celIp);
  if (egyHalozat(pc.ip, celIp, pc.maszk)) return celIp;
  if (pc.atjaro && egyHalozat(pc.ip, pc.atjaro, pc.maszk)) return pc.atjaro;
  return null;
}

function kovetkezoUgras6(pc, cel) {
  const c = ipv6Elemez(cel);
  if (linkLocalE(c)) return cel;
  if (pc.ipv6 && ipv6EgyHalozat(ipv6Elemez(pc.ipv6), c, pc.ipv6Hossz || 64)) return cel;
  return pc.ipv6Atjaro || null;
}

/** A PC saját IPv6-címe-e. */
function sajat6(pc, cim) {
  return cim === pc.ipv6 || cim === pcLinkLocal(pc);
}

// ---------------------------------------------------------------------------
// ARP és ND
// ---------------------------------------------------------------------------

/**
 * Egy IP-címhez tartozó MAC kiderítése (ARP-gyorstárból vagy ARP-kérdéssel).
 * @param {(mac: string|null) => void} cb – null, ha nem jött válasz
 */
export function arpFelold(h, pc, ip, cb) {
  if (ip.includes(':')) return ndFelold(h, pc, ip, cb);
  const b = pc.arpTabla[ip];
  if (b) return cb(b.mac);
  const a = allapot(pc);
  const var_ = a.arpVarok.get(ip);
  if (var_) {
    var_.cbk.push(cb);
    return;
  }
  const uj = { cbk: [cb], idozito: null };
  a.arpVarok.set(ip, uj);
  uj.idozito = h.ora.utemez(ARP_VARAKOZAS, () => {
    a.arpVarok.delete(ip);
    for (const f of uj.cbk) f(null);
  });
  kuld(h, pc, {
    celMac: SZORAS,
    tipus: 'arp',
    adat: { muvelet: 'keres', kuldoMac: pc.mac, kuldoIp: pc.ip, celMac: '000000000000', celIp: ip },
  });
}

function ndFelold(h, pc, cim, cb) {
  const b = pc.ndTabla[cim];
  if (b) return cb(b.mac);
  const a = allapot(pc);
  const var_ = a.ndVarok.get(cim);
  if (var_) {
    var_.cbk.push(cb);
    return;
  }
  const uj = { cbk: [cb], idozito: null };
  a.ndVarok.set(cim, uj);
  uj.idozito = h.ora.utemez(ARP_VARAKOZAS, () => {
    a.ndVarok.delete(cim);
    for (const f of uj.cbk) f(null);
  });
  const sn = solicitedNode(ipv6Elemez(cim));
  kuld(h, pc, {
    celMac: ipv6CsoportMac(sn),
    tipus: 'ipv6',
    adat: { forras: pcLinkLocal(pc), cel: ipv6Szoveg(sn), hop: 255, protokoll: 'icmpv6', icmp: { tipus: 'ns', cel: cim }, keses: 0 },
  });
}

/** Az ARP-gyorstár bővítése; a rá várakozók megkapják a választ. */
function arpTanul(h, pc, ip, mac) {
  if (!(pc.arpTabla[ip] && pc.arpTabla[ip].statikus)) pc.arpTabla[ip] = { mac, ido: h.ora.ido };
  const a = allapot(pc);
  const var_ = a.arpVarok.get(ip);
  if (var_) {
    a.arpVarok.delete(ip);
    h.ora.lemond(var_.idozito);
    for (const f of var_.cbk) f(mac);
  }
}

function ndTanul(h, pc, cim, mac) {
  pc.ndTabla[cim] = { mac, ido: h.ora.ido };
  const a = allapot(pc);
  const var_ = a.ndVarok.get(cim);
  if (var_) {
    a.ndVarok.delete(cim);
    h.ora.lemond(var_.idozito);
    for (const f of var_.cbk) f(mac);
  }
}

// ---------------------------------------------------------------------------
// Küldés
// ---------------------------------------------------------------------------

/** IP-csomag (v4 vagy v6) küldése a következő ugrás MAC-címének kiderítése után. */
function ipKuld(h, pc, celIp, adat, hibaCb) {
  const v6 = celIp.includes(':');
  const ugras = kovetkezoUgras(pc, celIp);
  if (!ugras) return hibaCb && hibaCb('nincs-ut');
  arpFelold(h, pc, ugras, (mac) => {
    if (!mac) return hibaCb && hibaCb('arp');
    if (v6) {
      const forras = linkLocalE(ipv6Elemez(celIp)) ? pcLinkLocal(pc) : pc.ipv6;
      kuld(h, pc, { celMac: mac, tipus: 'ipv6', adat: { forras, cel: celIp, hop: ALAP_TTL, keses: 0, ...adat } });
    } else {
      kuld(h, pc, { celMac: mac, tipus: 'ipv4', adat: { forrasIp: pc.ip, celIp, ttl: ALAP_TTL, keses: 0, ...adat } });
    }
  });
}

/**
 * [Szimulátor] Forgalomgenerátor: `db` darab, egyenként `meret` bájtos UDP-csomag a célnak (db = 0: folyamatosan).
 * @returns {void}
 */
export function pcForgalom(h, pc, { cim, port, db = 20, meret = 1400, koz = 200 }, kesz) {
  const forrasPort = kliensPort(pc);
  let i = 0;
  const egy = () => {
    if (db && i >= db) return kesz && kesz();
    i += 1;
    if (vanIp(pc) && nic(pc).fent) ipKuld(h, pc, cim, { protokoll: 'udp', udp: { port, forrasPort, meret } });
    return h.ora.utemez(koz, egy);
  };
  egy();
}

/**
 * Egyetlen ping (echo request), és a végeredménye:
 *   { fajta: 'valasz', ttl, keses }      – megjött a válasz (keses: oda-vissza idő ms-ban)
 *   { fajta: 'ttl-lejart', kitol, keses } – egy router visszaszólt: lejárt a TTL (tracert)
 *   { fajta: 'halozat-elerhetetlen', kitol } – egy router visszaszólt: nincs útvonala a célhoz
 *   { fajta: 'idotullepes' }   – nem jött válasz időben (Request timed out)
 *   { fajta: 'elerhetetlen' }  – nem jött ARP-/ND-válasz (Destination host unreachable)
 *   { fajta: 'hiba' }          – el sem tudta küldeni (nincs IP, nincs link, nincs átjáró)
 * @param {import('./halozat.js').Halozat} h
 * @param {Object} pc
 * @param {string} celIp – IPv4 vagy IPv6 cím
 * @param {(eredmeny: Object) => void} cb
 * @param {{ttl?: number}} [b]
 */
export function egyPing(h, pc, celIp, cb, { ttl = ALAP_TTL } = {}) {
  const v6 = celIp.includes(':');
  const cel = v6 ? ipv6Normal(celIp) : celIp;
  if (!nic(pc).fent) return cb({ fajta: 'hiba' });
  if (v6) {
    if (!cel) return cb({ fajta: 'hiba' });
    if (sajat6(pc, cel)) return cb({ fajta: 'valasz', ttl: ALAP_TTL, keses: 0 });
    if (!vanIpv6(pc) && !linkLocalE(ipv6Elemez(cel))) return cb({ fajta: 'hiba' });
  } else {
    if (!vanIp(pc)) return cb({ fajta: 'hiba' });
    if (cel === pc.ip) return cb({ fajta: 'valasz', ttl: ALAP_TTL, keses: 0 });
  }
  const a = allapot(pc);
  const sorszam = a.kovetkezoSorszam++;
  let kesz = false;
  const vege = (e) => {
    if (kesz) return;
    kesz = true;
    a.pingVarok.delete(sorszam);
    cb(e);
  };
  const ugras = kovetkezoUgras(pc, cel);
  if (!ugras) return vege({ fajta: 'hiba' });
  arpFelold(h, pc, ugras, (mac) => {
    if (!mac) return vege({ fajta: 'elerhetetlen' });
    const idozito = h.ora.utemez(PING_VARAKOZAS, () => vege({ fajta: 'idotullepes' }));
    a.pingVarok.set(sorszam, (v) => {
      h.ora.lemond(idozito);
      vege(v);
    });
    if (v6) {
      const forras = linkLocalE(ipv6Elemez(cel)) ? pcLinkLocal(pc) : pc.ipv6;
      kuld(h, pc, {
        celMac: mac,
        tipus: 'ipv6',
        adat: { forras, cel, hop: ttl, protokoll: 'icmpv6', icmp: { tipus: 'echo-keres', sorszam }, keses: 0 },
      });
    } else {
      kuld(h, pc, {
        celMac: mac,
        tipus: 'ipv4',
        adat: { forrasIp: pc.ip, celIp: cel, ttl, protokoll: 'icmp', icmp: { tipus: 'echo-keres', sorszam }, keses: 0 },
      });
    }
  });
}

/**
 * Szórásos próba: a PC egy „ARP-próbát” küld szórással (feladó IP-je 0.0.0.0, ezért
 * senki nem válaszol rá, és senki ARP-gyorstárát sem módosítja). Akik megkapják, azok
 * a PC-vel egy szórási tartományban (egy VLAN-ban) vannak.
 * @param {(kik: Object[]) => void} cb – az eszközök, amelyekhez eljutott
 */
export function szorasProba(h, pc, cb) {
  const azon = ujKeretAzon();
  const kik = [];
  const leiratkozas = h.figyel((e) => {
    if (e.tipus === 'fogadva' && e.keret.azon === azon && !kik.includes(e.eszkoz)) kik.push(e.eszkoz);
  });
  h.kuld(pc, nic(pc), {
    azon,
    forrasMac: pc.mac,
    celMac: SZORAS,
    tipus: 'arp',
    adat: { muvelet: 'keres', kuldoMac: pc.mac, kuldoIp: '0.0.0.0', celMac: '000000000000', celIp: pc.ip || '0.0.0.0' },
  });
  // Elég idő, hogy a keret a legtávolabbi gépig is elérjen.
  h.ora.utemez(h.kesleltetes * 12 + 50, () => {
    leiratkozas();
    cb(kik);
  });
}

// ---------------------------------------------------------------------------
// Fogadás
// ---------------------------------------------------------------------------

/** Egy ping-válasz vagy ICMP-hibaüzenet átadása a várakozó pingnek. */
function pingnek(pc, icmp, kitol, ttl, keses) {
  const a = allapot(pc);
  if (icmp.tipus === 'echo-valasz') {
    const v = a.pingVarok.get(icmp.sorszam);
    if (v) v({ fajta: 'valasz', ttl, kitol, keses });
    return;
  }
  const v = icmp.eredeti && a.pingVarok.get(icmp.eredeti.sorszam);
  if (!v) return;
  if (icmp.tipus === 'ido-lejart') v({ fajta: 'ttl-lejart', kitol, keses });
  else if (icmp.tipus === 'elerhetetlen') v({ fajta: 'halozat-elerhetetlen', kitol, keses, kod: icmp.kod || 0 });
}

// ---------------------------------------------------------------------------
// TCP és UDP (telnet, nslookup; a szerver szolgáltatásai)
// ---------------------------------------------------------------------------

/** Figyel-e a gép ezen a porton (a szolgáltatás leírása vagy undefined). */
export function szolgaltatas(pc, proto, port) {
  return (pc.szolgaltatasok || []).find((s) => s.proto === proto && s.port === port);
}

function tcpKuld(h, pc, celIp, forrasPort, celPort, jelzok, keses = 0) {
  ipKuld(h, pc, celIp, { protokoll: 'tcp', tcp: { forrasPort, celPort, jelzok }, keses });
}

/** Egy beérkező TCP-szegmens: a kliens kapcsolatai (válasz a SYN-re) vagy a szerver szolgáltatásai. */
function tcpFogad(h, pc, ip) {
  const t = ip.tcp;
  const j = t.jelzok || '';
  const a = allapot(pc);
  const v = a.tcpVarok.get(t.celPort);
  if (v) {
    v({ fajta: 'tcp', jelzok: j, kitol: ip.forrasIp, port: t.forrasPort, keses: ip.keses || 0 });
    return;
  }
  if (j.includes('R')) return;
  if (j === 'S') {
    tcpKuld(h, pc, ip.forrasIp, t.celPort, t.forrasPort, szolgaltatas(pc, 'tcp', t.celPort) ? 'SA' : 'RA', ip.keses || 0);
    return;
  }
  if (j.includes('F')) tcpKuld(h, pc, ip.forrasIp, t.celPort, t.forrasPort, szolgaltatas(pc, 'tcp', t.celPort) ? 'FA' : 'R');
}

/** Egy beérkező UDP-datagram: válasz a kliens kérdésére, vagy a szerver DNS-szolgáltatása. */
function udpFogad(h, pc, ip) {
  const u = ip.udp;
  const a = allapot(pc);
  const v = a.udpVarok.get(u.port);
  if (v) {
    v({ fajta: 'udp', adat: u, kitol: ip.forrasIp, keses: ip.keses || 0 });
    return;
  }
  const sz = szolgaltatas(pc, 'udp', u.port);
  if (sz && u.netflow) {
    if (u.netflow.megjott) return;
    u.netflow.megjott = true;
    // A gyűjtő csak az általa ismert exportverziót érti.
    if (sz.verziok && !sz.verziok.includes(u.netflow.verzio)) {
      pc.netflowHibas = { verzio: u.netflow.verzio, gep: u.netflow.gep };
    } else {
      pc.netflow = pc.netflow || {};
      for (const f of u.netflow.folyamok) {
        pc.netflow[[u.netflow.gep, f.be, f.forras, f.cel, f.proto, f.fport, f.cport].join('|')] = { ...f, gep: u.netflow.gep, verzio: u.netflow.verzio };
      }
    }
    h.esemeny({ tipus: 'allapot' });
    return;
  }
  if (sz && u.syslog) {
    if (!u.syslog.megjott) {
      u.syslog.megjott = true;
      pc.syslogNaplo = [...(pc.syslogNaplo || []), { kuldo: ip.forrasIp, gep: u.syslog.gep, szint: u.syslog.szint, szoveg: u.syslog.szoveg }].slice(-200);
      h.esemeny({ tipus: 'allapot' });
    }
    return;
  }
  if (sz && u.snmptrap) {
    if (!u.snmptrap.megjott) {
      u.snmptrap.megjott = true;
      const t = u.snmptrap;
      pc.trapek = [...(pc.trapek || []), { kuldo: ip.forrasIp, gep: t.gep, verzio: t.verzio, nev: t.nev, fajta: t.fajta, port: t.port }].slice(-100);
      h.esemeny({ tipus: 'allapot' });
    }
    return;
  }
  if (sz && u.ntp && u.ntp.mod === 'keres') {
    const jelszo = u.ntp.kulcsAzon ? (sz.kulcsok || {})[u.ntp.kulcsAzon] : undefined;
    const alairt = jelszo !== undefined && jelszo === u.ntp.jelszo;
    ipKuld(h, pc, ip.forrasIp, {
      protokoll: 'udp',
      udp: { port: u.forrasPort, forrasPort: u.port, ntp: { mod: 'valasz', stratum: sz.stratum || 2, kulcsAzon: alairt ? u.ntp.kulcsAzon : null, jelszo: alairt ? jelszo : null } },
    });
    return;
  }
  if (!sz) {
    // Zárt UDP-port: ICMP „port unreachable” a feladónak.
    const eredeti = { forrasIp: ip.forrasIp, celIp: ip.celIp, protokoll: 'udp', forrasPort: u.forrasPort, celPort: u.port };
    ipKuld(h, pc, ip.forrasIp, { protokoll: 'icmp', icmp: { tipus: 'elerhetetlen', kod: 3, eredeti } });
    return;
  }
  if (u.dns && u.dns.kerdes) {
    const nev = u.dns.kerdes.toLowerCase().replace(/\.$/, '');
    const rek = sz.rekordok || {};
    const cim = Object.prototype.hasOwnProperty.call(rek, nev) ? rek[nev] : null;
    ipKuld(h, pc, ip.forrasIp, {
      protokoll: 'udp', udp: { port: u.forrasPort, forrasPort: u.port, dns: { azon: u.dns.azon, nev: u.dns.kerdes, cim } }, keses: ip.keses || 0,
    });
  }
}

/** SNMP-kérés a gépről (snmpget / snmpwalk): 1 s-onként, háromszor próbálja. cb(válasz | null). */
export function snmpKerdez(h, pc, cim, keres, cb) {
  if (!nic(pc).fent || !vanIp(pc)) return cb(null);
  const port = kliensPort(pc);
  const a = allapot(pc);
  let probak = 0;
  let idozito = null;
  const vege = (v) => {
    a.udpVarok.delete(port);
    if (idozito) h.ora.lemond(idozito);
    cb(v);
  };
  a.udpVarok.set(port, (e) => {
    if (e.fajta === 'udp' && e.adat.snmpValasz) vege(e.adat.snmpValasz);
  });
  const kuld1 = () => {
    if (probak >= 3) return vege(null);
    probak++;
    idozito = h.ora.utemez(1000, kuld1);
    ipKuld(h, pc, cim, { protokoll: 'udp', udp: { port: 161, forrasPort: port, snmp: keres } });
  };
  kuld1();
}

/** Egy szabad kliensport. */
function kliensPort(pc) {
  const a = allapot(pc);
  const p = a.kovetkezoPort;
  a.kovetkezoPort = p >= 65000 ? ELSO_KLIENS_PORT : p + 1;
  return p;
}

/**
 * TCP-kapcsolódás (telnet <cím> <port>). Az eredmény:
 *   { fajta: 'kapcsolodott', keses }              – megjött a SYN-ACK (a gép visszaküldte az ACK-t; a kapcsolat él)
 *   { fajta: 'elutasitva', kitol }                – RST jött: a porton senki nem figyel (vagy egy tűzfal így tiltja)
 *   { fajta: 'elerhetetlen', kitol, kod, tipus }  – ICMP-hibaüzenet jött (pl. egy router ACL-je tiltja: kód 13)
 *   { fajta: 'idotullepes' }                      – nem jött semmi (pl. egy tűzfal csendben eldobta)
 *   { fajta: 'hiba' } | { fajta: 'arp' }          – el sem indult (nincs IP, nincs átjáró) / nem jött ARP-válasz
 * A létrejött kapcsolatot a gép nyitvaTart ms múlva bontja (FIN), hogy a tűzfalak állapottáblájában látni lehessen.
 */
export function tcpKapcsolodik(h, pc, celIp, port, cb, { varakozas = TCP_VARAKOZAS, nyitvaTart = TCP_NYITVA } = {}) {
  if (!nic(pc).fent || !vanIp(pc)) return cb({ fajta: 'hiba' });
  if (!kovetkezoUgras(pc, celIp)) return cb({ fajta: 'hiba' });
  const a = allapot(pc);
  const sajat = kliensPort(pc);
  let kesz = false;
  let idozito = null;
  const vege = (e) => {
    if (kesz) return;
    kesz = true;
    h.ora.lemond(idozito);
    if (e.fajta !== 'kapcsolodott') a.tcpVarok.delete(sajat);
    cb(e);
  };
  a.tcpVarok.set(sajat, (v) => {
    if (kesz) {
      // A nyitott kapcsolat bontása közben: a szerver FIN-jére ACK, és a kapcsolat törlése.
      if (v.fajta === 'tcp' && v.jelzok.includes('F')) {
        tcpKuld(h, pc, celIp, sajat, port, 'A');
        a.tcpVarok.delete(sajat);
      } else if (v.fajta === 'tcp' && v.jelzok.includes('R')) a.tcpVarok.delete(sajat);
      return;
    }
    if (v.fajta === 'icmp') return vege({ fajta: 'elerhetetlen', kitol: v.kitol, kod: v.kod, tipus: v.tipus });
    // Nem attól jött a válasz, akit megszólítottunk (pl. hairpin NAT nélkül a szerver közvetlenül felel):
    // a gép nem ismeri fel a kapcsolatot, és bontja (RST).
    if (v.kitol !== celIp) {
      if (!v.jelzok.includes('R')) tcpKuld(h, pc, v.kitol, sajat, v.port, 'R');
      return;
    }
    if (v.jelzok.includes('R')) return vege({ fajta: 'elutasitva', kitol: v.kitol });
    if (v.jelzok.includes('S') && v.jelzok.includes('A')) {
      tcpKuld(h, pc, celIp, sajat, port, 'A');
      vege({ fajta: 'kapcsolodott', keses: v.keses });
      h.ora.utemez(nyitvaTart, () => {
        if (a.tcpVarok.has(sajat)) tcpKuld(h, pc, celIp, sajat, port, 'FA');
        // ha a szerver nem válaszol, egy idő után a gép elfelejti a kapcsolatot
        h.ora.utemez(5000, () => a.tcpVarok.delete(sajat));
      });
    }
  });
  arpFelold(h, pc, kovetkezoUgras(pc, celIp), (mac) => {
    if (!mac) return vege({ fajta: 'arp' });
    idozito = h.ora.utemez(varakozas, () => vege({ fajta: 'idotullepes' }));
    tcpKuld(h, pc, celIp, sajat, port, 'S');
    // SYN-ismétlés (mint a valódi gépen: 3 s, majd újabb 3 s múlva), ha addig nem jött válasz – pl. az első
    // SYN elveszett, mert egy router még ARP-ozott.
    for (const t of [3000, 6000]) {
      if (t < varakozas) h.ora.utemez(t, () => { if (!kesz) tcpKuld(h, pc, celIp, sajat, port, 'S'); });
    }
  });
}

/**
 * DNS-kérdés (A rekord) egy szervertől, UDP 53-on. Az eredmény:
 *   { fajta: 'valasz', cim }          – a név címe
 *   { fajta: 'nincs', nev }           – a szerver válaszolt, de nem ismeri a nevet (Non-existent domain)
 *   { fajta: 'elerhetetlen', kitol, kod } – ICMP-hibaüzenet jött (zárt port, tiltás)
 *   { fajta: 'idotullepes' } | { fajta: 'hiba' } | { fajta: 'arp' }
 */
export function dnsKerdez(h, pc, szerver, nev, cb, { varakozas = DNS_VARAKOZAS } = {}) {
  if (!nic(pc).fent || !vanIp(pc) || !kovetkezoUgras(pc, szerver)) return cb({ fajta: 'hiba' });
  const a = allapot(pc);
  const sajat = kliensPort(pc);
  const azon = a.dnsAzon++;
  let kesz = false;
  let idozito = null;
  const vege = (e) => {
    if (kesz) return;
    kesz = true;
    h.ora.lemond(idozito);
    a.udpVarok.delete(sajat);
    cb(e);
  };
  a.udpVarok.set(sajat, (v) => {
    if (v.fajta === 'icmp') return vege({ fajta: 'elerhetetlen', kitol: v.kitol, kod: v.kod });
    const d = v.adat && v.adat.dns;
    if (!d || d.azon !== azon) return;
    vege(d.cim ? { fajta: 'valasz', cim: d.cim, kitol: v.kitol } : { fajta: 'nincs', nev, kitol: v.kitol });
  });
  arpFelold(h, pc, kovetkezoUgras(pc, szerver), (mac) => {
    if (!mac) return vege({ fajta: 'arp' });
    idozito = h.ora.utemez(varakozas, () => vege({ fajta: 'idotullepes' }));
    ipKuld(h, pc, szerver, { protokoll: 'udp', udp: { port: 53, forrasPort: sajat, dns: { azon, kerdes: nev } } });
  });
}

/** Egy keret megérkezett a PC hálózati kártyájára. */
export function vegpontFogad(h, pc, port, keret) {
  // Megfigyelő gép: minden beérkező keretet eltesz (mint a Wireshark), a tükrözött másolatokkal nem foglalkozik tovább.
  if (pc.elfogo) {
    pc.elfogott = [...(pc.elfogott || []), elfogasSor(keret, h.ora.ido)].slice(-200);
    h.esemeny({ tipus: 'allapot' });
  }
  if (keret.tukor) return;
  if (keret.vlan !== undefined) return h.eldob(pc, port, keret, 'A PC nem ismeri a 802.1Q-címkés keretet.');
  const csoport = keret.celMac.startsWith('3333');
  if (keret.celMac !== pc.mac && keret.celMac !== SZORAS && !csoport) return; // nem neki szól: a kártya eldobja

  if (keret.tipus === 'ipv6') return ipv6Fogad(h, pc, port, keret);
  if (csoport) return;
  h.esemeny({ tipus: 'fogadva', eszkoz: pc, port, keret });

  if (keret.tipus === 'arp') {
    const arp = keret.adat;
    if (!vanIp(pc) || arp.kuldoIp === '0.0.0.0') return;
    // Gratuitous ARP: a feladó a saját címét hirdeti. Csak a meglévő bejegyzést frissítjük, újat nem tanulunk, nem válaszolunk.
    if (arp.kuldoIp === arp.celIp) {
      const b = pc.arpTabla[arp.kuldoIp];
      if (b && !b.statikus) {
        b.mac = arp.kuldoMac;
        b.ido = h.ora.ido;
      }
      return;
    }
    if (arp.celIp !== pc.ip) return;
    arpTanul(h, pc, arp.kuldoIp, arp.kuldoMac);
    if (arp.muvelet === 'keres') {
      kuld(h, pc, {
        celMac: arp.kuldoMac,
        tipus: 'arp',
        adat: { muvelet: 'valasz', kuldoMac: pc.mac, kuldoIp: pc.ip, celMac: arp.kuldoMac, celIp: arp.kuldoIp },
      });
    }
    return;
  }

  // [Szimulátor] hamis DHCP-szerver (támadó gép).
  if (keret.tipus === 'ipv4' && pc.hamisDhcp && keret.adat.protokoll === 'udp' && keret.adat.udp.dhcp && vanIp(pc)) return hamisDhcpValasz(h, pc, keret.adat.udp.dhcp);

  if (keret.tipus === 'ipv4') {
    const ip = keret.adat;
    if (ip.protokoll === 'udp' && ip.udp.dhcp) {
      if (ip.udp.port === 68) dhcpKliensFogad(h, pc, port, ip.udp.dhcp);
      return;
    }
    if (!vanIp(pc) || ip.celIp !== pc.ip) return;
    if (ip.protokoll === 'icmp' && ip.icmp.tipus === 'echo-keres') {
      ipKuld(h, pc, ip.forrasIp, { protokoll: 'icmp', icmp: { tipus: 'echo-valasz', sorszam: ip.icmp.sorszam }, keses: ip.keses || 0 });
    } else if (ip.protokoll === 'icmp' && ip.icmp.eredeti && (ip.icmp.eredeti.protokoll === 'tcp' || ip.icmp.eredeti.protokoll === 'udp')) {
      const a = allapot(pc);
      const varok = ip.icmp.eredeti.protokoll === 'tcp' ? a.tcpVarok : a.udpVarok;
      const v = varok.get(ip.icmp.eredeti.forrasPort);
      if (v) v({ fajta: 'icmp', tipus: ip.icmp.tipus, kod: ip.icmp.kod || 0, kitol: ip.forrasIp });
    } else if (ip.protokoll === 'icmp') {
      pingnek(pc, ip.icmp, ip.forrasIp, ip.ttl, ip.keses || 0);
    } else if (ip.protokoll === 'tcp') {
      tcpFogad(h, pc, ip);
    } else if (ip.protokoll === 'udp') {
      udpFogad(h, pc, ip);
    }
  }
}

function ipv6Fogad(h, pc, port, keret) {
  const cs = keret.adat;
  if (cs.protokoll === 'icmpv6' && cs.icmp.tipus === 'ns') {
    if (!sajat6(pc, cs.icmp.cel)) return;
    h.esemeny({ tipus: 'fogadva', eszkoz: pc, port, keret });
    ndTanul(h, pc, cs.forras, keret.forrasMac);
    kuld(h, pc, {
      celMac: keret.forrasMac,
      tipus: 'ipv6',
      adat: { forras: cs.icmp.cel, cel: cs.forras, hop: 255, protokoll: 'icmpv6', icmp: { tipus: 'na', cel: cs.icmp.cel }, keses: 0 },
    });
    return;
  }
  if (!sajat6(pc, cs.cel)) return; // csoportcímek (pl. RIPng) – a PC nem foglalkozik velük
  h.esemeny({ tipus: 'fogadva', eszkoz: pc, port, keret });
  if (cs.protokoll !== 'icmpv6') return;
  if (cs.icmp.tipus === 'na') {
    ndTanul(h, pc, cs.icmp.cel, cs.icmp.mac || keret.forrasMac);
    return;
  }
  if (cs.icmp.tipus === 'echo-keres') {
    ipKuld(h, pc, cs.forras, { protokoll: 'icmpv6', icmp: { tipus: 'echo-valasz', sorszam: cs.icmp.sorszam }, keses: cs.keses || 0 });
    return;
  }
  pingnek(pc, cs.icmp, cs.forras, cs.hop, cs.keses || 0);
}

/**
 * Gratuitous ARP: a gép szórással bejelenti a saját IP–MAC párját (a feladó és a cél IP-je ugyanaz).
 * Akinek már van bejegyzése erről a címről, az frissíti; új bejegyzést senki nem tanul belőle.
 * Az IP-cím mentésekor a Windows is küld ilyet (ARP announcement).
 */
export function gratuitousArp(h, pc) {
  if (!vanIp(pc) || !nic(pc).fent) return;
  kuld(h, pc, {
    celMac: SZORAS,
    tipus: 'arp',
    adat: { muvelet: 'keres', kuldoMac: pc.mac, kuldoIp: pc.ip, celMac: '000000000000', celIp: pc.ip },
  });
}

/** Statikus ARP-bejegyzés a gépen (arp -s). */
export function arpStatikus(pc, ip, mac) {
  pc.arpTabla[ip] = { mac, ido: 0, statikus: true };
}

/**
 * A PC IP-beállításának módosítása (közben az ARP- és ND-gyorstár ürül).
 * IPv6: ipv6 (cím), ipv6Hossz (előtaghossz, alapból 64), ipv6Atjaro (általában a router link-local címe).
 */
export function ipBeallit(pc, { ip, maszk, atjaro, ipv6, ipv6Hossz, ipv6Atjaro, dns }) {
  if (ip !== undefined) pc.ip = ip;
  if (dns !== undefined) pc.dns = dns;
  if (maszk !== undefined) pc.maszk = maszk;
  if (atjaro !== undefined) pc.atjaro = atjaro;
  if (ipv6 !== undefined) pc.ipv6 = ipv6 ? ipv6Normal(ipv6) || '' : '';
  if (ipv6Hossz !== undefined) pc.ipv6Hossz = ipv6Hossz;
  if (ipv6Atjaro !== undefined) pc.ipv6Atjaro = ipv6Atjaro ? ipv6Normal(ipv6Atjaro) || '' : '';
  pc.arpTabla = {};
  pc.ndTabla = {};
}

// ---------------------------------------------------------------------------
// [Szimulátor] támadások (v0.29): hamis DHCP-szerver, ARP-hamisítás, árasztás
// ---------------------------------------------------------------------------

/** A hamis szerver a saját hálózatából ad címet, átjárónak és DNS-nek önmagát adja meg. */
function hamisDhcpValasz(h, pc, m) {
  if (m.tipus !== 'discover' && !(m.tipus === 'request' && m.serverId === pc.ip)) return;
  const alap = pc.ip.split('.').slice(0, 3).join('.');
  const yiaddr = m.keresett || `${alap}.${200 + (parseInt(m.mac.slice(-2), 16) % 50)}`;
  const valasz = {
    tipus: m.tipus === 'discover' ? 'offer' : 'ack', xid: m.xid, mac: m.mac, giaddr: '', serverId: pc.ip, yiaddr,
    opciok: { maszk: pc.maszk, atjaro: pc.ip, dns: [pc.ip], domain: '', berlet: 86400 },
  };
  kuld(h, pc, {
    celMac: m.mac,
    tipus: 'ipv4',
    adat: { forrasIp: pc.ip, celIp: yiaddr, ttl: 128, keses: 0, protokoll: 'udp', udp: { port: 68, forrasPort: 67, dhcp: valasz } },
  });
}

/** Hamis ARP-válaszok az áldozatnak: „a hamisított IP az én MAC-címemen van”. cb(sikerult) */
export function pcArpHamisit(h, pc, aldozatIp, hamisIp, cb) {
  arpFelold(h, pc, aldozatIp, (mac) => {
    if (!mac) return cb(false);
    let i = 0;
    const egy = () => {
      if (i++ >= 3) return cb(true);
      kuld(h, pc, { celMac: mac, tipus: 'arp', adat: { muvelet: 'valasz', kuldoMac: pc.mac, kuldoIp: hamisIp, celMac: mac, celIp: aldozatIp } });
      return h.ora.utemez(200, egy);
    };
    return egy();
  });
}

/** db keret, 20 ms-onként egy (ARP- vagy DHCP-árasztás). */
function arasztas(h, db, egyKeret, kesz) {
  let i = 0;
  const egy = () => {
    if (i++ >= db) return kesz();
    egyKeret(i);
    return h.ora.utemez(20, egy);
  };
  egy();
}

export function pcArpArasztas(h, pc, db, kesz) {
  arasztas(h, db, () => kuld(h, pc, {
    celMac: SZORAS, tipus: 'arp', adat: { muvelet: 'keres', kuldoMac: pc.mac, kuldoIp: pc.ip || '0.0.0.0', celMac: '000000000000', celIp: pc.atjaro || '0.0.0.0' },
  }), kesz);
}

/** DHCP starvation: sok Discover, mind más kitalált MAC-címmel. */
export function pcDhcpArasztas(h, pc, db, kesz) {
  arasztas(h, db, (i) => {
    const mac = `0666d0${String(i).padStart(6, '0')}`;
    kuld(h, pc, {
      forrasMac: mac, celMac: SZORAS, tipus: 'ipv4',
      adat: { forrasIp: '0.0.0.0', celIp: '255.255.255.255', ttl: 255, keses: 0, protokoll: 'udp',
        udp: { port: 67, forrasPort: 68, dhcp: { tipus: 'discover', xid: 9000 + i, mac, giaddr: '', nev: 'x' } } },
    });
  }, kesz);
}
