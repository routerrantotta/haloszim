/**
 * A RouterOS-szerű parancssor kimenetei: print (táblázat és detail), export, ping.
 *
 * A FORMÁT a RouterOS 7 kimeneteiről vettük (Flags:/Columns: fejléc, sorszám és jelzőbetűk a sor
 * elején, ;;; megjegyzés az elem fölött, a listák soronként egy elemmel) – a forrásokat lásd
 * docs/forrasok.md. Szöveget nem másoltunk, csak az elrendezést.
 */

import { menuUtbol, exportSorrend } from './fa.js';
import { olvas, ertekIr } from './parancssor.js';
import { ROS_VERZIO, macSzoveg } from '../../modell/mikrotik.js';
import { routerPing } from '../../mag/router.js';

// ---------------------------------------------------------------------------
// print – táblázat
// ---------------------------------------------------------------------------

/**
 * A sorok jelzőbetűi: csak azok a jelzők kerülnek a fejlécbe, amelyek valamelyik soron szerepelnek.
 * Az azonos „csoport”-ba tartozó jelzők (pl. c - CONNECT, b - BGP) egy oszlopon osztoznak, és a
 * fejlécben vesszővel, a csoportok pontosvesszővel vannak elválasztva (mint a RouterOS 7-ben).
 */
function jelzok(adat, elemek, sw) {
  const hasznalt = (adat.zaszlok || []).filter((z) => elemek.some((e) => z.fn(e, sw)));
  const csop = (z, i) => (z.csoport === undefined ? `#${i}` : `c${z.csoport}`);
  const csoportok = [];
  hasznalt.forEach((z, i) => {
    const k = csop(z, i);
    let c = csoportok.find((x) => x.k === k);
    if (!c) csoportok.push((c = { k, z: [] }));
    c.z.push(z);
  });
  const betuk = (e) => csoportok.map((c) => {
    const z = c.z.find((x) => x.fn(e, sw));
    return z ? z.betu : ' ';
  }).join('');
  const fejlec = csoportok.length ? `Flags: ${csoportok.map((c) => c.z.map((z) => `${z.betu} - ${z.nev}`).join(', ')).join('; ')}` : null;
  return { szel: Math.max(1, csoportok.length), betuk, fejlec };
}

/**
 * Táblázatos lista (a v7 alapértelmezett print kimenete).
 * @returns {string[]}
 */
export function tablaKiir(adat, sw) {
  const elemek = adat.elemek(sw);
  const j = jelzok(adat, elemek, sw);
  const osz = adat.oszlopok;
  const cellak = elemek.map((e) => osz.map((o) => {
    const v = o.ertek(e, sw);
    return Array.isArray(v) ? v : [v];
  }));
  const szel = osz.map((o, i) => Math.max(o.cim.length, ...cellak.map((c) => Math.max(0, ...c[i].map((x) => x.length)))));
  const iw = Math.max(1, String(Math.max(0, elemek.length - 1)).length);
  const sorBol = (idx, betuk, ertekek) => {
    const reszek = ertekek.map((v, i) => (osz[i].jobbra ? v.padStart(szel[i]) : v.padEnd(szel[i])));
    return `${idx.padEnd(iw)} ${betuk.padEnd(j.szel)} ${reszek.join('  ')}`.replace(/\s+$/, '');
  };
  const ki = [];
  if (j.fejlec) ki.push(j.fejlec);
  ki.push(`Columns: ${osz.map((o) => o.cim).join(', ')}`);
  ki.push(sorBol('#', '', osz.map((o) => o.cim)));
  const szamok = sorszamok(adat, elemek);
  elemek.forEach((e, n) => {
    if (e.komment || (e.elem && e.elem.komment)) ki.push(`;;; ${e.komment || e.elem.komment}`);
    const c = cellak[n];
    const sorok = Math.max(1, ...c.map((x) => x.length));
    for (let s = 0; s < sorok; s++) {
      const sorszam = szamok[n] === null ? '' : String(szamok[n]);
      ki.push(sorBol(s === 0 ? sorszam : '', s === 0 ? j.betuk(e) : '', c.map((x) => x[s] || '')));
    }
  });
  return ki;
}

// ---------------------------------------------------------------------------
// print detail
// ---------------------------------------------------------------------------

/** név=érték párok sorokba tördelve (a valódi eszköz is tördeli a hosszú sort). */
function tordel(parok, behuzas, szel = 100) {
  const sorok = [];
  let sor = '';
  for (const [n, v] of parok) {
    // Kényszerített sortörés (a RouterOS csoportonként új sorba ír: remote…, local…, output…).
    if (n === '\n') {
      if (sor) sorok.push(sor);
      sor = '';
      continue;
    }
    const resz = v === null ? n : `${n}=${v}`;
    if (sor && behuzas + sor.length + 1 + resz.length > szel) {
      sorok.push(sor);
      sor = resz;
    } else sor = sor ? `${sor} ${resz}` : resz;
  }
  if (sor) sorok.push(sor);
  return sorok.map((s) => ' '.repeat(behuzas) + s);
}

/**
 * Részletes lista (print detail; a bridge-nél ez az alap).
 * @returns {string[]}
 */
export function reszletesKiir(adat, sw, { detail = false } = {}) {
  const elemek = adat.elemek(sw);
  const j = jelzok(adat, elemek, sw);
  const iw = Math.max(2, String(Math.max(0, elemek.length - 1)).length + 1);
  const ki = [];
  if ((detail || adat.mindigFejlec) && adat.reszletesFejlec) ki.push(adat.reszletesFejlec);
  else if (j.fejlec) ki.push(j.fejlec);
  const szamok = sorszamok(adat, elemek);
  elemek.forEach((e, n) => {
    const parok = adat.reszletek
      ? adat.reszletek(sw, e)
      : adat.tulajdonsagok.filter((t) => !['comment', 'disabled'].includes(t.nev)).map((t) => [t.nev, olvas(t, e, sw)]);
    const sorszam = szamok[n] === null ? '' : String(szamok[n]);
    const fej = `${sorszam.padStart(iw)} ${j.betuk(e).padEnd(j.szel)} `;
    const komment = e.komment || (e.elem && e.elem.komment);
    const behuz = fej.length;
    const sorok = tordel(parok.map(([a, b]) => [a, b === '' ? '""' : b]), behuz);
    if (!sorok.length) sorok.push('');
    if (komment) {
      ki.push(`${fej};;; ${komment}`);
      ki.push(...sorok);
    } else {
      ki.push(fej + sorok[0].trimStart());
      ki.push(...sorok.slice(1));
    }
    ki.push('');
  });
  return ki;
}

/** /system identity print */
export function identityKiir(sw) {
  return [`  name: ${sw.hostname}`];
}

// ---------------------------------------------------------------------------
// export
// ---------------------------------------------------------------------------

/** Kétjegyű szám. */
const k2 = (n) => String(n).padStart(2, '0');

/** Az eszköz órája: óra (NTP) nélkül 1970. január 2-ról indul. */
function datum(ora) {
  const d = new Date(Date.UTC(1970, 0, 2) + (ora ? ora.ido : 0));
  return `${d.getUTCFullYear()}-${k2(d.getUTCMonth() + 1)}-${k2(d.getUTCDate())} ${k2(d.getUTCHours())}:${k2(d.getUTCMinutes())}:${k2(d.getUTCSeconds())}`;
}

/**
 * A sorok sorszámai: a dinamikus sorok (dinamikusSzamNelkul) nem kapnak számot, a többi 0-tól folyamatosan számozódik
 * (ahogy a RouterOS a /ip route-ban).
 */
export function sorszamok(adat, elemek) {
  if (adat.eredetiSorszam) return elemek.map((e) => adat.eredetiSorszam(e));
  let n = 0;
  return elemek.map((e) => (adat.dinamikusSzamNelkul && e._dinamikus ? null : n++));
}

/** Egy kitalált, de állandó „azonosító” a MAC-címből (szoftverazonosító, sorozatszám). */
function azonosito(mac, hossz, abc) {
  let h = 0;
  for (const c of mac) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  let s = '';
  for (let i = 0; i < hossz; i++) {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    s += abc[(h >>> 16) % abc.length];
  }
  return s;
}

/** Egy elem export-sora: csak az alapértéktől eltérő tulajdonságok, betűrendben. */
function elemExport(adat, e, sw) {
  const parok = [];
  for (const t of adat.tulajdonsagok) {
    if (t.csakOlvas) continue;
    const v = olvas(t, e, sw);
    const alap = t.alap === undefined ? undefined : t.tipus === 'bool' ? (t.alap ? 'yes' : 'no') : Array.isArray(t.alap) ? t.alap.join(',') : String(t.alap);
    if (alap !== undefined && v === alap) continue;
    if (v === '' && alap === undefined) continue;
    parok.push([t.nev, v]);
  }
  if (adat.exportExtra) parok.push(...adat.exportExtra(e));
  parok.sort((a, b) => a[0].localeCompare(b[0]));
  return `add ${parok.map(([n, v]) => `${n}=${ertekIr(v)}`).join(' ')}`;
}

/** Egy szekció sorai (fejléccel), vagy üres lista. */
function szekcio(ut, sw) {
  if (ut.join(' ') === 'interface ethernet') {
    const sorok = sw.portok.filter((p) => p.leallitva || p.komment || p.arp || p.arpIdo != null).map((p) => {
      const parok = [];
      if (p.arp) parok.push(`arp=${p.arp}`);
      if (p.arpIdo != null) parok.push(`arp-timeout=${p.arpIdo % 3600 === 0 ? `${p.arpIdo / 3600}h` : p.arpIdo % 60 === 0 ? `${p.arpIdo / 60}m` : `${p.arpIdo}s`}`);
      if (p.komment) parok.push(`comment=${ertekIr(p.komment)}`);
      if (p.leallitva) parok.push('disabled=yes');
      return `set [ find default-name=${p.nev} ] ${parok.join(' ')}`;
    });
    return sorok.length ? ['/interface ethernet', ...sorok] : [];
  }
  const menu = menuUtbol(ut, sw);
  const adat = menu.adat;
  if (adat.exportSorok) {
    const sorok = adat.exportSorok(sw);
    return sorok.length ? [`/${ut.join(' ')}`, ...sorok] : [];
  }
  if (!adat.lista) {
    const parok = adat.tulajdonsagok.map((t) => [t.nev, olvas(t, sw, sw), t.alap]).filter(([, v, a]) => v !== a);
    return parok.length ? [`/${ut.join(' ')}`, `set ${parok.map(([n, v]) => `${n}=${ertekIr(v)}`).join(' ')}`] : [];
  }
  const elemek = adat.elemek(sw).filter((e) => !e._dinamikus);
  if (!elemek.length) return [];
  return [`/${ut.join(' ')}`, ...elemek.map((e) => elemExport(adat, e, sw))];
}

/**
 * export: a menü és az almenüi beállításai parancsként (a gyári értékeket kihagyja).
 * @returns {string[]}
 */
export function exportKiir(sw, menu, ora) {
  const ki = [
    `# ${datum(ora)} by RouterOS ${ROS_VERZIO}`,
    `# software id = ${azonosito(sw.mac, 4, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789')}-${azonosito(sw.mac + 'x', 4, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789')}`,
    '#',
    `# model = ${sw.modell}`,
    `# serial number = ${azonosito(sw.mac + 's', 11, '0123456789ABCDEF')}`,
  ];
  const elotag = menu.ut;
  for (const ut of exportSorrend(sw)) {
    if (elotag.some((n, i) => ut[i] !== n)) continue;
    ki.push(...szekcio(ut, sw));
  }
  return ki;
}

// ---------------------------------------------------------------------------
// ping (a switch saját címéről)
// ---------------------------------------------------------------------------

const PING_FEJ = '  SEQ HOST                                     SIZE TTL TIME       STATUS';

/** Egy ping-sor a valódi kimenet oszlopaiban. */
function pingSor(seq, cim, e, meret = 56) {
  const eleje = `${String(seq).padStart(5)} ${cim.padEnd(40)}`;
  if (e.fajta === 'valasz') return `${eleje} ${String(meret).padStart(4)} ${String(e.ttl).padStart(3)} ${`${Math.round(e.keses || 0)}ms`.padEnd(10)}`.replace(/\s+$/, '');
  return `${eleje}${' '.repeat(20)}timeout`;
}

/**
 * A ping (router és switch is): a mag routerPing-jével (útvonal-kereséssel, a kimenő interfész címéről).
 * A valódi eszközön a ping Ctrl+C-ig fut; itt a count (alapból 4) után megáll.
 */
export function routerPingFolyamat(r, cel, db, forras = null, { ttl = null, meret = 56 } = {}) {
  return {
    folyamat: (kiir, kesz) => {
      kiir(PING_FEJ);
      const h = r.halozat;
      const idok = [];
      let i = 0;
      const vege = () => {
        const n = idok.length;
        let sor = `    sent=${db} received=${n} packet-loss=${Math.round(((db - n) / db) * 100)}%`;
        if (n) {
          const atl = Math.round(idok.reduce((a, b) => a + b, 0) / n);
          sor += ` min-rtt=${Math.min(...idok)}ms avg-rtt=${atl}ms max-rtt=${Math.max(...idok)}ms`;
        }
        kiir(sor);
        kesz();
      };
      const egy = () => {
        if (i >= db || !h) return vege();
        const seq = i++;
        routerPing(h, r, cel, (e) => {
          if (e.fajta === 'valasz') {
            idok.push(Math.round(e.keses || 0));
            kiir(pingSor(seq, cel, { ...e, ttl: e.ttl || 64 }, meret));
          } else if (e.fajta === 'elerhetetlen') {
            kiir(`${String(seq).padStart(5)} ${cel.padEnd(40)}${' '.repeat(20)}no route to host`);
          } else if (e.fajta === 'ido-lejart') {
            kiir(`${String(seq).padStart(5)} ${(e.kitol || cel).padEnd(40)}${' '.repeat(20)}TTL exceeded`);
          } else kiir(pingSor(seq, cel, e));
          h.ora.utemez(e.fajta === 'valasz' ? 1000 : 1, egy);
        }, { varakozas: 1000, forras, ttl: ttl || undefined });
      };
      egy();
    },
  };
}

/** Ennyi egymás utáni, válasz nélküli ugrás után a szimulátor abbahagyja a nyomkövetést. */
const TRACE_TURELEM = 5;

const TRACE_FEJ = '# ADDRESS                          LOSS SENT    LAST     AVG    BEST   WORST STD-DEV STATUS';

function ms1(n) {
  return `${n.toFixed(1)}ms`;
}

/**
 * /tool traceroute <cím>: ugrásonként 3 próba, egyre nagyobb TTL-lel; a sorok ugrásonként jelennek meg
 * (a valódi eszköz folyamatosan frissíti a táblát, Ctrl+C-ig).
 */
export function routerTraceFolyamat(r, cel, forras = null) {
  return {
    folyamat: (kiir, kesz) => {
      const h = r.halozat;
      kiir('Columns: ADDRESS, LOSS, SENT, LAST, AVG, BEST, WORST, STD-DEV, STATUS', TRACE_FEJ);
      let ttl = 1;
      let ures = 0;
      const ugras = () => {
        if (!h || ttl > 30) return kesz();
        const valaszok = [];
        const egy = () => {
          routerPing(h, r, cel, (e) => {
            valaszok.push(e);
            if (valaszok.length < 3) return h.ora.utemez(1, egy);
            return sorKesz();
          }, { ttl, varakozas: 1000, forras });
        };
        const sorKesz = () => {
          const jok = valaszok.filter((v) => v.fajta !== 'idotullepes');
          const kitol = jok.length ? jok[0].kitol : '';
          const idok = jok.map((v) => Math.max(0.3, v.keses || 0));
          const atl = idok.length ? idok.reduce((a, b) => a + b, 0) / idok.length : 0;
          const szoras = idok.length ? Math.sqrt(idok.reduce((a, b) => a + (b - atl) ** 2, 0) / idok.length) : 0;
          const veszt = Math.round(((3 - jok.length) / 3) * 100);
          const elerhetetlen = jok.some((v) => v.fajta === 'elerhetetlen');
          const cellaba = jok.some((v) => v.fajta === 'valasz');
          const sor = [
            String(ttl).padEnd(2), (kitol || '').padEnd(32), `${veszt}%`.padStart(4), '3'.padStart(5),
            (idok.length ? ms1(idok[idok.length - 1]) : '').padStart(8), (idok.length ? ms1(atl) : '').padStart(8),
            (idok.length ? ms1(Math.min(...idok)) : '').padStart(7), (idok.length ? ms1(Math.max(...idok)) : '').padStart(7),
            (idok.length ? ms1(szoras) : '').padStart(7), jok.length ? (elerhetetlen ? 'host unreachable' : '') : 'timeout',
          ].join(' ').replace(/\s+$/, '');
          kiir(sor);
          ures = jok.length ? 0 : ures + 1;
          if (cellaba || elerhetetlen) return kesz();
          if (ures >= TRACE_TURELEM) {
            kiir('[Szimulátor] Több ugrás óta nem jön válasz – a valódi eszköz 30 ugrásig próbálkozna (megszakítás: Ctrl+C).');
            return kesz();
          }
          ttl++;
          return ugras();
        };
        egy();
      };
      ugras();
    },
  };
}

export { macSzoveg };
