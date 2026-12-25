/**
 * A megfigyelő gép parancsai: snmpget, snmpwalk (SNMP-lekérdezés), naplo (beérkezett syslog), trapek.
 */

import { ervenyesIp } from '../mag/ip.js';
import { snmpKerdez } from '../mag/vegpont.js';
import { oidElemez, SULYOSSAGOK } from '../mag/felugyelet.js';

const HASZNALAT = [
  '[Szimulátor] Használat (v2c): snmpget -v 2c -c <community> <cím> <név>',
  '[Szimulátor]                  snmpwalk -v 2c -c <community> <cím> [név]',
  '[Szimulátor] Használat (v3):  snmpget -v 3 -u <felhasználó> -l authPriv -a SHA -A <jelszó> -x AES -X <jelszó> <cím> <név>',
  '[Szimulátor] Nevek: sysName, sysDescr, sysUpTime, sysLocation, sysContact, ifDescr, ifOperStatus, system, interfaces', '',
];

/** A parancssor szétbontása: {keres, cim} vagy null. */
export function snmpArgok(arg, muvelet) {
  const o = {};
  const tobbi = [];
  for (let i = 0; i < arg.length; i++) {
    if (/^-[vculaAxX]$/.test(arg[i])) o[arg[i].slice(1)] = arg[++i];
    else tobbi.push(arg[i]);
  }
  const [cim, nev] = tobbi;
  const oid = oidElemez(nev);
  if (!cim || !ervenyesIp(cim) || oid === null || (muvelet === 'get' && !nev) || !['1', '2c', '3'].includes(o.v)) return null;
  if (o.v !== '3') return o.c ? { cim, keres: { verzio: o.v, muvelet, oid, kozosseg: o.c } } : null;
  if (!o.u) return null;
  return {
    cim,
    keres: {
      verzio: '3', muvelet, oid, felhasznalo: o.u, szint: o.l || 'noAuthNoPriv',
      authAlg: o.a, authJelszo: o.A, privAlg: o.x, privJelszo: o.X,
    },
  };
}

export function snmpSorok(v, cim) {
  if (!v) return [`Timeout: No Response from ${cim}`, ''];
  if (v.hiba) return [`snmp: ${v.hiba}`, ''];
  return [...v.sorok.map((s) => (s.tipus ? `SNMPv2-MIB::${s.nev} = ${s.tipus}: ${s.ertek}` : `${s.nev} = ${s.ertek}`)), ''];
}

export function snmpParancs(m, arg, muvelet) {
  const a = snmpArgok(arg, muvelet);
  if (!a) return ['', ...HASZNALAT];
  return [{
    folyamat: (kiir, kesz) => snmpKerdez(m.halozat, m.eszkoz, a.cim, a.keres, (v) => {
      for (const s of snmpSorok(v, a.cim)) kiir(s);
      kesz();
    }),
  }];
}

export function syslogSorok(pc) {
  const l = pc.syslogNaplo || [];
  if (!l.length) return ['', '[Szimulátor] Még nem érkezett naplóüzenet (UDP 514).', ''];
  return ['', ...l.map((e) => `${e.kuldo.padEnd(15)} ${SULYOSSAGOK[e.szint].padEnd(13)} ${e.szoveg}`), ''];
}

export function trapSorok(pc) {
  const l = pc.trapek || [];
  if (!l.length) return ['', '[Szimulátor] Még nem érkezett SNMP-trap (UDP 162).', ''];
  return ['', ...l.map((t) => `${t.kuldo.padEnd(15)} v${t.verzio} ${t.nev.padEnd(10)} ${t.fajta.padEnd(9)} ${t.gep}: ${t.port}`), ''];
}
