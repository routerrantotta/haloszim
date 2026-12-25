/**
 * A feszítőfa (STP) célok az ellenőrzőhöz – Cisco és MikroTik switchre egyaránt.
 * Állapot-célok: azonnal eldönthetők (a hálózat az állapotukat a szimulált órán már „bejárta”).
 *
 *   stp-mod        { eszkoz, mod }                       – a protokoll változata (pvst | rapid-pvst | mst | stp | rstp | mstp)
 *   stp-gyoker     { eszkoz, vlan? | mst? }              – az eszköz a gyökérhíd (a többi switch is egyetért)
 *   stp-szerep     { eszkoz, port, szerep, allapot?, vlan? | mst?, inkonzisztens? }
 *                                                        – a port szerepe (gyoker | kijelolt | alternativ | tartalek), állapota (fwd | blk)
 *   stp-edge       { eszkoz, port }                      – PortFast / edge be van állítva a porton
 *   stp-guard      { eszkoz, port?, vedelem }            – bpduguard | bpdufilter | rootguard | loopguard (porton),
 *                                                          portfast-default | bpduguard-default | errdisable-recovery (globális)
 *   stp-regio      { eszkoz, nev?, revizio?, peldanyok?: {1: [10,20]}, egyezik?: 'SW2' }
 *                                                        – az MST-régió beállítása / azonos a másik switch régiójával
 *   stp-hibaport   { eszkoz, port | portok: [..], hibas?: true|false, volt?: true } – a port (vagy valamelyik felsorolt) letiltva a BPDU Guard miatt (volt: elég, ha egyszer letiltotta)
 *   stp-prioritas  { eszkoz, ertek, vlan? | mst? }       – a híd (alap) prioritása
 *   stp-koltseg    { eszkoz, port, ertek, vlan? | mst? } – a port útköltsége
 */

import { portKeres } from '../modell/switch.js';
import {
  stpPel, stpPeldanyok, stpGyoker, stpPortAdat, edgeBeallitva, bpduguardBe, bpdufilterBe, mstRegio, mstTerkep, mstRegioAzon, portKoltseg,
  sajatBid, vlanSzoveg,
} from '../mag/stp.js';

const rovid = (nev) => nev.replace(/^FastEthernet/, 'Fa').replace(/^GigabitEthernet/, 'Gi');
const SZEREP = { gyoker: 'root', kijelolt: 'designated', alternativ: 'alternate', tartalek: 'backup', letiltva: 'disabled' };
const ALLAPOT = { fwd: 'forwarding', lrn: 'learning', lis: 'listening', blk: 'blocking' };

function port(sw, nev) {
  return sw.portok.find((p) => p.nev === nev || p.rovid === nev) || portKeres(sw, nev);
}

/** A cél példányának kulcsa: vlan → v10, mst → m1, különben a mód főpéldánya. */
function kulcs(sw, c) {
  if (c.vlan !== undefined) return `v${c.vlan}`;
  if (c.mst !== undefined) return `m${c.mst}`;
  switch (sw.stp.mod) {
    case 'pvst': case 'rapid-pvst': return 'v1';
    case 'mst': case 'mstp': return 'm0';
    default: return 'c0';
  }
}

const peldanyNev = (k) => (k[0] === 'v' ? `VLAN ${k.slice(1)}` : k === 'm0' ? 'a CIST/IST (0. példány)' : k[0] === 'm' ? `az MST${k.slice(1)} példány` : 'a feszítőfa');

/** Fut-e egyáltalán az STP az eszközön, és melyik példány érdekel; különben hibaüzenet. */
function peldany(sw, c) {
  if (!sw.stp || !sw.stp.aktiv) return { hiba: `${sw.hostname}: az STP nem fut ebben a feladatban.` };
  if (sw.stp.mod === 'none') return { hiba: `${sw.hostname}: a protokoll ki van kapcsolva (protocol-mode=none), nincs feszítőfa – a kábelhurok hurkot okoz.` };
  const k = kulcs(sw, c);
  const pel = stpPel(sw, k);
  if (!pel) return { hiba: `${sw.hostname}: nincs ilyen STP-példány (${peldanyNev(k)}) – ellenőrizd a módot és a VLAN–példány leképezést.` };
  return { pel, k };
}

/** Konvergált-e a példány (egy port sincs átmeneti állapotban). */
function atmenetiPort(pel) {
  for (const pp of pel.portok.values()) if (pp.allapot === 'lis' || pp.allapot === 'lrn') return pp.nev;
  return null;
}

const MOD_SZOVEG = {
  pvst: 'pvst (PVST+)', 'rapid-pvst': 'rapid-pvst (Rapid PVST+)', mst: 'mst (MST)', none: 'none (nincs STP)', stp: 'stp', rstp: 'rstp', mstp: 'mstp',
};

export const STP_CELOK = {
  'stp-mod'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const szoveg = sw.gyarto === 'juniper' ? { ...MOD_SZOVEG, 'rapid-pvst': 'vstp (VSTP)', mst: 'mstp (MSTP)' } : MOD_SZOVEG;
    if (sw.stp.mod !== c.mod) return { ok: false, megjegyzes: `${c.eszkoz}: a protokoll most ${szoveg[sw.stp.mod] || sw.stp.mod} (${szoveg[c.mod] || c.mod} kellene).` };
    return { ok: true, megjegyzes: `${c.eszkoz}: ${szoveg[c.mod] || c.mod}` };
  },

  'stp-gyoker'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const r = peldany(sw, c);
    if (r.hiba) return { ok: false, megjegyzes: r.hiba };
    const atm = atmenetiPort(r.pel);
    if (atm) return { ok: false, megjegyzes: `A fa még épül (a(z) ${rovid(atm)} port átmeneti állapotban van): várj, amíg a portok blokkolnak vagy továbbítanak, aztán ellenőrizz újra.` };
    const gy = r.pel.gyoker && r.pel.gyoker.root;
    if (!stpGyoker(sw, r.pel)) {
      const ki = f.halozat.eszkozok.find((e) => e.tipus === 'switch' && e.stp && e.stp.aktiv && stpPel(e, r.k) && stpGyoker(e, stpPel(e, r.k)));
      const sajat = sajatBid(sw, r.pel);
      return {
        ok: false,
        megjegyzes: `${c.eszkoz} nem a gyökérhíd ${peldanyNev(r.k)}ban: a gyökér most ${ki ? ki.hostname : gy ? `a ${gy.mac} című híd` : 'ismeretlen'} `
          + `(a mi azonosítónk: prioritás ${sajat.prio}, MAC ${sajat.mac}). A kisebb azonosító nyer.`,
      };
    }
    // A többi switch is egyetért-e?
    const nemEgyet = f.halozat.eszkozok.filter((e) => e !== sw && e.tipus === 'switch' && e.stp && e.stp.aktiv && stpPel(e, r.k)
      && stpPel(e, r.k).gyoker && stpPel(e, r.k).gyoker.root.mac !== gy.mac);
    if (nemEgyet.length) return { ok: false, megjegyzes: `${c.eszkoz} gyökérnek tartja magát, de ${nemEgyet.map((e) => e.hostname).join(', ')} még mást lát gyökérnek (a fa nem áll össze: nézd a kábelezést, a trunkokat, a régiót).` };
    return { ok: true, megjegyzes: `${c.eszkoz} a gyökérhíd (${peldanyNev(r.k)}), azonosító: ${gy.prio} / ${gy.mac}` };
  },

  'stp-szerep'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const r = peldany(sw, c);
    if (r.hiba) return { ok: false, megjegyzes: r.hiba };
    const p = port(sw, c.port);
    const adat = stpPortAdat(sw, r.k, p.nev);
    if (!adat) return { ok: false, megjegyzes: `${c.eszkoz} ${rovid(p.nev)}: a port nem vesz részt ebben a feszítőfában (nem trunk / nem bridge-port / nincs link).` };
    if (c.inkonzisztens) {
      const be = c.inkonzisztens === 'root' ? adat.rootInk : adat.loopInk;
      if (!be) return { ok: false, megjegyzes: `${c.eszkoz} ${rovid(p.nev)}: nincs ${c.inkonzisztens === 'root' ? 'Root' : 'Loop'} Inconsistent állapotban (a védelem nem lépett működésbe).` };
      return { ok: true, megjegyzes: `${c.eszkoz} ${rovid(p.nev)}: ${c.inkonzisztens === 'root' ? 'Root' : 'Loop'} Inconsistent – a védelem blokkolja a portot.` };
    }
    const atm = atmenetiPort(r.pel);
    if (atm) return { ok: false, megjegyzes: `A fa még épül (a(z) ${rovid(atm)} port átmeneti állapotban van): várj, aztán ellenőrizz újra.` };
    const hibak = [];
    if (c.szerep && adat.szerep !== c.szerep) hibak.push(`a szerepe most ${SZEREP[adat.szerep]} (${SZEREP[c.szerep]} kellene)`);
    if (c.allapot && adat.allapot !== c.allapot) hibak.push(`az állapota most ${ALLAPOT[adat.allapot]} (${ALLAPOT[c.allapot]} kellene)`);
    if (hibak.length) return { ok: false, megjegyzes: `${c.eszkoz} ${rovid(p.nev)}: ${hibak.join('; ')}.` };
    return { ok: true, megjegyzes: `${c.eszkoz} ${rovid(p.nev)}: ${SZEREP[adat.szerep]}, ${ALLAPOT[adat.allapot]}` };
  },

  'stp-edge'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const p = port(sw, c.port);
    const cfg = sw.stp.portok[p.nev] || {};
    if (sw.gyarto === 'mikrotik') {
      if (cfg.edge !== 'igen') return { ok: false, megjegyzes: `${c.eszkoz} ${p.nev}: az edge most ${cfg.edge === 'nem' ? 'no' : 'auto'} (yes kellene).` };
      return { ok: true, megjegyzes: `${c.eszkoz} ${p.nev}: edge=yes` };
    }
    if (p.mod === 'trunk') return { ok: false, megjegyzes: `${c.eszkoz} ${rovid(p.nev)}: trunk porton a PortFast nem hat (access port kell).` };
    if (sw.gyarto === 'juniper') {
      return edgeBeallitva(sw, p)
        ? { ok: true, megjegyzes: `${c.eszkoz} ${p.nev}: edge` }
        : { ok: false, megjegyzes: `${c.eszkoz} ${p.nev}: a port nincs edge-nek beállítva (set protocols rstp interface ${p.nev} edge).` };
    }
    if (!edgeBeallitva(sw, p)) return { ok: false, megjegyzes: `${c.eszkoz} ${rovid(p.nev)}: nincs PortFast (spanning-tree portfast, vagy globálisan portfast default).` };
    return { ok: true, megjegyzes: `${c.eszkoz} ${rovid(p.nev)}: PortFast be` };
  },

  'stp-guard'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const st = sw.stp;
    if (sw.gyarto === 'juniper' && c.vedelem === 'errdisable-recovery') {
      return st.errdisable.bpduguard
        ? { ok: true, megjegyzes: `${c.eszkoz}: bpdu-block disable-timeout ${st.errdisable.idokoz}` }
        : { ok: false, megjegyzes: `${c.eszkoz}: a letiltott port nem kapcsol vissza magától (set protocols layer2-control bpdu-block disable-timeout …).` };
    }
    const glob = {
      'portfast-default': [st.portfastAlap, 'spanning-tree portfast default'],
      'bpduguard-default': [st.bpduguardAlap, 'spanning-tree portfast bpduguard default'],
      'bpdufilter-default': [st.bpdufilterAlap, 'spanning-tree portfast bpdufilter default'],
      'errdisable-recovery': [st.errdisable.bpduguard, 'errdisable recovery cause bpduguard'],
    };
    if (glob[c.vedelem]) {
      const [be, parancs] = glob[c.vedelem];
      return be ? { ok: true, megjegyzes: `${c.eszkoz}: ${parancs}` } : { ok: false, megjegyzes: `${c.eszkoz}: hiányzik a globális beállítás (${parancs}).` };
    }
    const p = port(sw, c.port);
    const cfg = st.portok[p.nev] || {};
    if (sw.gyarto === 'juniper' && c.vedelem === 'bpduguard' && !bpduguardBe(sw, p)) {
      return { ok: false, megjegyzes: `${c.eszkoz} ${p.nev}: nincs BPDU-védelem (set protocols rstp bpdu-block-on-edge, és a port legyen edge).` };
    }
    const be = {
      bpduguard: () => bpduguardBe(sw, p),
      bpdufilter: () => bpdufilterBe(sw, p),
      rootguard: () => !!cfg.rootguard,
      loopguard: () => !!cfg.loopguard,
    }[c.vedelem];
    if (!be) throw new Error(`Ismeretlen STP-védelem: ${c.vedelem}`);
    const nev = sw.gyarto === 'mikrotik' ? p.nev : rovid(p.nev);
    if (!be()) {
      const mit = sw.gyarto === 'juniper'
        ? { bpdufilter: 'protocols rstp interface … disable', rootguard: 'protocols rstp interface … no-root-port', loopguard: 'protocols rstp interface … bpdu-timeout-action block' }[c.vedelem]
        : sw.gyarto === 'mikrotik' ? 'bpdu-guard=yes' : { bpduguard: 'spanning-tree bpduguard enable', bpdufilter: 'spanning-tree bpdufilter enable', rootguard: 'spanning-tree guard root', loopguard: 'spanning-tree guard loop' }[c.vedelem];
      return { ok: false, megjegyzes: `${c.eszkoz} ${nev}: nincs bekapcsolva a(z) ${c.vedelem} (${mit}).` };
    }
    return { ok: true, megjegyzes: `${c.eszkoz} ${nev}: ${c.vedelem} be` };
  },

  'stp-regio'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const r = mstRegio(sw);
    const t = mstTerkep(sw);
    const hibak = [];
    if (c.nev !== undefined && r.nev !== c.nev) hibak.push(`a régió neve most „${r.nev}” („${c.nev}” kellene)`);
    if (c.revizio !== undefined && r.revizio !== c.revizio) hibak.push(`a revízió most ${r.revizio} (${c.revizio} kellene)`);
    for (const [id, lista] of Object.entries(c.peldanyok || {})) {
      const van = [...t].filter(([, i]) => i === Number(id)).map(([v]) => v).sort((a, b) => a - b);
      const kell = [...lista].sort((a, b) => a - b);
      if (van.join(',') !== kell.join(',')) hibak.push(`a(z) ${id}. példányban most: ${vlanSzoveg(van) || 'nincs VLAN'} (${vlanSzoveg(kell)} kellene)`);
    }
    if (c.egyezik) {
      const masik = f.eszkoz(c.egyezik);
      if (mstRegioAzon(sw) !== mstRegioAzon(masik)) {
        const m = mstRegio(masik);
        hibak.push(`nem azonos a régió ${c.egyezik}-ével (név: ${r.nev || '–'} / ${m.nev || '–'}, revízió: ${r.revizio} / ${m.revizio}, a VLAN–példány leképezés ujjlenyomata is számít)`);
      }
    }
    if (hibak.length) return { ok: false, megjegyzes: `${c.eszkoz}: ${hibak.join('; ')}.` };
    return { ok: true, megjegyzes: `${c.eszkoz}: régió „${r.nev}”, revízió ${r.revizio}${c.egyezik ? `, azonos ${c.egyezik}-ével` : ''}` };
  },

  'stp-hibaport'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const nevek = c.portok || [c.port];
    const portok = nevek.map((n) => port(sw, n));
    const mt = sw.gyarto === 'mikrotik';
    const allapot = (p) => {
      if (mt) {
        const hp = sw.hidPortok.find((x) => x.interfesz === p.nev);
        return { most: !!hp && !!hp.stpLetiltva, volt: !!hp && !!hp.stpVolt };
      }
      return { most: !!p.errdisabled, volt: !!p.errdisVolt };
    };
    const kiir = (p) => (mt ? p.nev : rovid(p.nev));
    const lista = portok.map(kiir).join(' / ');
    const vart = c.hibas !== false;
    if (!vart) {
      const rossz = portok.filter((p) => allapot(p).most);
      return rossz.length
        ? { ok: false, megjegyzes: `${c.eszkoz} ${kiir(rossz[0])}: le van tiltva a BPDU Guard miatt${mt ? ' (disabled=no)' : sw.gyarto === 'juniper' ? ' (clear error bpdu interface …)' : ' (shutdown, majd no shutdown; vagy errdisable recovery)'}.` }
        : { ok: true, megjegyzes: `${c.eszkoz} ${lista}: működik, nincs letiltva` };
    }
    // „volt”: elég, ha a BPDU Guard legalább egyszer működésbe lépett (az errdisable recovery visszakapcsolhatta a portot)
    const volt = portok.some((p) => (c.volt ? allapot(p).volt || allapot(p).most : allapot(p).most));
    if (volt) return { ok: true, megjegyzes: `${c.eszkoz} ${lista}: a BPDU Guard letiltotta a portot (err-disabled)` };
    return { ok: false, megjegyzes: `${c.eszkoz} ${lista}: nincs letiltva – a BPDU Guard nem lépett működésbe (nincs bekapcsolva, vagy nem érkezett BPDU a portra).` };
  },

  'stp-prioritas'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    let van;
    if (sw.gyarto === 'mikrotik') {
      const m = c.mst ? sw.stp.mstiK.find((x) => x.id === c.mst) : null;
      van = m && m.prio !== undefined ? m.prio : sw.stp.prio;
    } else if (sw.gyarto === 'juniper' && c.vlan === undefined && c.mst === undefined) van = sw.stp.mstPrio[0] !== undefined ? sw.stp.mstPrio[0] : 32768;
    else if (c.mst !== undefined) van = sw.stp.mstPrio[c.mst] !== undefined ? sw.stp.mstPrio[c.mst] : 32768;
    else {
      const v = c.vlan === undefined ? 1 : c.vlan;
      van = sw.stp.vlanPrio[v] !== undefined ? sw.stp.vlanPrio[v] : 32768;
    }
    if (van !== c.ertek) return { ok: false, megjegyzes: `${c.eszkoz}: a prioritás most ${van} (${c.ertek} kellene).` };
    return { ok: true, megjegyzes: `${c.eszkoz}: prioritás ${van}` };
  },

  'stp-koltseg'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const r = peldany(sw, c);
    if (r.hiba) return { ok: false, megjegyzes: r.hiba };
    const p = port(sw, c.port);
    const pp = r.pel.portok.get(p.nev);
    if (!pp) return { ok: false, megjegyzes: `${c.eszkoz} ${rovid(p.nev)}: a port nem vesz részt ebben a feszítőfában.` };
    const van = portKoltseg(sw, p, r.pel, pp);
    if (van !== c.ertek) return { ok: false, megjegyzes: `${c.eszkoz} ${rovid(p.nev)}: az útköltség most ${van} (${c.ertek} kellene).` };
    return { ok: true, megjegyzes: `${c.eszkoz} ${rovid(p.nev)}: útköltség ${van}` };
  },
};

export { stpPeldanyok };
