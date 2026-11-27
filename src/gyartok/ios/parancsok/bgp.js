/**
 * BGP-parancsok (konfiguráció és exec).
 *
 * Globális konfiguráció:
 *   router bgp <1-4294967295>            → (config-router)#   [konfig-bgp]
 * A folyamat almódjában:
 *   bgp router-id <A.B.C.D>, bgp log-neighbor-changes,
 *   neighbor <cím> remote-as <AS> | shutdown | description <szöveg>, no neighbor <cím>,
 *   network <cím> [mask <maszk>]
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
  showIpBgp, showIpBgpHalozat, showIpBgpSummary, showIpBgpNeighbors, showIpBgpNeighborUtak,
} from '../kimenetek/bgp.js';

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

export const bgpParancsok = [...folyamatParancsok, ...almodParancsok, ...showParancsok, ...clearParancsok, ...debugParancsok()];
