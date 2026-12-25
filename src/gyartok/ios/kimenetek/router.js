/**
 * A router show-parancsainak kimenetei (ISR 4331 jellegű, IOS XE 16 jellegű forma).
 *
 * A kimenet mindig az eszköz aktuális állapotából készül. A forma (oszlopok, sorrend, behúzások)
 * a nyilvános forrásokban látható valódi kimeneteket követi – lásd docs/forrasok.md.
 * A kódmagyarázó fejlécet (Codes: …) rövidítve adjuk: csak a szimulátorban előforduló kódok.
 */

import { dhcpKonfigSorok } from './dhcp.js';
import { enableSorok, azonositasSorok, bannerKonfigSorok, vonalSorok, jelszoSzoveg } from '../biztonsag.js';
import { slaKonfigSorok } from '../parancsok/sla.js';
import { felugyeletKonfigSorok } from '../parancsok/felugyelet.js';
import { fhrpInterfeszSorok, trackKonfigSorok } from './fhrp.js';
import { ipSzam, ipSzoveg, prefixHossz, maszkSzoveg, osztalyos, halozatSzam } from '../../../mag/ip.js';
import { ipv6Szoveg, ipv6Elemez } from '../../../mag/ipv6.js';
import { macPontos } from '../../../mag/ethernet.js';
import {
  tabla4, tabla6, portFent, portLinkLocal, ipv6Engedelyezve, utolsoMenedek4,
} from '../../../mag/utvonal.js';
import {
  ripAdatbazis, ripForrasok, ripKovetkezo, ripPortok, ripSzamlalok, RIPNG_IDOZITOK,
} from '../../../mag/rip.js';
import { ipProtocolsOspf, ipv6ProtocolsOspf } from './ospf.js';
import { ipProtocolsEigrp, ipv6ProtocolsEigrp, eigrpKonfigSorok } from './eigrp.js';
import { ipProtocolsBgp, bgpKonfigSorok, routeMapKonfigSorok } from './bgp.js';
import { savszelesseg } from '../../../mag/ospf.js';
import { keseses } from '../../../mag/eigrp.js';
import { l3Portok } from '../../../mag/l3.js';
import { aclKonfigSorok, vtyKonfigSorok } from '../parancsok/acl.js';
import { zbfKonfigSorok } from '../parancsok/zbf.js';
import { natKonfigSorok } from '../parancsok/nat.js';
import { flowObjektumSorok, flowInterfeszSorok, flowExportSorok } from '../parancsok/megfigyeles.js';
import { arpGlobalisSorok, arpInterfeszSorok } from '../parancsok/arp.js';
import { portHalozataban, arpIdoHatar } from '../../../mag/router.js';

/** Eltelt idő hh:mm:ss alakban (a routing táblában a RIP-útvonal kora). */
export function kor(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (x) => String(x).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}

/** Másodperc → hh:mm:ss (az „ARP Timeout” sorhoz). */
function arpIdoSzoveg(mp) {
  const k = (n) => String(n).padStart(2, '0');
  return `${k(Math.floor(mp / 3600))}:${k(Math.floor(mp / 60) % 60)}:${k(mp % 60)}`;
}

function most(r) {
  return r.halozat ? r.halozat.ora.ido : 0;
}

function allapotSzoveg(p) {
  if (p.leallitva) return 'administratively down';
  return portFent(p) ? 'up' : 'down';
}

// ---------------------------------------------------------------------------
// show ip interface brief / show ipv6 interface brief
// ---------------------------------------------------------------------------

/** A „show ip interface brief” sorai: routeren a portok; L3 switchen a fizikai portok és az SVI-k is. */
function ifLista(r) {
  return r.l3 ? [...[...r.sviK].sort((a, b) => a.vlan - b.vlan), ...r.portok] : r.portok;
}

export function showIpIntBrief(r) {
  const s = ['Interface              IP-Address      OK? Method Status                Protocol'];
  for (const p of ifLista(r)) {
    const ip = p.ip || 'unassigned';
    const mod = p.dhcpKliens ? 'DHCP' : p.ip ? 'manual' : 'unset ';
    const allapot = allapotSzoveg(p);
    const proto = portFent(p) ? 'up' : 'down';
    s.push(`${p.nev.padEnd(22)} ${ip.padEnd(16)}YES ${mod.padEnd(7)}${allapot.padEnd(22)}${proto}`.trimEnd());
  }
  return s;
}

export function showIpv6IntBrief(r) {
  const s = [];
  for (const p of r.portok) {
    s.push(`${p.nev.padEnd(23)}[${allapotSzoveg(p)}/${portFent(p) ? 'up' : 'down'}]`);
    if (!ipv6Engedelyezve(p)) {
      s.push('    unassigned');
      continue;
    }
    s.push(`    ${ipv6Szoveg(portLinkLocal(p))}`);
    for (const c of p.ipv6) s.push(`    ${c.cim}`);
  }
  return s;
}

// ---------------------------------------------------------------------------
// show ip route
// ---------------------------------------------------------------------------

const KODOK4 = [
  'Codes: L - local, C - connected, S - static, R - RIP, B - BGP, O - OSPF, D - EIGRP',
  '       IA - OSPF inter area, N2 - OSPF NSSA external type 2',
  '       E1 - OSPF external type 1, E2 - OSPF external type 2',
  '       * - candidate default',
];

/** Egy útvonal első sora (a hálózat után) és a további utak sorai. */
function utSorok(r, e, eleje) {
  if (e.kod === 'C' || e.kod === 'L') return [`${eleje} is directly connected, ${e.utak[0].port}`];
  if (e.osszeg) return [`${eleje} is a summary, ${kor(most(r) - e.utak[0].ido)}, Null0`];
  // Az auto-summary miatt keletkező saját összevont útvonal a Null0-ra megy.
  if (e.osszegzes) return [`${eleje} is a summary, ${kor(most(r) - e.utak[0].ido)}, Null0`];
  if (e.lehetLe) {
    const u = e.utak[0];
    return [`${eleje} is possibly down, routing via ${ipSzoveg(u.kovetkezo)}, ${u.port}`];
  }
  const sorok = [];
  e.utak.forEach((u, i) => {
    let resz;
    if (e.kod === 'S' && u.kovetkezo === null) resz = `is directly connected, ${u.port}`;
    else {
      resz = `[${e.ad}/${e.metrika}] via ${ipSzoveg(u.kovetkezo)}`;
      if (e.kod === 'R' || e.kod === 'O' || e.kod === 'D' || e.kod === 'B') resz += `, ${kor(most(r) - u.ido)}`;
      if (u.port) resz += `, ${u.port}`;
    }
    if (i === 0) sorok.push(`${eleje} ${resz}`);
    else sorok.push(`${' '.repeat(eleje.length + 1)}${resz}`);
  });
  return sorok;
}

/**
 * @param {Object} r
 * @param {'rip'|'connected'|'static'|null} [szuro]
 */
export function showIpRoute(r, szuro = null) {
  if (r.ipRouting === false) {
    // L3 switch „ip routing” nélkül: nincs routing tábla, csak alapértelmezett átjáró
    return ['Default gateway is not set', '', 'Host               Gateway           Last Use    Total Uses  Interface', 'ICMP redirect cache is empty'];
  }
  const s = [...KODOK4, ''];
  const gw = utolsoMenedek4(r);
  if (gw && !szuro) {
    const u = gw.utak[0];
    s.push(`Gateway of last resort is ${u.kovetkezo !== null ? ipSzoveg(u.kovetkezo) : '0.0.0.0'} to network 0.0.0.0`);
  } else if (!szuro) {
    s.push('Gateway of last resort is not set');
  } else if (gw) {
    s.push(`Gateway of last resort is ${gw.utak[0].kovetkezo !== null ? ipSzoveg(gw.utak[0].kovetkezo) : '0.0.0.0'} to network 0.0.0.0`);
  } else {
    s.push('Gateway of last resort is not set');
  }
  s.push('');
  const teljes = tabla4(r);
  const kell = (e) => !szuro || (szuro === 'rip' && e.kod === 'R') || (szuro === 'static' && e.kod === 'S')
    || (szuro === 'ospf' && e.kod === 'O') || (szuro === 'eigrp' && e.kod === 'D') || (szuro === 'bgp' && e.kod === 'B')
    || (szuro === 'connected' && (e.kod === 'C' || e.kod === 'L'));
  // Csoportok osztályos hálózat szerint (a 0.0.0.0/0 külön, legelöl).
  const csoportok = new Map();
  for (const e of teljes) {
    const o = e.hossz === 0 ? { halozat: 0, hossz: 0 } : osztalyos(e.halozat);
    const k = `${o.halozat}/${o.hossz}`;
    if (!csoportok.has(k)) csoportok.set(k, { o, elemek: [] });
    csoportok.get(k).elemek.push(e);
  }
  const kod = (e) => `${e.kod}${e.alap ? '*' : e.alKod ? ' ' : ''}${e.alKod || ''}`;
  for (const { o, elemek } of [...csoportok.values()].sort((a, b) => a.o.halozat - b.o.halozat)) {
    const latszik = elemek.filter(kell);
    if (!latszik.length) continue;
    if (o.hossz === 0 || (elemek.length === 1 && elemek[0].hossz === o.hossz)) {
      for (const e of latszik) s.push(...utSorok(r, e, `${kod(e).padEnd(6)}${ipSzoveg(e.halozat)}/${e.hossz}`));
      continue;
    }
    const maszkok = new Set(elemek.map((e) => e.hossz));
    if (maszkok.size === 1) {
      const h = elemek[0].hossz;
      s.push(`      ${ipSzoveg(o.halozat)}/${h} is subnetted, ${elemek.length} subnets`);
      for (const e of latszik) s.push(...utSorok(r, e, `${kod(e).padEnd(9)}${ipSzoveg(e.halozat)}`));
    } else {
      s.push(`      ${ipSzoveg(o.halozat)}/${o.hossz} is variably subnetted, ${elemek.length} subnets, ${maszkok.size} masks`);
      for (const e of latszik) s.push(...utSorok(r, e, `${kod(e).padEnd(9)}${ipSzoveg(e.halozat)}/${e.hossz}`));
    }
  }
  return s;
}

// ---------------------------------------------------------------------------
// show ipv6 route
// ---------------------------------------------------------------------------

export function showIpv6Route(r, szuro = null) {
  const t = tabla6(r);
  const kell = (e) => !szuro || (szuro === 'rip' && e.kod === 'R') || (szuro === 'static' && e.kod === 'S')
    || (szuro === 'ospf' && e.kod === 'O') || (szuro === 'eigrp' && e.kod === 'D')
    || (szuro === 'connected' && (e.kod === 'C' || e.kod === 'L'));
  const latszik = t.filter(kell);
  const null0 = !szuro || szuro === 'connected';
  const s = [`IPv6 Routing Table - default - ${t.length + 1} entries`,
    'Codes: C - Connected, L - Local, S - Static, R - RIP, O - OSPF Intra, D - EIGRP',
    '       OI - OSPF Inter, OE1 - OSPF ext 1, OE2 - OSPF ext 2,',
    '       ON1 - OSPF NSSA ext 1, ON2 - OSPF NSSA ext 2',
    ''];
  for (const e of latszik) {
    const cim = `${ipv6Szoveg(e.halozat)}/${e.hossz}`;
    if (e.lehetLe) {
      s.push(`${e.kod.padEnd(4)}${cim} [${e.ad}/16]`, `     via ${ipv6Szoveg(e.utak[0].kovetkezo)}, ${e.utak[0].port}`);
      continue;
    }
    s.push(`${(e.kod + (e.alKod === 'IA' ? 'I' : e.alKod || '')).padEnd(4)}${cim} [${e.ad}/${e.metrika}]${e.alKod === 'E2' ? `, tag ${e.hossz === 0 ? 1 : 0}` : ''}`);
    if (e.osszeg) { s.push('     via Null0, directly connected'); continue; }
    for (const u of e.utak) {
      if (e.kod === 'C') s.push(`     via ${u.port}, directly connected`);
      else if (e.kod === 'L') s.push(`     via ${u.port}, receive`);
      else if (!u.kovetkezo) s.push(`     via ${u.port}, directly connected`);
      else s.push(`     via ${ipv6Szoveg(u.kovetkezo)}${u.port ? `, ${u.port}` : ''}`);
    }
  }
  if (null0) s.push('L   FF00::/8 [0/0]', '     via Null0, receive');
  return s;
}

// ---------------------------------------------------------------------------
// show ip protocols / show ipv6 protocols
// ---------------------------------------------------------------------------

export function showIpProtocols(r) {
  const s = ['*** IP Routing is NSF aware ***', ''];
  s.push(...ipProtocolsEigrp(r));
  s.push(...ipProtocolsOspf(r));
  s.push(...ipProtocolsBgp(r));
  const rip = r.rip;
  if (!rip) return s;
  const t = rip.idozitok;
  const kov = ripKovetkezo(r, 4);
  s.push('Routing Protocol is "rip"',
    '  Outgoing update filter list for all interfaces is not set',
    '  Incoming update filter list for all interfaces is not set',
    `  Sending updates every ${t.frissites} seconds${kov !== null ? `, next due in ${kov} seconds` : ''}`,
    `  Invalid after ${t.ervenytelen} seconds, hold down ${t.visszatartas}, flushed after ${t.torles}`,
    '  Redistributing: rip');
  const kuld = rip.verzio === 2 ? '2' : '1';
  const fogad = rip.verzio === 2 ? '2' : rip.verzio === 1 ? '1' : '1 2';
  const fogadSzoveg = rip.verzio ? `receive version ${rip.verzio}` : 'receive any version';
  s.push(`  Default version control: send version ${kuld}, ${fogadSzoveg}`);
  s.push('    Interface                           Send  Recv  Triggered RIP  Key-chain');
  for (const p of ripPortok(r, 4)) {
    if (rip.passziv.includes(p.nev)) continue;
    s.push(`    ${p.nev.padEnd(36)}${kuld.padEnd(6)}${fogad.padEnd(6)}     No        none`);
  }
  s.push(`  Automatic network summarization is ${rip.autoSummary ? '' : 'not '}in effect`);
  s.push('  Maximum path: 4', '  Routing for Networks:');
  for (const n of rip.halozatok) s.push(`    ${n}`);
  if (rip.passziv.length) {
    s.push('  Passive Interface(s):');
    for (const p of rip.passziv) s.push(`    ${p}`);
  }
  s.push('  Routing Information Sources:', '    Gateway         Distance      Last Update');
  for (const f of ripForrasok(r, 4).sort((a, b) => ipSzam(a.cim) - ipSzam(b.cim))) {
    s.push(`    ${f.cim.padEnd(15)}${'120'.padStart(9)}      ${kor(most(r) - f.ido)}`);
  }
  s.push('  Distance: (default is 120)', '');
  return s;
}

export function showIpv6Protocols(r) {
  const s = ['IPv6 Routing Protocol is "connected"', 'IPv6 Routing Protocol is "application"', 'IPv6 Routing Protocol is "ND"'];
  if (r.statikus6.length) s.push('IPv6 Routing Protocol is "static"');
  s.push(...ipv6ProtocolsEigrp(r));
  s.push(...ipv6ProtocolsOspf(r));
  for (const nev of Object.keys(r.ripng)) {
    s.push(`IPv6 Routing Protocol is "rip ${nev}"`, '  Interfaces:');
    for (const p of r.portok) if (p.ripng === nev) s.push(`    ${p.nev}`);
    s.push('  Redistribution:', '    None');
  }
  s.push('');
  return s;
}

// ---------------------------------------------------------------------------
// show ip rip database
// ---------------------------------------------------------------------------

export function showIpRipDatabase(r) {
  if (!r.rip) return [];
  const db = ripAdatbazis(r, 4);
  const sorok = [];
  for (const c of db.kapcsolt) sorok.push({ h: c.halozat, l: c.hossz, s: [`${ipSzoveg(c.halozat)}/${c.hossz}    directly connected, ${c.port}`] });
  for (const e of db.tanult) {
    if (db.kapcsolt.some((c) => c.halozat === e.halozat && c.hossz === e.hossz)) continue;
    const fej = `${ipSzoveg(e.halozat)}/${e.hossz}`;
    if (e.le) {
      sorok.push({ h: e.halozat, l: e.hossz, s: [`${fej}    is possibly down`] });
      continue;
    }
    sorok.push({ h: e.halozat, l: e.hossz, s: [fej, ...e.utak.map((u) => `    [${e.metrika}] via ${ipSzoveg(u.kovetkezo)}, ${kor(most(r) - u.ido)}, ${u.port}`)] });
  }
  if (r.rip.autoSummary) {
    const fok = new Map();
    for (const x of sorok) {
      if (x.l === 0) continue;
      const o = osztalyos(x.h);
      if (o.hossz < x.l) fok.set(o.halozat, o);
    }
    for (const o of fok.values()) sorok.push({ h: o.halozat, l: o.hossz - 0.5, s: [`${ipSzoveg(o.halozat)}/${o.hossz}    auto-summary`] });
  }
  if (r.rip.alapUtvonal) sorok.push({ h: 0, l: -0.5, s: ['0.0.0.0/0    auto-summary'] });
  sorok.sort((a, b) => a.h - b.h || a.l - b.l);
  return sorok.flatMap((x) => x.s);
}

// ---------------------------------------------------------------------------
// show ipv6 rip / show ipv6 rip database
// ---------------------------------------------------------------------------

export function showIpv6Rip(r) {
  const s = [];
  let pid = 290;
  for (const nev of Object.keys(r.ripng)) {
    const sz = ripSzamlalok(r, 6);
    const alap = r.portok.some((p) => p.ripng === nev && p.ripngAlap);
    const t = RIPNG_IDOZITOK;
    s.push(`RIP process "${nev}", port 521, multicast-group FF02::9, pid ${pid++}`,
      '     Administrative distance is 120. Maximum paths is 16',
      `     Updates every ${t.frissites} seconds, expire after ${t.ervenytelen}`,
      `     Holddown lasts ${t.visszatartas} seconds, garbage collect after ${t.torles}`,
      '     Split horizon is on; poison reverse is off',
      `     Default routes are ${alap ? '' : 'not '}generated`,
      `     Periodic updates ${sz.periodikus}, trigger updates ${sz.valtozasra}`,
      '     Full Advertisement 0, Delayed Events 0',
      '  Interfaces:');
    for (const p of r.portok) if (p.ripng === nev) s.push(`    ${p.nev}`);
    s.push('  Redistribution:', '    None');
  }
  if (!s.length) s.push('');
  return s;
}

export function showIpv6RipDatabase(r) {
  const s = [];
  const rib = new Map(tabla6(r).map((e) => [`${ipv6Szoveg(e.halozat)}/${e.hossz}`, e.kod]));
  for (const nev of Object.keys(r.ripng)) {
    s.push(`RIP process "${nev}", local RIB`);
    if (!r.ipv6Routing) continue;
    for (const e of ripAdatbazis(r, 6).tanult) {
      const k = `${ipv6Szoveg(e.halozat)}/${e.hossz}`;
      if (e.le) {
        s.push(` ${k}, metric 16, expired`);
        continue;
      }
      s.push(` ${k}, metric ${e.metrika}${rib.get(k) === 'R' ? ', installed' : ''}`);
      for (const u of e.utak) {
        const lejar = Math.max(0, Math.ceil((u.ido + RIPNG_IDOZITOK.ervenytelen * 1000 - most(r)) / 1000));
        s.push(`     ${u.port}/${ipv6Szoveg(u.kovetkezo)}, expires in ${lejar} secs`);
      }
    }
  }
  return s;
}

// ---------------------------------------------------------------------------
// show ip arp
// ---------------------------------------------------------------------------

export function showIpArp(r, szuro = {}) {
  const s = ['Protocol  Address          Age (min)  Hardware Addr   Type   Interface'];
  const sorok = [];
  for (const p of l3Portok(r)) {
    if (p.ip && portFent(p) && p.tipus !== 'Serial') sorok.push([p.ip, '-', p.mac, p.nev]);
  }
  for (const [ip, b] of Object.entries(r.arpTabla)) {
    if (b.statikus) {
      const sp = l3Portok(r).find((p) => p.ip && portHalozataban(p, ip));
      sorok.push([ip, '-', b.mac, sp ? sp.nev : '']);
      continue;
    }
    const port = l3Portok(r).find((p) => p.nev === b.port);
    if (!port || port.tipus === 'Serial') continue;
    const hatar = arpIdoHatar(r, port);
    if (hatar && most(r) - b.ido >= hatar) continue; // lejárt, a következő használatkor törlődik
    sorok.push([ip, String(Math.floor((most(r) - b.ido) / 60000)), b.mac, b.port]);
  }
  sorok.sort((a, b) => ipSzam(a[0]) - ipSzam(b[0]));
  for (const [ip, kor_, mac, port] of sorok) {
    if (szuro.cim && ip !== szuro.cim) continue;
    if (szuro.interfesz && port !== szuro.interfesz) continue;
    s.push(`Internet  ${ip.padEnd(17)}${kor_.padStart(9)}   ${macPontos(mac)}  ARPA${port ? `   ${port}` : ''}`);
  }
  return s;
}

// ---------------------------------------------------------------------------
// show interfaces
// ---------------------------------------------------------------------------

const HARDVER = {
  GigabitEthernet: 'Hardware is ISR4331-3x1GE',
  Serial: 'Hardware is NIM-2T',
  Loopback: 'Hardware is Loopback',
};

/**
 * show interfaces [<interfész>] – a sávszélesség (BW) és a késleltetés (DLY) miatt is fontos:
 * ezekből számol az EIGRP metrikát. A számlálók a szimulátorban nullák (nincs forgalomszámlálás).
 */
export function showInterfaces(r, nev = null) {
  const portok = nev ? r.portok.filter((p) => p.nev === nev) : r.portok;
  const s = [];
  for (const p of portok) {
    const fent = portFent(p);
    s.push(`${p.nev} is ${p.leallitva ? 'administratively down' : fent ? 'up' : 'down'}, line protocol is ${fent ? 'up' : 'down'}`);
    s.push(`  ${HARDVER[p.tipus] || 'Hardware is unknown'}${p.tipus === 'GigabitEthernet' ? `, address is ${macPontos(p.mac)} (bia ${macPontos(p.mac)})` : ''}`);
    if (p.leiras) s.push(`  Description: ${p.leiras}`);
    s.push(p.ip ? `  Internet address is ${p.ip}/${prefixHossz(p.maszk)}` : '  Internet protocol processing disabled');
    s.push(`  MTU ${p.mtu || 1500} bytes, BW ${savszelesseg(p)} Kbit/sec, DLY ${keseses(p)} usec,`);
    s.push('     reliability 255/255, txload 1/255, rxload 1/255');
    if (p.tipus === 'Serial') {
      s.push('  Encapsulation HDLC, loopback not set', '  Keepalive set (10 sec)');
      if (p.orajel) s.push(`  Clock rate is ${p.orajel} bps (DCE)`);
    } else if (p.tipus === 'Loopback') {
      s.push('  Encapsulation LOOPBACK, loopback not set', '  Keepalive not supported');
    } else if (p.al) {
      s.push(p.vlan === null ? '  Encapsulation ARPA, loopback not set' : `  Encapsulation 802.1Q Virtual LAN, Vlan ID  ${p.vlan}.`);
    } else {
      s.push('  Encapsulation ARPA, loopback not set', '  Keepalive not supported',
        '  Full Duplex, 1000Mbps, link type is auto, media type is RJ45');
    }
    s.push(`  ARP type: ARPA, ARP Timeout ${arpIdoSzoveg(p.arpIdo != null ? p.arpIdo : 14400)}`, '  Last input never, output never, output hang never',
      '  Last clearing of "show interface" counters never',
      '  Input queue: 0/375/0/0 (size/max/drops/flushes); Total output drops: 0',
      '  Queueing strategy: fifo', '  Output queue: 0/40 (size/max)',
      '  5 minute input rate 0 bits/sec, 0 packets/sec', '  5 minute output rate 0 bits/sec, 0 packets/sec',
      '     0 packets input, 0 bytes, 0 no buffer', '     0 packets output, 0 bytes, 0 underruns',
      '  [Szimulátor] A forgalomszámlálók itt nem működnek – a BW és a DLY érték viszont valódi (ebből számol az EIGRP).');
  }
  if (!s.length) s.push('                                   ^', '% Invalid input detected at \'^\' marker.');
  return s;
}

// ---------------------------------------------------------------------------
// show running-config
// ---------------------------------------------------------------------------

export function routerKonfiguracio(r) {
  const s = ['!', 'version 16.9', 'service timestamps debug datetime msec', `service timestamps log datetime msec${r.naploz && r.naploz.localtime ? ' localtime' : ''}`,
    'platform qfp utilization monitor load 80', 'no platform punt-keepalive disable-kernel-core', '!',
    ...(r.biztonsag && r.biztonsag.titkositas ? ['service password-encryption', '!'] : []),
    `hostname ${r.hostname}`, '!', 'boot-start-marker', 'boot-end-marker', '!', '!', ...enableSorok(r), 'no aaa new-model', '!', ...azonositasSorok(r)];
  if (r.ipv6Routing) s.push('ipv6 unicast-routing');
  if (r.vrrpV3) s.push('fhrp version vrrp v3');
  s.push(...trackKonfigSorok(r));
  s.push('!', '!', '!', '!');
  s.push(...zbfKonfigSorok(r));
  s.push(...dhcpKonfigSorok(r));
  s.push(...arpGlobalisSorok(r));
  s.push(...flowObjektumSorok(r));
  for (const p of r.portok) {
    s.push(`interface ${p.nev}`);
    if (p.leiras) s.push(` description ${p.leiras}`);
    if (p.al && p.vlan !== null) s.push(` encapsulation dot1Q ${p.vlan}${p.nativ ? ' native' : ''}`);
    if (p.savszel) s.push(` bandwidth ${p.savszel}`);
    if (p.keses) s.push(` delay ${Math.round(p.keses / 10)}`);
    s.push(p.dhcpKliens ? ' ip address dhcp' : p.ip ? ` ip address ${p.ip} ${p.maszk}` : ' no ip address');
    for (const h of p.helperek || []) s.push(` ip helper-address ${h}`);
    if (p.aclBe) s.push(` ip access-group ${p.aclBe} in`);
    if (p.aclKi) s.push(` ip access-group ${p.aclKi} out`);
    if (p.mtu) s.push(` ip mtu ${p.mtu}`);
    if (p.natOldal) s.push(` ip nat ${p.natOldal}`);
    s.push(...arpInterfeszSorok(p));
    s.push(...flowInterfeszSorok(p));
    if (p.zona) s.push(` zone-member security ${p.zona}`);
    s.push(...ospfInterfeszSorok(p.ospf, 'ip'));
    if (p.leallitva) s.push(' shutdown');
    if (p.tipus === 'GigabitEthernet' && !p.al) s.push(' negotiation auto');
    if (p.tipus === 'Serial' && p.orajel) s.push(` clock rate ${p.orajel}`);
    if (p.linkLocal) s.push(` ipv6 address ${p.linkLocal} link-local`);
    for (const c of p.ipv6) s.push(` ipv6 address ${c.cim}/${c.hossz}`);
    if (p.ipv6Be) s.push(' ipv6 enable');
    if (p.mtu6) s.push(` ipv6 mtu ${p.mtu6}`);
    s.push(...ospfInterfeszSorok(p.ospf6, 'ipv6'));
    s.push(...fhrpInterfeszSorok(p));
    if (p.eigrp6) s.push(` ipv6 eigrp ${p.eigrp6}`);
    if (p.ripng) {
      s.push(` ipv6 rip ${p.ripng} enable`);
      if (p.ripngAlap) s.push(` ipv6 rip ${p.ripng} default-information ${p.ripngAlap}`);
    }
    s.push('!');
  }
  if (r.eigrp) s.push(...eigrpKonfigSorok(r.eigrp, 'router eigrp', 4));
  if (r.ospf) s.push(...ospfFolyamatSorok(r.ospf, 'router ospf'));
  if (r.rip) {
    const rip = r.rip;
    s.push('router rip');
    if (rip.verzio) s.push(` version ${rip.verzio}`);
    const t = rip.idozitok;
    if (t.frissites !== 30 || t.ervenytelen !== 180 || t.visszatartas !== 180 || t.torles !== 240) {
      s.push(` timers basic ${t.frissites} ${t.ervenytelen} ${t.visszatartas} ${t.torles}`);
    }
    for (const p of rip.passziv) s.push(` passive-interface ${p}`);
    for (const n of rip.halozatok) s.push(` network ${n}`);
    if (rip.alapUtvonal) s.push(' default-information originate');
    if (!rip.autoSummary) s.push(' no auto-summary');
    s.push('!');
  }
  s.push(...bgpKonfigSorok(r));
  s.push('ip forward-protocol nd', 'no ip http server', 'ip http secure-server');
  for (const st of r.statikus.filter((x) => !x.dhcp)) {
    s.push(`ip route ${st.halozat} ${st.maszk}${st.interfesz ? ` ${st.interfesz}` : ''}${st.kovetkezo ? ` ${st.kovetkezo}` : ''}${st.ad ? ` ${st.ad}` : ''}${st.track ? ` track ${st.track}` : ''}`);
  }
  s.push(...flowExportSorok(r));
  s.push(...natKonfigSorok(r));
  s.push(...routeMapKonfigSorok(r));
  s.push('!');
  s.push(...aclKonfigSorok(r));
  for (const st of r.statikus6) {
    s.push(`ipv6 route ${st.prefix}${st.interfesz ? ` ${st.interfesz}` : ''}${st.kovetkezo ? ` ${st.kovetkezo}` : ''}${st.ad ? ` ${st.ad}` : ''}`);
  }
  s.push(...slaKonfigSorok(r));
  s.push(...felugyeletKonfigSorok(r));
  for (const nev of Object.keys(r.ripng)) s.push(`ipv6 router rip ${nev}`);
  if (r.eigrp6) s.push(...eigrpKonfigSorok(r.eigrp6, 'ipv6 router eigrp', 6));
  if (r.ospf6) s.push(...ospfFolyamatSorok(r.ospf6, 'ipv6 router ospf'));
  const con = (r.biztonsag && r.biztonsag.con) || {};
  s.push('!', '!', '!', 'control-plane', '!', ...bannerKonfigSorok(r), '!', 'line con 0', ...vonalSorok(r, con),
    ...(con.jelszo ? [` password ${jelszoSzoveg(r, con.jelszo)}`] : []),
    ...(con.login ? [con.login === 'local' ? ' login local' : ' login'] : []), ' transport input none', ' stopbits 1',
    'line aux 0', ' stopbits 1', ...vtyKonfigSorok(r), '!', '!', 'end');
  return s;
}

/** Az interfész OSPF-sorai a futó konfigurációban (ip ospf … / ipv6 ospf …). */
function ospfInterfeszSorok(o, elo) {
  const s = [];
  if (elo === 'ip') {
    if (o.hitelesites === 'md5') s.push(' ip ospf authentication message-digest');
    else if (o.hitelesites === 'egyszeru') s.push(' ip ospf authentication');
    else if (o.hitelesites === 'null') s.push(' ip ospf authentication null');
    if (o.jelszo) s.push(` ip ospf authentication-key ${o.jelszo}`);
    for (const k of Object.keys(o.kulcsok).map(Number).sort((a, b) => a - b)) s.push(` ip ospf message-digest-key ${k} md5 ${o.kulcsok[k]}`);
  }
  if (o.halozatTipus) s.push(` ${elo} ospf network ${o.halozatTipus}`);
  if (o.hello) s.push(` ${elo} ospf hello-interval ${o.hello}`);
  if (o.dead) s.push(` ${elo} ospf dead-interval ${o.dead}`);
  if (o.prioritas !== 1) s.push(` ${elo} ospf priority ${o.prioritas}`);
  if (o.folyamat !== null) s.push(` ${elo} ospf ${o.folyamat} area ${o.terulet}`);
  if (o.koltseg) s.push(` ${elo} ospf cost ${o.koltseg}`);
  return s;
}

/** A router ospf / ipv6 router ospf blokk. */
function ospfFolyamatSorok(o, fej) {
  const s = [`${fej} ${o.folyamat}`];
  if (o.routerId) s.push(` router-id ${o.routerId}`);
  if (o.referencia !== 100) s.push(` auto-cost reference-bandwidth ${o.referencia}`);
  if (o.passzivAlap) {
    s.push(' passive-interface default');
    for (const p of o.nemPassziv) s.push(` no passive-interface ${p}`);
  } else {
    for (const p of o.passziv) s.push(` passive-interface ${p}`);
  }
  for (const [T, t] of Object.entries(o.teruletek || {}).sort((a, b) => a[0] - b[0])) {
    if (t.tipus) s.push(` area ${T} ${t.tipus}${t.nssaAlap && t.tipus === 'nssa' ? ' default-information-originate' : ''}${t.nincsOsszegzes ? ' no-summary' : ''}`);
    if (t.alapKoltseg !== 1) s.push(` area ${T} default-cost ${t.alapKoltseg}`);
    for (const x of t.tartomanyok) {
      const [c, h] = x.prefix.split('/');
      const hol = fej === 'router ospf' ? `${c} ${maszkSzoveg(Number(h))}` : x.prefix;
      s.push(` area ${T} range ${hol}${x.nemHirdet ? ' not-advertise' : ''}${x.koltseg ? ` cost ${x.koltseg}` : ''}`);
    }
    for (const rid of t.virtualLink) s.push(` area ${T} virtual-link ${rid}`);
  }
  for (const mit of ['connected', 'static']) {
    const u = (o.ujraeloszt || {})[mit];
    if (u) s.push(` redistribute ${mit}${u.metrika !== null && u.metrika !== undefined ? ` metric ${u.metrika}` : ''}${fej === 'router ospf' ? ' subnets' : ''}`);
  }
  for (const x of o.kulsoOsszegzes || []) {
    const [c, h] = x.split('/');
    s.push(fej === 'router ospf' ? ` summary-address ${c} ${maszkSzoveg(Number(h))}` : ` summary-prefix ${x}`);
  }
  for (const n of o.halozatok || []) s.push(` network ${n.cim} ${n.wildcard} area ${n.terulet}`);
  if (o.alapUtvonal) s.push(` default-information originate${o.alapUtvonal === 'always' ? ' always' : ''}`);
  if (o.maxUtak !== 4) s.push(` maximum-paths ${o.maxUtak}`);
  s.push('!');
  return s;
}

export function showRunningConfigRouter(r) {
  const torzs = routerKonfiguracio(r);
  const bajt = torzs.reduce((o, sor) => o + sor.length + 1, 0);
  return ['Building configuration...', '', `Current configuration : ${bajt} bytes`, ...torzs, ''];
}

export { maszkSzoveg, prefixHossz, halozatSzam, ipv6Elemez };
