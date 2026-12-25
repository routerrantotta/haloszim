/**
 * EtherChannel / link-aggregáció (több fizikai link egy logikai linkké fogva), gyártófüggetlenül.
 *
 *   Cisco:    interface Port-channel N  +  channel-group N mode on | active | passive | desirable | auto
 *   MikroTik: /interface bonding  mode=802.3ad | balance-xor | active-backup …  slaves=ether1,ether2
 *
 * A modell: a logikai port (Port-channel / bond) ugyanúgy egy port az eszköz `portok` listájában
 * (`logikai: true`), mint a fizikai portok. A hálózati réteg (halozat.js) vezeti át a kereteket:
 *   - a „kötegelt” (bundled) tagport (`csatornaBe`) felől érkező keretet a logikai portra érkezettnek veszi,
 *   - a logikai portra küldött keretet a hash szerint kiválasztott tagporton küldi ki.
 * Így az STP, a VLAN-kezelés, a MAC-tanulás, a bridge és a routolás a logikai portot egyetlen portnak látja.
 *
 * Egy tagport állapota (a „show etherchannel summary” jelölései):
 *   P  kötegelt (a logikai port része)         D  nem működik (nincs link)
 *   I  önálló (stand-alone: sima portként megy)    s  felfüggesztett (eltérő beállítás vagy sebesség)
 *   H  tartalék (hot-standby: több a tag a megengedettnél / active-backup)
 */

import { macNevbol } from './ethernet.js';
import { l3PortKeszit } from './l3.js';
import { stpValtozott } from './stp.js';
import { macTorolPort } from './kapcsolas.js';
import { szomszedTorol } from './router.js';

/** Legfeljebb ennyi tag lehet egyszerre kötegelve (Cisco: 8). */
export const MAX_TAG = 8;
/** A tárgyalás (LACP / PAgP) ennyi ms alatt zárul le a beállítás vagy a link felfutása után. */
export const TARGYALAS_IDO = 3000;
/** Cisco: a terheléselosztás gyári módja a 2960/3560-on. */
export const ALAP_HASH = 'src-mac';
/** Cisco: a választható terheléselosztási módok (port-channel load-balance …). */
export const HASH_MODOK = ['dst-ip', 'dst-mac', 'src-dst-ip', 'src-dst-mac', 'src-ip', 'src-mac'];
/** MikroTik: a transmit-hash-policy értékei. */
export const MT_HASH_MODOK = ['layer-2', 'layer-2-and-3', 'layer-3-and-4'];
/** MikroTik: a bonding üzemmódjai, amelyeket a szimulátor ismer. */
export const MT_BOND_MODOK = ['802.3ad', 'balance-xor', 'active-backup', 'balance-rr', 'balance-tlb', 'balance-alb', 'broadcast'];

const mt = (sw) => sw.gyarto === 'mikrotik';
const jn = (sw) => sw.gyarto === 'juniper';

/** Port sebessége Mbit/s-ban. */
export function sebesseg(p) {
  if (p.tipus === 'FastEthernet') return 100;
  if (p.tipus === 'sfp-sfpplus' || p.tipus === 'xe') return 10000;
  return 1000;
}

// ---------------------------------------------------------------------------
// Logikai portok létrehozása és keresése
// ---------------------------------------------------------------------------

/** A Cisco Port-channel létrehozása (ha még nincs), a számot a hívó ellenőrzi. */
export function poLetrehoz(sw, szam) {
  const nev = `Port-channel${szam}`;
  let po = sw.portok.find((p) => p.nev === nev);
  if (po) return po;
  po = {
    nev, rovid: `Po${szam}`, tipus: 'Port-channel', szam: String(szam), logikai: true,
    leallitva: false, accessVlan: 1, mod: 'dinamikus-auto', nativVlan: 1, fent: false,
    tagok: [], minLinks: 1, errdisabled: null, mac: macNevbol(`po:${sw.hostname}:${szam}`),
  };
  if (sw.l3) {
    po.routed = false;
    po.encapsulation = '';
    l3PortKeszit(po);
  }
  sw.portok.push(po);
  return po;
}

/** A MikroTik bond-interfész létrehozása. */
export function bondLetrehoz(sw, nev, b = {}) {
  const szam = (/(\d+)$/.exec(nev) || [0, '0'])[1];
  const po = {
    nev, rovid: nev, tipus: 'bonding', szam, logikai: true, leallitva: false, fent: false,
    mac: macNevbol(`bond:${sw.hostname}:${nev}`), komment: '', tagok: [], minLinks: 0, errdisabled: null,
    bond: {
      mod: b.mod || 'balance-rr', slaves: [], lacpMode: b.lacpMode || 'active', lacpRate: b.lacpRate || '30secs',
      hash: b.hash || 'layer-2', minLinks: 0, primary: 'none',
    },
  };
  sw.portok.push(po);
  return po;
}

/** A logikai port, amelyhez a tagport tartozik (név szerint), vagy undefined. */
export function poKeres(sw, nev) {
  return sw.portok.find((p) => p.logikai && p.nev === nev);
}

/** A logikai portok. */
export function logikaiPortok(sw) {
  return sw.portok.filter((p) => p.logikai);
}

/** A beállított tagportok (a fizikai portok, amelyek ehhez a logikai porthoz tartoznak), a port-sorrendben. */
export function tagokKonfig(sw, po) {
  return sw.portok.filter((p) => !p.logikai && p.csatorna && p.csatorna.po === po.nev);
}

/** A tagport tárgyalási módja: static | lacp-active | lacp-passive | pagp-desirable | pagp-auto | ab. */
export function tagProto(sw, p) {
  if (!p.csatorna) return null;
  if (jn(sw)) {
    // Junos: az ae interfész aggregated-ether-options lacp beállítása dönt; LACP nélkül statikus.
    const po = poKeres(sw, p.csatorna.po);
    if (!po) return null;
    return po.lacp ? `lacp-${po.lacp}` : 'static';
  }
  if (mt(sw)) {
    const po = poKeres(sw, p.csatorna.po);
    if (!po) return null;
    const b = po.bond;
    if (b.mod === '802.3ad') return b.lacpMode === 'passive' ? 'lacp-passive' : 'lacp-active';
    if (b.mod === 'balance-xor' || b.mod === 'balance-rr' || b.mod === 'broadcast') return 'static';
    return 'ab';
  }
  return { on: 'static', active: 'lacp-active', passive: 'lacp-passive', desirable: 'pagp-desirable', auto: 'pagp-auto' }[p.csatorna.mod] || 'static';
}

/** A protokoll „családja”: static | lacp | pagp | ab. */
export function protoCsalad(proto) {
  if (!proto) return null;
  return proto.split('-')[0] === 'lacp' ? 'lacp' : proto.split('-')[0] === 'pagp' ? 'pagp' : proto;
}

/** Egyeztethető-e a két oldal módja (azonos család, és legalább az egyik kezdeményez). */
function egyeztethetoE(a, b) {
  if (!a || !b) return false;
  if (a === 'static' && b === 'static') return true;
  const ok = (x, y) => (x === 'lacp-active' && (y === 'lacp-active' || y === 'lacp-passive'))
    || (x === 'lacp-passive' && y === 'lacp-active')
    || (x === 'pagp-desirable' && (y === 'pagp-desirable' || y === 'pagp-auto'))
    || (x === 'pagp-auto' && y === 'pagp-desirable');
  return ok(a, b);
}

// ---------------------------------------------------------------------------
// A kötegelés kiszámítása
// ---------------------------------------------------------------------------

/** A tagport kábelének túlsó vége: {eszkoz, port} (fizikai), vagy null. */
function fizSzomszed(h, sw, p) {
  if (!h) return null;
  const k = h.kabelVege(sw, p);
  if (!k) return null;
  return k.a.eszkoz === sw && k.a.port === p ? k.b : k.a;
}

/** A logikai port „2. rétegű” beállításai – ezeknek egyezniük kell a tagportokéval (Cisco). */
function beallitasEgyezik(sw, po, p) {
  if (mt(sw) || jn(sw)) return true; // a tagoknak itt nincs saját 2. rétegű beállításuk
  if (!!po.routed !== !!p.routed) return false;
  if (po.routed) return true;
  return po.mod === p.mod && po.accessVlan === p.accessVlan && po.nativVlan === p.nativVlan && String(po.engedett || '') === String(p.engedett || '');
}

/**
 * Egy logikai port tagjainak állapota.
 * @returns {{allapot: Map<string,string>, kotegelt: string[], hiba: string|null, csoport: string|null}}
 */
function kiertekel(sw, po, targyalva) {
  const h = sw.halozat;
  const tagok = tagokKonfig(sw, po);
  const allapot = new Map();
  const mukodo = tagok.filter((p) => p.fent && !p.leallitva);
  for (const p of tagok) if (!mukodo.includes(p)) allapot.set(p.nev, 'D');
  let jok = mukodo.slice();

  // Sebesség: az első működő taghoz képest eltérő sebességű tag felfüggesztődik.
  if (jok.length) {
    const seb = sebesseg(jok[0]);
    for (const p of jok.filter((x) => sebesseg(x) !== seb)) allapot.set(p.nev, 's');
    jok = jok.filter((p) => !allapot.has(p.nev));
  }
  // Beállítások (VLAN, mód, routed): a logikai porthoz képest eltérő tag felfüggesztődik.
  for (const p of jok.filter((x) => !beallitasEgyezik(sw, po, x))) allapot.set(p.nev, 's');
  jok = jok.filter((p) => !allapot.has(p.nev));

  // Tárgyalás: a tagok módja és a túloldal egyeztetése.
  const csoportok = new Map(); // kulcs → tagok
  const statikus = [];
  const abTagok = [];
  let hiba = null;
  for (const p of jok) {
    const proto = tagProto(sw, p);
    if (proto === 'static') { statikus.push(p); continue; }
    if (proto === 'ab') { abTagok.push(p); continue; }
    const tul = fizSzomszed(h, sw, p);
    const tp = tul && tul.eszkoz.portok && tul.port.csatorna ? tagProto(tul.eszkoz, tul.port) : null;
    // A tárgyalás időbe telik: új tag csak a tárgyalás lezárulta után csatlakozhat (aki már tag volt, marad).
    if (!tul || !egyeztethetoE(proto, tp) || (!targyalva && !p.csatornaBe)) { allapot.set(p.nev, 'I'); continue; }
    const kulcs = `${tul.eszkoz.hostname}|${tul.port.csatorna.po}`;
    if (!csoportok.has(kulcs)) csoportok.set(kulcs, []);
    csoportok.get(kulcs).push(p);
  }
  let kotegelt = [];
  if (statikus.length) kotegelt = statikus;
  else if (abTagok.length) {
    // active-backup: egyetlen aktív tag (a primary, különben az első működő), a többi tartalék.
    const elso = abTagok.find((p) => p.nev === po.bond.primary) || abTagok[0];
    kotegelt = [elso];
    for (const p of abTagok.filter((x) => x !== elso)) allapot.set(p.nev, 'H');
  } else if (csoportok.size) {
    // Egy kötegben csak egy túloldali eszköz (és Port-channel) tagjai lehetnek: a legelső tag csoportja nyer.
    const elsoCsoport = [...csoportok.entries()].sort((a, b) => tagok.indexOf(a[1][0]) - tagok.indexOf(b[1][0]))[0];
    kotegelt = elsoCsoport[1];
    for (const [kulcs, lista] of csoportok) if (kulcs !== elsoCsoport[0]) for (const p of lista) allapot.set(p.nev, 'I');
  }
  // Legfeljebb MAX_TAG tag: a többi tartalék (H), statikusnál felfüggesztett.
  if (kotegelt.length > MAX_TAG && !mt(sw)) {
    const proto = tagProto(sw, kotegelt[0]);
    for (const p of kotegelt.slice(MAX_TAG)) allapot.set(p.nev, proto === 'static' || protoCsalad(proto) === 'pagp' ? 's' : 'H');
    kotegelt = kotegelt.slice(0, MAX_TAG);
  }
  // Hibás összekötés: a statikus („on”) köteg túloldalán nincs ugyanilyen köteg, de két linken is ugyanahhoz az eszközhöz megy.
  if (targyalva && statikus.length >= 2 && !po.errdisabled && !mt(sw) && !jn(sw) && sw.stp && sw.stp.aktiv) {
    const eszkozonkent = new Map();
    for (const p of kotegelt) {
      const tul = fizSzomszed(h, sw, p);
      if (!tul) continue;
      const lista = eszkozonkent.get(tul.eszkoz) || [];
      lista.push(tul);
      eszkozonkent.set(tul.eszkoz, lista);
    }
    for (const lista of eszkozonkent.values()) {
      if (lista.length >= 2 && lista.some((t) => tagProto(t.eszkoz, t.port) !== 'static')) hiba = 'channel-misconfig';
    }
  }
  for (const p of kotegelt) allapot.set(p.nev, 'P');
  return { allapot, kotegelt: kotegelt.map((p) => p.nev), hiba, csoport: null };
}

/**
 * Az összes logikai port állapotának újraszámolása egy eszközön; ha valami változott, naplóz,
 * és szól az STP-nek. Visszaadja, változott-e valami.
 */
export function csatornaSzamol(sw, targyalva = true) {
  const h = sw.halozat;
  let valtozott = false;
  for (const po of logikaiPortok(sw)) {
    const regiTagok = new Set(po.tagok);
    const regiFent = po.fent;
    const regiAllapot = Object.fromEntries(tagokKonfig(sw, po).map((p) => [p.nev, p.ecAllapot]));
    const e = kiertekel(sw, po, targyalva);
    if (e.hiba && !po.errdisabled) {
      po.errdisabled = e.hiba;
      if (h) {
        h.naplo(sw, `%SPANTREE-2-CHNL_MISCFG: Detected loop due to etherchannel misconfiguration of ${po.rovid} ${tagokKonfig(sw, po).map((p) => p.rovid).join(' ')}`);
        h.naplo(sw, `%PM-4-ERR_DISABLE: channel-misconfig (STP) error detected on ${po.rovid}, putting ${po.rovid} in err-disable state`);
      }
    }
    const bontva = !!po.errdisabled;
    const tagok = tagokKonfig(sw, po);
    for (const p of tagok) {
      const all = bontva && e.allapot.get(p.nev) === 'P' ? 'D' : e.allapot.get(p.nev) || 'I';
      p.ecAllapot = all;
      p.csatornaBe = all === 'P';
    }
    po.tagok = bontva ? [] : e.kotegelt;
    po.osszSebesseg = po.tagok.reduce((o, n) => o + sebesseg(sw.portok.find((x) => x.nev === n)), 0);
    const minLinks = mt(sw) ? po.bond.minLinks : po.minLinks;
    po.fent = po.tagok.length > 0 && !po.leallitva && po.tagok.length >= Math.max(1, minLinks || 0);
    po.minNemTeljesul = po.tagok.length > 0 && po.tagok.length < Math.max(1, minLinks || 0);
    if (tagok[0] && !mt(sw)) po.mac = tagok[0].mac || po.mac;
    po.ecProto = tagok.length ? protoCsalad(tagProto(sw, tagok[0])) : null;

    const ujTagok = new Set(po.tagok);
    const valt = ujTagok.size !== regiTagok.size || [...ujTagok].some((n) => !regiTagok.has(n)) || regiFent !== po.fent
      || tagok.some((p) => regiAllapot[p.nev] !== p.ecAllapot);
    if (!valt) continue;
    valtozott = true;
    po.valtozasIdo = h ? h.ora.ido : 0;
    if (h) {
      for (const n of po.tagok) if (!regiTagok.has(n)) h.naplo(sw, `%EC-5-BUNDLE: Interface ${rovidNev(sw, n)} joined port-channel ${po.rovid}`);
      for (const n of regiTagok) if (!ujTagok.has(n) && !bontva) h.naplo(sw, `%EC-5-UNBUNDLE: Interface ${rovidNev(sw, n)} left the port-channel ${po.rovid}`);
      if (regiFent !== po.fent) {
        h.naplo(sw, `%LINK-3-UPDOWN: Interface ${po.nev}, changed state to ${po.fent ? 'up' : 'down'}`);
        h.naplo(sw, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${po.nev}, changed state to ${po.fent ? 'up' : 'down'}`);
      }
    }
    // A tagok és a logikai port MAC-táblabejegyzései érvénytelenek lettek.
    macTorolPort(sw, po.nev);
    for (const n of [...regiTagok, ...ujTagok]) macTorolPort(sw, n);
    if (regiFent !== po.fent && !po.fent && sw.arpTabla) szomszedTorol(sw, po.nev);
  }
  if (valtozott) {
    stpValtozott(sw);
    if (h) h.esemeny({ tipus: 'allapot' });
  }
  return valtozott;
}

function rovidNev(sw, nev) {
  const p = sw.portok.find((x) => x.nev === nev);
  return p ? p.rovid : nev;
}

/** Minden eszköz újraszámolása a hálózatban (vagy csak az egyedülálló eszközé). */
export function csatornaMind(h, eszkoz, targyalva = true) {
  if (!h) return csatornaSzamol(eszkoz, true);
  let valt = false;
  for (const e of h.eszkozok) if ((e.tipus === 'switch' || e.tipus === 'router') && e.portok.some((p) => p.logikai)) valt = csatornaSzamol(e, targyalva) || valt;
  return valt;
}

/** A tárgyalás lezárásának ütemezése (egyetlen időzítő a hálózaton). */
function targyalasIdozit(h, eszkoz) {
  if (h.ecIdozito) h.ora.lemond(h.ecIdozito);
  h.ecIdozito = h.ora.utemez(TARGYALAS_IDO, () => {
    h.ecIdozito = null;
    csatornaMind(h, eszkoz, true);
  });
}

/**
 * A csatorna beállítása megváltozott (parancs). A tárgyalás néhány másodpercig tart; a tagok
 * felvétele vagy kivétele addig „önálló” (I) marad. `azonnal`: nincs késleltetés (tesztek, statikus mód).
 */
export function csatornaValtozott(eszkoz, { azonnal = false } = {}) {
  const h = eszkoz.halozat;
  // A beállítás-egyezés (statikus, ill. a tag kivétele) azonnal érvényesül; a tárgyalt módok késleltetve.
  csatornaMind(h, eszkoz, !h || azonnal);
  if (h && !azonnal) targyalasIdozit(h, eszkoz);
}

/** Egy fizikai port linkje változott (fel / le): ha tag, a köteg újraszámolódik. */
export function csatornaPortValtozott(h, eszkoz, port) {
  const tul = fizSzomszed(h, eszkoz, port);
  if (!port.csatorna && !(tul && tul.port.csatorna)) return;
  csatornaMind(h, eszkoz, false);
  targyalasIdozit(h, eszkoz);
}

// ---------------------------------------------------------------------------
// Forgalom: leképezés a logikai és a fizikai portok között
// ---------------------------------------------------------------------------

/** A kötegelt tagport helyett a logikai port, egyébként maga a port. */
export function logikaiPort(eszkoz, port) {
  if (!port.csatornaBe || !port.csatorna) return port;
  return poKeres(eszkoz, port.csatorna.po) || port;
}

/** Az L2/L3 hash bemenetei a keretből. */
function hashAdat(keret) {
  const mac = (m) => parseInt(String(m || '0').slice(-2), 16) || 0;
  const ip = (s) => (s ? Number(String(s).split('.')[3]) || 0 : 0);
  const adat = keret.adat || {};
  const l4 = adat.tcp || adat.udp || {};
  return {
    sm: mac(keret.forrasMac), dm: mac(keret.celMac),
    van3: keret.tipus === 'ipv4' && !!adat.forrasIp, si: ip(adat.forrasIp), di: ip(adat.celIp),
    sp: Number(l4.forrasPort) || 0, dp: Number(l4.celPort) || 0, van4: !!(adat.tcp || adat.udp),
  };
}

/** A hash értéke a mód szerint (Cisco: a 8 vödörből választ a tagok között; MikroTik: maradékos osztás). */
export function hashErtek(sw, po, keret) {
  const d = hashAdat(keret);
  if (mt(sw)) {
    const pol = po.bond.hash;
    let v = d.sm ^ d.dm;
    if (pol === 'layer-2-and-3' && d.van3) v ^= d.si ^ d.di;
    if (pol === 'layer-3-and-4' && d.van3) v = (d.si ^ d.di) ^ (d.van4 ? (d.sp ^ d.dp) & 0xff : 0);
    return v;
  }
  const mod = sw.ecHash || ALAP_HASH;
  const ip = mod.includes('ip') && d.van3;
  const forras = ip ? d.si : d.sm;
  const cel = ip ? d.di : d.dm;
  if (mod === 'src-mac' || mod === 'src-ip') return forras;
  if (mod === 'dst-mac' || mod === 'dst-ip') return cel;
  return forras ^ cel;
}

/** Melyik tagporton megy ki a keret a logikai portról? null, ha nincs működő tag. */
export function tagValaszt(eszkoz, po, keret) {
  const tagok = po.tagok.map((n) => eszkoz.portok.find((p) => p.nev === n)).filter((p) => p && p.fent && !p.leallitva);
  if (!tagok.length) return null;
  if (tagok.length === 1) return tagok[0];
  if (mt(eszkoz) && po.bond.mod === 'broadcast') return tagok[0];
  const v = hashErtek(eszkoz, po, keret);
  return tagok[mt(eszkoz) ? v % tagok.length : (v & 7) % tagok.length];
}

/** Egy kötegelt tag szomszédja a logikai porton keresztül (a túloldali logikai portot is megadja). */
export function logikaiSzomszed(h, eszkoz, po) {
  for (const n of po.tagok) {
    const p = eszkoz.portok.find((x) => x.nev === n);
    if (!p || !p.fent) continue;
    const tul = fizSzomszed(h, eszkoz, p);
    if (tul) return { eszkoz: tul.eszkoz, port: logikaiPort(tul.eszkoz, tul.port) };
  }
  return null;
}

/** A STP útköltsége a logikai porton: a kötegelt tagok összes sebessége alapján. */
export function poSebesseg(sw, po) {
  return po.tagok.reduce((o, n) => o + sebesseg(sw.portok.find((p) => p.nev === n)), 0) || 0;
}

/** Cisco: a terheléselosztás kipróbálása (test etherchannel load-balance): melyik tagon menne ki a keret. */
export function probaTag(sw, po, keret) {
  return tagValaszt(sw, po, keret);
}
