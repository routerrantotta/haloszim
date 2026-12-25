/**
 * BGP-szabályok: Cisco prefix-list, as-path access-list, route-map, és a RouterOS
 * /routing filter rule. Mindkét gyártónál ugyanaz a hívás: bgpSzur(r, név, út).
 * Az út: { halozat, hossz, asPath, sajat } (sajat: saját hirdetésű hálózat, nincs AS_PATH-ja).
 * Az eredmény: null = eldobva, egyébként a módosítások.
 */
import { ipSzam, halozatSzam } from './ip.js';
import { junosSzur } from './junos-hazirend.js';

/** 'A.B.C.D/n' → { halozat, hossz }, vagy null. */
export function prefixBont(s) {
  const m = /^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/.exec(String(s));
  if (!m || m[1].split('.').some((x) => Number(x) > 255) || Number(m[2]) > 32) return null;
  const hossz = Number(m[2]);
  return { halozat: halozatSzam(ipSzam(m[1]), hossz), hossz };
}

const benne = (u, p) => u.hossz >= p.hossz && halozatSzam(u.halozat, p.hossz) === p.halozat;

/** Egy Cisco prefix-list döntése. A nem létező lista mindent enged. */
export function prefixListaEnged(r, nev, u) {
  const lista = (r.prefixListak || {})[nev];
  if (!lista || !lista.length) return true;
  for (const e of lista) {
    if (!benne(u, e)) continue;
    const min = e.ge ?? e.hossz;
    const max = e.le ?? (e.ge !== null ? 32 : e.hossz);
    if (u.hossz >= min && u.hossz <= max) return e.muvelet === 'permit';
  }
  return false;
}

/** Az IOS AS_PATH-reguláris kifejezése (szövegen illeszkedik; a „_” határjel). null = hibás. */
export function ciscoRegex(minta) {
  if (!/^[0-9 ^$.*+?|()[\]_-]+$/.test(minta)) return null;
  try {
    return new RegExp(minta.replace(/_/g, '(?:^|$| )'));
  } catch {
    return null;
  }
}

function asListaEnged(r, szam, u) {
  const szoveg = u.asPath.join(' ');
  for (const e of (r.asPathListak || {})[szam] || []) {
    const re = ciscoRegex(e.minta);
    if (re && re.test(szoveg)) return e.muvelet === 'permit';
  }
  return false;
}

function ciscoSzur(r, nev, u) {
  for (const b of (r.routeMaps || {})[nev] || []) {
    if (b.prefixListak?.length && !b.prefixListak.some((n) => prefixListaEnged(r, n, u))) continue;
    if (b.asPathok?.length && !b.asPathok.some((n) => asListaEnged(r, n, u))) continue;
    if (b.muvelet === 'deny') return null;
    return { localPref: b.localPref, med: b.med ?? null, prepend: b.prepend || [] };
  }
  return null; // a route-map végén (és nem létező route-mapnél) az út kiesik
}

/**
 * A RouterOS AS_PATH-reguláris kifejezése: AS-számokon (nem karaktereken) illeszkedik.
 * A visszaadott RegExp a „ 65001 65002” alakú szövegre való. null = hibás.
 */
export function mtRegex(minta) {
  const jelek = minta.match(/\d+|\[\^?[\d ,]+\]|[\^$.*+?|()]|\s+|./g) || [];
  let ki = '';
  for (const j of jelek) {
    if (/^\d+$/.test(j)) ki += `(?: ${j}(?!\\d))`;
    else if (j.startsWith('[') && j.length > 1) {
      const szamok = j.match(/\d+/g).join('|');
      ki += j[1] === '^' ? `(?: (?!(?:${szamok})(?!\\d))\\d+(?!\\d))` : `(?: (?:${szamok})(?!\\d))`;
    } else if (j === '.') ki += '(?: \\d+(?!\\d))';
    else if ('^$*+?|()'.includes(j)) ki += j;
    else if (!/^\s+$/.test(j)) return null;
  }
  try {
    return ki ? new RegExp(ki) : null;
  } catch {
    return null;
  }
}

const HASONLIT = {
  '==': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => a < b,
  '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b,
};

/** Egy feltétel → függvény(út), vagy null, ha a szimulátor nem érti. */
function feltetel(s) {
  let m = /^dst\s*(in\s|==|!=)\s*(\S+)$/.exec(s);
  if (m) {
    const p = prefixBont(m[2]);
    if (!p) return null;
    const op = m[1].trim();
    if (op === 'in') return (u) => benne(u, p);
    const egyenlo = (u) => u.halozat === p.halozat && u.hossz === p.hossz;
    return op === '==' ? egyenlo : (u) => !egyenlo(u);
  }
  m = /^(dst-len|bgp-path-len)\s+in\s+(\d+)(?:-|\.\.)(\d+)$/.exec(s);
  const ertek = (nev, u) => (nev === 'dst-len' ? u.hossz : u.asPath.length);
  if (m) {
    const [, nev, a, b] = m;
    return (u) => ertek(nev, u) >= Number(a) && ertek(nev, u) <= Number(b);
  }
  m = /^(dst-len|bgp-path-len)\s*(==|!=|<=|>=|<|>)\s*(\d+)$/.exec(s);
  if (m) {
    const [, nev, op, n] = m;
    return (u) => HASONLIT[op](ertek(nev, u), Number(n));
  }
  m = /^bgp-as-path\s+(.+)$/.exec(s);
  if (m) {
    const re = mtRegex(m[1].replace(/^"|"$/g, ''));
    return re ? (u) => !u.sajat && re.test(u.asPath.map((x) => ` ${x}`).join('')) : null;
  }
  return null;
}

const BEALLIT = {
  'bgp-local-pref': 'localPref', 'bgp-med': 'med', 'bgp-out-med': 'outMed', 'bgp-path-prepend': 'prependDb',
};

function muveletek(s) {
  const ki = [];
  for (const x of s.split(';').map((y) => y.trim()).filter(Boolean)) {
    const m = /^set\s+(\S+)\s+(\d+)$/.exec(x);
    if (m && BEALLIT[m[1]] && Number(m[2]) <= (m[1] === 'bgp-path-prepend' ? 16 : 4294967295)) ki.push([BEALLIT[m[1]], Number(m[2])]);
    else if (x === 'accept' || x === 'reject') ki.push(['dontes', x]);
    else return null;
  }
  return ki;
}

/**
 * Egy /routing filter rule szövege:
 *   „set bgp-local-pref 200; accept” vagy „if (feltétel && feltétel) { … } else { … }”.
 * @returns {{feltetelek: Function[], akkor: Array, egyebkent: Array}|null} null = a szimulátor nem érti
 */
export function mtSzabalyElemez(szabaly) {
  const s = String(szabaly).replace(/\\\$/g, '$').trim().replace(/;\s*$/, '');
  if (!s) return null;
  const m = /^if\s*\((.*)\)\s*\{([^{}]*)\}(?:\s*else\s*\{([^{}]*)\})?$/.exec(s);
  if (!m) {
    const akkor = muveletek(s);
    return akkor && akkor.length ? { feltetelek: [], akkor, egyebkent: [] } : null;
  }
  const feltetelek = m[1].split('&&').map((x) => feltetel(x.trim()));
  const akkor = muveletek(m[2]);
  const egyebkent = muveletek(m[3] || '');
  return feltetelek.every(Boolean) && akkor && egyebkent ? { feltetelek, akkor, egyebkent } : null;
}

function mtSzur(r, lanc, u) {
  const m = {};
  for (const s of r.mtRoutingSzurok || []) {
    if (s.letiltva || s.lanc !== lanc) continue;
    const e = mtSzabalyElemez(s.szabaly);
    if (!e) continue;
    for (const [mit, ertek] of e.feltetelek.every((f) => f(u)) ? e.akkor : e.egyebkent) {
      if (mit !== 'dontes') m[mit] = ertek;
      else if (ertek === 'reject') return null;
      else return { localPref: m.localPref ?? null, med: m.med ?? null, outMed: m.outMed ?? null, prependDb: m.prependDb ?? null, prepend: [] };
    }
  }
  return null; // a RouterOS a lánc végén eldobja az utat
}

/** A szűrő alkalmazása egy útra. Szűrő nélkül minden átmegy, változtatás nélkül. */
export function bgpSzur(r, nev, u) {
  // Junosban házirend nélkül is van alapértelmezés (nem-BGP útvonal nem megy ki).
  if (r.gyarto === 'juniper') return junosSzur(r, nev, u);
  if (!nev) return { localPref: null, med: null, prepend: [] };
  return r.gyarto === 'mikrotik' ? mtSzur(r, nev, u) : ciscoSzur(r, nev, u);
}
