/**
 * A kábel két végének sebesség- és duplex-egyeztetése (autonegotiation), egyszerűsítve.
 *
 * Szabályok (a valódi switchek viselkedését követve):
 *   - Minden port „hirdet” sebességeket: ha a `speed` parancs fix értéket adott, csak azt; egyébként a
 *     porttípus összes sebességét (FastEthernet: 10, 100; GigabitEthernet: 10, 100, 1000).
 *     A kapcsolat sebessége a közös sebességek közül a legnagyobb; ha nincs közös, nincs link.
 *   - Az egyeztetés (autoneg) csak akkor KI van kapcsolva egy porton, ha MIND a sebesség, MIND a duplex
 *     fix („speed 100” + „duplex full”). 1000 Mbit/s-on az egyeztetés mindig megy.
 *   - Duplex: ha mindkét oldalon megy az egyeztetés, a közös duplexből a full nyer (aki fix duplexet
 *     állított, csak azt hirdeti). Ha az egyik oldalon nincs egyeztetés, a másik „párhuzamos
 *     felismeréssel” csak a sebességet látja: a duplexe half lesz (1000 Mbit/s fölött full).
 *     Ha mindkét oldalon fix a duplex, mindkettő a sajátját használja.
 *   - Ha a két oldal duplexe eltér: duplex mismatch (a link „fent” van, de a forgalom hibás).
 *
 * A port beállításai: p.sebessegBeall (10|100|1000 vagy hiányzik = auto), p.duplexBeall ('full'|'half' vagy hiányzik = auto).
 */

/** Az ismert Ethernet-sebességek (Mbit/s). */
export const SEBESSEGEK = [10, 100, 1000];

/** A port legnagyobb sebessége Mbit/s-ban (ismeretlen típus: 1000). */
export function maxSebesseg(p) {
  if (p.tipus === 'FastEthernet') return 100;
  return 1000;
}

function hirdetett(p) {
  if (p.sebessegBeall) return [p.sebessegBeall];
  const m = maxSebesseg(p);
  return SEBESSEGEK.filter((s) => s <= m);
}

/** Be van-e kapcsolva az egyeztetés a porton (a 1000 Mbit/s-os sebesség esetén mindig be). */
function egyeztet(p, seb) {
  return seb >= 1000 || !(p.sebessegBeall && p.duplexBeall);
}

/**
 * A kábel két végének kapcsolat-paraméterei.
 * @param {Object} a – az egyik port
 * @param {Object} b – a másik port
 * @returns {{fent: boolean, seb: number, a: {duplex: 'full'|'half', auto: boolean, autoSeb: boolean}, b: {duplex: 'full'|'half', auto: boolean, autoSeb: boolean}, elteres: boolean}}
 *   fent: false, ha nincs közös sebesség (a link nem jön fel); elteres: duplex mismatch
 */
export function linkParam(a, b) {
  const kozos = hirdetett(a).filter((s) => hirdetett(b).includes(s));
  if (kozos.length === 0) {
    return { fent: false, seb: 0, a: { duplex: 'half', auto: false, autoSeb: false }, b: { duplex: 'half', auto: false, autoSeb: false }, elteres: false };
  }
  const seb = Math.max(...kozos);
  const ea = egyeztet(a, seb);
  const eb = egyeztet(b, seb);
  let da;
  let db;
  if (ea && eb) {
    const hird = (p) => (p.duplexBeall ? [p.duplexBeall] : ['full', 'half']);
    const k = hird(a).filter((d) => hird(b).includes(d));
    // Ha az egyik oldal csak full-t, a másik csak half-ot hirdet, nincs közös: mindenki a sajátját használja.
    if (k.length) da = db = k.includes('full') ? 'full' : 'half';
    else { da = a.duplexBeall; db = b.duplexBeall; }
  } else if (!ea && !eb) {
    da = a.duplexBeall;
    db = b.duplexBeall;
  } else {
    const parhuzamos = seb >= 1000 ? 'full' : 'half';
    da = ea ? parhuzamos : a.duplexBeall;
    db = eb ? parhuzamos : b.duplexBeall;
  }
  return {
    fent: true,
    seb,
    a: { duplex: da, auto: ea, autoSeb: !a.sebessegBeall },
    b: { duplex: db, auto: eb, autoSeb: !b.sebessegBeall },
    elteres: da !== db,
  };
}

/** Van-e a kábel valamelyik végén kézi sebesség/duplex (gyors ellenőrzés, hogy kell-e számolni). */
export function kezi(a, b) {
  return !!(a.sebessegBeall || a.duplexBeall || b.sebessegBeall || b.duplexBeall);
}

/**
 * A port „oldalának” paraméterei a kábelen át; kábel nélkül a beállítás alapján (egy port, egyedül).
 * @param {import('./halozat.js').Halozat | null} h
 * @returns {{fent: boolean, seb: number, duplex: 'full'|'half', auto: boolean, autoSeb: boolean, elteres: boolean, tul: Object|null}}
 */
export function portLink(h, eszkoz, port) {
  const tul = h && h.szomszed(eszkoz, port);
  if (!tul) {
    const seb = port.sebessegBeall || maxSebesseg(port);
    return { fent: false, seb, duplex: port.duplexBeall || 'full', auto: egyeztet(port, seb), autoSeb: !port.sebessegBeall, elteres: false, tul: null };
  }
  const lp = linkParam(port, tul.port);
  return { fent: lp.fent, seb: lp.seb, ...lp.a, elteres: lp.elteres, tul };
}
