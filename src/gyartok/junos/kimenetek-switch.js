/**
 * Junos-szerű switch-kimenetek: feszítőfa, LACP, kapcsolóportok.
 * A formák emlékezetből készültek: docs/forrasok.md (ellenőrizendő).
 */
import { stpPeldanyok, stpGyoker, sajatBid, portKoltseg, stpPortTipus, mstDigest, mstTerkep, vlanSzoveg, stpKulcsVlanra, stpPel } from '../../mag/stp.js';
import { tagokKonfig, poKeres } from '../../mag/etherchannel.js';
import { linkParam } from '../../mag/linkparam.js';

const mac = (m) => m.toLowerCase().match(/../g).join(':');
const hid = (b) => `${b.prio}.${mac(b.mac)}`;
const SZEREP = { gyoker: 'ROOT', kijelolt: 'DESG', alternativ: 'ALT', tartalek: 'BKUP', letiltva: 'DIS' };
const ALLAPOT = { fwd: 'FWD', lrn: 'LRN', lis: 'BLK', blk: 'BLK' };

/** A futó feszítőfák: RSTP-nél egy, VSTP-nél VLAN-onként, MSTP-nél példányonként egy. */
function fak(sw) {
  return sw.stp.mod === 'none' ? [] : stpPeldanyok(sw);
}

const PROTOKOLL = { stp: 'STP', rstp: 'RSTP', 'rapid-pvst': 'RSTP (VSTP)', mst: 'MSTP' };
const cimke = (pel) => (pel.tip === 'vlan' ? `VLAN ${pel.id}` : pel.tip === 'mst' ? `MSTI ${pel.id}` : null);

const NEM_FUT = ['[Szimulátor] A feszítőfa nem fut ezen a switchen (ebben a feladatban nincs szimulálva, vagy ki van kapcsolva).'];

export function showSpanningBridge(sw) {
  const lista = fak(sw).filter((pel) => pel.gyoker);
  if (!lista.length) return NEM_FUT;
  const ki = [];
  for (const pel of lista) {
    const gyoker = stpGyoker(sw, pel);
    ki.push('', `STP bridge parameters${cimke(pel) ? ` for ${cimke(pel)}` : ''}`, 'Routing instance name               : GLOBAL', 'Context ID                          : 0',
      `Enabled protocol                    : ${PROTOKOLL[sw.stp.mod]}`, `  Root ID                           : ${hid(pel.gyoker.root)}`);
    if (!gyoker) ki.push(`  Root cost                         : ${pel.gyoker.cost}`, `  Root port                         : ${pel.gyokerPort}`);
    ki.push('  Hello time                        : 2 seconds', '  Maximum age                       : 20 seconds', '  Forward delay                     : 15 seconds',
      'Local parameters', `  Bridge ID                         : ${hid(sajatBid(sw, pel))}`);
  }
  return ki;
}

export function showSpanningInterface(sw) {
  const lista = fak(sw);
  if (!lista.length) return NEM_FUT;
  return lista.flatMap((pel) => faPortok(sw, pel));
}

export function showMstp(sw) {
  if (sw.stp.mod !== 'mst') return ['[Szimulátor] Nem fut MSTP (set protocols mstp …).'];
  const peldanyok = Object.entries(sw.stp.mst.peldanyok);
  return ['', 'MSTP configuration information', 'Context identifier         : 0',
    `Region name                : ${sw.stp.mst.nev}`, `Revision                   : ${sw.stp.mst.revizio}`,
    `Configuration digest       : 0x${mstDigest(mstTerkep(sw)).toLowerCase()}`, '',
    'MSTI     Member VLANs', ...peldanyok.map(([id, v]) => `${String(id).padStart(4)}     ${vlanSzoveg(v)}`)];
}

function faPortok(sw, pel) {
  const ki = ['', `Spanning tree interface parameters for instance ${pel.id}`, '',
    'Interface       Port ID    Designated      Designated            Port    State  Role',
    '                             port ID       bridge ID             Cost'];
  let n = 0;
  for (const p of sw.portok) {
    const pp = pel.portok.get(p.nev);
    if (p.errdisabled) {
      ki.push(`${p.nev.padEnd(16)}[Szimulátor] letiltva: BPDU érkezett (bpdu-block)`);
      continue;
    }
    if (!pp || !p.fent) continue;
    n++;
    const id = (a) => `${a >> 8}:${a & 255}`;
    const kulso = pp.szerep !== 'kijelolt' && pp.kapott ? pp.kapott.v : null;
    const tipus = (stpPortTipus(sw, p).includes('Edge') ? ' (edge)' : '') + (pp.rootInk ? ' (root-inconsistent: no-root-port)' : '') + (pp.loopInk ? ' (loop-inconsistent)' : '');
    ki.push(`${p.nev.padEnd(16)}${id(pp.azon).padEnd(11)}${id(kulso ? kulso.desPort : pp.azon).padEnd(14)}${hid(kulso ? kulso.des : sajatBid(sw, pel)).padEnd(24)}`
      + `${String(portKoltseg(sw, p, pel, pp)).padEnd(8)}${(ALLAPOT[pp.allapot] || 'BLK').padEnd(7)}${SZEREP[pp.szerep]}${tipus}`);
  }
  if (!n) ki.push('[Szimulátor] Nincs működő port a feszítőfában.');
  return ki;
}

export function showLacp(sw) {
  const kotegek = sw.portok.filter((p) => p.logikai && p.lacp);
  if (!kotegek.length) return ['[Szimulátor] Nincs LACP-s ae interfész (aggregated-ether-options lacp).'];
  const ki = [];
  for (const po of kotegek) {
    ki.push(`Aggregated interface: ${po.nev}`, '    LACP state:       Role   Exp   Def  Dist  Col  Syn  Aggr  Timeout  Activity');
    const tagok = tagokKonfig(sw, po);
    for (const p of tagok) {
      const be = p.ecAllapot === 'P';
      const i = be ? 'Yes' : 'No';
      const sor = (role, akt) => ki.push(`      ${p.nev.padEnd(12)}${role.padStart(7)}${'No'.padStart(6)}${(be ? 'No' : 'Yes').padStart(6)}${i.padStart(6)}${i.padStart(5)}${i.padStart(5)}${'Yes'.padStart(6)}${'Fast'.padStart(9)}${akt.padStart(10)}`);
      sor('Actor', po.lacp === 'active' ? 'Active' : 'Passive');
      // A partner tevékenysége a kábel túlsó végén lévő köteg beállítása.
      const k = sw.halozat && sw.halozat.kabelVege(sw, p);
      const tul = k && (k.a.port === p ? k.b : k.a);
      const tpo = tul && tul.port.csatorna && poKeres(tul.eszkoz, tul.port.csatorna.po);
      const passziv = !tpo || (tpo.lacp ? tpo.lacp === 'passive' : tul.port.csatorna.mod === 'passive');
      sor('Partner', passziv ? 'Passive' : 'Active');
    }
    ki.push('    LACP protocol:        Receive State  Transmit State          Mux State');
    for (const p of tagok) {
      const be = p.ecAllapot === 'P';
      ki.push(`      ${p.nev.padEnd(22)}${(be ? 'Current' : p.fent ? 'Defaulted' : 'Port disabled').padEnd(15)}${(be ? 'Fast periodic' : 'No periodic').padEnd(24)}${be ? 'Collecting distributing' : 'Detached'}`);
    }
    if (!tagok.length) ki.push('      [Szimulátor] A kötegnek nincs tagja (ether-options 802.3ad).');
  }
  return ki;
}

export function showEthernetInterfaces(sw) {
  const ki = ['', 'Logical          Vlan members       Tag    Tagging    STP state'];
  for (const p of sw.portok) {
    if (p.routed || !p.fent) continue;
    const vlanok = Object.keys(sw.vlanok).map(Number).filter((v) => (p.mod === 'trunk' ? !p.engedett || p.engedett.includes(v) : p.accessVlan === v));
    vlanok.forEach((v, i) => {
      // VSTP / MSTP: az állapot VLAN-onként más fából jöhet.
      const kulcs = sw.stp.mod === 'none' ? null : stpKulcsVlanra(sw, v);
      const pel = kulcs && stpPel(sw, kulcs);
      const pp = pel && pel.portok.get(p.nev);
      const allapot = pp && pp.allapot !== 'fwd' ? 'Discarding' : 'Forwarding';
      const cimkes = p.mod === 'trunk' && v !== p.nativVlan;
      ki.push(`${(i ? '' : `${p.nev}.0`).padEnd(17)}${sw.vlanok[v].nev.padEnd(19)}${String(v).padEnd(7)}${(cimkes ? 'tagged' : 'untagged').padEnd(11)}${allapot}`);
    });
  }
  return ki;
}

/** show interfaces <port>: link, sebesség, duplex, egyeztetés (rövidített forma). */
export function showInterfesz(sw, nev) {
  const p = sw.portok.find((x) => x.nev === nev);
  if (!p) return [`error: device ${nev} not found`];
  const ki = [`Physical interface: ${p.nev}, ${p.leallitva ? 'Administratively down' : 'Enabled'}, Physical link is ${p.fent ? 'Up' : 'Down'}`];
  const k = sw.halozat && sw.halozat.kabelVege(sw, p);
  if (!p.fent || !k) return ki;
  const tul = k.a.port === p ? k.b : k.a;
  const lp = linkParam(p, tul.port);
  const seb = lp.seb >= 1000 ? `${lp.seb / 1000}000mbps` : `${lp.seb}mbps`;
  ki.push(`  Link-level type: Ethernet, MTU: 1514, Link-mode: ${lp.a.duplex === 'full' ? 'Full' : 'Half'}-duplex, Speed: ${seb},`,
    `  Auto-negotiation: ${lp.a.auto ? 'Enabled' : 'Disabled'}`);
  return ki;
}

export function showKotesek(sw) {
  const k = (sw.snoop && sw.snoop.kotesek) || [];
  if (!k.length) return ['[Szimulátor] Még nincs DHCP-kötés.'];
  return ['IP address        MAC address         Vlan    State    Interface',
    ...k.map((x) => `${x.ip.padEnd(18)}${mac(x.mac).padEnd(20)}${String(x.vlan).padEnd(8)}BOUND    ${x.port}.0`)];
}

export function showArpStat(sw) {
  const d = sw.dai;
  if (!d || !d.vlanok.length) return ['[Szimulátor] ARP inspection egyik VLAN-ban sincs bekapcsolva.'];
  return ['VLAN    Forwarded    Dropped', ...d.vlanok.map((v) => {
    const s = d.stat[v] || { tovabb: 0, eldobott: 0 };
    return `${String(v).padEnd(8)}${String(s.tovabb).padEnd(13)}${s.eldobott}`;
  })];
}

export function showAnalyzer(sw) {
  const lista = Object.values(sw.span || {});
  if (!lista.length) return ['[Szimulátor] Nincs beállított tükrözés (forwarding-options analyzer).'];
  const ki = [];
  for (const s of lista) {
    ki.push(`  Analyzer name                  : ${s.nev}`);
    for (const f of s.forrasok) {
      if (f.irany !== 'tx') ki.push(`  Ingress monitored interfaces   : ${f.port}.0`);
      if (f.irany !== 'rx') ki.push(`  Egress monitored interfaces    : ${f.port}.0`);
    }
    for (const v of s.vlanok) ki.push(`  Ingress monitored VLANs        : ${sw.vlanok[v.vlan].nev}`);
    if (s.forrasRemote) ki.push(`  Ingress monitored VLANs        : ${sw.vlanok[s.forrasRemote].nev} (távoli)`);
    if (s.cel) ki.push(`  Output interface               : ${s.cel}.0`);
    if (s.celRemote) ki.push(`  Output VLAN                    : ${sw.vlanok[s.celRemote].nev}`);
    ki.push('');
  }
  return ki;
}
