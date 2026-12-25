/**
 * Többterületű OSPF célok: terület-típus, összevonás, virtual link, útvonal, újraelosztás.
 */

import { ospfBeall, ospfVlinkek, teruletBeall } from '../mag/ospf.js';
import { tabla4, tabla6 } from '../mag/utvonal.js';
import { ipSzam, ipSzoveg } from '../mag/ip.js';
import { ipv6Elemez, ipv6Szoveg } from '../mag/ipv6.js';

const nev = (cs) => (cs === 6 ? 'OSPFv3' : 'OSPF');
const rossz = (megjegyzes) => ({ ok: false, megjegyzes });
const jo = (megjegyzes) => ({ ok: true, megjegyzes });

function folyamat(f, c) {
  const r = f.eszkoz(c.eszkoz);
  return { r, o: ospfBeall(r, c.csalad || 4), cs: c.csalad || 4 };
}

/** Előtag egységes alakra (IPv4 és IPv6 is). */
function egyforma(x) {
  const [cim, hossz] = String(x).split('/');
  const c = cim.includes(':') ? ipv6Elemez(cim) : null;
  return `${c ? ipv6Szoveg(c).toLowerCase() : ipSzoveg(ipSzam(cim))}/${Number(hossz)}`;
}

const TIPUS = { '': 'normál', stub: 'stub', nssa: 'NSSA' };

export const OSPF_CELOK = {
  /** { eszkoz, terulet, fajta: ''|'stub'|'nssa', nincsOsszegzes?, alapHirdet?, csalad? } */
  'ospf-terulet'(f, c) {
    const { o, cs } = folyamat(f, c);
    if (!o) return rossz(`${c.eszkoz}-en nem fut ${nev(cs)}.`);
    const t = teruletBeall(o, c.terulet);
    if (t.tipus !== c.fajta) return rossz(`${c.eszkoz} (${nev(cs)}): a ${c.terulet}-s terület most ${TIPUS[t.tipus]} (${TIPUS[c.fajta]} kellene).`);
    if (c.nincsOsszegzes !== undefined && !!t.nincsOsszegzes !== c.nincsOsszegzes) {
      return rossz(`${c.eszkoz} (${nev(cs)}): ${c.nincsOsszegzes ? 'az ABR még küld be összegző LSA-kat (no-summary hiányzik)' : 'a no-summary be van kapcsolva, pedig nem kellene'}.`);
    }
    if (c.alapHirdet && !t.nssaAlap) return rossz(`${c.eszkoz} (${nev(cs)}): az ABR nem küld alapértelmezett útvonalat az NSSA területbe.`);
    return jo(`${c.eszkoz}: a ${c.terulet}-s terület ${TIPUS[t.tipus]}.`);
  },

  /** Összevonás az ABR-en: { eszkoz, terulet, prefix, csalad? } */
  'ospf-range'(f, c) {
    const { o, cs } = folyamat(f, c);
    if (!o) return rossz(`${c.eszkoz}-en nem fut ${nev(cs)}.`);
    const t = teruletBeall(o, c.terulet);
    const van = t.tartomanyok.some((x) => !x.nemHirdet && egyforma(x.prefix) === egyforma(c.prefix));
    return van ? jo(`${c.eszkoz}: ${c.prefix} összevonva.`) : rossz(`${c.eszkoz}: a ${c.terulet}-s területen nincs ${c.prefix} összevonás.`);
  },

  /** Összevonás az ASBR-en (külső útvonalak): { eszkoz, prefix, csalad? } */
  'ospf-kulso-osszegzes'(f, c) {
    const { o, cs } = folyamat(f, c);
    const van = o && (o.kulsoOsszegzes || []).some((x) => egyforma(x) === egyforma(c.prefix));
    return van ? jo(`${c.eszkoz}: a külső útvonalak ${c.prefix} alá vonva.`) : rossz(`${c.eszkoz} (${nev(cs)}): nincs ${c.prefix} külső összevonás.`);
  },

  /** { eszkoz, szomszed (router ID), terulet (tranzit), beirva?: elég, ha be van állítva, csalad? } */
  'ospf-vlink'(f, c) {
    const { r, o, cs } = folyamat(f, c);
    if (!o) return rossz(`${c.eszkoz}-en nem fut ${nev(cs)}.`);
    if (!teruletBeall(o, c.terulet).virtualLink.includes(c.szomszed)) {
      return rossz(`${c.eszkoz} (${nev(cs)}): nincs virtual link a(z) ${c.szomszed} felé a ${c.terulet}-s területen át.`);
    }
    if (!c.beirva && !ospfVlinkek(r, cs).some((v) => v.rid === c.szomszed)) {
      return rossz(`${c.eszkoz} (${nev(cs)}): a virtual link a(z) ${c.szomszed} felé nem él (a túloldalon is be kell állítani).`);
    }
    return jo(`${c.eszkoz}: virtual link a(z) ${c.szomszed} felé.`);
  },

  /** { eszkoz, halozat: 'cím/hossz', kod?: ''|'IA'|'E2'|'N2', nincs?: true } */
  'ospf-utvonal'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const cs = c.halozat.includes(':') ? 6 : 4;
    const e = (cs === 4 ? tabla4(r) : tabla6(r)).find((x) => x.kod === 'O'
      && egyforma(`${cs === 4 ? ipSzoveg(x.halozat) : ipv6Szoveg(x.halozat)}/${x.hossz}`) === egyforma(c.halozat));
    if (c.nincs) return e ? rossz(`${c.eszkoz} táblájában még benne van: ${c.halozat}.`) : jo(`${c.eszkoz} táblájában nincs ${c.halozat}.`);
    if (!e) return rossz(`${c.eszkoz} nem tanulta meg OSPF-fel: ${c.halozat}.`);
    if (c.kod !== undefined && (e.alKod || '') !== c.kod) {
      return rossz(`${c.eszkoz}: a ${c.halozat} útvonal kódja „O ${e.alKod || ''}” („O ${c.kod}” kellene).`);
    }
    return jo(`${c.eszkoz}: ${c.halozat} megvan.`);
  },

  /** { eszkoz, mit: 'static'|'connected', csalad? } */
  'ospf-ujraeloszt'(f, c) {
    const { o, cs } = folyamat(f, c);
    return o && o.ujraeloszt && o.ujraeloszt[c.mit]
      ? jo(`${c.eszkoz}: ${c.mit} útvonalak hirdetve.`)
      : rossz(`${c.eszkoz} (${nev(cs)}): a ${c.mit} útvonalak nincsenek újraelosztva.`);
  },
};
