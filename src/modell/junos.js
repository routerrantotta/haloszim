/**
 * Juniper EX2300-24T jellegű switch (24 db ge-0/0/N + 4 db xe-0/1/N port).
 *
 * A Junos-szerű eszközön KÉT konfiguráció van:
 *   - az érvényes (committed): ez működik;
 *   - a jelölt (candidate): ezt szerkeszti a tanuló, és csak a commit után lép életbe.
 * Mindkettő „set” sorok listája (minden sor egy szótömb). Az érvényes konfigurációból ez a modul
 * számolja ki a switch állapotát (VLAN-ok, portok), amit a gyártófüggetlen motor használ.
 */

import { ujSwitch2960 } from './switch.js';
import { macNevbol } from '../mag/ethernet.js';
import { portValtozott } from '../mag/halozat.js';
import { macTorolPort } from '../mag/kapcsolas.js';
import { ujStp } from '../mag/stp.js';

function ujPort(tipus, szam, hostname) {
  const nev = `${tipus}-${szam}`;
  return {
    nev,
    rovid: nev,
    tipus,
    szam,
    leallitva: false,
    accessVlan: 1,
    mod: 'access', // a Junosban nincs DTP: a port gyárilag access
    nativVlan: null, // native-vlan-id nélkül a trunk eldobja a címke nélküli keretet
    engedett: null,
    nonegotiate: true,
    mac: macNevbol(`switch:${hostname}:${nev}`),
    fent: false,
  };
}

export function ujEx2300(beallitasok = {}) {
  const hostname = beallitasok.hostname || 'switch';
  const sw = ujSwitch2960({ hostname });
  sw.gyarto = 'juniper';
  sw.modell = 'ex2300-24t';
  sw.vtpMod = 'transparent'; // VTP nincs
  sw.vlanok = { 1: { nev: 'default', gyari: true, tamogatott: true } };
  sw.portok = [];
  for (let i = 0; i < 24; i++) sw.portok.push(ujPort('ge', `0/0/${i}`, hostname));
  for (let i = 0; i < 4; i++) sw.portok.push(ujPort('xe', `0/1/${i}`, hostname));
  sw.stp = ujStp('cisco');
  const alap = [['system', 'host-name', hostname], ['vlans', 'default', 'vlan-id', '1']];
  sw.junos = { ervenyes: alap, jelolt: alap.map((s) => [...s]), elozmeny: [], megerosites: null };
  return sw;
}

/** A sorok között azok, amelyek ezzel az előtaggal kezdődnek. */
export function alatta(sorok, elotag) {
  return sorok.filter((s) => s.length >= elotag.length && elotag.every((sz, i) => s[i] === sz));
}

function ertek(sorok, ...ut) {
  const s = alatta(sorok, ut).find((x) => x.length === ut.length + 1);
  return s ? s[ut.length] : undefined;
}

function nevek(sorok, ...ut) {
  return [...new Set(alatta(sorok, ut).filter((s) => s.length > ut.length).map((s) => s[ut.length]))];
}

/** VLAN neve → száma (a konfiguráció alapján); a tag megadható számmal is. */
function vlanSzam(sorok, tag) {
  if (/^\d+$/.test(tag)) {
    return nevek(sorok, 'vlans').some((n) => ertek(sorok, 'vlans', n, 'vlan-id') === tag) ? Number(tag) : null;
  }
  const id = ertek(sorok, 'vlans', tag, 'vlan-id');
  return id === undefined ? null : Number(id);
}

const ESW = ['unit', '0', 'family', 'ethernet-switching'];

/** A commit ellenőrzése: a hibák listája (üres = rendben). */
export function ellenorzes(sorok) {
  const hibak = [];
  const idk = new Map();
  for (const n of nevek(sorok, 'vlans')) {
    const id = ertek(sorok, 'vlans', n, 'vlan-id');
    if (id === undefined) continue;
    if (idk.has(id)) hibak.push(`[edit vlans ${n} vlan-id]`, `  VLAN-ID ${id} is already used by vlan ${idk.get(id)}`);
    idk.set(id, n);
  }
  for (const p of nevek(sorok, 'interfaces')) {
    const tagok = alatta(sorok, ['interfaces', p, ...ESW, 'vlan', 'members']).map((s) => s[s.length - 1]);
    const hely = `[edit interfaces ${p} unit 0 family ethernet-switching]`;
    for (const t of tagok) {
      if (t !== 'all' && vlanSzam(sorok, t) === null) hibak.push(hely, `  No vlan matches vlan tag ${t}`);
    }
    const trunk = ertek(sorok, 'interfaces', p, ...ESW, 'interface-mode') === 'trunk';
    if (!trunk && (tagok.length > 1 || tagok[0] === 'all')) {
      hibak.push(hely, '  Access interface cannot have more than one vlan member');
    }
  }
  return hibak;
}

/** Az érvényes konfiguráció alkalmazása a switchre (csak ami változott, az hat a hálózatra). */
export function alkalmaz(sw) {
  const c = sw.junos.ervenyes;
  sw.hostname = ertek(c, 'system', 'host-name') || 'switch';
  const vlanok = {};
  for (const n of nevek(c, 'vlans')) {
    const id = ertek(c, 'vlans', n, 'vlan-id');
    if (id !== undefined) vlanok[id] = { nev: n, gyari: n === 'default', tamogatott: true };
  }
  const regiVlanok = Object.keys(sw.vlanok).join();
  sw.vlanok = vlanok;
  const vlanValtozott = regiVlanok !== Object.keys(vlanok).join();
  for (const p of sw.portok) {
    const ut = ['interfaces', p.nev];
    const mod = ertek(c, ...ut, ...ESW, 'interface-mode') === 'trunk' ? 'trunk' : 'access';
    const tagok = alatta(c, [...ut, ...ESW, 'vlan', 'members']).map((s) => s[s.length - 1]);
    const nativ = ertek(c, ...ut, 'native-vlan-id');
    const uj = {
      mod,
      leallitva: alatta(c, [...ut, 'disable']).length > 0,
      accessVlan: mod === 'access' && tagok.length ? vlanSzam(c, tagok[0]) : 1,
      engedett: mod === 'trunk' && !tagok.includes('all') ? tagok.map((t) => vlanSzam(c, t)).sort((a, b) => a - b) : null,
      nativVlan: mod === 'trunk' && nativ !== undefined ? Number(nativ) : null,
    };
    p.leiras = ertek(c, ...ut, 'description') || '';
    const kulcs = (x) => JSON.stringify([x.mod, x.leallitva, x.accessVlan, x.engedett, x.nativVlan]);
    const valtozott = kulcs(p) !== kulcs(uj);
    const kapcsolt = p.leallitva !== uj.leallitva;
    Object.assign(p, uj);
    if (valtozott || vlanValtozott) macTorolPort(sw, p.nev);
    if (kapcsolt) portValtozott(sw, p);
  }
  if (sw.halozat) sw.halozat.esemeny({ tipus: 'allapot' });
}

const masol = (sorok) => sorok.map((s) => [...s]);
export const egyezik = (a, b) => JSON.stringify(a.map((s) => s.join(' ')).sort()) === JSON.stringify(b.map((s) => s.join(' ')).sort());

/** A jelölt konfiguráció érvényesítése. Visszaadja a hibákat (üres = sikerült). */
export function commit(sw) {
  const j = sw.junos;
  const hibak = (j.ellenoriz || ellenorzes)(j.jelolt);
  if (hibak.length) return hibak;
  if (!egyezik(j.ervenyes, j.jelolt)) {
    j.elozmeny.unshift(masol(j.ervenyes));
    if (j.elozmeny.length > 49) j.elozmeny.pop();
    j.ervenyes = masol(j.jelolt);
    (j.alkalmaz || alkalmaz)(sw);
  }
  return [];
}

/** rollback n: a korábbi konfiguráció betöltése a JELÖLTbe (0 = az érvényes). */
export function rollback(sw, n) {
  const j = sw.junos;
  const forras = n === 0 ? j.ervenyes : j.elozmeny[n - 1];
  if (!forras) return false;
  j.jelolt = masol(forras);
  return true;
}
