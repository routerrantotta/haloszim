/**
 * BGP-parancsok (konfiguráció és exec).
 *
 * Globális konfiguráció:
 *   router bgp <1-4294967295>            → (config-router)#   [konfig-bgp]
 * A folyamat almódjában:
 *   bgp router-id <A.B.C.D>, bgp log-neighbor-changes,
 *   neighbor <cím> remote-as <AS> | shutdown | description <szöveg>, no neighbor <cím>,
 *   neighbor <cím> update-source <interfész> | next-hop-self | route-map <név> in,
 *   network <cím> [mask <maszk>]
 *   neighbor <cím> route-map <név> out
 * Szűrők:
 *   ip prefix-list <név> [seq <n>] permit|deny <cím/hossz> [ge <n>] [le <n>], ip as-path access-list <n> permit|deny <minta>,
 *   route-map <név> [permit|deny] [sorszám] → (config-route-map)#: match ip address prefix-list <név…>, match as-path <n…>,
 *   set local-preference <n> | metric <n> | as-path prepend <AS…>; show route-map, show ip prefix-list, show ip as-path-access-list
 * Exec:
 *   show ip bgp [<hálózat> [<maszk>]], show ip bgp summary, show ip bgp neighbors [<cím>
 *   [advertised-routes | routes | received-routes]], show ip route bgp (a router-exec.js-ben),
 *   clear ip bgp * | <cím> [soft], debug ip bgp [updates]
 *
 * A hibaüzenetek formája a valódi eszközt követi (docs/forrasok.md), a súgószövegek saját szövegek.
 */

import { SZO } from './alap.js';
import { ujBgp } from '../../../modell/router.js';
import { bgpValtozott, bgpTorol } from '../../../mag/bgp.js';
import { ipSzam, ipSzoveg, prefixHossz, osztalyos, ervenyesMaszk, halozatSzam } from '../../../mag/ip.js';
import {
  showIpBgp, showIpBgpHalozat, showIpBgpSummary, showIpBgpNeighbors, showIpBgpNeighborUtak, showRouteMap,
  showPrefixList, showAsPathListak,
} from '../kimenetek/bgp.js';
import { prefixBont, ciscoRegex } from '../../../mag/bgp-szabaly.js';

const EXEC = ['felhasznalo', 'priv'];
const BGP_MOD = ['konfig-bgp'];
const ROUTER = { szo: 'router', sugo: 'Forgalomirányító protokoll indítása / beállítása' };
const BGP = { szo: 'bgp', sugo: 'BGP (Border Gateway Protocol) – útválasztás autonóm rendszerek között' };
const AS = { param: 'szam', kulcs: 'as', min: 1, max: 4294967295, nev: '<1-4294967295>', sugo: 'Az autonóm rendszer (AS) száma' };
const NEIGHBOR = { szo: 'neighbor', sugo: 'Egy BGP-szomszéd (peer) beállítása' };
const CIM = { param: 'ipv4', kulcs: 'cim', sugo: 'A szomszéd IP-címe' };
const NETWORK = { szo: 'network', sugo: 'Saját hálózat hirdetése BGP-ben (csak ha pontosan így van a routing táblában)' };
const SHOW = { szo: 'show', sugo: 'Információk megjelenítése az eszközről' };
const IP = { szo: 'ip', sugo: 'IPv4-információk' };

/** Változás után: a BGP igazodik, a rajz frissül. */
function valtozott(ctx) {
  bgpValtozott(ctx.eszkoz);
  if (ctx.eszkoz.halozat) ctx.eszkoz.halozat.esemeny({ tipus: 'allapot' });
}

function szomszed(ctx, cim) {
  return ctx.eszkoz.bgp.szomszedok.find((n) => n.cim === cim);
}

/** A szomszédhoz előbb a remote-as kell. */
function nincsMeg(ctx) {
  ctx.kiir('% Specify remote-as or peer-group commands first');
}

const UPDATE_SOURCE = { szo: 'update-source', sugo: 'A BGP-kapcsolat forrásinterfésze (iBGP-nél jellemzően a loopback)' };
const NHS = { szo: 'next-hop-self', sugo: 'NEXT_HOP-ként a saját címünket hirdetjük ennek a szomszédnak' };
const ROUTE_MAP = { szo: 'route-map', sugo: 'Szűrő / módosító szabályrendszer' };
const RM_NEV = { param: 'szo', kulcs: 'nev', nev: 'WORD', sugo: 'A route-map neve' };

/** Egy meglévő szomszéd beállítása. */
function beallit(ctx, cim, fn) {
  const n = szomszed(ctx, cim);
  if (!n) return nincsMeg(ctx);
  fn(n);
  valtozott(ctx);
  return undefined;
}

// ---------------------------------------------------------------------------
// Route-map
// ---------------------------------------------------------------------------

/** A route-map bejegyzés létrehozása / megnyitása. */
function routeMapNyit(ctx, nev, muvelet = 'permit', sorszam = 10) {
  const r = ctx.eszkoz;
  if (!r.routeMaps) r.routeMaps = {};
  const lista = r.routeMaps[nev] || (r.routeMaps[nev] = []);
  let b = lista.find((x) => x.sorszam === sorszam);
  if (!b) {
    lista.push((b = { sorszam, muvelet, localPref: null, med: null, prepend: [], prefixListak: [], asPathok: [] }));
    lista.sort((x, y) => x.sorszam - y.sorszam);
  }
  b.muvelet = muvelet;
  ctx.modValt('konfig-routemap', { routeMap: nev, sorszam });
  valtozott(ctx);
}

const SORSZAM = { param: 'szam', kulcs: 'sorszam', min: 0, max: 65535, nev: '<0-65535>', sugo: 'A bejegyzés sorszáma' };
const PERMIT = { szo: 'permit', sugo: 'Az illeszkedő utakat elfogadja (és módosítja)' };
const DENY = { szo: 'deny', sugo: 'Az illeszkedő utakat eldobja' };
const SET = { szo: 'set', sugo: 'Az út tulajdonságának módosítása' };
const LOCPREF = { szo: 'local-preference', sugo: 'LOCAL_PREF: a nagyobb nyer (alapból 100)' };

const SHOW_ = { szo: 'show', sugo: 'Információk megjelenítése az eszközről' };

/** Az éppen szerkesztett bejegyzés. */
function aktualis(ctx) {
  const { routeMap, sorszam } = ctx.kontextus;
  return ((ctx.eszkoz.routeMaps || {})[routeMap] || []).find((x) => x.sorszam === sorszam);
}

/** Az éppen szerkesztett bejegyzés módosítása. */
function bejegyzes(ctx, fn) {
  const b = aktualis(ctx);
  if (b) fn(b);
  valtozott(ctx);
}

const MATCH = { szo: 'match', sugo: 'Feltétel: melyik utakra érvényes a bejegyzés' };
const MATCH_IP = [MATCH, { szo: 'ip', sugo: 'IPv4' }, { szo: 'address', sugo: 'A hirdetett hálózat' }, { szo: 'prefix-list', sugo: 'Prefix-lista alapján' }];
const MATCH_AS = [MATCH, { szo: 'as-path', sugo: 'AS_PATH-lista alapján' }];
const MED = { szo: 'metric', sugo: 'MED: a szomszéd AS-nek adott javaslat (a kisebb nyer)' };
const PREPEND = [SET, { szo: 'as-path', sugo: 'Az AS_PATH módosítása' }, { szo: 'prepend', sugo: 'AS-számok hozzáfűzése az út elejére' }];
const sorParam = (sugo, nev) => ({ param: 'sor', kulcs: 'sor', nev, sugo });
const szavakra = (sor) => sor.trim().split(/\s+/);
const HIBAS = '% Invalid input detected.';

const szuroParancsok = [
  { modok: ['konfig-routemap'], szavak: [...MATCH_IP, sorParam('A prefix-listák neve(i)', 'WORD')],
    vegrehajt: (ctx, { sor }) => bejegyzes(ctx, (b) => { b.prefixListak = [...new Set([...b.prefixListak, ...szavakra(sor)])]; }) },
  { modok: ['konfig-routemap'], szavak: [SZO.no, ...MATCH_IP], vegrehajt: (ctx) => bejegyzes(ctx, (b) => { b.prefixListak = []; }) },
  { modok: ['konfig-routemap'], szavak: [...MATCH_AS, sorParam('Az as-path access-list száma(i)', '<1-500>')],
    vegrehajt(ctx, { sor }) {
      const szamok = szavakra(sor).map(Number);
      if (!szamok.every((n) => Number.isInteger(n) && n >= 1 && n <= 500)) return ctx.kiir(HIBAS);
      return bejegyzes(ctx, (b) => { b.asPathok = [...new Set([...b.asPathok, ...szamok])]; });
    } },
  { modok: ['konfig-routemap'], szavak: [SZO.no, ...MATCH_AS], vegrehajt: (ctx) => bejegyzes(ctx, (b) => { b.asPathok = []; }) },
  { modok: ['konfig-routemap'], szavak: [SET, MED, { param: 'szam', kulcs: 'ertek', min: 0, max: 4294967295, nev: '<0-4294967295>', sugo: 'A MED értéke' }],
    vegrehajt: (ctx, { ertek }) => bejegyzes(ctx, (b) => { b.med = ertek; }) },
  { modok: ['konfig-routemap'], szavak: [SZO.no, SET, MED], vegrehajt: (ctx) => bejegyzes(ctx, (b) => { b.med = null; }) },
  { modok: ['konfig-routemap'], szavak: [...PREPEND, sorParam('AS-számok, pl. 65000 65000', '<1-4294967295>')],
    vegrehajt(ctx, { sor }) {
      const szamok = szavakra(sor).map(Number);
      if (!szamok.every((n) => Number.isInteger(n) && n >= 1 && n <= 4294967295)) return ctx.kiir(HIBAS);
      return bejegyzes(ctx, (b) => { b.prepend = szamok; });
    } },
  { modok: ['konfig-routemap'], szavak: [SZO.no, ...PREPEND], vegrehajt: (ctx) => bejegyzes(ctx, (b) => { b.prepend = []; }) },
  {
    modok: ['konfig'],
    szavak: [{ szo: 'ip', sugo: 'IPv4' }, { szo: 'prefix-list', sugo: 'Hálózatok listája szűréshez' }, { param: 'szo', kulcs: 'nev', nev: 'WORD', sugo: 'A lista neve' },
      sorParam('[seq <n>] permit|deny <cím/hossz> [ge <n>] [le <n>]', 'LINE')],
    vegrehajt(ctx, { nev, sor }) {
      const m = /^(?:seq\s+(\d+)\s+)?(permit|deny)\s+(\S+)(?:\s+ge\s+(\d+))?(?:\s+le\s+(\d+))?$/.exec(sor.trim());
      const p = m && prefixBont(m[3]);
      if (!p) return ctx.kiir(HIBAS);
      const ge = m[4] === undefined ? null : Number(m[4]);
      const le = m[5] === undefined ? null : Number(m[5]);
      if ((ge !== null && (ge <= p.hossz || ge > 32)) || (le !== null && (le <= p.hossz || le > 32 || (ge !== null && le < ge)))) {
        return ctx.kiir(`% Invalid prefix range for ${m[3]}, make sure: len < ge-value <= le-value`);
      }
      const r = ctx.eszkoz;
      if (!r.prefixListak) r.prefixListak = {};
      const lista = r.prefixListak[nev] || (r.prefixListak[nev] = []);
      const sorszam = m[1] ? Number(m[1]) : (lista.length ? lista[lista.length - 1].sorszam + 5 : 5);
      const uj = { sorszam, muvelet: m[2], halozat: p.halozat, hossz: p.hossz, ge, le };
      r.prefixListak[nev] = [...lista.filter((x) => x.sorszam !== sorszam), uj].sort((x, y) => x.sorszam - y.sorszam);
      return valtozott(ctx);
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, { szo: 'ip', sugo: 'IPv4' }, { szo: 'prefix-list', sugo: 'A lista törlése' }, sorParam('A lista neve [seq <n>]', 'WORD')],
    vegrehajt(ctx, { sor }) {
      const [nev, ...tobbi] = szavakra(sor);
      const listak = ctx.eszkoz.prefixListak || {};
      const m = /^seq (\d+)/.exec(tobbi.join(' '));
      if (m && listak[nev]) listak[nev] = listak[nev].filter((x) => x.sorszam !== Number(m[1]));
      if (!m || !listak[nev]?.length) delete listak[nev];
      valtozott(ctx);
    },
  },
  {
    modok: ['konfig'],
    szavak: [{ szo: 'ip', sugo: 'IPv4' }, { szo: 'as-path', sugo: 'AS_PATH-szűrő' }, { szo: 'access-list', sugo: 'AS_PATH-lista' },
      { param: 'szam', kulcs: 'szam', min: 1, max: 500, nev: '<1-500>', sugo: 'A lista száma' }, sorParam('permit|deny <reguláris kifejezés>', 'LINE')],
    vegrehajt(ctx, { szam, sor }) {
      const m = /^(permit|deny)\s+(\S+)$/.exec(sor.trim());
      if (!m || !ciscoRegex(m[2])) return ctx.kiir(HIBAS);
      const r = ctx.eszkoz;
      if (!r.asPathListak) r.asPathListak = {};
      const lista = r.asPathListak[szam] || (r.asPathListak[szam] = []);
      if (!lista.some((x) => x.muvelet === m[1] && x.minta === m[2])) lista.push({ muvelet: m[1], minta: m[2] });
      return valtozott(ctx);
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, { szo: 'ip', sugo: 'IPv4' }, { szo: 'as-path', sugo: 'AS_PATH-szűrő' }, { szo: 'access-list', sugo: 'A lista törlése' },
      { param: 'szam', kulcs: 'szam', min: 1, max: 500, nev: '<1-500>', sugo: 'A lista száma' }],
    vegrehajt(ctx, { szam }) {
      if (ctx.eszkoz.asPathListak) delete ctx.eszkoz.asPathListak[szam];
      valtozott(ctx);
    },
  },
  { modok: EXEC, szavak: [SHOW_, { szo: 'ip', sugo: 'IPv4-információk' }, { szo: 'prefix-list', sugo: 'A prefix-listák' }], lapozhato: true,
    vegrehajt: (ctx) => ctx.kiir(...showPrefixList(ctx.eszkoz)) },
  { modok: EXEC, szavak: [SHOW_, { szo: 'ip', sugo: 'IPv4-információk' }, { szo: 'as-path-access-list', sugo: 'Az AS_PATH-listák' }], lapozhato: true,
    vegrehajt: (ctx) => ctx.kiir(...showAsPathListak(ctx.eszkoz)) },
];

const routeMapParancsok = [
  { modok: ['konfig'], szavak: [ROUTE_MAP, RM_NEV], vegrehajt: (ctx, e) => routeMapNyit(ctx, e.nev) },
  { modok: ['konfig'], szavak: [ROUTE_MAP, RM_NEV, PERMIT], vegrehajt: (ctx, e) => routeMapNyit(ctx, e.nev, 'permit') },
  { modok: ['konfig'], szavak: [ROUTE_MAP, RM_NEV, DENY], vegrehajt: (ctx, e) => routeMapNyit(ctx, e.nev, 'deny') },
  { modok: ['konfig'], szavak: [ROUTE_MAP, RM_NEV, PERMIT, SORSZAM], vegrehajt: (ctx, e) => routeMapNyit(ctx, e.nev, 'permit', e.sorszam) },
  { modok: ['konfig'], szavak: [ROUTE_MAP, RM_NEV, DENY, SORSZAM], vegrehajt: (ctx, e) => routeMapNyit(ctx, e.nev, 'deny', e.sorszam) },
  {
    modok: ['konfig'],
    szavak: [SZO.no, ROUTE_MAP, RM_NEV],
    vegrehajt(ctx, { nev }) {
      if (ctx.eszkoz.routeMaps) delete ctx.eszkoz.routeMaps[nev];
      valtozott(ctx);
    },
  },
  {
    modok: ['konfig-routemap'],
    szavak: [SET, LOCPREF, { param: 'szam', kulcs: 'ertek', min: 0, max: 4294967295, nev: '<0-4294967295>', sugo: 'A LOCAL_PREF értéke' }],
    vegrehajt(ctx, { ertek }) {
      const b = aktualis(ctx);
      if (b) b.localPref = ertek;
      valtozott(ctx);
    },
  },
  {
    modok: ['konfig-routemap'],
    szavak: [SZO.no, SET, LOCPREF],
    vegrehajt(ctx) {
      const b = aktualis(ctx);
      if (b) b.localPref = null;
      valtozott(ctx);
    },
  },
  {
    modok: EXEC,
    szavak: [{ szo: 'show', sugo: 'Információk megjelenítése az eszközről' }, { ...ROUTE_MAP, sugo: 'A route-mapek' }],
    lapozhato: true,
    vegrehajt: (ctx) => ctx.kiir(...showRouteMap(ctx.eszkoz)),
  },
];

// ---------------------------------------------------------------------------
// A folyamat indítása és törlése
// ---------------------------------------------------------------------------

const folyamatParancsok = [
  {
    modok: ['konfig'],
    szavak: [ROUTER, BGP, AS],
    vegrehajt(ctx, { as }) {
      const r = ctx.eszkoz;
      if (r.bgp && r.bgp.as !== as) {
        ctx.kiir(`BGP is already running; AS is ${r.bgp.as}`);
        return undefined;
      }
      if (!r.bgp) r.bgp = ujBgp(as);
      ctx.modValt('konfig-bgp', { bgp: as });
      valtozott(ctx);
      return undefined;
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, ROUTER, { ...BGP, sugo: 'A BGP-folyamat törlése (minden szomszédság bomlik)' }, AS],
    vegrehajt(ctx, { as }) {
      const r = ctx.eszkoz;
      if (!r.bgp || r.bgp.as !== as) return;
      r.bgp = null;
      valtozott(ctx);
    },
  },
];

// ---------------------------------------------------------------------------
// A folyamat almódja
// ---------------------------------------------------------------------------

/** A network parancs hálózata: maszk nélkül az osztályos maszk. */
function halozatBol(cim, maszk) {
  const n = ipSzam(cim);
  const hossz = maszk ? prefixHossz(maszk) : osztalyos(n).hossz;
  return { cim: ipSzoveg(halozatSzam(n, hossz)), hossz };
}

const almodParancsok = [
  {
    modok: BGP_MOD,
    szavak: [{ szo: 'bgp', sugo: 'BGP-beállítás' }, { szo: 'router-id', sugo: 'A router azonosítója (router ID) kézzel' },
      { param: 'ipv4', kulcs: 'rid', sugo: 'Router ID IP-cím alakban, pl. 1.1.1.1' }],
    vegrehajt(ctx, { rid }) {
      if (rid === '0.0.0.0') {
        ctx.kiir('% Invalid router-id');
        return;
      }
      ctx.eszkoz.bgp.routerId = rid;
      valtozott(ctx);
    },
  },
  {
    modok: BGP_MOD,
    szavak: [SZO.no, { szo: 'bgp', sugo: 'BGP-beállítás' }, { szo: 'router-id', sugo: 'Vissza az automatikus router ID-ra' }],
    vegrehajt(ctx) {
      ctx.eszkoz.bgp.routerId = '';
      valtozott(ctx);
    },
  },
  {
    modok: BGP_MOD,
    szavak: [{ szo: 'bgp', sugo: 'BGP-beállítás' }, { szo: 'log-neighbor-changes', sugo: 'Naplóüzenet a szomszédság felépülésekor és bomlásakor (gyárilag be)' }],
    vegrehajt(ctx) {
      ctx.eszkoz.bgp.naplo = true;
    },
  },
  {
    modok: BGP_MOD,
    szavak: [SZO.no, { szo: 'bgp', sugo: 'BGP-beállítás' }, { szo: 'log-neighbor-changes', sugo: 'Ne legyen naplóüzenet a szomszédságváltozásról' }],
    vegrehajt(ctx) {
      ctx.eszkoz.bgp.naplo = false;
    },
  },
  {
    modok: BGP_MOD,
    szavak: [NEIGHBOR, CIM, { szo: 'remote-as', sugo: 'A szomszéd autonóm rendszere (ezzel jön létre a szomszéd)' },
      { ...AS, sugo: 'A szomszéd AS-száma (ha ugyanaz, mint a miénk: iBGP, ha más: eBGP)' }],
    vegrehajt(ctx, { cim, as }) {
      if (ctx.eszkoz.portok.some((p) => p.ip === cim)) {
        ctx.kiir('% Cannot configure the local system as neighbor');
        return;
      }
      const n = szomszed(ctx, cim);
      if (n) n.remoteAs = as;
      else ctx.eszkoz.bgp.szomszedok.push({ cim, remoteAs: as, leallitva: false, leiras: '' });
      valtozott(ctx);
    },
  },
  {
    modok: BGP_MOD,
    szavak: [NEIGHBOR, CIM, { szo: 'shutdown', sugo: 'A szomszédság lekapcsolása (a beállítás megmarad)' }],
    vegrehajt(ctx, { cim }) {
      const n = szomszed(ctx, cim);
      if (!n) return nincsMeg(ctx);
      n.leallitva = true;
      valtozott(ctx);
      return undefined;
    },
  },
  {
    modok: BGP_MOD,
    szavak: [SZO.no, NEIGHBOR, CIM, { szo: 'shutdown', sugo: 'A szomszédság visszakapcsolása' }],
    vegrehajt(ctx, { cim }) {
      const n = szomszed(ctx, cim);
      if (!n) return nincsMeg(ctx);
      n.leallitva = false;
      valtozott(ctx);
      return undefined;
    },
  },
  {
    modok: BGP_MOD,
    szavak: [NEIGHBOR, CIM, { szo: 'description', sugo: 'Szöveges leírás a szomszédhoz' },
      { param: 'sor', kulcs: 'szoveg', nev: 'LINE', sugo: 'A leírás (legfeljebb 80 karakter)' }],
    vegrehajt(ctx, { cim, szoveg }) {
      const n = szomszed(ctx, cim);
      if (!n) return nincsMeg(ctx);
      n.leiras = szoveg.slice(0, 80);
      return undefined;
    },
  },
  {
    modok: BGP_MOD,
    szavak: [SZO.no, NEIGHBOR, CIM, { szo: 'description', sugo: 'A leírás törlése' }],
    vegrehajt(ctx, { cim }) {
      const n = szomszed(ctx, cim);
      if (n) n.leiras = '';
    },
  },
  {
    modok: BGP_MOD,
    szavak: [NEIGHBOR, CIM, UPDATE_SOURCE, { param: 'interfesz', kulcs: 'interfesz', sugo: 'Melyik interfész címéről beszéljen (pl. loopback0)' }],
    vegrehajt: (ctx, { cim, interfesz }) => beallit(ctx, cim, (n) => { n.updateSource = interfesz; }),
  },
  {
    modok: BGP_MOD,
    szavak: [SZO.no, NEIGHBOR, CIM, UPDATE_SOURCE],
    vegrehajt: (ctx, { cim }) => beallit(ctx, cim, (n) => { n.updateSource = ''; }),
  },
  {
    modok: BGP_MOD,
    szavak: [NEIGHBOR, CIM, NHS],
    vegrehajt: (ctx, { cim }) => beallit(ctx, cim, (n) => { n.nextHopSelf = true; }),
  },
  {
    modok: BGP_MOD,
    szavak: [SZO.no, NEIGHBOR, CIM, NHS],
    vegrehajt: (ctx, { cim }) => beallit(ctx, cim, (n) => { n.nextHopSelf = false; }),
  },
  {
    modok: BGP_MOD,
    szavak: [NEIGHBOR, CIM, ROUTE_MAP, RM_NEV, { szo: 'in', sugo: 'A szomszédtól bejövő utakra' }],
    vegrehajt: (ctx, { cim, nev }) => beallit(ctx, cim, (n) => { n.routeMapBe = nev; }),
  },
  {
    modok: BGP_MOD,
    szavak: [SZO.no, NEIGHBOR, CIM, ROUTE_MAP, RM_NEV, { szo: 'in', sugo: 'A bejövő irány' }],
    vegrehajt: (ctx, { cim }) => beallit(ctx, cim, (n) => { n.routeMapBe = ''; }),
  },
  {
    modok: BGP_MOD,
    szavak: [NEIGHBOR, CIM, ROUTE_MAP, RM_NEV, { szo: 'out', sugo: 'A szomszédnak küldött utakra' }],
    vegrehajt: (ctx, { cim, nev }) => beallit(ctx, cim, (n) => { n.routeMapKi = nev; }),
  },
  {
    modok: BGP_MOD,
    szavak: [SZO.no, NEIGHBOR, CIM, ROUTE_MAP, RM_NEV, { szo: 'out', sugo: 'A kimenő irány' }],
    vegrehajt: (ctx, { cim }) => beallit(ctx, cim, (n) => { n.routeMapKi = ''; }),
  },
  {
    modok: BGP_MOD,
    szavak: [SZO.no, NEIGHBOR, { ...CIM, sugo: 'A törlendő szomszéd címe (minden beállításával együtt)' }],
    vegrehajt(ctx, { cim }) {
      const b = ctx.eszkoz.bgp;
      b.szomszedok = b.szomszedok.filter((n) => n.cim !== cim);
      valtozott(ctx);
    },
  },
  {
    modok: BGP_MOD,
    szavak: [SZO.no, NEIGHBOR, CIM, { szo: 'remote-as', sugo: 'A szomszéd törlése' }, AS],
    vegrehajt(ctx, { cim }) {
      const b = ctx.eszkoz.bgp;
      b.szomszedok = b.szomszedok.filter((n) => n.cim !== cim);
      valtozott(ctx);
    },
  },
  {
    modok: BGP_MOD,
    szavak: [NETWORK, { param: 'ipv4', kulcs: 'cim', sugo: 'A hálózat címe (maszk nélkül az osztályos maszkkal)' }],
    vegrehajt(ctx, { cim }) {
      const n = halozatBol(cim, null);
      const b = ctx.eszkoz.bgp;
      if (!b.halozatok.some((x) => x.cim === n.cim && x.hossz === n.hossz)) b.halozatok.push(n);
      valtozott(ctx);
    },
  },
  {
    modok: BGP_MOD,
    szavak: [NETWORK, { param: 'ipv4', kulcs: 'cim', sugo: 'A hálózat címe' }, { szo: 'mask', sugo: 'A hálózat maszkja – ennek is pontosan egyeznie kell a routing táblával' },
      { param: 'ipv4', kulcs: 'maszk', sugo: 'Alhálózati maszk, pl. 255.255.255.0' }],
    vegrehajt(ctx, { cim, maszk }) {
      if (!ervenyesMaszk(maszk)) {
        ctx.kiir('% Invalid mask');
        return;
      }
      const n = halozatBol(cim, maszk);
      const b = ctx.eszkoz.bgp;
      if (!b.halozatok.some((x) => x.cim === n.cim && x.hossz === n.hossz)) b.halozatok.push(n);
      valtozott(ctx);
    },
  },
  {
    modok: BGP_MOD,
    szavak: [SZO.no, NETWORK, { param: 'ipv4', kulcs: 'cim', sugo: 'A hálózat címe' }],
    vegrehajt(ctx, { cim }) {
      const n = halozatBol(cim, null);
      const b = ctx.eszkoz.bgp;
      b.halozatok = b.halozatok.filter((x) => !(x.cim === n.cim && x.hossz === n.hossz));
      valtozott(ctx);
    },
  },
  {
    modok: BGP_MOD,
    szavak: [SZO.no, NETWORK, { param: 'ipv4', kulcs: 'cim', sugo: 'A hálózat címe' }, { szo: 'mask', sugo: 'A hálózat maszkja' },
      { param: 'ipv4', kulcs: 'maszk', sugo: 'Alhálózati maszk' }],
    vegrehajt(ctx, { cim, maszk }) {
      const n = halozatBol(cim, ervenyesMaszk(maszk) ? maszk : null);
      const b = ctx.eszkoz.bgp;
      b.halozatok = b.halozatok.filter((x) => !(x.cim === n.cim && x.hossz === n.hossz));
      valtozott(ctx);
    },
  },
];

// ---------------------------------------------------------------------------
// Exec: show, clear, debug
// ---------------------------------------------------------------------------

function lista(modok, szavak, fn) {
  return { modok, szavak, lapozhato: true, vegrehajt: (ctx, e) => ctx.kiir(...fn(ctx.eszkoz, e)) };
}

const BGP_SHOW = { szo: 'bgp', sugo: 'A BGP-tábla és a BGP-szomszédok' };
const NEIGHBORS = { szo: 'neighbors', sugo: 'A szomszédok részletes adatai' };

const showParancsok = [
  lista(EXEC, [SHOW, IP, BGP_SHOW], (r) => showIpBgp(r)),
  lista(EXEC, [SHOW, IP, BGP_SHOW, { param: 'ipv4', kulcs: 'cim', sugo: 'Egy hálózat minden útja részletesen' }], (r, e) => showIpBgpHalozat(r, e.cim, null)),
  lista(EXEC, [SHOW, IP, BGP_SHOW, { param: 'ipv4', kulcs: 'cim', sugo: 'A hálózat címe' }, { param: 'ipv4', kulcs: 'maszk', sugo: 'A hálózat maszkja' }],
    (r, e) => showIpBgpHalozat(r, e.cim, e.maszk)),
  lista(EXEC, [SHOW, IP, BGP_SHOW, { szo: 'summary', sugo: 'Összefoglaló: a szomszédok állapota és a kapott hálózatok száma' }], (r) => showIpBgpSummary(r)),
  lista(EXEC, [SHOW, IP, BGP_SHOW, NEIGHBORS], (r) => showIpBgpNeighbors(r)),
  lista(EXEC, [SHOW, IP, BGP_SHOW, NEIGHBORS, { param: 'ipv4', kulcs: 'cim', sugo: 'A szomszéd címe' }], (r, e) => showIpBgpNeighbors(r, e.cim)),
  ...[
    ['advertised-routes', 'Amit a router ennek a szomszédnak hirdet'],
    ['routes', 'Amit a router ettől a szomszédtól kapott és elfogadott'],
    ['received-routes', 'A szomszédtól kapott összes út (szűrés előtt) – soft-reconfiguration kell hozzá'],
  ].map(([szo, sugo]) => lista(EXEC, [SHOW, IP, BGP_SHOW, NEIGHBORS, { param: 'ipv4', kulcs: 'cim', sugo: 'A szomszéd címe' }, { szo, sugo }],
    (r, e) => showIpBgpNeighborUtak(r, e.cim, szo))),
];

const CLEAR = { szo: 'clear', sugo: 'Törlés (táblák, számlálók)' };
const CLEAR_BGP = { szo: 'bgp', sugo: 'BGP-kapcsolatok újraindítása' };

const clearParancsok = [
  { modok: ['priv'], szavak: [CLEAR, { szo: 'ip', sugo: 'IPv4' }, CLEAR_BGP, { szo: '*', sugo: 'Minden BGP-kapcsolat (a szomszédságok bomlanak és újraépülnek)' }],
    vegrehajt: (ctx) => bgpTorol(ctx.eszkoz, null) },
  { modok: ['priv'], szavak: [CLEAR, { szo: 'ip', sugo: 'IPv4' }, CLEAR_BGP, { szo: '*', sugo: 'Minden BGP-kapcsolat' }, { szo: 'soft', sugo: 'Csak újrahirdetés, a szomszédság nem bomlik' }],
    vegrehajt: (ctx) => bgpTorol(ctx.eszkoz, null, { soft: true }) },
  { modok: ['priv'], szavak: [CLEAR, { szo: 'ip', sugo: 'IPv4' }, CLEAR_BGP, { param: 'ipv4', kulcs: 'cim', sugo: 'Egy szomszéd kapcsolata' }],
    vegrehajt: (ctx, { cim }) => bgpTorol(ctx.eszkoz, cim) },
  { modok: ['priv'], szavak: [CLEAR, { szo: 'ip', sugo: 'IPv4' }, CLEAR_BGP, { param: 'ipv4', kulcs: 'cim', sugo: 'Egy szomszéd kapcsolata' }, { szo: 'soft', sugo: 'Csak újrahirdetés' }],
    vegrehajt: (ctx, { cim }) => bgpTorol(ctx.eszkoz, cim, { soft: true }) },
  ...['in', 'out'].flatMap((irany) => {
    const veg = [{ szo: 'soft', sugo: 'A szomszédság nem bomlik' }, { szo: irany, sugo: irany === 'in' ? 'A bejövő utak újraértékelése' : 'Újrahirdetés' }];
    const elo = [CLEAR, { szo: 'ip', sugo: 'IPv4' }, CLEAR_BGP];
    return [
      { modok: ['priv'], szavak: [...elo, { szo: '*', sugo: 'Minden BGP-kapcsolat' }, ...veg], vegrehajt: (ctx) => bgpTorol(ctx.eszkoz, null, { soft: true }) },
      { modok: ['priv'], szavak: [...elo, { param: 'ipv4', kulcs: 'cim', sugo: 'Egy szomszéd kapcsolata' }, ...veg], vegrehajt: (ctx, { cim }) => bgpTorol(ctx.eszkoz, cim, { soft: true }) },
    ];
  }),
];

function debugParancsok() {
  const l = [];
  const valtozatok = [
    [[], 'bgp', 'BGP debugging is %s for address family: IPv4 Unicast', 'A szomszédságok állapotváltozásai'],
    [[{ szo: 'updates', sugo: 'A kapott hirdetések (UPDATE) és az elutasítottak' }], 'bgpUpdate', 'BGP updates debugging is %s for address family: IPv4 Unicast', ''],
  ];
  for (const [vege, mezo, uzenet, sugo] of valtozatok) {
    const elo = [{ szo: 'ip', sugo: 'IPv4-es hibakeresés' }, { szo: 'bgp', sugo: sugo || 'BGP-üzenetek' }, ...vege];
    const be = (ertek) => (ctx) => {
      ctx.eszkoz.debug[mezo] = ertek;
      ctx.kiir(uzenet.replace('%s', ertek ? 'on' : 'off'));
    };
    l.push({ modok: ['priv'], szavak: [{ szo: 'debug', sugo: 'Hibakereső üzenetek bekapcsolása' }, ...elo], vegrehajt: be(true) });
    l.push({ modok: ['priv'], szavak: [{ szo: 'undebug', sugo: 'Hibakereső üzenetek kikapcsolása' }, ...elo], vegrehajt: be(false) });
    l.push({ modok: ['priv'], szavak: [SZO.no, { szo: 'debug', sugo: 'Hibakereső üzenetek kikapcsolása' }, ...elo], vegrehajt: be(false) });
  }
  return l;
}

export const bgpParancsok = [...folyamatParancsok, ...routeMapParancsok, ...szuroParancsok, ...almodParancsok, ...showParancsok, ...clearParancsok, ...debugParancsok()];
