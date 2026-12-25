/**
 * FHRP (First Hop Redundancy Protocol): HSRP, VRRP és GLBP – IPv4-en és IPv6-on.
 *
 * Miért kell? A PC-nek egyetlen alapértelmezett átjárója van. Ha az a router meghal, a PC nem éri el a külvilágot.
 * Az FHRP-ben két (vagy több) router KÖZÖS, virtuális IP-címet és virtuális MAC-címet kap: a PC ezt adja meg
 * átjárónak, és mindig az éppen aktív router válaszol rá. Ha az kiesik, a másik átveszi a virtuális címet.
 *
 * Az állapotgépek:
 *   HSRP  (Cisco):   Init → Listen → Speak → Standby → Active.  Hello 3 mp, hold 10 mp. Egy aktív, egy készenléti router.
 *   VRRP  (szabvány): Init → Backup → Master.  Advertisement 1 mp, a Backup 3 × adv + skew után átveszi a Mastert.
 *                     Ha a virtuális cím a router saját interfész-címe, a router a „tulajdonos” (owner, prioritás 255).
 *   GLBP  (Cisco):   az AVG (Active Virtual Gateway) kiosztja a virtuális MAC-címeket az AVF-eknek (Active Virtual
 *                    Forwarder); az AVG a PC-k ARP-kérdésére más-más virtuális MAC-címmel válaszol, így a forgalom
 *                    MEGOSZLIK a routerek között (round-robin, weighted, host-dependent).
 *
 * Az adat: minden L3-porton `p.fhrp = { hsrpVerzio, csoportok: [g, …] }`. A csoport (g) a BEÁLLÍTÁS:
 *   proto, szam, csalad (csak VRRP: 4 | 6), vip4, vip6 [{cim, hossz}], vip6Auto, prio, preempt, preemptKesl (ms),
 *   hello, hold (ms), hitelesites {mod, kulcs}, track [{obj, csokk}], nev, leallitva, vmacKezi;
 *   GLBP: terheles, suly, alsoKuszob, felsoKuszob, fwdPreempt, atiranyitas, idotullepes.
 * Az ÁLLAPOT (futás közben) külön tárolódik (WeakMap): a csoportonként és címcsaládonként egy `st`.
 * A hello-k valódi keretként mennek a kábelen (a „protokoll” mező: hsrp | vrrp | glbp), a switchek is látják.
 *
 * Egyszerűsítések (docs/forrasok.md „v0.22”): a hello-k nem tartalmaznak minden valódi mezőt; a GLBP
 * átirányítási (redirect) és időtúllépési (timeout) időzítője csak a virtuális MAC kiadását szabályozza;
 * nincs `follow`, `use-bia`, másodlagos virtuális cím, `vrrp … accept-mode`, BFD.
 */

import { ujKeretAzon } from './ethernet.js';
import { ipSzam } from './ip.js';
import { ipv6Elemez, ipv6Normal, ipv6Szoveg, ipv6CsoportMac, eui64LinkLocal } from './ipv6.js';
import { l3Portok } from './l3.js';
import { portFent, ipv6Engedelyezve, portLinkLocal, tabla4, tabla6 } from './utvonal.js';

export const FHRP_PROTOK = ['hsrp', 'vrrp', 'glbp'];
/** Alapértékek (ms). */
export const HSRP_HELLO = 3000;
export const HSRP_HOLD = 10000;
export const VRRP_ADV = 1000;
export const GLBP_REDIRECT = 600000;
export const GLBP_TIMEOUT = 14400000;
const MAX_AVF = 4;

const CSOPORT4 = { hsrp1: '224.0.0.2', hsrp2: '224.0.0.102', vrrp: '224.0.0.18', glbp: '224.0.0.102' };
const CSOPORT6 = { hsrp: 'FF02::66', vrrp: 'FF02::12', glbp: 'FF02::66' };
const hex = (n, h) => n.toString(16).padStart(h, '0');

// ---------------------------------------------------------------------------
// Beállítás
// ---------------------------------------------------------------------------

/** A port FHRP-beállítása (létrehozza, ha még nincs). */
export function fhrpPort(p) {
  if (!p.fhrp) p.fhrp = { hsrpVerzio: 1, csoportok: [] };
  return p.fhrp;
}

/** Egy csoport keresése a porton. VRRP-nél a címcsalád is számít. */
export function csoportKeres(p, proto, szam, csalad = null) {
  if (!p.fhrp) return null;
  return p.fhrp.csoportok.find((g) => g.proto === proto && g.szam === szam && (proto !== 'vrrp' || g.csalad === csalad)) || null;
}

/** Új csoport gyári értékekkel (a porton, ha még nincs). */
export function csoportLetrehoz(p, proto, szam, csalad = null) {
  let g = csoportKeres(p, proto, szam, csalad);
  if (g) return g;
  g = {
    proto, szam, csalad: proto === 'vrrp' ? csalad : null,
    vip4: '', vip6: [], vip6Auto: false,
    prio: 100, preempt: proto === 'vrrp', preemptKesl: 0,
    hello: proto === 'vrrp' ? VRRP_ADV : HSRP_HELLO, hold: HSRP_HOLD,
    hitelesites: null, track: [], nev: '', leallitva: false, vmacKezi: '', leiras: '',
  };
  if (proto === 'glbp') {
    Object.assign(g, {
      preempt: false, terheles: 'round-robin', suly: 100, alsoKuszob: null, felsoKuszob: null, fwdPreempt: true,
      atiranyitas: GLBP_REDIRECT, idotullepes: GLBP_TIMEOUT,
    });
  }
  fhrpPort(p).csoportok.push(g);
  return g;
}

/** Egy csoport törlése (a futó állapota a következő egyeztetésnél megszűnik). */
export function csoportTorol(p, g) {
  if (!p.fhrp) return;
  p.fhrp.csoportok = p.fhrp.csoportok.filter((x) => x !== g);
}

/** A csoport címcsaládjai, amelyeken fut. */
export function csaladok(g) {
  if (g.proto === 'vrrp') return g.csalad === 4 ? (g.vip4 ? [4] : []) : (g.vip6.length ? [6] : []);
  return [...(g.vip4 ? [4] : []), ...(g.vip6.length || g.vip6Auto ? [6] : [])];
}

/** A virtuális MAC-cím (12 hexa számjegy) – GLBP-nél az fwd. forwarderé. */
export function vmac(p, g, fam, fwd = 1) {
  if (g.vmacKezi && fam === 4) return g.vmacKezi;
  if (g.proto === 'hsrp') {
    if (fam === 6) return `000573a0${hex(g.szam & 0xfff, 4)}`;
    return p.fhrp.hsrpVerzio === 2 ? `00000c9f${hex(0xf000 | (g.szam & 0xfff), 4)}` : `00000c07ac${hex(g.szam & 0xff, 2)}`;
  }
  if (g.proto === 'vrrp') return `00005e000${fam === 6 ? 2 : 1}${hex(g.szam & 0xff, 2)}`;
  return `0007b4${hex(g.szam & 0xffff, 4)}${hex(fwd, 2)}`;
}

/** A csoport virtuális IPv6-címei (az autoconfig link-local címe is, ha van): tömbök listája. */
export function vip6Lista(p, g) {
  const l = [];
  if (g.vip6Auto) l.push(eui64LinkLocal(vmac(p, g, 6, 1)));
  for (const x of g.vip6) l.push(ipv6Elemez(x.cim));
  return l.filter(Boolean);
}

/** A csoport (egyik) virtuális címe szövegként: a hello-ban és a show-ban ezt látjuk. */
export function vipSzoveg(p, g, fam) {
  if (fam === 4) return g.vip4;
  const l = vip6Lista(p, g);
  return l.length ? ipv6Szoveg(l[0]) : '';
}

// ---------------------------------------------------------------------------
// Állapot
// ---------------------------------------------------------------------------

const ALLAPOT = new WeakMap(); // g → { 4: st, 6: st }
const ROUTEREK = new WeakMap(); // r → { regiszter: Set<{p, g, fam, st}> }

function allapot(g, fam) {
  let m = ALLAPOT.get(g);
  if (!m) ALLAPOT.set(g, (m = {}));
  return m[fam];
}

function ujSt(fam) {
  return {
    fam, allapot: 'init', mikor: 0, valtozasok: 0, aktiv: null, tartalek: null, aktivLejar: null, tartalekLejar: null,
    kovHello: null, esemeny: null, preemptIdo: null, masterDown: null, master: null, hatPrio: 0, rr: 0, tagok: new Map(),
    kiosztas: [], sajatFwd: null, sulyLetiltva: false, naplozott: new Map(), suly: 100,
  };
}

function regiszter(r) {
  let a = ROUTEREK.get(r);
  if (!a) ROUTEREK.set(r, (a = { be: new Map() }));
  return a;
}

/** A csoport futási állapota egy címcsaládra (vagy undefined, ha nem fut). */
export function csoportAllapot(g, fam) {
  return allapot(g, fam);
}

/** A router minden FHRP-csoportja: [{p, g, fam, st}] (csak az, ami fut). */
export function fhrpCsoportok(r) {
  const l = [];
  for (const p of l3Portok(r)) {
    if (!p.fhrp) continue;
    for (const g of p.fhrp.csoportok) for (const fam of csaladok(g)) {
      const st = allapot(g, fam);
      if (st) l.push({ p, g, fam, st });
    }
  }
  return l;
}

/** A router azonosítója a hello-kban: IPv4-en a saját cím, IPv6-on a link-local cím (a hello ezzel a címmel megy). */
const sajatIp = (p, fam) => (fam === 4 ? p.ip : ipv6Szoveg(portLinkLocal(p)));

/** Működhet-e a csoport: fent van a port, van a címcsaládnak megfelelő saját cím, nincs leállítva. */
function mukodik(p, g, fam) {
  if (g.leallitva || !portFent(p)) return false;
  return fam === 4 ? !!p.ip : ipv6Engedelyezve(p);
}

/** VRRP: a router a virtuális cím tulajdonosa-e (a virtuális cím a saját interfész-címe). */
function tulajdonos(p, g, fam) {
  if (g.proto !== 'vrrp') return false;
  if (fam === 4) return !!g.vip4 && g.vip4 === p.ip;
  return g.vip6.some((x) => p.ipv6.some((y) => y.cim === x.cim));
}

// ---------------------------------------------------------------------------
// Követés (track)
// ---------------------------------------------------------------------------

/**
 * A követett objektum fent van-e.
 * obj: szám (r.trackek[n]) vagy interfésznév (közvetlen követés: line-protocol).
 */
export function trackFent(r, obj) {
  if (typeof obj === 'string') {
    const p = r.portok.find((x) => x.nev === obj);
    return !!p && portFent(p);
  }
  const t = (r.trackek || {})[obj];
  if (!t) return true; // nem létező objektum: nem csökkent
  if (t.tipus === 'sla') return !!((r.slak || {})[t.sla] || {}).elerheto;
  if (t.tipus === 'vonal') {
    const p = r.portok.find((x) => x.nev === t.interfesz);
    return !!p && portFent(p);
  }
  if (t.tipus === 'ip-routing') {
    const p = r.portok.find((x) => x.nev === t.interfesz);
    return !!p && portFent(p) && !!p.ip;
  }
  if (t.tipus === 'utvonal') {
    if (t.csalad === 6) {
      return tabla6(r).some((e) => e.hossz === t.hossz && ipv6Szoveg(e.halozat) === t.halozat);
    }
    const n = ipSzam(t.halozat);
    return tabla4(r).some((e) => e.hossz === t.hossz && e.halozat === n);
  }
  return true;
}

/** A követés miatti csökkentés összege. */
function csokkentes(r, g) {
  let s = 0;
  for (const t of g.track) if (!trackFent(r, t.obj)) s += t.csokk;
  return s;
}

/** A hatásos prioritás (követés után). VRRP-nél a tulajdonos 255. */
export function hatasosPrio(r, p, g, fam) {
  if (tulajdonos(p, g, fam)) return 255;
  return Math.max(0, Math.min(255, g.prio - csokkentes(r, g)));
}

/** GLBP: a router saját súlya (weighting). */
export function glbpSuly(r, g) {
  return Math.max(0, g.suly - csokkentes(r, g));
}

// ---------------------------------------------------------------------------
// Üzenetek küldése
// ---------------------------------------------------------------------------

function ujra(h, r, p, g, fam) {
  const st = allapot(g, fam);
  if (!st) return;
  if (st.esemeny) h.ora.lemond(st.esemeny);
  st.esemeny = null;
  const ido = [st.kovHello, st.aktivLejar, st.tartalekLejar, st.preemptIdo, st.masterDown, st.kovTag].filter((x) => x !== null && x !== undefined);
  if (!ido.length) return;
  const mikor = Math.min(...ido);
  st.esemeny = h.ora.utemez(Math.max(0, mikor - h.ora.ido), () => {
    st.esemeny = null;
    lejart(h, r, p, g, fam);
  });
}

function csoportMac4(proto) {
  return proto === 'hsrp' || proto === 'glbp' ? '01005e000066' : '01005e000012';
}

function szerepE(g, st) {
  return st.allapot === 'active' || st.allapot === 'master';
}

/** A hello / advertisement / GLBP-hello elküldése. */
function kuld(h, r, p, g, fam, st, { leall = false } = {}) {
  const verzio = g.proto === 'hsrp' ? p.fhrp.hsrpVerzio : g.proto === 'vrrp' ? (g.csalad === 6 || g.v3 ? 3 : 2) : 1;
  const uzenet = {
    proto: g.proto, szam: g.szam, fam, verzio, allapot: st.allapot, prio: leall ? 0 : st.hatPrio,
    hello: g.hello, hold: g.hold, vip: vipSzoveg(p, g, fam), auth: authKulcs(g), leall,
  };
  if (g.proto === 'glbp') {
    uzenet.suly = st.suly;
    uzenet.kiosztas = st.allapot === 'active' ? st.kiosztas.map((x) => ({ ...x })) : null;
    uzenet.avgPrio = st.hatPrio;
  }
  const forrasMac = (szerepE(g, st) && g.proto !== 'glbp') ? vmac(p, g, fam)
    : (g.proto === 'glbp' && st.sajatFwd ? vmac(p, g, fam, st.sajatFwd) : p.mac);
  let csomag;
  let tipus;
  let celMac;
  if (fam === 4) {
    const cel = g.proto === 'hsrp' ? CSOPORT4[p.fhrp.hsrpVerzio === 2 ? 'hsrp2' : 'hsrp1'] : CSOPORT4[g.proto];
    csomag = { forrasIp: p.ip, celIp: cel, ttl: g.proto === 'vrrp' ? 255 : 1, protokoll: g.proto, fhrp: uzenet, keses: 0 };
    tipus = 'ipv4';
    celMac = g.proto === 'hsrp' && p.fhrp.hsrpVerzio === 1 ? '01005e000002' : csoportMac4(g.proto);
  } else {
    const ll = portLinkLocal(p);
    const cel = CSOPORT6[g.proto];
    csomag = { forras: ipv6Szoveg(ll), cel, hop: 255, protokoll: g.proto, fhrp: uzenet, keses: 0 };
    tipus = 'ipv6';
    celMac = ipv6CsoportMac(ipv6Elemez(cel));
  }
  h.kuld(r, p, { azon: ujKeretAzon(), forrasMac, celMac, tipus, adat: csomag });
}

/** Ingyenes ARP / kéretlen szomszéd-hirdetés a virtuális címről: a switchek így tanulják meg, merre van a virtuális MAC. */
function ingyenes(h, r, p, g, fam, fwd = 1) {
  const mac = vmac(p, g, fam, fwd);
  if (fam === 4) {
    if (!g.vip4) return;
    h.kuld(r, p, {
      azon: ujKeretAzon(), forrasMac: mac, celMac: 'ffffffffffff', tipus: 'arp',
      adat: { muvelet: 'valasz', kuldoMac: mac, kuldoIp: g.vip4, celMac: 'ffffffffffff', celIp: g.vip4 },
    });
    return;
  }
  for (const c of vip6Lista(p, g)) {
    h.kuld(r, p, {
      azon: ujKeretAzon(), forrasMac: mac, celMac: '333300000001', tipus: 'ipv6',
      adat: {
        forras: ipv6Szoveg(c), cel: 'FF02::1', hop: 255, protokoll: 'icmpv6',
        icmp: { tipus: 'na', cel: ipv6Szoveg(c), mac }, keses: 0,
      },
    });
  }
}

function authKulcs(g) {
  if (g.proto === 'vrrp') return g.hitelesites ? `${g.hitelesites.mod}:${g.hitelesites.kulcs}` : '';
  return g.hitelesites ? `${g.hitelesites.mod}:${g.hitelesites.kulcs}` : 'text:cisco';
}

// ---------------------------------------------------------------------------
// Naplózás
// ---------------------------------------------------------------------------

const NEV = { init: 'Init', listen: 'Listen', speak: 'Speak', standby: 'Standby', active: 'Active', backup: 'Backup', master: 'Master' };

function naplo(h, r, uzenet, mtUzenet) {
  if (r.gyarto === 'mikrotik') {
    if (!r.mtNaplo) r.mtNaplo = [];
    r.mtNaplo.push({ ido: h.ora.ido, temak: 'system,info', uzenet: mtUzenet || uzenet });
    if (r.mtNaplo.length > 200) r.mtNaplo.shift();
    return;
  }
  h.naplo(r, uzenet);
}

function allapotNaplo(h, r, p, g, fam, regi, uj) {
  const cs = g.proto.toUpperCase();
  const szint = g.proto === 'hsrp' ? '5' : '6';
  const hely = `${p.nev} ${fam === 6 && g.proto !== 'vrrp' ? 'IPv6 ' : ''}Grp ${g.szam}`;
  naplo(h, r, `%${cs}-${szint}-STATECHANGE: ${hely} state ${NEV[regi]} -> ${NEV[uj]}`,
    `${g.nev || `vrrp${g.szam}`} ${uj === 'master' ? 'now MASTER' : uj === 'backup' ? 'now BACKUP' : uj}`);
}

// ---------------------------------------------------------------------------
// Állapotváltás
// ---------------------------------------------------------------------------

function valt(h, r, p, g, fam, st, uj) {
  const regi = st.allapot;
  if (regi === uj) return;
  st.allapot = uj;
  st.mikor = h.ora.ido;
  st.valtozasok++;
  allapotNaplo(h, r, p, g, fam, regi, uj);
  const most = h.ora.ido;
  st.preemptIdo = null;
  if (g.proto === 'vrrp') {
    st.kovHello = uj === 'master' ? most : null;
    st.masterDown = uj === 'backup' ? most + masterDownIdo(g, st) : null;
    if (uj === 'master') {
      st.master = null;
      ingyenes(h, r, p, g, fam);
      kuld(h, r, p, g, fam, st);
      st.kovHello = most + g.hello;
    }
  } else {
    if (uj === 'listen') {
      st.aktivLejar = st.aktiv ? st.aktiv.lejar : most + g.hold;
      // (Egy hello-nyi türelmi idő: a most induló készenléti router hello-ja még úton lehet.)
      st.tartalekLejar = st.tartalek ? st.tartalek.lejar : most + g.hold + g.hello;
      st.kovHello = g.proto === 'glbp' ? most + g.hello : null;
    } else if (uj === 'speak') {
      st.aktivLejar = st.aktiv ? st.aktiv.lejar : null;
      st.tartalekLejar = st.tartalek ? st.tartalek.lejar : most + g.hold;
      kuld(h, r, p, g, fam, st);
      st.kovHello = most + g.hello;
    } else if (uj === 'standby') {
      st.tartalek = null;
      st.aktivLejar = st.aktiv ? st.aktiv.lejar : most + g.hold;
      st.tartalekLejar = null;
      kuld(h, r, p, g, fam, st);
      st.kovHello = most + g.hello;
    } else if (uj === 'active') {
      st.aktiv = null;
      st.aktivLejar = null;
      st.tartalekLejar = null;
      if (g.proto === 'glbp') avgKezd(h, r, p, g, fam, st);
      else ingyenes(h, r, p, g, fam);
      kuld(h, r, p, g, fam, st);
      st.kovHello = most + g.hello;
    } else if (uj === 'init') {
      st.aktiv = null; st.tartalek = null; st.aktivLejar = null; st.tartalekLejar = null; st.kovHello = null;
    }
  }
  ujraErtekel(h, r, p, g, fam, st);
  ujra(h, r, p, g, fam);
  if (h.esemeny) h.esemeny({ tipus: 'allapot' });
}

function masterDownIdo(g, st) {
  const adv = st.master ? st.master.hello : g.hello;
  const skew = ((256 - st.hatPrio) / 256) * 1000;
  return 3 * adv + skew;
}

/** Összehasonlítás: prioritás, azonos prioritásnál a nagyobb IP-cím nyer. Pozitív, ha a-é az előny. */
function kulonbseg(prioA, ipA, prioB, ipB, fam) {
  if (prioA !== prioB) return prioA - prioB;
  if (fam === 4) return ipSzam(ipA) - ipSzam(ipB);
  return ipA > ipB ? 1 : ipA < ipB ? -1 : 0;
}

// ---------------------------------------------------------------------------
// Fogadás
// ---------------------------------------------------------------------------

/** Egy FHRP-üzenet megérkezett (a routermag hívja). */
export function fhrpFogad(h, r, p, cs, fam) {
  const m = cs.fhrp;
  if (!m || !p.fhrp) return;
  const forras = fam === 4 ? cs.forrasIp : cs.forras;
  if (forras === sajatIp(p, fam)) return;
  for (const g of p.fhrp.csoportok) {
    if (g.proto !== m.proto || g.szam !== m.szam) continue;
    if (g.proto === 'vrrp' && g.csalad !== fam) continue;
    const st = allapot(g, fam);
    if (!st || st.allapot === 'init') continue;
    if (g.proto === 'hsrp' && m.verzio !== p.fhrp.hsrpVerzio) continue; // a v1 és a v2 nem érti egymást
    if (g.proto === 'vrrp' && m.verzio !== (g.csalad === 6 || g.v3 ? 3 : 2)) continue;
    if (g.proto !== 'vrrp' || m.verzio === 2) {
      if (m.auth !== authKulcs(g)) {
        const ido = st.naplozott.get(forras);
        if (ido === undefined || h.ora.ido - ido > 60000) {
          st.naplozott.set(forras, h.ora.ido);
          const nev = g.proto.toUpperCase();
          naplo(h, r, `%${nev}-4-BADAUTH: Bad authentication from ${forras}, group ${g.szam}, remote state ${NEV[m.allapot] || m.allapot}`,
            `bad authentication from ${forras}`);
        }
        continue;
      }
    }
    if (g.leallitva) continue;
    if (g.proto === 'vrrp') vrrpHallott(h, r, p, g, fam, st, m, forras);
    else hsrpHallott(h, r, p, g, fam, st, m, forras);
    ujra(h, r, p, g, fam);
  }
}

function vrrpHallott(h, r, p, g, fam, st, m, x) {
  const en = sajatIp(p, fam);
  const most = h.ora.ido;
  if (st.allapot === 'backup') {
    if (m.leall || m.prio === 0) {
      st.masterDown = most + ((256 - st.hatPrio) / 256) * 1000;
    } else if (!g.preempt || m.prio >= st.hatPrio) {
      st.master = { ip: x, prio: m.prio, hello: m.hello };
      st.masterDown = most + masterDownIdo(g, st);
      st.preemptIdo = null;
    } else if (st.preemptIdo === null) {
      st.preemptIdo = most + g.preemptKesl;
    }
  } else if (st.allapot === 'master') {
    if (m.prio > st.hatPrio || (m.prio === st.hatPrio && kulonbseg(m.prio, x, st.hatPrio, en, fam) > 0)) {
      st.master = { ip: x, prio: m.prio, hello: m.hello };
      valt(h, r, p, g, fam, st, 'backup');
    }
  }
}

function hsrpHallott(h, r, p, g, fam, st, m, x) {
  const en = sajatIp(p, fam);
  const most = h.ora.ido;
  const lejar = most + m.hold;
  const enyem = () => kulonbseg(st.hatPrio, en, m.prio, x, fam); // pozitív: mi vagyunk az erősebbek
  const SZ = st.allapot;

  if (g.proto === 'glbp') glbpTag(h, r, p, g, fam, st, m, x, most);

  // Amit a hello-ból megtudtunk: ki az aktív, ki a készenléti.
  if (m.allapot === 'active') {
    st.aktiv = { ip: x, prio: m.prio, lejar };
    if (st.tartalek && st.tartalek.ip === x) st.tartalek = null;
    if (g.proto === 'glbp' && m.kiosztas && SZ !== 'active') glbpKiosztasFelvesz(h, r, p, g, fam, st, m, x);
  } else if (m.allapot === 'standby') {
    st.tartalek = { ip: x, prio: m.prio, lejar };
    if (st.aktiv && st.aktiv.ip === x) st.aktiv = null;
  } else if (st.aktiv && st.aktiv.ip === x) {
    st.aktiv = null; // lemondott
  } else if (st.tartalek && st.tartalek.ip === x) {
    st.tartalek = null;
  }
  if (SZ === 'listen') {
    if (st.aktiv) st.aktivLejar = st.aktiv.lejar;
    if (st.tartalek) st.tartalekLejar = st.tartalek.lejar;
  }
  if (SZ === 'standby' && st.aktiv) st.aktivLejar = st.aktiv.lejar;
  if (SZ === 'speak') {
    if (st.aktiv) st.aktivLejar = st.aktiv.lejar;
    if (st.tartalek) st.tartalekLejar = st.tartalek.lejar;
  }

  // Állapotváltások
  if (SZ === 'speak') {
    // Speak: csak egy nálunk erősebb, készenlétre törekvő társ (Standby vagy Speak) szorít vissza Listen-be.
    if ((m.allapot === 'standby' || m.allapot === 'speak') && enyem() < 0) valt(h, r, p, g, fam, st, 'listen');
  } else if (SZ === 'standby') {
    if (m.allapot === 'standby' && enyem() < 0) valt(h, r, p, g, fam, st, 'listen');
  } else if (SZ === 'active') {
    if (m.allapot === 'active') {
      if (enyem() < 0) valt(h, r, p, g, fam, st, 'speak');
      else kuld(h, r, p, g, fam, st);
    }
  }
  ujraErtekel(h, r, p, g, fam, st);
}

/** Fennáll-e az átvétel feltétele (preempt): van aktív router, nálunk magasabb a prioritás, és be van kapcsolva a preempt. */
function atveheti(h, r, p, g, fam, st) {
  if (!g.preempt || !st.aktiv) return false;
  if (st.allapot === 'active' || st.allapot === 'init') return false;
  return kulonbseg(st.hatPrio, sajatIp(p, fam), st.aktiv.prio, st.aktiv.ip, fam) > 0;
}

/** A hatásos prioritás frissítése (track), és a preempt-időzítő beállítása / törlése. */
function ujraErtekel(h, r, p, g, fam, st) {
  st.hatPrio = hatasosPrio(r, p, g, fam);
  if (g.proto === 'glbp') glbpSulyFrissit(h, r, g, st);
  if (g.proto === 'vrrp') {
    if (st.allapot === 'backup' && g.preempt && st.master && st.hatPrio > st.master.prio) {
      if (st.preemptIdo === null) st.preemptIdo = h.ora.ido + g.preemptKesl;
    } else if (st.allapot === 'backup' && !(g.preempt && st.master && st.hatPrio > st.master.prio)) {
      st.preemptIdo = null;
    }
    return;
  }
  if (atveheti(h, r, p, g, fam, st)) {
    if (st.preemptIdo === null) st.preemptIdo = h.ora.ido + g.preemptKesl;
  } else {
    st.preemptIdo = null;
  }
}

// ---------------------------------------------------------------------------
// Időzítők
// ---------------------------------------------------------------------------

function lejart(h, r, p, g, fam) {
  const st = allapot(g, fam);
  if (!st || st.allapot === 'init') return;
  const most = h.ora.ido;
  ujraErtekel(h, r, p, g, fam, st);

  if (g.proto === 'vrrp') {
    if (st.allapot === 'master' && st.kovHello !== null && most >= st.kovHello) {
      kuld(h, r, p, g, fam, st);
      st.kovHello = most + g.hello;
    }
    if (st.allapot === 'backup') {
      if (st.preemptIdo !== null && most >= st.preemptIdo) {
        st.preemptIdo = null;
        if (g.preempt && st.master && st.hatPrio > st.master.prio) { valt(h, r, p, g, fam, st, 'master'); return; }
      }
      if (st.masterDown !== null && most >= st.masterDown) { valt(h, r, p, g, fam, st, 'master'); return; }
    }
    ujra(h, r, p, g, fam);
    return;
  }

  if (st.preemptIdo !== null && most >= st.preemptIdo) {
    st.preemptIdo = null;
    if (atveheti(h, r, p, g, fam, st)) { valt(h, r, p, g, fam, st, 'active'); return; }
  }
  if (st.kovHello !== null && most >= st.kovHello) {
    kuld(h, r, p, g, fam, st);
    st.kovHello = most + g.hello;
    if (g.proto === 'glbp' && st.allapot === 'active') avgKarbantart(h, r, p, g, fam, st);
  }
  if (st.aktivLejar !== null && most >= st.aktivLejar) {
    st.aktiv = null;
    st.aktivLejar = null;
    if (st.allapot === 'standby') { valt(h, r, p, g, fam, st, 'active'); return; }
    if (st.allapot === 'listen') { valt(h, r, p, g, fam, st, 'speak'); return; }
  }
  if (st.tartalekLejar !== null && most >= st.tartalekLejar) {
    st.tartalek = null;
    st.tartalekLejar = null;
    if (st.allapot === 'speak') { valt(h, r, p, g, fam, st, 'standby'); return; }
    if (st.allapot === 'listen') { valt(h, r, p, g, fam, st, 'speak'); return; }
  }
  if (st.allapot === 'speak' && st.tartalekLejar === null && !st.tartalek) st.tartalekLejar = most + g.hold;
  ujra(h, r, p, g, fam);
}

// ---------------------------------------------------------------------------
// GLBP: AVG, AVF-ek, terheléselosztás
// ---------------------------------------------------------------------------

function glbpTag(h, r, p, g, fam, st, m, x, most) {
  const t = st.tagok.get(x) || { ip: x };
  Object.assign(t, { prio: m.prio, suly: m.suly === undefined ? 100 : m.suly, lejar: most + m.hold, allapot: m.allapot });
  st.tagok.set(x, t);
  if (st.allapot === 'active') avgKarbantart(h, r, p, g, fam, st);
}

/** Az AVG kiosztása: a rendszer által tudott tagok, forwarder-számokkal. */
function avgKezd(h, r, p, g, fam, st) {
  const en = sajatIp(p, fam);
  if (!st.kiosztas.some((s) => s.ip === en)) {
    const n = szabadFwd(st);
    if (n) st.kiosztas.push({ n, ip: en, halott: false, takeover: null, letiltva: false, suly: st.suly, halottIdo: null });
  }
  for (const s of st.kiosztas) if (s.ip !== en && !st.tagok.has(s.ip)) st.tagok.set(s.ip, { ip: s.ip, prio: 0, suly: s.suly, lejar: h.ora.ido + g.hold, allapot: 'listen' });
  st.sajatFwd = (st.kiosztas.find((s) => s.ip === en) || {}).n || null;
  avgKarbantart(h, r, p, g, fam, st);
}

function szabadFwd(st) {
  for (let n = 1; n <= MAX_AVF; n++) if (!st.kiosztas.some((s) => s.n === n)) return n;
  return 0;
}

function avgKarbantart(h, r, p, g, fam, st) {
  if (st.allapot !== 'active') return;
  const most = h.ora.ido;
  const en = sajatIp(p, fam);
  const eleg = (ip) => ip === en || (st.tagok.has(ip) && st.tagok.get(ip).lejar > most);
  for (const [ip, t] of st.tagok) {
    if (t.lejar > most && !st.kiosztas.some((s) => s.ip === ip)) {
      const n = szabadFwd(st);
      if (n) st.kiosztas.push({ n, ip, halott: false, takeover: null, letiltva: false, suly: t.suly, halottIdo: null });
    }
  }
  for (const s of st.kiosztas) {
    const t = s.ip === en ? { suly: st.suly } : st.tagok.get(s.ip);
    const el = eleg(s.ip);
    if (el && s.halott) { s.halott = false; s.halottIdo = null; }
    if (!el && !s.halott) { s.halott = true; s.halottIdo = most; }
    s.suly = t ? t.suly : s.suly;
    s.letiltva = !!t && t.suly !== undefined && g.alsoKuszob !== null && (s.ip === en ? st.sulyLetiltva : t.suly < g.alsoKuszob);
    const gond = s.halott || s.letiltva;
    if (gond) {
      const seg = st.kiosztas.find((x) => x !== s && !x.halott && !x.letiltva && (x.ip === en || eleg(x.ip)));
      s.takeover = seg ? seg.ip : null;
    } else {
      s.takeover = null;
    }
    s.lejart = !!s.halott && most - s.halottIdo > g.atiranyitas;
  }
  st.kiosztas = st.kiosztas.filter((s) => !(s.halott && most - s.halottIdo > g.idotullepes));
  st.sajatFwd = (st.kiosztas.find((s) => s.ip === en) || {}).n || null;
}

function glbpKiosztasFelvesz(h, r, p, g, fam, st, m, x) {
  st.kiosztas = m.kiosztas.map((s) => ({ ...s }));
  const en = sajatIp(p, fam);
  const sajat = st.kiosztas.find((s) => s.ip === en);
  const regi = st.sajatFwd;
  st.sajatFwd = sajat ? sajat.n : null;
  if (st.sajatFwd && st.sajatFwd !== regi) {
    naplo(h, r, `%GLBP-6-FWDSTATECHANGE: ${p.nev} Grp ${g.szam} Fwd ${st.sajatFwd} state Listen -> Active`, `glbp forwarder ${st.sajatFwd} active`);
    ingyenes(h, r, p, g, fam, st.sajatFwd);
  }
}

function glbpSulyFrissit(h, r, g, st) {
  st.suly = glbpSuly(r, g);
  if (g.alsoKuszob === null) { st.sulyLetiltva = false; return; }
  const felso = g.felsoKuszob === null ? g.suly : g.felsoKuszob;
  if (!st.sulyLetiltva && st.suly < g.alsoKuszob) st.sulyLetiltva = true;
  else if (st.sulyLetiltva && st.suly >= felso) st.sulyLetiltva = false;
}

/** Az AVG által ARP-válaszban kiadott virtuális MAC (terheléselosztás); null, ha nincs használható forwarder. */
function avgVmac(p, g, fam, st, kerdezoMac) {
  const lista = st.kiosztas.filter((s) => !s.letiltva && !s.lejart).sort((a, b) => a.n - b.n);
  if (!lista.length) return vmac(p, g, fam, 1);
  let s;
  if (g.terheles === 'host-dependent') {
    let n = 0;
    for (const c of kerdezoMac) n = (n * 31 + c.charCodeAt(0)) >>> 0;
    s = lista[n % lista.length];
  } else if (g.terheles === 'weighted') {
    const osszesen = lista.reduce((a, x) => a + Math.max(1, x.suly || 0), 0);
    // Súlyozott körforgás: a kiosztott sorszám a súlyok arányában oszlik meg.
    let k = st.rr++ % osszesen;
    s = lista.find((x) => { k -= Math.max(1, x.suly || 0); return k < 0; }) || lista[0];
  } else {
    s = lista[st.rr++ % lista.length];
  }
  return vmac(p, g, fam, s.n);
}

// ---------------------------------------------------------------------------
// Az adatsík kapcsolódása a routermaghoz
// ---------------------------------------------------------------------------

function aktivCsoportok(r, p, fam) {
  const l = [];
  if (!p.fhrp) return l;
  for (const g of p.fhrp.csoportok) {
    if (!csaladok(g).includes(fam)) continue;
    const st = allapot(g, fam);
    if (st && (st.allapot === 'active' || st.allapot === 'master')) l.push({ g, st });
  }
  return l;
}

/**
 * ARP-kérés egy virtuális IPv4-címre: ha ez a router az aktív / master / AVG, megadja a választ.
 * @returns {{mac: string, forrasMac: string}|null}
 */
export function fhrpArp(r, p, celIp, kerdezoMac) {
  for (const { g, st } of aktivCsoportok(r, p, 4)) {
    if (g.vip4 !== celIp) continue;
    if (g.proto === 'glbp') {
      const mac = avgVmac(p, g, 4, st, kerdezoMac);
      return { mac, forrasMac: p.mac };
    }
    const mac = vmac(p, g, 4);
    return { mac, forrasMac: mac };
  }
  return null;
}

/** Szomszéd-kérés egy virtuális IPv6-címre. */
export function fhrpNd(r, p, cel, kerdezoMac) {
  for (const { g, st } of aktivCsoportok(r, p, 6)) {
    if (!vip6Lista(p, g).some((c) => ipv6Szoveg(c) === cel)) continue;
    if (g.proto === 'glbp') return { mac: avgVmac(p, g, 6, st, kerdezoMac), forrasMac: p.mac };
    const mac = vmac(p, g, 6);
    return { mac, forrasMac: mac };
  }
  return null;
}

/** A router a virtuális cím jelenlegi gazdája-e (pl. ping a virtuális címre; az aktív / master válaszol). */
export function fhrpSajatIp4(r, ip) {
  for (const p of l3Portok(r)) for (const { g } of aktivCsoportok(r, p, 4)) if (g.vip4 === ip) return true;
  return false;
}

export function fhrpSajatIp6(r, cim) {
  for (const p of l3Portok(r)) for (const { g } of aktivCsoportok(r, p, 6)) if (vip6Lista(p, g).some((c) => ipv6Szoveg(c) === cim)) return true;
  return false;
}

/**
 * A router kapja-e a keretet, ha a cél-MAC egy virtuális MAC: az aktív / master (HSRP, VRRP), illetve a GLBP-forwarder.
 */
export function fhrpMacSajat(r, p, mac) {
  if (!p.fhrp) return false;
  for (const g of p.fhrp.csoportok) {
    for (const fam of csaladok(g)) {
      const st = allapot(g, fam);
      if (!st) continue;
      if (g.proto === 'glbp') {
        if (st.allapot === 'init') continue;
        const en = sajatIp(p, fam);
        for (const s of st.kiosztas) {
          if (vmac(p, g, fam, s.n) !== mac) continue;
          if (s.ip === en && !s.letiltva) return true;
          if (s.takeover === en) return true;
        }
        continue;
      }
      if ((st.allapot === 'active' || st.allapot === 'master') && vmac(p, g, fam) === mac) return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Indítás, változások
// ---------------------------------------------------------------------------

/**
 * A router FHRP-beállítása megváltozott (parancs, port le / fel): az állapotok összehangolása.
 * Új csoport elindul, a törölt leáll, a leállított portú csoport Init-be megy.
 * @param {import('./halozat.js').Halozat} h
 */
export function fhrpValtozott(h, r) {
  if (!h) return;
  const a = regiszter(r);
  const most = h.ora.ido;
  const mostani = new Set();
  for (const p of l3Portok(r)) {
    if (!p.fhrp) continue;
    for (const g of p.fhrp.csoportok) {
      const m = ALLAPOT.get(g) || {};
      ALLAPOT.set(g, m);
      for (const fam of [4, 6]) {
        if (!csaladok(g).includes(fam)) {
          if (m[fam]) { megallit(h, r, p, g, fam, m[fam]); delete m[fam]; }
          continue;
        }
        if (!m[fam]) {
          m[fam] = ujSt(fam);
          m[fam].mikor = most;
        }
        const st = m[fam];
        mostani.add(st);
        a.be.set(st, { p, g, fam, st });
        const mukodhet = mukodik(p, g, fam);
        st.hatPrio = hatasosPrio(r, p, g, fam);
        st.suly = glbpSuly(r, g);
        if (!mukodhet && st.allapot !== 'init') {
          if ((st.allapot === 'active' || st.allapot === 'master') && g.proto !== 'glbp' && g.leallitva && portFent(p)) kuld(h, r, p, g, fam, st, { leall: true });
          valt(h, r, p, g, fam, st, 'init');
        } else if (mukodhet && st.allapot === 'init') {
          const kezdo = g.proto === 'vrrp' ? 'backup' : 'listen';
          st.master = null;
          if (g.proto === 'vrrp' && tulajdonos(p, g, fam)) {
            st.allapot = 'backup';
            valt(h, r, p, g, fam, st, 'master');
          } else {
            valt(h, r, p, g, fam, st, kezdo);
          }
        } else if (mukodhet) {
          ujraErtekel(h, r, p, g, fam, st);
          // A VRRP-tulajdonosság (a virtuális cím = a saját cím) menet közben is változhat.
          if (g.proto === 'vrrp' && st.allapot === 'backup' && tulajdonos(p, g, fam)) valt(h, r, p, g, fam, st, 'master');
          ujra(h, r, p, g, fam);
        }
      }
    }
  }
  for (const [st, e] of [...a.be]) {
    if (!mostani.has(st)) {
      megallit(h, r, e.p, e.g, e.fam, st);
      a.be.delete(st);
    }
  }
}

function megallit(h, r, p, g, fam, st) {
  if ((st.allapot === 'master' || st.allapot === 'active') && portFent(p) && g.proto !== 'glbp') kuld(h, r, p, g, fam, st, { leall: true });
  if (st.esemeny) h.ora.lemond(st.esemeny);
  st.esemeny = null;
  st.allapot = 'init';
}

/** Egy port feljött / leesett. */
export function fhrpPortValtozott(h, r) {
  if (r.tipus === 'router' || r.l3) fhrpValtozott(h, r);
}

/**
 * A követés másodpercenkénti vizsgálata (a track-objektumok állapota változhat anélkül, hogy port-esemény lenne,
 * pl. az útvonal eltűnik a routing táblából).
 * @param {import('./halozat.js').Halozat} h
 */
export function fhrpIndit(h) {
  const lep = () => {
    for (const r of h.eszkozok) {
      if (r.tipus !== 'router') continue;
      for (const { p, g, fam, st } of fhrpCsoportok(r)) {
        if (st.allapot === 'init') continue;
        const regi = st.hatPrio;
        const regiSuly = st.suly;
        ujraErtekel(h, r, p, g, fam, st);
        if (regi !== st.hatPrio || regiSuly !== st.suly) {
          if (g.proto === 'vrrp' && st.allapot === 'master') kuld(h, r, p, g, fam, st);
          ujra(h, r, p, g, fam);
        }
      }
    }
    h.ora.utemez(1000, lep);
  };
  h.ora.utemez(1000, lep);
}

/** A hálózat összes routerének FHRP-ját elindítja (feladat-betöltéskor, a kiinduló beállítások után). */
export function fhrpMindIndit(h) {
  for (const r of h.eszkozok) if (r.tipus === 'router') fhrpValtozott(h, r);
}

// ---------------------------------------------------------------------------
// Lekérdezések a show-hoz és az ellenőrzéshez
// ---------------------------------------------------------------------------

/**
 * A csoport mostani állapota, olvasható alakban.
 * @returns {{allapot: string, szerep: string, aktivIp: string|null, tartalekIp: string|null, masterIp: string|null,
 *   prio: number, vmac: string, vip: string, fwdSzam: number|null, kiosztas: Object[]}}
 */
export function fhrpLeiras(r, p, g, fam) {
  const st = allapot(g, fam) || ujSt(fam);
  const en = sajatIp(p, fam);
  const valaszt = (x) => (x ? (x.ip === en ? 'local' : x.ip) : null);
  return {
    allapot: st.allapot,
    szerep: st.allapot,
    aktivIp: st.allapot === 'active' ? 'local' : valaszt(st.aktiv),
    aktivPrio: st.allapot === 'active' ? st.hatPrio : st.aktiv && st.aktiv.prio,
    tartalekIp: st.allapot === 'standby' ? 'local' : valaszt(st.tartalek),
    tartalekPrio: st.allapot === 'standby' ? st.hatPrio : st.tartalek && st.tartalek.prio,
    masterIp: st.allapot === 'master' ? 'local' : valaszt(st.master),
    prio: st.hatPrio,
    vmac: vmac(p, g, fam, st.sajatFwd || 1),
    vip: vipSzoveg(p, g, fam),
    fwdSzam: st.sajatFwd,
    kiosztas: st.kiosztas,
    mikor: st.mikor,
    valtozasok: st.valtozasok,
    suly: st.suly,
    sulyLetiltva: st.sulyLetiltva,
    tagok: st.tagok,
    kovHello: st.kovHello,
    aktivLejar: st.aktiv ? st.aktiv.lejar : null,
    tartalekLejar: st.tartalek ? st.tartalek.lejar : null,
    masterDown: st.masterDown,
    en,
  };
}
