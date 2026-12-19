/**
 * A 2. rétegű kapcsolás (v0.23) céljai az ellenőrzőhöz: MAC-tábla, öregedés, link-paraméterek, DTP-mód.
 * Állapot-célok: azonnal eldönthetők.
 *
 *   mac-statikus  { eszkoz, pc, port, vlan, nincs? } – a PC MAC-címére van statikus bejegyzés a porton és a VLAN-ban
 *                  (Cisco: mac address-table static; MikroTik: /interface bridge host add, vlan: 0 = VLAN-szűrés nélkül);
 *                  nincs: igaz → a megadott porton NEM lehet ilyen statikus bejegyzés (hibás sor törlésének ellenőrzése)
 *   mac-tanult    { eszkoz, pc, port } – a switch a PC címét a megadott porton tanulta (dinamikus vagy statikus sor)
 *   mac-oregedes  { eszkoz, mp } – az öregedési idő másodpercben (Cisco: mac address-table aging-time; MikroTik: ageing-time)
 *   link          { eszkoz, port, seb?, duplex?, kezi?, egyezik? } – a kábel két vége közti kapcsolat (Cisco): ha seb / duplex meg van adva,
 *                  a link ezzel működik; kezi: mindkét oldalon kézzel beállított (speed és duplex parancs);
 *                  egyezik: igaz → nincs duplex mismatch (a link él, a két vég duplexe azonos)
 *   port-mod      { eszkoz, port, mod, nonegotiate? } – a port beállított (admin) üzemmódja: access | trunk | dynamic-auto | dynamic-desirable
 *                  (Cisco); nonegotiate: igaz / hamis, ha meg van adva
 */

import { portKeres } from '../modell/switch.js';
import { linkParam } from '../mag/linkparam.js';
import { macPontos } from '../mag/ethernet.js';

const rovid = (nev) => nev.replace(/^FastEthernet/, 'Fa').replace(/^GigabitEthernet/, 'Gi');
const MOD = { access: 'access', trunk: 'trunk', 'dynamic-auto': 'dinamikus-auto', 'dynamic-desirable': 'dinamikus-kezdemenyezo' };
const MOD_SZOVEG = { access: 'access', trunk: 'trunk', 'dinamikus-auto': 'dynamic auto', 'dinamikus-kezdemenyezo': 'dynamic desirable' };

/** A PC MAC-címe (belső alak). */
function pcMac(f, nev) {
  return f.eszkoz(nev).mac;
}

export const KAPCSOLAS_CELOK = {
  'mac-statikus'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const mac = pcMac(f, c.pc);
    const vlan = c.vlan === undefined ? 1 : c.vlan;
    const mind = (sw.macTabla || []).filter((b) => b.statikus && b.mac === mac && Number(b.vlan) === Number(vlan));
    if (c.nincs) {
      const rossz = mind.find((b) => b.port === c.port);
      return rossz
        ? { ok: false, megjegyzes: `${c.eszkoz}: még megvan a statikus sor (${macPontos(mac)} → ${rovid(c.port)}); ez a ${c.pc} címe, nem ide való.` }
        : { ok: true, megjegyzes: `${c.eszkoz}-en nincs hibás statikus sor a(z) ${rovid(c.port)} porton.` };
    }
    if (mind.length === 0) return { ok: false, megjegyzes: `${c.eszkoz}-en nincs statikus bejegyzés a(z) ${c.pc} címére (${macPontos(mac)}).` };
    if (!mind.some((b) => b.port === c.port)) {
      return { ok: false, megjegyzes: `A statikus sor a(z) ${macPontos(mac)} címre rossz portra mutat: ${rovid(mind[0].port)} (${rovid(c.port)} kellene).` };
    }
    return { ok: true, megjegyzes: `${c.pc} címe (${macPontos(mac)}) statikusan a(z) ${rovid(c.port)} porthoz kötve.` };
  },

  'mac-tanult'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const mac = pcMac(f, c.pc);
    const b = (sw.macTabla || []).find((x) => x.mac === mac);
    if (!b) return { ok: false, megjegyzes: `${c.eszkoz} MAC-táblájában még nincs ${c.pc} (forgalom kell, pl. ping).` };
    if (b.port !== c.port) return { ok: false, megjegyzes: `${c.pc} címét ${c.eszkoz} a(z) ${rovid(b.port)} porton látja (${rovid(c.port)} kellene).` };
    return { ok: true, megjegyzes: `${c.eszkoz} ${c.pc} címét a(z) ${rovid(c.port)} porton tanulta.` };
  },

  'mac-oregedes'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const mp = sw.gyarto === 'mikrotik'
      ? ((sw.hidak[0] && sw.hidak[0].ageingIdo) || 300000) / 1000
      : (sw.macOregedes === undefined ? 300 : sw.macOregedes);
    return mp === c.mp
      ? { ok: true, megjegyzes: `Az öregedési idő ${mp} mp.` }
      : { ok: false, megjegyzes: `${c.eszkoz}: az öregedési idő most ${mp} mp (${c.mp} mp kellene).` };
  },

  link(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const p = portKeres(sw, c.port);
    const tul = sw.halozat.szomszed(sw, p);
    if (!tul || !p.fent) return { ok: false, megjegyzes: `Nincs link a(z) ${rovid(p.nev)} porton (a két oldal sebessége nem egyeztethető, vagy le van kapcsolva?).` };
    const lp = linkParam(p, tul.port);
    const hibak = [];
    if (!lp.fent) hibak.push('nincs közös sebesség');
    if (c.egyezik && lp.elteres) hibak.push(`duplex mismatch: ${sw.hostname} ${lp.a.duplex}, ${tul.eszkoz.hostname} ${lp.b.duplex}`);
    if (c.seb !== undefined && lp.seb !== c.seb) hibak.push(`a link sebessége ${lp.seb} Mbit/s (${c.seb} kellene)`);
    if (c.duplex !== undefined && (lp.a.duplex !== c.duplex || lp.b.duplex !== c.duplex)) {
      hibak.push(`a duplex ${sw.hostname}: ${lp.a.duplex}, ${tul.eszkoz.hostname}: ${lp.b.duplex} (mindkettő ${c.duplex} kellene)`);
    }
    if (c.kezi) {
      for (const [e, pp] of [[sw, p], [tul.eszkoz, tul.port]]) {
        if (!pp.sebessegBeall || !pp.duplexBeall) hibak.push(`${e.hostname} ${rovid(pp.nev)}: a speed és a duplex nincs kézzel beállítva`);
      }
    }
    if (hibak.length) return { ok: false, megjegyzes: `${rovid(p.nev)}: ${hibak.join('; ')}.` };
    return { ok: true, megjegyzes: `${rovid(p.nev)}: ${lp.seb} Mbit/s, ${lp.a.duplex}-duplex, egyező végek.` };
  },

  'port-mod'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const p = portKeres(sw, c.port);
    const hibak = [];
    if (p.mod !== MOD[c.mod]) hibak.push(`az üzemmód most ${MOD_SZOVEG[p.mod]} (${c.mod.replace('dynamic-', 'dynamic ')} kellene)`);
    if (c.nonegotiate !== undefined && !!p.nonegotiate !== c.nonegotiate) {
      hibak.push(c.nonegotiate ? 'a switchport nonegotiate még hiányzik' : 'a switchport nonegotiate be van kapcsolva (no switchport nonegotiate kell)');
    }
    if (hibak.length) return { ok: false, megjegyzes: `${c.eszkoz} ${rovid(p.nev)}: ${hibak.join('; ')}.` };
    return { ok: true, megjegyzes: `${c.eszkoz} ${rovid(p.nev)}: ${MOD_SZOVEG[p.mod]}${p.nonegotiate ? ', nonegotiate' : ''}.` };
  },
};
