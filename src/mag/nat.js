/**
 * Címfordítás (NAT / PAT) a routeren – közös mag a Cisco „ip nat …” és a MikroTik „/ip firewall nat” alá.
 *
 * A csomag útja (mag/router.js hívja):
 *   beérkezik → [Cisco: bejövő ACL] → natElott (a CÉLCÍM fordítása) → útkeresés → tűzfal
 *   → natUtan (a FORRÁSCÍM fordítása) → [Cisco: kimenő ACL] → távozik
 * Ebből következik (mint a valódi eszközökön): a Cisco bejövő ACL kívülről még a nyilvános címet látja,
 * a kimenő ACL kifelé már a lefordítottat; a ZBF és a MikroTik filter mindkét irányban a belső címet.
 *
 * Egy bejegyzés (kapcsolat) két „négyest” ismer: eredeti (az első csomag, ahogy beérkezett) és
 * forditott (ahogy kiment). A válasz a forditott fordítottjára illik, és az eredeti fordítottjává alakul.
 *
 * Cisco adatok:  r.nat = { statikus: [{belso, kulso, proto?, belsoPort?, kulsoPort?, interfesz?}],
 *                          poolok: {NÉV: {kezdet, vege, maszk}}, szabalyok: [{acl, pool?, interfesz?, overload}] }
 *                port.natOldal = 'inside' | 'outside'
 * MikroTik adatok: r.mtNat = [szabály] (lanc: srcnat|dstnat, muvelet, cimre, portra + a szűrő feltételei)
 */

import { ipSzam, ipSzoveg } from './ip.js';
import { aclDont, mtSzabalyIllik, portjai, protokollja, csomagMeret } from './tuzfal.js';
import { keres4, NULL0 } from './utvonal.js';
import { l3Portok } from './l3.js';
import { portZonaja } from './junos-biztonsag.js';

const IDOK = {
  cisco: { icmp: 60000, udp: 300000, udpKetiranyu: 300000, tcp: 86400000, zaras: 60000 },
  mikrotik: { icmp: 10000, udp: 30000, udpKetiranyu: 180000, tcp: 86400000, zaras: 10000 },
};
/** A Cisco dinamikus (nem overload) hozzárendelés élettartama: 24 óra. */
const HOZZARENDELES = 86400000;

export function ujNat() {
  return { statikus: [], poolok: {}, szabalyok: [] };
}

const belso = new WeakMap();
export function natAllapota(r) {
  let a = belso.get(r);
  if (!a) belso.set(r, (a = { bejegyzesek: [], hostok: new Map(), azon: 1, talalat: 0, hiany: 0, csucs: 0 }));
  return a;
}

const most = (h) => (h && h.ora ? h.ora.ido : 0);
const gyartoja = (r) => (r.gyarto === 'mikrotik' ? 'mikrotik' : 'cisco');

/** Van-e a routeren bármilyen NAT-beállítás (vagy élő bejegyzés). */
export function natAktiv(r) {
  if (gyartoja(r) === 'mikrotik') return !!(r.mtNat && r.mtNat.length) || natAllapota(r).bejegyzesek.length > 0;
  if (r.gyarto === 'juniper') return !!r.junosNat || natAllapota(r).bejegyzesek.length > 0;
  return !!r.nat || natAllapota(r).bejegyzesek.length > 0;
}

function takarit(r, ido) {
  const a = natAllapota(r);
  a.bejegyzesek = a.bejegyzesek.filter((e) => e.lejar > ido);
  for (const [k, v] of a.hostok) if (v.lejar <= ido) a.hostok.delete(k);
}

/** Az élő bejegyzések (show ip nat translations / connection print). */
export function natBejegyzesek(h, r) {
  takarit(r, most(h));
  return natAllapota(r).bejegyzesek;
}

export function natHostok(h, r) {
  takarit(r, most(h));
  return natAllapota(r).hostok;
}

/** Minden dinamikus bejegyzés törlése (clear ip nat translation *). */
export function natTorol(r, szuro = () => true) {
  const a = natAllapota(r);
  a.bejegyzesek = a.bejegyzesek.filter((e) => !szuro(e));
  a.hostok.clear();
}

// ---------------------------------------------------------------------------
// A csomag „négyese”
// ---------------------------------------------------------------------------

const echoE = (cs) => cs.protokoll === 'icmp' && cs.icmp && (cs.icmp.tipus === 'echo-keres' || cs.icmp.tipus === 'echo-valasz');
const hibaE = (cs) => cs.protokoll === 'icmp' && cs.icmp && !!cs.icmp.eredeti;

/** A csomag címei és portjai (ICMP echónál a „port” az azonosító mindkét oldalon). */
function negyes(cs) {
  const pp = portjai(cs);
  if (pp) return { src: cs.forrasIp, sport: pp.forras, dst: cs.celIp, dport: pp.cel };
  const id = echoE(cs) ? cs.icmp.sorszam : 0;
  return { src: cs.forrasIp, sport: id, dst: cs.celIp, dport: id };
}

/** Új csomag a megadott címekkel / portokkal (az eredetit nem módosítja). */
function atir(cs, n) {
  const uj = { ...cs, forrasIp: n.src, celIp: n.dst };
  if (cs.protokoll === 'tcp') uj.tcp = { ...cs.tcp, forrasPort: n.sport, celPort: n.dport };
  else if (cs.protokoll === 'udp') uj.udp = { ...cs.udp, forrasPort: n.sport, port: n.dport };
  else if (echoE(cs)) uj.icmp = { ...cs.icmp, sorszam: cs.icmp.tipus === 'echo-keres' ? n.sport : n.dport };
  return uj;
}

const fordit = (n) => ({ src: n.dst, sport: n.dport, dst: n.src, dport: n.sport });
const egyez = (a, b) => a.src === b.src && a.dst === b.dst && a.sport === b.sport && a.dport === b.dport;

/** A csomaghoz tartozó bejegyzés: { e, irany: 'oda' | 'vissza' }. */
function keres(r, cs, ido) {
  const n = negyes(cs);
  const proto = protokollja(cs);
  const tipus = echoE(cs) ? cs.icmp.tipus : null;
  for (const e of natAllapota(r).bejegyzesek) {
    if (e.proto !== proto || e.lejar <= ido) continue;
    if (tipus !== 'echo-valasz' && egyez(n, e.eredeti)) return { e, irany: 'oda' };
    if (tipus !== 'echo-keres' && egyez(n, fordit(e.forditott))) return { e, irany: 'vissza' };
  }
  return null;
}

/** ICMP-hibaüzenet fordítása: a benne idézett eredeti fejlécet is vissza kell írni. */
function hibaFordit(r, cs, ido) {
  const er = cs.icmp.eredeti;
  const proto = er.protokoll === 'bgp' ? 'tcp' : er.protokoll || 'icmp';
  const echo = proto === 'icmp';
  const n = { src: er.forrasIp, dst: er.celIp, sport: echo ? er.sorszam : er.forrasPort, dport: echo ? er.sorszam : er.celPort };
  for (const e of natAllapota(r).bejegyzesek) {
    if (e.proto !== proto || e.lejar <= ido) continue;
    let volt = null;
    let lesz = null;
    if (egyez(n, e.forditott)) { volt = e.forditott; lesz = e.eredeti; }
    else if (egyez(n, fordit(e.eredeti))) { volt = fordit(e.eredeti); lesz = fordit(e.forditott); }
    if (!volt) continue;
    const eredeti = { ...er, forrasIp: lesz.src, celIp: lesz.dst };
    if (echo) eredeti.sorszam = lesz.sport;
    else { eredeti.forrasPort = lesz.sport; eredeti.celPort = lesz.dport; }
    return {
      ...cs,
      forrasIp: cs.forrasIp === volt.dst ? lesz.dst : cs.forrasIp,
      celIp: cs.celIp === volt.src ? lesz.src : cs.celIp,
      icmp: { ...cs.icmp, eredeti },
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Cisco
// ---------------------------------------------------------------------------

const port = (r, nev) => l3Portok(r).find((p) => p.nev === nev);

/** A statikus bejegyzés nyilvános címe (interfész esetén annak aktuális címe). */
export function statikusKulso(r, s) {
  if (!s.interfesz) return s.kulso;
  const p = port(r, s.interfesz);
  return p && p.ip ? p.ip : null;
}

/** A pool címei sorrendben. */
export function poolCimek(pool) {
  const a = ipSzam(pool.kezdet);
  const b = ipSzam(pool.vege);
  const ki = [];
  for (let n = a; n <= b && ki.length < 256; n++) ki.push(ipSzoveg(n));
  return ki;
}

/** Szabad-e a (cím, port) páros a fordított oldalon. */
function foglalt(r, proto, cim, p, ido) {
  return natAllapota(r).bejegyzesek.some((e) => e.proto === proto && e.lejar > ido
    && ((e.forditott.src === cim && e.forditott.sport === p) || (e.eredeti.dst === cim && e.eredeti.dport === p)));
}

/** PAT: ha lehet, megtartja a forrásportot, különben a következő szabadat adja. */
function szabadPort(r, proto, cim, kert, ido) {
  if (!foglalt(r, proto, cim, kert, ido)) return kert;
  for (let p = 1024; p <= 65535; p++) if (!foglalt(r, proto, cim, p, ido)) return p;
  return kert;
}

function ciscoElott(r, be, cs, ido, szaraz) {
  if (!r.nat || be.natOldal !== 'outside') return null;
  const n = negyes(cs);
  const proto = protokollja(cs);
  for (const s of r.nat.statikus) {
    if (statikusKulso(r, s) !== n.dst) continue;
    if (s.proto) {
      if (s.proto !== proto || s.kulsoPort !== n.dport) continue;
      return { cel: { dst: s.belso, dport: s.belsoPort }, mod: 'port-tovabbitas' };
    }
    return { cel: { dst: s.belso, dport: n.dport }, mod: 'statikus' };
  }
  if (!szaraz) {
    for (const [il, v] of natAllapota(r).hostok) {
      if (v.kulso === n.dst && v.lejar > ido) return { cel: { dst: il, dport: n.dport }, mod: 'dinamikus' };
    }
  }
  return null;
}

function ciscoUtan(r, be, ki, cs, ido, szaraz) {
  if (!r.nat || be.natOldal !== 'inside' || ki.natOldal !== 'outside') return null;
  const n = negyes(cs);
  const proto = protokollja(cs);
  // 1. port-továbbítás válasza / kezdeményezése, 2. teljes statikus fordítás
  const portos = r.nat.statikus.find((s) => s.proto === proto && s.belso === n.src && s.belsoPort === n.sport && statikusKulso(r, s));
  if (portos) return { forras: { src: statikusKulso(r, portos), sport: portos.kulsoPort }, mod: 'port-tovabbitas' };
  const teljes = r.nat.statikus.find((s) => !s.proto && s.belso === n.src);
  if (teljes) return { forras: { src: teljes.kulso, sport: n.sport }, mod: 'statikus' };
  for (const sz of r.nat.szabalyok) {
    const acl = (r.acl || {})[sz.acl];
    if (!acl || !aclDont(r, sz.acl, cs, { szamol: false }).engedi) continue;
    let cimek;
    if (sz.interfesz) {
      const p = port(r, sz.interfesz);
      cimek = p && p.ip ? [p.ip] : [];
    } else {
      const pool = r.nat.poolok[sz.pool];
      cimek = pool ? poolCimek(pool) : [];
    }
    if (!cimek.length) return { eldob: `a(z) ${sz.acl} listához tartozó ${sz.interfesz ? `${sz.interfesz} interfésznek nincs címe` : `„${sz.pool}” pool nem létezik`}` };
    if (sz.overload) {
      const src = cimek[0];
      const sport = pp(cs) || echoE(cs) ? szabadPort(r, proto, src, n.sport, ido) : n.sport;
      return { forras: { src, sport }, mod: 'pat', szabaly: sz };
    }
    const a = natAllapota(r);
    let v = a.hostok.get(n.src);
    if (!v || v.lejar <= ido || !cimek.includes(v.kulso)) {
      const foglaltak = new Set([...a.hostok.values()].filter((x) => x.lejar > ido).map((x) => x.kulso));
      const kulso = cimek.find((c) => !foglaltak.has(c));
      if (!kulso) return { eldob: `a(z) „${sz.pool}” pool minden címe foglalt (nincs overload)` };
      v = { kulso, pool: sz.pool };
    }
    v.lejar = ido + HOZZARENDELES;
    if (!szaraz) a.hostok.set(n.src, v);
    return { forras: { src: v.kulso, sport: n.sport }, mod: 'dinamikus', szabaly: sz };
  }
  return null;
}

const pp = (cs) => !!portjai(cs);

/** Cisco proxy ARP: a kimenő oldal alhálózatába eső statikus / pool címekre a router válaszol. */
export function natArpCim(r, p, ip) {
  if (gyartoja(r) !== 'cisco' || !r.nat || p.natOldal !== 'outside' || !p.ip) return false;
  const m = ipSzam(p.maszk);
  if (((ipSzam(ip) & m) >>> 0) !== ((ipSzam(p.ip) & m) >>> 0)) return false;
  if (r.nat.statikus.some((s) => !s.interfesz && s.kulso === ip)) return true;
  return r.nat.szabalyok.some((sz) => sz.pool && r.nat.poolok[sz.pool] && poolCimek(r.nat.poolok[sz.pool]).includes(ip));
}

// ---------------------------------------------------------------------------
// Junos (SRX): static, destination és source NAT, zónák szerinti szabálycsoportokkal
// r.junosNat = { statikus: [{zona, cim, belso}], cel: [{zona, cim, port, ujCim, ujPort}],
//               forras: [{honnan, hova, forrasok, celok, mod: 'interface'|'pool'|'off', cimek, portNelkul}] }
// ---------------------------------------------------------------------------

const elotagban = (lista, ip) => !lista.length || lista.some((e) => {
  const [c, h] = e.split('/');
  const m = Number(h ?? 32) === 0 ? 0 : (0xffffffff << (32 - Number(h ?? 32))) >>> 0;
  return ((ipSzam(ip) & m) >>> 0) === ((ipSzam(c) & m) >>> 0);
});

function junosElott(r, be, cs) {
  if (!r.junosNat) return null;
  const zona = portZonaja(r, be.nev);
  const n = negyes(cs);
  const s = r.junosNat.statikus.find((x) => x.zona === zona && x.cim === n.dst);
  if (s) return { cel: { dst: s.belso, dport: n.dport }, mod: 'statikus' };
  const d = r.junosNat.cel.find((x) => x.zona === zona && x.cim === n.dst && (!x.port || (portjai(cs) && x.port === n.dport)));
  if (d) return { cel: { dst: d.ujCim, dport: d.ujPort || n.dport }, mod: d.port ? 'port-tovabbitas' : 'statikus' };
  return null;
}

function junosUtan(r, be, ki, cs, ido, szaraz) {
  if (!r.junosNat) return null;
  const n = negyes(cs);
  const proto = protokollja(cs);
  const honnan = portZonaja(r, be.nev);
  const hova = portZonaja(r, ki.nev);
  // A statikus NAT visszafelé is érvényes: a belső gép a nyilvános címével indul.
  const s = r.junosNat.statikus.find((x) => x.zona === hova && x.belso === n.src);
  if (s) return { forras: { src: s.cim, sport: n.sport }, mod: 'statikus' };
  const sz = r.junosNat.forras.find((x) => x.honnan === honnan && x.hova === hova && elotagban(x.forrasok, n.src) && elotagban(x.celok, n.dst));
  if (!sz || sz.mod === 'off') return null;
  const portos = () => (portjai(cs) || echoE(cs) ? szabadPort(r, proto, src, n.sport, ido) : n.sport);
  let src;
  if (sz.mod === 'interface') {
    if (!ki.ip) return { eldob: `a(z) ${ki.nev} interfésznek nincs címe` };
    src = ki.ip;
    return { forras: { src, sport: portos() }, mod: 'pat' };
  }
  if (!sz.cimek.length) return { eldob: 'a NAT-pool üres' };
  if (!sz.portNelkul) {
    [src] = sz.cimek;
    return { forras: { src, sport: portos() }, mod: 'pat' };
  }
  const a = natAllapota(r);
  let v = a.hostok.get(n.src);
  if (!v || v.lejar <= ido || !sz.cimek.includes(v.kulso)) {
    const foglaltak = new Set([...a.hostok.values()].filter((x) => x.lejar > ido).map((x) => x.kulso));
    const kulso = sz.cimek.find((c) => !foglaltak.has(c));
    if (!kulso) return { eldob: 'a pool minden címe foglalt (port no-translation mellett egy cím = egy gép)' };
    v = { kulso };
  }
  v.lejar = ido + HOZZARENDELES;
  if (!szaraz) a.hostok.set(n.src, v);
  return { forras: { src: v.kulso, sport: n.sport }, mod: 'dinamikus' };
}

// ---------------------------------------------------------------------------
// MikroTik
// ---------------------------------------------------------------------------

/** Az első illeszkedő, döntő NAT-szabály a láncban. */
function mtSzabaly(h, r, lanc, cs, be, ki, szaraz) {
  const ctx = { cs, be: be && be.nev, ki: ki && ki.nev, allapot: 'new' };
  for (const sz of r.mtNat || []) {
    if (sz.lanc !== lanc || sz.letiltva || !mtSzabalyIllik(r, sz, ctx)) continue;
    if (!szaraz) {
      sz.csomag = (sz.csomag || 0) + 1;
      sz.bajt = (sz.bajt || 0) + csomagMeret(cs);
      if (sz.naplo || sz.muvelet === 'log') mtNaplo(h, r, sz, cs, ctx);
    }
    if (sz.muvelet === 'log' || sz.muvelet === 'passthrough') continue;
    return sz;
  }
  return null;
}

function mtNaplo(h, r, sz, cs, ctx) {
  const n = negyes(cs);
  const veg = (c, p) => (portjai(cs) ? `${c}:${p}` : c);
  if (!r.mtNaplo) r.mtNaplo = [];
  r.mtNaplo.push({
    ido: most(h),
    temak: 'firewall,info',
    uzenet: `${sz.naploElotag ? `${sz.naploElotag} ` : ''}${sz.lanc}: in:${ctx.be || '(unknown 0)'} out:${ctx.ki || '(unknown 0)'}, `
      + `connection-state:new proto ${protokollja(cs).toUpperCase()}, ${veg(n.src, n.sport)}->${veg(n.dst, n.dport)}, len ${csomagMeret(cs)}`,
  });
  if (r.mtNaplo.length > 200) r.mtNaplo.shift();
}

/** to-addresses: egy cím, „a-b” tartomány vagy „cím/előtag” (netmap). */
function celCim(szoveg, eredeti, netmap) {
  const t = /^([\d.]+)-([\d.]+)$/.exec(szoveg);
  if (t) {
    const a = ipSzam(t[1]);
    const db = ipSzam(t[2]) - a + 1;
    return ipSzoveg(a + (ipSzam(eredeti) % db));
  }
  const [cim, h] = szoveg.split('/');
  if (netmap && h !== undefined && Number(h) < 32) {
    const m = Number(h) === 0 ? 0 : (0xffffffff << (32 - Number(h))) >>> 0;
    return ipSzoveg(((ipSzam(cim) & m) | (ipSzam(eredeti) & ~m)) >>> 0);
  }
  return cim;
}

function mtElott(h, r, be, cs, szaraz) {
  const sz = mtSzabaly(h, r, 'dstnat', cs, be, null, szaraz);
  if (!sz || (sz.muvelet !== 'dst-nat' && sz.muvelet !== 'netmap') || (!sz.cimre && !sz.portra)) return null;
  const n = negyes(cs);
  return {
    cel: {
      dst: sz.cimre ? celCim(sz.cimre, n.dst, sz.muvelet === 'netmap') : n.dst,
      dport: sz.portra && portjai(cs) ? Number(sz.portra) : n.dport,
    },
    mod: sz.portra ? 'port-tovabbitas' : 'statikus',
  };
}

function mtUtan(h, r, be, ki, cs, ido, szaraz) {
  const sz = mtSzabaly(h, r, 'srcnat', cs, be, ki, szaraz);
  if (!sz) return null;
  const n = negyes(cs);
  let src;
  let mod;
  if (sz.muvelet === 'masquerade') {
    if (!ki.ip) return null;
    src = ki.ip;
    mod = 'pat';
  } else if ((sz.muvelet === 'src-nat' || sz.muvelet === 'netmap') && sz.cimre) {
    src = celCim(sz.cimre, n.src, sz.muvelet === 'netmap');
    // egyetlen gép egyetlen címre: statikus; hálózat egy címre: PAT; címtartomány: dinamikus
    const egyGep = sz.srcCim && !sz.srcCim.neg && sz.srcCim.hossz === 32;
    mod = sz.muvelet === 'netmap' || egyGep ? 'statikus' : sz.cimre.includes('-') ? 'dinamikus' : 'pat';
  } else return null;
  const proto = protokollja(cs);
  const sport = portjai(cs) || echoE(cs) ? szabadPort(r, proto, src, n.sport, ido) : n.sport;
  return { forras: { src, sport }, mod };
}

// ---------------------------------------------------------------------------
// A két belépési pont
// ---------------------------------------------------------------------------

/** ICMP echónál egyetlen azonosító van: a fordított port mindkét oldalon ugyanaz. */
function igazit(cs, n) {
  return echoE(cs) ? { ...n, dport: n.sport } : n;
}

/**
 * Útkeresés előtt: a célcím visszafordítása (válasz) vagy fordítása (statikus, port-továbbítás).
 * @returns {{cs: Object, terv: Object}}
 */
export function natElott(h, r, be, cs, { szaraz = false } = {}) {
  const terv = { eredetiCs: cs, kesz: false, cel: null, mod: null, talalt: null };
  if (!natAktiv(r)) return { cs, terv };
  const ido = most(h);
  if (!szaraz) takarit(r, ido);
  if (hibaE(cs)) {
    const uj = hibaFordit(r, cs, ido);
    if (uj) terv.kesz = true;
    return { cs: uj || cs, terv };
  }
  const talalt = szaraz ? null : keres(r, cs, ido);
  if (talalt) {
    const mikrotik = gyartoja(r) === 'mikrotik';
    const { e, irany } = talalt;
    // Cisco: csak az outside oldalon érkező csomag célcímét fordítja.
    if (!mikrotik && be.natOldal === 'inside' && e.ki === (irany === 'oda')) {
      terv.talalt = talalt;
      return { cs, terv };
    }
    const lesz = irany === 'oda' ? e.forditott : fordit(e.eredeti);
    const n = negyes(cs);
    terv.talalt = talalt;
    const uj = atir(cs, igazit(cs, { src: n.src, sport: n.sport, dst: lesz.dst, dport: lesz.dport }));
    if (lesz.dst !== n.dst || lesz.dport !== n.dport) uj.natJelzo = ['dstnat'];
    return { cs: uj, terv };
  }
  const d = gyartoja(r) === 'mikrotik' ? mtElott(h, r, be, cs, szaraz) : r.gyarto === 'juniper' ? junosElott(r, be, cs) : ciscoElott(r, be, cs, ido, szaraz);
  if (!d) return { cs, terv };
  const n = negyes(cs);
  terv.cel = d.cel;
  terv.mod = d.mod;
  const uj = atir(cs, igazit(cs, { src: n.src, sport: n.sport, dst: d.cel.dst, dport: d.cel.dport }));
  // ICMP echónál az azonosító nem port: a célcím fordítása nem változtat rajta.
  if (echoE(cs)) uj.icmp = cs.icmp;
  uj.natJelzo = ['dstnat'];
  return { cs: uj, terv };
}

/**
 * Útkeresés (és MikroTiken a filter) után: a forráscím fordítása, a bejegyzés rögzítése.
 * @returns {{cs: Object|null, ok?: string, mod?: string}} – cs: null, ha a csomagot el kell dobni
 */
export function natUtan(h, r, be, ki, cs, terv, { szaraz = false } = {}) {
  const tiszta = { ...cs };
  delete tiszta.natJelzo;
  if (!natAktiv(r) || terv.kesz) return { cs: tiszta };
  const ido = most(h);
  const mikrotik = gyartoja(r) === 'mikrotik';
  const n = negyes(tiszta);
  const a = natAllapota(r);
  if (terv.talalt) {
    const { e, irany } = terv.talalt;
    const lesz = irany === 'oda' ? e.forditott : fordit(e.eredeti);
    const uj = atir(tiszta, igazit(tiszta, { src: lesz.src, sport: lesz.sport, dst: lesz.dst, dport: lesz.dport }));
    if (!szaraz) {
      frissit(r, e, irany, tiszta, ido);
      a.talalat++;
      kovet(h, r, be, terv.eredetiCs, uj);
    }
    return { cs: uj, mod: e.mod };
  }
  const d = mikrotik ? mtUtan(h, r, be, ki, tiszta, ido, szaraz) : r.gyarto === 'juniper' ? junosUtan(r, be, ki, tiszta, ido, szaraz) : ciscoUtan(r, be, ki, tiszta, ido, szaraz);
  if (d && d.eldob) {
    if (!szaraz) a.hiany++;
    return { cs: null, ok: d.eldob };
  }
  if (!d && !terv.cel) return { cs: tiszta };
  const forras = d ? d.forras : { src: n.src, sport: n.sport };
  const uj = atir(tiszta, igazit(tiszta, { src: forras.src, sport: forras.sport, dst: n.dst, dport: n.dport }));
  // Port nélküli forrásfordítás echo nélkül nem változtat azonosítót; bejövő echónál az azonosító marad.
  if (!d && echoE(tiszta)) uj.icmp = tiszta.icmp;
  const mod = terv.mod || d.mod;
  const proto = protokollja(tiszta);
  const indithat = proto === 'tcp' ? tiszta.tcp.jelzok === 'S' : proto === 'icmp' ? tiszta.icmp.tipus === 'echo-keres' : true;
  if (!szaraz && indithat) {
    const kor = IDOK[gyartoja(r)];
    a.bejegyzesek.push({
      azon: a.azon++,
      proto,
      eredeti: negyes(terv.eredetiCs),
      forditott: negyes(uj),
      ki: !terv.cel,
      mod,
      valasz: false,
      lejar: ido + (proto === 'tcp' ? kor.tcp : proto === 'udp' ? kor.udp : kor.icmp),
    });
    a.csucs = Math.max(a.csucs, a.bejegyzesek.length);
    a.talalat++;
    kovet(h, r, be, terv.eredetiCs, uj);
  }
  return { cs: uj, mod };
}

function frissit(r, e, irany, cs, ido) {
  const kor = IDOK[gyartoja(r)];
  if (irany === 'vissza') e.valasz = true;
  if (e.proto === 'tcp') e.lejar = ido + (/[FR]/.test(cs.tcp.jelzok || '') ? kor.zaras : kor.tcp);
  else if (e.proto === 'udp') e.lejar = ido + (e.valasz ? kor.udpKetiranyu : kor.udp);
  else e.lejar = ido + kor.icmp;
}

/** A csomagkövetés: esemény a rajznak, és Cisco-n a „debug ip nat” sora. */
function kovet(h, r, be, volt, lett) {
  if (!h || !h.esemeny) return;
  const a = negyes(volt);
  const b = negyes(lett);
  const resz = [];
  const veg = (c, p) => (portjai(volt) ? `${c}:${p}` : c);
  if (a.src !== b.src || (portjai(volt) && a.sport !== b.sport)) resz.push(`forrás ${veg(a.src, a.sport)} → ${veg(b.src, b.sport)}`);
  if (a.dst !== b.dst || (portjai(volt) && a.dport !== b.dport)) resz.push(`cél ${veg(a.dst, a.dport)} → ${veg(b.dst, b.dport)}`);
  if (!resz.length) return;
  h.esemeny({ tipus: 'nat', eszkoz: r, port: be, keret: { tipus: 'ipv4', adat: lett }, szoveg: `${r.hostname} NAT: ${resz.join(', ')}` });
  if (gyartoja(r) !== 'cisco' || !r.debug || !r.debug.nat) return;
  const s = a.src !== b.src ? `s=${a.src}->${b.src}` : `s=${a.src}`;
  const d = a.dst !== b.dst ? `d=${a.dst}->${b.dst}` : `d=${a.dst}`;
  h.naplo(r, `NAT${be.natOldal === 'outside' ? '*' : ''}: ${s}, ${d} [${natAllapota(r).talalat}]`);
}

// ---------------------------------------------------------------------------
// Száraz próba (a feladatellenőrzéshez)
// ---------------------------------------------------------------------------

/**
 * Mivé alakítaná a router egy ÚJ kapcsolat első csomagját? Semmit nem küld, nem rögzít.
 * @returns {{src: string, sport: number, dst: string, dport: number, mod: string|null, ok?: string}}
 */
export function natProba(h, r, { forrasIp, celIp, protokoll = 'tcp', port: celPort = 80 }) {
  let cs = { forrasIp, celIp, ttl: 64, protokoll };
  if (protokoll === 'tcp') cs.tcp = { forrasPort: 49999, celPort, jelzok: 'S' };
  else if (protokoll === 'udp') cs.udp = { forrasPort: 49999, port: celPort };
  else cs.icmp = { tipus: 'echo-keres', sorszam: 999 };
  const ut = (cim) => {
    const u = keres4(r, ipSzam(cim));
    return u && u.port !== NULL0 ? port(r, u.port) : null;
  };
  const be = ut(forrasIp);
  const hiba = (ok) => ({ ...negyes(cs), mod: null, ok });
  if (!be) return hiba('nincs útvonal a feladó felé');
  const elott = natElott(h, r, be, cs, { szaraz: true });
  cs = elott.cs;
  if (l3Portok(r).some((p) => p.ip === cs.celIp)) return { ...negyes(cs), mod: elott.terv.mod };
  const ki = ut(cs.celIp);
  if (!ki) return hiba('nincs útvonal a cél felé');
  const utan = natUtan(h, r, be, ki, cs, elott.terv, { szaraz: true });
  if (!utan.cs) return hiba(utan.ok);
  return { ...negyes(utan.cs), mod: utan.mod || elott.terv.mod };
}
