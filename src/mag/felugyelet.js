/**
 * Hálózatfelügyelet, gyártófüggetlenül: pontos idő (NTP, UDP 123), naplóküldés (syslog, UDP 514)
 * és SNMP (lekérdezés: UDP 161, trap: UDP 162).
 *
 * Az eszközök beállításai:
 *   r.ntp    = { szerverek: [{cim, kulcs}], master, hitelesit, kulcsok: {azon: jelszo}, megbizhato: [],
 *                kliensBe, szerverBe, szinkron: {cim, stratum, ido} | null }   (MikroTik: mtNtpSzerverek, mtNtpKulcsok)
 *   r.naploz = { hosztok: [ip], trap: 6, forras: port, localtime, puffer: [] }   (MikroTik: mtLogAkciok, mtLogSzabalyok)
 *   r.snmp   = Cisco: { kozossegek, helyszin, kapcsolat, trapek, trapHosztok, csoportok, felhasznalok }
 *              MikroTik: r.mtSnmp + r.mtKozossegek
 *
 * [Szimulátor] A syslog- és trap-csomagot a küldő megismétli, ha nem ért célba (pl. mert útközben
 * még ARP-kérés ment): a valódi eszköz ilyenkor egyszerűen elveszítené.
 */

import { routerKuld4, sajat4 } from './router.js';
import { aclDont } from './tuzfal.js';
import { naploIdobelyeg } from './ido.js';
import { l3Portok } from './l3.js';
import { portFent } from './utvonal.js';

/** A szimuláció kezdetének „valódi” ideje (UTC): 2027. január 4., 07:00:00. */
export const VALODI_KEZDET = Date.UTC(2027, 0, 4, 7, 0, 0);

const HONAP = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NAP = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const SULYOSSAGOK = ['emergencies', 'alerts', 'critical', 'errors', 'warnings', 'notifications', 'informational', 'debugging'];

/** Junos súlyossági nevek → számszint. */
export const SYSLOG_SZINT = { emergency: 0, alert: 1, critical: 2, error: 3, warning: 4, notice: 5, info: 6, any: 7 };

const k2 = (n) => String(n).padStart(2, '0');

export function ntp(e) {
  if (!e.ntp) e.ntp = { szerverek: [], master: null, hitelesit: false, kulcsok: {}, megbizhato: [], kliensBe: false, szerverBe: false, szinkron: null };
  return e.ntp;
}

export function naploz(e) {
  if (!e.naploz) e.naploz = { hosztok: [], trap: 6, forras: null, localtime: false, puffer: [], pufferMeret: 4096 };
  return e.naploz;
}

export function snmp(e) {
  if (!e.snmp) e.snmp = { kozossegek: [], helyszin: '', kapcsolat: '', trapek: false, trapHosztok: [], csoportok: [], felhasznalok: [] };
  return e.snmp;
}

export function mtSnmp(e) {
  if (!e.mtSnmp) e.mtSnmp = { be: false, kapcsolat: '', hely: '', trapCel: '', trapKozosseg: 'public', trapVerzio: '1', trapForras: '' };
  return e.mtSnmp;
}

export function mtKozossegek(e) {
  if (!e.mtKozossegek) {
    e.mtKozossegek = [{ nev: 'public', cimek: '::/0', biztonsag: 'none', olvas: true, ir: false, authProt: 'MD5', authJelszo: '', titkProt: 'DES', titkJelszo: '', alap: true }];
  }
  return e.mtKozossegek;
}

// ---------------------------------------------------------------------------
// Idő
// ---------------------------------------------------------------------------

/** Az eszköz időzónája percben (alapból UTC). */
export function zonaPerc(e) {
  return (e.idozona && e.idozona.perc) || 0;
}

/** Tudja-e az eszköz a pontos időt (NTP-vel szinkronban, vagy ő maga az időforrás). */
export function idoPontos(e) {
  return !!(e.ntp && (e.ntp.szinkron || e.ntp.master));
}

export function datum(ms) {
  const d = new Date(ms);
  return {
    ev: d.getUTCFullYear(), honap: HONAP[d.getUTCMonth()], nap: d.getUTCDate(), hetNap: NAP[d.getUTCDay()],
    ido: `${k2(d.getUTCHours())}:${k2(d.getUTCMinutes())}:${k2(d.getUTCSeconds())}`, ezred: String(d.getUTCMilliseconds()).padStart(3, '0'),
    szam: `${d.getUTCFullYear()}-${k2(d.getUTCMonth() + 1)}-${k2(d.getUTCDate())}`,
  };
}

/** Az eszköz saját órájának állása (ms, a helyi időzóna nélkül). Szinkron nélkül 1993. március 1-től számol. */
export function eszkozIdo(h, e) {
  const alap = e.gyarto === 'mikrotik' ? Date.UTC(1970, 0, 2) : Date.UTC(1993, 2, 1);
  return (idoPontos(e) ? VALODI_KEZDET : alap) + h.ora.ido;
}

/** Cisco naplósor időbélyege. */
export function ciscoIdobelyeg(h, e) {
  if (!idoPontos(e)) return naploIdobelyeg(h.ora.ido);
  const helyi = e.naploz && e.naploz.localtime ? zonaPerc(e) * 60000 : 0;
  const d = datum(eszkozIdo(h, e) + helyi);
  return `${d.honap} ${String(d.nap).padStart(2, ' ')} ${d.ido}.${d.ezred}`;
}

// ---------------------------------------------------------------------------
// Küldés ismétléssel
// ---------------------------------------------------------------------------

function kuldBiztosan(h, r, celIp, udp, uzenet, forrasIp, kesleltetes = 100) {
  let probak = 0;
  const kuld = () => {
    if (uzenet.megjott || probak >= 6) return;
    probak++;
    routerKuld4(h, r, celIp, { protokoll: 'udp', udp }, forrasIp ? { forrasIp } : {});
    h.ora.utemez(Math.max(500, h.kesleltetes * 12), kuld);
  };
  h.ora.utemez(kesleltetes, kuld);
}

function forrasCim(e, portNev) {
  const p = portNev && l3Portok(e).find((x) => x.nev === portNev);
  return p && p.ip && portFent(p) ? p.ip : undefined;
}

// ---------------------------------------------------------------------------
// Napló és syslog
// ---------------------------------------------------------------------------

/** A MikroTik naplótémái egy súlyossághoz. */
function mtTema(szint) {
  return ['critical', 'critical', 'critical', 'error', 'warning', 'info', 'info', 'debug'][szint];
}

/** MikroTik: egy naplóbejegyzés (témák: pl. 'interface,info'), és a távoli küldés a /system logging szerint. */
export function mtNaploz(h, r, temak, uzenet) {
  if (!r.mtNaplo) r.mtNaplo = [];
  r.mtNaplo.push({ ido: h.ora.ido, temak, uzenet });
  if (r.mtNaplo.length > 200) r.mtNaplo.shift();
  if (r.tipus !== 'router') return;
  const lista = temak.split(',');
  const celok = new Map();
  for (const sz of r.mtLogSzabalyok || []) {
    if (sz.letiltva || !sz.temak.split(',').every((t) => (t.startsWith('!') ? !lista.includes(t.slice(1)) : lista.includes(t)))) continue;
    const a = (r.mtLogAkciok || []).find((x) => x.nev === sz.akcio);
    if (a && a.cel === 'remote' && a.cim) celok.set(a.cim, a.port || 514);
  }
  const szint = lista.includes('critical') ? 2 : lista.includes('error') ? 3 : lista.includes('warning') ? 4 : lista.includes('debug') ? 7 : 6;
  for (const [cim, port] of celok) {
    const u = { szint, szoveg: `${temak} ${uzenet}`, gep: r.hostname };
    kuldBiztosan(h, r, cim, { port, forrasPort: 514, syslog: u }, u);
  }
}

/** Cisco: a sor bekerül a helyi pufferbe, és a naplószerverekre is elmegy (a „logging trap” szintjéig). */
function ciscoNaploz(h, r, uzenet) {
  const sor = `${ciscoIdobelyeg(h, r)}: ${uzenet}`;
  const n = naploz(r);
  n.puffer.push(sor);
  if (n.puffer.length > 100) n.puffer.shift();
  const m = /^%[A-Z0-9_]+-(\d)-/.exec(uzenet);
  const szint = m ? Number(m[1]) : 6;
  if (r.tipus === 'router' && szint <= n.trap) {
    for (const cim of n.hosztok) {
      const u = { szint, szoveg: sor, gep: r.hostname };
      kuldBiztosan(h, r, cim, { port: 514, forrasPort: 52000, syslog: u }, u, forrasCim(r, n.forras));
    }
  }
  return sor;
}

/** Junos: a sor a helyi naplófájlba kerül, és a syslog-szerverekre is elmegy (szerverenként beállított szintig). */
function junosNaploz(h, r, szint, uzenet) {
  const d = datum(eszkozIdo(h, r) + zonaPerc(r) * 60000);
  const sor = `${d.honap} ${String(d.nap).padStart(2, ' ')} ${d.ido}  ${r.hostname} ${uzenet}`;
  const n = naploz(r);
  n.puffer.push(sor);
  if (n.puffer.length > 100) n.puffer.shift();
  if (r.tipus !== 'router') return;
  for (const cim of n.hosztok) {
    if (szint > (n.szintek ? n.szintek[cim] : n.trap)) continue;
    const u = { szint, szoveg: sor, gep: r.hostname };
    kuldBiztosan(h, r, cim, { port: 514, forrasPort: 52000, syslog: u }, u);
  }
}

/**
 * Egy rendszeresemény (a mag naplózza, pl. link le/fel). Cisco: a konzolra írandó sort adja vissza;
 * MikroTik: a /log-ba ír, és null-t ad (a konzolra nem ír). Itt mennek ki a trapek is.
 */
export function esemenyNaplo(h, e, uzenet) {
  const link = /^%LINK-\d-\w+: Interface ([^,]+), changed state to (.+)$/.exec(uzenet);
  if (e.gyarto === 'mikrotik') {
    if (link) {
      const fel = link[2] === 'up';
      mtNaploz(h, e, 'interface,info', `${link[1]} link ${fel ? 'up' : 'down'}`);
      trapKuld(h, e, fel ? 'linkUp' : 'linkDown', link[1]);
    }
    return null;
  }
  if (e.gyarto === 'juniper') {
    if (link) {
      const fel = link[2] === 'up';
      junosNaploz(h, e, fel ? 5 : 4, `mib2d[1654]: SNMP_TRAP_LINK_${fel ? 'UP' : 'DOWN'}: ifName ${link[1]}, ifAdminStatus ${fel ? 'up(1)' : 'down(2)'}, ifOperStatus ${fel ? 'up(1)' : 'down(2)'}`);
      trapKuld(h, e, fel ? 'linkUp' : 'linkDown', link[1]);
    }
    return null;
  }
  const sor = ciscoNaploz(h, e, uzenet);
  if (link) trapKuld(h, e, link[2] === 'up' ? 'linkUp' : 'linkDown', link[1]);
  return sor;
}

// ---------------------------------------------------------------------------
// SNMP trap
// ---------------------------------------------------------------------------

export function trapKuld(h, r, fajta, portNev) {
  if (r.tipus !== 'router') return;
  const celok = [];
  if (r.gyarto === 'mikrotik') {
    const s = r.mtSnmp;
    if (s && s.be && s.trapCel && s.trapInterfesz) celok.push({ cim: s.trapCel, verzio: s.trapVerzio, nev: s.trapKozosseg });
  } else if (r.snmp && r.snmp.trapek) {
    for (const t of r.snmp.trapHosztok) celok.push(t);
  }
  for (const c of celok) {
    const u = { fajta, port: portNev, verzio: c.verzio, nev: c.nev, gep: r.hostname };
    // A felkapcsolásról szóló jelzés csak akkor mehet ki, amikor a port már forgalmaz.
    kuldBiztosan(h, r, c.cim, { port: 162, forrasPort: 52001, snmptrap: u }, u, undefined, fajta === 'linkUp' ? 1500 : 100);
  }
}

// ---------------------------------------------------------------------------
// SNMP-ügynök
// ---------------------------------------------------------------------------

export const OIDK = {
  sysDescr: '1.3.6.1.2.1.1.1',
  sysUpTime: '1.3.6.1.2.1.1.3',
  sysContact: '1.3.6.1.2.1.1.4',
  sysName: '1.3.6.1.2.1.1.5',
  sysLocation: '1.3.6.1.2.1.1.6',
  ifNumber: '1.3.6.1.2.1.2.1',
  ifDescr: '1.3.6.1.2.1.2.2.1.2',
  ifOperStatus: '1.3.6.1.2.1.2.2.1.8',
};

function adatok(h, r) {
  const s = r.gyarto === 'mikrotik' ? mtSnmp(r) : snmp(r);
  const mp = Math.floor(h.ora.ido / 1000);
  const portok = r.portok.filter((p) => !p.al && !p.logikai);
  const sorok = [
    ['sysDescr', 0, 'STRING', r.gyarto === 'mikrotik' ? 'RouterOS RB5009UG+S+' : r.gyarto === 'juniper' ? 'Junos [Szimulator] SRX300' : 'Cisco IOS Software, ISR 4331 [Szimulator]'],
    ['sysUpTime', 0, 'Timeticks', `(${mp * 100}) ${Math.floor(mp / 3600)}:${k2(Math.floor(mp / 60) % 60)}:${k2(mp % 60)}.00`],
    ['sysContact', 0, 'STRING', s.kapcsolat || ''],
    ['sysName', 0, 'STRING', r.hostname],
    ['sysLocation', 0, 'STRING', (r.gyarto === 'mikrotik' ? s.hely : s.helyszin) || ''],
    ['ifNumber', 0, 'INTEGER', String(portok.length)],
    ...portok.map((p, i) => ['ifDescr', i + 1, 'STRING', p.nev]),
    ...portok.map((p, i) => ['ifOperStatus', i + 1, 'INTEGER', p.fent && !p.leallitva ? 'up(1)' : 'down(2)']),
  ];
  return sorok.map(([nev, i, tipus, ertek]) => ({ oid: `${OIDK[nev]}.${i}`, nev: `${nev}.${i}`, tipus, ertek }));
}

/** Név vagy számsor → OID-előtag (pl. 'sysName', 'ifDescr.2', '1.3.6.1.2.1.1'). */
export function oidElemez(szoveg) {
  if (!szoveg) return '1.3.6.1.2.1';
  if (/^\.?\d+(\.\d+)*$/.test(szoveg)) return szoveg.replace(/^\./, '');
  if (szoveg === 'system') return '1.3.6.1.2.1.1';
  if (szoveg === 'interfaces') return '1.3.6.1.2.1.2';
  const [nev, ...tobbi] = szoveg.split('.');
  return OIDK[nev] ? [OIDK[nev], ...tobbi].join('.') : null;
}

const SZINT = { noauth: 0, noAuthNoPriv: 0, auth: 1, authNoPriv: 1, priv: 2, authPriv: 2 };

/** Jogosult-e a kérés: {ok}, {hiba} (v3 hibajelzés) vagy null (nincs válasz: v1/v2c rossz community). */
function jogosult(r, k, forrasIp) {
  const mt = r.gyarto === 'mikrotik';
  if (mt) {
    if (!r.mtSnmp || !r.mtSnmp.be) return null;
    const c = mtKozossegek(r).find((x) => !x.letiltva && x.nev === (k.verzio === '3' ? k.felhasznalo : k.kozosseg));
    if (k.verzio !== '3') {
      return c && c.biztonsag === 'none' && c.olvas && cimIllik(c.cimek, forrasIp) ? { ok: true } : null;
    }
    if (!c || c.biztonsag === 'none') return { hiba: 'Unknown user name' };
    if (!c.olvas || !cimIllik(c.cimek, forrasIp)) return null;
    const kell = c.biztonsag === 'private' ? 2 : 1;
    if (SZINT[k.szint] < kell) return { hiba: 'authorizationError (a kért biztonsági szint túl alacsony)' };
    const alg = (x) => String(x).toUpperCase().replace('SHA1', 'SHA');
    if (k.authJelszo !== c.authJelszo || alg(k.authAlg) !== alg(c.authProt)) return { hiba: 'Authentication failure (incorrect password, community or key)' };
    if (SZINT[k.szint] === 2 && (k.privJelszo !== c.titkJelszo || String(k.privAlg).toUpperCase() !== c.titkProt.toUpperCase())) return { hiba: 'Decryption error' };
    return { ok: true };
  }
  if (!r.snmp) return null;
  const s = r.snmp;
  if (k.verzio !== '3') {
    const c = s.kozossegek.find((x) => x.nev === k.kozosseg);
    if (!c) return null;
    if (c.cimek && !cimIllik(c.cimek, forrasIp)) return null;
    if (c.acl && !aclDont(r, c.acl, { protokoll: 'udp', forrasIp, celIp: forrasIp, forrasPort: k.port, celPort: 161 }).engedi) return null;
    return { ok: true };
  }
  const u = s.felhasznalok.find((x) => x.nev === k.felhasznalo);
  const g = u && s.csoportok.find((x) => x.nev === u.csoport);
  if (!u || !g) return { hiba: 'Unknown user name' };
  if (SZINT[k.szint] < SZINT[g.szint]) return { hiba: 'authorizationError (a kért biztonsági szint túl alacsony)' };
  if (SZINT[k.szint] >= 1 && (!u.auth || k.authJelszo !== u.auth.jelszo || String(k.authAlg).toLowerCase() !== u.auth.alg)) {
    return { hiba: 'Authentication failure (incorrect password, community or key)' };
  }
  if (SZINT[k.szint] === 2 && (!u.priv || k.privJelszo !== u.priv.jelszo || !String(k.privAlg).toLowerCase().startsWith(u.priv.alg))) return { hiba: 'Decryption error' };
  return { ok: true };
}

function cimIllik(lista, ip) {
  const szam = (x) => x.split('.').reduce((a, b) => a * 256 + Number(b), 0);
  return String(lista || '::/0').split(',').some((c) => {
    if (c === '::/0' || c === '0.0.0.0/0') return true;
    const [cim, hossz = '32'] = c.split('/');
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(cim)) return false;
    const oszt = 2 ** (32 - Number(hossz));
    return Math.floor(szam(cim) / oszt) === Math.floor(szam(ip) / oszt);
  });
}

/**
 * Az ügynök válasza egy kérésre: { sorok: [{oid, nev, tipus, ertek}] } | { hiba } | null (nem válaszol).
 * @param {{verzio: '1'|'2c'|'3', muvelet: 'get'|'walk', oid: string, kozosseg?, felhasznalo?, szint?}} k
 */
export function snmpValasz(h, r, k, forrasIp) {
  const j = jogosult(r, k, forrasIp);
  if (!j) return null;
  if (j.hiba) return { hiba: j.hiba };
  const mind = adatok(h, r);
  if (k.muvelet === 'get') {
    const cel = mind.find((x) => x.oid === k.oid || x.oid === `${k.oid}.0`);
    return { sorok: cel ? [cel] : [{ oid: k.oid, nev: k.oid, tipus: '', ertek: 'No Such Object available on this agent at this OID' }] };
  }
  return { sorok: mind.filter((x) => x.oid === k.oid || x.oid.startsWith(`${k.oid}.`)) };
}

// ---------------------------------------------------------------------------
// NTP
// ---------------------------------------------------------------------------

/** A beállított NTP-szerverek (gyártótól függetlenül): {cim, kulcsAzon, jelszo, hitelesit}. */
export function ntpCelok(r) {
  if (r.gyarto === 'mikrotik') {
    if (!r.ntp || !r.ntp.kliensBe) return [];
    return (r.mtNtpSzerverek || []).filter((s) => !s.letiltva && s.cim).map((s) => {
      const k = (r.mtNtpKulcsok || []).find((x) => x.azon === s.kulcs);
      return { cim: s.cim, kulcsAzon: s.kulcs || null, jelszo: k ? k.jelszo : null, hitelesit: !!s.kulcs };
    });
  }
  const n = r.ntp;
  if (!n) return [];
  return n.szerverek.map((s) => ({
    cim: s.cim,
    kulcsAzon: s.kulcs || null,
    jelszo: s.kulcs ? n.kulcsok[s.kulcs] ?? null : null,
    hitelesit: n.hitelesit,
    megbizott: !!s.kulcs && n.megbizhato.includes(s.kulcs),
  }));
}

function ntpStratum(r) {
  const n = r.ntp;
  if (!n) return null;
  if (r.gyarto === 'mikrotik') return n.szerverBe && n.szinkron ? n.szinkron.stratum + 1 : null;
  if (n.szinkron) return n.szinkron.stratum + 1;
  return n.master || null;
}

/** Egy kulcs jelszava a szerver oldalán. */
function szerverKulcs(r, azon) {
  if (r.gyarto === 'mikrotik') {
    const k = (r.mtNtpKulcsok || []).find((x) => x.azon === azon);
    return k ? k.jelszo : null;
  }
  return (r.ntp && r.ntp.kulcsok[azon]) ?? null;
}

const idozitok = new WeakMap();

/** A beállítás megváltozott: az eszköz (újra)kezdi a lekérdezést. */
export function ntpValtozott(r) {
  const h = r.halozat;
  if (!h) return;
  const n = ntp(r);
  const celok = ntpCelok(r);
  const jo = n.szinkron && celok.find((c) => c.cim === n.szinkron.cim);
  if (n.szinkron && (!jo || jo.kulcsAzon !== n.szinkron.kulcsAzon)) n.szinkron = null;
  const regi = idozitok.get(r);
  if (regi) h.ora.lemond(regi);
  idozitok.delete(r);
  if (celok.length) idozitok.set(r, h.ora.utemez(1000, () => ntpKerdez(h, r)));
  h.esemeny({ tipus: 'allapot' });
}

function ntpKerdez(h, r) {
  const celok = ntpCelok(r);
  if (!celok.length) return;
  for (const c of celok) {
    routerKuld4(h, r, c.cim, { protokoll: 'udp', udp: { port: 123, forrasPort: 123, ntp: { mod: 'keres', kulcsAzon: c.kulcsAzon, jelszo: c.jelszo } } });
  }
  idozitok.set(r, h.ora.utemez(ntp(r).szinkron ? 64000 : 4000, () => ntpKerdez(h, r)));
}

/** A routernek érkező UDP-csomag: NTP vagy SNMP. Igaz, ha elintéztük. */
export function routerFelugyelet(h, r, cs) {
  const u = cs.udp;
  if (!sajat4(r, cs.celIp)) return false;
  if (u.ntp) {
    if (u.ntp.mod === 'keres') {
      const stratum = ntpStratum(r);
      if (stratum === null) return true;
      const jelszo = u.ntp.kulcsAzon ? szerverKulcs(r, u.ntp.kulcsAzon) : null;
      const alairt = jelszo !== null && jelszo === u.ntp.jelszo;
      routerKuld4(h, r, cs.forrasIp, {
        protokoll: 'udp',
        udp: { port: 123, forrasPort: 123, ntp: { mod: 'valasz', stratum, kulcsAzon: alairt ? u.ntp.kulcsAzon : null, jelszo: alairt ? jelszo : null } },
      }, { forrasIp: cs.celIp });
      return true;
    }
    ntpValasz(h, r, cs.forrasIp, u.ntp);
    return true;
  }
  if (u.snmp && u.port === 161) {
    const v = snmpValasz(h, r, { ...u.snmp, port: u.forrasPort }, cs.forrasIp);
    if (v) routerKuld4(h, r, cs.forrasIp, { protokoll: 'udp', udp: { port: u.forrasPort, forrasPort: 161, snmpValasz: v } }, { forrasIp: cs.celIp });
    return true;
  }
  return false;
}

function ntpValasz(h, r, kitol, m) {
  const c = ntpCelok(r).find((x) => x.cim === kitol);
  if (!c) return;
  if (c.hitelesit) {
    // Hitelesítésnél a válasznak ugyanazzal a kulccsal és jelszóval kell aláírva lennie.
    if (!c.kulcsAzon || m.kulcsAzon !== c.kulcsAzon || m.jelszo !== c.jelszo) return;
    if (r.gyarto !== 'mikrotik' && !c.megbizott) return;
  }
  const n = ntp(r);
  const uj = !n.szinkron;
  n.szinkron = { cim: c.cim, stratum: m.stratum, ido: h.ora.ido, kulcsAzon: c.kulcsAzon };
  if (uj) {
    if (r.gyarto === 'mikrotik') mtNaploz(h, r, 'ntp,info', `synchronized to NTP server ${c.cim}`);
    h.esemeny({ tipus: 'allapot' });
  }
}
