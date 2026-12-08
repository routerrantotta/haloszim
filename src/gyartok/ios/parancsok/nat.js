/**
 * NAT / PAT a routeren – IOS-szerű parancsok:
 *   interface …: ip nat inside | outside
 *   ip nat inside source static <belső> <nyilvános>
 *   ip nat inside source static tcp|udp <belső> <port> <nyilvános> <port>          (port-továbbítás)
 *   ip nat inside source static tcp|udp <belső> <port> interface <if> <port>
 *   ip nat pool <NÉV> <első> <utolsó> netmask <maszk> | prefix-length <n>
 *   ip nat inside source list <ACL> pool <NÉV> [overload]
 *   ip nat inside source list <ACL> interface <if> overload
 *   show ip nat translations | statistics, clear ip nat translation * | statistics, debug ip nat
 * A működés: mag/nat.js. A kimenetek formája a valódi eszközt követi, a súgószövegek saját szövegek.
 */

import { SZO } from './alap.js';
import { routerPort } from '../../../modell/router.js';
import { ipSzam, ipSzoveg } from '../../../mag/ip.js';
import {
  ujNat, natAllapota, natBejegyzesek, natHostok, natTorol, poolCimek,
} from '../../../mag/nat.js';

const EXEC = ['felhasznalo', 'priv'];
const IF_MODOK = ['konfig-if', 'konfig-if-tartomany'];

const IP = { szo: 'ip', sugo: 'IPv4-beállítások' };
const NAT = { szo: 'nat', sugo: 'Címfordítás (NAT / PAT)' };
const INSIDE = { szo: 'inside', sugo: 'A belső (privát) oldal' };
const OUTSIDE = { szo: 'outside', sugo: 'A külső (nyilvános) oldal' };
const SOURCE = { szo: 'source', sugo: 'A feladó (forrás) címének fordítása' };
const STATIC = { szo: 'static', sugo: 'Állandó, kézzel megadott fordítás' };
const LIST = { szo: 'list', sugo: 'Melyik címeket fordítsa (ACL)' };
const POOL = { szo: 'pool', sugo: 'Nyilvános címek készlete' };
const OVERLOAD = { szo: 'overload', sugo: 'PAT: egy címen több gép, portszám szerint megkülönböztetve' };
const INTERFACE = { szo: 'interface', sugo: 'Az interfész saját címére' };
const TCP = { szo: 'tcp', sugo: 'TCP-port továbbítása' };
const UDP = { szo: 'udp', sugo: 'UDP-port továbbítása' };
const cim = (kulcs, sugo) => ({ param: 'ipv4', kulcs, sugo });
const portP = (kulcs, sugo) => ({ param: 'szam', kulcs, min: 1, max: 65535, sugo });
const IF_P = { param: 'interfesz', kulcs: 'interfesz', sugo: 'A kimenő interfész' };
const ACL_P = { param: 'szo', kulcs: 'acl', nev: 'WORD', sugo: 'Az ACL neve vagy száma' };
const POOL_P = { param: 'szo', kulcs: 'pool', nev: 'WORD', sugo: 'A pool neve' };

function nat(r) {
  if (!r.nat) r.nat = ujNat();
  return r.nat;
}

function valtozott(ctx) {
  if (ctx.eszkoz.halozat) ctx.eszkoz.halozat.esemeny({ tipus: 'allapot' });
}

const azonosStatikus = (a, b) => a.belso === b.belso && a.proto === b.proto && a.belsoPort === b.belsoPort
  && a.kulso === b.kulso && a.kulsoPort === b.kulsoPort && a.interfesz === b.interfesz;

function statikusAd(ctx, uj) {
  const n = nat(ctx.eszkoz);
  if (n.statikus.some((s) => azonosStatikus(s, uj))) return;
  const utkozik = n.statikus.find((s) => s.proto === uj.proto && ((s.kulso === uj.kulso && s.interfesz === uj.interfesz && s.kulsoPort === uj.kulsoPort)
    || (s.belso === uj.belso && s.belsoPort === uj.belsoPort && !uj.proto)));
  if (utkozik) {
    ctx.kiir(`% ${utkozik.belso} already mapped (${utkozik.belso} -> ${utkozik.kulso || utkozik.interfesz})`);
    return;
  }
  n.statikus.push(uj);
  valtozott(ctx);
}

function statikusTorol(ctx, minta) {
  const n = nat(ctx.eszkoz);
  const i = n.statikus.findIndex((s) => azonosStatikus(s, minta));
  if (i < 0) {
    ctx.kiir('% Translation not found');
    return;
  }
  const s = n.statikus.splice(i, 1)[0];
  natTorol(ctx.eszkoz, (e) => e.eredeti.src === s.belso || e.forditott.dst === s.belso);
  valtozott(ctx);
}

/** Egy parancs és a „no” alakja. */
const par = (szavak, be, ki) => [
  { modok: ['konfig'], szavak, vegrehajt: be },
  { modok: ['konfig'], szavak: [SZO.no, ...szavak], vegrehajt: ki },
];

const STAT = [IP, NAT, INSIDE, SOURCE, STATIC];
const egy = (e) => ({ belso: e.belso, kulso: e.kulso });
const statikusParancsok = [
  ...par([...STAT, cim('belso', 'A belső (inside local) cím'), cim('kulso', 'A nyilvános (inside global) cím')],
    (ctx, e) => statikusAd(ctx, egy(e)), (ctx, e) => statikusTorol(ctx, egy(e))),
  ...[TCP, UDP].flatMap((p) => {
    const alap = (e) => ({ proto: p.szo, belso: e.belso, belsoPort: e.belsoPort, kulsoPort: e.kulsoPort });
    return [
      ...par([...STAT, p, cim('belso', 'A belső szerver címe'), portP('belsoPort', 'A szerver portja'), cim('kulso', 'A nyilvános cím'), portP('kulsoPort', 'A kívülről látható port')],
        (ctx, e) => statikusAd(ctx, { ...alap(e), kulso: e.kulso }), (ctx, e) => statikusTorol(ctx, { ...alap(e), kulso: e.kulso })),
      ...par([...STAT, p, cim('belso', 'A belső szerver címe'), portP('belsoPort', 'A szerver portja'), INTERFACE, IF_P, portP('kulsoPort', 'A kívülről látható port')],
        (ctx, e) => statikusAd(ctx, { ...alap(e), interfesz: e.interfesz }), (ctx, e) => statikusTorol(ctx, { ...alap(e), interfesz: e.interfesz })),
    ];
  }),
];

// ---------------------------------------------------------------------------
// pool és dinamikus szabályok
// ---------------------------------------------------------------------------

function maszkbol(n) {
  return ipSzoveg(n === 0 ? 0 : (0xffffffff << (32 - n)) >>> 0);
}

function poolAd(ctx, { pool, elso, utolso, maszk }) {
  const a = ipSzam(elso);
  const b = ipSzam(utolso);
  const m = ipSzam(maszk);
  if (a > b) {
    ctx.kiir('%End address is smaller than start address');
    return;
  }
  if (((a & m) >>> 0) !== ((b & m) >>> 0)) {
    ctx.kiir('%Start and end addresses on different subnets');
    return;
  }
  nat(ctx.eszkoz).poolok[pool] = { kezdet: elso, vege: utolso, maszk };
  valtozott(ctx);
}

const hasznalatban = (ctx) => natBejegyzesek(ctx.eszkoz.halozat, ctx.eszkoz).some((e) => e.mod === 'pat' || e.mod === 'dinamikus')
  || natHostok(ctx.eszkoz.halozat, ctx.eszkoz).size > 0;

const POOL_ALAP = [IP, NAT, POOL, POOL_P, cim('elso', 'A készlet első címe'), cim('utolso', 'A készlet utolsó címe')];
const poolParancsok = [
  { modok: ['konfig'], szavak: [...POOL_ALAP, { szo: 'netmask', sugo: 'Alhálózati maszk' }, cim('maszk', 'Maszk')], vegrehajt: poolAd },
  {
    modok: ['konfig'],
    szavak: [...POOL_ALAP, { szo: 'prefix-length', sugo: 'Előtaghossz' }, { param: 'szam', kulcs: 'hossz', min: 1, max: 32, sugo: 'Bitek száma' }],
    vegrehajt: (ctx, e) => poolAd(ctx, { ...e, maszk: maszkbol(e.hossz) }),
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, IP, NAT, POOL, POOL_P],
    vegrehajt(ctx, { pool }) {
      if (!nat(ctx.eszkoz).poolok[pool]) {
        ctx.kiir(`%Pool ${pool} not found`);
        return;
      }
      if (hasznalatban(ctx)) {
        ctx.kiir(`%Pool ${pool} in use, cannot destroy`);
        return;
      }
      delete ctx.eszkoz.nat.poolok[pool];
      valtozott(ctx);
    },
  },
];

function szabalyAd(ctx, uj) {
  const n = nat(ctx.eszkoz);
  const i = n.szabalyok.findIndex((s) => s.acl === uj.acl);
  if (i >= 0 && hasznalatban(ctx)) {
    ctx.kiir('%Dynamic mapping in use, cannot change');
    return;
  }
  if (i >= 0) n.szabalyok[i] = uj;
  else n.szabalyok.push(uj);
  valtozott(ctx);
}

function szabalyTorol(ctx, { acl }) {
  const n = nat(ctx.eszkoz);
  const i = n.szabalyok.findIndex((s) => s.acl === acl);
  if (i < 0) {
    ctx.kiir('%Dynamic mapping not found');
    return;
  }
  if (hasznalatban(ctx)) {
    ctx.kiir('%Dynamic mapping in use, cannot remove');
    return;
  }
  n.szabalyok.splice(i, 1);
  valtozott(ctx);
}

const DIN = [IP, NAT, INSIDE, SOURCE, LIST, ACL_P];
const dinamikusParancsok = [
  ...par([...DIN, POOL, POOL_P], (ctx, { acl, pool }) => szabalyAd(ctx, { acl, pool, overload: false }), szabalyTorol),
  ...par([...DIN, POOL, POOL_P, OVERLOAD], (ctx, { acl, pool }) => szabalyAd(ctx, { acl, pool, overload: true }), szabalyTorol),
  ...par([...DIN, INTERFACE, IF_P, OVERLOAD], (ctx, { acl, interfesz }) => szabalyAd(ctx, { acl, interfesz, overload: true }), szabalyTorol),
];

// ---------------------------------------------------------------------------
// interfész
// ---------------------------------------------------------------------------

const ifPortok = (ctx) => ctx.kontextus.portok.map((n) => routerPort(ctx.eszkoz, n)).filter(Boolean);
const oldal = (ertek) => (ctx) => {
  nat(ctx.eszkoz);
  for (const p of ifPortok(ctx)) p.natOldal = ertek;
  valtozott(ctx);
};
const ifParancsok = [INSIDE, OUTSIDE].flatMap((o) => [
  { modok: IF_MODOK, szavak: [IP, NAT, o], vegrehajt: oldal(o.szo) },
  {
    modok: IF_MODOK,
    szavak: [SZO.no, IP, NAT, o],
    vegrehajt(ctx) {
      for (const p of ifPortok(ctx)) if (p.natOldal === o.szo) p.natOldal = '';
      valtozott(ctx);
    },
  },
]);

// ---------------------------------------------------------------------------
// show, clear, debug
// ---------------------------------------------------------------------------

const sor = (a, b, c, d, e) => `${a.padEnd(5)}${b.padEnd(22)}${c.padEnd(22)}${d.padEnd(22)}${e}`.trimEnd();

export function showNatTranslations(r) {
  const n = r.nat || ujNat();
  const sorok = [];
  for (const s of n.statikus) {
    const kulso = s.interfesz ? (routerPort(r, s.interfesz) || {}).ip || '---' : s.kulso;
    if (s.proto) sorok.push(sor(s.proto, `${kulso}:${s.kulsoPort}`, `${s.belso}:${s.belsoPort}`, '---', '---'));
    else sorok.push(sor('---', kulso, s.belso, '---', '---'));
  }
  for (const [il, v] of natHostok(r.halozat, r)) sorok.push(sor('---', v.kulso, il, '---', '---'));
  for (const e of natBejegyzesek(r.halozat, r)) {
    const il = e.ki ? { c: e.eredeti.src, p: e.eredeti.sport } : { c: e.forditott.dst, p: e.forditott.dport };
    const ig = e.ki ? { c: e.forditott.src, p: e.forditott.sport } : { c: e.eredeti.dst, p: e.eredeti.dport };
    const kint = e.ki ? { c: e.eredeti.dst, p: e.eredeti.dport } : { c: e.eredeti.src, p: e.eredeti.sport };
    const v = (x) => `${x.c}:${x.p}`;
    sorok.push(sor(e.proto, v(ig), v(il), v(kint), v(kint)));
  }
  if (!sorok.length) return ['Total number of translations: 0'];
  return [sor('Pro', 'Inside global', 'Inside local', 'Outside local', 'Outside global'), ...sorok, `Total number of translations: ${sorok.length}`];
}

export function showNatStatistics(r) {
  const n = r.nat || ujNat();
  const a = natAllapota(r);
  const din = natBejegyzesek(r.halozat, r);
  const hostok = natHostok(r.halozat, r);
  const kib = din.filter((e) => e.proto).length;
  const s = [`Total active translations: ${n.statikus.length + din.length + hostok.size} (${n.statikus.length} static, ${din.length + hostok.size} dynamic; ${kib} extended)`,
    `Peak translations: ${a.csucs}`,
    'Outside interfaces:', `  ${r.portok.filter((p) => p.natOldal === 'outside').map((p) => p.nev).join(', ')}`,
    'Inside interfaces: ', `  ${r.portok.filter((p) => p.natOldal === 'inside').map((p) => p.nev).join(', ')}`,
    `Hits: ${a.talalat}  Misses: ${a.hiany}`,
    'Expired translations: 0',
    'Dynamic mappings:'];
  if (n.szabalyok.length) s.push('-- Inside Source');
  n.szabalyok.forEach((sz, i) => {
    const refs = din.filter((e) => e.mod === 'pat' || e.mod === 'dinamikus').length;
    if (sz.interfesz) {
      s.push(`[Id: ${i + 1}] access-list ${sz.acl} interface ${sz.interfesz} refcount ${refs}`);
      return;
    }
    s.push(`[Id: ${i + 1}] access-list ${sz.acl} pool ${sz.pool} refcount ${refs}`);
    const p = n.poolok[sz.pool];
    if (!p) return;
    const ossz = poolCimek(p).length;
    const hasznalt = sz.overload
      ? new Set(din.filter((e) => poolCimek(p).includes(e.forditott.src)).map((e) => e.forditott.src)).size
      : [...hostok.values()].filter((v) => v.pool === sz.pool).length;
    s.push(` pool ${sz.pool}: netmask ${p.maszk}`, `\tstart ${p.kezdet} end ${p.vege}`,
      `\ttype generic, total addresses ${ossz}, allocated ${hasznalt} (${Math.floor((hasznalt * 100) / ossz)}%), misses ${a.hiany}`);
  });
  return s;
}

/** A running-config NAT-sorai (a pool és a fordítási szabályok). */
export function natKonfigSorok(r) {
  const n = r.nat;
  if (!n) return [];
  const s = [];
  for (const [nev, p] of Object.entries(n.poolok)) s.push(`ip nat pool ${nev} ${p.kezdet} ${p.vege} netmask ${p.maszk}`);
  for (const sz of n.szabalyok) {
    const hova = sz.interfesz ? `interface ${sz.interfesz}` : `pool ${sz.pool}`;
    s.push(`ip nat inside source list ${sz.acl} ${hova}${sz.overload ? ' overload' : ''}`);
  }
  for (const x of n.statikus) {
    if (!x.proto) s.push(`ip nat inside source static ${x.belso} ${x.kulso}`);
    else s.push(`ip nat inside source static ${x.proto} ${x.belso} ${x.belsoPort} ${x.interfesz ? `interface ${x.interfesz}` : x.kulso} ${x.kulsoPort} extendable`);
  }
  if (s.length) s.push('!');
  return s;
}

const SHOW = { szo: 'show', sugo: 'Információk megjelenítése az eszközről' };
const CLEAR = { szo: 'clear', sugo: 'Törlés (táblák, számlálók)' };
const lista = (szavak, fn) => ({ modok: EXEC, szavak, lapozhato: true, vegrehajt: (ctx) => ctx.kiir(...fn(ctx.eszkoz)) });
const debug = (be) => (ctx) => {
  ctx.eszkoz.debug.nat = be;
  ctx.kiir(`IP NAT debugging is ${be ? 'on' : 'off'}`);
};

const execParancsok = [
  lista([SHOW, IP, NAT, { szo: 'translations', sugo: 'A fordítási tábla' }], showNatTranslations),
  lista([SHOW, IP, NAT, { szo: 'statistics', sugo: 'Számlálók, interfészek, poolok' }], showNatStatistics),
  {
    modok: ['priv'],
    szavak: [CLEAR, IP, NAT, { szo: 'translation', sugo: 'Fordítási bejegyzések' }, { szo: '*', sugo: 'Minden dinamikus bejegyzés' }],
    vegrehajt(ctx) {
      natTorol(ctx.eszkoz);
      valtozott(ctx);
    },
  },
  {
    modok: ['priv'],
    szavak: [CLEAR, IP, NAT, { szo: 'statistics', sugo: 'A számlálók nullázása' }],
    vegrehajt(ctx) {
      const a = natAllapota(ctx.eszkoz);
      a.talalat = 0;
      a.hiany = 0;
      a.csucs = a.bejegyzesek.length;
    },
  },
  { modok: ['priv'], szavak: [{ szo: 'debug', sugo: 'Hibakereső üzenetek bekapcsolása' }, IP, NAT], vegrehajt: debug(true) },
  { modok: ['priv'], szavak: [{ szo: 'undebug', sugo: 'Hibakereső üzenetek kikapcsolása' }, IP, NAT], vegrehajt: debug(false) },
  { modok: ['priv'], szavak: [SZO.no, { szo: 'debug', sugo: 'Hibakereső üzenetek kikapcsolása' }, IP, NAT], vegrehajt: debug(false) },
];

export const natParancsok = [...statikusParancsok, ...poolParancsok, ...dinamikusParancsok, ...ifParancsok, ...execParancsok];
