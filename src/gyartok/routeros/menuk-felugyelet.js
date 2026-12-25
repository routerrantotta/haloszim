/**
 * MikroTik hálózatfelügyelet (RouterOS 7 jellegű): /system clock, /system ntp, /system logging, /snmp.
 * A működés: mag/felugyelet.js. A súgószövegek saját megfogalmazások.
 */

import { KOMMENT, LETILTVA } from './menuk.js';
import { ipSzam, ipSzoveg } from '../../mag/ip.js';
import {
  ntp, ntpValtozott, mtSnmp, mtKozossegek, eszkozIdo, zonaPerc, datum,
} from '../../mag/felugyelet.js';

const ipE = (v) => /^\d+\.\d+\.\d+\.\d+$/.test(v) && ipSzam(v) !== null;
const hibas = (t) => ({ ok: false, hiba: `invalid value for argument ${t.nev}` });
const cimElemez = (v, sw, t) => (ipE(v) ? { ok: true, ertek: ipSzoveg(ipSzam(v)) } : hibas(t));
const lista = (r, mezo) => r[mezo] || (r[mezo] = []);
const frissit = (r) => { if (r.halozat) r.halozat.esemeny({ tipus: 'allapot' }); };
const exportSor = (parok) => parok.filter(([, v]) => v !== '' && v !== undefined && v !== null)
  .map(([n, v]) => `${n}=${/[\s"=;]/.test(String(v)) ? `"${v}"` : v}`).join(' ');

/** Egy egyszerű „beállítás” menü (nincs benne lista): print, set, export. */
function beallitas(szekcio, tulajdonsagok, tobbi = {}) {
  return {
    lista: false,
    szekcio,
    tulajdonsagok,
    sajatPrint(r) {
      const hossz = Math.max(...tulajdonsagok.map((t) => t.nev.length));
      return tulajdonsagok.map((t) => {
        const v = t.olvas ? t.olvas(r) : '';
        return `  ${t.nev.padStart(hossz)}: ${t.tipus === 'bool' ? (v ? 'yes' : 'no') : v ?? ''}`;
      });
    },
    // Az export csak a beállítható, az alapértéktől eltérő mezőket írja ki.
    exportSorok(r) {
      const parok = tulajdonsagok.filter((t) => !t.csakOlvas && !t.csakSzerkeszt && t.olvas).map((t) => {
        const jel = (v) => (t.tipus === 'bool' ? (v ? 'yes' : 'no') : String(v ?? ''));
        const v = jel(t.olvas(r));
        return v === jel(t.alap ?? '') ? null : [t.nev, v];
      }).filter(Boolean);
      return parok.length ? [`set ${exportSor(parok)}`] : [];
    },
    ...tobbi,
  };
}

const IDOZONAK = { UTC: 0, 'Europe/Budapest': 60, 'Europe/Vienna': 60, 'Europe/Berlin': 60, 'Europe/London': 0 };

export const clockBeall = beallitas('/system clock', [
  { nev: 'time', tipus: 'szoveg', csakOlvas: true, sugo: 'Az idő', olvas: (r) => datum(eszkozIdo(r.halozat, r) + zonaPerc(r) * 60000).ido },
  { nev: 'date', tipus: 'szoveg', csakOlvas: true, sugo: 'A dátum', olvas: (r) => datum(eszkozIdo(r.halozat, r) + zonaPerc(r) * 60000).szam },
  {
    nev: 'time-zone-name', tipus: 'szoveg', alap: 'UTC', sugo: 'Az időzóna, pl. Europe/Budapest',
    olvas: (r) => (r.idozona ? r.idozona.nev : 'UTC'),
    ir: (r, v) => { r.idozona = v === 'UTC' ? null : { nev: v, perc: IDOZONAK[v] }; },
    elemez: (v, sw, t) => (v in IDOZONAK ? { ok: true, ertek: v } : hibas(t)),
  },
], { utana: frissit });

export const ntpKliensBeall = beallitas('/system ntp client', [
  { nev: 'enabled', tipus: 'bool', alap: false, sugo: 'Igazodjon-e időszerverhez', olvas: (r) => !!ntp(r).kliensBe, ir: (r, v) => { ntp(r).kliensBe = v; } },
  {
    nev: 'servers', tipus: 'szoveg', sugo: 'Az időszerverek címei (vesszővel elválasztva)',
    olvas: (r) => (r.mtNtpSzerverek || []).map((s) => s.cim).join(','),
    ir: (r, v) => { r.mtNtpSzerverek = v ? v.split(',').map((cim) => ({ cim, kulcs: '', letiltva: false, komment: '' })) : []; },
    elemez: (v, sw, t) => (v === '' || v.split(',').every(ipE) ? { ok: true, ertek: v } : hibas(t)),
    csakSzerkeszt: true,
  },
  { nev: 'status', tipus: 'szoveg', csakOlvas: true, sugo: 'Állapot', olvas: (r) => (ntp(r).szinkron ? 'synchronized' : ntp(r).kliensBe ? 'waiting' : 'stopped') },
  { nev: 'synced-server', tipus: 'szoveg', csakOlvas: true, sugo: 'Akihez igazodik', olvas: (r) => (ntp(r).szinkron ? ntp(r).szinkron.cim : '') },
  { nev: 'synced-stratum', tipus: 'szoveg', csakOlvas: true, sugo: 'A forrás stratum-szintje', olvas: (r) => (ntp(r).szinkron ? String(ntp(r).szinkron.stratum) : '') },
], {
  utana: ntpValtozott,
});

export const ntpSzerverLista = {
  lista: true,
  nevMezo: null,
  szekcio: '/system ntp client servers',
  elemek: (r) => lista(r, 'mtNtpSzerverek'),
  tulajdonsagok: [
    { nev: 'address', tipus: 'ipv4', mezo: 'cim', kotelezo: true, elemez: cimElemez, sugo: 'Az időszerver IP-címe' },
    { nev: 'auth-key', tipus: 'szoveg', mezo: 'kulcs', sugo: 'A hitelesítő kulcs száma (/system ntp key key-id)' },
    LETILTVA,
    KOMMENT,
  ],
  zaszlok: [{ betu: 'X', nev: 'DISABLED', fn: (e) => !!e.letiltva, csakHaVan: true }],
  oszlopok: [{ cim: 'ADDRESS', ertek: (e) => e.cim }, { cim: 'AUTH-KEY', ertek: (e) => e.kulcs || 'none' }],
  hozzaad(r, ertekek) {
    const e = { cim: '', kulcs: '', letiltva: false, komment: '' };
    if (ertekek.address && lista(r, 'mtNtpSzerverek').some((x) => x.cim === ertekek.address)) return 'failure: already have such server';
    lista(r, 'mtNtpSzerverek').push(e);
    return { elem: e };
  },
  torol(r, e) { r.mtNtpSzerverek = lista(r, 'mtNtpSzerverek').filter((x) => x !== e); },
  utana: ntpValtozott,
};

export const ntpKulcsLista = {
  lista: true,
  nevMezo: null,
  szekcio: '/system ntp key',
  elemek: (r) => lista(r, 'mtNtpKulcsok'),
  tulajdonsagok: [
    { nev: 'key-id', tipus: 'szoveg', mezo: 'azon', kotelezo: true, sugo: 'A kulcs száma (a két oldalon egyezzen)' },
    { nev: 'key', tipus: 'szoveg', mezo: 'jelszo', kotelezo: true, sugo: 'A kulcs szövege' },
  ],
  zaszlok: [],
  oszlopok: [{ cim: 'KEY-ID', ertek: (e) => e.azon }, { cim: 'KEY', ertek: (e) => e.jelszo }],
  hozzaad(r, ertekek) {
    if (ertekek['key-id'] && lista(r, 'mtNtpKulcsok').some((x) => String(x.azon) === String(ertekek['key-id']))) return 'failure: key with such id already exists';
    const e = { azon: '', jelszo: '' };
    lista(r, 'mtNtpKulcsok').push(e);
    return { elem: e };
  },
  torol(r, e) { r.mtNtpKulcsok = lista(r, 'mtNtpKulcsok').filter((x) => x !== e); },
  utana: ntpValtozott,
};

export const ntpSzerverBeall = beallitas('/system ntp server', [
  { nev: 'enabled', tipus: 'bool', alap: false, sugo: 'Más eszközök igazodhatnak-e ehhez a routerhez', olvas: (r) => !!ntp(r).szerverBe, ir: (r, v) => { ntp(r).szerverBe = v; } },
], { utana: ntpValtozott });

// ---------------------------------------------------------------------------
// Naplózás
// ---------------------------------------------------------------------------

const CELOK = ['memory', 'disk', 'echo', 'remote'];

export function mtLogAkciok(r) {
  if (!r.mtLogAkciok) r.mtLogAkciok = CELOK.map((c) => ({ nev: c, cel: c, cim: c === 'remote' ? '0.0.0.0' : '', port: c === 'remote' ? 514 : '', alap: true }));
  return r.mtLogAkciok;
}

function mtLogSzabalyok(r) {
  if (!r.mtLogSzabalyok) r.mtLogSzabalyok = [['info', 'memory'], ['error', 'memory'], ['warning', 'memory'], ['critical', 'echo']].map(([temak, akcio]) => ({ temak, akcio, letiltva: false, alap: true }));
  return r.mtLogSzabalyok;
}

export const logAkcioLista = {
  lista: true,
  nevMezo: 'name',
  szekcio: '/system logging action',
  elemek: mtLogAkciok,
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', mezo: 'nev', sugo: 'Az akció neve' },
    { nev: 'target', tipus: 'enum', ertekek: CELOK, mezo: 'cel', sugo: 'Hova kerüljön a bejegyzés (remote = naplószerver)' },
    { nev: 'remote', tipus: 'ipv4', mezo: 'cim', elemez: cimElemez, sugo: 'A naplószerver IP-címe' },
    { nev: 'remote-port', tipus: 'szam', mezo: 'port', min: 1, max: 65535, sugo: 'A naplószerver portja (alap: 514)' },
  ],
  zaszlok: [{ betu: '*', nev: 'DEFAULT', fn: (e) => !!e.alap }],
  oszlopok: [{ cim: 'NAME', ertek: (e) => e.nev }, { cim: 'TARGET', ertek: (e) => e.cel }, { cim: 'REMOTE', ertek: (e) => e.cim }],
  hozzaad(r, ertekek) {
    if (!ertekek.name) return 'failure: name required';
    if (mtLogAkciok(r).some((x) => x.nev === ertekek.name)) return 'failure: action with such name exists';
    const e = { nev: ertekek.name, cel: 'memory', cim: '', port: 514, alap: false };
    mtLogAkciok(r).push(e);
    return { elem: e };
  },
  torol(r, e) { if (!e.alap) r.mtLogAkciok = mtLogAkciok(r).filter((x) => x !== e); },
  utana: frissit,
  exportSorok: (r) => mtLogAkciok(r).flatMap((e) => {
    if (!e.alap) return [`add ${exportSor([['name', e.nev], ['remote', e.cel === 'remote' ? e.cim : ''], ['remote-port', e.cel === 'remote' && Number(e.port) !== 514 ? e.port : ''], ['target', e.cel]])}`];
    return e.cel === 'remote' && e.cim !== '0.0.0.0' ? [`set ${e.nev} remote=${e.cim}`] : [];
  }),
};

export const logSzabalyLista = {
  lista: true,
  nevMezo: null,
  szekcio: '/system logging',
  elemek: mtLogSzabalyok,
  tulajdonsagok: [
    { nev: 'topics', tipus: 'szoveg', mezo: 'temak', kotelezo: true, sugo: 'Témák, pl. info, warning, error, critical, interface' },
    { nev: 'action', tipus: 'szoveg', mezo: 'akcio', sugo: 'Melyik akció (/system logging action) kapja' },
    LETILTVA,
  ],
  zaszlok: [{ betu: 'X', nev: 'DISABLED', fn: (e) => !!e.letiltva, csakHaVan: true }, { betu: '*', nev: 'DEFAULT', fn: (e) => !!e.alap }],
  oszlopok: [{ cim: 'TOPICS', ertek: (e) => e.temak }, { cim: 'ACTION', ertek: (e) => e.akcio }],
  hozzaad(r, ertekek) {
    if (ertekek.action && !mtLogAkciok(r).some((x) => x.nev === ertekek.action)) return 'input does not match any value of action';
    const e = { temak: '', akcio: 'memory', letiltva: false, alap: false };
    mtLogSzabalyok(r).push(e);
    return { elem: e };
  },
  torol(r, e) { if (!e.alap) r.mtLogSzabalyok = mtLogSzabalyok(r).filter((x) => x !== e); },
  utana: frissit,
  exportSorok: (r) => mtLogSzabalyok(r).filter((e) => !e.alap).map((e) => `add ${exportSor([['action', e.akcio], ['disabled', e.letiltva ? 'yes' : ''], ['topics', e.temak]])}`),
};

// ---------------------------------------------------------------------------
// SNMP
// ---------------------------------------------------------------------------

const s = (nev, mezo, sugo, tobbi = {}) => ({ nev, tipus: 'szoveg', sugo, olvas: (r) => mtSnmp(r)[mezo], ir: (r, v) => { mtSnmp(r)[mezo] = v; }, alap: '', ...tobbi });

export const snmpBeall = beallitas('/snmp', [
  { nev: 'enabled', tipus: 'bool', alap: false, sugo: 'Lekérdezhető-e a router SNMP-vel', olvas: (r) => !!mtSnmp(r).be, ir: (r, v) => { mtSnmp(r).be = v; } },
  s('contact', 'kapcsolat', 'A felelős elérhetősége'),
  s('location', 'hely', 'Az eszköz helye'),
  s('trap-target', 'trapCel', 'A trapek célcíme (a megfigyelő szerver)', { elemez: (v, sw, t) => (v === '' || ipE(v) ? { ok: true, ertek: v } : hibas(t)) }),
  s('trap-community', 'trapKozosseg', 'A trapben küldött community', { alap: 'public' }),
  s('trap-version', 'trapVerzio', 'A trap verziója: 1, 2 vagy 3', { alap: '1', elemez: (v, sw, t) => (['1', '2', '3'].includes(v) ? { ok: true, ertek: v } : hibas(t)) }),
  {
    nev: 'trap-generators', tipus: 'szoveg', alap: '', sugo: 'Miről küldjön trapet: interfaces = portváltozásokról',
    olvas: (r) => (mtSnmp(r).trapInterfesz ? 'interfaces' : ''),
    ir: (r, v) => { mtSnmp(r).trapInterfesz = v === 'interfaces'; },
    elemez: (v, sw, t) => (v === '' || v === 'interfaces' ? { ok: true, ertek: v } : hibas(t)),
  },
], { utana: frissit });

const ALAP_PUBLIC = JSON.stringify(['::/0', 'none', true]);

export const snmpKozossegLista = {
  lista: true,
  nevMezo: 'name',
  szekcio: '/snmp community',
  elemek: mtKozossegek,
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', mezo: 'nev', sugo: 'A community neve (v3-nál ez a felhasználónév)' },
    { nev: 'addresses', tipus: 'szoveg', mezo: 'cimek', sugo: 'Honnan kérdezhető le, pl. 192.168.20.10/32' },
    { nev: 'security', tipus: 'enum', ertekek: ['none', 'authorized', 'private'], mezo: 'biztonsag', sugo: 'v3: authorized = hitelesítés, private = hitelesítés és titkosítás' },
    { nev: 'read-access', tipus: 'bool', mezo: 'olvas', sugo: 'Olvasható-e' },
    { nev: 'write-access', tipus: 'bool', mezo: 'ir', sugo: 'Írható-e' },
    { nev: 'authentication-protocol', tipus: 'enum', ertekek: ['MD5', 'SHA1'], mezo: 'authProt', sugo: 'v3: a hitelesítés algoritmusa' },
    { nev: 'authentication-password', tipus: 'szoveg', mezo: 'authJelszo', sugo: 'v3: hitelesítő jelszó' },
    { nev: 'encryption-protocol', tipus: 'enum', ertekek: ['DES', 'AES'], mezo: 'titkProt', sugo: 'v3: a titkosítás algoritmusa' },
    { nev: 'encryption-password', tipus: 'szoveg', mezo: 'titkJelszo', sugo: 'v3: titkosító jelszó' },
    LETILTVA,
  ],
  zaszlok: [{ betu: '*', nev: 'default', fn: (e) => !!e.alap }, { betu: 'X', nev: 'disabled', fn: (e) => !!e.letiltva, csakHaVan: true }],
  oszlopok: [
    { cim: 'NAME', ertek: (e) => e.nev }, { cim: 'ADDRESSES', ertek: (e) => e.cimek },
    { cim: 'SECURITY', ertek: (e) => e.biztonsag }, { cim: 'READ-ACCESS', ertek: (e) => (e.olvas ? 'yes' : 'no') },
  ],
  hozzaad(r, ertekek) {
    if (!ertekek.name) return 'failure: name required';
    if (mtKozossegek(r).some((x) => x.nev === ertekek.name)) return 'failure: community with such name exists';
    const e = { nev: ertekek.name, cimek: '::/0', biztonsag: 'none', olvas: true, ir: false, authProt: 'MD5', authJelszo: '', titkProt: 'DES', titkJelszo: '', alap: false };
    mtKozossegek(r).push(e);
    return { elem: e };
  },
  torol(r, e) { if (!e.alap) r.mtKozossegek = mtKozossegek(r).filter((x) => x !== e); },
  utana: frissit,
  exportSorok: (r) => mtKozossegek(r).flatMap((e) => {
    const parok = [['addresses', e.cimek === '::/0' ? '' : e.cimek], ['authentication-password', e.authJelszo],
      ['authentication-protocol', e.authProt === 'MD5' ? '' : e.authProt], ['disabled', e.letiltva ? 'yes' : ''],
      ['encryption-password', e.titkJelszo], ['encryption-protocol', e.titkProt === 'DES' ? '' : e.titkProt]];
    if (!e.alap) return [`add ${exportSor([...parok, ['name', e.nev], ['security', e.biztonsag === 'none' ? '' : e.biztonsag]])}`];
    const alapban = JSON.stringify([e.cimek, e.biztonsag, e.olvas]) === ALAP_PUBLIC && !e.letiltva;
    return alapban ? [] : [`set [ find default=yes ] ${exportSor([...parok, ['read-access', e.olvas ? '' : 'no']])}`];
  }),
};

