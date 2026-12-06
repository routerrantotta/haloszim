/**
 * A BGP show-parancsainak kimenetei (IOS XE 16 jellegű forma):
 *   show ip bgp, show ip bgp <hálózat>, show ip bgp summary, show ip bgp neighbors [<cím>
 *   [advertised-routes | routes | received-routes]], a show ip protocols BGP-része, és a
 *   running-config router bgp blokkja.
 *
 * A forma (oszlopok, sorrend, behúzás) a nyilvános forrásokban látható valódi kimeneteket követi –
 * lásd docs/forrasok.md. A memóriahasználati sorok számai a bejegyzések számából vannak számolva
 * (a valódi eszköz bájtszámai verziónként mások).
 */

import { ipSzam, ipSzoveg, osztalyos, maszkSzoveg, prefixHossz } from '../../../mag/ip.js';
import {
  bgpKonfig, bgpAllapot, bgpSzomszedok, bgpTabla, bgpHirdetett, bgpKapott, ALAP_HOLD, ALAP_KEEPALIVE, SAJAT_SULY,
} from '../../../mag/bgp.js';
import { kor } from './router.js';

const STATUSZ_FEJ = [
  'Status codes: s suppressed, d damped, h history, * valid, > best, i - internal, ',
  '              r RIB-failure, S Stale, m multipath, b backup-path, f RT-Filter, ',
  '              x best-external, a additional-path, c RIB-compressed, ',
  '              t secondary path, L long-lived-stale,',
  'Origin codes: i - IGP, e - EGP, ? - incomplete',
  'RPKI validation codes: V valid, I invalid, N Not found',
  '',
  '     Network          Next Hop            Metric LocPrf Weight Path',
];

/** A hálózat a táblában: osztályos maszknál maszk nélkül (192.168.1.0), egyébként /hossz-szal. */
export function halozatIr(halozat, hossz) {
  const o = osztalyos(halozat);
  if (o.halozat === halozat && o.hossz === hossz) return ipSzoveg(halozat);
  return `${ipSzoveg(halozat)}/${hossz}`;
}

/** Egy út sora a táblában. */
function utSor(u, elsoSor, halozatSzoveg) {
  const st = ` ${u.ribHiba ? 'r' : u.ervenyes ? '*' : ' '}${u.legjobb ? '>' : ' '}${u.fajta === 'ibgp' ? 'i' : ' '} `;
  const halo = elsoSor ? halozatSzoveg : '';
  const metrika = u.med === undefined ? '' : String(u.med);
  const lp = u.localPref !== undefined ? String(u.localPref) : u.fajta === 'ibgp' ? '100' : '';
  const suly = u.honnan === null ? SAJAT_SULY : 0;
  const ut = [...u.asPath, u.origin].join(' ');
  // Hosszú hálózatnév esetén a valódi eszköz új sorba tördel; itt a 17 karakterbe a /30-as is belefér.
  return `${st}${halo.padEnd(17)}${u.kovetkezo.padEnd(20)}${metrika.padStart(6)} ${lp.padStart(6)} ${String(suly).padStart(6)} ${ut}`;
}

function most(r) {
  return r.halozat ? r.halozat.ora.ido : 0;
}

function tablaSorok(bejegyzesek) {
  const s = [];
  for (const b of bejegyzesek) {
    const nev = halozatIr(b.halozat, b.hossz);
    b.utak.forEach((u, i) => s.push(utSor(u, i === 0, nev)));
  }
  return s;
}

/** show ip bgp */
export function showIpBgp(r) {
  const a = bgpAllapot(r);
  if (!a.fut) return [];
  const t = bgpTabla(r);
  if (!t.length) return [];
  return [`BGP table version is ${a.verzio}, local router ID is ${a.rid}`, ...STATUSZ_FEJ, ...tablaSorok(t)];
}

/** show ip bgp <hálózat> [<maszk>] – egy bejegyzés minden útja részletesen. */
export function showIpBgpHalozat(r, cim, maszk) {
  const a = bgpAllapot(r);
  if (!a.fut) return ['% BGP not active'];
  const t = bgpTabla(r);
  const n = ipSzam(cim);
  let b;
  if (maszk) b = t.find((x) => x.halozat === n && x.hossz === prefixHossz(maszk));
  else {
    // Maszk nélkül: a leghosszabb egyező előtag (mint a valódi eszközön).
    for (const x of t) {
      const h = x.hossz;
      const m = h === 0 ? 0 : ((0xffffffff << (32 - h)) >>> 0);
      if (((n & m) >>> 0) === x.halozat && (!b || h > b.hossz)) b = x;
    }
  }
  if (!b) return ['% Network not in table'];
  const legjobbIdx = b.utak.findIndex((u) => u.legjobb);
  const s = [
    `BGP routing table entry for ${ipSzoveg(b.halozat)}/${b.hossz}, version ${a.verzio}`,
    `Paths: (${b.utak.length} available, ${legjobbIdx >= 0 ? `best #${legjobbIdx + 1}` : 'no best path'}, table default)`,
  ];
  const hirdetett = bgpSzomszedok(r).filter((n) => n.allapot === 'Established' && bgpHirdetett(r, n.kulcs).some((x) => x.kulcs === b.kulcs));
  if (hirdetett.length) s.push('  Advertised to update-groups:', '     1');
  else s.push('  Not advertised to any peer');
  for (const u of b.utak) {
    s.push('  Refresh Epoch 1');
    if (u.honnan === null) {
      s.push('  Local', `    0.0.0.0 from 0.0.0.0 (${a.rid})`);
      s.push(`      Origin IGP, metric ${u.med || 0}, localpref 100, weight ${SAJAT_SULY}, valid, sourced, local${u.legjobb ? ', best' : ''}`);
    } else {
      s.push(`  ${u.asPath.join(' ')}`, `    ${u.kovetkezo} from ${u.cim} (${u.rid})`);
      const reszek = [`Origin ${u.origin === 'i' ? 'IGP' : u.origin === 'e' ? 'EGP' : 'incomplete'}`];
      if (u.med !== undefined) reszek.push(`metric ${u.med}`);
      reszek.push(`localpref ${u.localPref === undefined ? 100 : u.localPref}`, u.ervenyes ? 'valid' : 'inaccessible', u.fajta === 'ibgp' ? 'internal' : 'external');
      if (u.legjobb) reszek.push('best');
      s.push(`      ${reszek.join(', ')}`);
    }
    s.push(`      rx pathid: 0, tx pathid: ${u.legjobb ? '0x0' : '0'}`);
  }
  return s;
}

/** Az Up/Down oszlop: mióta van fent / mióta van lent; „never”, ha még soha nem volt fent. */
function fenLent(n) {
  if (n.allapot === 'Established') return kor(n.ido - n.fel);
  if (n.le === null) return 'never';
  return kor(n.ido - n.le);
}

/** show ip bgp summary */
export function showIpBgpSummary(r) {
  const a = bgpAllapot(r);
  const cfg = bgpKonfig(r);
  if (!cfg) return ['% BGP not active'];
  const t = bgpTabla(r);
  const utDb = t.reduce((x, b) => x + b.utak.length, 0);
  const attrDb = new Set(t.flatMap((b) => b.utak.map((u) => `${u.asPath.join(' ')}|${u.kovetkezo}`))).size;
  const asDb = new Set(t.flatMap((b) => b.utak.filter((u) => u.asPath.length).map((u) => u.asPath.join(' ')))).size;
  const legjobbDb = t.filter((b) => b.utak.some((u) => u.legjobb)).length;
  const mem = t.length * 248 + utDb * 136 + attrDb * 280 + asDb * 24;
  const s = [
    `BGP router identifier ${a.rid || '0.0.0.0'}, local AS number ${cfg.as}`,
    `BGP table version is ${a.verzio}, main routing table version ${a.verzio}`,
  ];
  if (t.length) {
    s.push(
      `${t.length} network entries using ${t.length * 248} bytes of memory`,
      `${utDb} path entries using ${utDb * 136} bytes of memory`,
      `${attrDb}/${legjobbDb} BGP path/bestpath attribute entries using ${attrDb * 280} bytes of memory`,
      `${asDb} BGP AS-PATH entries using ${asDb * 24} bytes of memory`,
      '0 BGP route-map cache entries using 0 bytes of memory',
      '0 BGP filter-list cache entries using 0 bytes of memory',
      `BGP using ${mem} total bytes of memory`,
      `BGP activity ${t.length}/0 prefixes, ${utDb}/0 paths, scan interval 60 secs`,
    );
  }
  s.push('', 'Neighbor        V           AS MsgRcvd MsgSent   TblVer  InQ OutQ Up/Down  State/PfxRcd');
  for (const n of bgpSzomszedok(r)) {
    // Élő kapcsolatnál a kapott hálózatok száma (jobbra igazítva), egyébként az állapot neve.
    const allapot = n.leallitva ? 'Idle (Admin)' : n.allapot === 'Established' ? String(n.elotag).padStart(8) : n.allapot;
    const tbl = n.allapot === 'Established' ? a.verzio : 1;
    s.push(`${n.cim.padEnd(16)}4${String(n.remoteAs).padStart(13)}${String(n.kapottDb).padStart(8)}${String(n.kuldott).padStart(8)}`
      + `${String(tbl).padStart(9)}${'0'.padStart(5)}${'0'.padStart(5)} ${fenLent(n).padEnd(8)} ${allapot}`.trimEnd());
  }
  return s;
}

/** show ip bgp neighbors [<cím>] – rövidített, a lényeges sorokkal. */
export function showIpBgpNeighbors(r, cim = null) {
  const a = bgpAllapot(r);
  const cfg = bgpKonfig(r);
  if (!cfg) return ['% BGP not active'];
  const lista = bgpSzomszedok(r).filter((n) => !cim || n.cim === cim);
  if (cim && !lista.length) return ['% No such neighbor or address family'];
  const s = [];
  for (const n of lista) {
    const ido = n.ido;
    s.push(`BGP neighbor is ${n.cim},  remote AS ${n.remoteAs}, ${n.fajta === 'ibgp' ? 'internal' : 'external'} link`);
    if (n.leiras) s.push(` Description: ${n.leiras}`);
    s.push(`  BGP version 4, remote router ID ${n.allapot === 'Established' ? n.remoteRid : '0.0.0.0'}`);
    if (n.leallitva) s.push('  BGP state = Idle, Administratively shut down');
    else s.push(`  BGP state = ${n.allapot}${n.allapot === 'Established' ? `, up for ${kor(ido - n.fel)}` : ''}`);
    if (n.allapot === 'Established') {
      s.push(`  Last read ${kor(ido - n.utolsoOlvas)}, last write ${kor(ido - n.utolsoIr)}, hold time is ${ALAP_HOLD}, keepalive interval is ${ALAP_KEEPALIVE} seconds`);
      s.push('  Neighbor sessions:', '    1 active, is not multisession capable (disabled)');
    } else {
      s.push(`  Last read never, last write never, hold time is ${ALAP_HOLD}, keepalive interval is ${ALAP_KEEPALIVE} seconds`);
    }
    const st = n.stat;
    const sor = (nev, x) => `    ${nev.padEnd(15)}${String(x[0]).padStart(10)}${String(x[1]).padStart(11)}`;
    const ossz = [0, 1].map((i) => st.open[i] + st.notification[i] + st.update[i] + st.keepalive[i]);
    s.push('  Message statistics:', '    InQ depth is 0', '    OutQ depth is 0', '',
      '                         Sent       Rcvd',
      sor('Opens:', st.open), sor('Notifications:', st.notification), sor('Updates:', st.update),
      sor('Keepalives:', st.keepalive), sor('Route Refresh:', [0, 0]), sor('Total:', ossz), '');
    s.push(' For address family: IPv4 Unicast', `  Session: ${n.cim}`,
      `  BGP table version ${a.verzio}, neighbor version ${n.allapot === 'Established' ? a.verzio : 1}/0`, '  Output queue size : 0',
      '                                 Sent       Rcvd', '  Prefix activity:               ----       ----',
      `    Prefixes Current:       ${String(n.hirdetettDb).padStart(10)}${String(n.elotag).padStart(11)}`, '');
    s.push(`  Connections established ${n.felepulesek}; dropped ${n.flapok}`);
    s.push(`  Last reset ${n.le === null ? 'never' : `${kor(ido - n.le)}, due to ${n.utolsoOk}`}`);
    if (n.allapot === 'Established') {
      s.push(`Local host: ${n.helyiCim}, Local port: 179`, `Foreign host: ${n.cim}, Foreign port: ${30000 + (ipSzam(n.cim) % 20000)}`);
    }
    s.push('[Szimulátor] A kimenet rövidített: a valódi eszköz ennél sokkal több sort ír (időzítők, képességek, TCP-adatok).', '');
  }
  return s;
}

/** show ip bgp neighbors <cím> advertised-routes | routes | received-routes */
export function showIpBgpNeighborUtak(r, cim, mit) {
  const a = bgpAllapot(r);
  const n = bgpSzomszedok(r).find((x) => x.cim === cim);
  if (!n) return ['% No such neighbor or address family'];
  if (mit === 'received-routes') return [`% Inbound soft reconfiguration not enabled on ${cim}`];
  const tabla = bgpTabla(r);
  let utak;
  if (mit === 'advertised-routes') {
    // A kihirdetett utak a SAJÁT táblánk szerinti alakban (a mi AS-ünk még nincs előttük).
    utak = bgpHirdetett(r, n.kulcs).map((h) => {
      const b = tabla.find((x) => x.kulcs === h.kulcs);
      if (b) return { ...b.utak[0], legjobb: true };
      return { ...h, asPath: n.fajta === 'ebgp' ? h.asPath.slice(1) : h.asPath, kovetkezo: '0.0.0.0', honnan: null, ervenyes: true, legjobb: true, fajta: 'sajat' };
    });
  } else {
    utak = bgpKapott(r, n.kulcs).map((u) => {
      const b = tabla.find((x) => x.kulcs === u.kulcs);
      const sajat = b && b.utak.find((x) => x.honnan === n.kulcs);
      return { ...u, ervenyes: sajat ? sajat.ervenyes : true, legjobb: !!(sajat && sajat.legjobb) };
    });
  }
  if (!utak.length) return [];
  const s = [`BGP table version is ${a.verzio}, local router ID is ${a.rid}`, ...STATUSZ_FEJ];
  for (const u of utak) s.push(utSor(u, true, halozatIr(u.halozat, u.hossz)));
  s.push('', `Total number of prefixes ${utak.length} `);
  return s;
}

/** A show ip protocols BGP-része. */
export function ipProtocolsBgp(r) {
  const cfg = bgpKonfig(r);
  if (!cfg || r.gyarto === 'mikrotik') return [];
  const szomszedok = bgpSzomszedok(r);
  const s = [
    `Routing Protocol is "bgp ${cfg.as}"`,
    '  Outgoing update filter list for all interfaces is not set',
    '  Incoming update filter list for all interfaces is not set',
    '  IGP synchronization is disabled',
    '  Automatic route summarization is disabled',
  ];
  if (szomszedok.length) {
    s.push('  Neighbor(s):', '    Address          FiltIn FiltOut DistIn DistOut Weight RouteMap');
    for (const n of szomszedok) s.push(`    ${n.cim}`);
  }
  s.push('  Maximum path: 1', '  Routing Information Sources:', '    Gateway         Distance      Last Update');
  for (const n of szomszedok) {
    if (n.allapot !== 'Established' || !n.utolsoFrissites) continue;
    s.push(`    ${n.cim.padEnd(16)}${String(n.fajta === 'ibgp' ? 200 : 20).padStart(8)}      ${kor(n.ido - n.utolsoFrissites)}`);
  }
  s.push('  Distance: external 20 internal 200 local 200', '');
  return s;
}

/** show route-map */
export function showRouteMap(r) {
  const s = [];
  for (const [nev, lista] of Object.entries(r.routeMaps || {})) {
    for (const b of lista) {
      s.push(`route-map ${nev}, ${b.muvelet}, sequence ${b.sorszam}`, '  Match clauses:');
      if (b.prefixListak?.length) s.push(`    ip address prefix-lists: ${b.prefixListak.join(' ')} `);
      if (b.asPathok?.length) s.push(`    as-path (as-path filter): ${b.asPathok.join(' ')} `);
      s.push('  Set clauses:');
      if (b.prepend?.length) s.push(`    as-path prepend ${b.prepend.join(' ')}`);
      if (b.localPref !== null) s.push(`    local-preference ${b.localPref}`);
      if (b.med !== null && b.med !== undefined) s.push(`    metric ${b.med}`);
      s.push('  Policy routing matches: 0 packets, 0 bytes');
    }
  }
  return s;
}

const prefixSor = (e) => `seq ${e.sorszam} ${e.muvelet} ${ipSzoveg(e.halozat)}/${e.hossz}${e.ge !== null ? ` ge ${e.ge}` : ''}${e.le !== null ? ` le ${e.le}` : ''}`;

/** show ip prefix-list */
export function showPrefixList(r) {
  return Object.entries(r.prefixListak || {}).flatMap(([nev, lista]) => [
    `ip prefix-list ${nev}: ${lista.length} entries`, ...lista.map((e) => `   ${prefixSor(e)}`),
  ]);
}

/** show ip as-path-access-list */
export function showAsPathListak(r) {
  return Object.entries(r.asPathListak || {}).flatMap(([szam, lista]) => [
    `AS path access list ${szam}`, ...lista.map((e) => `    ${e.muvelet} ${e.minta}`),
  ]);
}

/** A running-config szűrői: as-path listák, prefix-listák, route-mapek. */
export function routeMapKonfigSorok(r) {
  const s = [];
  for (const [szam, lista] of Object.entries(r.asPathListak || {})) {
    for (const e of lista) s.push(`ip as-path access-list ${szam} ${e.muvelet} ${e.minta}`);
  }
  if (s.length) s.push('!');
  const pl = Object.entries(r.prefixListak || {}).flatMap(([nev, lista]) => lista.map((e) => `ip prefix-list ${nev} ${prefixSor(e)}`));
  if (pl.length) s.push(...pl, '!');
  for (const [nev, lista] of Object.entries(r.routeMaps || {})) {
    for (const b of lista) {
      s.push(`route-map ${nev} ${b.muvelet} ${b.sorszam}`);
      if (b.prefixListak?.length) s.push(` match ip address prefix-list ${b.prefixListak.join(' ')}`);
      if (b.asPathok?.length) s.push(` match as-path ${b.asPathok.join(' ')}`);
      if (b.prepend?.length) s.push(` set as-path prepend ${b.prepend.join(' ')}`);
      if (b.localPref !== null) s.push(` set local-preference ${b.localPref}`);
      if (b.med !== null && b.med !== undefined) s.push(` set metric ${b.med}`);
      s.push('!');
    }
  }
  return s;
}

/** A running-config router bgp blokkja. */
export function bgpKonfigSorok(r) {
  const b = r.bgp;
  if (!b) return [];
  const s = [`router bgp ${b.as}`];
  if (b.routerId) s.push(` bgp router-id ${b.routerId}`);
  if (b.naplo !== false) s.push(' bgp log-neighbor-changes');
  for (const n of b.halozatok) {
    const o = osztalyos(ipSzam(n.cim));
    s.push(o.hossz === n.hossz && o.halozat === ipSzam(n.cim) ? ` network ${n.cim}` : ` network ${n.cim} mask ${maszkSzoveg(n.hossz)}`);
  }
  for (const n of b.szomszedok) {
    s.push(` neighbor ${n.cim} remote-as ${n.remoteAs}`);
    if (n.leiras) s.push(` neighbor ${n.cim} description ${n.leiras}`);
    if (n.updateSource) s.push(` neighbor ${n.cim} update-source ${n.updateSource}`);
    if (n.nextHopSelf) s.push(` neighbor ${n.cim} next-hop-self`);
    if (n.routeMapBe) s.push(` neighbor ${n.cim} route-map ${n.routeMapBe} in`);
    if (n.routeMapKi) s.push(` neighbor ${n.cim} route-map ${n.routeMapKi} out`);
    if (n.leallitva) s.push(` neighbor ${n.cim} shutdown`);
  }
  s.push('!');
  return s;
}
