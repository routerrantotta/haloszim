/**
 * ARP a routeren – IOS-szerű parancsok:
 *   arp <IP> <MAC> arpa | no arp <IP> [<MAC> arpa]      statikus ARP-bejegyzés (globális)
 *   interface …: arp timeout <mp> | no arp timeout        a dinamikus bejegyzések élettartama (gyári: 14400 mp = 4 óra)
 *   interface …: ip proxy-arp | no ip proxy-arp           proxy ARP (gyárilag bekapcsolt)
 *   show ip arp [<IP> | <interfész>], show arp, clear arp-cache, clear ip arp [<IP>]
 *   debug arp, debug ip icmp, undebug …
 * A működés: mag/router.js (arpKeres, arpFogad). A súgószövegek saját szövegek.
 */

import { SZO } from './alap.js';
import './mac-link.js'; // a „mac” paramétertípus itt van megadva
import { routerPort } from '../../../modell/router.js';
import { ipSzam } from '../../../mag/ip.js';
import { l3Portok } from '../../../mag/l3.js';
import { portHalozataban } from '../../../mag/router.js';
import { showIpArp } from '../kimenetek/router.js';

const EXEC = ['felhasznalo', 'priv'];
const IF_MODOK = ['konfig-if', 'konfig-if-tartomany'];
const ARP = { szo: 'arp', sugo: 'ARP: IP-cím → MAC-cím megfeleltetés' };
const IP = { szo: 'ip', sugo: 'IPv4-beállítások' };
const SHOW = { szo: 'show', sugo: 'Információk megjelenítése az eszközről' };
const CLEAR = { szo: 'clear', sugo: 'Törlés (táblák, számlálók)' };
const DEBUG = { szo: 'debug', sugo: 'Hibakereső üzenetek bekapcsolása' };
const UNDEBUG = { szo: 'undebug', sugo: 'Hibakereső üzenetek kikapcsolása' };
const CIM = { param: 'ipv4', kulcs: 'cim', sugo: 'Az IPv4-cím' };
const MACP = { param: 'mac', kulcs: 'mac', sugo: 'A MAC-cím (H.H.H alakban)' };
const ARPA = { szo: 'arpa', sugo: 'Ethernet-beágyazás (az egyetlen választható típus)' };
const TIMEOUT = { szo: 'timeout', sugo: 'Meddig marad meg egy tanult ARP-bejegyzés (másodperc)' };
const PROXY = { szo: 'proxy-arp', sugo: 'A router felel a más hálózatba tartozó címek ARP-kérdéseire' };

function valtozott(ctx) {
  if (ctx.eszkoz.halozat) ctx.eszkoz.halozat.esemeny({ tipus: 'allapot' });
}

const ifPortok = (ctx) => ctx.kontextus.portok.map((n) => routerPort(ctx.eszkoz, n)).filter(Boolean);

/** A statikus bejegyzés interfésze: az a port, amelynek hálózatában van a cím (nincs ilyen: '' – még nem használható). */
function portjaCimnek(r, ip) {
  const p = l3Portok(r).find((x) => x.ip && portHalozataban(x, ip));
  return p ? p.nev : '';
}

function statikusAd(ctx, { cim, mac }) {
  const r = ctx.eszkoz;
  r.arpTabla[cim] = { mac, port: portjaCimnek(r, cim), ido: ctx.eszkoz.halozat ? ctx.eszkoz.halozat.ora.ido : 0, statikus: true };
  valtozott(ctx);
}

function statikusTorol(ctx, { cim }) {
  const b = ctx.eszkoz.arpTabla[cim];
  if (b && b.statikus) delete ctx.eszkoz.arpTabla[cim];
  valtozott(ctx);
}

/** A dinamikus bejegyzések törlése (clear arp-cache): a statikusak megmaradnak. */
function dinamikusTorol(r, cim = null) {
  for (const k of Object.keys(r.arpTabla)) {
    if (!r.arpTabla[k].statikus && (cim === null || k === cim)) delete r.arpTabla[k];
  }
}

const konfigParancsok = [
  { modok: ['konfig'], szavak: [ARP, CIM, MACP, ARPA], vegrehajt: statikusAd },
  { modok: ['konfig'], szavak: [SZO.no, ARP, CIM, MACP, ARPA], vegrehajt: statikusTorol },
  { modok: ['konfig'], szavak: [SZO.no, ARP, CIM], vegrehajt: statikusTorol },
  {
    modok: IF_MODOK,
    szavak: [ARP, TIMEOUT, { param: 'szam', kulcs: 'mp', min: 0, max: 2147483, sugo: 'Másodperc (0 = a bejegyzés nem évül el)' }],
    vegrehajt(ctx, { mp }) {
      for (const p of ifPortok(ctx)) p.arpIdo = mp;
      valtozott(ctx);
    },
  },
  {
    modok: IF_MODOK,
    szavak: [SZO.no, ARP, TIMEOUT],
    vegrehajt(ctx) {
      for (const p of ifPortok(ctx)) p.arpIdo = null;
      valtozott(ctx);
    },
  },
  {
    modok: IF_MODOK,
    szavak: [IP, PROXY],
    vegrehajt(ctx) {
      for (const p of ifPortok(ctx)) p.proxyArp = true;
      valtozott(ctx);
    },
  },
  {
    modok: IF_MODOK,
    szavak: [SZO.no, IP, PROXY],
    vegrehajt(ctx) {
      for (const p of ifPortok(ctx)) p.proxyArp = false;
      valtozott(ctx);
    },
  },
];

const lista = (szavak, fn) => ({ modok: EXEC, szavak, lapozhato: true, vegrehajt: (ctx, e) => ctx.kiir(...fn(ctx.eszkoz, e)) });

const execParancsok = [
  lista([SHOW, ARP], (r) => showIpArp(r)),
  lista([SHOW, IP, ARP, { param: 'ipv4', kulcs: 'cim', sugo: 'Csak ennek a címnek a bejegyzése' }], (r, e) => showIpArp(r, { cim: e.cim })),
  lista([SHOW, IP, ARP, { param: 'interfesz', kulcs: 'interfesz', sugo: 'Csak ennek az interfésznek a bejegyzései' }], (r, e) => showIpArp(r, { interfesz: e.interfesz })),
  {
    modok: ['priv'],
    szavak: [CLEAR, { szo: 'arp-cache', sugo: 'A tanult (dinamikus) ARP-bejegyzések törlése' }],
    vegrehajt(ctx) {
      dinamikusTorol(ctx.eszkoz);
      valtozott(ctx);
    },
  },
  {
    modok: ['priv'],
    szavak: [CLEAR, IP, ARP],
    vegrehajt(ctx) {
      dinamikusTorol(ctx.eszkoz);
      valtozott(ctx);
    },
  },
  {
    modok: ['priv'],
    szavak: [CLEAR, IP, ARP, CIM],
    vegrehajt(ctx, { cim }) {
      if (ipSzam(cim) === null) return;
      dinamikusTorol(ctx.eszkoz, cim);
      valtozott(ctx);
    },
  },
];

// ---------------------------------------------------------------------------
// debug arp, debug ip icmp
// ---------------------------------------------------------------------------

const DEBUGOK = [
  { kulcs: 'arp', szavak: [ARP], uzenet: 'IP ARP debugging' },
  { kulcs: 'icmp', szavak: [IP, { szo: 'icmp', sugo: 'ICMP-üzenetek (echo, time exceeded, unreachable)' }], uzenet: 'ICMP packet debugging' },
];

function debugKapcsol(ctx, d, be) {
  ctx.eszkoz.debug[d.kulcs] = be;
  ctx.kiir(`${d.uzenet} is ${be ? 'on' : 'off'}`);
}

const debugParancsok = DEBUGOK.flatMap((d) => [
  { modok: ['priv'], szavak: [DEBUG, ...d.szavak], vegrehajt: (ctx) => debugKapcsol(ctx, d, true) },
  { modok: ['priv'], szavak: [UNDEBUG, ...d.szavak], vegrehajt: (ctx) => debugKapcsol(ctx, d, false) },
  { modok: ['priv'], szavak: [SZO.no, DEBUG, ...d.szavak], vegrehajt: (ctx) => debugKapcsol(ctx, d, false) },
]);

export const arpParancsok = [...konfigParancsok, ...execParancsok, ...debugParancsok];

/** A running-config sorai: a globális statikus ARP-bejegyzések (a mac-cím H.H.H alakban). */
export function arpGlobalisSorok(r) {
  return Object.entries(r.arpTabla).filter(([, b]) => b.statikus)
    .map(([ip, b]) => `arp ${ip} ${b.mac.slice(0, 4)}.${b.mac.slice(4, 8)}.${b.mac.slice(8, 12)} ARPA`);
}

/** A running-config interfész-sorai (arp timeout, no ip proxy-arp). */
export function arpInterfeszSorok(p) {
  const s = [];
  if (p.proxyArp === false) s.push(' no ip proxy-arp');
  if (p.arpIdo != null) s.push(` arp timeout ${p.arpIdo}`);
  return s;
}
