/**
 * Indító konfiguráció (startup-config) a Cisco-jellegű routeren: a konfiguráció pillanatképe és visszatöltése.
 * A port-objektumok megmaradnak (a kábelek rájuk hivatkoznak), csak a tartalmuk áll vissza.
 * A pillanatkép a router „startup” és „indulo” (nem felsorolt) mezőjébe kerül.
 */

import { utFigyeloIndit } from '../mag/utfigyelo.js';
import { ciscoKliensBe } from '../mag/dhcp.js';

/** Üzemi (nem konfigurációs) mezők – ezek nem kerülnek a mentésbe. */
const UZEMI = new Set(['portok', 'arpTabla', 'ndTabla', 'halozat', 'startup', 'indulo', 'sshBelepett', 'dhcpKotesek', 'dhcpStat', 'ujraindulasok', 'gwAllapot']);

/** Mély másolat; a „latott”-ban előre felvett objektumok (a portok) hivatkozásként maradnak. */
function klon(v, latott) {
  if (v === null || typeof v !== 'object') return v;
  if (latott.has(v)) return latott.get(v);
  let k;
  if (Array.isArray(v)) {
    k = [];
    latott.set(v, k);
    for (const x of v) k.push(klon(x, latott));
  } else if (v instanceof Map) {
    k = new Map();
    latott.set(v, k);
    for (const [a, b] of v) k.set(klon(a, latott), klon(b, latott));
  } else if (v instanceof Set) {
    k = new Set();
    latott.set(v, k);
    for (const x of v) k.add(klon(x, latott));
  } else {
    k = {};
    latott.set(v, k);
    for (const [a, b] of Object.entries(v)) k[a] = klon(b, latott);
  }
  return k;
}

const portHivatkozasok = (portok) => new Map(portok.map((p) => [p, p]));
const mezokMasol = (o, ki, latott) => Object.fromEntries(Object.entries(o).filter(([k]) => !ki.has(k)).map(([k, v]) => [k, klon(v, latott)]));

export function pillanatkep(r) {
  const latott = portHivatkozasok(r.portok);
  return {
    mezok: mezokMasol(r, UZEMI, latott),
    portok: r.portok.map((obj) => ({ obj, adat: mezokMasol(obj, new Set(['fent']), latott) })),
    arp: Object.entries(r.arpTabla || {}).filter(([, b]) => b.statikus).map(([ip, b]) => [ip, { ...b }]),
  };
}

export function visszatolt(r, m) {
  const latott = portHivatkozasok(m.portok.map((x) => x.obj));
  for (const k of Object.keys(r)) if (!UZEMI.has(k) && !(k in m.mezok)) delete r[k];
  Object.assign(r, mezokMasol(m.mezok, new Set(), latott));
  r.portok = m.portok.map(({ obj, adat }) => {
    for (const k of Object.keys(obj)) if (k !== 'fent' && !(k in adat)) delete obj[k];
    return Object.assign(obj, mezokMasol(adat, new Set(), latott));
  });
  r.arpTabla = Object.fromEntries(m.arp.map(([ip, b]) => [ip, { ...b }]));
  r.ndTabla = {};
  // IP SLA: újraindítás után a mérés elölről indul.
  for (const s of Object.values(r.slak || {})) Object.assign(s, { elerheto: false, fut: false, siker: 0, hiba: 0, kovetkezoIdo: 0 });
  if (Object.values(r.slak || {}).some((s) => s.idozitett)) utFigyeloIndit(r.halozat);
  // „ip address dhcp”: újraindítás után a port újra címet kér.
  for (const p of r.portok) if (p.dhcpKliens) ciscoKliensBe(r, p);
}

/** Nem felsorolt mező beállítása (nem kerül bele a másolatokba). */
export function rejtettMezo(r, nev, ertek) {
  Object.defineProperty(r, nev, { value: ertek, enumerable: false, writable: true, configurable: true });
}
