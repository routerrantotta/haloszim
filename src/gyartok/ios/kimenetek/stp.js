/**
 * Az STP show-parancsainak kimenetei (IOS 15.x jellegű forma) és a running-config STP-sorai.
 * A forma forrásai és az „ellenőrizendő” sorok: docs/forrasok.md, „STP (v0.14)”.
 */

import { macPontos } from '../../../mag/ethernet.js';
import { uzemmod } from '../../../mag/kapcsolas.js';
import {
  stpPeldanyok, stpPel, sajatBid, portKoltseg, stpPortTipus, stpGyoker, mstRegio, mstTerkep, mstDigest, vlanSzoveg, csalad,
} from '../../../mag/stp.js';

/** MST-ben a régió határán lévő port jelzése (a szomszéd más régióban van, vagy nem MST-t beszél). */
const hatarJel = (sw, pp) => (pp.hatar && csalad(sw.stp.mod) === 'mst' ? ' Bound(RSTP)' : '');

const SZEREP = { gyoker: 'Root', kijelolt: 'Desg', alternativ: 'Altn', tartalek: 'Back', letiltva: 'Dis' };
const ALLAPOT = { fwd: 'FWD', lrn: 'LRN', lis: 'LIS', blk: 'BLK' };

/** A protokoll neve a „Spanning tree enabled protocol” sorban. */
const PROTOKOLL = { pvst: 'ieee', 'rapid-pvst': 'rstp', mst: 'mstp' };

/** A BID kiírása: „32769 0019.e84a.7c00” alakhoz. */
const cim = (bid) => macPontos(bid.mac);

/** Ha a portot az STP-példány használja (a VLAN-t viszi): VLAN-példánynál access VLAN vagy trunk; MST/CST-nél minden működő port. */
function portKozte(sw, pel, p, pp) {
  if (pp.szerep === 'letiltva') return false;
  if (pel.tip === 'vlan') return uzemmod(sw, p) === 'trunk' || p.accessVlan === pel.id;
  if (pel.tip === 'mst' && pel.id > 0) {
    const t = mstTerkep(sw);
    return uzemmod(sw, p) === 'trunk' || t.get(p.accessVlan) === pel.id;
  }
  return true;
}

function allapotSzoveg(pp) {
  if (pp.rootInk || pp.loopInk) return 'BKN*';
  return ALLAPOT[pp.allapot];
}

/** A portok táblázata egy példányban. */
function portTabla(sw, pel, szel = 19) {
  const s = [`${'Interface'.padEnd(szel)} Role Sts Cost      Prio.Nbr Type`, `${'-'.repeat(szel)} ---- --- --------- -------- --------------------------------`];
  const sorok = [];
  for (const [nev, pp] of pel.portok) {
    const p = sw.portok.find((x) => x.nev === nev);
    if (!portKozte(sw, pel, p, pp)) continue;
    const prio = Math.floor(pp.azon / 256);
    const szam = pp.azon % 256;
    sorok.push({ szam, sor: `${p.rovid.padEnd(szel)} ${SZEREP[pp.szerep].padEnd(4)} ${allapotSzoveg(pp).padEnd(3)} ${String(portKoltseg(sw, p, pel, pp)).padEnd(9)} ${`${prio}.${szam}`.padEnd(8)} ${stpPortTipus(sw, p)}${hatarJel(sw, pp)}` });
  }
  sorok.sort((a, b) => a.szam - b.szam);
  for (const x of sorok) s.push(x.sor);
  return s;
}

function vlanNev(id) {
  return `VLAN${String(id).padStart(4, '0')}`;
}

/** A VLAN-példány blokkja (show spanning-tree [vlan N]). */
function vlanBlokk(sw, pel) {
  const s = [vlanNev(pel.id), `  Spanning tree enabled protocol ${PROTOKOLL[sw.stp.mod]}`];
  const sajat = sajatBid(sw, pel);
  const gy = pel.gyoker;
  const gyoker = stpGyoker(sw, pel);
  s.push(`  Root ID    Priority    ${gy.root.prio}`, `             Address     ${cim(gy.root)}`);
  if (gyoker) s.push('             This bridge is the root');
  else {
    s.push(`             Cost        ${gy.cost}`);
    const p = sw.portok.find((x) => x.nev === pel.gyokerPort);
    const pp = pel.portok.get(pel.gyokerPort);
    s.push(`             Port        ${pp.azon % 256} (${p.nev})`);
  }
  s.push('             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', '');
  s.push(`  Bridge ID  Priority    ${sajat.prio}  (priority ${sajat.prio - pel.id} sys-id-ext ${pel.id})`,
    `             Address     ${cim(sajat)}`, '             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec',
    '             Aging Time  300 sec', '');
  s.push(...portTabla(sw, pel), '');
  return s;
}

/** MST-példány blokkja (show spanning-tree mst N / show spanning-tree ebben a módban). */
function mstBlokk(sw, pel) {
  const t = mstTerkep(sw);
  const vlanok = [];
  for (let v = 1; v <= 4094; v++) if ((t.get(v) || 0) === pel.id) vlanok.push(v);
  const sajat = sajatBid(sw, pel);
  const gy = pel.gyoker;
  const s = [`##### MST${pel.id}    vlans mapped:   ${vlanSzoveg(vlanok)}`];
  s.push(`Bridge        address ${cim(sajat)}  priority      ${sajat.prio} (${sajat.prio - pel.id} sysid ${pel.id})`);
  if (stpGyoker(sw, pel)) s.push(`Root          this switch for ${pel.id === 0 ? 'the CIST' : `MST${pel.id}`}`);
  else {
    const p = sw.portok.find((x) => x.nev === pel.gyokerPort);
    s.push(`Root          address ${cim(gy.root)}  priority      ${gy.root.prio} (${gy.root.prio - pel.id} sysid ${pel.id})`);
    s.push(`              port   ${p.rovid.padEnd(15)} path cost     ${gy.cost}`);
  }
  s.push('Operational   hello time 2 , forward delay 15, max age 20, txholdcount 6 ',
    'Configured    hello time 2 , forward delay 15, max age 20, max hops    20', '');
  s.push(...portTabla(sw, pel, 16), '');
  return s;
}

function nincsFut(sw) {
  if (!sw.stp.aktiv) return ['[Szimulátor] Ebben a feladatban az STP nincs szimulálva: a portok mindig továbbítanak.'];
  return null;
}

/** show spanning-tree [vlan N | active | interface X] */
export function showSpanningTree(sw, szuro = {}) {
  const hiba = nincsFut(sw);
  if (hiba) return hiba;
  let pelok = stpPeldanyok(sw);
  if (csalad(sw.stp.mod) === 'nincs') return ['No spanning tree instance exists.'];
  if (szuro.vlan !== undefined) {
    pelok = pelok.filter((x) => (x.tip === 'vlan' ? x.id === szuro.vlan : false));
    if (!pelok.length) return [`No spanning tree instance exists for VLAN${String(szuro.vlan).padStart(4, '0')}.`];
  }
  const s = [''];
  for (const pel of pelok) {
    if (pel.tip === 'mst') s.push(...mstBlokk(sw, pel));
    else if (pel.tip === 'vlan') s.push(...vlanBlokk(sw, pel));
  }
  return s;
}

/** show spanning-tree summary */
export function showSpanningTreeSummary(sw) {
  const hiba = nincsFut(sw);
  if (hiba) return hiba;
  const pelok = stpPeldanyok(sw);
  const gyokerek = pelok.filter((x) => stpGyoker(sw, x)).map((x) => (x.tip === 'vlan' ? vlanNev(x.id) : `MST${x.id}`));
  const s = [`Switch is in ${sw.stp.mod} mode`];
  s.push(`Root bridge for: ${gyokerek.length ? gyokerek.join(', ') : 'none'}`);
  s.push('EtherChannel misconfig guard is enabled', 'Extended system ID           is enabled');
  s.push(`Portfast Default             is ${sw.stp.portfastAlap ? 'enabled' : 'disabled'}`);
  s.push(`PortFast BPDU Guard Default  is ${sw.stp.bpduguardAlap ? 'enabled' : 'disabled'}`);
  s.push(`Portfast BPDU Filter Default is ${sw.stp.bpdufilterAlap ? 'enabled' : 'disabled'}`);
  s.push('Loopguard Default            is disabled', 'UplinkFast                   is disabled', 'BackboneFast                 is disabled');
  s.push(`Configured Pathcost method used is ${(sw.stp.koltsegMod || (sw.stp.mod === 'mst' ? 'hosszu' : 'rovid')) === 'hosszu' ? 'long' : 'short'}`, '');
  s.push('Name                   Blocking Listening Learning Forwarding STP Active', '---------------------- -------- --------- -------- ---------- ----------');
  let o = [0, 0, 0, 0, 0];
  for (const pel of pelok) {
    const m = [0, 0, 0, 0, 0];
    for (const [nev, pp] of pel.portok) {
      const p = sw.portok.find((x) => x.nev === nev);
      if (!portKozte(sw, pel, p, pp)) continue;
      m[pp.allapot === 'blk' ? 0 : pp.allapot === 'lis' ? 1 : pp.allapot === 'lrn' ? 2 : 3]++;
      m[4]++;
    }
    o = o.map((x, i) => x + m[i]);
    s.push(`${(pel.tip === 'vlan' ? vlanNev(pel.id) : `MST${pel.id}`).padEnd(22)} ${String(m[0]).padStart(8)} ${String(m[1]).padStart(9)} ${String(m[2]).padStart(8)} ${String(m[3]).padStart(10)} ${String(m[4]).padStart(10)}`);
  }
  s.push('---------------------- -------- --------- -------- ---------- ----------');
  s.push(`${`${pelok.length} ${sw.stp.mod === 'mst' ? 'msts' : 'vlans'}`.padEnd(22)} ${String(o[0]).padStart(8)} ${String(o[1]).padStart(9)} ${String(o[2]).padStart(8)} ${String(o[3]).padStart(10)} ${String(o[4]).padStart(10)}`);
  return s;
}

/** show spanning-tree root */
export function showSpanningTreeRoot(sw) {
  const hiba = nincsFut(sw);
  if (hiba) return hiba;
  const s = ['                                        Root    Hello Max Fwd',
    'Vlan                   Root ID          Cost    Time  Age Dly  Root Port',
    '---------------- -------------------- --------- ----- --- ---  ------------------------'];
  for (const pel of stpPeldanyok(sw)) {
    const p = pel.gyokerPort && sw.portok.find((x) => x.nev === pel.gyokerPort);
    const nev = pel.tip === 'vlan' ? vlanNev(pel.id) : `MST${pel.id}`;
    s.push(`${nev.padEnd(16)} ${`${pel.gyoker.root.prio} ${cim(pel.gyoker.root)}`.padEnd(20)} ${String(pel.gyoker.cost).padStart(9)}    2   20  15  ${p ? p.rovid : ''}`);
  }
  return s;
}

/** show spanning-tree interface <port> */
export function showSpanningTreeInterface(sw, portNev) {
  const hiba = nincsFut(sw);
  if (hiba) return hiba;
  const p = sw.portok.find((x) => x.nev === portNev);
  const s = ['', 'Vlan             Role Sts Cost      Prio.Nbr Type', '---------------- ---- --- --------- -------- --------------------------------'];
  for (const pel of stpPeldanyok(sw)) {
    const pp = pel.portok.get(portNev);
    if (!pp || !portKozte(sw, pel, p, pp)) continue;
    s.push(`${(pel.tip === 'vlan' ? vlanNev(pel.id) : `MST${pel.id}`).padEnd(16)} ${SZEREP[pp.szerep].padEnd(4)} ${allapotSzoveg(pp).padEnd(3)} ${String(portKoltseg(sw, p, pel, pp)).padEnd(9)} ${`${Math.floor(pp.azon / 256)}.${pp.azon % 256}`.padEnd(8)} ${stpPortTipus(sw, p)}${hatarJel(sw, pp)}`);
  }
  return s;
}

/** show spanning-tree blockedports */
export function showSpanningTreeBlocked(sw) {
  const hiba = nincsFut(sw);
  if (hiba) return hiba;
  const s = ['Name                 Blocked Interfaces List', '-------------------- ------------------------------------'];
  let db = 0;
  for (const pel of stpPeldanyok(sw)) {
    const lista = [];
    for (const [nev, pp] of pel.portok) {
      const p = sw.portok.find((x) => x.nev === nev);
      if (pp.allapot === 'blk' && portKozte(sw, pel, p, pp)) lista.push(p.rovid);
    }
    if (lista.length) {
      s.push(`${(pel.tip === 'vlan' ? vlanNev(pel.id) : `MST${pel.id}`).padEnd(20)} ${lista.join(', ')}`);
      db += lista.length;
    }
  }
  s.push('', `Number of blocked ports (segments) in the system : ${db}`);
  return s;
}

/** show spanning-tree inconsistentports */
export function showSpanningTreeInconsistent(sw) {
  const hiba = nincsFut(sw);
  if (hiba) return hiba;
  const s = ['Name                 Interface              Inconsistency', '-------------------- ---------------------- ------------------'];
  let db = 0;
  for (const pel of stpPeldanyok(sw)) {
    for (const [nev, pp] of pel.portok) {
      if (!pp.rootInk && !pp.loopInk) continue;
      s.push(`${(pel.tip === 'vlan' ? vlanNev(pel.id) : `MST${pel.id}`).padEnd(20)} ${nev.padEnd(22)} ${pp.rootInk ? 'Root Inconsistent' : 'Loop Inconsistent'}`);
      db++;
    }
  }
  s.push('', `Number of inconsistent ports (segments) in the system : ${db}`);
  return s;
}

/** show spanning-tree mst [N] */
export function showSpanningTreeMst(sw, id) {
  const hiba = nincsFut(sw);
  if (hiba) return hiba;
  if (sw.stp.mod !== 'mst') return ['Spanning tree is not in mst mode'];
  const s = [''];
  for (const pel of stpPeldanyok(sw)) if (id === undefined || pel.id === id) s.push(...mstBlokk(sw, pel));
  return s;
}

/** show spanning-tree mst configuration [digest] */
export function showMstKonfiguracio(sw, digest) {
  const r = mstRegio(sw);
  const t = mstTerkep(sw);
  const idk = new Set(t.values());
  const s = [`Name      [${r.nev}]`, `Revision  ${String(r.revizio).padEnd(5)} Instances configured ${idk.size + 1}`];
  if (digest) {
    s.push(`Digest                    0x${mstDigest(t)}`, 'Pre-std Digest            0x' + mstDigest(t));
    return s;
  }
  s.push('', 'Instance  Vlans mapped', '--------  ---------------------------------------------------------------------');
  const rest = [];
  for (let v = 1; v <= 4094; v++) if (!t.has(v)) rest.push(v);
  s.push(`${'0'.padEnd(9)} ${vlanSzoveg(rest)}`);
  for (const id of [...idk].sort((a, b) => a - b)) s.push(`${String(id).padEnd(9)} ${vlanSzoveg([...t].filter(([, i]) => i === id).map(([v]) => v))}`);
  s.push('-------------------------------------------------------------------------------');
  return s;
}

/** show errdisable recovery */
export function showErrdisableRecovery(sw) {
  const s = ['ErrDisable Reason            Timer Status', '-----------------            --------------',
    `bpduguard                    ${sw.stp.errdisable.bpduguard ? 'Enabled' : 'Disabled'}`,
    `psecure-violation            ${sw.psRecovery ? 'Enabled' : 'Disabled'}`, '',
    `Timer interval: ${sw.stp.errdisable.idokoz} seconds`, ''];
  const lista = sw.portok.filter((p) => (p.errdisabled === 'bpduguard' && sw.stp.errdisable.bpduguard) || (p.errdisabled === 'psecure-violation' && sw.psRecovery));
  if (lista.length) {
    s.push('Interfaces that will be enabled at the next timeout:', '', 'Interface       Errdisable reason       Time left(sec)', '---------       -----------------       --------------');
    const most = sw.halozat ? sw.halozat.ora.ido : 0;
    for (const p of lista) s.push(`${p.rovid.padEnd(15)} ${p.errdisabled.padEnd(23)} ${Math.max(0, Math.round(sw.stp.errdisable.idokoz - (most - p.errdisIdo) / 1000))}`);
  }
  return s;
}

// ---------------------------------------------------------------------------
// running-config
// ---------------------------------------------------------------------------

/** A globális STP-sorok a running-configban (a „spanning-tree mode” helyén). */
export function stpGlobalisSorok(sw) {
  const st = sw.stp;
  const s = [];
  if (st.errdisable.bpduguard) s.push('errdisable recovery cause bpduguard');
  if (sw.psRecovery) s.push('errdisable recovery cause psecure-violation');
  if (st.errdisable.idokoz !== 300) s.push(`errdisable recovery interval ${st.errdisable.idokoz}`);
  s.push(`spanning-tree mode ${st.mod}`);
  if (st.portfastAlap) s.push('spanning-tree portfast default');
  if (st.bpduguardAlap) s.push('spanning-tree portfast bpduguard default');
  if (st.bpdufilterAlap) s.push('spanning-tree portfast bpdufilter default');
  if (st.koltsegMod) s.push(`spanning-tree pathcost method ${st.koltsegMod === 'hosszu' ? 'long' : 'short'}`);
  s.push('spanning-tree extend system-id');
  // VLAN-ok csoportosítva prioritás szerint
  const csoport = new Map();
  for (const [v, pr] of Object.entries(st.vlanPrio)) {
    if (!csoport.has(pr)) csoport.set(pr, []);
    csoport.get(pr).push(Number(v));
  }
  for (const [pr, lista] of csoport) s.push(`spanning-tree vlan ${vlanSzoveg(lista)} priority ${pr}`);
  for (const [id, pr] of Object.entries(st.mstPrio)) s.push(`spanning-tree mst ${id} priority ${pr}`);
  return s;
}

/** Az MST-konfigurációs blokk (spanning-tree mst configuration …), ha van mit kiírni. */
export function stpMstBlokk(sw) {
  const m = sw.stp.mst;
  const van = m.nev || m.revizio || Object.keys(m.peldanyok).length;
  if (!van && sw.stp.mod !== 'mst') return [];
  const s = ['spanning-tree mst configuration'];
  if (m.nev) s.push(` name ${m.nev}`);
  if (m.revizio) s.push(` revision ${m.revizio}`);
  for (const [id, lista] of Object.entries(m.peldanyok)) if (lista.length) s.push(` instance ${id} vlan ${vlanSzoveg(lista)}`);
  s.push('!');
  return s;
}

/** Egy interfész STP-sorai a running-configban. */
export function stpPortSorok(sw, p) {
  const c = sw.stp.portok[p.nev];
  if (!c) return [];
  const s = [];
  if (c.portfast === true) s.push(' spanning-tree portfast');
  else if (c.portfast === false) s.push(' spanning-tree portfast disable');
  if (c.bpduguard !== undefined) s.push(` spanning-tree bpduguard ${c.bpduguard ? 'enable' : 'disable'}`);
  if (c.bpdufilter !== undefined) s.push(` spanning-tree bpdufilter ${c.bpdufilter ? 'enable' : 'disable'}`);
  if (c.rootguard) s.push(' spanning-tree guard root');
  if (c.loopguard) s.push(' spanning-tree guard loop');
  if (c.koltseg !== undefined) s.push(` spanning-tree cost ${c.koltseg}`);
  if (c.portPrio !== undefined) s.push(` spanning-tree port-priority ${c.portPrio}`);
  if (c.linkTipus === 'p2p') s.push(' spanning-tree link-type point-to-point');
  if (c.linkTipus === 'osztott') s.push(' spanning-tree link-type shared');
  for (const [v, k] of Object.entries(c.vlanKoltseg || {})) s.push(` spanning-tree vlan ${v} cost ${k}`);
  for (const [v, k] of Object.entries(c.mstKoltseg || {})) s.push(` spanning-tree mst ${v} cost ${k}`);
  return s;
}

export { stpPel };
