/**
 * Csomagszűrés a routeren (gyártófüggetlen mag): hozzáférési listák (ACL), a Cisco zónaalapú
 * tűzfala (Zone-Based Policy Firewall, ZBF) és a MikroTik tűzfala (/ip firewall filter), közös
 * kapcsolatkövetéssel (állapottábla, „connection tracking”).
 *
 * A csomag útja a routeren (mag/router.js hívja):
 *   beérkezik → [Cisco: bejövő ACL] → útkeresés → [Cisco: ZBF, kimenő ACL | MikroTik: forward lánc] → távozik
 *   a routernek szól → [Cisco: bejövő ACL, ZBF a „self” zónával | MikroTik: input lánc]
 *   a router küldi → [Cisco: ZBF (self → zóna) | MikroTik: output lánc]   (a kimenő ACL a router saját csomagjait nem szűri)
 *
 * A csomagok (IPv4) szállítási rétege:
 *   tcp: { forrasPort, celPort, jelzok }  – a jelzők egy szövegben: S (SYN), A (ACK), F (FIN), R (RST), P (PSH)
 *   udp: { port (célport), forrasPort, dns? }
 *   icmp: { tipus: 'echo-keres'|'echo-valasz'|'elerhetetlen'|'ido-lejart', sorszam?, kod?, eredeti? }
 *
 * A kapcsolatkövetés (WeakMap a routerhez): kulcs = protokoll|feladó|forrásport|címzett|célport
 * (ICMP echónál a „port” az azonosító). Minden bejegyzés tudja, kapott-e már választ (valaszJott),
 * mikor jött az első és az utolsó csomag, és (ZBF-nél) melyik zone-pair, melyik osztály hozta létre.
 */

import { ipSzam } from './ip.js';

// ---------------------------------------------------------------------------
// Közös: a csomag protokollja és portjai
// ---------------------------------------------------------------------------

/** A szimulátor saját protokollneveiből a szabályokban használt nevek (a BGP valójában TCP 179). */
export function protokollja(cs) {
  return cs.protokoll === 'bgp' ? 'tcp' : cs.protokoll;
}

/** A csomag forrás- és célportja (TCP/UDP), egyébként null. */
export function portjai(cs) {
  if (cs.protokoll === 'tcp' && cs.tcp) return { forras: cs.tcp.forrasPort, cel: cs.tcp.celPort };
  if (cs.protokoll === 'udp' && cs.udp) return { forras: cs.udp.forrasPort || cs.udp.port, cel: cs.udp.port };
  if (cs.protokoll === 'bgp') return { forras: 179, cel: 179 };
  return null;
}

/** A TCP-jelzők (üres szöveg, ha nem TCP). */
function jelzok(cs) {
  return cs.protokoll === 'tcp' && cs.tcp ? cs.tcp.jelzok || '' : '';
}

/** Az ICMP típusszáma és kódja (a szabályokhoz). */
export const ICMP_TIPUSSZAM = { 'echo-valasz': 0, elerhetetlen: 3, 'echo-keres': 8, 'ido-lejart': 11 };

export function icmpSzam(cs) {
  if (cs.protokoll !== 'icmp' || !cs.icmp) return null;
  return { tipus: ICMP_TIPUSSZAM[cs.icmp.tipus], kod: cs.icmp.kod || 0 };
}

/** Csomagméret (bájt) a számlálókhoz – becslés, a protokoll szerint. */
export function csomagMeret(cs) {
  if (cs.protokoll === 'icmp') return 60;
  if (cs.protokoll === 'tcp') return /S/.test(jelzok(cs)) ? 60 : 52;
  if (cs.protokoll === 'udp') return cs.udp && cs.udp.dns ? 74 : 64;
  return 64;
}

// ---------------------------------------------------------------------------
// Kapcsolatkövetés
// ---------------------------------------------------------------------------

/** Időkorlátok (ms) a gyártó szerint: meddig él egy bejegyzés forgalom nélkül. */
const IDOKORLAT = {
  mikrotik: { tcp: 86400000, tcpZaras: 10000, tcpNyitas: 5000, udp: 10000, udpKetiranyu: 180000, icmp: 10000 },
  cisco: { tcp: 3600000, tcpZaras: 5000, tcpNyitas: 30000, udp: 30000, udpKetiranyu: 30000, icmp: 10000 },
};

const ctBelso = new WeakMap();
function ctTabla(r) {
  let t = ctBelso.get(r);
  if (!t) ctBelso.set(r, (t = { kapcsolatok: new Map(), kovetkezoAzon: 1 }));
  return t;
}

function kulcs(proto, forras, fp, cel, cp) {
  return `${proto}|${forras}|${fp}|${cel}|${cp}`;
}

/** A csomag „ötöse” (a kapcsolat azonosítása). ICMP echónál a port helyén az azonosító áll. */
function otos(cs) {
  const proto = protokollja(cs);
  const pp = portjai(cs);
  if (pp) return { proto, fp: pp.forras, cp: pp.cel };
  if (proto === 'icmp' && cs.icmp && (cs.icmp.tipus === 'echo-keres' || cs.icmp.tipus === 'echo-valasz')) {
    return { proto, fp: cs.icmp.sorszam, cp: cs.icmp.sorszam };
  }
  return { proto, fp: 0, cp: 0 };
}

function most(h) {
  return h && h.ora ? h.ora.ido : 0;
}

/** A lejárt bejegyzések törlése. */
function takarit(r, ido) {
  const t = ctTabla(r);
  for (const [k, e] of t.kapcsolatok) if (e.lejar <= ido) t.kapcsolatok.delete(k);
}

/**
 * A csomaghoz tartozó bejegyzés (mindkét irányban keresve).
 * @returns {{e: Object, irany: 'oda'|'vissza'}|null}
 */
export function ctKeres(r, cs, ido = Infinity) {
  const t = ctTabla(r);
  const o = otos(cs);
  // ICMP echónál a kérés csak „oda”, a válasz csak „vissza” illeszkedhet (egy kívülről jövő kérés nem válasz!).
  const echo = o.proto === 'icmp' && cs.icmp ? cs.icmp.tipus : null;
  const oda = echo !== 'echo-valasz' && t.kapcsolatok.get(kulcs(o.proto, cs.forrasIp, o.fp, cs.celIp, o.cp));
  if (oda && oda.lejar > ido) return { e: oda, irany: 'oda' };
  const vissza = echo !== 'echo-keres' && t.kapcsolatok.get(kulcs(o.proto, cs.celIp, o.cp, cs.forrasIp, o.fp));
  if (vissza && vissza.lejar > ido) return { e: vissza, irany: 'vissza' };
  return null;
}

/** Az ICMP-hibaüzenet melyik kapcsolatra vonatkozik (related). */
function ctRokon(r, cs, ido) {
  if (cs.protokoll !== 'icmp' || !cs.icmp || !cs.icmp.eredeti) return null;
  const er = cs.icmp.eredeti;
  const proto = er.protokoll === 'bgp' ? 'tcp' : er.protokoll || 'icmp';
  const fp = proto === 'icmp' ? er.sorszam : er.forrasPort;
  const cp = proto === 'icmp' ? er.sorszam : er.celPort;
  const t = ctTabla(r);
  const e = t.kapcsolatok.get(kulcs(proto, er.forrasIp, fp, er.celIp, cp)) || t.kapcsolatok.get(kulcs(proto, er.celIp, cp, er.forrasIp, fp));
  return e && e.lejar > ido ? e : null;
}

/**
 * A csomag kapcsolat-állapota a MikroTik (Linux) fogalmai szerint, a bejegyzés módosítása nélkül:
 *   new – új kapcsolat első csomagja (TCP-nél csak a SYN),
 *   established – egy ismert, már választ is kapott kapcsolat csomagja (vagy az első válasz),
 *   related – egy ismert kapcsolathoz tartozó ICMP-hibaüzenet,
 *   invalid – nem illik semmihez (pl. kéretlen ACK, kérés nélküli ping-válasz).
 */
export function ctAllapot(h, r, cs) {
  const ido = most(h);
  const k = ctKeres(r, cs, ido);
  if (k) {
    if (k.irany === 'vissza' || k.e.valaszJott) return 'established';
    return 'new';
  }
  if (ctRokon(r, cs, ido)) return 'related';
  const proto = protokollja(cs);
  if (proto === 'tcp') return jelzok(cs) === 'S' ? 'new' : 'invalid';
  if (proto === 'icmp') return cs.icmp && cs.icmp.tipus === 'echo-keres' ? 'new' : 'invalid';
  return 'new';
}

/**
 * Egy átengedett csomag rögzítése az állapottáblában: új kapcsolatnál bejegyzés, ismertnél frissítés
 * (számlálók, TCP-állapot, időkorlát).
 * @param {{gyarto?: string, zbf?: {zp: string, osztaly: string, szabalyzat: string}, letrehoz?: boolean}} [b]
 *   letrehoz: false – csak frissít (pl. Cisco-n az inspect nélküli forgalom nem kerül a táblába)
 * @returns {Object|null} – a bejegyzés
 */
export function ctRogzit(h, r, cs, { gyarto = r.gyarto === 'mikrotik' ? 'mikrotik' : 'cisco', zbf = null, letrehoz = true } = {}) {
  const ido = most(h);
  takarit(r, ido);
  const t = ctTabla(r);
  const kor = IDOKORLAT[gyarto];
  const meret = csomagMeret(cs);
  let talalat = ctKeres(r, cs, ido);
  if (!talalat) {
    if (!letrehoz) return null;
    const proto = protokollja(cs);
    if (proto === 'tcp' && jelzok(cs) !== 'S') return null; // kéretlen TCP-szegmensből nem lesz kapcsolat
    if (proto === 'icmp' && (!cs.icmp || cs.icmp.tipus !== 'echo-keres')) return null;
    const o = otos(cs);
    const kulcsUj = kulcs(proto, cs.forrasIp, o.fp, cs.celIp, o.cp);
    const e = {
      azon: t.kovetkezoAzon++,
      proto,
      forras: cs.forrasIp,
      forrasPort: o.fp,
      cel: cs.celIp,
      celPort: o.cp,
      valaszJott: false,
      letrehozva: ido,
      utolso: ido,
      lejar: ido + (proto === 'tcp' ? kor.tcpNyitas : proto === 'udp' ? kor.udp : kor.icmp),
      tcpAllapot: proto === 'tcp' ? 'syn-sent' : '',
      finOda: false,
      finVissza: false,
      bajtOda: meret,
      bajtVissza: 0,
      csomagOda: 1,
      csomagVissza: 0,
      zbf,
    };
    t.kapcsolatok.set(kulcsUj, e);
    return e;
  }
  const { e, irany } = talalat;
  e.utolso = ido;
  if (irany === 'oda') {
    e.bajtOda += meret;
    e.csomagOda++;
  } else {
    e.bajtVissza += meret;
    e.csomagVissza++;
    e.valaszJott = true;
  }
  if (e.proto === 'tcp') {
    const j = jelzok(cs);
    if (j.includes('R')) {
      e.tcpAllapot = 'close';
      e.lejar = ido + kor.tcpZaras;
      return e;
    }
    if (j.includes('F')) {
      if (irany === 'oda') e.finOda = true;
      else e.finVissza = true;
      e.tcpAllapot = e.finOda && e.finVissza ? 'time-wait' : 'fin-wait';
      e.lejar = ido + kor.tcpZaras;
      return e;
    }
    if (e.tcpAllapot === 'syn-sent' && irany === 'vissza' && j.includes('S')) e.tcpAllapot = 'syn-received';
    else if (e.tcpAllapot === 'syn-received' && irany === 'oda' && j.includes('A')) e.tcpAllapot = 'established';
    else if (e.tcpAllapot === 'time-wait' || e.tcpAllapot === 'fin-wait') return e;
    e.lejar = ido + (e.tcpAllapot === 'established' ? kor.tcp : kor.tcpNyitas);
  } else if (e.proto === 'udp') {
    e.lejar = ido + (e.valaszJott ? kor.udpKetiranyu : kor.udp);
  } else {
    e.lejar = ido + kor.icmp;
  }
  return e;
}

/** Az élő bejegyzések (a show / print parancsokhoz), létrehozás szerint. */
export function ctLista(h, r) {
  const ido = most(h);
  takarit(r, ido);
  return [...ctTabla(r).kapcsolatok.values()].sort((a, b) => a.azon - b.azon);
}

/** Az állapottábla törlése (pl. clear zone-pair …, vagy a konfiguráció cseréje). */
export function ctTorol(r, szuro = () => true) {
  const t = ctTabla(r);
  for (const [k, e] of t.kapcsolatok) if (szuro(e)) t.kapcsolatok.delete(k);
}

// ---------------------------------------------------------------------------
// Cisco ACL
// ---------------------------------------------------------------------------

/**
 * Egy ACL-sor (ACE):
 *   { sorszam, muvelet: 'permit'|'deny'|'remark', szoveg (remark), proto: null (standard) | 'ip'|'tcp'|'udp'|'icmp'|…,
 *     forras: {cim, wc}, forrasPort: {op, a, b}|null, cel: {cim, wc}|null, celPort|null,
 *     icmp: {tipus, kod?}|null, established, log, talalat }
 * A címek és a wildcardok 32 bites számok (any: cim 0, wc 0xFFFFFFFF; host: wc 0).
 */

function cimIllik(c, ip) {
  if (!c) return true;
  const n = ipSzam(ip);
  return ((n ^ c.cim) & ~c.wc) >>> 0 === 0;
}

function portIllik(f, port) {
  if (!f) return true;
  if (port === null || port === undefined) return false;
  switch (f.op) {
    case 'eq': return port === f.a;
    case 'neq': return port !== f.a;
    case 'lt': return port < f.a;
    case 'gt': return port > f.a;
    case 'range': return port >= f.a && port <= f.b;
    default: return false;
  }
}

/** Az IP-protokollszámok (a „<0-255>” alakú protokollhoz). */
export const PROTO_SZAM = { icmp: 1, igmp: 2, tcp: 6, udp: 17, gre: 47, esp: 50, ahp: 51, eigrp: 88, ospf: 89, pim: 103 };

/** Illeszkedik-e a csomag az ACL-sorra. */
export function aceIllik(ace, cs) {
  if (ace.muvelet === 'remark') return false;
  if (!cimIllik(ace.forras, cs.forrasIp)) return false;
  if (!ace.proto) return true; // standard ACL: csak a feladó számít
  if (!cimIllik(ace.cel, cs.celIp)) return false;
  const proto = protokollja(cs);
  if (ace.proto !== 'ip') {
    const kert = /^\d+$/.test(ace.proto) ? Number(ace.proto) : PROTO_SZAM[ace.proto];
    if (kert !== PROTO_SZAM[proto]) return false;
  }
  if (ace.forrasPort || ace.celPort) {
    const pp = portjai(cs);
    if (!pp) return false;
    if (!portIllik(ace.forrasPort, pp.forras) || !portIllik(ace.celPort, pp.cel)) return false;
  }
  if (ace.established) {
    const j = jelzok(cs);
    if (!j.includes('A') && !j.includes('R')) return false;
  }
  if (ace.icmp) {
    const ic = icmpSzam(cs);
    if (!ic || ic.tipus !== ace.icmp.tipus) return false;
    if (ace.icmp.kod !== undefined && ace.icmp.kod !== null && ic.kod !== ace.icmp.kod) return false;
  }
  return true;
}

/**
 * Egy ACL döntése egy csomagról: az első illeszkedő sor dönt, a végén rejtett tiltás.
 * Nem létező ACL-nél a Cisco router átenged mindent (ezt is így modellezzük).
 * @returns {{engedi: boolean, ace: Object|null, letezik: boolean}}
 */
export function aclDont(r, nev, cs, { szamol = true } = {}) {
  const acl = r.acl && r.acl[nev];
  if (!acl) return { engedi: true, ace: null, letezik: false };
  for (const ace of acl.sorok) {
    if (!aceIllik(ace, cs)) continue;
    if (szamol) ace.talalat = (ace.talalat || 0) + 1;
    return { engedi: ace.muvelet === 'permit', ace, letezik: true };
  }
  return { engedi: false, ace: null, letezik: true };
}

// ---------------------------------------------------------------------------
// Cisco Zone-Based Firewall
// ---------------------------------------------------------------------------

/** A „match protocol” protokolljai: mire illenek. */
export const ZBF_PROTOKOLLOK = {
  tcp: { proto: 'tcp' },
  udp: { proto: 'udp' },
  icmp: { proto: 'icmp' },
  http: { proto: 'tcp', port: 80 },
  https: { proto: 'tcp', port: 443 },
  dns: { proto: ['udp', 'tcp'], port: 53 },
  telnet: { proto: 'tcp', port: 23 },
  ssh: { proto: 'tcp', port: 22 },
  ftp: { proto: 'tcp', port: 21 },
  smtp: { proto: 'tcp', port: 25 },
  pop3: { proto: 'tcp', port: 110 },
  imap: { proto: 'tcp', port: 143 },
  ntp: { proto: 'udp', port: 123 },
  snmp: { proto: 'udp', port: 161 },
  tftp: { proto: 'udp', port: 69 },
  bgp: { proto: 'tcp', port: 179 },
};

function protokollIllik(nev, cs) {
  const d = ZBF_PROTOKOLLOK[nev];
  if (!d) return false;
  const proto = protokollja(cs);
  const protok = Array.isArray(d.proto) ? d.proto : [d.proto];
  if (!protok.includes(proto)) return false;
  if (d.port === undefined) return true;
  const pp = portjai(cs);
  return !!pp && pp.cel === d.port;
}

/** Illeszkedik-e a csomag egy class-map type inspect-re. */
export function osztalyIllik(r, osztaly, cs) {
  const feltetelek = osztaly.feltetelek || [];
  if (!feltetelek.length) return false;
  const egy = (f) => {
    if (f.fajta === 'protocol') return protokollIllik(f.ertek, cs);
    if (f.fajta === 'access-group') return aclDont(r, f.ertek, cs, { szamol: false }).engedi && !!(r.acl && r.acl[f.ertek]);
    if (f.fajta === 'class-map') {
      const o = r.zbf.osztalyok[f.ertek];
      return !!o && osztalyIllik(r, o, cs);
    }
    return false;
  };
  return osztaly.mod === 'match-any' ? feltetelek.some(egy) : feltetelek.every(egy);
}

/** Üres ZBF-beállítás. */
export function ujZbf() {
  return { zonak: {}, osztalyok: {}, szabalyzatok: {}, parok: {} };
}

/** Van-e a routeren bármilyen ZBF-beállítás, ami a forgalmat érinti (zónába sorolt interfész). */
export function zbfAktiv(r, portok) {
  return !!r.zbf && portok.some((p) => p.zona);
}

/**
 * A ZBF döntése egy csomagról.
 * @param {Object|null} beP – a beérkezés portja (null: a router küldi)
 * @param {Object|null} kiP – a távozás portja (null: a routernek szól)
 * @returns {{engedi: boolean, ok?: string, zp?: string, osztaly?: string, muvelet?: string, log?: boolean, inspect?: boolean}}
 */
export function zbfDont(h, r, beP, kiP, cs, { szamol = true } = {}) {
  const zi = beP ? beP.zona || null : 'self';
  const zo = kiP ? kiP.zona || null : 'self';
  if (!r.zbf) return { engedi: true };
  // A self zóna: a router saját forgalma alapból szabad – csak egy kifejezett zone-pair szűri.
  if (zi === 'self' || zo === 'self') {
    const masik = zi === 'self' ? zo : zi;
    if (!masik) return { engedi: true };
    const zp = parKeres(r, zi, zo);
    if (!zp) return { engedi: true };
    return szabalyzatAlapjan(h, r, zp, cs, szamol);
  }
  if (!zi && !zo) return { engedi: true };
  if (!zi || !zo) {
    return { engedi: false, ok: `az egyik interfész (${!zi ? beP.nev : kiP.nev}) nincs zónában, a másik igen – ilyenkor a ZBF nem enged át semmit` };
  }
  if (zi === zo) return { engedi: true };
  // Válasz egy már követett (inspect) kapcsolatra?
  const k = ctKeres(r, cs, most(h));
  if (k && k.e.zbf) return { engedi: true, ismert: true };
  if (protokollja(cs) === 'icmp' && cs.icmp && cs.icmp.eredeti) {
    if (ctRokon(r, cs, most(h))) return { engedi: true, ismert: true };
  }
  const zp = parKeres(r, zi, zo);
  if (!zp) return { engedi: false, ok: `nincs zone-pair a(z) ${zi} → ${zo} irányra (két zóna között alapból semmi nem mehet át)`, nincsPar: true, zi, zo };
  return szabalyzatAlapjan(h, r, zp, cs, szamol);
}

function parKeres(r, zi, zo) {
  return Object.entries(r.zbf.parok).map(([nev, p]) => ({ nev, ...p })).find((p) => p.forras === zi && p.cel === zo) || null;
}

function szabalyzatAlapjan(h, r, zp, cs, szamol = true) {
  const pm = zp.szabalyzat && r.zbf.szabalyzatok[zp.szabalyzat];
  if (!pm) return { engedi: false, ok: `a(z) ${zp.nev} zone-pairhez nincs szabályzat (service-policy) rendelve`, zp: zp.nev };
  for (const c of pm.osztalyok) {
    const o = r.zbf.osztalyok[c.osztaly];
    if (!o || !osztalyIllik(r, o, cs)) continue;
    if (szamol) c.talalat = (c.talalat || 0) + 1;
    return muveletEredmeny(c, zp, c.osztaly);
  }
  const alap = pm.alap || { muvelet: 'drop', log: false };
  if (szamol) alap.talalat = (alap.talalat || 0) + 1;
  return muveletEredmeny(alap, zp, 'class-default');
}

function muveletEredmeny(c, zp, osztaly) {
  // Művelet nélküli osztály (a policy-map-ben nincs inspect/pass/drop): a csomagot eldobja.
  const muvelet = c.muvelet || 'drop';
  const alap = { zp: zp.nev, szabalyzat: zp.szabalyzat, osztaly, muvelet, log: !!c.log };
  if (muvelet === 'inspect') return { ...alap, engedi: true, inspect: true };
  if (muvelet === 'pass') return { ...alap, engedi: true };
  return { ...alap, engedi: false, ok: `a(z) ${zp.nev} zone-pair ${zp.szabalyzat} szabályzatában a(z) ${osztaly} osztály: drop` };
}

// ---------------------------------------------------------------------------
// MikroTik: /ip firewall filter
// ---------------------------------------------------------------------------

/** A beépített interfészlisták. */
export const BEEPITETT_LISTAK = ['all', 'none', 'dynamic', 'static'];

/** Egy interfész tagja-e egy listának (a beépítettek: all = mind, none = egyik sem). */
export function listaTag(r, lista, interfesz) {
  if (!interfesz) return false;
  if (lista === 'all' || lista === 'static') return true;
  if (lista === 'none' || lista === 'dynamic') return false;
  const l = (r.ifListak || []).find((x) => x.nev === lista);
  if (!l) return false;
  return (r.ifListaTagok || []).some((t) => t.lista === lista && t.interfesz === interfesz && !t.letiltva);
}

function negalt(f, illik) {
  return f.neg ? !illik : illik;
}

function cimTartomanyIllik(f, ip) {
  if (!ip) return false;
  const n = ipSzam(ip);
  if (f.ig !== undefined) return n >= f.tol && n <= f.ig;
  const m = f.hossz === 0 ? 0 : (0xffffffff << (32 - f.hossz)) >>> 0;
  return ((n & m) >>> 0) === ((f.cim & m) >>> 0);
}

function cimListaIllik(r, lista, ip) {
  if (!ip) return false;
  const n = ipSzam(ip);
  return (r.cimListak || []).some((c) => {
    if (c.lista !== lista || c.letiltva) return false;
    const m = c.hossz === 0 ? 0 : (0xffffffff << (32 - c.hossz)) >>> 0;
    return ((n & m) >>> 0) === ((ipSzam(c.cim) & m) >>> 0);
  });
}

/** Egy port-feltétel: [{tol, ig}] + neg. */
function portListaIllik(f, port) {
  if (port === null || port === undefined) return false;
  return negalt(f, f.tartomanyok.some((t) => port >= t.tol && port <= t.ig));
}

/** Illeszkedik-e a csomag egy szabályra. ctx: { cs, be, ki, allapot } */
export function mtSzabalyIllik(r, sz, ctx) {
  const { cs } = ctx;
  const proto = protokollja(cs);
  if (sz.protokoll && negalt(sz.protokoll, proto !== sz.protokoll.ertek)) return false;
  if (sz.srcCim && !negalt(sz.srcCim, cimTartomanyIllik(sz.srcCim, cs.forrasIp))) return false;
  if (sz.dstCim && !negalt(sz.dstCim, cimTartomanyIllik(sz.dstCim, cs.celIp))) return false;
  if (sz.srcLista && !negalt(sz.srcLista, cimListaIllik(r, sz.srcLista.ertek, cs.forrasIp))) return false;
  if (sz.dstLista && !negalt(sz.dstLista, cimListaIllik(r, sz.dstLista.ertek, cs.celIp))) return false;
  if (sz.srcPort || sz.dstPort) {
    const pp = portjai(cs);
    if (!pp) return false;
    if (sz.srcPort && !portListaIllik(sz.srcPort, pp.forras)) return false;
    if (sz.dstPort && !portListaIllik(sz.dstPort, pp.cel)) return false;
  }
  if (sz.beIf && !negalt(sz.beIf, ctx.be === sz.beIf.ertek)) return false;
  if (sz.kiIf && !negalt(sz.kiIf, ctx.ki === sz.kiIf.ertek)) return false;
  if (sz.beIfLista && !negalt(sz.beIfLista, listaTag(r, sz.beIfLista.ertek, ctx.be))) return false;
  if (sz.kiIfLista && !negalt(sz.kiIfLista, listaTag(r, sz.kiIfLista.ertek, ctx.ki))) return false;
  if (sz.allapot && !negalt(sz.allapot, sz.allapot.ertekek.includes(ctx.allapot))) return false;
  if (sz.natAllapot && !negalt(sz.natAllapot, sz.natAllapot.ertekek.some((x) => (cs.natJelzo || []).includes(x)))) return false;
  if (sz.icmpOpciok) {
    const ic = icmpSzam(cs);
    if (!ic || ic.tipus !== sz.icmpOpciok.tipus) return false;
    if (sz.icmpOpciok.kod !== null && sz.icmpOpciok.kod !== undefined && ic.kod !== sz.icmpOpciok.kod) return false;
  }
  return true;
}

/**
 * Egy lánc lefuttatása. Az eredmény: { dontes: 'accept'|'drop'|'reject'|null, szabaly, utvonal }
 * (null: a lánc végére ért, nem döntött). A jump egy saját láncba visz; a return (vagy a saját lánc
 * vége) visszatér a hívó láncba, a jump utáni szabályra.
 */
export function mtLancFut(h, r, lanc, ctx, melyseg = 0) {
  if (melyseg > 16) return { dontes: 'drop', szabaly: null };
  const szabalyok = (r.mtSzurok || []).filter((s) => s.lanc === lanc && !s.letiltva);
  for (const sz of szabalyok) {
    if (!mtSzabalyIllik(r, sz, ctx)) continue;
    if (!ctx.szaraz) {
      sz.bajt = (sz.bajt || 0) + csomagMeret(ctx.cs);
      sz.csomag = (sz.csomag || 0) + 1;
      if (sz.naplo || sz.muvelet === 'log') mtNaplo(h, r, sz, ctx);
    }
    switch (sz.muvelet) {
      case 'accept':
      case 'drop':
      case 'reject':
        return { dontes: sz.muvelet, szabaly: sz };
      case 'jump': {
        const al = mtLancFut(h, r, sz.ugrasCel, ctx, melyseg + 1);
        if (al.dontes) return al;
        continue;
      }
      case 'return':
        return { dontes: null, szabaly: sz };
      default: // passthrough, log: csak számol / naplóz, megy tovább
        continue;
    }
  }
  return { dontes: null, szabaly: null };
}

/** Naplóbejegyzés egy illeszkedő szabályról (a /log print-hez és a konzolra). */
function mtNaplo(h, r, sz, ctx) {
  const { cs } = ctx;
  const pp = portjai(cs);
  const proto = protokollja(cs).toUpperCase();
  let reszlet;
  if (pp) reszlet = `proto ${proto}${cs.tcp ? ` (${tcpJelzoNevek(cs.tcp.jelzok)})` : ''}, ${cs.forrasIp}:${pp.forras}->${cs.celIp}:${pp.cel}`;
  else if (cs.protokoll === 'icmp') {
    const ic = icmpSzam(cs);
    reszlet = `proto ICMP (type ${ic.tipus}, code ${ic.kod}), ${cs.forrasIp}->${cs.celIp}`;
  } else reszlet = `proto ${proto}, ${cs.forrasIp}->${cs.celIp}`;
  const elo = sz.naploElotag ? `${sz.naploElotag} ` : '';
  const uzenet = `${elo}${sz.lanc}: in:${ctx.be || '(unknown 0)'} out:${ctx.ki || '(unknown 0)'}, connection-state:${ctx.allapot} ${reszlet}, len ${csomagMeret(cs)}`;
  if (!r.mtNaplo) r.mtNaplo = [];
  r.mtNaplo.push({ ido: most(h), temak: 'firewall,info', uzenet });
  if (r.mtNaplo.length > 200) r.mtNaplo.shift();
}

/** A TCP-jelzők a RouterOS-napló írásmódjában: SYN, ACK … */
function tcpJelzoNevek(j) {
  const n = { S: 'SYN', A: 'ACK', F: 'FIN', R: 'RST', P: 'PSH' };
  return [...(j || '')].map((c) => n[c]).filter(Boolean).join(',');
}

/** A RouterOS reject-with értékei → ICMP-kód (vagy TCP RST). */
export const ELUTASITAS = {
  'icmp-network-unreachable': 0,
  'icmp-host-unreachable': 1,
  'icmp-protocol-unreachable': 2,
  'icmp-port-unreachable': 3,
  'icmp-net-prohibited': 9,
  'icmp-host-prohibited': 10,
  'icmp-admin-prohibited': 13,
  'tcp-reset': 'rst',
};

/**
 * A MikroTik szűrő döntése (a beépített láncok végén: accept).
 * @param {'input'|'forward'|'output'} lanc
 * @returns {{engedi: boolean, ok?: string, icmpKod?: number, rst?: boolean, allapot: string}}
 */
export function mtSzur(h, r, lanc, cs, be, ki, { szaraz = false } = {}) {
  const allapot = szaraz ? 'new' : ctAllapot(h, r, cs);
  const ctx = { cs, be: be || null, ki: ki || null, allapot, szaraz };
  const e = mtLancFut(h, r, lanc, ctx);
  if (!e.dontes || e.dontes === 'accept') {
    if (!szaraz) ctRogzit(h, r, cs, { gyarto: 'mikrotik' });
    return { engedi: true, allapot, szabaly: e.szabaly };
  }
  const leiras = e.szabaly && e.szabaly.komment ? `„${e.szabaly.komment}”` : `a(z) ${e.szabaly ? e.szabaly.lanc : lanc} lánc egyik szabálya`;
  if (e.dontes === 'drop') return { engedi: false, ok: `${leiras}: drop (csendben eldobja)`, allapot, szabaly: e.szabaly };
  const mit = e.szabaly.elutasitas || 'icmp-network-unreachable';
  const kod = ELUTASITAS[mit];
  if (kod === 'rst' && protokollja(cs) === 'tcp') return { engedi: false, ok: `${leiras}: reject (tcp-reset)`, rst: true, allapot, szabaly: e.szabaly };
  return { engedi: false, ok: `${leiras}: reject (${mit})`, icmpKod: kod === 'rst' ? 0 : kod, allapot, szabaly: e.szabaly };
}
