import { ctLista } from '../../mag/tuzfal.js';
/**
 * Junos-szerű router-kimenetek (show route, show ospf …, ping, traceroute).
 * A formák emlékezetből készültek: docs/forrasok.md (ellenőrizendő).
 */
import { fhrpLeiras } from '../../mag/fhrp.js';
import { tabla4, tabla6, portFent, portLinkLocal } from '../../mag/utvonal.js';
import { ospfAllapot, ospfAdatbazis, ospfVlinkek, szomszedSzerep, halozatTipus, koltseg, idokozok, lsaKor, lsaOsszeg, ospfBeall } from '../../mag/ospf.js';
import { ipSzam, ipSzoveg, halozatSzam, prefixHossz } from '../../mag/ip.js';
import { ipv6Elemez, ipv6Szoveg, ipv6Halozat } from '../../mag/ipv6.js';
import { logikaiNev } from '../../modell/junos-router.js';
import { bgpBejegyzes, bgpSzomszedok, bgpTabla, bgpHirdetett, bgpKapott, bgpAllapot } from '../../mag/bgp.js';

const v6Sz = (c) => ipv6Szoveg(c).toLowerCase();

// ---------------------------------------------------------------------------
// show route
// ---------------------------------------------------------------------------

function preferencia(e) {
  if (e.kod === 'C' || e.kod === 'L') return ['Direct', 0];
  if (e.kod === 'S' && e.ad === 12) return ['Access-internal', 12]; // DHCP-ből tanult alapútvonal
  if (e.kod === 'S') return ['Static', e.ad];
  if (e.kod === 'B') return ['BGP', 170];
  const nev = e.kod === 'O' ? 'OSPF' : e.kod === 'R' ? 'RIP' : e.kod;
  if (e.kod === 'L') return ['Local', 0];
  return [nev, e.kod === 'R' ? 100 : e.alKod === 'E2' || e.alKod === 'N2' ? 150 : 10];
}

/** Egy útvonal következő ugrásainak sorai. */
function ugrasSorok(e, cs, aktiv) {
  if (e.kod === 'L') return [`                       Local via ${logikaiNev(e.utak[0].port)}`];
  return e.utak.map((u, i) => {
    const jel = aktiv && i === 0 ? '>' : ' ';
    if (u.port === 'Null0') return `                    ${jel}  Discard`;
    const kov = u.kovetkezo === null || u.kovetkezo === undefined ? '' : `to ${cs === 4 ? ipSzoveg(u.kovetkezo) : v6Sz(u.kovetkezo)} `;
    return `                    ${jel}  ${kov}${u.port ? `via ${logikaiNev(u.port)}` : ''}`.trimEnd();
  });
}

/** Melyik interfészen érhető el a cím közvetlenül (a tartalék útvonalak kiírásához). */
function kozvetlen(tabla, cs, cim) {
  const talal = tabla.filter((x) => x.kod === 'C' && illik(cs, cim, x.halozat, x.hossz));
  return talal.length ? talal[0].utak[0].port : null;
}

function illik(cs, cim, halozat, hossz) {
  if (cs === 4) return halozatSzam(cim, hossz) === halozat;
  return ipv6Szoveg(ipv6Halozat(cim, hossz)) === ipv6Szoveg(halozat);
}

function bejegyzesek(r, cs) {
  const tabla = cs === 4 ? tabla4(r) : tabla6(r);
  const celok = new Map();
  const kulcs = (halozat, hossz) => `${cs === 4 ? ipSzoveg(halozat) : v6Sz(halozat)}/${hossz}`;
  for (const e of tabla) {
    const k = kulcs(e.halozat, e.hossz);
    if (!celok.has(k)) celok.set(k, { halozat: e.halozat, hossz: e.hossz, utak: [] });
    const [nev, pref] = preferencia(e);
    // Rekurzív statikus útvonalnál a kimenő interfész a következő ugrás alapján íródik ki.
    const utak = e.kod === 'S' ? e.utak.map((u) => (u.port ? u : { ...u, port: kozvetlen(tabla, cs, u.kovetkezo) })) : e.utak;
    celok.get(k).utak.push({ nev: e.kod === 'L' ? 'Local' : nev, pref, aktiv: true, e: { ...e, utak } });
  }
  // A nem aktív (tartalék) statikus útvonalak is látszanak a céljuk alatt.
  for (const s of (cs === 4 ? r.statikus : r.statikus6) || []) {
    if (s.monitor || s.dhcp || !s.kovetkezo) continue;
    const [c, h] = cs === 4 ? [s.halozat, prefixHossz(s.maszk)] : s.prefix.split('/');
    const halozat = cs === 4 ? ipSzam(c) : ipv6Elemez(c);
    const hossz = Number(h);
    const gw = cs === 4 ? ipSzam(s.kovetkezo) : ipv6Elemez(s.kovetkezo);
    const k = kulcs(halozat, hossz);
    const cel = celok.get(k);
    const aktivE = cel && cel.utak.some((u) => u.nev === 'Static' && u.pref === s.ad
      && u.e.utak.some((x) => String(x.kovetkezo) === String(gw)));
    if (aktivE) continue;
    const port = s.interfesz || kozvetlen(tabla, cs, gw);
    if (!port) continue;
    const p = r.portok.find((x) => x.nev === port);
    if (!p || !portFent(p)) continue;
    if (!cel) celok.set(k, { halozat, hossz, utak: [] });
    celok.get(k).utak.push({ nev: 'Static', pref: s.ad, aktiv: false, e: { kod: 'S', utak: [{ port, kovetkezo: gw }] } });
  }
  return [...celok.entries()];
}

function tablaSorok(r, cs, { protokoll, cim }) {
  let lista = bejegyzesek(r, cs);
  const nevek = { static: 'Static', ospf: 'OSPF', ospf3: 'OSPF', bgp: 'BGP', direct: 'Direct', rip: 'RIP', ripng: 'RIP' };
  if (protokoll) lista = lista.map(([k, c]) => [k, { ...c, utak: c.utak.filter((u) => u.nev === nevek[protokoll]) }]).filter(([, c]) => c.utak.length);
  if (cim !== undefined) {
    const x = cs === 4 ? ipSzam(cim) : ipv6Elemez(cim);
    const talal = lista.filter(([, c]) => illik(cs, x, c.halozat, c.hossz)).sort((a, b) => b[1].hossz - a[1].hossz);
    lista = talal.slice(0, 1);
  }
  if (!lista.length) return [];
  const db = lista.reduce((n, [, c]) => n + c.utak.length, 0);
  const ki = ['', `${cs === 4 ? 'inet.0' : 'inet6.0'}: ${lista.length} destinations, ${db} routes (${lista.length} active, 0 holddown, 0 hidden)`,
    '+ = Active Route, - = Last Active, * = Both', ''];
  for (const [k, c] of lista) {
    c.utak.sort((a, b) => b.aktiv - a.aktiv || a.pref - b.pref);
    c.utak.forEach((u, i) => {
      const cimke = `${u.aktiv ? '*' : ' '}[${u.nev}/${u.pref}]`;
      let metrika = u.nev === 'OSPF' ? `, metric ${u.e.metrika}` : '';
      if (u.nev === 'BGP') {
        const b = bgpBejegyzes(r, `${ipSzoveg(c.halozat)}/${c.hossz}`);
        const j = b && b.utak.find((x) => x.legjobb);
        if (j) metrika = `${j.med !== undefined ? `, MED ${j.med}` : ''}, localpref ${j.localPref ?? 100}, AS path: ${[...j.asPath, 'I'].join(' ')}`;
      }
      ki.push(`${(i === 0 ? k : '').padEnd(19)}${cimke}${metrika}`);
      ki.push(...ugrasSorok(u.e, cs, u.aktiv));
    });
  }
  return ki;
}

export function showRoute(r, { protokoll, tabla, cim } = {}) {
  const csaladok = tabla ? [tabla === 'inet.0' ? 4 : 6]
    : protokoll === 'ospf' || protokoll === 'bgp' ? [4] : protokoll === 'ospf3' ? [6]
      : cim !== undefined ? [cim.includes(':') ? 6 : 4]
        : r.ipv6Routing ? [4, 6] : [4];
  return csaladok.flatMap((cs) => tablaSorok(r, cs, { protokoll, cim }));
}

// ---------------------------------------------------------------------------
// show interfaces terse, show arp
// ---------------------------------------------------------------------------

export function showTerse(r) {
  const ki = ['Interface               Admin Link Proto    Local                 Remote'];
  for (const p of r.portok) {
    const szulo = p.al ? r.portok.find((x) => x.nev === p.szulo) : null;
    const admin = p.leallitva || (szulo && szulo.leallitva) ? 'down' : 'up';
    const link = portFent(p) ? 'up' : 'down';
    const sor = (nev, proto = '', cim = '') => ki.push(`${nev.padEnd(24)}${admin.padEnd(6)}${link.padEnd(5)}${proto.padEnd(9)}${cim}`.trimEnd());
    const cimek = [];
    if (p.ip) cimek.push(['inet', `${p.ip}/${prefixHossz(p.maszk)}`]);
    if (p.ipv6Be) {
      for (const x of p.ipv6) cimek.push(['inet6', `${x.cim.toLowerCase()}/${x.hossz}`]);
      const ll = portLinkLocal(p);
      if (ll) cimek.push(['inet6', `${v6Sz(ll)}/64`]);
    }
    if (!p.al && p.tipus !== 'Loopback') sor(p.nev);
    if (!cimek.length && !p.al) continue;
    const nev = logikaiNev(p.nev);
    if (!cimek.length) sor(nev);
    cimek.forEach(([proto, cim], i) => {
      if (i === 0) sor(nev, proto, cim);
      else ki.push(`${' '.repeat(35)}${proto.padEnd(9)}${cim}`);
    });
  }
  return ki;
}

export function showArp(r) {
  const ki = ['MAC Address       Address         Name                      Interface               Flags'];
  const sorok = Object.entries(r.arpTabla);
  for (const [ip, b] of sorok) {
    const mac = b.mac.toLowerCase().match(/../g).join(':');
    ki.push(`${mac.padEnd(18)}${ip.padEnd(16)}${ip.padEnd(26)}${logikaiNev(b.port).padEnd(24)}none`);
  }
  ki.push(`Total entries: ${sorok.length}`);
  return ki;
}

// ---------------------------------------------------------------------------
// show ospf / ospf3
// ---------------------------------------------------------------------------

const ALLAPOT = { DOWN: 'Down', INIT: 'Init', '2WAY': '2Way', EXSTART: 'ExStart', EXCHANGE: 'Exchange', LOADING: 'Loading', FULL: 'Full' };
const IFALLAPOT = { DR: 'DR', BDR: 'BDR', DROTHER: 'DRother', P2P: 'PtToPt', WAITING: 'Waiting', LOOPBACK: 'DR', DOWN: 'Down' };
const pontos = (n) => ipSzoveg(n >>> 0);
const nemFut = (cs) => [`${cs === 4 ? 'OSPF' : 'OSPFv3'} instance is not running`];

export function showOspfSzomszed(r, cs) {
  const a = ospfAllapot(r, cs);
  if (!a.fut) return nemFut(cs);
  const most = r.halozat ? r.halozat.ora.ido : 0;
  const sorok = [];
  for (const I of a.ifek) for (const n of I.szomszedok) sorok.push({ I, n, hatra: Math.max(0, Math.round((n.deadLejar - most) / 1000)) });
  const vl = ospfVlinkek(r, cs);
  if (cs === 4) {
    const ki = ['Address          Interface              State           ID               Pri  Dead'];
    for (const { I, n, hatra } of sorok) {
      ki.push(`${n.cim.padEnd(17)}${logikaiNev(I.port).padEnd(23)}${ALLAPOT[n.allapot].padEnd(16)}${n.rid.padEnd(17)}${String(n.prioritas).padStart(3)}${String(hatra).padStart(6)}`);
    }
    for (const v of vl) ki.push(`${'-'.padEnd(17)}${`vl-${v.rid}`.padEnd(23)}${'Full'.padEnd(16)}${v.rid.padEnd(17)}${'0'.padStart(3)}${'-'.padStart(6)}`);
    return ki;
  }
  const ki = ['ID               Interface              State           Pri   Dead'];
  for (const { I, n, hatra } of sorok) {
    ki.push(`${n.rid.padEnd(17)}${logikaiNev(I.port).padEnd(23)}${ALLAPOT[n.allapot].padEnd(16)}${String(n.prioritas).padStart(3)}${String(hatra).padStart(7)}`);
    ki.push(`  Neighbor-address ${String(n.cim).toLowerCase()}`);
  }
  for (const v of vl) ki.push(`${v.rid.padEnd(17)}${`vl-${v.rid}`.padEnd(23)}${'Full'.padEnd(16)}${'0'.padStart(3)}${'-'.padStart(7)}`);
  return ki;
}

export function showOspfInterfesz(r, cs, reszletes) {
  const a = ospfAllapot(r, cs);
  if (!a.fut) return nemFut(cs);
  const o = ospfBeall(r, cs);
  const ki = ['Interface           State   Area            DR ID           BDR ID          Nbrs'];
  for (const I of a.ifek) {
    const p = r.portok.find((x) => x.nev === I.port);
    const dr = I.allapot === 'LOOPBACK' ? a.rid : I.dr ? I.dr.rid : '0.0.0.0';
    ki.push(`${logikaiNev(I.port).padEnd(20)}${(IFALLAPOT[I.allapot] || I.allapot).padEnd(8)}${pontos(I.terulet).padEnd(16)}${dr.padEnd(16)}${(I.bdr ? I.bdr.rid : '0.0.0.0').padEnd(16)}${String(I.szomszedok.length).padStart(4)}`);
    if (!reszletes) continue;
    const t = halozatTipus(p, cs);
    const tipus = t === 'POINT_TO_POINT' ? 'P2P' : 'LAN';
    const cim = cs === 4 ? `Address: ${p.ip}, Mask: ${p.maszk}` : `Address: ${v6Sz(portLinkLocal(p))}`;
    const { hello, dead } = idokozok(p, cs);
    const pb = cs === 4 ? p.ospf : p.ospf6;
    const tt = I.teruletTipus === 'stub' ? 'Stub' : I.teruletTipus === 'nssa' ? 'Stub NSSA' : 'Not Stub';
    ki.push(`  Type: ${tipus}, ${cim}, MTU: ${(cs === 4 ? p.mtu : p.mtu6) || 1500}, Cost: ${koltseg(r, p, cs)}`);
    ki.push(`  Priority: ${pb.prioritas}`);
    ki.push(`  Hello: ${hello}, Dead: ${dead}, ReXmit: 5, ${tt}`);
    if (cs === 4) ki.push(`  Auth type: ${pb.hitelesites === 'md5' ? 'MD5' : pb.hitelesites === 'egyszeru' ? 'Password' : 'None'}`);
    if (o.passziv.includes(p.nev)) ki.push('  Passive interface: nem küld Hellót');
  }
  return ki;
}

const LSA_NEV = { router: 'Router', network: 'Network', osszegzo: 'Summary', asbr: 'ASBRSum', kulso: 'Extern', nssa: 'NSSA', link: 'Link', prefix: 'IntraArPfx' };

export function showOspfAdatbazis(r, cs) {
  const a = ospfAllapot(r, cs);
  if (!a.fut) return nemFut(cs);
  const db = ospfAdatbazis(r, cs);
  const fej = ' Type         ID                    Adv Rtr          Seq          Age  Cksum';
  const sor = (l) => {
    const id = l.tipus === 'network' || l.tipus === 'router' ? l.lsId : String(l.lsId).toLowerCase();
    return `${LSA_NEV[l.tipus].padEnd(12)} ${l.adv === a.rid ? '*' : ' '}${String(id).padEnd(21)} ${l.adv.padEnd(16)} 0x${l.sorszam.toString(16)}  ${String(lsaKor(r, l)).padStart(4)}  ${lsaOsszeg(l)}`;
  };
  const nev = cs === 4 ? 'OSPF' : 'OSPF3';
  const ki = [];
  for (const t of db.teruletek) ki.push('', `    ${nev} database, Area ${pontos(t.terulet)}`, fej, ...t.lsak.map(sor));
  if (db.kulso.length) ki.push('', `    ${nev} AS SCOPE link state database`, fej, ...db.kulso.map(sor));
  return ki;
}

// ---------------------------------------------------------------------------
// show services …
// ---------------------------------------------------------------------------

export function showRpm(r) {
  const ki = [];
  for (const [kulcs, s] of Object.entries(r.slak || {})) {
    const [probe, test] = kulcs.split('/');
    const allapot = s.elerheto === undefined ? 'még nincs eredmény' : s.elerheto ? 'Response received' : 'Request timed out';
    ki.push(`    Owner: ${probe}, Test: ${test}`, `    Target address: ${s.cel}, Probe type: icmp-ping`,
      `    Probe sent: ${s.siker + s.hiba}, Response received: ${s.siker}, Lost: ${s.hiba}`, `    Last probe: ${allapot}`, '');
  }
  return ki.length ? ki : ['[Szimulátor] Nincs beállított RPM-mérés.'];
}

export function showIpMonitoring(r) {
  if (!(r.ipFigyeles || []).length) return ['[Szimulátor] Nincs beállított ip-monitoring szabály.'];
  const ki = [];
  for (const f of r.ipFigyeles) {
    const hibas = Object.entries(r.slak || {}).some(([k, s]) => k.startsWith(`${f.probe}/`) && s.elerheto === false);
    ki.push(`Policy - ${f.nev} (Status: ${hibas ? 'FAIL' : 'PASS'})`, '  RPM Probes:',
      `    Probe name: ${f.probe}, Status: ${hibas ? 'FAIL' : 'PASS'}`, '  Route-Action:',
      `    ${f.cel} next-hop ${f.nh}: ${hibas ? 'APPLIED' : 'NOT APPLIED'}`);
  }
  return ki;
}

// ---------------------------------------------------------------------------
// ping, traceroute
// ---------------------------------------------------------------------------

/** A valódi eszköz Ctrl+C-ig pingel; itt a count (alapból 5) után megáll. */
export function pingFolyamat(r, routerPing, cel, db, forras, { ttl, meret = 56 } = {}) {
  return {
    folyamat: (kiir, kesz) => {
      const h = r.halozat;
      kiir(`PING ${cel} (${cel}): ${meret} data bytes`);
      const idok = [];
      let i = 0;
      const vege = () => {
        const n = idok.length;
        kiir('', `--- ${cel} ping statistics ---`, `${db} packets transmitted, ${n} packets received, ${Math.round(((db - n) / db) * 100)}% packet loss`);
        if (n) kiir(`round-trip min/avg/max = ${Math.min(...idok)}/${Math.round(idok.reduce((a, b) => a + b, 0) / n)}/${Math.max(...idok)} ms`);
        kesz();
      };
      const egy = () => {
        if (i >= db || !h) return vege();
        const seq = i++;
        return routerPing(h, r, cel, (e) => {
          const ms = Math.round(e.keses || 0);
          if (e.fajta === 'valasz') {
            idok.push(ms);
            kiir(`${meret + 8} bytes from ${cel}: icmp_seq=${seq} ttl=${e.ttl || 64} time=${ms} ms`);
          } else if (e.fajta === 'elerhetetlen') kiir(`36 bytes from ${e.kitol || cel}: Destination Host Unreachable`);
          else if (e.fajta === 'ido-lejart') kiir(`36 bytes from ${e.kitol || cel}: Time to live exceeded`);
          h.ora.utemez(e.fajta === 'valasz' ? 1000 : 1, egy);
        }, { varakozas: 1000, forras, ttl });
      };
      egy();
    },
  };
}

export function traceFolyamat(r, routerPing, cel) {
  return {
    folyamat: (kiir, kesz) => {
      const h = r.halozat;
      kiir(`traceroute to ${cel} (${cel}), 30 hops max, 52 byte packets`);
      let ttl = 1;
      let ures = 0;
      const ugras = () => {
        if (!h || ttl > 30) return kesz();
        const valaszok = [];
        const egy = () => routerPing(h, r, cel, (e) => {
          valaszok.push(e);
          if (valaszok.length < 3) return h.ora.utemez(1, egy);
          const jok = valaszok.filter((v) => v.fajta !== 'idotullepes');
          const kitol = jok.length ? jok[0].kitol : '';
          const idok = valaszok.map((v) => (v.fajta === 'idotullepes' ? '*' : `${(v.keses || 0.3).toFixed(3)} ms`)).join('  ');
          kiir(`${String(ttl).padStart(2)}  ${kitol ? `${kitol} (${kitol})  ` : ''}${idok}`);
          ures = jok.length ? 0 : ures + 1;
          if (jok.some((v) => v.fajta === 'valasz' || v.fajta === 'elerhetetlen')) return kesz();
          if (ures >= 5) {
            kiir('[Szimulátor] Több ugrás óta nem jön válasz (megszakítás: Ctrl+C).');
            return kesz();
          }
          ttl++;
          return ugras();
        }, { ttl, varakozas: 1000 });
        return egy();
      };
      ugras();
    },
  };
}

// ---------------------------------------------------------------------------
// BGP
// ---------------------------------------------------------------------------

const nemFutBgp = ['BGP is not running'];
const ido = (mp) => {
  const p = Math.floor(mp / 60);
  return p ? `${p}:${String(mp % 60).padStart(2, '0')}` : String(mp);
};

export function showBgpSummary(r) {
  if (!bgpAllapot(r).fut) return nemFutBgp;
  const lista = bgpSzomszedok(r);
  const tabla = bgpTabla(r);
  const osszes = tabla.reduce((n, t) => n + t.utak.filter((u) => u.honnan !== null).length, 0);
  const aktiv = tabla.filter((t) => t.utak[0].legjobb && t.utak[0].honnan !== null).length;
  const csoportok = new Set((r.bgp.szomszedok || []).map((n) => n.csoport));
  const le = lista.filter((n) => n.allapot !== 'Established').length;
  const ki = [`Threading mode: BGP I/O`, `Groups: ${csoportok.size} Peers: ${lista.length} Down peers: ${le}`,
    'Table          Tot Paths  Act Paths Suppressed    History Damp State    Pending',
    `inet.0 ${String(osszes).padStart(17)}${String(aktiv).padStart(11)}          0          0          0          0`,
    'Peer                     AS      InPkt     OutPkt    OutQ   Flaps Last Up/Dwn State|#Active/Received/Accepted/Damped...'];
  for (const n of lista) {
    const elfogadott = tabla.reduce((db, t) => db + t.utak.filter((u) => u.honnan === n.kulcs).length, 0);
    const act = tabla.filter((t) => t.utak[0].honnan === n.kulcs && t.utak[0].legjobb).length;
    const mp = Math.floor((n.ido - (n.fel ?? n.le ?? 0)) / 1000);
    const allapot = n.allapot === 'Established' ? 'Establ' : n.allapot;
    ki.push(`${n.cim.padEnd(20)}${String(n.remoteAs ?? '-').padStart(7)}${String(n.kapottDb).padStart(11)}${String(n.kuldott).padStart(11)}${'0'.padStart(8)}${String(n.flapok).padStart(8)}${ido(mp).padStart(12)} ${allapot}`);
    if (n.allapot === 'Established') ki.push(`  inet.0: ${act}/${n.elotag}/${elfogadott}/0`);
  }
  return ki;
}

export function showBgpNeighbor(r, cim) {
  if (!bgpAllapot(r).fut) return nemFutBgp;
  const lista = bgpSzomszedok(r).filter((n) => !cim || n.cim === cim);
  if (!lista.length) return ['[Szimulátor] Nincs ilyen BGP-szomszéd.'];
  return lista.flatMap((n) => {
    const b = r.bgp.szomszedok.find((x) => x.cim === n.cim) || {};
    const ki = [`Peer: ${n.cim} AS ${n.remoteAs}   Local: ${n.helyiCim} AS ${n.helyiAs}`,
      `  Group: ${b.csoport}             Routing-Instance: master`,
      `  Type: ${n.fajta === 'ibgp' ? 'Internal' : 'External'}    State: ${n.allapot}`];
    if (b.import) ki.push(`  Import: [ ${b.import} ]`);
    if (b.export) ki.push(`  Export: [ ${b.export} ]`);
    if (n.allapot === 'Established') ki.push(`  Peer ID: ${n.remoteRid}       Local ID: ${n.routerId}`, `  Active prefixes: ${n.elotag}  Advertised prefixes: ${n.hirdetettDb}`);
    ki.push(`  Number of flaps: ${n.flapok}`, '');
    return ki;
  });
}

function bgpLista(utak, cim) {
  if (!utak.length) return [];
  const ki = ['', 'inet.0:', '  Prefix                  Nexthop              MED     Lclpref    AS path'];
  for (const u of utak) {
    const prefix = `${ipSzoveg(u.halozat)}/${u.hossz}`;
    ki.push(`* ${prefix.padEnd(24)}${cim(u).padEnd(21)}${String(u.med ?? '').padEnd(8)}${String(u.localPref ?? '').padEnd(11)}${[...u.asPath, 'I'].join(' ')}`);
  }
  return ki;
}

export function showBgpHirdetett(r, cim) {
  const n = bgpSzomszedok(r).find((x) => x.cim === cim);
  if (!n) return [];
  return bgpLista(bgpHirdetett(r, n.kulcs), (u) => (u.kovetkezo === n.helyiCim ? 'Self' : u.kovetkezo));
}

export function showBgpKapott(r, cim) {
  const n = bgpSzomszedok(r).find((x) => x.cim === cim);
  return n ? bgpLista(bgpKapott(r, n.kulcs), (u) => u.kovetkezo) : [];
}

// ---------- DHCP ----------

const kettosMac = (mac) => mac.match(/../g).join(':');

export function showDhcpKotes(r) {
  const k = Object.entries(r.dhcpKotesek || {});
  const s = ['IP address        Session Id  Hardware address   Expires     State      Interface'];
  k.forEach(([ip, x], i) => {
    const hatra = x.lejar === null || !r.halozat ? 'never' : String(Math.max(0, Math.round((x.lejar - r.halozat.ora.ido) / 1000)));
    s.push(`${ip.padEnd(18)}${String(i + 1).padEnd(12)}${kettosMac(x.mac).padEnd(19)}${hatra.padEnd(12)}BOUND      ${x.port}.0`);
  });
  return s;
}

export function showDhcpStat(r) {
  const s = r.dhcpStat || { discover: 0, offer: 0, request: 0, ack: 0, nak: 0 };
  return [
    'Packets dropped:', '    Total                      0', '',
    'Messages received:', `    DHCPDISCOVER               ${s.discover}`, `    DHCPREQUEST                ${s.request}`, '',
    'Messages sent:', `    DHCPOFFER                  ${s.offer}`, `    DHCPACK                    ${s.ack}`, `    DHCPNAK                    ${s.nak}`,
  ];
}

export function showDhcpKliens(r) {
  const s = ['IP address        Hardware address   State      Interface'];
  for (const p of r.portok.filter((x) => x.dhcpKliens)) {
    s.push(`${(p.ip || '0.0.0.0').padEnd(18)}${kettosMac(p.mac).padEnd(19)}${(p.ip ? 'BOUND' : 'SELECTING').padEnd(11)}${p.nev}.0`);
  }
  return s;
}

export function showFirewall(r) {
  const s = [];
  for (const [nev, termek] of Object.entries(r.junosSzurok || {})) {
    s.push('', `Filter: ${nev}`);
    const sz = termek.filter((t) => t.count);
    if (!sz.length) continue;
    s.push('Counters:', 'Name                                                Bytes              Packets');
    for (const t of sz) s.push(`${t.count.padEnd(40)}${String(t.bajt).padStart(17)}${String(t.talalat).padStart(21)}`);
  }
  return s.length ? s : ['[Szimulátor] Nincs beállított szűrő.'];
}

// ---------- biztonság: zónák, szabályok, NAT ----------

export function showZonak(r) {
  const s = [];
  for (const [nev, z] of Object.entries((r.junosBiztonsag && r.junosBiztonsag.zonak) || {})) {
    s.push('', `Security zone: ${nev}`, `  Interfaces bound: ${z.portok.length}`, '  Interfaces:', ...z.portok.map((p) => `    ${p}.0`));
  }
  return s.length ? s : ['[Szimulátor] Nincs beállított zóna.'];
}

export function showSzabalyok(r) {
  const s = [];
  for (const x of (r.junosBiztonsag && r.junosBiztonsag.szabalyok) || []) {
    s.push(`From zone: ${x.honnan}, To zone: ${x.hova}`, `  Policy: ${x.nev}, State: enabled`,
      `    Source addresses: ${x.forras.join(', ')}`, `    Destination addresses: ${x.cel.join(', ')}`,
      `    Applications: ${x.alkalmazas.join(', ')}`, `    Action: ${x.muvelet}`);
  }
  return s.length ? s : ['[Szimulátor] Nincs beállított szabály: zónák között minden tiltott.'];
}

export function showSession(r) {
  const h = r.halozat;
  const lista = h ? ctLista(h, r) : [];
  const s = [];
  for (const e of lista) {
    s.push(`Session ID: ${e.azon}, Timeout: ${Math.max(0, Math.round((e.lejar - h.ora.ido) / 1000))}, Valid`,
      `  In: ${e.forras}/${e.forrasPort} --> ${e.cel}/${e.celPort};${e.proto}, Pkts: ${e.csomagOda}`,
      `  Out: ${e.cel}/${e.celPort} --> ${e.forras}/${e.forrasPort};${e.proto}, Pkts: ${e.csomagVissza}`);
  }
  s.push(`Total sessions: ${lista.length}`);
  return s;
}

export function showNat(r, fajta) {
  const n = r.junosNat || { statikus: [], cel: [], forras: [] };
  if (fajta === 'static') {
    const s = [`Total static-nat rules: ${n.statikus.length}`];
    for (const x of n.statikus) s.push('', `Static NAT rule: ${x.nev}     Rule-set: ${x.rs}`, `  From zone              : ${x.zona}`, `  Destination addresses  : ${x.cim}`, `  Host addresses         : ${x.belso}`);
    return s;
  }
  if (fajta === 'destination') {
    const s = [`Total rules: ${n.cel.length}`, 'Rule name        Rule set         From zone    Address:port           Pool'];
    for (const x of n.cel) s.push(`${x.nev.padEnd(17)}${x.rs.padEnd(17)}${x.zona.padEnd(13)}${`${x.cim}${x.port ? `:${x.port}` : ''}`.padEnd(23)}${x.pool} (${x.ujCim}${x.ujPort ? `:${x.ujPort}` : ''})`);
    return s;
  }
  const s = [`Total rules: ${n.forras.length}`, 'Rule name        Rule set         From         To           Action'];
  for (const x of n.forras) s.push(`${x.nev.padEnd(17)}${x.rs.padEnd(17)}${x.honnan.padEnd(13)}${x.hova.padEnd(13)}${x.mod === 'pool' ? `pool ${x.pool}` : x.mod}`);
  return s;
}

/** show vrrp [summary]: csoportonként az állapot, a saját és a virtuális cím. */
export function showVrrp(r) {
  const ki = ['Interface     State       Group   VR state       VR Mode    Type   Address'];
  for (const p of r.portok) {
    for (const g of (p.fhrp ? p.fhrp.csoportok : [])) {
      const fam = g.csalad === 6 ? 6 : 4;
      const l = fhrpLeiras(r, p, g, fam);
      const sajat = fam === 6 ? (p.ipv6[0] && p.ipv6[0].cim) || '' : p.ip;
      const vip = fam === 6 ? (g.vip6[g.vip6.length - 1] || {}).cim || '' : g.vip4;
      ki.push(`${p.nev.padEnd(14)}${(p.fent ? 'up' : 'down').padEnd(12)}${String(g.szam).padEnd(8)}${l.allapot.padEnd(15)}${'Active'.padEnd(11)}lcl    ${sajat}`,
        `${' '.repeat(60)}vip    ${vip}`);
    }
  }
  return ki.length > 1 ? ki : ['VRRP is not running'];
}
