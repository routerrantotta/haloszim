/**
 * EtherChannel-kimenetek (Cisco IOS 15 jellegű forma): show etherchannel …, show lacp …, show pagp …,
 * test etherchannel load-balance. A forma leírása és forrásai: docs/forrasok.md (F55–F57).
 */

import { macPontos } from '../../../mag/ethernet.js';
import { logikaiPortok, tagokKonfig, tagProto, protoCsalad, tagValaszt, ALAP_HASH, MAX_TAG } from '../../../mag/etherchannel.js';

const PROTO_NEV = { lacp: 'LACP', pagp: 'PAgP', static: '-', ab: '-' };

/** A csatornák (logikai portok) szám szerint rendezve; szam megadásakor csak az a csoport. */
function csoportok(sw, szam) {
  const lista = logikaiPortok(sw).sort((a, b) => Number(a.szam) - Number(b.szam));
  return szam === undefined ? lista : lista.filter((p) => Number(p.szam) === Number(szam));
}

function protoSzoveg(sw, po) {
  const t = tagokKonfig(sw, po);
  return t.length ? PROTO_NEV[protoCsalad(tagProto(sw, t[0]))] : '-';
}

const FLAGEK = [
  'Flags:  D - down        P - bundled in port-channel',
  '        I - stand-alone s - suspended',
  '        H - Hot-standby (LACP only)',
  '        R - Layer3      S - Layer2',
  '        U - in use      f - failed to allocate aggregator',
  '',
  '        M - not in use, minimum links not met',
  '        u - unsuitable for bundling',
  '        w - waiting to be aggregated',
  '        d - default port',
  '',
];

/** show etherchannel [N] summary */
export function showEtherchannelSummary(sw, szam) {
  const lista = csoportok(sw, szam);
  const s = [...FLAGEK, ''];
  if (!lista.length) {
    s.push('Number of channel-groups in use: 0', 'Number of aggregators:           0', '', 'Group  Port-channel  Protocol    Ports', '------+-------------+-----------+-----------------------------------------------', '');
    return s;
  }
  s.push(`Number of channel-groups in use: ${lista.length}`, `Number of aggregators:           ${lista.length}`, '');
  s.push('Group  Port-channel  Protocol    Ports');
  s.push('------+-------------+-----------+-----------------------------------------------');
  for (const po of lista) {
    const jel = (po.routed ? 'R' : 'S') + (po.errdisabled || !po.fent ? (po.minNemTeljesul ? 'M' : 'D') : 'U');
    const tagok = tagokKonfig(sw, po).map((p) => `${p.rovid}(${p.ecAllapot || 'D'})`.padEnd(12)).join('');
    s.push(`${po.szam.padEnd(7)}${`${po.rovid}(${jel})`.padEnd(16)}${protoSzoveg(sw, po).padEnd(10)}${tagok}`.trimEnd());
  }
  s.push('');
  return s;
}

function kor(sw, po) {
  const most = sw.halozat ? sw.halozat.ora.ido : 0;
  const mp = Math.max(0, Math.floor((most - (po.valtozasIdo || 0)) / 1000));
  const d = Math.floor(mp / 86400);
  const o = Math.floor((mp % 86400) / 3600);
  const p = Math.floor((mp % 3600) / 60);
  const m = mp % 60;
  const k = (x) => String(x).padStart(2, '0');
  return `${d}d:${k(o)}h:${k(p)}m:${k(m)}s`;
}

/** show etherchannel [N] port-channel */
export function showEtherchannelPortChannel(sw, szam) {
  const lista = csoportok(sw, szam);
  const s = ['                Channel-group listing: ', '                ----------------------', ''];
  for (const po of lista) {
    const tagok = tagokKonfig(sw, po);
    const protoNev = protoSzoveg(sw, po);
    s.push(`Group: ${po.szam} `, '----------', '                Port-channels in the group: ', '                ---------------------------', '');
    s.push(`Port-channel: ${po.rovid}    (Primary Aggregator)`, '', '------------', '');
    s.push(`Age of the Port-channel   = ${kor(sw, po)}`);
    s.push(`Logical slot/port   = 2/${po.szam}          Number of ports = ${po.tagok.length}`);
    s.push('HotStandBy port = null');
    s.push(`Port state          = ${po.fent ? 'Port-channel Ag-Inuse' : po.errdisabled ? 'Port-channel Ag-Not-Inuse err-disabled' : 'Port-channel Ag-Not-Inuse'}`);
    s.push(`Protocol            =   ${protoNev === '-' ? '-' : protoNev}`);
    s.push('Port security       = Disabled', '', 'Ports in the Port-channel: ', '');
    s.push('Index   Load   Port     EC state        No of bits');
    s.push('------+------+------+------------------+-----------');
    const n = po.tagok.length;
    tagok.forEach((p) => {
      const idx = po.tagok.indexOf(p.nev);
      const bit = n ? Math.floor(8 / n) + (idx >= 0 && idx < 8 % n ? 1 : 0) : 0;
      let ec = 'Not in Bndl';
      if (p.ecAllapot === 'P') ec = protoNev === 'LACP' ? 'Active' : protoNev === 'PAgP' ? 'Desirable-Sl' : 'On';
      if (p.ecAllapot === 'P' && protoNev === 'LACP' && protoCsalad(tagProto(sw, p)) === 'lacp' && tagProto(sw, p) === 'lacp-passive') ec = 'Passive';
      if (p.ecAllapot === 'P' && protoNev === 'PAgP' && tagProto(sw, p) === 'pagp-auto') ec = 'Automatic-Sl';
      const load = idx >= 0 ? (n === 1 ? 'FF' : n === 2 ? (idx === 0 ? '55' : 'AA') : (0xff >> (8 - bit)).toString(16).toUpperCase().padStart(2, '0')) : '00';
      s.push(`  ${idx >= 0 ? idx : 0}     ${load}     ${p.rovid.padEnd(8)}${ec.padEnd(19)}${idx >= 0 ? bit : 0}`);
    });
    s.push('', `Time since last port bundled:    ${kor(sw, po)}    ${po.tagok.length ? sw.portok.find((p) => p.nev === po.tagok[po.tagok.length - 1]).rovid : ''}`.trimEnd(), '');
  }
  return s;
}

/** show etherchannel [N] protocol */
export function showEtherchannelProtocol(sw, szam) {
  const s = ['                Channel-group listing: ', '                ----------------------', ''];
  for (const po of csoportok(sw, szam)) {
    const pr = protoSzoveg(sw, po);
    s.push(`Group: ${po.szam} `, '----------', `Protocol:  ${pr === '-' ? '-  (Mode ON)' : pr}`, '');
  }
  return s;
}

const HASH_LEIRAS = {
  'src-mac': ['Source MAC address', 'Source MAC address', 'Source MAC address'],
  'dst-mac': ['Destination MAC address', 'Destination MAC address', 'Destination MAC address'],
  'src-dst-mac': ['Source XOR Destination MAC address', 'Source XOR Destination MAC address', 'Source XOR Destination MAC address'],
  'src-ip': ['Source MAC address', 'Source IP address', 'Source IP address'],
  'dst-ip': ['Destination MAC address', 'Destination IP address', 'Destination IP address'],
  'src-dst-ip': ['Source XOR Destination MAC address', 'Source XOR Destination IP address', 'Source XOR Destination IP address'],
};

/** show etherchannel load-balance */
export function showEtherchannelLoadBalance(sw) {
  const mod = sw.ecHash || ALAP_HASH;
  const [nonip, v4, v6] = HASH_LEIRAS[mod];
  return ['EtherChannel Load-Balancing Configuration:', `        ${mod}`, '', 'EtherChannel Load-Balancing Addresses Used Per-Protocol:',
    `Non-IP: ${nonip}`, `  IPv4: ${v4}`, `  IPv6: ${v6}`, ''];
}

/** show etherchannel [N] detail (rövidített) */
export function showEtherchannelDetail(sw, szam) {
  const lista = csoportok(sw, szam);
  const s = [`                Channel-group listing: `, '                ----------------------', ''];
  for (const po of lista) {
    s.push(`Group: ${po.szam} `, '----------', `Group state = ${po.routed ? 'L3' : 'L2'}`, `Ports: ${tagokKonfig(sw, po).length}   Maxports = ${MAX_TAG}`,
      `Port-channels: 1 Max Port-channels = 1`, `Protocol:  ${protoSzoveg(sw, po) === '-' ? '-' : protoSzoveg(sw, po)}`, 'Minimum Links: ' + (po.minLinks || 1), '');
    for (const p of tagokKonfig(sw, po)) {
      s.push(`                Ports in the group:`, '                -------------------', `Port: ${p.nev}`, '------------', '',
        `Port state    = ${p.ecAllapot === 'P' ? 'Up Mstr In-Bndl' : p.ecAllapot === 'D' ? 'Down Not-in-Bndl' : p.ecAllapot === 's' ? 'Up Not-in-Bndl Suspended' : 'Up Not-in-Bndl'}`,
        `Channel group = ${po.szam}           Mode = ${{ on: 'On', active: 'Active', passive: 'Passive', desirable: 'Desirable-Sl', auto: 'Automatic-Sl' }[p.csatorna.mod]}          Gcchange = -`,
        `Port-channel  = ${po.rovid}     GC   =   -             Pseudo port-channel = ${po.rovid}`, '');
    }
  }
  return s;
}

// ---------------------------------------------------------------------------
// LACP és PAgP szomszédok
// ---------------------------------------------------------------------------

function szomszedAdat(sw, p) {
  const h = sw.halozat;
  const k = h && h.kabelVege(sw, p);
  if (!k) return null;
  const tul = k.a.eszkoz === sw && k.a.port === p ? k.b : k.a;
  return tul.port.csatorna ? tul : null;
}

const LACP_FLAGEK = [
  'Flags:  S - Device is requesting Slow LACPDUs',
  '        F - Device is requesting Fast LACPDUs',
  '        A - Device is in Active mode       P - Device is in Passive mode',
  '',
];

function lacpTagok(sw, szam) {
  return csoportok(sw, szam).filter((po) => protoSzoveg(sw, po) === 'LACP');
}

const portSzam = (sw, p) => '0x' + (0x100 + sw.portok.indexOf(p) + 1).toString(16);

/** show lacp [N] neighbor */
export function showLacpNeighbor(sw, szam) {
  const s = [...LACP_FLAGEK];
  for (const po of lacpTagok(sw, szam)) {
    s.push(`Channel group ${po.szam} neighbors`, '', 'Partner\'s information:', '');
    s.push('                  LACP port                        Admin  Oper   Port    Port');
    s.push('Port      Flags   Priority  Dev ID          Age    key    Key    Number  State');
    for (const p of tagokKonfig(sw, po)) {
      const tul = szomszedAdat(sw, p);
      if (!tul || p.ecAllapot === 'D') continue;
      const tp = tagProto(tul.eszkoz, tul.port);
      const flag = 'S' + (tp === 'lacp-active' ? 'A' : 'P');
      const kulcs = '0x' + Number(tul.port.csatorna.po.replace(/\D/g, '') || 1).toString(16);
      const allapot = p.ecAllapot === 'P' ? (tp === 'lacp-active' ? '0x3D' : '0x3C') : '0x45';
      s.push(`${p.rovid.padEnd(10)}${flag.padEnd(8)}32768     ${macPontos(tul.eszkoz.mac).padEnd(16)}${'9s'.padStart(2)}    0x0    ${kulcs.padEnd(7)}${portSzam(tul.eszkoz, tul.port).padEnd(8)}${allapot}`);
    }
    s.push('');
  }
  return s;
}

/** show lacp [N] internal */
export function showLacpInternal(sw, szam) {
  const s = [...LACP_FLAGEK];
  for (const po of lacpTagok(sw, szam)) {
    s.push(`Channel group ${po.szam}`, '                            LACP port     Admin     Oper    Port        Port');
    s.push('Port      Flags   State     Priority      Key       Key     Number      State');
    for (const p of tagokKonfig(sw, po)) {
      const flag = 'S' + (tagProto(sw, p) === 'lacp-active' ? 'A' : 'P');
      const all = p.ecAllapot === 'P' ? 'bndl' : p.ecAllapot === 'D' ? 'down' : p.ecAllapot === 's' ? 'susp' : 'indep';
      const allapot = p.ecAllapot === 'P' ? '0x3D' : p.ecAllapot === 'D' ? '0x5' : '0x7D';
      s.push(`${p.rovid.padEnd(10)}${flag.padEnd(8)}${all.padEnd(10)}32768         0x${Number(po.szam).toString(16)}       0x${Number(po.szam).toString(16)}     ${portSzam(sw, p).padEnd(12)}${allapot}`);
    }
    s.push('');
  }
  return s;
}

/** show lacp sys-id */
export function showLacpSysId(sw) {
  return [`32768,${macPontos(sw.mac)}`];
}

/** show pagp [N] neighbor */
export function showPagpNeighbor(sw, szam) {
  const s = ['Flags:  S - Device is sending Slow hello.  C - Device is in Consistent state.',
    '        A - Device is in Auto mode.        P - Device learns on physical port.'];
  for (const po of csoportok(sw, szam).filter((x) => protoSzoveg(sw, x) === 'PAgP')) {
    s.push(`Channel group ${po.szam} neighbors`, '          Partner              Partner          Partner         Partner Group',
      'Port      Name                 Device ID        Port       Age  Flags   Cap.');
    for (const p of tagokKonfig(sw, po)) {
      const tul = szomszedAdat(sw, p);
      if (!tul || p.ecAllapot === 'D') continue;
      const flag = 'S' + (p.ecAllapot === 'P' ? 'C' : '') + (tagProto(tul.eszkoz, tul.port) === 'pagp-auto' ? 'A' : '');
      s.push(`${p.rovid.padEnd(10)}${tul.eszkoz.hostname.padEnd(21)}${macPontos(tul.eszkoz.mac).padEnd(17)}${tul.port.rovid.padEnd(10)} ${'12s'.padStart(3)} ${flag.padEnd(7)} ${String(10000 + Number(tul.port.csatorna.po.replace(/\D/g, '') || 1))}`);
    }
    s.push('');
  }
  return s;
}

/** show pagp [N] internal */
export function showPagpInternal(sw, szam) {
  const s = ['Flags:  S - Device is sending Slow hello.  C - Device is in Consistent state.',
    '        A - Device is in Auto mode.        d - PAgP is down',
    'Timers: H - Hello timer is running.        Q - Quit timer is running.',
    '        S - Switching timer is running.    I - Interface timer is running.', ''];
  for (const po of csoportok(sw, szam).filter((x) => protoSzoveg(sw, x) === 'PAgP')) {
    s.push(`Channel group ${po.szam}`, '                           Hello    Partner  PAgP     Learning  Group',
      'Port      Flags State   Timers  Interval Count   Priority   Method  Ifindex');
    for (const p of tagokKonfig(sw, po)) {
      const flag = (p.ecAllapot === 'P' ? 'SC' : p.ecAllapot === 'D' ? 'd' : 'S') + (tagProto(sw, p) === 'pagp-auto' ? 'A' : '');
      const allapot = p.ecAllapot === 'P' ? 'U6/S7' : p.ecAllapot === 'D' ? 'U1/S1' : 'U5/S5';
      s.push(`${p.rovid.padEnd(10)}${flag.padEnd(6)}${allapot.padEnd(8)}${(p.ecAllapot === 'P' ? 'H' : 'HQ').padEnd(8)}30s      1        128        Any      ${5000 + sw.portok.indexOf(p) + 1}`);
    }
    s.push('');
  }
  return s;
}

/** test etherchannel load-balance interface port-channel N ip|mac A B */
export function probaKimenet(sw, po, keret) {
  const tag = tagValaszt(sw, po, keret);
  return tag ? [`Would select ${tag.rovid} of ${po.rovid}`] : [`% Port-channel ${po.szam} has no active member port`];
}
