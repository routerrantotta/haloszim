/**
 * Az EtherChannel / bonding (link-aggregáció) célok az ellenőrzőhöz – Cisco és MikroTik switchre egyaránt.
 * Állapot-célok: azonnal eldönthetők (a tárgyalás a szimulált órán lezajlott).
 *
 *   ec-csatorna  { eszkoz, po, tagok: [port,…], nincs?: [port,…], proto?, mind?: true }
 *                 – a logikai port (Cisco: Port-channel szám, pl. 1; MikroTik: a bond neve) létezik, és a megadott
 *                   tagok mind beálltak a kötegbe (Cisco: (P) jelzés; MikroTik: active-ports); proto: static | lacp | pagp;
 *                   nincs: ezek a portok NEM lehetnek a kötegben (kiesés-próba)
 *   ec-hiba      { eszkoz, port, allapot }  – a tagport a megadott állapotban van (s = suspended, I = stand-alone,
 *                 D = down, H = hot-standby), vagy err-disable: 'errdisable' – tanulságos hibák felismeréséhez
 *   ec-hash      { eszkoz, mod, po? }  – a terheléselosztás módja (Cisco: port-channel load-balance; MikroTik: transmit-hash-policy)
 *   ec-trunk     { eszkoz, po, vlanok?: [..] } – a logikai port trunk, és (ha megadott) átengedi a VLAN-okat (Cisco)
 *   ec-l3        { eszkoz, po, ip, hossz } – a Port-channel routolt port (no switchport) / a bond (nem bridge-port) a megadott IP-címmel
 */

import { poKeres, tagokKonfig, protoCsalad, tagProto, ALAP_HASH } from '../mag/etherchannel.js';
import { maszkSzoveg } from '../mag/ip.js';

// MikroTiken a bond neve, Junoson az ae interfész neve a „po”; Ciscón a Port-channel száma.
const poNev = (sw, po) => (sw.gyarto === 'cisco' || !sw.gyarto ? `Port-channel${po}` : String(po));
const poSzoveg = (sw, po) => (sw.gyarto === 'mikrotik' ? `bond „${po}”` : sw.gyarto === 'juniper' ? String(po) : `Po${po}`);
const rovid = (nev) => nev.replace(/^FastEthernet/, 'Fa').replace(/^GigabitEthernet/, 'Gi').replace(/^TenGigabitEthernet/, 'Te');
const PROTO_NEV = { static: 'statikus (on / balance-xor)', lacp: 'LACP', pagp: 'PAgP' };

function poTag(sw, c) {
  const po = poKeres(sw, poNev(sw, c.po));
  return { po, hely: poSzoveg(sw, c.po) };
}

export const CSATORNA_CELOK = {
  'ec-csatorna'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const { po, hely } = poTag(sw, c);
    if (!po) return { ok: false, megjegyzes: `${c.eszkoz}: nincs ${hely} (${sw.gyarto === 'mikrotik' ? '/interface bonding add' : sw.gyarto === 'juniper' ? 'device-count és ether-options 802.3ad' : 'channel-group'} kell).` };
    const hibak = [];
    const be = new Set(po.tagok || []);
    for (const t of c.tagok || []) {
      const p = sw.portok.find((x) => x.nev === t || x.rovid === t);
      if (!p || !p.csatorna || p.csatorna.po !== po.nev) hibak.push(`${rovid(t)} nincs a ${hely} tagjai közt`);
      else if (!be.has(p.nev)) hibak.push(`${rovid(t)} még nem állt be a kötegbe (állapota: ${p.ecAllapot || '–'})`);
    }
    for (const t of c.nincs || []) {
      const p = sw.portok.find((x) => x.nev === t || x.rovid === t);
      if (p && be.has(p.nev)) hibak.push(`${rovid(t)} még a kötegben van`);
    }
    if (c.proto) {
      const tag = tagokKonfig(sw, po)[0];
      const most = tag ? protoCsalad(tagProto(sw, tag)) : null;
      if (most !== c.proto) hibak.push(`a protokoll most: ${most ? PROTO_NEV[most] || most : 'nincs'} (${PROTO_NEV[c.proto]} kellene)`);
    }
    if (c.mind && be.size < (c.tagok || []).length) hibak.push('nem minden tag aktív');
    if (hibak.length) return { ok: false, megjegyzes: `${c.eszkoz} ${hely}: ${hibak.join('; ')}.` };
    return { ok: true, megjegyzes: `${c.eszkoz} ${hely}: ${(c.tagok || []).map(rovid).join(', ')} a kötegben${c.proto ? `, ${PROTO_NEV[c.proto]}` : ''}.` };
  },

  'ec-hiba'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const p = sw.portok.find((x) => x.nev === c.port || x.rovid === c.port);
    if (!p) return { ok: false, megjegyzes: `${c.eszkoz}: nincs ${c.port} port.` };
    if (c.allapot === 'errdisable') {
      return p.errdisabled
        ? { ok: true, megjegyzes: `${rovid(p.nev)}: err-disabled (${p.errdisabled}).` }
        : { ok: false, megjegyzes: `${rovid(p.nev)}: nincs err-disabled állapotban.` };
    }
    const most = p.ecAllapot || (p.csatorna ? 'I' : '–');
    return most === c.allapot
      ? { ok: true, megjegyzes: `${rovid(p.nev)}: ${c.allapot} állapotú.` }
      : { ok: false, megjegyzes: `${rovid(p.nev)}: most ${most} (${c.allapot} kellene).` };
  },

  'ec-hash'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    if (sw.gyarto === 'mikrotik') {
      const po = poKeres(sw, c.po);
      if (!po) return { ok: false, megjegyzes: `${c.eszkoz}: nincs „${c.po}” bond.` };
      return po.bond.hash === c.mod
        ? { ok: true, megjegyzes: `${c.eszkoz} ${c.po}: transmit-hash-policy=${c.mod}.` }
        : { ok: false, megjegyzes: `${c.eszkoz} ${c.po}: transmit-hash-policy most ${po.bond.hash} (${c.mod} kellene).` };
    }
    const most = sw.ecHash || ALAP_HASH;
    return most === c.mod
      ? { ok: true, megjegyzes: `${c.eszkoz}: load-balance ${c.mod}.` }
      : { ok: false, megjegyzes: `${c.eszkoz}: a terheléselosztás most ${most} (${c.mod} kellene).` };
  },

  'ec-trunk'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const po = poKeres(sw, poNev(sw, c.po));
    if (!po) return { ok: false, megjegyzes: `${c.eszkoz}: nincs ${poSzoveg(sw, c.po)}.` };
    if (po.mod !== 'trunk') return { ok: false, megjegyzes: `${c.eszkoz} ${poSzoveg(sw, c.po)}: nem trunk (most: ${po.mod}).` };
    return { ok: true, megjegyzes: `${c.eszkoz} ${poSzoveg(sw, c.po)}: trunk.` };
  },

  'ec-l3'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const po = poKeres(sw, poNev(sw, c.po));
    if (!po) return { ok: false, megjegyzes: `${c.eszkoz}: nincs ${poSzoveg(sw, c.po)}.` };
    const hibak = [];
    if (sw.gyarto === 'mikrotik') {
      const cim = (sw.ipCimek || []).find((x) => x.interfesz === po.nev && !x.letiltva);
      if (po.tagok.length === 0 && !po.fent) hibak.push('a bondnak nincs működő tagja');
      if (sw.hidPortok.some((hp) => hp.interfesz === po.nev)) hibak.push('a bond bridge-port: az IP-cím nem működik rajta');
      if (!cim) hibak.push(`nincs IP-cím (${c.ip}/${c.hossz} kellene)`);
      else if (cim.cim !== c.ip || Number(cim.hossz) !== Number(c.hossz)) hibak.push(`a cím most ${cim.cim}/${cim.hossz} (${c.ip}/${c.hossz} kellene)`);
      if (hibak.length) return { ok: false, megjegyzes: `${c.eszkoz} ${poSzoveg(sw, c.po)}: ${hibak.join('; ')}.` };
      return { ok: true, megjegyzes: `${c.eszkoz} ${poSzoveg(sw, c.po)}: ${c.ip}/${c.hossz}, nem bridge-port.` };
    }
    if (!po.routed) hibak.push(sw.gyarto === 'juniper' ? 'még nincs family inet címe' : 'még kapcsolóport (kell a „no switchport”)');
    if (po.ip !== c.ip) hibak.push(po.ip ? `a cím most ${po.ip} (${c.ip} kellene)` : `nincs IP-cím (${c.ip} kellene)`);
    else if (po.maszk !== maszkSzoveg(c.hossz)) hibak.push(`a maszk most ${po.maszk} (${maszkSzoveg(c.hossz)} kellene)`);
    if (po.leallitva) hibak.push('le van kapcsolva');
    if (hibak.length) return { ok: false, megjegyzes: `${c.eszkoz} ${poSzoveg(sw, c.po)}: ${hibak.join('; ')}.` };
    return { ok: true, megjegyzes: `${c.eszkoz} ${poSzoveg(sw, c.po)}: routolt port, ${c.ip}/${c.hossz}.` };
  },
};
