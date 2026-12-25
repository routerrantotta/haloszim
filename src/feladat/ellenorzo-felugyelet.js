/**
 * NTP-, syslog- és SNMP-célok (állapot alapján; a beérkezett üzeneteket a megfigyelő gépen nézzük).
 */

import { snmpValasz, OIDK, SULYOSSAGOK } from '../mag/felugyelet.js';

const jo = (megjegyzes) => ({ ok: true, megjegyzes });
const nem = (megjegyzes) => ({ ok: false, megjegyzes });
const mt = (e) => e.gyarto === 'mikrotik';

/** MikroTik: a cél címre küldő naplószabályok témái. */
function mtSzabalyok(r, cim) {
  return (r.mtLogSzabalyok || []).filter((s) => !s.letiltva
    && (r.mtLogAkciok || []).some((a) => a.nev === s.akcio && a.cel === 'remote' && a.cim === cim));
}

/** Próbalekérdezés a router ügynökétől (sysName) a megfigyelő gép címéről. */
function lekerdez(f, c, keres) {
  const r = f.eszkoz(c.eszkoz);
  const pc = f.eszkoz(c.honnan);
  return snmpValasz(r.halozat, r, { muvelet: 'get', oid: `${OIDK.sysName}.0`, port: 50000, ...keres }, pc.ip);
}

export const FELUGYELET_CELOK = {
  'ntp-szinkron'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const sz = r.ntp && r.ntp.szinkron;
    if (!sz) return nem(`${c.eszkoz} órája nincs szinkronban.`);
    if (c.cim && sz.cim !== c.cim) return nem(`${c.eszkoz} nem a(z) ${c.cim} címhez igazodik.`);
    return jo(`${c.eszkoz} órája szinkronban van (${sz.cim}).`);
  },
  'ntp-hitelesitett'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const sz = r.ntp && r.ntp.szinkron;
    if (!sz) return nem(`${c.eszkoz} órája nincs szinkronban (kulcs, jelszó, szerver?).`);
    if (c.cim && sz.cim !== c.cim) return nem(`${c.eszkoz} nem a(z) ${c.cim} címhez igazodik.`);
    if (!sz.kulcsAzon || (!mt(r) && !r.ntp.hitelesit)) return nem(`${c.eszkoz} szinkronban van, de hitelesítés nélkül.`);
    return jo(`${c.eszkoz} hitelesítve szinkronizál.`);
  },
  idozona(f, c) {
    const r = f.eszkoz(c.eszkoz);
    return r.idozona && r.idozona.perc === c.perc ? jo(`${c.eszkoz} időzónája jó.`) : nem(`${c.eszkoz} időzónája nem UTC+${c.perc / 60}.`);
  },
  idobelyeg(f, c) {
    const r = f.eszkoz(c.eszkoz);
    return r.naploz && r.naploz.localtime ? jo(`${c.eszkoz} helyi idő szerint bélyegzi a naplót.`) : nem(`${c.eszkoz} naplója nem a helyi időt mutatja.`);
  },
  'syslog-cel'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const ok = mt(r) ? mtSzabalyok(r, c.cim).length > 0 : !!(r.naploz && r.naploz.hosztok.includes(c.cim));
    return ok ? jo(`${c.eszkoz} küldi a naplót ide: ${c.cim}.`) : nem(`${c.eszkoz} nem küld naplót a(z) ${c.cim} címre.`);
  },
  'syslog-szint'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    if (mt(r)) {
      return mtSzabalyok(r, c.cim).some((s) => s.temak === 'info' || s.temak === 'interface')
        ? jo(`${c.eszkoz} az info témát is elküldi.`) : nem(`${c.eszkoz} nem küldi el az info témájú (pl. link) üzeneteket.`);
    }
    const t = r.naploz ? r.naploz.trap : 6;
    return t >= c.minimum ? jo(`${c.eszkoz} küldési szintje jó (${SULYOSSAGOK[t]}).`) : nem(`${c.eszkoz} küldési szintje túl szigorú (${SULYOSSAGOK[t]}).`);
  },
  'syslog-erkezett'(f, c) {
    const s = f.eszkoz(c.szerver);
    const minta = c.minta ? new RegExp(c.minta, 'i') : null;
    const ok = (s.syslogNaplo || []).some((e) => e.gep === c.kuldo && (!minta || minta.test(e.szoveg)));
    return ok ? jo(`${c.szerver} megkapta ${c.kuldo} üzenetét.`) : nem(`${c.szerver} még nem kapott ilyen üzenetet tőle: ${c.kuldo}.`);
  },
  'snmp-lekerdezes'(f, c) {
    const v = lekerdez(f, c, { verzio: '2c', kozosseg: c.kozosseg });
    const valaszol = !!(v && v.sorok);
    if (valaszol === (c.vart !== false)) return jo(valaszol ? `${c.eszkoz} válaszol a(z) ${c.kozosseg} community-vel.` : `${c.eszkoz} nem válaszol a(z) ${c.kozosseg} community-re.`);
    return nem(valaszol ? `${c.eszkoz} még válaszol a(z) ${c.kozosseg} community-re.` : `${c.eszkoz} nem válaszol a(z) ${c.kozosseg} community-vel.`);
  },
  'snmp-korlatozott'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const v = snmpValasz(r.halozat, r, { verzio: '2c', muvelet: 'get', oid: `${OIDK.sysName}.0`, kozosseg: c.kozosseg, port: 50000 }, c.idegen);
    return v ? nem(`${c.eszkoz}: idegen címről (${c.idegen}) is lekérdezhető.`) : jo(`${c.eszkoz}: idegen címről nem kérdezhető le.`);
  },
  'snmp-v3'(f, c) {
    const v = lekerdez(f, c, { verzio: '3', felhasznalo: c.felhasznalo, szint: 'authPriv', authAlg: 'SHA', authJelszo: c.auth, privAlg: 'AES', privJelszo: c.priv });
    return v && v.sorok ? jo(`${c.eszkoz} v3-mal lekérdezhető.`) : nem(`${c.eszkoz}: a v3 lekérdezés nem sikerül${v && v.hiba ? ` (${v.hiba})` : ''}.`);
  },
  'snmp-adat'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const s = mt(r) ? r.mtSnmp : r.snmp;
    const hely = s && (mt(r) ? s.hely : s.helyszin);
    return hely === c.hely && s.kapcsolat === c.kapcsolat ? jo(`${c.eszkoz} helye és felelőse megadva.`) : nem(`${c.eszkoz}: a hely vagy az elérhetőség hiányzik / eltér.`);
  },
  'snmp-trap'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const ok = mt(r)
      ? !!(r.mtSnmp && r.mtSnmp.be && r.mtSnmp.trapCel === c.cim && r.mtSnmp.trapInterfesz)
      : !!(r.snmp && r.snmp.trapek && r.snmp.trapHosztok.some((t) => t.cim === c.cim));
    return ok ? jo(`${c.eszkoz} trapet küld ide: ${c.cim}.`) : nem(`${c.eszkoz} nem küld trapet a(z) ${c.cim} címre.`);
  },
  'trap-erkezett'(f, c) {
    const s = f.eszkoz(c.szerver);
    const ok = (s.trapek || []).some((t) => t.gep === c.kuldo);
    return ok ? jo(`${c.szerver} kapott trapet tőle: ${c.kuldo}.`) : nem(`${c.szerver} még nem kapott trapet tőle: ${c.kuldo}.`);
  },
};
