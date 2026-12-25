/**
 * BGP-4 – Border Gateway Protocol (IPv4 unicast), gyártófüggetlenül.
 *
 * A BGP más, mint az eddigi (belső, IGP) protokollok: nem „szomszédfelderítéssel” indul, hanem a
 * rendszergazda mondja meg, kivel beszéljen a router (neighbor … remote-as …, illetve RouterOS-ben
 * /routing bgp connection). Az autonóm rendszerek (AS) között útvonal-INFORMÁCIÓT cserél: minden
 * hirdetett hálózathoz megy az AS_PATH (melyik AS-eken át vezet az út), a NEXT_HOP (merre kell
 * küldeni) és az ORIGIN (honnan került be). A döntés nem metrika, hanem szabályok sora.
 *
 * Ami meg van valósítva:
 *   - a szomszédság állapotgépe egyszerűsítve: Idle → Active → OpenSent/OpenConfirm → Established;
 *     OPEN (AS-szám, router ID, Hold), KEEPALIVE (60 mp), UPDATE (új és visszavont hálózatok),
 *     NOTIFICATION (pl. „peer in wrong AS”, cease) – a naplóüzenetek az IOS formájában
 *     (%BGP-5-ADJCHANGE, %BGP-3-NOTIFICATION, %BGP_SESSION-5-ADJCHANGE),
 *   - a szomszédnak a remote-as-nél megadott AS-ből kell jönnie, különben NOTIFICATION 2/2,
 *   - eBGP: a csomag TTL-je 1 (a szomszéd közvetlenül kapcsolt kell legyen), az útvonal
 *     hirdetésekor a router elé teszi a saját AS-ét, és a NEXT_HOP a saját címe lesz;
 *     iBGP (azonos AS): nincs AS-hozzáfűzés, és iBGP-től tanultat iBGP-nek nem ad tovább,
 *   - hurokvédelem: ha egy hirdetés AS_PATH-jában ott a saját AS, a router eldobja,
 *   - a saját hálózatok hirdetése: Ciscón a „network” parancs, RouterOS-ben az output.network
 *     címlistája – mindkettő csak akkor megy ki, ha PONTOSAN ilyen hálózat (cím ÉS maszk) van a
 *     routing táblában (nem BGP-ből),
 *   - legjobb út: (Ciscón a saját hálózat, weight 32768) → rövidebb AS_PATH → ORIGIN → MED →
 *     eBGP az iBGP előtt → (Ciscón) a régebbi eBGP-út → kisebb router ID → kisebb szomszédcím,
 *   - a legjobb utak a routing táblába kerülnek (B, AD: eBGP 20, iBGP 200); a NEXT_HOP-nak
 *     elérhetőnek kell lennie (nem BGP-útvonalon),
 *   - interfészhiba esetén a közvetlen eBGP-szomszédság azonnal lebomlik (fast external fallover),
 *     egyébként a Hold-időzítő (180 mp) bontja.
 *
 * Egyszerűsítések (lásd docs/forrasok.md): nincs valódi TCP (a 179-es port helyett egyetlen
 * „bgp” protokollú csomag megy, nyugta nélkül), a sikertelen kapcsolódást a router 5 másodpercenként
 * újrapróbálja, a változásokat 1 másodpercen belül hirdeti (nincs 30 mp-es MRAI és 60 mp-es scanner),
 * nincs közösség (community), aggregálás, multihop. A bejövő és kimenő szűrők (bgp-szabaly.js)
 * azonnal hatnak, nem kell hozzájuk clear ip bgp.
 */

import { ipSzam, ipSzoveg, prefixHossz, halozatSzam, maszkSzam } from './ip.js';

// A körkörös importok miatt a router- és útvonal-függvényeket futás közben érjük el.
import * as utvonal from './utvonal.js';
import * as routerMag from './router.js';
import { bgpSzur, mtSzabalyElemez } from './bgp-szabaly.js';

export { mtSzabalyElemez };

/** Adminisztratív távolság: eBGP és iBGP. */
export const BGP_AD = { ebgp: 20, ibgp: 200 };
/** Alapértelmezett időzítők (mp). */
export const ALAP_HOLD = 180;
export const ALAP_KEEPALIVE = 60;
/** Az alapértelmezett LOCAL_PREF. */
export const ALAP_LOCAL_PREF = 100;
/** A sikertelen kapcsolódás újrapróbálása (ms) – a szimulátor rövidítése. */
const UJRAPROBA = 5000;
/** A Cisco a saját (network paranccsal hirdetett) útvonalnak ezt a súlyt adja. */
export const SAJAT_SULY = 32768;

const ORIGIN_SORREND = { i: 0, e: 1, '?': 2 };

// ---------------------------------------------------------------------------
// A beállítás egységes alakja (Cisco és RouterOS)
// ---------------------------------------------------------------------------

/**
 * @typedef {Object} BgpSzomszedBeall
 * @property {string} kulcs     – azonosító (Ciscón a szomszéd címe, RouterOS-ben a connection neve)
 * @property {string} cim       – a szomszéd IP-címe
 * @property {number|null} remoteAs – a várt AS (null = RouterOS-ben az OPEN-ből tanulja)
 * @property {number|null} helyiAs  – a mi AS-ünk ezen a kapcsolaton
 * @property {boolean} leallitva – shutdown / disabled
 * @property {{halozat: number, hossz: number}[]} halozatok – a hirdetendő saját hálózatok
 * @property {string} nev        – a kijelzett név
 * @property {string} [leiras]   – description
 * @property {string} [routerId] – kapcsolatonkénti router ID (RouterOS: az instance-é)
 */

/**
 * A router BGP-beállítása egységes alakban, vagy null, ha nincs BGP.
 * Cisco: r.bgp = { as, routerId, szomszedok: [{cim, remoteAs, leallitva, leiras}], halozatok: [{cim, hossz}], naplo }
 * RouterOS: r.bgpPeldanyok (instance), r.bgpKapcsolatok (connection), r.cimListak (address-list)
 * @returns {{as: number|null, routerId: string, naplo: boolean, szomszedok: BgpSzomszedBeall[], ros: boolean}|null}
 */
export function bgpKonfig(r) {
  if (r.gyarto === 'mikrotik') {
    const peldanyok = (r.bgpPeldanyok || []).filter((p) => !p.letiltva);
    const kapcsolatok = r.bgpKapcsolatok || [];
    if (!peldanyok.length && !kapcsolatok.length) return null;
    const szomszedok = [];
    for (const k of kapcsolatok) {
      const p = peldanyok.find((x) => x.nev === k.peldany);
      if (!p || !k.remoteCim) continue;
      const halozatok = (r.cimListak || [])
        .filter((c) => !c.letiltva && k.halozatLista && c.lista === k.halozatLista)
        .map((c) => ({ halozat: halozatSzam(ipSzam(c.cim), c.hossz), hossz: c.hossz }));
      szomszedok.push({
        kulcs: k.nev, cim: k.remoteCim, remoteAs: k.remoteAs || null, helyiAs: k.as || p.as || null,
        leallitva: !!k.letiltva, halozatok, nev: k.nev, routerId: p.routerId || '', szerep: k.szerep,
        helyiCimBeall: k.helyiCim || '', nextHopSelf: k.nexthopChoice === 'force-self', beSzuro: k.beSzuro || '', kiSzuro: k.kiSzuro || '',
      });
    }
    const p0 = peldanyok[0];
    return { as: p0 ? p0.as || null : null, routerId: p0 ? p0.routerId || '' : '', naplo: false, szomszedok, ros: true };
  }
  const b = r.bgp;
  if (!b) return null;
  if (r.gyarto === 'juniper') {
    return {
      as: b.as, routerId: b.routerId, naplo: false, ros: true, junos: true,
      szomszedok: b.szomszedok.map((n) => ({
        kulcs: n.cim, cim: n.cim, remoteAs: n.remoteAs, helyiAs: b.as, leallitva: false, halozatok: [],
        nev: n.cim, leiras: n.leiras || '', csoport: n.csoport, helyiCimBeall: n.helyiCim || '',
        nextHopSelf: false, beSzuro: n.import || '', kiSzuro: n.export || '',
      })),
    };
  }
  const halozatok = b.halozatok.map((n) => ({ halozat: halozatSzam(ipSzam(n.cim), n.hossz), hossz: n.hossz }));
  return {
    as: b.as,
    routerId: b.routerId,
    naplo: b.naplo !== false,
    ros: false,
    szomszedok: b.szomszedok.map((n) => ({
      kulcs: n.cim, cim: n.cim, remoteAs: n.remoteAs, helyiAs: b.as, leallitva: !!n.leallitva, halozatok,
      nev: n.cim, leiras: n.leiras || '',
      helyiCimBeall: forrasCim(r, n.updateSource), nextHopSelf: !!n.nextHopSelf, beSzuro: n.routeMapBe || '', kiSzuro: n.routeMapKi || '',
    })),
  };
}

/** Az update-source interfész címe ('' = nincs megadva vagy nincs címe). */
function forrasCim(r, nev) {
  const p = nev ? r.portok.find((x) => x.nev === nev) : null;
  return p ? p.ip : '';
}

// ---------------------------------------------------------------------------
// Belső állapot
// ---------------------------------------------------------------------------

const belso = new WeakMap();

function all(r) {
  let a = belso.get(r);
  if (!a) {
    belso.set(r, (a = {
      fut: false,
      rid: null,
      /** kulcs → szomszéd-állapot */
      szomszedok: new Map(),
      /** 'X/n' → az összes ismert út (a legjobb az első) */
      tabla: new Map(),
      /** a routing táblának átadott útvonalak */
      utvonalak: [],
      verzio: 1,
      /** a saját, ténylegesen hirdethető hálózatok kulcsai */
      sajatok: new Set(),
      ridHiba: false,
    }));
  }
  return a;
}

function most(r) {
  return r.halozat ? r.halozat.ora.ido : 0;
}

function naplo(r, ...sorok) {
  if (!r.halozat) return;
  for (const s of sorok) r.halozat.naplo(r, s);
}

function valtozas(r) {
  if (r.halozat) r.halozat.esemeny({ tipus: 'allapot' });
}

function dbg(r, szoveg) {
  if (r.debug && r.debug.bgp) naplo(r, `BGP: ${szoveg}`);
}

function dbgUpd(r, szoveg) {
  if (r.debug && r.debug.bgpUpdate) naplo(r, `BGP(0): ${szoveg}`);
}

/** A hálózat kulcsa: '192.168.1.0/24'. */
export function bgpKulcs(halozat, hossz) {
  return `${ipSzoveg(halozat)}/${hossz}`;
}

function kulcsBont(k) {
  const [h, l] = k.split('/');
  return { halozat: ipSzam(h), hossz: Number(l) };
}

/** Az AS-szám 2 bájtos hexában (a NOTIFICATION adatrésze). */
function asHex(n) {
  return (Number(n) >>> 0).toString(16).toUpperCase().padStart(4, '0');
}

/** Az automatikusan választott router ID: a legnagyobb loopback-, ennek híján a legnagyobb működő IPv4-cím. */
export function bgpAutoRouterId(r) {
  const valaszt = (lista) => lista.reduce((m, p) => (m === null || ipSzam(p.ip) > ipSzam(m) ? p.ip : m), null);
  const lo = r.portok.filter((p) => p.tipus === 'Loopback' && p.ip && utvonal.portFent(p));
  if (lo.length) return valaszt(lo);
  const tobbi = r.portok.filter((p) => p.ip && utvonal.portFent(p));
  return tobbi.length ? valaszt(tobbi) : null;
}

/** Melyik saját port néz a szomszéd felé (közvetlenül kapcsolt hálózatban van-e). */
function szomszedPortja(r, cim) {
  const nev = utvonal.kapcsoltPort4(r, ipSzam(cim));
  return nev ? r.portok.find((p) => p.nev === nev) : null;
}

/** eBGP vagy iBGP a kapcsolat. */
function fajta(n) {
  return n.remoteAs !== null && n.helyiAs !== null && n.remoteAs === n.helyiAs ? 'ibgp' : 'ebgp';
}

// ---------------------------------------------------------------------------
// Csomagküldés
// ---------------------------------------------------------------------------

function kuld(r, N, torzs, { szamol = true } = {}) {
  const h = r.halozat;
  if (!h) return false;
  const a = all(r);
  const adat = { ...torzs, as: N.b.helyiAs, rid: N.b.routerId || a.rid };
  // A kapcsolódási kísérlet OPEN-je csak akkor számít „elküldött üzenetnek”, ha a túloldal válaszolt
  // (a valódi eszközön addig nincs TCP-kapcsolat, így BGP-üzenet sem megy).
  if (szamol) {
    N.kuldott++;
    if (N.stat[torzs.tipus]) N.stat[torzs.tipus][0]++;
  }
  const forrasIp = N.helyiCim || N.b.helyiCimBeall || undefined;
  return routerMag.routerKuld4(h, r, N.b.cim, { protokoll: 'bgp', bgp: adat }, { ttl: fajta(N.b) === 'ebgp' ? 1 : 255, forrasIp });
}

function allapotValt(r, N, uj) {
  if (N.allapot === uj) return;
  dbg(r, `${N.b.cim} went from ${N.allapot} to ${uj}`);
  N.allapot = uj;
}

// ---------------------------------------------------------------------------
// Szomszédok
// ---------------------------------------------------------------------------

function ujSzomszed(b) {
  return {
    b,
    allapot: 'Idle',
    /** mióta Established (ms), vagy null */
    fel: null,
    /** mikor bomlott utoljára (ms), vagy null = még soha nem volt fent */
    le: null,
    remoteRid: null,
    tanultAs: null,
    /** kapott utak: 'X/n' → út */
    kapott: new Map(),
    /** amit kihirdettünk neki: 'X/n' → aláírás */
    hirdetett: new Map(),
    kuldott: 0,
    kapottDb: 0,
    /** üzenetfajtánként: [küldött, kapott] */
    stat: { open: [0, 0], notification: [0, 0], update: [0, 0], keepalive: [0, 0] },
    /** hányszor épült fel (Connections established) */
    felepulesek: 0,
    kovProba: 0,
    probak: 0,
    holdLejar: 0,
    kovKeepalive: 0,
    utolsoOlvas: 0,
    utolsoIr: 0,
    flapok: 0,
    utolsoOk: '',
    port: null,
    utolsoFrissites: 0,
    /** a kapcsolat helyi címe, ha a szomszéd kezdeményezte (a megszólított címünkről válaszolunk) */
    helyiCim: null,
  };
}

/** A szomszédság lebomlik (az okkal együtt naplózva). */
function lebont(r, N, ok, { ertesit = null, naplozz = true } = {}) {
  const fent = N.allapot === 'Established';
  if (ertesit) kuld(r, N, { tipus: 'notification', kod: ertesit });
  if (fent) {
    N.le = most(r);
    N.flapok++;
    N.utolsoOk = ok;
    const cfg = bgpKonfig(r);
    if (naplozz && cfg && cfg.naplo) {
      naplo(r, `%BGP-5-ADJCHANGE: neighbor ${N.b.cim} Down ${ok}`,
        `%BGP_SESSION-5-ADJCHANGE: neighbor ${N.b.cim} IPv4 Unicast topology base removed from session  ${ok}`);
    }
  }
  allapotValt(r, N, 'Idle');
  N.fel = null;
  N.kapott = new Map();
  N.hirdetett = new Map();
  N.helyiCim = null;
  N.kovProba = most(r) + UJRAPROBA;
  N.probak = 0;
}

/** A kapcsolat felépült. */
function felepult(r, N) {
  allapotValt(r, N, 'Established');
  N.fel = most(r);
  N.felepulesek++;
  N.holdLejar = most(r) + ALAP_HOLD * 1000;
  N.kovKeepalive = most(r) + ALAP_KEEPALIVE * 1000;
  N.kapott = new Map();
  N.hirdetett = new Map();
  const cfg = bgpKonfig(r);
  if (cfg && cfg.naplo) naplo(r, `%BGP-5-ADJCHANGE: neighbor ${N.b.cim} Up `);
}

/** Kapcsolódási kísérlet: OPEN a szomszédnak (ha közvetlenül elérhető). */
function proba(r, N) {
  const ido = most(r);
  N.probak++;
  N.kovProba = ido + (N.probak <= 2 ? 1000 : UJRAPROBA);
  const p = szomszedPortja(r, N.b.cim);
  if (!p && fajta(N.b) === 'ebgp') {
    // eBGP: a szomszédnak közvetlenül kapcsolt hálózatban kell lennie (TTL 1).
    allapotValt(r, N, utvonal.keres4(r, ipSzam(N.b.cim)) ? 'Active' : 'Idle');
    return;
  }
  if (N.b.helyiAs === null) return;
  allapotValt(r, N, 'Active');
  N.port = p ? p.nev : null;
  N.helyiCim = null;
  // A valódi eszköz itt TCP-kapcsolatot nyit; ha a túloldal nem válaszol, „Active” marad.
  if (kuld(r, N, { tipus: 'open', hold: ALAP_HOLD, valasz: false }, { szamol: false })) N.utolsoIr = ido;
}

// ---------------------------------------------------------------------------
// Fogadás
// ---------------------------------------------------------------------------

/** Egy BGP-csomag érkezett a routerhez (a mag/router.js hívja). */
export function bgpFogad(h, r, p, cs) {
  const a = all(r);
  const cfg = bgpKonfig(r);
  if (!cfg || !a.fut) return;
  const d = cs.bgp;
  const N = [...a.szomszedok.values()].find((x) => x.b.cim === cs.forrasIp);
  // Ismeretlen (nem beállított) szomszéd: a router a kapcsolatot szó nélkül elutasítja.
  if (!N || N.b.leallitva) {
    if (d.tipus === 'open') dbg(r, `passive open failed - ${cs.forrasIp} is not configured as a neighbor`);
    return;
  }
  N.kapottDb++;
  if (N.stat[d.tipus]) N.stat[d.tipus][1]++;
  N.utolsoOlvas = most(r);
  if (d.tipus === 'open') return openFogad(r, N, d, cs.celIp);
  if (d.tipus === 'notification') return ertesitesFogad(r, N, d);
  if (d.tipus === 'keepalive') {
    N.holdLejar = most(r) + ALAP_HOLD * 1000;
    if (N.allapot === 'OpenConfirm') {
      felepult(r, N);
      igazit(r);
    }
    return;
  }
  if (d.tipus === 'update' && N.allapot === 'Established') {
    N.holdLejar = most(r) + ALAP_HOLD * 1000;
    frissitesFogad(r, N, d);
    igazit(r);
  }
}

function openFogad(r, N, d, celIp) {
  // Az OPEN-ben kapott AS-nek egyeznie kell a remote-as-szel.
  if (N.b.remoteAs !== null && d.as !== N.b.remoteAs) {
    const cfg = bgpKonfig(r);
    if (cfg.naplo) naplo(r, `%BGP-3-NOTIFICATION: sent to neighbor ${N.b.cim} passive 2/2 (peer in wrong AS) 2 bytes ${asHex(d.as)}`);
    kuld(r, N, { tipus: 'notification', kod: '2/2', szoveg: 'peer in wrong AS', adat: asHex(d.as) });
    if (N.allapot === 'Established') lebont(r, N, 'BGP Notification sent');
    else allapotValt(r, N, 'Active');
    return;
  }
  if (N.b.helyiAs === null) return;
  N.remoteRid = d.rid;
  N.tanultAs = d.as;
  N.port = (szomszedPortja(r, N.b.cim) || {}).nev || null;
  if (N.allapot === 'Established') {
    // Új OPEN egy élő kapcsolatra: a szomszéd újraindult – a régi kapcsolat bomlik.
    lebont(r, N, 'Peer closed the session');
  }
  // A kapcsolat azon a címen él, amelyiken a szomszéd megszólított minket.
  N.helyiCim = celIp;
  if (d.valasz) {
    // A mi kapcsolódási OPEN-ünkre jött válasz: az most már elküldött üzenetnek számít.
    N.kuldott++;
    N.stat.open[0]++;
  } else kuld(r, N, { tipus: 'open', hold: ALAP_HOLD, valasz: true });
  kuld(r, N, { tipus: 'keepalive' });
  N.utolsoIr = most(r);
  allapotValt(r, N, 'OpenConfirm');
}

function ertesitesFogad(r, N, d) {
  const cfg = bgpKonfig(r);
  const szoveg = d.szoveg ? ` (${d.szoveg})` : '';
  if (cfg.naplo) {
    naplo(r, `%BGP-3-NOTIFICATION: received from neighbor ${N.b.cim} ${N.allapot === 'Established' ? '' : 'active '}${d.kod}${szoveg} ${d.adat ? `2 bytes ${d.adat}` : '0 bytes'}`);
  }
  if (N.allapot === 'Established') lebont(r, N, 'BGP Notification received');
  else {
    allapotValt(r, N, 'Idle');
    N.kovProba = most(r) + UJRAPROBA;
  }
  igazit(r);
}

function frissitesFogad(r, N, d) {
  const helyi = N.b.helyiAs;
  for (const v of d.visszavont || []) {
    const k = bgpKulcs(v.halozat, v.hossz);
    if (N.kapott.delete(k)) dbgUpd(r, `${N.b.cim} rcv UPDATE about ${k} -- withdrawn`);
  }
  for (const u of d.uj || []) {
    const k = bgpKulcs(u.halozat, u.hossz);
    // Hurokvédelem: a saját AS-ünk már szerepel az úton.
    if (fajta(N.b) === 'ebgp' && u.asPath.includes(helyi)) {
      dbgUpd(r, `${N.b.cim} rcv UPDATE about ${k} -- DENIED due to: AS-PATH contains our own AS;`);
      N.kapott.delete(k);
      continue;
    }
    dbgUpd(r, `${N.b.cim} rcvd UPDATE w/ attr: nexthop ${u.kovetkezo}, origin ${u.origin}${u.med !== undefined ? `, metric ${u.med}` : ''}, path ${u.asPath.join(' ')}`);
    dbgUpd(r, `${N.b.cim} rcvd ${k}`);
    const regi = N.kapott.get(k);
    const azonos = regi && regi.asPath.join(' ') === u.asPath.join(' ') && regi.kovetkezo === u.kovetkezo
      && regi.localPref === u.localPref && regi.med === u.med;
    N.kapott.set(k, {
      halozat: u.halozat, hossz: u.hossz, asPath: [...u.asPath], kovetkezo: u.kovetkezo, origin: u.origin, med: u.med,
      honnan: N.b.kulcs, cim: N.b.cim, rid: N.remoteRid, fajta: fajta(N.b), ido: azonos ? regi.ido : most(r),
      localPref: u.localPref,
    });
  }
  N.utolsoFrissites = most(r);
}

// ---------------------------------------------------------------------------
// A legjobb út kiválasztása
// ---------------------------------------------------------------------------

/** A nem BGP-ből álló routing tábla (a saját hálózatok és a NEXT_HOP ellenőrzéséhez). */
function igpTabla(r) {
  return utvonal.tabla4(r, { bgpNelkul: true });
}

function elerheto(tabla, ip) {
  const n = ipSzam(ip);
  return tabla.some((e) => !e.lehetLe && halozatSzam(n, e.hossz) === e.halozat);
}

/** a jobb-e b-nél (negatív: a nyer). */
function osszehasonlit(a, b, ros) {
  const s = (x) => (x.honnan === null ? SAJAT_SULY : 0);
  if (s(a) !== s(b)) return s(b) - s(a);
  const lp = (x) => (x.localPref === undefined ? ALAP_LOCAL_PREF : x.localPref);
  if (lp(a) !== lp(b)) return lp(b) - lp(a);
  if (a.asPath.length !== b.asPath.length) return a.asPath.length - b.asPath.length;
  if (a.origin !== b.origin) return ORIGIN_SORREND[a.origin] - ORIGIN_SORREND[b.origin];
  const ma = a.med || 0;
  const mb = b.med || 0;
  if (a.asPath[0] === b.asPath[0] && ma !== mb) return ma - mb;
  if (a.fajta !== b.fajta) return a.fajta === 'ebgp' ? -1 : 1;
  // Cisco: két eBGP-út közül a régebbi marad (kevesebb „billegés”).
  if (!ros && a.fajta === 'ebgp' && b.fajta === 'ebgp' && a.ido !== b.ido) return a.ido - b.ido;
  const ra = ipSzam(a.rid || '0.0.0.0');
  const rb = ipSzam(b.rid || '0.0.0.0');
  if (ra !== rb) return ra - rb;
  return ipSzam(a.cim || '0.0.0.0') - ipSzam(b.cim || '0.0.0.0');
}

/** A saját, hirdethető hálózatok: csak ha pontosan ilyen (nem BGP-) útvonal van a táblában. */
function sajatHalozatok(r, cfg, igp) {
  const ki = new Map();
  if (cfg.junos) {
    for (const n of cfg.szomszedok) {
      for (const e of nemBgpUtak(igp)) {
        if (bgpSzur(r, n.kiSzuro, e)) ki.set(bgpKulcs(e.halozat, e.hossz), { halozat: e.halozat, hossz: e.hossz, med: 0 });
      }
    }
    return ki;
  }
  for (const n of cfg.szomszedok) {
    for (const x of n.halozatok) {
      const k = bgpKulcs(x.halozat, x.hossz);
      if (ki.has(k)) continue;
      const e = igp.find((t) => t.halozat === x.halozat && t.hossz === x.hossz && t.kod !== 'L' && !t.lehetLe);
      if (e) ki.set(k, { halozat: x.halozat, hossz: x.hossz, med: e.metrika || 0 });
    }
  }
  return ki;
}

/** A nem BGP-útvonalak a Junos-házirendek számára. */
const JUNOS_PROTOKOLL = { C: 'direct', S: 'static', O: 'ospf' };
function nemBgpUtak(igp) {
  return igp.filter((t) => JUNOS_PROTOKOLL[t.kod] && !t.lehetLe)
    .map((t) => ({ halozat: t.halozat, hossz: t.hossz, asPath: [], protokoll: JUNOS_PROTOKOLL[t.kod] }));
}

/** Újraszámolja a BGP-táblát és a routing táblába kerülő útvonalakat. */
function tablaSzamol(r, cfg) {
  const a = all(r);
  const igp = igpTabla(r);
  const sajat = sajatHalozatok(r, cfg, igp);
  a.sajatok = new Set(sajat.keys());
  const uj = new Map();
  // A Cisco a saját hálózatot is a BGP-táblába veszi (0.0.0.0 NEXT_HOP-pal); a RouterOS nem.
  if (!cfg.ros) {
    for (const [k, s] of sajat) {
      uj.set(k, [{
        halozat: s.halozat, hossz: s.hossz, asPath: [], kovetkezo: '0.0.0.0', origin: 'i', med: s.med,
        honnan: null, cim: null, rid: a.rid, fajta: 'sajat', ido: 0, ervenyes: true,
      }]);
    }
  }
  for (const N of a.szomszedok.values()) {
    if (N.allapot !== 'Established') continue;
    for (const [k, u] of N.kapott) {
      const sz = bgpSzur(r, N.b.beSzuro, u);
      if (!sz) continue;
      const ut = { ...u, ervenyes: elerheto(igp, u.kovetkezo) };
      if (sz.localPref !== null) ut.localPref = sz.localPref;
      if (sz.med !== null) ut.med = sz.med;
      if (sz.prepend.length) ut.asPath = [...sz.prepend, ...u.asPath];
      if (!uj.has(k)) uj.set(k, []);
      uj.get(k).push(ut);
    }
  }
  const utvonalak = [];
  let valtozott = false;
  for (const [k, utak] of uj) {
    utak.sort((x, y) => (x.ervenyes !== y.ervenyes ? (x.ervenyes ? -1 : 1) : osszehasonlit(x, y, cfg.ros)));
    const legjobb = utak[0];
    legjobb.legjobb = legjobb.ervenyes;
    const regi = a.tabla.get(k);
    const regiLegjobb = regi && regi[0];
    if (!regiLegjobb || regiLegjobb.honnan !== legjobb.honnan || regiLegjobb.asPath.join() !== legjobb.asPath.join()
      || regiLegjobb.localPref !== legjobb.localPref || regiLegjobb.med !== legjobb.med || regiLegjobb.ervenyes !== legjobb.ervenyes) valtozott = true;
    // RIB-failure: ugyanerre a hálózatra jobb (kisebb AD-jű) útvonal van a táblában.
    // Junosban minden BGP-útvonal preferenciája 170.
    const ad = cfg.junos ? 170 : BGP_AD[legjobb.fajta === 'ibgp' ? 'ibgp' : 'ebgp'];
    const igpBej = igp.find((t) => t.halozat === legjobb.halozat && t.hossz === legjobb.hossz && t.kod !== 'L');
    legjobb.ribHiba = legjobb.honnan !== null && !!igpBej && igpBej.ad <= ad;
    if (legjobb.ervenyes && legjobb.honnan !== null && !legjobb.ribHiba) {
      utvonalak.push({
        halozat: legjobb.halozat, hossz: legjobb.hossz, ad, metrika: legjobb.med || 0, belso: legjobb.fajta === 'ibgp',
        utak: [{ kovetkezo: ipSzam(legjobb.kovetkezo), port: null, ido: legjobb.ido }],
      });
    }
  }
  for (const k of a.tabla.keys()) if (!uj.has(k)) valtozott = true;
  if (valtozott) a.verzio++;
  a.tabla = uj;
  a.utvonalak = utvonalak;
  return valtozott;
}

// ---------------------------------------------------------------------------
// Hirdetés
// ---------------------------------------------------------------------------

/** Amit a router ennek a szomszédnak hirdet: 'X/n' → { halozat, hossz, asPath, kovetkezo, origin, med } */
function kimeno(r, N, cfg) {
  const a = all(r);
  const ki = new Map();
  const p = szomszedPortja(r, N.b.cim);
  const eb = fajta(N.b) === 'ebgp';
  // A NEXT_HOP-ba írt saját cím: a kapcsolat helyi címe (update-source), egyébként a szomszéd felé néző porté.
  const kimenoPort = p || r.portok.find((x) => x.nev === (utvonal.keres4(r, ipSzam(N.b.cim)) || {}).port);
  const sajatCim = N.helyiCim || N.b.helyiCimBeall || (kimenoPort && kimenoPort.ip) || bgpAutoRouterId(r) || '0.0.0.0';
  const hozzaad = (k, u) => {
    // A kimenő szűrő a saját táblánkban lévő (még a saját AS nélküli) utat látja.
    const sz = bgpSzur(r, N.b.kiSzuro, { ...u, sajat: u.honnan === null });
    if (!sz) return;
    const sajatAs = eb ? Array(Math.max(1, sz.prependDb || 1)).fill(N.b.helyiAs) : [];
    // MED: AS-en belül (iBGP) végig megy; a szomszéd AS felé csak a saját hálózaté, vagy amit a szűrő beállít.
    // RouterOS-ben eBGP felé a bgp-out-med, iBGP felé a bgp-med számít.
    const beallitott = cfg.ros && !cfg.junos ? (eb ? sz.outMed : sz.med) : sz.med;
    const med = beallitott ?? (!eb || u.honnan === null ? u.med : undefined);
    const helyiPref = sz.localPref ?? u.localPref ?? ALAP_LOCAL_PREF;
    ki.set(k, {
      halozat: u.halozat,
      hossz: u.hossz,
      asPath: [...sajatAs, ...sz.prepend, ...u.asPath],
      kovetkezo: eb || u.honnan === null || sz.nextHopSelf || (N.b.nextHopSelf && u.fajta === 'ebgp') ? sajatCim : u.kovetkezo,
      // A LOCAL_PREF csak AS-en belül (iBGP) utazik.
      localPref: eb ? undefined : helyiPref,
      origin: u.origin,
      med,
    });
  };
  // A saját hálózatok (ezen a kapcsolaton hirdetendők).
  const igp = igpTabla(r);
  if (cfg.junos) {
    for (const e of nemBgpUtak(igp)) hozzaad(bgpKulcs(e.halozat, e.hossz), { ...e, origin: 'i', honnan: null });
  }
  for (const x of N.b.halozatok) {
    const k = bgpKulcs(x.halozat, x.hossz);
    if (!a.sajatok.has(k)) continue;
    const e = igp.find((t) => t.halozat === x.halozat && t.hossz === x.hossz && t.kod !== 'L');
    hozzaad(k, { halozat: x.halozat, hossz: x.hossz, asPath: [], origin: 'i', med: cfg.ros ? undefined : (e ? e.metrika || 0 : 0), honnan: null });
  }
  for (const [k, utak] of a.tabla) {
    if (ki.has(k)) continue;
    const u = utak[0];
    if (!u.ervenyes || u.honnan === null) continue;
    // Attól, akitől tanultuk: az IOS eBGP-n visszaküldi (a szomszéd a saját AS-e miatt eldobja),
    // a RouterOS nem küldi vissza.
    if (u.honnan === N.b.kulcs && (cfg.ros || !eb)) continue;
    if (!eb && u.fajta === 'ibgp') continue; // iBGP-től tanultat iBGP-nek nem adunk tovább
    hozzaad(k, u);
  }
  return ki;
}

function alairas(u) {
  return `${u.asPath.join(' ')}|${u.kovetkezo}|${u.origin}|${u.med === undefined ? '' : u.med}|${u.localPref === undefined ? '' : u.localPref}`;
}

/** A változások kihirdetése minden élő szomszédnak (csak a különbség megy ki). */
function hirdetMindenkinek(r, cfg) {
  const a = all(r);
  for (const N of a.szomszedok.values()) {
    if (N.allapot !== 'Established') continue;
    const ki = kimeno(r, N, cfg);
    const uj = [];
    const visszavont = [];
    for (const [k, u] of ki) {
      const s = alairas(u);
      if (N.hirdetett.get(k) !== s) {
        uj.push(u);
        N.hirdetett.set(k, s);
      }
    }
    for (const k of [...N.hirdetett.keys()]) {
      if (!ki.has(k)) {
        visszavont.push(kulcsBont(k));
        N.hirdetett.delete(k);
      }
    }
    if (uj.length || visszavont.length) {
      kuld(r, N, { tipus: 'update', uj, visszavont });
      N.utolsoIr = most(r);
    }
  }
}

// ---------------------------------------------------------------------------
// Igazodás a beállításhoz
// ---------------------------------------------------------------------------

function leallit(r) {
  const a = all(r);
  for (const N of a.szomszedok.values()) lebont(r, N, 'Neighbor deleted', { ertesit: N.allapot === 'Established' ? '6/3' : null });
  a.szomszedok = new Map();
  a.tabla = new Map();
  a.utvonalak = [];
  a.sajatok = new Set();
  a.fut = false;
}

/** A belső állapot igazítása a beállításhoz, újraszámolás és hirdetés. */
function igazit(r) {
  const a = all(r);
  const cfg = bgpKonfig(r);
  if (!cfg) {
    if (a.fut) leallit(r);
    return;
  }
  const rid = cfg.routerId || bgpAutoRouterId(r);
  if (!rid) {
    if (a.fut) leallit(r);
    return;
  }
  if (a.fut && a.rid !== rid) {
    // Új router ID: minden kapcsolat újraindul.
    for (const N of a.szomszedok.values()) lebont(r, N, 'Router ID changed', { ertesit: N.allapot === 'Established' ? '6/6' : null });
  }
  a.fut = true;
  a.rid = rid;
  const kulcsok = new Set(cfg.szomszedok.map((n) => n.kulcs));
  for (const [k, N] of [...a.szomszedok]) {
    if (!kulcsok.has(k)) {
      lebont(r, N, 'Neighbor deleted', { ertesit: N.allapot === 'Established' ? '6/3' : null });
      a.szomszedok.delete(k);
    }
  }
  for (const b of cfg.szomszedok) {
    let N = a.szomszedok.get(b.kulcs);
    if (!N) {
      N = ujSzomszed(b);
      a.szomszedok.set(b.kulcs, N);
      N.kovProba = most(r);
    } else {
      const regi = N.b;
      N.b = b;
      if (regi.cim !== b.cim || regi.remoteAs !== b.remoteAs || regi.helyiAs !== b.helyiAs || regi.helyiCimBeall !== b.helyiCimBeall) {
        N.helyiCim = null;
        if (N.allapot !== 'Idle') lebont(r, N, 'Remote AS changed', { ertesit: N.allapot === 'Established' ? '6/6' : null });
        N.kovProba = most(r);
      }
    }
    if (b.leallitva) {
      if (N.allapot === 'Established') lebont(r, N, 'Admin. shutdown', { ertesit: '6/2' });
      allapotValt(r, N, 'Idle');
      N.adminLe = true;
      continue;
    }
    if (N.adminLe) {
      N.adminLe = false;
      N.kovProba = most(r);
    }
    // Az eBGP-szomszéd interfésze leesett: azonnal bomlik (fast external fallover).
    if (N.allapot === 'Established' && fajta(b) === 'ebgp') {
      const p = szomszedPortja(r, b.cim);
      if (!p) lebont(r, N, 'Interface flap');
    }
  }
  tablaSzamol(r, cfg);
  hirdetMindenkinek(r, cfg);
  valtozas(r);
}

// ---------------------------------------------------------------------------
// Kívülről hívott események
// ---------------------------------------------------------------------------

/** Változott a beállítás (router bgp, neighbor, network, cím, címlista …). */
export function bgpValtozott(r) {
  if (!r.halozat) return;
  igazit(r);
}

/** Egy port feljött vagy leesett. */
export function bgpPortValtozott(h, r) {
  if (bgpKonfig(r) || all(r).fut) igazit(r);
}

/**
 * clear ip bgp: a kapcsolatok újraindítása (kemény reset), vagy soft: csak az újrahirdetés.
 * @param {string|null} cim – egy szomszéd, vagy null = mind (*)
 */
export function bgpTorol(r, cim = null, { soft = false } = {}) {
  const a = all(r);
  if (!a.fut) return;
  for (const N of a.szomszedok.values()) {
    if (cim && N.b.cim !== cim) continue;
    if (soft) {
      N.hirdetett = new Map();
      continue;
    }
    if (N.allapot === 'Established') lebont(r, N, 'User reset', { ertesit: '6/4' });
    N.kovProba = most(r) + 1000;
  }
  igazit(r);
}

/**
 * Az időzítők: másodpercenként kapcsolódási próbák, KEEPALIVE, Hold-időzítő, és az újraszámolás
 * (a NEXT_HOP elérhetősége, a saját hálózatok megléte a routing táblában).
 * @param {import('./halozat.js').Halozat} h
 */
export function bgpIndit(h) {
  const routerek = h.eszkozok.filter((e) => e.tipus === 'router');
  if (!routerek.length) return;
  const lep = () => {
    for (const r of routerek) {
      const a = all(r);
      const cfg = bgpKonfig(r);
      if (!cfg) {
        if (a.fut) igazit(r);
        continue;
      }
      if (!a.fut) {
        igazit(r);
        if (!a.fut) continue;
      }
      const ido = h.ora.ido;
      for (const N of [...a.szomszedok.values()]) {
        if (N.b.leallitva) continue;
        if (N.allapot === 'Established') {
          if (ido >= N.holdLejar) {
            if (cfg.naplo) naplo(r, `%BGP-3-NOTIFICATION: sent to neighbor ${N.b.cim} 4/0 (hold time expired) 0 bytes`);
            lebont(r, N, 'BGP Notification sent', { ertesit: '4/0' });
            continue;
          }
          if (ido >= N.kovKeepalive) {
            kuld(r, N, { tipus: 'keepalive' });
            N.utolsoIr = ido;
            N.kovKeepalive = ido + ALAP_KEEPALIVE * 1000;
          }
        } else if (ido >= N.kovProba) {
          proba(r, N);
        }
      }
      tablaSzamol(r, cfg);
      hirdetMindenkinek(r, cfg);
    }
    h.ora.utemez(1000, lep);
  };
  h.ora.utemez(1000, lep);
}

// ---------------------------------------------------------------------------
// Lekérdezések (routing tábla, show-parancsok, ellenőrzés)
// ---------------------------------------------------------------------------

/** A BGP-ből a routing táblába kerülő útvonalak. */
export function bgpUtvonalak(r) {
  const a = belso.get(r);
  if (!a || !a.fut) return [];
  return a.utvonalak.map((e) => ({ ...e, utak: e.utak.map((u) => ({ ...u })) }));
}

/** A folyamat állapota. */
export function bgpAllapot(r) {
  const a = all(r);
  const cfg = bgpKonfig(r);
  return { fut: a.fut, rid: a.rid, verzio: a.verzio, as: cfg ? cfg.as : null, sajatok: [...a.sajatok] };
}

/** A szomszédok állapota (show ip bgp summary, /routing bgp session). */
export function bgpSzomszedok(r) {
  const a = all(r);
  const ido = most(r);
  return [...a.szomszedok.values()].map((N) => ({
    kulcs: N.b.kulcs,
    nev: N.b.nev,
    cim: N.b.cim,
    remoteAs: N.b.remoteAs,
    tanultAs: N.tanultAs,
    helyiAs: N.b.helyiAs,
    leallitva: N.b.leallitva,
    leiras: N.b.leiras || '',
    fajta: fajta(N.b),
    allapot: N.allapot,
    fel: N.fel,
    le: N.le,
    ido,
    remoteRid: N.remoteRid,
    kuldott: N.kuldott,
    kapottDb: N.kapottDb,
    stat: JSON.parse(JSON.stringify(N.stat)),
    felepulesek: N.felepulesek,
    elotag: N.kapott.size,
    hirdetettDb: N.hirdetett.size,
    flapok: N.flapok,
    utolsoOk: N.utolsoOk,
    utolsoOlvas: N.utolsoOlvas,
    utolsoIr: N.utolsoIr,
    utolsoFrissites: N.utolsoFrissites,
    port: N.port,
    helyiCim: N.helyiCim || N.b.helyiCimBeall || (szomszedPortja(r, N.b.cim) || {}).ip || '',
    routerId: N.b.routerId || a.rid,
  })).sort((x, y) => ipSzam(x.cim) - ipSzam(y.cim));
}

/**
 * A BGP-tábla: hálózatonként az összes út (az első a legjobb).
 * @returns {{kulcs: string, halozat: number, hossz: number, utak: Object[]}[]}
 */
export function bgpTabla(r) {
  const a = all(r);
  if (!a.fut) return [];
  return [...a.tabla.entries()]
    .map(([kulcs, utak]) => ({ kulcs, halozat: utak[0].halozat, hossz: utak[0].hossz, utak: utak.map((u) => ({ ...u, asPath: [...u.asPath] })) }))
    .sort((x, y) => x.halozat - y.halozat || x.hossz - y.hossz);
}

/** Egy hálózat bejegyzése szövegesen megadva ('192.168.1.0/24'), vagy null. */
export function bgpBejegyzes(r, szoveg) {
  const [h, l] = String(szoveg).split('/');
  const hossz = Number(l);
  const k = bgpKulcs(halozatSzam(ipSzam(h), hossz), hossz);
  return bgpTabla(r).find((t) => t.kulcs === k) || null;
}

/** Amit a router egy szomszédnak most hirdet (show ip bgp neighbors … advertised-routes, /routing bgp advertisements). */
export function bgpHirdetett(r, kulcs) {
  const a = all(r);
  const N = a.szomszedok.get(kulcs);
  const cfg = bgpKonfig(r);
  if (!N || N.allapot !== 'Established' || !cfg) return [];
  return [...kimeno(r, N, cfg).entries()].map(([k, u]) => ({ kulcs: k, ...u }))
    .sort((x, y) => x.halozat - y.halozat || x.hossz - y.hossz);
}

/** Amit a router egy szomszédtól kapott (az elfogadott utak). */
export function bgpKapott(r, kulcs) {
  const a = all(r);
  const N = a.szomszedok.get(kulcs);
  if (!N) return [];
  return [...N.kapott.entries()].map(([k, u]) => ({ kulcs: k, ...u, asPath: [...u.asPath] }))
    .sort((x, y) => x.halozat - y.halozat || x.hossz - y.hossz);
}

export { maszkSzam, prefixHossz };
