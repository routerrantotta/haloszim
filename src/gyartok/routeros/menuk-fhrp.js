/**
 * MikroTik: VRRP és az IPv6-alapok, ADATKÉNT leírva (ugyanabban az alakban, mint a többi menü – menuk.js):
 *   /interface vrrp   – VRRP-interfész egy fizikai porton (a virtuális címek ide kerülnek: /ip address, /ipv6 address)
 *   /ipv6 address     – IPv6-címek (a VRRP-interfészre a virtuális cím)
 *   /ipv6 route       – statikus IPv6-útvonalak
 * A működés az FHRP-magban van (mag/fhrp.js); a lista → mag szinkron: modell/mikrotik-router.js (mtVrrpSzinkron).
 * A kimenetek FORMÁJA a RouterOS 7-et követi, valódi eszközön nem ellenőrizve (docs/forrasok.md „v0.22”);
 * a súgószövegek saját megfogalmazások.
 */

import { tabla6 } from '../../mag/utvonal.js';
import { ospfValtozott } from '../../mag/ospf.js';
import { interfeszKeres, macSzoveg } from '../../modell/mikrotik.js';
import { mtCimSzinkron } from '../../modell/mikrotik-router.js';
import { fhrpLeiras, vmac } from '../../mag/fhrp.js';
import { ipv6Elemez, ipv6Szoveg, ipv6Halozat } from '../../mag/ipv6.js';
import { l3Portok } from '../../mag/l3.js';
import { KOMMENT, LETILTVA } from './menuk.js';

function valtozott(r) {
  mtCimSzinkron(r);
  ospfValtozott(r);
  if (r.halozat) r.halozat.esemeny({ tipus: 'allapot' });
}

/** RouterOS-időtartam: 1s, 500ms, 1m. */
function idoSzoveg(ms) {
  if (ms % 60000 === 0) return `${ms / 60000}m`;
  if (ms % 1000 === 0) return `${ms / 1000}s`;
  return `${ms}ms`;
}

function idoElemez(v, sw, t) {
  const m = /^(\d+)(ms|s|m)?$/.exec(v);
  if (!m) return { ok: false, hiba: `invalid value for argument ${t.nev}` };
  const n = Number(m[1]) * ({ ms: 1, s: 1000, m: 60000 }[m[2] || 's']);
  if (n < 10 || n > 255000) return { ok: false, hiba: `value of ${t.nev} out of range (10ms..255s)` };
  return { ok: true, ertek: n };
}

const monitorSorok = (parok) => {
  const szel = Math.max(...parok.map(([n]) => n.length));
  return parok.map(([n, v]) => `${n.padStart(szel + 2)}: ${v}`);
};

/** A VRRP-interfészhez tartozó csoport és állapota a magban. */
function allapotKeres(r, e) {
  for (const p of l3Portok(r)) {
    if (!p.fhrp) continue;
    const g = p.fhrp.csoportok.find((x) => x.mtVrrp === e.nev);
    if (g) {
      const fam = g.csalad;
      return { p, g, fam, l: fhrpLeiras(r, p, g, fam) };
    }
  }
  return null;
}

const MASTER = (r, e) => {
  const a = allapotKeres(r, e);
  return !!a && a.l.allapot === 'master';
};

// ---------------------------------------------------------------------------
// /interface vrrp
// ---------------------------------------------------------------------------

export const vrrpLista = {
  lista: true,
  nevMezo: 'name',
  szekcio: '/interface vrrp',
  elemek: (r) => r.vrrpIfek,
  reszletesKiiras: true,
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', mezo: 'nev', sugo: 'A VRRP-interfész neve', alapNev: 'vrrp' },
    {
      nev: 'interface', tipus: 'interfesz', fajtak: ['ether', 'bond', 'vlan'], mezo: 'interfesz', kotelezo: true,
      sugo: 'Melyik fizikai interfészen fusson a VRRP (a LAN felé néző port)',
    },
    { nev: 'vrid', tipus: 'szam', min: 1, max: 255, mezo: 'vrid', alap: 1, sugo: 'A virtuális router azonosítója: a csoport minden tagján ugyanannak kell lennie' },
    { nev: 'priority', tipus: 'szam', min: 1, max: 254, mezo: 'prio', alap: 100, sugo: 'Prioritás: a nagyobb nyer és lesz a master' },
    {
      nev: 'interval', tipus: 'szoveg', mezo: 'interval', alap: '1s', elemez: idoElemez,
      olvas: (e) => idoSzoveg(e.interval), sugo: 'A master milyen időközönként küld hirdetést (a backupok ennek háromszorosáig várnak)',
    },
    {
      nev: 'preemption-mode', tipus: 'bool', mezo: 'preempt', alap: true,
      sugo: 'Átvétel: a nagyobb prioritású router visszaveszi a master szerepet, ha visszatér',
    },
    {
      nev: 'authentication', tipus: 'enum', ertekek: ['none', 'simple', 'ah'], mezo: 'auth', alap: 'none', sugo: 'Hitelesítés a csoport tagjai között',
      ertekSugo: { none: 'nincs (gyári)', simple: 'egyszerű szöveges jelszó (csak VRRPv2-ben)', ah: 'AH (IPsec) hitelesítés' },
    },
    { nev: 'password', tipus: 'szoveg', mezo: 'jelszo', alap: '', sugo: 'A hitelesítés jelszava (a csoport minden tagján azonos)' },
    {
      nev: 'version', tipus: 'szam', min: 2, max: 3, mezo: 'verzio', alap: 3, sugo: 'A VRRP verziója: 2 (csak IPv4) vagy 3 (IPv4 és IPv6) – a csoport tagjain egyeznie kell',
    },
    {
      nev: 'v3-protocol', tipus: 'enum', ertekek: ['ipv4', 'ipv6'], mezo: 'v3proto', alap: 'ipv4', sugo: 'VRRPv3-ban: IPv4- vagy IPv6-csoport (egy interfész egy címcsaládot visz)',
    },
    KOMMENT,
    { ...LETILTVA },
  ],
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => e.letiltva },
    { betu: 'R', nev: 'RUNNING', fn: (e, r) => MASTER(r, e) },
  ],
  oszlopok: [
    { cim: 'NAME', ertek: (e) => e.nev },
    { cim: 'INTERFACE', ertek: (e) => e.interfesz },
    { cim: 'VRID', ertek: (e) => String(e.vrid), jobbra: true },
    { cim: 'PRIORITY', ertek: (e) => String(e.prio), jobbra: true },
  ],
  hozzaad(r, ertekek) {
    let nev = ertekek.name;
    if (!nev) for (let i = 1; !nev || interfeszKeres(r, nev); i++) nev = `vrrp${i}`;
    if (interfeszKeres(r, nev)) return 'failure: already have interface with such name';
    const v = {
      nev, interfesz: ertekek.interface, vrid: 1, prio: 100, interval: 1000, preempt: true, auth: 'none', jelszo: '', verzio: 3, v3proto: 'ipv4', komment: '', letiltva: false,
    };
    r.vrrpIfek.push(v);
    return { elem: v };
  },
  modosit(r, e, ertekek) {
    if (ertekek.name !== undefined && ertekek.name !== e.nev && interfeszKeres(r, ertekek.name)) return 'failure: already have interface with such name';
    const mind = r.vrrpIfek.filter((x) => x !== e);
    const vrid = ertekek.vrid !== undefined ? ertekek.vrid : e.vrid;
    const ifn = ertekek.interface !== undefined ? ertekek.interface : e.interfesz;
    const proto = ertekek['v3-protocol'] !== undefined ? ertekek['v3-protocol'] : e.v3proto;
    if (mind.some((x) => x.interfesz === ifn && x.vrid === vrid && x.v3proto === proto)) return 'failure: already have such vrrp interface (same interface, vrid and protocol)';
    if (ertekek.authentication === 'simple' && (ertekek.version !== undefined ? ertekek.version : e.verzio) === 3) return 'failure: simple authentication is available only with version=2';
    return null;
  },
  torol(r, e) {
    // A rajta lévő címek is megszűnnek (a RouterOS is törli őket az interfésszel együtt).
    r.ipCimek = r.ipCimek.filter((x) => x.interfesz !== e.nev);
    r.ipv6Cimek = r.ipv6Cimek.filter((x) => x.interfesz !== e.nev);
    r.vrrpIfek = r.vrrpIfek.filter((x) => x !== e);
  },
  utana: valtozott,
  reszletek(r, e) {
    const csalad = e.verzio === 3 && e.v3proto === 'ipv6' ? 6 : 4;
    const mac = `00005e000${csalad === 6 ? 2 : 1}${e.vrid.toString(16).padStart(2, '0')}`;
    const sor = [['name', `"${e.nev}"`], ['mtu', '1500'], ['mac-address', macSzoveg(mac)], ['arp', 'enabled'], ['arp-timeout', 'auto'],
      ['interface', e.interfesz], ['group-authority', 'none'], ['interval', idoSzoveg(e.interval)], ['vrid', String(e.vrid)], ['priority', String(e.prio)],
      ['preemption-mode', e.preempt ? 'yes' : 'no'], ['authentication', e.auth], ['password', `"${e.jelszo}"`], ['version', String(e.verzio)]];
    if (e.verzio === 3) sor.push(['v3-protocol', e.v3proto]);
    sor.push(['sync-connection-tracking', 'no']);
    return sor;
  },
  monitor(r, e) {
    const a = allapotKeres(r, e);
    if (!a) return monitorSorok([['state', 'disabled']]);
    const { l } = a;
    const master = (l.masterIp === 'local' ? (l.en || '') : (l.masterIp || '')).toLowerCase();
    return monitorSorok([['master', master || 'none'], ['backup', l.allapot === 'backup' ? 'yes' : 'no']]);
  },
};

// ---------------------------------------------------------------------------
// /ipv6 address
// ---------------------------------------------------------------------------

function cim6Elemez(v, sw, t) {
  const m = /^([^/]+)(?:\/(\d{1,3}))?$/.exec(v);
  const c = m && ipv6Elemez(m[1]);
  const hossz = m && m[2] !== undefined ? Number(m[2]) : 128;
  if (!c || hossz > 128) return { ok: false, hiba: `invalid value for argument ${t.nev}` };
  return { ok: true, ertek: { cim: ipv6Szoveg(c), hossz } };
}

export const ipv6AddressLista = {
  lista: true,
  nevMezo: null,
  szekcio: '/ipv6 address',
  elemek: (r) => r.ipv6Cimek,
  tulajdonsagok: [
    {
      nev: 'address', tipus: 'cim6', kotelezo: true, elemez: cim6Elemez, sugo: 'Az IPv6-cím előtaghosszal, pl. 2001:db8:10::2/64',
      olvas: (e) => `${e.cim.toLowerCase()}/${e.hossz}`,
      ir: (e, v) => { e.cim = v.cim; e.hossz = v.hossz; },
    },
    {
      nev: 'interface', tipus: 'interfesz', fajtak: ['ether', 'bond', 'vlan', 'vrrp'], mezo: 'interfesz', kotelezo: true,
      sugo: 'Melyik interfészen legyen a cím (VRRP-nél a vrrp-interfészen: ez a virtuális cím)',
    },
    KOMMENT,
    LETILTVA,
  ],
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => e.letiltva, csakHaVan: true },
    { betu: 'D', nev: 'DYNAMIC', fn: () => false },
    { betu: 'G', nev: 'GLOBAL', fn: (e) => !/^fe80/i.test(e.cim) },
  ],
  oszlopok: [
    { cim: 'ADDRESS', ertek: (e) => `${e.cim.toLowerCase()}/${e.hossz}` },
    { cim: 'INTERFACE', ertek: (e) => e.interfesz },
    { cim: 'ADVERTISE', ertek: () => 'yes' },
  ],
  hozzaad(r, ertekek) {
    const c = { cim: ertekek.address.cim, hossz: ertekek.address.hossz, interfesz: ertekek.interface, komment: '', letiltva: false };
    if (r.ipv6Cimek.some((x) => x.cim === c.cim && x.interfesz === c.interfesz)) return 'failure: already have such address';
    r.ipv6Cimek.push(c);
    return { elem: c };
  },
  torol(r, e) {
    r.ipv6Cimek = r.ipv6Cimek.filter((x) => x !== e);
  },
  utana: valtozott,
};

// ---------------------------------------------------------------------------
// /ipv6 route
// ---------------------------------------------------------------------------

function elotag6Elemez(v, sw, t) {
  const m = /^(.+)\/(\d{1,3})$/.exec(v);
  const c = m && ipv6Elemez(m[1]);
  if (!c || Number(m[2]) > 128) return { ok: false, hiba: `invalid value for argument ${t.nev}` };
  return { ok: true, ertek: `${ipv6Szoveg(ipv6Halozat(c, Number(m[2]))).toLowerCase()}/${m[2]}` };
}

function atjaro6Elemez(v, sw, t) {
  const [cim, ifn] = v.split('%');
  if (ipv6Elemez(cim)) {
    if (ifn && !interfeszKeres(sw, ifn)) return { ok: false, hiba: `input does not match any value of ${t.nev}` };
    return { ok: true, ertek: `${ipv6Szoveg(ipv6Elemez(cim)).toLowerCase()}${ifn ? `%${ifn}` : ''}` };
  }
  return interfeszKeres(sw, v) ? { ok: true, ertek: v } : { ok: false, hiba: `input does not match any value of ${t.nev}` };
}

export const ipv6RouteLista = {
  lista: true,
  nevMezo: null,
  szekcio: '/ipv6 route',
  dinamikusSzamNelkul: true,
  elemek: (r) => [
    ...tabla6(r).filter((e) => e.kod === 'O' && !e.osszeg).map((e) => ({
      dst: `${ipv6Szoveg(e.halozat)}/${e.hossz}`, gateway: e.utak.map((u) => `${ipv6Szoveg(u.kovetkezo)}%${u.port}`).join(','), tav: 110, _dinamikus: true,
    })),
    ...r.mtUtak6,
  ],
  tulajdonsagok: [
    { nev: 'dst-address', tipus: 'cim6', kotelezo: true, elemez: elotag6Elemez, mezo: 'dst', sugo: 'A célhálózat előtaghosszal, pl. 2001:db8:20::/64' },
    {
      nev: 'gateway', tipus: 'atjaro6', kotelezo: true, elemez: atjaro6Elemez, mezo: 'gateway',
      sugo: 'Merre: a következő ugrás IPv6-címe (link-local címnél %interfész), vagy az interfész neve',
    },
    {
      nev: 'distance', tipus: 'nev', alap: 1, sugo: 'Adminisztratív távolság: tartalék útvonalhoz nagyobb szám (alap: 1)',
      elemez: (v) => (/^\d+$/.test(v) && v >= 1 && v <= 255 ? { ok: true, ertek: v } : { ok: false, hiba: 'value of distance out of range (1..255)' }),
      olvas: (e) => String(e.tav === undefined ? 1 : e.tav),
      ir: (e, v) => { e.tav = Number(v); },
    },
    KOMMENT,
    LETILTVA,
  ],
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => !!e.letiltva, csakHaVan: true },
    { betu: 'D', nev: 'DYNAMIC', fn: (e) => !!e._dinamikus, csakHaVan: true },
    { betu: 'o', nev: 'OSPF', fn: (e) => !!e._dinamikus, csakHaVan: true },
    { betu: 'S', nev: 'STATIC', fn: (e) => !e._dinamikus },
  ],
  oszlopok: [
    { cim: 'DST-ADDRESS', ertek: (e) => e.dst.toLowerCase() },
    { cim: 'GATEWAY', ertek: (e) => e.gateway.toLowerCase() },
    { cim: 'DISTANCE', ertek: (e) => String(e.tav === undefined ? 1 : e.tav), jobbra: true },
  ],
  hozzaad(r) {
    const u = { dst: '', gateway: '', komment: '', letiltva: false };
    r.mtUtak6.push(u);
    return { elem: u };
  },
  torol(r, e) {
    r.mtUtak6 = r.mtUtak6.filter((x) => x !== e);
  },
  utana: valtozott,
};

export { vmac };
