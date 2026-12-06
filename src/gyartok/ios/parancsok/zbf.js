/**
 * Zónaalapú tűzfal (Zone-Based Policy Firewall, ZBF) – IOS-szerű parancsok:
 *
 *   zone security <NÉV>                              → (config-sec-zone)#: description …
 *   class-map type inspect [match-any|match-all] <NÉV> → (config-cmap)#: match protocol <p>, match access-group name <ACL>,
 *                                                      match access-group <szám>, match class-map <NÉV>, no match …
 *   policy-map type inspect <NÉV>                    → (config-pmap)#: class type inspect <NÉV> | class class-default
 *                                                      → (config-pmap-c)#: inspect | pass [log] | drop [log]
 *   zone-pair security <NÉV> source <ZÓNA|self> destination <ZÓNA|self>
 *                                                    → (config-sec-zone-pair)#: service-policy type inspect <NÉV>
 *   interface …: zone-member security <ZÓNA>, no zone-member security
 *   exec: show zone security, show zone-pair security, show class-map type inspect, show policy-map type inspect,
 *         show policy-map type inspect zone-pair [NÉV] [sessions], clear zone-pair inspect sessions
 *
 * A döntés (melyik csomag mehet át): mag/tuzfal.js zbfDont. A súgószövegek saját szövegek.
 */

import { SZO } from './alap.js';
import { routerPort } from '../../../modell/router.js';
import { ujZbf, ZBF_PROTOKOLLOK, ctLista, ctTorol } from '../../../mag/tuzfal.js';
import { l3Portok } from '../../../mag/l3.js';

const EXEC = ['felhasznalo', 'priv'];
const IF_MODOK = ['konfig-if', 'konfig-if-tartomany'];
const PMAP = ['konfig-pmap', 'konfig-pmap-c'];

function zbf(r) {
  if (!r.zbf) r.zbf = ujZbf();
  return r.zbf;
}

function valtozott(ctx) {
  if (ctx.eszkoz.halozat) ctx.eszkoz.halozat.esemeny({ tipus: 'allapot' });
}

const NEV = (sugo) => ({ param: 'szo', kulcs: 'nev', nev: 'WORD', sugo });
const ZONE = { szo: 'zone', sugo: 'Zónaalapú tűzfal: zóna' };
const SECURITY = { szo: 'security', sugo: 'Biztonsági zóna' };
const TYPE = { szo: 'type', sugo: 'A fajta' };
const INSPECT = { szo: 'inspect', sugo: 'Tűzfal (állapotkövető vizsgálat)' };
const CLASS_MAP = { szo: 'class-map', sugo: 'Forgalomosztály: mit válogasson ki' };
const POLICY_MAP = { szo: 'policy-map', sugo: 'Szabályzat: mit tegyen az egyes osztályokkal' };
const ZONE_PAIR = { szo: 'zone-pair', sugo: 'Zónapár: egy irány két zóna között (forrás → cél)' };

// ---------------------------------------------------------------------------
// Zónák
// ---------------------------------------------------------------------------

const zonaParancsok = [
  {
    modok: ['konfig'],
    szavak: [ZONE, SECURITY, NEV('A zóna neve (pl. BELSO, KULSO, DMZ)')],
    vegrehajt(ctx, { nev }) {
      if (nev === 'self') {
        ctx.kiir('% self zone is system defined zone');
        return;
      }
      const z = zbf(ctx.eszkoz);
      if (!z.zonak[nev]) z.zonak[nev] = { leiras: '' };
      ctx.modValt('konfig-sec-zone', { zona: nev });
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, ZONE, SECURITY, NEV('A törlendő zóna neve')],
    vegrehajt(ctx, { nev }) {
      const z = zbf(ctx.eszkoz);
      if (Object.values(z.parok).some((p) => p.forras === nev || p.cel === nev)) {
        ctx.kiir(`% Zone ${nev} is in use by a zone-pair; remove the zone-pair first`);
        return;
      }
      delete z.zonak[nev];
      for (const p of l3Portok(ctx.eszkoz)) if (p.zona === nev) p.zona = '';
      valtozott(ctx);
    },
  },
  {
    modok: ['konfig-sec-zone', 'konfig-sec-zone-pair'],
    szavak: [{ szo: 'description', sugo: 'Leírás (megjegyzés)' }, { param: 'sor', kulcs: 'szoveg', nev: 'LINE', sugo: 'A leírás szövege' }],
    vegrehajt(ctx, { szoveg }) {
      const z = zbf(ctx.eszkoz);
      if (ctx.mod === 'konfig-sec-zone') z.zonak[ctx.kontextus.zona].leiras = szoveg;
      else z.parok[ctx.kontextus.zp].leiras = szoveg;
    },
  },
];

// ---------------------------------------------------------------------------
// class-map type inspect
// ---------------------------------------------------------------------------

const PROTO_SUGO = {
  tcp: 'Minden TCP-forgalom', udp: 'Minden UDP-forgalom', icmp: 'ICMP (ping és társai)', http: 'Web (TCP 80)', https: 'Titkosított web (TCP 443)',
  dns: 'Névfeloldás (UDP/TCP 53)', telnet: 'Telnet (TCP 23)', ssh: 'SSH (TCP 22)', ftp: 'FTP (TCP 21)', smtp: 'E-mail küldés (TCP 25)',
  pop3: 'POP3 (TCP 110)', imap: 'IMAP (TCP 143)', ntp: 'Időszinkron (UDP 123)', snmp: 'SNMP (UDP 161)', tftp: 'TFTP (UDP 69)', bgp: 'BGP (TCP 179)',
};

function osztaly(ctx) {
  return zbf(ctx.eszkoz).osztalyok[ctx.kontextus.osztaly];
}

function feltetelParancs(szavak, fajta, ertekKulcs, fix) {
  return [
    {
      modok: ['konfig-cmap'],
      szavak: [{ szo: 'match', sugo: 'Feltétel: mire illeszkedjen az osztály' }, ...szavak],
      vegrehajt(ctx, e) {
        const o = osztaly(ctx);
        const ertek = fix !== undefined ? fix : String(e[ertekKulcs]);
        if (fajta === 'class-map' && !zbf(ctx.eszkoz).osztalyok[ertek]) {
          ctx.kiir(`% inspect class-map ${ertek} not configured`);
          return;
        }
        if (!o.feltetelek.some((f) => f.fajta === fajta && f.ertek === ertek)) o.feltetelek.push({ fajta, ertek });
      },
    },
    {
      modok: ['konfig-cmap'],
      szavak: [SZO.no, { szo: 'match', sugo: 'Feltétel törlése' }, ...szavak],
      vegrehajt(ctx, e) {
        const o = osztaly(ctx);
        const ertek = fix !== undefined ? fix : String(e[ertekKulcs]);
        o.feltetelek = o.feltetelek.filter((f) => !(f.fajta === fajta && f.ertek === ertek));
      },
    },
  ];
}

const PROTOCOL = { szo: 'protocol', sugo: 'Protokoll szerint' };
const ACCESS_GROUP = { szo: 'access-group', sugo: 'Egy ACL szerint (amit az ACL engedélyez, az illeszkedik)' };

const osztalyParancsok = [
  ...['match-any', 'match-all', null].map((mod) => ({
    modok: ['konfig'],
    szavak: [CLASS_MAP, TYPE, INSPECT,
      ...(mod ? [{ szo: mod, sugo: mod === 'match-any' ? 'Bármelyik feltétel elég (VAGY)' : 'Minden feltételnek teljesülnie kell (ÉS) – ez az alapérték' }] : []),
      NEV('Az osztály neve')],
    vegrehajt(ctx, { nev }) {
      const z = zbf(ctx.eszkoz);
      if (!z.osztalyok[nev]) z.osztalyok[nev] = { mod: mod || 'match-all', feltetelek: [] };
      else if (mod) z.osztalyok[nev].mod = mod;
      ctx.modValt('konfig-cmap', { osztaly: nev });
    },
  })),
  {
    modok: ['konfig'],
    szavak: [SZO.no, CLASS_MAP, TYPE, INSPECT, NEV('A törlendő osztály neve')],
    vegrehajt(ctx, { nev }) {
      const z = zbf(ctx.eszkoz);
      if (Object.values(z.szabalyzatok).some((pm) => pm.osztalyok.some((c) => c.osztaly === nev))) {
        ctx.kiir(`% class-map ${nev} is being used by a policy-map`);
        return;
      }
      delete z.osztalyok[nev];
    },
  },
  ...Object.keys(ZBF_PROTOKOLLOK).flatMap((p) => feltetelParancs([PROTOCOL, { szo: p, sugo: PROTO_SUGO[p] || p }], 'protocol', null, p)),
  ...feltetelParancs([ACCESS_GROUP, { szo: 'name', sugo: 'Nevesített ACL' }, NEV('Az ACL neve')], 'access-group', 'nev'),
  ...feltetelParancs([ACCESS_GROUP, { param: 'szam', kulcs: 'szam', min: 1, max: 2699, sugo: 'Számozott ACL' }], 'access-group', 'szam'),
  ...feltetelParancs([{ szo: 'class-map', sugo: 'Egy másik osztály (beágyazva)' }, NEV('Az osztály neve')], 'class-map', 'nev'),
  {
    modok: ['konfig-cmap'],
    szavak: [{ szo: 'description', sugo: 'Leírás (megjegyzés)' }, { param: 'sor', kulcs: 'szoveg', nev: 'LINE', sugo: 'A leírás szövege' }],
    vegrehajt(ctx, { szoveg }) {
      osztaly(ctx).leiras = szoveg;
    },
  },
];

// ---------------------------------------------------------------------------
// policy-map type inspect
// ---------------------------------------------------------------------------

function szabalyzat(ctx) {
  return zbf(ctx.eszkoz).szabalyzatok[ctx.kontextus.pm];
}

/** Az osztály bejegyzése a szabályzatban (class-default: az alap). */
function osztalyBejegyzes(ctx) {
  const pm = szabalyzat(ctx);
  if (ctx.kontextus.osztaly === 'class-default') return pm.alap;
  return pm.osztalyok.find((c) => c.osztaly === ctx.kontextus.osztaly);
}

const CLASS = { szo: 'class', sugo: 'Egy osztály kiválasztása a szabályzatban' };

const szabalyzatParancsok = [
  {
    modok: ['konfig'],
    szavak: [POLICY_MAP, TYPE, INSPECT, NEV('A szabályzat neve')],
    vegrehajt(ctx, { nev }) {
      const z = zbf(ctx.eszkoz);
      if (!z.szabalyzatok[nev]) z.szabalyzatok[nev] = { osztalyok: [], alap: { muvelet: 'drop', log: false } };
      ctx.modValt('konfig-pmap', { pm: nev });
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, POLICY_MAP, TYPE, INSPECT, NEV('A törlendő szabályzat neve')],
    vegrehajt(ctx, { nev }) {
      const z = zbf(ctx.eszkoz);
      if (Object.values(z.parok).some((p) => p.szabalyzat === nev)) {
        ctx.kiir(`% Policy-map ${nev} is being used by a zone-pair`);
        return;
      }
      delete z.szabalyzatok[nev];
    },
  },
  {
    modok: PMAP,
    szavak: [CLASS, TYPE, INSPECT, NEV('Az osztály (class-map type inspect) neve')],
    vegrehajt(ctx, { nev }) {
      const z = zbf(ctx.eszkoz);
      if (!z.osztalyok[nev]) {
        ctx.kiir(`% inspect class-map ${nev} not configured`);
        return;
      }
      const pm = z.szabalyzatok[ctx.kontextus.pm];
      if (!pm.osztalyok.some((c) => c.osztaly === nev)) pm.osztalyok.push({ osztaly: nev, muvelet: null, log: false });
      ctx.modValt('konfig-pmap-c', { pm: ctx.kontextus.pm, osztaly: nev });
    },
  },
  {
    modok: PMAP,
    szavak: [CLASS, { szo: 'class-default', sugo: 'Az alapértelmezett osztály: ami egyik osztályba sem esett (alapból: drop)' }],
    vegrehajt(ctx) {
      ctx.modValt('konfig-pmap-c', { pm: ctx.kontextus.pm, osztaly: 'class-default' });
    },
  },
  {
    modok: PMAP,
    szavak: [SZO.no, CLASS, TYPE, INSPECT, NEV('Az osztály neve')],
    vegrehajt(ctx, { nev }) {
      const pm = zbf(ctx.eszkoz).szabalyzatok[ctx.kontextus.pm];
      pm.osztalyok = pm.osztalyok.filter((c) => c.osztaly !== nev);
      if (ctx.mod === 'konfig-pmap-c' && ctx.kontextus.osztaly === nev) ctx.modValt('konfig-pmap', { pm: ctx.kontextus.pm });
    },
  },
  ...[['inspect', 'Átengedi, és követi az állapotát: a válaszok maguktól visszajutnak'], ['pass', 'Átengedi állapotkövetés nélkül (a válaszirányt külön kell engedni)'],
    ['drop', 'Eldobja (csendben)']].flatMap(([m, sugo]) => [
    {
      modok: ['konfig-pmap-c'],
      szavak: [{ szo: m, sugo }],
      vegrehajt(ctx) {
        if (m === 'inspect' && ctx.kontextus.osztaly === 'class-default') {
          ctx.kiir('% inspect action is not supported for class-default');
          return;
        }
        const c = osztalyBejegyzes(ctx);
        c.muvelet = m;
        c.log = false;
      },
    },
    ...(m === 'inspect' ? [] : [{
      modok: ['konfig-pmap-c'],
      szavak: [{ szo: m, sugo }, { szo: 'log', sugo: 'Naplózás (konzolüzenet az érintett csomagokról)' }],
      vegrehajt(ctx) {
        const c = osztalyBejegyzes(ctx);
        c.muvelet = m;
        c.log = true;
      },
    }]),
    {
      modok: ['konfig-pmap-c'],
      szavak: [SZO.no, { szo: m, sugo: 'A művelet törlése' }],
      vegrehajt(ctx) {
        const c = osztalyBejegyzes(ctx);
        if (c.muvelet === m) {
          c.muvelet = ctx.kontextus.osztaly === 'class-default' ? 'drop' : null;
          c.log = false;
        }
      },
    },
  ]),
  {
    modok: ['konfig-pmap-c'],
    szavak: [{ szo: 'exit', sugo: 'Vissza a szabályzat (policy-map) szintjére' }],
    vegrehajt(ctx) {
      ctx.modValt('konfig-pmap', { pm: ctx.kontextus.pm });
    },
  },
];

// ---------------------------------------------------------------------------
// zone-pair security
// ---------------------------------------------------------------------------

const ZONA_NEV = (sugo) => ({ param: 'szo', kulcs: sugo === 'forrás' ? 'forras' : 'cel', nev: 'WORD', sugo: `A ${sugo}zóna neve (vagy self: maga a router)` });

const parParancsok = [
  {
    modok: ['konfig'],
    szavak: [ZONE_PAIR, SECURITY, NEV('A zónapár neve (pl. BELSO-KULSO)'), { szo: 'source', sugo: 'Honnan: a forrászóna' }, ZONA_NEV('forrás'),
      { szo: 'destination', sugo: 'Hová: a célzóna' }, ZONA_NEV('cél')],
    vegrehajt(ctx, { nev, forras, cel }) {
      const z = zbf(ctx.eszkoz);
      for (const zn of [forras, cel]) {
        if (zn !== 'self' && !z.zonak[zn]) {
          ctx.kiir(`% Zone ${zn} not found`);
          return;
        }
      }
      if (forras === cel) {
        ctx.kiir('% Source and destination zone cannot be the same');
        return;
      }
      const meglevo = z.parok[nev];
      if (meglevo && (meglevo.forras !== forras || meglevo.cel !== cel)) {
        ctx.kiir(`% Zone-pair ${nev} already exists with different zones`);
        return;
      }
      const masik = Object.entries(z.parok).find(([n, p]) => n !== nev && p.forras === forras && p.cel === cel);
      if (masik) {
        ctx.kiir(`% Zone-pair ${masik[0]} already exists for the same source and destination zones`);
        return;
      }
      if (!meglevo) z.parok[nev] = { forras, cel, szabalyzat: '', leiras: '' };
      ctx.modValt('konfig-sec-zone-pair', { zp: nev });
      valtozott(ctx);
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, ZONE_PAIR, SECURITY, NEV('A törlendő zónapár neve')],
    vegrehajt(ctx, { nev }) {
      const z = zbf(ctx.eszkoz);
      delete z.parok[nev];
      ctTorol(ctx.eszkoz, (e) => e.zbf && e.zbf.zp === nev);
      valtozott(ctx);
    },
  },
  {
    modok: ['konfig-sec-zone-pair'],
    szavak: [{ szo: 'service-policy', sugo: 'A zónapár szabályzata' }, TYPE, INSPECT, NEV('A szabályzat (policy-map type inspect) neve')],
    vegrehajt(ctx, { nev }) {
      const z = zbf(ctx.eszkoz);
      if (!z.szabalyzatok[nev]) {
        ctx.kiir(`% Policy-map ${nev} not configured`);
        return;
      }
      z.parok[ctx.kontextus.zp].szabalyzat = nev;
      valtozott(ctx);
    },
  },
  {
    modok: ['konfig-sec-zone-pair'],
    szavak: [SZO.no, { szo: 'service-policy', sugo: 'A szabályzat levétele' }, TYPE, INSPECT, NEV('A szabályzat neve')],
    vegrehajt(ctx, { nev }) {
      const p = zbf(ctx.eszkoz).parok[ctx.kontextus.zp];
      if (p.szabalyzat === nev) p.szabalyzat = '';
      valtozott(ctx);
    },
  },
];

// ---------------------------------------------------------------------------
// Interfész: zone-member security
// ---------------------------------------------------------------------------

const ZONE_MEMBER = { szo: 'zone-member', sugo: 'Az interfész zónába sorolása (ezzel kapcsol be a szűrés)' };

const tagParancsok = [
  {
    modok: IF_MODOK,
    szavak: [ZONE_MEMBER, SECURITY, NEV('A zóna neve')],
    vegrehajt(ctx, { nev }) {
      const z = zbf(ctx.eszkoz);
      if (!z.zonak[nev]) {
        ctx.kiir(`% Zone ${nev} not found`);
        return;
      }
      for (const n of ctx.kontextus.portok) {
        const p = routerPort(ctx.eszkoz, n);
        if (p.zona && p.zona !== nev) {
          ctx.kiir(`% Interface ${p.nev} is already part of zone ${p.zona}`);
          continue;
        }
        p.zona = nev;
      }
      valtozott(ctx);
    },
  },
  ...[[], [NEV('A zóna neve')]].map((v) => ({
    modok: IF_MODOK,
    szavak: [SZO.no, ZONE_MEMBER, SECURITY, ...v],
    vegrehajt(ctx) {
      for (const n of ctx.kontextus.portok) routerPort(ctx.eszkoz, n).zona = '';
      valtozott(ctx);
    },
  })),
];

// ---------------------------------------------------------------------------
// Kimenetek
// ---------------------------------------------------------------------------

function idoIr(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (x) => String(x).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}

export function showZoneSecurity(r, nev = null) {
  const z = r.zbf || ujZbf();
  const s = [];
  if (!nev || nev === 'self') s.push('zone self', '  Description: System defined zone', '');
  for (const zn of Object.keys(z.zonak)) {
    if (nev && zn !== nev) continue;
    s.push(`zone ${zn}`);
    if (z.zonak[zn].leiras) s.push(`  Description: ${z.zonak[zn].leiras}`);
    const tagok = l3Portok(r).filter((p) => p.zona === zn);
    if (tagok.length) s.push('  Member Interfaces:', ...tagok.map((p) => `    ${p.nev}`));
    s.push('');
  }
  return s;
}

export function showZonePairSecurity(r) {
  const z = r.zbf || ujZbf();
  const s = [];
  for (const [nev, p] of Object.entries(z.parok)) {
    s.push(`Zone-pair name ${nev}`);
    if (p.leiras) s.push(`    Description: ${p.leiras}`);
    s.push(`    Source-Zone ${p.forras}  Destination-Zone ${p.cel} `);
    s.push(`    service-policy ${p.szabalyzat || 'not present'}`);
  }
  return s;
}

function feltetelSzoveg(f) {
  if (f.fajta === 'protocol') return `protocol ${f.ertek}`;
  if (f.fajta === 'access-group') return /^\d+$/.test(f.ertek) ? `access-group ${f.ertek}` : `access-group name ${f.ertek}`;
  return `class-map ${f.ertek}`;
}

export function showClassMapInspect(r) {
  const z = r.zbf || ujZbf();
  const s = [];
  for (const [nev, o] of Object.entries(z.osztalyok)) {
    s.push(` Class Map type inspect ${o.mod} ${nev} (id ${Object.keys(z.osztalyok).indexOf(nev) + 1})`);
    for (const f of o.feltetelek) s.push(`   Match ${feltetelSzoveg(f)} `);
    s.push('');
  }
  return s;
}

function muveletNev(m) {
  return { inspect: 'Inspect', pass: 'Pass', drop: 'Drop' }[m] || 'Drop';
}

export function showPolicyMapInspect(r) {
  const z = r.zbf || ujZbf();
  const s = [];
  for (const [nev, pm] of Object.entries(z.szabalyzatok)) {
    s.push(`  Policy Map type inspect ${nev}`);
    for (const c of pm.osztalyok) s.push(`    Class ${c.osztaly}`, `      ${muveletNev(c.muvelet)}${c.log ? ' log' : ''}`);
    s.push('    Class class-default', `      ${muveletNev(pm.alap.muvelet)}${pm.alap.log ? ' log' : ''}`, '');
  }
  return s;
}

function sessionAllapot(e) {
  if (e.proto !== 'tcp') return 'SIS_OPEN';
  if (e.tcpAllapot === 'established' || e.tcpAllapot === 'fin-wait') return 'SIS_OPEN';
  if (e.tcpAllapot === 'syn-sent' || e.tcpAllapot === 'syn-received') return 'SIS_OPENING';
  return 'SIS_CLOSING';
}

/** show policy-map type inspect zone-pair [NÉV] [sessions] */
export function showPolicyMapZonePair(r, { nev = null, sessions = false } = {}) {
  const z = r.zbf || ujZbf();
  const h = r.halozat;
  const most = h ? h.ora.ido : 0;
  const lista = h ? ctLista(h, r) : [];
  const s = [];
  for (const [zpNev, zp] of Object.entries(z.parok)) {
    if (nev && zpNev !== nev) continue;
    s.push('', `policy exists on zp ${zpNev}`, `  Zone-pair: ${zpNev}`, '');
    const pm = zp.szabalyzat && z.szabalyzatok[zp.szabalyzat];
    if (!pm) {
      s.push('  Service-policy inspect : not present');
      continue;
    }
    s.push(`  Service-policy inspect : ${zp.szabalyzat}`, '');
    for (const c of pm.osztalyok) {
      const o = z.osztalyok[c.osztaly];
      s.push(`    Class-map: ${c.osztaly} (${o ? o.mod : 'match-all'})  `);
      for (const f of o ? o.feltetelek : []) s.push(`      Match: ${feltetelSzoveg(f)}`);
      if (c.muvelet === 'inspect') {
        s.push('', '      Inspect');
        const sajat = lista.filter((e) => e.zbf && e.zbf.zp === zpNev && e.zbf.osztaly === c.osztaly);
        if (sessions) {
          s.push(`        Number of Established Sessions = ${sajat.length}`);
          if (sajat.length) s.push('        Established Sessions');
          for (const e of sajat) {
            const port = e.proto === 'icmp' ? 0 : e.forrasPort;
            const cport = e.proto === 'icmp' ? 0 : e.celPort;
            s.push(`         Session ${(0x3e21a000 + e.azon * 0x48).toString(16).toUpperCase()} (${e.forras}:${port})=>(${e.cel}:${cport}) ${e.proto} ${sessionAllapot(e)}`,
              `          Created ${idoIr(most - e.letrehozva)}, Last heard ${idoIr(most - e.utolso)}`,
              `          Bytes sent (initiator:responder) [${e.bajtOda}:${e.bajtVissza}]`);
          }
        } else {
          s.push(`        Session creations since subsystem startup or last reset ${c.talalat || 0}`,
            `        Current session counts (estab/half-open/terminating) [${lista.filter((e) => e.zbf && e.zbf.zp === zpNev && e.zbf.osztaly === c.osztaly).length}:0:0]`);
        }
      } else {
        s.push('', `      ${muveletNev(c.muvelet)}`, `        ${c.talalat || 0} packets, ${(c.talalat || 0) * 60} bytes`);
      }
      s.push('');
    }
    s.push('    Class-map: class-default (match-any)  ', '      Match: any ', `      ${muveletNev(pm.alap.muvelet)}${pm.alap.log ? ' (log)' : ''}`,
      `        ${pm.alap.talalat || 0} packets, ${(pm.alap.talalat || 0) * 60} bytes`, '');
  }
  return s;
}

/** A ZBF a running-configban: class-map, policy-map, zone, zone-pair (az interfészek elé). */
export function zbfKonfigSorok(r) {
  const z = r.zbf;
  if (!z) return [];
  const s = [];
  for (const [nev, o] of Object.entries(z.osztalyok)) {
    s.push(`class-map type inspect ${o.mod} ${nev}`);
    if (o.leiras) s.push(` description ${o.leiras}`);
    for (const f of o.feltetelek) s.push(` match ${feltetelSzoveg(f)}`);
  }
  if (Object.keys(z.osztalyok).length) s.push('!');
  for (const [nev, pm] of Object.entries(z.szabalyzatok)) {
    s.push(`policy-map type inspect ${nev}`);
    for (const c of pm.osztalyok) {
      s.push(` class type inspect ${c.osztaly}`);
      if (c.muvelet) s.push(`  ${c.muvelet}${c.log ? ' log' : ''}${c.muvelet === 'inspect' ? ' ' : ''}`);
    }
    s.push(' class class-default', `  ${pm.alap.muvelet || 'drop'}${pm.alap.log ? ' log' : ''}`);
  }
  if (Object.keys(z.szabalyzatok).length) s.push('!');
  for (const [nev, zn] of Object.entries(z.zonak)) {
    s.push(`zone security ${nev}`);
    if (zn.leiras) s.push(` description ${zn.leiras}`);
  }
  for (const [nev, p] of Object.entries(z.parok)) {
    s.push(`zone-pair security ${nev} source ${p.forras} destination ${p.cel}`);
    if (p.leiras) s.push(` description ${p.leiras}`);
    if (p.szabalyzat) s.push(` service-policy type inspect ${p.szabalyzat}`);
  }
  if (Object.keys(z.zonak).length || Object.keys(z.parok).length) s.push('!');
  return s;
}

const SHOW = { szo: 'show', sugo: 'Információk megjelenítése az eszközről' };
const lista = (szavak, fn) => ({ modok: EXEC, szavak, lapozhato: true, vegrehajt: (ctx, e) => ctx.kiir(...fn(ctx.eszkoz, e)) });
const ZP = { szo: 'zone-pair', sugo: 'Zónapáronként, a számlálókkal' };
const SESSIONS = { szo: 'sessions', sugo: 'Az állapottábla: a követett kapcsolatok' };

const showParancsok = [
  lista([SHOW, ZONE, SECURITY], (r) => showZoneSecurity(r)),
  lista([SHOW, ZONE, SECURITY, NEV('Egy zóna neve')], (r, e) => showZoneSecurity(r, e.nev)),
  lista([SHOW, ZONE_PAIR, SECURITY], (r) => showZonePairSecurity(r)),
  lista([SHOW, CLASS_MAP, TYPE, INSPECT], (r) => showClassMapInspect(r)),
  lista([SHOW, POLICY_MAP, TYPE, INSPECT], (r) => showPolicyMapInspect(r)),
  lista([SHOW, POLICY_MAP, TYPE, INSPECT, ZP], (r) => showPolicyMapZonePair(r)),
  lista([SHOW, POLICY_MAP, TYPE, INSPECT, ZP, SESSIONS], (r) => showPolicyMapZonePair(r, { sessions: true })),
  lista([SHOW, POLICY_MAP, TYPE, INSPECT, ZP, NEV('Egy zónapár neve')], (r, e) => showPolicyMapZonePair(r, { nev: e.nev })),
  lista([SHOW, POLICY_MAP, TYPE, INSPECT, ZP, NEV('Egy zónapár neve'), SESSIONS], (r, e) => showPolicyMapZonePair(r, { nev: e.nev, sessions: true })),
  {
    modok: ['priv'],
    szavak: [{ szo: 'clear', sugo: 'Törlés (táblák, számlálók)' }, ZP, { szo: 'inspect', sugo: 'A tűzfal' }, SESSIONS],
    vegrehajt(ctx) {
      ctTorol(ctx.eszkoz, (e) => !!e.zbf);
    },
  },
];

export const zbfParancsok = [...zonaParancsok, ...osztalyParancsok, ...szabalyzatParancsok, ...parParancsok, ...tagParancsok, ...showParancsok];
