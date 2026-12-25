/**
 * Feladat betöltése: a feladatfájl (feladatok/<nev>.js) adataiból felépíti a hálózatot.
 *
 * A feladatfájlok sima <script>-ként töltődnek be, és egy közös listába teszik magukat:
 *   window.HaloszimFeladatok = [ { azon: 'vlan-1', … }, … ]
 * Így új feladathoz nem kell újraépíteni a szimulátort, és file://-on is működik.
 */

import { pcDhcpMod, pcDhcpKer } from '../mag/dhcp.js';
import { pillanatkep, rejtettMezo } from '../modell/ios-mentes.js';
import { Halozat } from '../mag/halozat.js';
import { ujSwitch2960, ujSwitch3560 } from '../modell/switch.js';
import { ujCrs326, mtUtSzinkron } from '../modell/mikrotik.js';
import { ujEx2300 } from '../modell/junos.js';
import { ujJunosRouter } from '../modell/junos-router.js';
import { sviLetrehoz } from '../mag/l3.js';
import { ujPc } from '../modell/pc.js';
import { ipBeallit, pcForgalom } from '../mag/vegpont.js';
import { vtpIdozitoIndit } from '../mag/vtp.js';
import { stpIndit } from '../mag/stp.js';
import { ujRouter4331, routerPort, loopbackLetrehoz, ujOspf, ujEigrp, ujBgp } from '../modell/router.js';
import { ujMtRouter, mtCimSzinkron } from '../modell/mikrotik-router.js';
import { ripIndit, ripValtozott } from '../mag/rip.js';
import { ospfIndit, ospfValtozott } from '../mag/ospf.js';
import { eigrpIndit, eigrpValtozott } from '../mag/eigrp.js';
import { bgpIndit, bgpValtozott } from '../mag/bgp.js';
import { fhrpIndit, fhrpMindIndit } from '../mag/fhrp.js';
import { ipSzam, ipSzoveg, halozatSzam } from '../mag/ip.js';
import { ipv6PrefixElemez, ipv6Normal } from '../mag/ipv6.js';
import { munkamenetKeszit } from '../gyartok/index.js';

/** A betöltött feladatok listája (a feladatfájlok töltik fel). */
export function feladatLista() {
  const g = typeof window !== 'undefined' ? window : globalThis;
  return g.HaloszimFeladatok || [];
}

/** Feladat keresése azonosító szerint (ha nincs megadva: az első). */
export function feladatKeres(azon) {
  const lista = feladatLista();
  if (!azon) return lista[0] || null;
  return lista.find((f) => f.azon === azon) || null;
}

/**
 * A feladat gyártói (a gyártóváltóhoz): a feladat saját gyártója (alapból Cisco), és a „gyartok”
 * mezőben leírt további változatok, pl. gyartok: { mikrotik: { lepesek, bemutato, celok, … } }.
 * @returns {string[]}
 */
export function feladatGyartok(feladat) {
  return [feladat.gyarto || 'cisco', ...Object.keys(feladat.gyartok || {})];
}

/**
 * A feladat egy gyártóra szabott változata: a „gyartok[gyarto]” mezői felülírják az alapokat
 * (pl. más teendők, bemutató, portnevek), az eszközök pedig ennek a gyártónak a modelljei lesznek.
 * Ismeretlen gyártónál az alapváltozat.
 */
export function gyartoValtozat(feladat, gyarto) {
  const { gyartok, ...alap } = feladat;
  if (!gyartok || !gyartok[gyarto]) return alap;
  return { ...alap, ...gyartok[gyarto], gyarto, azon: feladat.azon };
}

/**
 * @typedef {Object} BetoltottFeladat
 * @property {Object} feladat
 * @property {import('../mag/halozat.js').Halozat} halozat
 * @property {(nev: string) => Object} eszkoz – eszköz a feladatbeli neve szerint (akkor is, ha a
 *           tanuló átnevezte a hostname paranccsal)
 * @property {{nev: string, eszkoz: Object, x: number, y: number, tipus: string}[]} elemek
 */

/**
 * @param {Object} feladat
 * @param {{kesleltetes?: number, ora?: import('../mag/ido.js').Ora}} [beallitasok]
 * @returns {BetoltottFeladat}
 */
export function feladatBetolt(feladat, beallitasok = {}) {
  const halozat = new Halozat(beallitasok);
  const nevek = new Map();
  const elemek = [];
  for (const e of feladat.topologia.eszkozok) {
    let eszkoz;
    // A gyártó az eszköznél vagy az egész feladatra adható meg (gyarto: 'mikrotik'); alapból Cisco.
    const gyarto = e.gyarto || feladat.gyarto || 'cisco';
    if (e.tipus === 'switch' && gyarto === 'mikrotik') eszkoz = ujCrs326({ hostname: e.nev });
    else if (e.tipus === 'switch' && gyarto === 'juniper') eszkoz = ujEx2300({ hostname: e.nev });
    else if (gyarto === 'juniper' && e.tipus === 'router') eszkoz = ujJunosRouter({ hostname: e.nev });
    else if (e.tipus === 'switch' && e.modell === '3560') eszkoz = ujSwitch3560({ hostname: e.nev });
    else if (e.tipus === 'switch') eszkoz = ujSwitch2960({ hostname: e.nev });
    else if (e.tipus === 'pc') eszkoz = ujPc({ nev: e.nev, modell: e.modell === 'szerver' ? 'szerver' : 'pc' });
    else if (e.tipus === 'router' && gyarto === 'mikrotik') eszkoz = ujMtRouter({ hostname: e.nev });
    else if (e.tipus === 'router') eszkoz = ujRouter4331({ hostname: e.nev });
    else throw new Error(`Ismeretlen eszköztípus: ${e.tipus}`);
    halozat.hozzaad(eszkoz);
    nevek.set(e.nev, eszkoz);
    elemek.push({ nev: e.nev, eszkoz, x: e.x, y: e.y, tipus: e.tipus, felirat: e.felirat });
  }
  // Kiinduló beállítások (a kábelezés előtt, hogy a bekapcsolt portokon azonnal éljen a link):
  //   PC: { ip, maszk, atjaro, ipv6, ipv6Hossz, ipv6Atjaro }
  //   switch: { hostname, vtp: { mod, tartomany, jelszo, verzio, revizio }, vlanok: { 10: 'NEV' } }
  //   router: lásd routerBeallit lent
  for (const [nev, beall] of Object.entries(feladat.kiindulo || {})) {
    const eszkoz = nevek.get(nev);
    if (eszkoz.tipus === 'pc') {
      ipBeallit(eszkoz, beall);
      // Rögzített MAC-cím (12 hex jegy), pl. a MAC-tábla feladatokhoz.
      if (beall.mac) {
        eszkoz.mac = beall.mac;
        for (const p of eszkoz.portok) p.mac = beall.mac;
      }
      // Szerver: a szolgáltatásai (pl. [{ proto: 'tcp', port: 80, nev: 'HTTP' }, { proto: 'udp', port: 53, nev: 'DNS', rekordok }])
      if (beall.szolgaltatasok) eszkoz.szolgaltatasok = beall.szolgaltatasok.map((sz) => ({ ...sz, rekordok: sz.rekordok ? { ...sz.rekordok } : undefined }));
      // DHCP-kliens: cím nélkül indul (169.254.x.x); 'ker' = a feladat elején már kér is címet.
      if (beall.dhcp) pcDhcpMod(eszkoz);
      if (beall.hamisDhcp) eszkoz.hamisDhcp = true;
      // Megfigyelő gép (elfogja a kereteket), illetve folyamatos háttérforgalom.
      if (beall.elfogo) eszkoz.elfogo = true;
      if (beall.forgalom) eszkoz.hatterForgalom = { ...beall.forgalom };
      continue;
    }
    if (eszkoz.tipus === 'router' && eszkoz.gyarto === 'mikrotik') {
      mtRouterBeallit(eszkoz, beall);
      continue;
    }
    if (eszkoz.tipus === 'router' && eszkoz.gyarto !== 'juniper') {
      routerBeallit(eszkoz, beall);
      continue;
    }
    if (eszkoz.gyarto === 'mikrotik') {
      mtSwitchBeallit(eszkoz, beall);
      continue;
    }
    if (beall.hostname) eszkoz.hostname = beall.hostname;
    if (beall.mac) {
      eszkoz.mac = beall.mac;
      for (const p of eszkoz.portok) p.mac = macTobb(beall.mac, eszkoz.portok.indexOf(p) + 1);
    }
    if (beall.stp) stpBeallit(eszkoz, beall.stp);
    const v = beall.vtp || {};
    if (v.mod) eszkoz.vtpMod = v.mod;
    if (v.tartomany) eszkoz.vtpTartomany = v.tartomany;
    if (v.jelszo) eszkoz.vtpJelszo = v.jelszo;
    if (v.verzio) eszkoz.vtpVerzio = v.verzio;
    if (v.revizio) eszkoz.vtpRevizio = v.revizio;
    for (const [szam, vnev] of Object.entries(beall.vlanok || {})) {
      eszkoz.vlanok[szam] = { nev: vnev, gyari: false, tamogatott: true };
    }
    switchPortBeallit(eszkoz, beall);
  }
  // Kábelek: [eszköz, port, eszköz, port] vagy a végén { soros: true } (lassú soros vonal).
  for (const [a, pa, b, pb, opciok] of feladat.topologia.kabelek || []) {
    halozat.kabel(nevek.get(a), pa, nevek.get(b), pb, opciok || {});
  }
  for (const [nev, beall] of Object.entries(feladat.kiindulo || {})) {
    if (beall.parancsok) parancsokFuttat(nevek.get(nev), beall.parancsok, halozat.ora);
  }
  vtpIdozitoIndit(halozat);
  // Feszítőfa (STP): csak a feladat kéri (stp: true) – a régi feladatokban a portok nem blokkolnak.
  // Az óra előre fut, hogy a tanuló már a „bejáratott” (konvergált) hálózatot lássa.
  if (feladat.stp) stpIndit(halozat, { elokonvergal: feladat.stpElore === undefined ? 60000 : feladat.stpElore });
  ripIndit(halozat);
  ospfIndit(halozat);
  eigrpIndit(halozat);
  bgpIndit(halozat);
  // FHRP (HSRP, VRRP, GLBP): csak a feladat kéri (fhrp: true). Az óra előre fut (fhrpElore ms), hogy a kiinduló csoportok már összeálljanak.
  if (feladat.fhrp) {
    fhrpIndit(halozat);
    fhrpMindIndit(halozat);
    if (feladat.fhrpElore) halozat.ora.lep(feladat.fhrpElore);
  }
  for (const e of halozat.eszkozok) {
    if (e.tipus !== 'router') continue;
    ripValtozott(e, { keres: true });
    ospfValtozott(e);
    eigrpValtozott(e);
    bgpValtozott(e);
    if (e.gyarto !== 'mikrotik' && e.gyarto !== 'juniper') {
      // Mentés nélküli „reload” ide tér vissza; sshSzigoru: RSA-kulcs nélkül nincs SSH.
      if (feladat.sshSzigoru) e.sshSzigoru = true;
      rejtettMezo(e, 'indulo', pillanatkep(e));
    }
  }
  for (const e of halozat.eszkozok) {
    if (e.hatterForgalom) pcForgalom(halozat, e, { db: 0, koz: 1000, ...e.hatterForgalom });
  }
  // A „már működő” DHCP-kliensek címet kérnek, és az óra előre fut, amíg megkapják.
  const kerok = Object.entries(feladat.kiindulo || {}).filter(([, b]) => b.dhcp === 'ker').map(([nev]) => nevek.get(nev));
  if (kerok.length) {
    halozat.ora.lep(3000);
    for (const pc of kerok) pcDhcpKer(halozat, pc);
  }
  if (feladat.dhcpElore) halozat.ora.lep(feladat.dhcpElore);
  return {
    feladat,
    halozat,
    elemek,
    eszkoz: (nev) => {
      const e = nevek.get(nev);
      if (!e) throw new Error(`Nincs ilyen eszköz a feladatban: ${nev}`);
      return e;
    },
  };
}

/**
 * Egy router kiinduló beállítása:
 *   {
 *     portok: { 'GigabitEthernet0/0/0': { ip, maszk, ipv6: ['2001:DB8::1/64'], linkLocal: 'FE80::1', be: true }, 'Loopback0': {…} },
 *     statikus: [{ halozat, maszk, kovetkezo }], statikus6: [{ prefix, kovetkezo }],
 *     ipv6Routing: true,
 *     ospf: { folyamat, routerId, halozatok, … }, ospf6: { … }   – kész OSPF-folyamat (modell/router.js ujOspf)
 *   }
 * Portonként még: ospf: { hello: 5, … }, ospf6: { … } (lásd ujOspfPort), mtu, mtu6, leiras,
 * savszel (bandwidth kbit/s), orajel (clock rate), keses (delay µs), eigrp6 (az EIGRP IPv6 AS-száma).
 * A routeren: eigrp: { as, halozatok: [{cim, wildcard}], autoSummary … }, eigrp6: { as, leallitva: false }.
 * A felsorolt portok bekapcsolódnak (no shutdown), hacsak nincs „be: false”.
 */
function routerBeallit(r, b) {
  if (b.hostname) r.hostname = b.hostname;
  for (const [pnev, pb] of Object.entries(b.portok || {})) {
    let p = routerPort(r, pnev);
    if (!p && /^Loopback\d+$/.test(pnev)) p = loopbackLetrehoz(r, Number(pnev.slice(8)));
    if (!p) throw new Error(`Nincs ilyen port: ${r.hostname} ${pnev}`);
    if (pb.ip) {
      p.ip = pb.ip;
      p.maszk = pb.maszk;
    }
    for (const c of pb.ipv6 || []) {
      const pr = ipv6PrefixElemez(c);
      if (!pr) throw new Error(`Hibás IPv6-cím: ${c}`);
      p.ipv6.push({ cim: ipv6Normal(c.split('/')[0]), hossz: pr.hossz });
    }
    if (pb.linkLocal) p.linkLocal = ipv6Normal(pb.linkLocal);
    if (pb.ospf) Object.assign(p.ospf, pb.ospf);
    if (pb.ospf6) Object.assign(p.ospf6, pb.ospf6);
    if (pb.savszel) p.savszel = pb.savszel;
    if (pb.orajel) p.orajel = pb.orajel;
    if (pb.keses) p.keses = pb.keses;
    if (pb.eigrp6) p.eigrp6 = pb.eigrp6;
    if (pb.mtu) p.mtu = pb.mtu;
    if (pb.mtu6) p.mtu6 = pb.mtu6;
    if (pb.leiras) p.leiras = pb.leiras;
    p.leallitva = pb.be === false;
    if (p.tipus === 'Loopback') p.fent = !p.leallitva;
  }
  for (const s of b.statikus || []) r.statikus.push({ ...s });
  for (const s of b.statikus6 || []) r.statikus6.push({ prefix: s.prefix, kovetkezo: s.kovetkezo ? ipv6Normal(s.kovetkezo) : undefined, interfesz: s.interfesz });
  if (b.ipv6Routing) r.ipv6Routing = true;
  if (b.ospf) r.ospf = { ...ujOspf(b.ospf.folyamat || 1), ...b.ospf };
  if (b.ospf6) r.ospf6 = { ...ujOspf(b.ospf6.folyamat || 1), ...b.ospf6 };
  if (b.eigrp) r.eigrp = { ...ujEigrp(b.eigrp.as || 1, 4), ...b.eigrp };
  if (b.eigrp6) r.eigrp6 = { ...ujEigrp(b.eigrp6.as || 1, 6), ...b.eigrp6 };
  if (b.bgp) {
    r.bgp = {
      ...ujBgp(b.bgp.as),
      ...b.bgp,
      szomszedok: (b.bgp.szomszedok || []).map((n) => ({ leallitva: false, leiras: '', ...n })),
      halozatok: (b.bgp.halozatok || []).map((n) => ({ cim: ipSzoveg(halozatSzam(ipSzam(n.cim), n.hossz)), hossz: n.hossz })),
    };
  }
}

/**
 * Egy Cisco switch kiinduló portjai és (L3 switchen) SVI-jai, útvonalai:
 *   portok: { 'FastEthernet0/1': { mod: 'access', accessVlan: 10, encapsulation: 'dot1q', be: false, routed: true, ip, maszk } }
 *   ipRouting: true            – az „ip routing” be van kapcsolva (L3 switch)
 *   svik: { 10: { ip, maszk, be: true } }  – az SVI-k (interface vlan N); a be: false = shutdown
 *   statikus: [{ halozat, maszk, kovetkezo }]
 */
function switchPortBeallit(sw, b) {
  for (const [pnev, pb] of Object.entries(b.portok || {})) {
    const p = sw.portok.find((x) => x.nev === pnev);
    if (!p) throw new Error(`Nincs ilyen port: ${sw.hostname} ${pnev}`);
    if (pb.mod) p.mod = pb.mod;
    if (pb.accessVlan) p.accessVlan = pb.accessVlan;
    if (pb.encapsulation) p.encapsulation = pb.encapsulation;
    if (pb.be === false) p.leallitva = true;
    if (pb.routed) {
      p.routed = true;
      p.ip = pb.ip || '';
      p.maszk = pb.maszk || '';
    }
  }
  if (!sw.l3) return;
  if (b.ipRouting) sw.ipRouting = true;
  for (const [vlan, sb] of Object.entries(b.svik || {})) {
    const s = sviLetrehoz(sw, Number(vlan));
    s.ip = sb.ip || '';
    s.maszk = sb.maszk || '';
    s.leallitva = sb.be === false;
  }
  for (const r of b.statikus || []) sw.statikus.push({ ...r });
}

/**
 * Egy MikroTik switch kiinduló beállítása: a gyári (defconf) állapotból indul, és ebből adható meg:
 *   hostname
 *   ipCimek: [{ cim: '192.168.10.1/24', interfesz: 'bridge' }]  – ha meg van adva, a gyári 192.168.88.1/24 helyére kerül
 *   mtUtak: [{ dst: '192.168.20.0/24', gateway: '10.0.0.2' }]    – statikus útvonalak (/ip route)
 *   letiltva: ['ether5']                                         – letiltott portok
 */
function mtSwitchBeallit(sw, b) {
  if (b.hostname) sw.hostname = b.hostname;
  if (b.mac) {
    // A bridge MAC-címe (és ezzel a BID) a feladatban rögzíthető: így a gyökérhíd-választás kiszámítható.
    sw.mac = b.mac;
    sw.portok.forEach((p, i) => { p.mac = macTobb(b.mac, i); });
    for (const h of sw.hidak) {
      h.mac = sw.portok[0].mac;
      if (h.adminMac) h.adminMac = sw.portok[0].mac;
    }
  }
  if (b.stp) stpBeallit(sw, b.stp);
  // Bridge-szintű kezdőbeállítás: { vlanSzures, pvid, kerettipus } a bridge-re, hidPortok: { ether1: { pvid, kerettipus, bemenetiSzures } }.
  for (const h of sw.hidak) Object.assign(h, b.hid || {});
  for (const [n, v] of Object.entries(b.hidPortok || {})) {
    const hp = sw.hidPortok.find((x) => x.interfesz === n);
    if (!hp) throw new Error(`Nincs ilyen bridge-port: ${sw.hostname} ${n}`);
    Object.assign(hp, v);
  }
  for (const v of b.hidVlanok || []) {
    sw.hidVlanok.push({ hid: v.hid || 'bridge', vlanok: String(v.vlanok), cimkezett: v.cimkezett || [], cimkezetlen: v.cimkezetlen || [], komment: v.komment || '', letiltva: false });
  }
  if (b.ipCimek) {
    sw.ipCimek = b.ipCimek.map((c) => {
      const { cim, hossz } = cimHossz(c.cim);
      return { cim, hossz, interfesz: c.interfesz, komment: c.komment || '', letiltva: false };
    });
  }
  for (const u of b.mtUtak || []) sw.mtUtak.push({ dst: u.dst, gateway: u.gateway, komment: u.komment || '', letiltva: false });
  mtUtSzinkron(sw);
  for (const n of b.letiltva || []) {
    const p = sw.portok.find((x) => x.nev === n);
    if (p) p.leallitva = true;
  }
}

/** A feladatban megadott alap-MAC (12 hexa számjegy) + n az utolsó bájton: a portok MAC-címe. */
function macTobb(mac, n) {
  const e = parseInt(mac.slice(-2), 16);
  return mac.slice(0, -2) + ((e + n) % 256).toString(16).padStart(2, '0');
}

/**
 * Az STP kezdőbeállítása (kiindulo[switch].stp): a switch sw.stp mezőit írja felül;
 * a portok (portok: { 'GigabitEthernet0/1': { portfast: true } }) és a MST-konfiguráció (mst) mélyen egyesül.
 */
function stpBeallit(sw, seed) {
  const { portok, mst, regio, mstiK, errdisable, ...egyeb } = seed;
  Object.assign(sw.stp, egyeb);
  for (const [n, c] of Object.entries(portok || {})) sw.stp.portok[n] = { ...(sw.stp.portok[n] || {}), ...c };
  if (mst) sw.stp.mst = { ...sw.stp.mst, ...mst, peldanyok: { ...(mst.peldanyok || {}) } };
  if (regio) sw.stp.regio = { ...sw.stp.regio, ...regio };
  if (mstiK) sw.stp.mstiK = mstiK.map((m) => ({ hid: 'bridge', prio: 0x8000, komment: '', ...m }));
  if (errdisable) sw.stp.errdisable = { ...sw.stp.errdisable, ...errdisable };
}

/** „192.168.1.1/24” → { cim, hossz } */
function cimHossz(szoveg) {
  const [c, h] = String(szoveg).split('/');
  return { cim: c, hossz: h === undefined ? 32 : Number(h) };
}

/**
 * Egy MikroTik router kiinduló beállítása (RouterOS-alakban):
 *   {
 *     hostname,
 *     ipCimek: [{ cim: '10.0.12.1/30', interfesz: 'ether2', komment }],
 *     cimListak: [{ lista: 'bgp-networks', cim: '192.168.1.0/24' }],
 *     bgpPeldanyok: [{ nev: 'bgp1', as: 65001, routerId: '1.1.1.1' }],
 *     bgpKapcsolatok: [{ nev: 'toR2', peldany: 'bgp1', remoteCim, remoteAs, szerep: 'ebgp', halozatLista }],
 *     letiltva: ['ether5'] – letiltott portok
 *   }
 */
function mtRouterBeallit(r, b) {
  if (b.hostname) r.hostname = b.hostname;
  for (const c of b.ipCimek || []) {
    const { cim, hossz } = cimHossz(c.cim);
    r.ipCimek.push({ cim, hossz, interfesz: c.interfesz, komment: c.komment || '', letiltva: false });
  }
  for (const c of b.cimListak || []) {
    const { cim, hossz } = cimHossz(c.cim);
    // A RouterOS a címlistában a hálózat címét tárolja (192.168.30.0/16 → 192.168.0.0/16).
    r.cimListak.push({ lista: c.lista, cim: ipSzoveg(halozatSzam(ipSzam(cim), hossz)), hossz, komment: c.komment || '', letiltva: false, ido: 0 });
  }
  for (const p of b.bgpPeldanyok || []) r.bgpPeldanyok.push({ nev: p.nev, as: p.as, routerId: p.routerId || '', komment: '', letiltva: false });
  for (const k of b.bgpKapcsolatok || []) {
    r.bgpKapcsolatok.push({
      nev: k.nev, peldany: k.peldany, as: k.as || null, remoteCim: k.remoteCim, remoteAs: k.remoteAs || null,
      szerep: k.szerep || 'ebgp', halozatLista: k.halozatLista || '', komment: k.komment || '', letiltva: false,
      helyiCim: k.helyiCim || '', nexthopChoice: k.nexthopChoice || 'default', beSzuro: k.beSzuro || '', kiSzuro: k.kiSzuro || '',
    });
  }
  for (const n of b.letiltva || []) {
    const p = routerPort(r, n);
    if (p) p.leallitva = true;
  }
  for (const u of b.mtUtak || []) r.mtUtak.push({ dst: u.dst, gateway: u.gateway, komment: u.komment || '', letiltva: false });
  mtUtSzinkron(r);
  mtCimSzinkron(r);
}

/**
 * Kiinduló parancsok (kiindulo[eszköz].parancsok): a feladat „előre beírt” konfigurációja, a gyártó saját
 * parancssorával végrehajtva – így a kezdő állapot pontosan az, amit a tanuló is beírhatna.
 *   Cisco: konfigurációs módban futnak (pl. 'ip access-list extended X', ' permit …');
 *   MikroTik: teljes útvonallal (pl. '/ip firewall filter add chain=input …').
 * Hibás parancsnál a betöltés hibát dob (a feladatfájl hibája).
 */
function parancsokFuttat(eszkoz, sorok, ora) {
  const mm = munkamenetKeszit(eszkoz, ora);
  const elotte = { mikrotik: [], juniper: ['configure'] }[eszkoz.gyarto] || ['enable', 'configure terminal'];
  if (eszkoz.gyarto === 'juniper') sorok = [...sorok, 'commit and-quit'];
  for (const sor of [...elotte, ...sorok]) {
    const r = mm.bevitel(sor);
    const hiba = r.kimenet.find((k) => typeof k === 'string' && /^(%|\^|error:|unknown command|bad command|expected|syntax error|invalid value|input does not|failure)/.test(k.trim()));
    if (hiba) throw new Error(`Hibás kiinduló parancs (${eszkoz.hostname}): „${sor}” → ${hiba}`);
  }
}
