/**
 * IOS hálózatfelügyelet a routeren: óra és időzóna, NTP, syslog (logging), SNMP (v2c és v3).
 * A működés: mag/felugyelet.js. A súgószövegek saját megfogalmazások.
 */

import { SZO } from './alap.js';
import {
  ntp, naploz, snmp, ntpValtozott, idoPontos, eszkozIdo, zonaPerc, datum, SULYOSSAGOK,
} from '../../../mag/felugyelet.js';

const w = (szo, sugo) => ({ szo, sugo });
const szam = (kulcs, min, max, sugo) => ({ param: 'szam', kulcs, min, max, sugo });
const nev = (kulcs, sugo) => ({ param: 'szo', kulcs, sugo, maxHossz: 64 });
const ip = (kulcs, sugo) => ({ param: 'ipv4', kulcs, sugo });
const NEZ = ['felhasznalo', 'priv'];
const SHOW = w('show', 'Információk megjelenítése az eszközről');

const k = (modok, szavak, vegrehajt, tobbi = {}) => ({ modok, szavak, vegrehajt, ...tobbi });
/** Parancs és a „no” alakja. */
const par = (szavak, be, ki) => [k(['konfig'], szavak, be), k(['konfig'], [SZO.no, ...szavak], ki)];

const NTP = w('ntp', 'NTP: pontos idő a hálózaton');
const LOGGING = w('logging', 'Naplózás: konzol, puffer, naplószerver');
const SNMP = w('snmp-server', 'SNMP: az eszköz lekérdezhetősége és a trapek');

// ---------------------------------------------------------------------------
// Óra, NTP
// ---------------------------------------------------------------------------

const orak = [
  ...par([w('clock', 'Az óra beállításai'), w('timezone', 'Időzóna'), nev('zona', 'Az időzóna neve, pl. CET'), szam('ora', 0, 14, 'Eltérés az UTC-től órában')],
    (c, e) => { c.eszkoz.idozona = { nev: e.zona, perc: e.ora * 60 }; },
    (c) => { c.eszkoz.idozona = null; }),
  k(['konfig'], [w('no', 'Parancs visszavonása'), w('clock', 'Az óra beállításai'), w('timezone', 'Időzóna')], (c) => { c.eszkoz.idozona = null; }),
  ...par([NTP, w('server', 'Időszerver, amelyhez igazodjon'), ip('cim', 'Az NTP-szerver IP-címe')],
    (c, e) => ntpSzerver(c, e.cim, null),
    (c, e) => {
      const n = ntp(c.eszkoz);
      n.szerverek = n.szerverek.filter((s) => s.cim !== e.cim);
      ntpValtozott(c.eszkoz);
    }),
  k(['konfig'], [NTP, w('server', 'Időszerver, amelyhez igazodjon'), ip('cim', 'Az NTP-szerver IP-címe'), w('key', 'Hitelesítő kulcs a szerverhez'), szam('kulcs', 1, 65535, 'A kulcs száma')],
    (c, e) => ntpSzerver(c, e.cim, e.kulcs)),
  ...par([NTP, w('authenticate', 'Csak hitelesített időforrás fogadható el')],
    (c) => { ntp(c.eszkoz).hitelesit = true; ntpValtozott(c.eszkoz); },
    (c) => { ntp(c.eszkoz).hitelesit = false; ntpValtozott(c.eszkoz); }),
  ...par([NTP, w('authentication-key', 'NTP-kulcs megadása'), szam('azon', 1, 65535, 'A kulcs száma'), w('md5', 'MD5-hitelesítés'), nev('jelszo', 'A kulcs szövege')],
    (c, e) => { ntp(c.eszkoz).kulcsok[e.azon] = e.jelszo; ntpValtozott(c.eszkoz); },
    (c, e) => { delete ntp(c.eszkoz).kulcsok[e.azon]; ntpValtozott(c.eszkoz); }),
  k(['konfig'], [SZO.no, NTP, w('authentication-key', 'NTP-kulcs törlése'), szam('azon', 1, 65535, 'A kulcs száma')],
    (c, e) => { delete ntp(c.eszkoz).kulcsok[e.azon]; ntpValtozott(c.eszkoz); }),
  ...par([NTP, w('trusted-key', 'Megbízhatónak tekintett kulcs'), szam('azon', 1, 65535, 'A kulcs száma')],
    (c, e) => {
      const n = ntp(c.eszkoz);
      if (!n.megbizhato.includes(e.azon)) n.megbizhato.push(e.azon);
      ntpValtozott(c.eszkoz);
    },
    (c, e) => {
      const n = ntp(c.eszkoz);
      n.megbizhato = n.megbizhato.filter((x) => x !== e.azon);
      ntpValtozott(c.eszkoz);
    }),
  k(['konfig'], [NTP, w('master', 'A router saját órája az időforrás')], (c) => { ntp(c.eszkoz).master = 8; }),
  k(['konfig'], [NTP, w('master', 'A router saját órája az időforrás'), szam('stratum', 1, 15, 'Stratum-szint')], (c, e) => { ntp(c.eszkoz).master = e.stratum; }),
  k(['konfig'], [SZO.no, NTP, w('master', 'Ne legyen időforrás')], (c) => { ntp(c.eszkoz).master = null; }),

  k(NEZ, [SHOW, w('clock', 'Az eszköz órája')], (c) => {
    const r = c.eszkoz;
    const d = datum(eszkozIdo(c, r) + zonaPerc(r) * 60000);
    c.kiir(`${idoPontos(r) ? '' : '*'}${d.ido}.${d.ezred} ${(r.idozona && r.idozona.nev) || 'UTC'} ${d.hetNap} ${d.honap} ${d.nap} ${d.ev}`, '');
  }),
  k(NEZ, [SHOW, NTP, w('status', 'Szinkronban van-e az óra')], (c) => {
    const r = c.eszkoz;
    const n = ntp(r);
    if (n.szinkron) {
      c.kiir(`Clock is synchronized, stratum ${n.szinkron.stratum + 1}, reference is ${n.szinkron.cim}`,
        'nominal freq is 250.0000 Hz, actual freq is 249.9998 Hz, precision is 2**10',
        `system poll interval is 64, last update was ${Math.floor((r.halozat.ora.ido - n.szinkron.ido) / 1000)} sec ago.`, '');
    } else if (n.master) {
      c.kiir(`Clock is synchronized, stratum ${n.master}, reference is 127.127.1.1`, '');
    } else {
      c.kiir('Clock is unsynchronized, stratum 16, no reference clock', '');
    }
  }),
  k(NEZ, [SHOW, NTP, w('associations', 'Az időszerverek listája')], (c) => {
    const n = ntp(c.eszkoz);
    const sorok = ['', '  address         ref clock       st   when   poll reach  delay  offset   disp'];
    for (const s of n.szerverek) {
      const jo = n.szinkron && n.szinkron.cim === s.cim;
      sorok.push(`${jo ? '*~' : ' ~'}${s.cim.padEnd(15)} ${(jo ? '127.127.1.1' : '.INIT.').padEnd(15)} ${String(jo ? n.szinkron.stratum : 16).padStart(2)}     ${jo ? '12' : ' -'}     64   ${jo ? '377' : '  0'}  ${jo ? '1.002' : '0.000'}   0.500  ${jo ? '1.204' : '16000.'}`);
    }
    sorok.push(' * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured', '');
    c.kiir(...sorok);
  }),
];

function ntpSzerver(c, cim, kulcs) {
  const n = ntp(c.eszkoz);
  n.szerverek = [...n.szerverek.filter((s) => s.cim !== cim), { cim, kulcs }];
  ntpValtozott(c.eszkoz);
}

// ---------------------------------------------------------------------------
// Syslog
// ---------------------------------------------------------------------------

function hostFel(c, cim) {
  const n = naploz(c.eszkoz);
  if (!n.hosztok.includes(cim)) {
    n.hosztok.push(cim);
    c.naplo(`%SYS-6-LOGGINGHOST_STARTSTOP: Logging to host ${cim} port 514 started - CLI initiated`);
  }
}

function hostLe(c, cim) {
  const n = naploz(c.eszkoz);
  n.hosztok = n.hosztok.filter((x) => x !== cim);
}

const szintek = [];
SULYOSSAGOK.forEach((s, i) => {
  szintek.push(k(['konfig'], [LOGGING, w('trap', 'A naplószerverre küldött szintek'), w(s, `${i}: ez és a súlyosabbak`)], (c) => { naploz(c.eszkoz).trap = i; }));
});

const HOST = w('host', 'Naplószerver');
const TIMESTAMPS = [w('service', 'Szolgáltatások'), w('timestamps', 'Időbélyeg a naplósorokon'), w('log', 'A naplóüzeneteken'), w('datetime', 'Dátum és idő')];

function idobelyeg(helyi) {
  return (c) => { naploz(c.eszkoz).localtime = helyi; };
}

const naplo = [
  ...par([LOGGING, HOST, ip('cim', 'A naplószerver IP-címe')], (c, e) => hostFel(c, e.cim), (c, e) => hostLe(c, e.cim)),
  ...par([LOGGING, ip('cim', 'A naplószerver IP-címe')], (c, e) => hostFel(c, e.cim), (c, e) => hostLe(c, e.cim)),
  ...szintek,
  k(['konfig'], [LOGGING, w('trap', 'A naplószerverre küldött szintek'), szam('n', 0, 7, 'Súlyossági szint')], (c, e) => { naploz(c.eszkoz).trap = e.n; }),
  k(['konfig'], [SZO.no, LOGGING, w('trap', 'Alapérték (informational)')], (c) => { naploz(c.eszkoz).trap = 6; }),
  ...par([LOGGING, w('source-interface', 'A naplócsomagok forráscíme ennek az interfésznek a címe'), { param: 'interfesz', kulcs: 'port', sugo: 'Az interfész' }],
    (c, e) => { naploz(c.eszkoz).forras = e.port; },
    (c) => { naploz(c.eszkoz).forras = null; }),
  ...par([LOGGING, w('buffered', 'Naplózás az eszköz memóriájába'), szam('meret', 4096, 2147483647, 'A puffer mérete bájtban')],
    (c, e) => { naploz(c.eszkoz).pufferMeret = e.meret; },
    (c) => { naploz(c.eszkoz).pufferMeret = 4096; }),
  k(['konfig'], TIMESTAMPS, idobelyeg(false)),
  k(['konfig'], [...TIMESTAMPS, w('msec', 'Ezredmásodperccel')], idobelyeg(false)),
  k(['konfig'], [...TIMESTAMPS, w('localtime', 'Helyi időzóna szerint')], idobelyeg(true)),
  k(['konfig'], [...TIMESTAMPS, w('msec', 'Ezredmásodperccel'), w('localtime', 'Helyi időzóna szerint')], idobelyeg(true)),
  k(['priv'], [SHOW, w('logging', 'A naplózás beállításai és a puffer')], (c) => {
    const n = naploz(c.eszkoz);
    c.kiir('Syslog logging: enabled (0 messages dropped, 0 flushes, 0 overruns)', '',
      '    Console logging: level debugging',
      `    Buffer logging:  level debugging, ${n.puffer.length} messages logged`,
      `    Trap logging: level ${SULYOSSAGOK[n.trap]}`,
      ...n.hosztok.map((h) => `        Logging to ${h}  (udp port 514, link up)`),
      ...(n.forras ? [`        Logging Source-Interface: ${n.forras}`] : []),
      '', `Log Buffer (${n.pufferMeret} bytes):`, '', ...n.puffer, '');
  }, { lapozhato: true }),
];

// ---------------------------------------------------------------------------
// SNMP
// ---------------------------------------------------------------------------

function kozosseg(c, e, irhato, acl) {
  const s = snmp(c.eszkoz);
  s.kozossegek = [...s.kozossegek.filter((x) => x.nev !== e.nev), { nev: e.nev, irhato, acl }];
}

const COMM = w('community', 'Community (v1 / v2c jelszó)');
const RO = w('ro', 'Csak olvasás');
const RW = w('rw', 'Olvasás és írás');
const ACL = nev('acl', 'Standard ACL (szám vagy név): csak az engedett címekről');
const GROUP = w('group', 'SNMPv3 csoport');
const USER = w('user', 'SNMPv3 felhasználó');
const V3 = w('v3', 'SNMP 3-as verzió');

const SZINTEK = [
  w('noauth', 'Hitelesítés és titkosítás nélkül'), w('auth', 'Hitelesítéssel'), w('priv', 'Hitelesítéssel és titkosítással'),
];

function csoport(c, nevE, szint) {
  const s = snmp(c.eszkoz);
  s.csoportok = [...s.csoportok.filter((x) => x.nev !== nevE), { nev: nevE, szint }];
}

function felhasznalo(c, e, alg, privAlg) {
  const s = snmp(c.eszkoz);
  if (!s.csoportok.some((g) => g.nev === e.csoport)) {
    c.kiir(`[Szimulátor] A(z) ${e.csoport} csoport még nincs meg: előbb snmp-server group ${e.csoport} v3 priv.`);
  }
  s.felhasznalok = [...s.felhasznalok.filter((x) => x.nev !== e.nev), {
    nev: e.nev, csoport: e.csoport,
    auth: alg ? { alg, jelszo: e.auth } : null,
    priv: privAlg ? { alg: privAlg, jelszo: e.priv } : null,
  }];
}

const felhasznaloAlap = [SNMP, USER, nev('nev', 'Felhasználónév'), nev('csoport', 'Csoport'), V3];
const felhasznalok = [k(['konfig'], felhasznaloAlap, (c, e) => felhasznalo(c, e))];
for (const alg of ['sha', 'md5']) {
  const auth = [...felhasznaloAlap, w('auth', 'Hitelesítés'), w(alg, `${alg.toUpperCase()} algoritmus`), nev('auth', 'Hitelesítő jelszó (legalább 8 karakter)')];
  felhasznalok.push(k(['konfig'], auth, (c, e) => felhasznalo(c, e, alg)));
  felhasznalok.push(k(['konfig'], [...auth, w('priv', 'Titkosítás'), w('aes', 'AES titkosítás'), szam('bit', 128, 256, 'Kulcshossz (128, 192, 256)'), nev('priv', 'Titkosító jelszó')],
    (c, e) => felhasznalo(c, e, alg, 'aes')));
  felhasznalok.push(k(['konfig'], [...auth, w('priv', 'Titkosítás'), w('des', 'DES titkosítás (elavult)'), nev('priv', 'Titkosító jelszó')],
    (c, e) => felhasznalo(c, e, alg, 'des')));
}

const TRAPHOST = [SNMP, w('host', 'Hova menjenek a trapek'), ip('cim', 'A megfigyelő szerver IP-címe')];

function trapHost(c, cim, verzio, nevE) {
  const s = snmp(c.eszkoz);
  s.trapHosztok = [...s.trapHosztok.filter((x) => x.cim !== cim), { cim, verzio, nev: nevE }];
}

const snmpParancsok = [
  k(['konfig'], [SNMP, COMM, nev('nev', 'A community szövege'), RO], (c, e) => kozosseg(c, e, false, null)),
  k(['konfig'], [SNMP, COMM, nev('nev', 'A community szövege'), RO, ACL], (c, e) => kozosseg(c, e, false, e.acl)),
  k(['konfig'], [SNMP, COMM, nev('nev', 'A community szövege'), RW], (c, e) => kozosseg(c, e, true, null)),
  k(['konfig'], [SNMP, COMM, nev('nev', 'A community szövege'), RW, ACL], (c, e) => kozosseg(c, e, true, e.acl)),
  k(['konfig'], [SZO.no, SNMP, COMM, nev('nev', 'A törlendő community')], (c, e) => {
    const s = snmp(c.eszkoz);
    s.kozossegek = s.kozossegek.filter((x) => x.nev !== e.nev);
  }),
  ...par([SNMP, w('location', 'Az eszköz helye'), { param: 'sor', kulcs: 'szoveg', sugo: 'Szabad szöveg' }],
    (c, e) => { snmp(c.eszkoz).helyszin = e.szoveg; },
    (c) => { snmp(c.eszkoz).helyszin = ''; }),
  ...par([SNMP, w('contact', 'A felelős elérhetősége'), { param: 'sor', kulcs: 'szoveg', sugo: 'Szabad szöveg' }],
    (c, e) => { snmp(c.eszkoz).kapcsolat = e.szoveg; },
    (c) => { snmp(c.eszkoz).kapcsolat = ''; }),
  ...par([SNMP, w('enable', 'Bekapcsolás'), w('traps', 'Trapek küldése')],
    (c) => { snmp(c.eszkoz).trapek = true; },
    (c) => { snmp(c.eszkoz).trapek = false; }),
  k(['konfig'], [...TRAPHOST, nev('nev', 'Community (v1)')], (c, e) => trapHost(c, e.cim, '1', e.nev)),
  k(['konfig'], [...TRAPHOST, w('version', 'SNMP-verzió'), w('2c', 'v2c'), nev('nev', 'Community')], (c, e) => trapHost(c, e.cim, '2c', e.nev)),
  ...SZINTEK.map((sz) => k(['konfig'], [...TRAPHOST, w('version', 'SNMP-verzió'), w('3', 'v3'), sz, nev('nev', 'Felhasználó')],
    (c, e) => trapHost(c, e.cim, '3', e.nev))),
  k(['konfig'], [SZO.no, ...TRAPHOST], (c, e) => {
    const s = snmp(c.eszkoz);
    s.trapHosztok = s.trapHosztok.filter((x) => x.cim !== e.cim);
  }),
  ...SZINTEK.map((sz) => k(['konfig'], [SNMP, GROUP, nev('nev', 'A csoport neve'), V3, sz], (c, e) => csoport(c, e.nev, sz.szo))),
  k(['konfig'], [SZO.no, SNMP, GROUP, nev('nev', 'A törlendő csoport')], (c, e) => {
    const s = snmp(c.eszkoz);
    s.csoportok = s.csoportok.filter((x) => x.nev !== e.nev);
  }),
  ...felhasznalok,
  k(['konfig'], [SZO.no, SNMP, USER, nev('nev', 'A törlendő felhasználó')], (c, e) => {
    const s = snmp(c.eszkoz);
    s.felhasznalok = s.felhasznalok.filter((x) => x.nev !== e.nev);
  }),

  k(['priv'], [SHOW, w('snmp', 'SNMP-állapot')], (c) => {
    const s = snmp(c.eszkoz);
    c.kiir(`Chassis: FDO2023A0XY`, `Contact: ${s.kapcsolat}`, `Location: ${s.helyszin}`,
      `SNMP global trap: ${s.trapek ? 'enabled' : 'disabled'}`,
      ...s.trapHosztok.map((t) => `    Logging traps to ${t.cim}.162 (version ${t.verzio})`), '');
  }),
  k(['priv'], [SHOW, w('snmp', 'SNMP-állapot'), w('community', 'A community-k')], (c) => {
    const s = snmp(c.eszkoz);
    if (!s.kozossegek.length) return c.kiir('');
    c.kiir(...s.kozossegek.flatMap((x) => ['', `Community name: ${x.nev}`, `Community Index: ${x.nev}`,
      `storage-type: nonvolatile        active${x.acl ? `   access-list: ${x.acl}` : ''}`, `access: ${x.irhato ? 'read-write' : 'read-only'}`]), '');
  }),
  k(['priv'], [SHOW, w('snmp', 'SNMP-állapot'), w('group', 'A csoportok')], (c) => {
    c.kiir(...snmp(c.eszkoz).csoportok.flatMap((x) => [`groupname: ${x.nev.padEnd(32)} security model:v3 ${x.szint}`, '']), '');
  }),
  k(['priv'], [SHOW, w('snmp', 'SNMP-állapot'), w('user', 'A v3 felhasználók')], (c) => {
    c.kiir(...snmp(c.eszkoz).felhasznalok.flatMap((x) => ['', `User name: ${x.nev}`,
      `Authentication Protocol: ${x.auth ? x.auth.alg.toUpperCase() : 'None'}`,
      `Privacy Protocol: ${x.priv ? (x.priv.alg === 'aes' ? 'AES128' : 'DES') : 'None'}`, `Group-name: ${x.csoport}`]), '');
  }),
  k(['priv'], [SHOW, w('snmp', 'SNMP-állapot'), w('host', 'A trapek célpontjai')], (c) => {
    c.kiir(...snmp(c.eszkoz).trapHosztok.map((t) => `Notification host: ${t.cim}   udp-port: 162   type: trap   user: ${t.nev}   security model: v${t.verzio}`), '');
  }),
];

export const felugyeletParancsok = [...orak, ...naplo, ...snmpParancsok];

/** A running-config sorai. */
export function felugyeletKonfigSorok(r) {
  const s = [];
  if (r.idozona) s.push(`clock timezone ${r.idozona.nev} ${r.idozona.perc / 60}`);
  const n = r.ntp;
  if (n) {
    for (const [a, j] of Object.entries(n.kulcsok)) s.push(`ntp authentication-key ${a} md5 ${j} 7`);
    if (n.hitelesit) s.push('ntp authenticate');
    for (const a of n.megbizhato) s.push(`ntp trusted-key ${a}`);
    if (n.master) s.push(`ntp master${n.master === 8 ? '' : ` ${n.master}`}`);
    for (const x of n.szerverek) s.push(`ntp server ${x.cim}${x.kulcs ? ` key ${x.kulcs}` : ''}`);
  }
  const l = r.naploz;
  if (l) {
    if (l.pufferMeret !== 4096) s.push(`logging buffered ${l.pufferMeret}`);
    if (l.trap !== 6) s.push(`logging trap ${SULYOSSAGOK[l.trap]}`);
    if (l.forras) s.push(`logging source-interface ${l.forras}`);
    for (const h of l.hosztok) s.push(`logging host ${h}`);
  }
  const m = r.snmp;
  if (m) {
    for (const g of m.csoportok) s.push(`snmp-server group ${g.nev} v3 ${g.szint}`);
    for (const c of m.kozossegek) s.push(`snmp-server community ${c.nev} ${c.irhato ? 'RW' : 'RO'}${c.acl ? ` ${c.acl}` : ''}`);
    if (m.helyszin) s.push(`snmp-server location ${m.helyszin}`);
    if (m.kapcsolat) s.push(`snmp-server contact ${m.kapcsolat}`);
    if (m.trapek) s.push('snmp-server enable traps');
    for (const t of m.trapHosztok) s.push(`snmp-server host ${t.cim} ${t.verzio === '1' ? '' : `version ${t.verzio}${t.verzio === '3' ? ' priv' : ''} `}${t.nev}`);
  }
  if (s.length) s.push('!');
  return s;
}
