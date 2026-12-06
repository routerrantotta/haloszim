/**
 * Az IOS ACL-sorának (ACE) nyelvtana: értelmezés, ? súgó, Tab, és visszaírás szöveggé.
 *
 *   standard:  permit|deny  any | host A.B.C.D | A.B.C.D [wildcard]   [log]
 *   extended:  permit|deny  <protokoll>  <feladó> [forrásport]  <címzett> [célport]  [ICMP-típus]  [established] [log | log-input]
 *     protokoll: ip, tcp, udp, icmp, ospf, eigrp, gre, esp, ahp, igmp, pim vagy <0-255>
 *     feladó / címzett: any | host A.B.C.D | A.B.C.D W.W.W.W
 *     port (csak tcp/udp): eq|neq|lt|gt <port> | range <port> <port>  – a port szám vagy kulcsszó (www, domain …)
 *
 * A „permit/deny” szót a parancs maga tartalmazza (parancsok/acl.js), ide a sor maradéka jön.
 * A súgószövegek saját megfogalmazások.
 */

import { paramTipusHozzaad } from '../../cli/ertelmezo.js';
import { ipSzam, ipSzoveg } from '../../mag/ip.js';

/** A port-kulcsszavak (a show és a running-config is így írja ki őket). */
export const TCP_PORTOK = {
  bgp: 179, chargen: 19, daytime: 13, discard: 9, domain: 53, echo: 7, finger: 79, ftp: 21, 'ftp-data': 20, ident: 113,
  nntp: 119, pop2: 109, pop3: 110, smtp: 25, telnet: 23, www: 80,
};
export const UDP_PORTOK = {
  biff: 512, bootpc: 68, bootps: 67, discard: 9, domain: 53, echo: 7, isakmp: 500, 'netbios-ns': 137, ntp: 123, rip: 520,
  snmp: 161, snmptrap: 162, syslog: 514, tftp: 69, time: 37,
};
const PORT_SUGO = {
  bgp: 'BGP (179)', domain: 'DNS (53)', ftp: 'FTP-vezérlés (21)', 'ftp-data': 'FTP-adat (20)', pop3: 'POP3 (110)', smtp: 'SMTP (25)',
  telnet: 'Telnet (23)', www: 'Web, HTTP (80)', bootpc: 'DHCP-kliens (68)', bootps: 'DHCP-szerver (67)', ntp: 'NTP (123)', rip: 'RIP (520)',
  snmp: 'SNMP (161)', snmptrap: 'SNMP-értesítés (162)', syslog: 'Syslog (514)', tftp: 'TFTP (69)',
};

/** ICMP-kulcsszavak: típus (és kód). */
export const ICMP_NEVEK = {
  'administratively-prohibited': { tipus: 3, kod: 13 },
  echo: { tipus: 8 },
  'echo-reply': { tipus: 0 },
  'host-unreachable': { tipus: 3, kod: 1 },
  'net-unreachable': { tipus: 3, kod: 0 },
  'packet-too-big': { tipus: 3, kod: 4 },
  'parameter-problem': { tipus: 12 },
  'port-unreachable': { tipus: 3, kod: 3 },
  redirect: { tipus: 5 },
  'source-quench': { tipus: 4 },
  'time-exceeded': { tipus: 11 },
  'timestamp-reply': { tipus: 14 },
  'timestamp-request': { tipus: 13 },
  traceroute: { tipus: 30 },
  'ttl-exceeded': { tipus: 11, kod: 0 },
  unreachable: { tipus: 3 },
};
const ICMP_SUGO = {
  echo: 'Ping-kérés (8-as típus)',
  'echo-reply': 'Ping-válasz (0-s típus)',
  unreachable: '„Nem elérhető” üzenetek (3-as típus)',
  'time-exceeded': 'Lejárt a TTL (11-es típus) – erre épül a traceroute',
  'administratively-prohibited': 'Tiltás miatti „nem elérhető” (3/13)',
  'packet-too-big': '„Túl nagy csomag” (3/4) – az MTU-felderítéshez kell',
};

const PROTOKOLLOK = {
  ip: 'Bármilyen IP-forgalom', tcp: 'TCP (kapcsolatalapú: web, SSH …)', udp: 'UDP (DNS, DHCP …)', icmp: 'ICMP (ping, hibaüzenetek)',
  ospf: 'OSPF', eigrp: 'EIGRP', gre: 'GRE-alagút', esp: 'IPsec ESP', ahp: 'IPsec AH', igmp: 'IGMP', pim: 'PIM',
};

const CIM_ALT = (ki) => [
  { nev: 'A.B.C.D', sugo: `${ki} címe (utána a wildcard maszk)` },
  { nev: 'any', sugo: `Bármilyen ${ki}` },
  { nev: 'host', sugo: `Egyetlen gép mint ${ki}` },
];
const PORT_OP = [
  { nev: 'eq', sugo: 'Ezzel a porttal egyező' },
  { nev: 'gt', sugo: 'Ennél nagyobb portok' },
  { nev: 'lt', sugo: 'Ennél kisebb portok' },
  { nev: 'neq', sugo: 'Ettől különböző portok' },
  { nev: 'range', sugo: 'Porttartomány (két szám között)' },
];

class Vege {
  constructor(vart, cr) {
    this.vart = vart;
    this.cr = cr;
  }
}
class Hiba {
  constructor(index, hiba = 'ervenytelen') {
    this.index = index;
    this.hiba = hiba;
  }
}

/** Kulcsszó egyértelmű előtaggal (mint a parancsoknál). */
function kulcsIllik(szo, lehetsegesek) {
  const k = szo.toLowerCase();
  if (lehetsegesek.includes(k)) return k;
  const e = lehetsegesek.filter((l) => l.startsWith(k));
  if (e.length === 1) return e[0];
  if (e.length > 1) return { ketertelmu: true };
  return null;
}

function wcSzam(s) {
  return ipSzam(s);
}

/**
 * Az ACE értelmezése a szavakból.
 * @param {string[]} szavak
 * @param {boolean} standard
 * @returns {{ok: true, ace: Object}|{ok: false, hiba: string, index: number}|{ok: false, vege: true, vart: Object[], cr: boolean}}
 */
export function aceElemez(szavak, standard) {
  let i = 0;
  const van = () => i < szavak.length;
  const kov = () => szavak[i];
  const ace = { proto: null, forras: null, forrasPort: null, cel: null, celPort: null, icmp: null, established: false, log: false };
  /** Az első választható rész, ahol a szavak elfogytak: ide még ezek jöhetnének (a ? súgóhoz). */
  let vegeVart = null;
  const vegen = (vart) => {
    if (!vegeVart) vegeVart = vart;
  };

  const kulcs = (lista, vart, cr = false) => {
    if (!van()) throw new Vege(vart, cr);
    const k = kulcsIllik(kov(), lista);
    if (k && k.ketertelmu) throw new Hiba(i, 'ketertelmu');
    return k;
  };

  const cim = (ki, wcOpcionalis) => {
    const vart = CIM_ALT(ki);
    if (!van()) throw new Vege(vart, false);
    const k = kulcsIllik(kov(), ['any', 'host']);
    if (k && k.ketertelmu) throw new Hiba(i, 'ketertelmu');
    if (k === 'any') {
      i++;
      return { cim: 0, wc: 0xffffffff };
    }
    if (k === 'host') {
      i++;
      if (!van()) throw new Vege([{ nev: 'A.B.C.D', sugo: `A(z) ${ki} gép címe` }], false);
      const n = ipSzam(kov());
      if (n === null) throw new Hiba(i);
      i++;
      return { cim: n, wc: 0 };
    }
    const n = ipSzam(kov());
    if (n === null) throw new Hiba(i);
    i++;
    if (!van()) {
      if (wcOpcionalis) {
        vegen([{ nev: 'A.B.C.D', sugo: 'Wildcard maszk (0 = egyezzen, 1 = bármi)' }, { nev: 'log', sugo: 'Naplózás az illeszkedő csomagokról' }]);
        return { cim: n, wc: 0 };
      }
      throw new Vege([{ nev: 'A.B.C.D', sugo: `A(z) ${ki} wildcard maszkja (pl. 0.0.0.255)` }], false);
    }
    const w = wcSzam(kov());
    if (w === null) {
      if (wcOpcionalis) return { cim: n, wc: 0 };
      throw new Hiba(i);
    }
    i++;
    // Ahol a wildcard 1-es, ott a cím bitjét az IOS elhagyja (192.168.10.77 0.0.0.255 → 192.168.10.0).
    return { cim: (n & ~w) >>> 0, wc: w >>> 0 };
  };

  const portSzam = (proto) => {
    const nevek = proto === 'tcp' ? TCP_PORTOK : UDP_PORTOK;
    const vart = [{ nev: '<0-65535>', sugo: 'Portszám' }, ...Object.keys(nevek).filter((n) => PORT_SUGO[n]).map((n) => ({ nev: n, sugo: PORT_SUGO[n] }))];
    if (!van()) throw new Vege(vart, false);
    const s = kov();
    if (/^\d+$/.test(s)) {
      const n = Number(s);
      if (n > 65535) throw new Hiba(i);
      i++;
      return n;
    }
    const k = kulcsIllik(s, Object.keys(nevek));
    if (!k || k.ketertelmu) throw new Hiba(i, k ? 'ketertelmu' : 'ervenytelen');
    i++;
    return nevek[k];
  };

  const port = (proto, utana, cr) => {
    if (!van()) {
      if (!cr) throw new Vege([...PORT_OP, ...utana], false);
      vegen([...PORT_OP, ...utana]);
      return null;
    }
    const k = kulcsIllik(kov(), ['eq', 'neq', 'lt', 'gt', 'range']);
    if (!k) return null;
    if (k.ketertelmu) throw new Hiba(i, 'ketertelmu');
    i++;
    const a = portSzam(proto);
    if (k === 'range') {
      const b = portSzam(proto);
      return { op: 'range', a, b };
    }
    return { op: k, a };
  };

  try {
    if (standard) {
      ace.forras = cim('feladó', true);
    } else {
      // protokoll
      if (!van()) throw new Vege([{ nev: '<0-255>', sugo: 'IP-protokoll száma' }, ...Object.entries(PROTOKOLLOK).map(([n, s]) => ({ nev: n, sugo: s }))], false);
      const s = kov();
      if (/^\d+$/.test(s)) {
        if (Number(s) > 255) throw new Hiba(i);
        const nev = Object.entries({ icmp: 1, tcp: 6, udp: 17, gre: 47, esp: 50, ahp: 51, eigrp: 88, ospf: 89 }).find(([, v]) => v === Number(s));
        ace.proto = nev ? nev[0] : s;
      } else {
        const k = kulcsIllik(s, Object.keys(PROTOKOLLOK));
        if (!k) throw new Hiba(i);
        if (k.ketertelmu) throw new Hiba(i, 'ketertelmu');
        ace.proto = k;
      }
      i++;
      const portos = ace.proto === 'tcp' || ace.proto === 'udp';
      ace.forras = cim('feladó', false);
      if (portos) ace.forrasPort = port(ace.proto, CIM_ALT('címzett'), false);
      ace.cel = cim('címzett', false);
      const opciok = () => {
        const o = [{ nev: 'log', sugo: 'Naplózás az illeszkedő csomagokról' }, { nev: 'log-input', sugo: 'Naplózás a bejövő interfésszel együtt' }];
        if (ace.proto === 'tcp') o.unshift({ nev: 'established', sugo: 'Csak a folyó kapcsolat csomagjai (ACK vagy RST jelzővel)' });
        return o;
      };
      if (portos) ace.celPort = port(ace.proto, opciok(), true);
      if (ace.proto === 'icmp' && van()) {
        const t = kov();
        if (/^\d+$/.test(t)) {
          if (Number(t) > 255) throw new Hiba(i);
          ace.icmp = { tipus: Number(t) };
          i++;
          if (van() && /^\d+$/.test(kov())) {
            if (Number(kov()) > 255) throw new Hiba(i);
            ace.icmp.kod = Number(kov());
            i++;
          }
        } else {
          const k = kulcsIllik(t, Object.keys(ICMP_NEVEK));
          if (k && k.ketertelmu) throw new Hiba(i, 'ketertelmu');
          if (k) {
            ace.icmp = { ...ICMP_NEVEK[k], nev: k };
            i++;
          }
        }
      } else if (ace.proto === 'icmp' && !van()) {
        vegen([{ nev: '<0-255>', sugo: 'ICMP-típus száma' }, ...Object.keys(ICMP_SUGO).map((n) => ({ nev: n, sugo: ICMP_SUGO[n] })), ...opciok()]);
      } else if (!van()) {
        vegen(opciok());
      }
      // opciók
      while (van()) {
        const lista = ace.proto === 'tcp' ? ['established', 'log', 'log-input'] : ['log', 'log-input'];
        const k = kulcsIllik(kov(), lista);
        if (!k) throw new Hiba(i);
        if (k.ketertelmu) throw new Hiba(i, 'ketertelmu');
        if (k === 'established') ace.established = true;
        else ace.log = k;
        i++;
      }
      return { ok: true, ace, vegeVart: vegeVart || opciok().filter((o) => !(o.nev === 'established' && ace.established) && !(ace.log && o.nev.startsWith('log'))) };
    }
    while (van()) {
      const k = kulcsIllik(kov(), ['log']);
      if (!k) throw new Hiba(i);
      ace.log = 'log';
      i++;
    }
    return { ok: true, ace, vegeVart: vegeVart || (ace.log ? [] : [{ nev: 'log', sugo: 'Naplózás az illeszkedő csomagokról' }]) };
  } catch (e) {
    if (e instanceof Vege) return { ok: false, vege: true, vart: e.vart, cr: e.cr };
    if (e instanceof Hiba) return { ok: false, hiba: e.hiba, index: e.index };
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Visszaírás szöveggé (show access-lists, running-config)
// ---------------------------------------------------------------------------

function cimIr(c, stilus) {
  if (c.wc === 0xffffffff) return 'any';
  if (c.wc === 0) return stilus === 'show-std' ? ipSzoveg(c.cim) : `host ${ipSzoveg(c.cim)}`;
  if (stilus === 'show-std') return `${ipSzoveg(c.cim)}, wildcard bits ${ipSzoveg(c.wc)}`;
  return `${ipSzoveg(c.cim)} ${ipSzoveg(c.wc)}`;
}

function portNev(proto, n) {
  const nevek = proto === 'tcp' ? TCP_PORTOK : UDP_PORTOK;
  const k = Object.keys(nevek).find((x) => nevek[x] === n);
  return k || String(n);
}

function portIr(proto, p) {
  if (!p) return '';
  if (p.op === 'range') return ` range ${portNev(proto, p.a)} ${portNev(proto, p.b)}`;
  return ` ${p.op} ${portNev(proto, p.a)}`;
}

function icmpIr(ic) {
  if (!ic) return '';
  if (ic.nev) return ` ${ic.nev}`;
  const nev = Object.keys(ICMP_NEVEK).find((n) => ICMP_NEVEK[n].tipus === ic.tipus && ICMP_NEVEK[n].kod === ic.kod
    && (ic.kod !== undefined || ICMP_NEVEK[n].kod === undefined));
  if (nev) return ` ${nev}`;
  return ` ${ic.tipus}${ic.kod !== undefined ? ` ${ic.kod}` : ''}`;
}

/**
 * Egy ACE szövegként (a permit/deny-jal együtt).
 * @param {'show'|'config'} hol – a show access-lists a standard sort másképp írja („, wildcard bits”)
 */
export function aceSzoveg(ace, standard, hol = 'config') {
  if (ace.muvelet === 'remark') return `remark ${ace.szoveg}`;
  // A standard ACL-ben a „deny” után három szóköz áll (a permit-tel egy oszlopba igazítva).
  const muvelet = standard && ace.muvelet === 'deny' ? 'deny  ' : ace.muvelet;
  // A standard sorban egyetlen gép címe a „host” szó nélkül áll (show és running-config is).
  if (standard) return `${muvelet} ${ace.forras.wc === 0 ? ipSzoveg(ace.forras.cim) : cimIr(ace.forras, hol === 'show' ? 'show-std' : 'config')}${ace.log ? ' log' : ''}`;
  let s = `${ace.muvelet} ${ace.proto} ${cimIr(ace.forras)}${portIr(ace.proto, ace.forrasPort)} ${cimIr(ace.cel)}${portIr(ace.proto, ace.celPort)}`;
  s += icmpIr(ace.icmp);
  if (ace.established) s += ' established';
  if (ace.log) s += ` ${ace.log === true ? 'log' : ace.log}`;
  return s;
}

/** Két ACE ugyanazt jelenti-e (a „no permit …” törléshez). */
export function aceAzonos(a, b) {
  return aceSzoveg(a, !a.proto) === aceSzoveg(b, !b.proto) && a.muvelet === b.muvelet;
}

// ---------------------------------------------------------------------------
// Paramétertípusok az értelmezőhöz: 'acl-std', 'acl-ext' (a sor maradéka)
// ---------------------------------------------------------------------------

function tipus(standard) {
  return {
    maradekot: true,
    nev: () => (standard ? 'A.B.C.D' : '<0-255>'),
    illeszt(e, tokenek, i) {
      const szavak = tokenek.slice(i).map((t) => t.szoveg);
      const r = aceElemez(szavak, standard);
      if (r.ok) return { ok: true, ertek: r.ace, kovetkezo: tokenek.length };
      if (r.vege) return { ok: false, hiba: 'hianyos', oszlop: tokenek[tokenek.length - 1].kezdet };
      const t = tokenek[i + r.index];
      return { ok: false, hiba: r.hiba === 'ketertelmu' ? 'ketertelmu' : 'ervenytelen', oszlop: t ? t.kezdet : tokenek[tokenek.length - 1].kezdet };
    },
    sugoElemek: () => (standard ? CIM_ALT('feladó') : [{ nev: '<0-255>', sugo: 'IP-protokoll száma' }, ...Object.entries(PROTOKOLLOK).map(([n, s]) => ({ nev: n, sugo: s }))]),
    reszleges: (e, r) => (standard ? ['A.B.C.D', 'any', 'host'] : Object.keys(PROTOKOLLOK)).filter((x) => x.startsWith(r.toLowerCase())),
    kiegeszit: () => null,
    maradekSugo(e, tokenek, reszleges) {
      const szavak = tokenek.map((t) => t.szoveg);
      const r = aceElemez(szavak, standard);
      let vart;
      let cr;
      if (r.ok) {
        vart = r.vegeVart;
        cr = true;
      } else if (r.vege) {
        ({ vart, cr } = r);
      } else {
        return { ok: false, hiba: r.hiba, oszlop: tokenek[r.index] ? tokenek[r.index].kezdet : 0, tokenIndex: r.index };
      }
      if (reszleges === '') return { ok: true, fajta: 'lista', elemek: vart, cr, gyoker: false };
      const kis = reszleges.toLowerCase();
      const szavakOk = vart.filter((v) => (/^[a-z]/.test(v.nev) ? v.nev.startsWith(kis) : /^[\d.]+$/.test(reszleges))).map((v) => v.nev);
      if (!szavakOk.length) return { ok: false, hiba: 'ismeretlen', tokenIndex: tokenek.length };
      return { ok: true, fajta: 'szavak', szavak: szavakOk };
    },
    maradekKiegeszit(e, tokenek, reszleges) {
      const r = aceElemez(tokenek.map((t) => t.szoveg), standard);
      const vart = r.ok ? r.vegeVart : r.vege ? r.vart : [];
      const kis = reszleges.toLowerCase();
      const j = vart.filter((v) => /^[a-z]/.test(v.nev) && v.nev.startsWith(kis));
      return j.length === 1 ? `${j[0].nev} ` : null;
    },
  };
}

paramTipusHozzaad('acl-std', tipus(true));
paramTipusHozzaad('acl-ext', tipus(false));
