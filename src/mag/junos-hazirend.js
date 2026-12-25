/**
 * Junos-szerű házirendek (policy-options policy-statement) kiértékelése.
 *
 * r.junosHazirend = { szabalyok: { nev: [{ from, then }] }, prefixListak: { nev: [előtag] }, asPathok: { nev: minta } }
 * A láncban a házirendek sorban futnak; az első „accept” vagy „reject” dönt. Ha egyik sem dönt,
 * a protokoll alapértelmezése érvényes (BGP-útvonal: átmegy, más forrás: nem).
 */
import { ipSzam, halozatSzam } from './ip.js';
import { ipv6Elemez, ipv6Szoveg, ipv6Halozat } from './ipv6.js';

/** A Junos AS_PATH-kifejezése (AS-számokon illeszkedik, a teljes útra). null = hibás. */
export function junosRegex(minta) {
  const jelek = String(minta).match(/\d+|\(\)|[.*+?|()]|\s+|./g) || [];
  let ki = '';
  for (const j of jelek) {
    if (/^\d+$/.test(j)) ki += `(?: ${j}(?!\\d))`;
    else if (j === '.') ki += '(?: \\d+(?!\\d))';
    else if (j === '()') ki += '';
    else if ('*+?|()'.includes(j)) ki += j;
    else if (!/^\s+$/.test(j)) return null;
  }
  try {
    return new RegExp(`^(?:${ki})$`);
  } catch {
    return null;
  }
}

function prefix(s) {
  const [c, h] = s.split('/');
  return { halozat: halozatSzam(ipSzam(c), Number(h)), hossz: Number(h) };
}

function szuroIllik(f, u) {
  const v6 = f.elotag.includes(':');
  if (v6 !== Array.isArray(u.halozat)) return false;
  let p;
  let benne;
  if (v6) {
    const [c, h] = f.elotag.split('/');
    p = { halozat: ipv6Halozat(ipv6Elemez(c), Number(h)), hossz: Number(h) };
    benne = u.hossz >= p.hossz && ipv6Szoveg(ipv6Halozat(u.halozat, p.hossz)) === ipv6Szoveg(p.halozat);
  } else {
    p = prefix(f.elotag);
    benne = u.hossz >= p.hossz && halozatSzam(u.halozat, p.hossz) === p.halozat;
  }
  if (!benne) return false;
  if (f.mod === 'orlonger') return true;
  if (f.mod === 'longer') return u.hossz > p.hossz;
  if (f.mod === 'upto') return u.hossz <= f.hossz;
  return u.hossz === p.hossz; // exact
}

function feltetelIllik(h, from, u) {
  if (from.protokollok.length && !from.protokollok.includes(u.protokoll || 'bgp')) return false;
  // route-filter és prefix-list: elég, ha valamelyik illeszkedik.
  if (from.szurok.length && !from.szurok.some((f) => szuroIllik(f, u))) return false;
  if (from.prefixListak.length && !from.prefixListak.some((n) => (h.prefixListak[n] || []).some((e) => {
    const p = prefix(e);
    return p.halozat === u.halozat && p.hossz === u.hossz;
  }))) return false;
  if (from.asPathok.length && !from.asPathok.some((n) => {
    const re = h.asPathok[n] !== undefined ? junosRegex(h.asPathok[n]) : null;
    return !!re && re.test(u.asPath.map((x) => ` ${x}`).join(''));
  })) return false;
  return true;
}

/**
 * @param {string} lanc – a házirendek neve szóközzel elválasztva ('' = nincs)
 * @returns {null|{localPref, med, prepend: number[], nextHopSelf: boolean}} null = az út eldobva
 */
export function junosSzur(r, lanc, u) {
  const h = r.junosHazirend || { szabalyok: {}, prefixListak: {}, asPathok: {} };
  const m = { localPref: null, med: null, prepend: [], nextHopSelf: false };
  for (const nev of String(lanc || '').split(' ').filter(Boolean)) {
    for (const t of h.szabalyok[nev] || []) {
      if (!feltetelIllik(h, t.from, u)) continue;
      const a = t.then;
      if (a.localPref !== undefined) m.localPref = a.localPref;
      if (a.med !== undefined) m.med = a.med;
      if (a.prepend) m.prepend = [...m.prepend, ...a.prepend];
      if (a.nextHopSelf) m.nextHopSelf = true;
      if (a.dontes === 'reject') return null;
      if (a.dontes === 'accept') return m;
    }
  }
  return (u.protokoll || 'bgp') === 'bgp' ? m : null;
}
