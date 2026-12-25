/**
 * Eredményalapú ellenőrzés.
 *
 * Nem azt nézzük, milyen parancsokat írt be a tanuló, hanem hogy a hálózat ÁLLAPOTA jó-e,
 * és ténylegesen MŰKÖDIK-e:
 *   - állapot-célok: létezik-e a VLAN a jó névvel, jó VLAN-ban van-e a port, működik-e a trunk,
 *     jó-e a PC IP-címe;
 *   - próbák: valódi ping és szórásos (broadcast) próba a szimulált hálózaton – a csomagok
 *     közben látszanak a topológián;
 *   - ELLENPRÓBÁK: aminek NEM szabad működnie (pl. két különböző VLAN-ban lévő gép
 *     ne érje el egymást). Enélkül egy „minden mindenkivel összeköt” hálózat is átmenne.
 *
 * A célok a feladatfájlban vannak, gyártófüggetlenül (ugyanaz a feladat később más gyártó
 * parancssorával is megoldható).
 */

import { prefixHossz } from '../mag/ip.js';
import { uzemmod } from '../mag/kapcsolas.js';
import { egyPing, szorasProba } from '../mag/vegpont.js';
import { routerPing } from '../mag/router.js';
import { bejegyzes } from '../mag/utvonal.js';
import { ipSzam, ipSzoveg, osztalyos, maszkSzoveg } from '../mag/ip.js';
import { ipv6Szoveg, ipv6Elemez as ipv6ElemezSzoveg, ipv6Normal } from '../mag/ipv6.js';
import {
  ospfBeall, ospfAllapot, ospfTerulet, passzivE, szomszedSzerep, halozatTipus as ospfHalozatTipus, koltseg as ospfKoltseg,
  idokozok as ospfIdokozok,
} from '../mag/ospf.js';
import {
  eigrpBeall, eigrpAllapot, eigrpPorton, eigrpSzomszedok, eigrpBejegyzes, passzivE as eigrpPasszivE,
} from '../mag/eigrp.js';
import { bgpKonfig, bgpAllapot, bgpSzomszedok, bgpBejegyzes, bgpHirdetett } from '../mag/bgp.js';
import { portKeres } from '../modell/switch.js';
import { OSPF_CELOK } from './ellenorzo-ospf.js';
import { MT_CELOK } from './ellenorzo-mikrotik.js';
import { STP_CELOK } from './ellenorzo-stp.js';
import { CSATORNA_CELOK } from './ellenorzo-csatorna.js';
import { KAPCSOLAS_CELOK } from './ellenorzo-kapcsolas.js';
import { NAT_CELOK } from './ellenorzo-nat.js';
import { ARP_CELOK } from './ellenorzo-arp.js';
import { ALAP_CELOK } from './ellenorzo-alap.js';
import { PORTSEC_CELOK } from './ellenorzo-portbiztonsag.js';
import { alinterfeszek } from '../mag/alinterfesz.js';
import { TUZFAL_ALLAPOT_CELOK, TUZFAL_PROBA_CELOK } from './ellenorzo-tuzfal.js';
import { FHRP_CELOK, FHRP_PROBA_CELOK } from './ellenorzo-fhrp.js';
import { DHCP_CELOK } from './ellenorzo-dhcp.js';
import { SNOOPING_CELOK } from './ellenorzo-snooping.js';
import { FELUGYELET_CELOK } from './ellenorzo-felugyelet.js';
import { MEGFIGYELES_CELOK } from './ellenorzo-megfigyeles.js';
import { esRag, nevelo } from '../magyar.js';
import { junosSzur } from '../mag/junos-hazirend.js';
import { ripPortok } from '../mag/rip.js';

/** „a 10-es” / „az 5-ös” */
const aVlan = (n) => `${nevelo(n)} ${esRag(n)}`;
const AVlan = (n) => { const t = aVlan(n); return t[0].toUpperCase() + t.slice(1); };

/**
 * @typedef {Object} Eredmeny
 * @property {boolean} ok
 * @property {string} megjegyzes – rövid magyarázat (mi a helyzet most)
 */

const MOD_SZOVEG = { access: 'access', trunk: 'trunk', 'dinamikus-auto': 'dynamic auto', 'dinamikus-kezdemenyezo': 'dynamic desirable' };

function rovid(nev) {
  return nev.replace(/^FastEthernet/, 'Fa').replace(/^GigabitEthernet/, 'Gi').replace(/^Serial/, 'Se').replace(/^Loopback/, 'Lo');
}

function kovSzoveg(k) {
  return Array.isArray(k) ? ipv6Szoveg(k) : ipSzoveg(k);
}

/** A próba nélküli (azonnal eldönthető) célok. */
const ALLAPOT_CELOK = {
  /** SPAN / port mirroring és NetFlow – lásd ellenorzo-megfigyeles.js. */
  ...MEGFIGYELES_CELOK,
  /** Többterületű OSPF – lásd ellenorzo-ospf.js. */
  ...OSPF_CELOK,
  /** Feszítőfa (STP) célok – lásd ellenorzo-stp.js. */
  ...STP_CELOK,
  /** EtherChannel / bonding célok – lásd ellenorzo-csatorna.js. */
  ...CSATORNA_CELOK,
  /** MAC-tábla, öregedés, link-paraméterek, DTP-mód – lásd ellenorzo-kapcsolas.js. */
  ...KAPCSOLAS_CELOK,
  /** Port security és MikroTik bridge-szűrő – lásd ellenorzo-portbiztonsag.js. */
  ...PORTSEC_CELOK,
  /** Címfordítás (NAT / PAT) – lásd ellenorzo-nat.js. */
  ...NAT_CELOK,
  /** ARP, proxy ARP – lásd ellenorzo-arp.js. */
  ...ARP_CELOK,
  ...ALAP_CELOK,
  /** DHCP – lásd ellenorzo-dhcp.js. */
  ...DHCP_CELOK,
  ...SNOOPING_CELOK,
  ...FELUGYELET_CELOK,
  /** Csomagszűrés (ACL, ZBF, MikroTik tűzfal) – lásd ellenorzo-tuzfal.js. */
  ...TUZFAL_ALLAPOT_CELOK,
  /** Első ugrás redundancia (HSRP, VRRP, GLBP) – lásd ellenorzo-fhrp.js. */
  ...FHRP_CELOK,
  /** A MikroTik-switch kezelő IP-címe egy VLAN-interfészen (lásd ellenorzo-mikrotik.js). */
  'kezelo-ip': (f, c) => MT_CELOK['kezelo-ip'](f, c),
  'hid-port': (f, c) => MT_CELOK['hid-port'](f, c),
  'hid-vlan': (f, c) => MT_CELOK['hid-vlan'](f, c),
  'vlan-szures': (f, c) => MT_CELOK['vlan-szures'](f, c),

  /** Az L3 switch routol-e („ip routing”; MikroTiken mindig). { eszkoz } */
  'ip-routing'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    if (sw.gyarto === 'mikrotik') return MT_CELOK['ip-routing'](f, c);
    return sw.ipRouting
      ? { ok: true, megjegyzes: `${c.eszkoz}-en be van kapcsolva az ip routing.` }
      : { ok: false, megjegyzes: `${c.eszkoz} még nem routol: hiányzik az „ip routing” (a switch alapból csak kapcsol).` };
  },

  /** Junos: nincs megerősítésre váró „commit confirmed”. { eszkoz } */
  'commit-megerositve'(f, c) {
    const j = f.eszkoz(c.eszkoz).junos;
    return j && !j.megerosites
      ? { ok: true, megjegyzes: `${c.eszkoz}: nincs megerősítetlen commit.` }
      : { ok: false, megjegyzes: `${c.eszkoz}: a „commit confirmed” még nincs megerősítve (adj ki egy újabb commitot, különben visszaáll).` };
  },

  /** Junos: egyik irb interfészen sincs a megadott cím. { eszkoz, ip } */
  'irb-nincs'(f, c) {
    const irb = (f.eszkoz(c.eszkoz).sviK || []).find((x) => x.ip === c.ip);
    return irb
      ? { ok: false, megjegyzes: `${c.eszkoz}: a ${c.ip} cím még rajta van a(z) ${irb.nev} interfészen.` }
      : { ok: true, megjegyzes: `${c.eszkoz}: a ${c.ip} cím megszűnt.` };
  },

  /** SVI: { eszkoz, vlan, ip, hossz } – az interface vlan N megvan, a címe jó, nincs leállítva, és „up/up”. */
  svi(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    if (sw.gyarto === 'mikrotik') return MT_CELOK.svi(f, c);
    const v = (sw.sviK || []).find((x) => x.vlan === c.vlan);
    if (sw.gyarto === 'juniper') {
      if (!v) return { ok: false, megjegyzes: `${c.eszkoz}: ${aVlan(c.vlan)} VLAN-nak nincs átjárója (set interfaces irb unit N …, és a VLAN-nál l3-interface irb.N, majd commit).` };
      const gond = [];
      if (v.ip !== c.ip) gond.push(v.ip ? `a cím most ${v.ip} (${c.ip} kellene)` : `nincs IP-cím (${c.ip} kellene)`);
      else if (v.maszk !== maszkSzoveg(c.hossz)) gond.push(`a maszk most ${v.maszk} (${maszkSzoveg(c.hossz)} kellene)`);
      if (v.leallitva) gond.push('az irb egység le van tiltva (disable)');
      else if (!v.fent) gond.push(`az irb down: a VLAN-ban legalább egy működő portnak kell lennie`);
      if (gond.length) return { ok: false, megjegyzes: `${v.nev}: ${gond.join('; ')}.` };
      return { ok: true, megjegyzes: `${v.nev}: ${c.ip}/${c.hossz}, up.` };
    }
    if (!v) return { ok: false, megjegyzes: `${c.eszkoz}-en nincs „interface vlan ${c.vlan}” (SVI).` };
    const hibak = [];
    if (v.ip !== c.ip) hibak.push(v.ip ? `a cím most ${v.ip} (${c.ip} kellene)` : `nincs IP-cím (${c.ip} kellene)`);
    else if (v.maszk !== maszkSzoveg(c.hossz)) hibak.push(`a maszk most ${v.maszk} (${maszkSzoveg(c.hossz)} kellene)`);
    if (v.leallitva) hibak.push('az SVI le van kapcsolva (no shutdown kell)');
    else if (!v.fent) hibak.push(`az SVI down: ${aVlan(c.vlan)} VLAN-nak léteznie kell, és legalább egy működő portnak kell lennie benne`);
    if (hibak.length) return { ok: false, megjegyzes: `Vlan${c.vlan}: ${hibak.join('; ')}.` };
    return { ok: true, megjegyzes: `Vlan${c.vlan}: ${c.ip}/${c.hossz}, up/up.` };
  },

  /** Routolt port: { eszkoz, port, ip, hossz } – „no switchport”, saját IP-cím, nincs leállítva. */
  'routed-port'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    if (sw.gyarto === 'mikrotik') return MT_CELOK['routed-port'](f, c);
    const p = portKeres(sw, c.port);
    const hibak = [];
    const jn = sw.gyarto === 'juniper';
    if (!p.routed) hibak.push(jn ? 'a port még kapcsolóport (family inet cím kell rá, majd commit)' : 'a port még kapcsolóport (kell a „no switchport”)');
    if (p.ip !== c.ip) hibak.push(p.ip ? `a cím most ${p.ip} (${c.ip} kellene)` : `nincs IP-cím (${c.ip} kellene)`);
    else if (p.maszk !== maszkSzoveg(c.hossz)) hibak.push(`a maszk most ${p.maszk} (${maszkSzoveg(c.hossz)} kellene)`);
    if (p.leallitva) hibak.push(jn ? 'a port le van tiltva (delete … disable)' : 'a port le van kapcsolva (no shutdown kell)');
    if (hibak.length) return { ok: false, megjegyzes: `${rovid(c.port)}: ${hibak.join('; ')}.` };
    return { ok: true, megjegyzes: `${rovid(c.port)}: routolt port, ${c.ip}/${c.hossz}.` };
  },

  vlan(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    if (sw.gyarto === 'mikrotik') return MT_CELOK.vlan(f, c);
    const v = sw.vlanok[c.vlan];
    if (!v) return { ok: false, megjegyzes: `${AVlan(c.vlan)} VLAN nincs létrehozva (${c.eszkoz}).` };
    if (c.nev && v.nev !== c.nev) return { ok: false, megjegyzes: `A VLAN neve most: ${v.nev} (${c.nev} kellene).` };
    return { ok: true, megjegyzes: `Megvan: ${c.vlan} ${v.nev}` };
  },

  'access-port'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    if (sw.gyarto === 'mikrotik') return MT_CELOK['access-port'](f, c);
    const p = portKeres(sw, c.port);
    const hibak = [];
    if (p.mod !== 'access') hibak.push(`a port üzemmódja most ${MOD_SZOVEG[p.mod]} (access kellene)`);
    if (p.accessVlan !== c.vlan) hibak.push(`a port most ${aVlan(p.accessVlan)} VLAN-ban van`);
    else if (!sw.vlanok[c.vlan]) hibak.push(`${aVlan(c.vlan)} VLAN nem létezik ezen a switchen`);
    if (p.leallitva) hibak.push('a port le van kapcsolva (shutdown)');
    if (hibak.length) return { ok: false, megjegyzes: hibak.join('; ') + '.' };
    return { ok: true, megjegyzes: `access, VLAN ${c.vlan}` };
  },

  trunk(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    if (sw.gyarto === 'mikrotik') return MT_CELOK.trunk(f, c);
    const p = portKeres(sw, c.port);
    const tul = sw.halozat.szomszed(sw, p);
    // A router felé a link csak a router „no shutdown” után él: ott elég a switch beállítása.
    if (!p.fent && !(tul && tul.eszkoz.tipus === 'router' && !p.leallitva)) {
      return { ok: false, megjegyzes: `Nincs link a(z) ${rovid(p.nev)} porton (le van kapcsolva?).` };
    }
    // Router a túloldalon (router-on-a-stick): ott nincs „trunk mód”, csak a switch portját nézzük.
    const vegek = tul.eszkoz.tipus === 'router' ? [[sw, p]] : [[sw, p], [tul.eszkoz, tul.port]];
    const rossz = vegek.filter(([e, pp]) => uzemmod(e, pp) !== 'trunk');
    if (rossz.length) {
      const leiras = rossz.map(([e, pp]) => `${e.hostname} ${rovid(pp.nev)}: ${MOD_SZOVEG[pp.mod]}`).join(', ');
      return { ok: false, megjegyzes: `Nem lett trunk (${leiras}). Két „dynamic auto” port nem kezdeményez trunkot.` };
    }
    // Natív VLAN és átengedett VLAN-ok (switchport trunk native / allowed vlan), ha a cél kéri.
    const hibak = [];
    const kell = c.engedett && c.engedett.map(Number).sort((a, b) => a - b).join(', ');
    for (const [e, pp] of vegek) {
      if (c.nativ !== undefined && pp.nativVlan !== Number(c.nativ)) hibak.push(`${e.hostname} ${rovid(pp.nev)}: a natív VLAN most ${pp.nativVlan} (${c.nativ} kellene)`);
      if (kell !== undefined && (!pp.engedett || pp.engedett.join(', ') !== kell)) {
        const most = !pp.engedett ? 'minden VLAN' : pp.engedett.join(', ') || 'egy sem';
        hibak.push(`${e.hostname} ${rovid(pp.nev)}: az átengedett VLAN-ok most: ${most} (${kell} kellene)`);
      }
    }
    if (hibak.length) return { ok: false, megjegyzes: hibak.join('; ') + '.' };
    const modok = vegek.map(([e, pp]) => `${e.hostname}: ${MOD_SZOVEG[pp.mod]}`).join(', ');
    return { ok: true, megjegyzes: `Mindkét vég trunkként működik (${modok}).` };
  },

  /**
   * Router-on-a-stick: a router `port` fizikai portján a `vlan` VLAN al-interfésze (MikroTiken
   * VLAN-interfésze) működik, és a megadott cím van rajta.
   */
  alinterfesz(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const szulo = r.portok.find((p) => p.nev === c.port);
    const lista = alinterfeszek(r, szulo);
    const p = lista.find((x) => x.vlan === Number(c.vlan));
    if (!p) {
      const most = lista.filter((x) => x.vlan !== null).map((x) => x.vlan).join(', ');
      return { ok: false, megjegyzes: `${c.eszkoz} ${rovid(c.port)} portján nincs al-interfész ${aVlan(c.vlan)} VLAN-hoz (most: ${most || 'egy sincs'}).` };
    }
    const hibak = [];
    if (szulo.leallitva) hibak.push(`a fizikai port (${rovid(szulo.nev)}) le van kapcsolva`);
    else if (!szulo.fent) hibak.push(`a fizikai porton (${rovid(szulo.nev)}) nincs link`);
    if (p.leallitva) hibak.push('az al-interfész le van kapcsolva');
    if (p.ip !== c.ip || p.maszk !== c.maszk) hibak.push(`a címe most ${p.ip ? `${p.ip} / ${p.maszk}` : 'nincs'} (${c.ip} / ${c.maszk} kellene)`);
    if (hibak.length) return { ok: false, megjegyzes: hibak.join('; ') + '.' };
    return { ok: true, megjegyzes: `${p.nev}: VLAN ${p.vlan}, ${p.ip}` };
  },

  'vlan-nincs'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const v = sw.vlanok[c.vlan];
    if (v) return { ok: false, megjegyzes: `${AVlan(c.vlan)} VLAN (${v.nev}) megvan ezen: ${c.eszkoz}, pedig itt nem szabadna lennie.` };
    return { ok: true, megjegyzes: `${AVlan(c.vlan)} VLAN nincs ezen: ${c.eszkoz} – ahogy kell.` };
  },

  vtp(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const hibak = [];
    if (c.mod && sw.vtpMod !== c.mod) hibak.push(`a szerep most ${sw.vtpMod} (${c.mod} kellene)`);
    if (c.tartomany !== undefined && sw.vtpTartomany !== c.tartomany) {
      hibak.push(`a tartomány most ${sw.vtpTartomany ? `„${sw.vtpTartomany}”` : 'nincs megadva'} („${c.tartomany}” kellene; kis- és nagybetű számít)`);
    }
    if (c.jelszo !== undefined && sw.vtpJelszo !== c.jelszo) hibak.push(sw.vtpJelszo ? 'a jelszó nem egyezik' : 'nincs jelszó');
    if (c.verzio && sw.vtpVerzio !== c.verzio) hibak.push(`a verzió most ${sw.vtpVerzio} (${c.verzio} kellene)`);
    if (c.revizio !== undefined && sw.vtpRevizio !== c.revizio) hibak.push(`a revízió most ${sw.vtpRevizio} (${c.revizio} kellene)`);
    if (hibak.length) return { ok: false, megjegyzes: hibak.join('; ') + '.' };
    return { ok: true, megjegyzes: `${sw.vtpMod}, tartomány: ${sw.vtpTartomany}, verzió: ${sw.vtpVerzio}, revízió: ${sw.vtpMod === 'transparent' ? 0 : sw.vtpRevizio}` };
  },

  'vtp-szinkron'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const forras = f.eszkoz(c.forras);
    const lista = (e) => Object.entries(e.vlanok).filter(([, v]) => !v.gyari).map(([n, v]) => `${n} ${v.nev}`).sort().join(', ');
    const sajat = lista(sw);
    const ott = lista(forras);
    if (sw.vtpRevizio === forras.vtpRevizio && sajat === ott) {
      return { ok: true, megjegyzes: `Azonos revízió (${sw.vtpRevizio}) és azonos VLAN-ok: ${sajat || '–'}.` };
    }
    let megj = `${c.eszkoz}: revízió ${sw.vtpRevizio}, VLAN-ok: ${sajat || '–'}. ${c.forras}: revízió ${forras.vtpRevizio}, VLAN-ok: ${ott || '–'}.`;
    if (sw.vtpRevizio > forras.vtpRevizio) megj += ` ${c.eszkoz} revíziója nagyobb – ő írná felül a többieket!`;
    else if (sw.vtpRevizio === forras.vtpRevizio) megj += ' Egyenlő revíziónál nincs átvétel: módosíts valamit a serveren (pl. hozz létre és törölj egy VLAN-t).';
    else megj += ' A hirdetés nem ért ide: nézd meg a trunkokat, a tartománynevet, a jelszót és a köztes switch verzióját.';
    return { ok: false, megjegyzes: megj };
  },

  /** RIP-beállítás egy routeren: verzió, hálózatok, passzív interfészek, auto-summary, default route hirdetése. */
  rip(f, c) {
    const r = f.eszkoz(c.eszkoz);
    if (r.gyarto === 'juniper') return junosRip(r, c, 4);
    if (!r.rip) return { ok: false, megjegyzes: `${c.eszkoz}-en nem fut RIP.` };
    const hibak = [];
    if (c.verzio && r.rip.verzio !== c.verzio) hibak.push(`a verzió most ${r.rip.verzio || 'nincs megadva (v1-et küld)'} (${c.verzio} kellene)`);
    for (const n of c.halozatok || []) {
      const o = ipSzoveg(osztalyos(ipSzam(n)).halozat);
      if (!r.rip.halozatok.includes(o)) hibak.push(`hiányzik a ${o} hálózat`);
    }
    for (const n of c.nemHalozatok || []) {
      const o = ipSzoveg(osztalyos(ipSzam(n)).halozat);
      if (r.rip.halozatok.includes(o)) hibak.push(`a ${o} hálózat nem kellene a RIP-be`);
    }
    for (const p of c.passziv || []) if (!r.rip.passziv.includes(p)) hibak.push(`${rovid(p)} nem passzív`);
    if (c.autoSummary !== undefined && r.rip.autoSummary !== c.autoSummary) {
      hibak.push(c.autoSummary ? 'az automatikus összegzés ki van kapcsolva' : 'az automatikus összegzés még be van kapcsolva');
    }
    if (c.alapUtvonal !== undefined && r.rip.alapUtvonal !== c.alapUtvonal) {
      hibak.push(c.alapUtvonal ? 'nem hirdeti az alapértelmezett útvonalat' : 'hirdeti az alapértelmezett útvonalat, pedig nem kellene');
    }
    if (hibak.length) return { ok: false, megjegyzes: hibak.join('; ') + '.' };
    const reszek = [`RIPv${r.rip.verzio || 1}`, `hálózatok: ${r.rip.halozatok.join(', ') || '–'}`];
    if (r.rip.passziv.length) reszek.push(`passzív: ${r.rip.passziv.map(rovid).join(', ')}`);
    reszek.push(r.rip.autoSummary ? 'auto-summary be' : 'auto-summary ki');
    return { ok: true, megjegyzes: reszek.join(', ') + '.' };
  },

  /** RIPng egy routeren: IPv6-továbbítás, mely interfészeken fut (és melyiken nem), default route hirdetése. */
  ripng(f, c) {
    const r = f.eszkoz(c.eszkoz);
    if (r.gyarto === 'juniper') return junosRip(r, c, 6);
    if (!r.ipv6Routing) return { ok: false, megjegyzes: `${c.eszkoz}-en nincs bekapcsolva az IPv6-továbbítás (unicast routing).` };
    const hibak = [];
    const port = (n) => r.portok.find((p) => p.nev === n);
    for (const n of c.interfeszek || []) if (!port(n).ripng) hibak.push(`${rovid(n)}: nincs rajta RIPng`);
    for (const n of c.nemInterfeszek || []) if (port(n).ripng) hibak.push(`${rovid(n)}: fut rajta RIPng, pedig nem kellene`);
    for (const [n, mit] of Object.entries(c.alapUtvonal || {})) {
      if (port(n).ripngAlap !== mit) hibak.push(`${rovid(n)}: nem hirdeti a ::/0-t (${mit})`);
    }
    if (hibak.length) return { ok: false, megjegyzes: hibak.join('; ') + '.' };
    const be = r.portok.filter((p) => p.ripng).map((p) => rovid(p.nev));
    return { ok: true, megjegyzes: `RIPng fut itt: ${be.join(', ') || '–'}.` };
  },

  /**
   * OSPF-folyamat egy routeren: { eszkoz, csalad?: 4|6, routerId, interfeszek, nemInterfeszek, terulet,
   * passziv, referencia, alapUtvonal }. A router ID a ténylegesen használt (nem csak a beírt) érték.
   */
  ospf(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const cs = c.csalad || 4;
    const o = ospfBeall(r, cs);
    const nev = cs === 4 ? 'OSPF' : 'OSPFv3';
    if (!o) {
      if (c.nemInterfeszek && !c.interfeszek && !c.routerId) return { ok: true, megjegyzes: `${c.eszkoz}-en nem fut ${nev} – ahogy kell.` };
      return { ok: false, megjegyzes: `${c.eszkoz}-en nem fut ${nev}.` };
    }
    const a = ospfAllapot(r, cs);
    const hibak = [];
    if (c.routerId) {
      if (!a.fut) hibak.push(`a folyamat nem fut (nincs router ID)`);
      else if (a.rid !== c.routerId) {
        hibak.push(o.routerId === c.routerId
          ? `a router ID be van írva (${c.routerId}), de még a régi (${a.rid}) érvényes – újra kell indítani a folyamatot`
          : `a router ID most ${a.rid} (${c.routerId} kellene)`);
      }
    }
    for (const n of c.interfeszek || []) {
      const t = ospfTerulet(r, r.portok.find((p) => p.nev === n), cs);
      if (!t) hibak.push(`${rovid(n)}: nincs az ${nev}-ben`);
      else if (c.terulet !== undefined && t.terulet !== c.terulet) hibak.push(`${rovid(n)}: a ${t.terulet}-s területben van (${c.terulet} kellene)`);
    }
    for (const n of c.nemInterfeszek || []) {
      if (ospfTerulet(r, r.portok.find((p) => p.nev === n), cs)) hibak.push(`${rovid(n)}: fut rajta az ${nev}, pedig nem kellene`);
    }
    for (const n of c.passziv || []) if (!passzivE(r, r.portok.find((p) => p.nev === n), cs)) hibak.push(`${rovid(n)} nem passzív`);
    if (c.referencia !== undefined && o.referencia !== c.referencia) hibak.push(`a referencia-sávszélesség most ${o.referencia} (${c.referencia} kellene)`);
    if (c.alapUtvonal !== undefined && !!o.alapUtvonal !== c.alapUtvonal) {
      hibak.push(c.alapUtvonal ? 'nem hirdeti az alapértelmezett útvonalat' : 'hirdeti az alapértelmezett útvonalat, pedig nem kellene');
    }
    if (hibak.length) return { ok: false, megjegyzes: hibak.join('; ') + '.' };
    const be = r.portok.filter((p) => ospfTerulet(r, p, cs)).map((p) => rovid(p.nev));
    return { ok: true, megjegyzes: `${nev}, router ID ${a.rid || '–'}, interfészek: ${be.join(', ') || '–'}.` };
  },

  /** Egy szomszédság: { eszkoz, szomszed (router ID), port?, allapot: 'FULL', szerep?: 'DR'|'BDR'|'DROTHER'|'-', csalad? } */
  'ospf-szomszed'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const cs = c.csalad || 4;
    const a = ospfAllapot(r, cs);
    if (!a.fut) return { ok: false, megjegyzes: `${c.eszkoz}-en nem fut ${cs === 4 ? 'OSPF' : 'OSPFv3'}.` };
    let talalt = null;
    for (const I of a.ifek) {
      if (c.port && I.port !== c.port) continue;
      const n = I.szomszedok.find((x) => x.rid === c.szomszed);
      if (n) talalt = { I, n };
    }
    if (!talalt) return { ok: false, megjegyzes: `${c.eszkoz} nem látja szomszédként a(z) ${c.szomszed} routert${c.port ? ` a(z) ${rovid(c.port)} interfészen` : ''}.` };
    const { I, n } = talalt;
    const szerep = szomszedSzerep(I, n);
    const leiras = `${n.allapot}/${szerep}`;
    if (c.allapot && n.allapot !== c.allapot) return { ok: false, megjegyzes: `${c.eszkoz} – ${c.szomszed}: most ${leiras} (${c.allapot} kellene).` };
    if (c.szerep && szerep !== c.szerep) return { ok: false, megjegyzes: `${c.eszkoz} – ${c.szomszed}: most ${leiras} (${c.szerep === '-' ? 'pont-pont link kellene' : `${c.szerep} kellene`}).` };
    return { ok: true, megjegyzes: `${c.eszkoz} – ${c.szomszed} (${rovid(I.port)}): ${leiras}.` };
  },

  /**
   * Egy OSPF-interfész: { eszkoz, port, csalad?, halozatTipus: 'POINT_TO_POINT'|'BROADCAST', allapot: 'DR'|'BDR'|…,
   * koltseg, prioritas, hello, dead, hitelesites: 'md5', kulcs: { 1: 'jelszó' } }
   */
  'ospf-interfesz'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const cs = c.csalad || 4;
    const p = r.portok.find((x) => x.nev === c.port);
    const pb = cs === 4 ? p.ospf : p.ospf6;
    const a = ospfAllapot(r, cs);
    const I = a.ifek.find((x) => x.port === c.port);
    const hibak = [];
    if (c.halozatTipus && ospfHalozatTipus(p, cs) !== c.halozatTipus) hibak.push(`a hálózattípus most ${ospfHalozatTipus(p, cs)} (${c.halozatTipus} kellene)`);
    if (c.koltseg !== undefined && ospfKoltseg(r, p, cs) !== c.koltseg) hibak.push(`a költség most ${ospfKoltseg(r, p, cs)} (${c.koltseg} kellene)`);
    if (c.prioritas !== undefined && pb.prioritas !== c.prioritas) hibak.push(`a prioritás most ${pb.prioritas} (${c.prioritas} kellene)`);
    const idok = ospfIdokozok(p, cs);
    if (c.hello !== undefined && idok.hello !== c.hello) hibak.push(`a Hello-idő most ${idok.hello} mp (${c.hello} kellene)`);
    if (c.dead !== undefined && idok.dead !== c.dead) hibak.push(`a Dead-idő most ${idok.dead} mp (${c.dead} kellene)`);
    if (c.hitelesites && pb.hitelesites !== c.hitelesites) hibak.push(c.hitelesites === 'md5' ? 'nincs bekapcsolva az MD5-hitelesítés' : `a hitelesítés most: ${pb.hitelesites || 'nincs'}`);
    for (const [k, v] of Object.entries(c.kulcs || {})) {
      if (pb.kulcsok[k] === undefined) hibak.push(`nincs ${k}-es MD5-kulcs`);
      else if (pb.kulcsok[k] !== v) hibak.push(`a(z) ${k}-es kulcs jelszava nem egyezik`);
    }
    if (c.allapot) {
      if (!I) hibak.push('az interfészen nem fut az OSPF (vagy le van kapcsolva)');
      else if (I.allapot !== c.allapot) hibak.push(`az interfész szerepe most ${I.allapot === 'P2P' ? 'pont-pont' : I.allapot} (${c.allapot} kellene)`);
    }
    if (hibak.length) return { ok: false, megjegyzes: `${c.eszkoz} ${rovid(c.port)}: ${hibak.join('; ')}.` };
    const reszek = [ospfHalozatTipus(p, cs), `költség ${ospfKoltseg(r, p, cs)}`];
    if (I && I.tipus === 'BROADCAST') reszek.push(`szerep ${I.allapot}`);
    if (pb.hitelesites === 'md5') reszek.push('MD5');
    return { ok: true, megjegyzes: `${c.eszkoz} ${rovid(c.port)}: ${reszek.join(', ')}.` };
  },

  /**
   * EIGRP-folyamat egy routeren: { eszkoz, csalad?: 4|6, as?, routerId?, interfeszek?, nemInterfeszek?,
   * passziv?, autoSummary?, leallitva? }. A router ID a ténylegesen használt (nem csak a beírt) érték.
   */
  eigrp(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const cs = c.csalad || 4;
    const e = eigrpBeall(r, cs);
    const nev = cs === 4 ? 'EIGRP' : 'EIGRP IPv6';
    if (!e) {
      if (c.nemInterfeszek && !c.interfeszek && !c.routerId) return { ok: true, megjegyzes: `${c.eszkoz}-en nem fut ${nev} – ahogy kell.` };
      return { ok: false, megjegyzes: `${c.eszkoz}-en nem fut ${nev} (nincs „${cs === 4 ? 'router eigrp' : 'ipv6 router eigrp'}”).` };
    }
    const a = eigrpAllapot(r, cs);
    const hibak = [];
    if (c.as !== undefined && e.as !== c.as) hibak.push(`az AS-szám most ${e.as} (${c.as} kellene)`);
    if (c.leallitva !== undefined && !!e.leallitva !== c.leallitva) {
      hibak.push(c.leallitva ? 'a folyamat fut, pedig le kellene állítani' : 'a folyamat le van állítva (shutdown) – kell rá a „no shutdown”');
    }
    if (c.routerId) {
      if (!a.fut) hibak.push('a folyamat nem fut');
      else if (a.rid !== c.routerId) hibak.push(`a router ID most ${a.rid} (${c.routerId} kellene)`);
    }
    for (const n of c.interfeszek || []) {
      const p = r.portok.find((x) => x.nev === n);
      if (!eigrpPorton(r, p, cs)) hibak.push(`${rovid(n)}: nincs az ${nev}-ben`);
    }
    for (const n of c.nemInterfeszek || []) {
      const p = r.portok.find((x) => x.nev === n);
      if (eigrpPorton(r, p, cs)) hibak.push(`${rovid(n)}: fut rajta az ${nev}, pedig nem kellene`);
    }
    for (const n of c.passziv || []) if (!eigrpPasszivE(r, r.portok.find((p) => p.nev === n), cs)) hibak.push(`${rovid(n)} nem passzív`);
    if (c.autoSummary !== undefined && !!e.autoSummary !== c.autoSummary) {
      hibak.push(c.autoSummary ? 'az automatikus összevonás ki van kapcsolva' : 'az automatikus összevonás (auto-summary) még be van kapcsolva');
    }
    if (hibak.length) return { ok: false, megjegyzes: hibak.join('; ') + '.' };
    const be = r.portok.filter((p) => eigrpPorton(r, p, cs)).map((p) => rovid(p.nev));
    return { ok: true, megjegyzes: `${nev} AS ${e.as}, router ID ${a.rid || '–'}, interfészek: ${be.join(', ') || '–'}.` };
  },

  /** Egy EIGRP-szomszédság: { eszkoz, cim (a szomszéd címe), port?, csalad? } */
  'eigrp-szomszed'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const cs = c.csalad || 4;
    const nev = cs === 4 ? 'EIGRP' : 'EIGRP IPv6';
    if (!eigrpAllapot(r, cs).fut) return { ok: false, megjegyzes: `${c.eszkoz}-en nem fut ${nev}.` };
    const lista = eigrpSzomszedok(r, cs);
    const cim = cs === 4 ? c.cim : ipv6Szoveg(ipv6ElemezSzoveg(c.cim));
    const n = lista.find((x) => x.cim === cim && (!c.port || x.port === c.port));
    if (!n) {
      const vannak = lista.map((x) => `${x.cim} (${rovid(x.port)})`).join(', ') || 'senki';
      return { ok: false, megjegyzes: `${c.eszkoz} nem látja szomszédként ${cim}-t. Most ezeket látja: ${vannak}.` };
    }
    return { ok: true, megjegyzes: `${c.eszkoz} – ${n.cim} (${rovid(n.port)}): szomszédság él.` };
  },

  /**
   * Topológiabejegyzés: { eszkoz, halozat: '172.16.1.0/24', csalad?, fd?, successor? (a következő
   * ugrás címe), fs?: true|false (van-e feasible successor), allapot?: 'P'|'A' }
   */
  'eigrp-topologia'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const cs = c.csalad || 4;
    if (!eigrpAllapot(r, cs).fut) return { ok: false, megjegyzes: `${c.eszkoz}-en nem fut EIGRP.` };
    const t = eigrpBejegyzes(r, cs, c.halozat);
    if (!t) return { ok: false, megjegyzes: `${c.eszkoz} topológiatáblájában nincs ${c.halozat}.` };
    const succ = t.forrasok.filter((x) => x.successor);
    const fsek = t.forrasok.filter((x) => x.fs);
    const hibak = [];
    if (c.allapot && t.allapot !== c.allapot) hibak.push(`az állapota most ${t.allapot === 'A' ? 'Active' : 'Passive'}`);
    if (c.fd !== undefined && t.fd !== c.fd) hibak.push(`az FD most ${t.fd} (${c.fd} kellene)`);
    if (c.successor && !succ.some((x) => x.cim === c.successor)) {
      hibak.push(`a successor most ${succ.map((x) => x.cim).join(', ') || 'nincs'} (${c.successor} kellene)`);
    }
    if (c.fs !== undefined && (fsek.length > 0) !== c.fs) {
      hibak.push(c.fs
        ? 'nincs feasible successora, pedig kellene lennie (AD < FD)'
        : `van feasible successora (${fsek.map((x) => x.cim).join(', ')}), pedig nem szabadna lennie`);
    }
    if (hibak.length) return { ok: false, megjegyzes: `${c.eszkoz} – ${c.halozat}: ${hibak.join('; ')}.` };
    return {
      ok: true,
      megjegyzes: `${c.eszkoz} – ${c.halozat}: FD ${t.fd}, successor ${succ.map((x) => x.cim).join(', ') || '–'}, `
        + `feasible successor: ${fsek.length ? fsek.map((x) => `${x.cim} (AD ${x.ad})`).join(', ') : 'nincs'}.`,
    };
  },

  /**
   * Statikus útvonal a konfigurációban: { eszkoz, halozat: 'X/n' | '::/0', kovetkezo, ad?: 5, track?: true, figyeles?: true }.
   * ad: ha nincs megadva, 1-nek (alapérték) kell lennie. Gyártófüggetlen (ip route / /ip route).
   */
  statikus(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const [h, l] = c.halozat.split('/');
    const v6 = h.includes(':');
    const kulcs = v6 ? `${ipv6Normal(h)}/${l}` : null;
    const lista = v6
      ? (r.statikus6 || []).filter((x) => { const [a, b] = x.prefix.split('/'); return `${ipv6Normal(a)}/${b}` === kulcs; })
      : (r.statikus || []).filter((x) => x.halozat === h && prefixHossz(x.maszk) === Number(l));
    const gw = v6 ? ipv6Normal(c.kovetkezo) : c.kovetkezo;
    const jok = lista.filter((x) => x.kovetkezo && (v6 ? ipv6Normal(x.kovetkezo) : x.kovetkezo) === gw);
    if (!jok.length) return { ok: false, megjegyzes: `${c.eszkoz}: nincs ${c.halozat} statikus útvonal ${c.kovetkezo} felé.` };
    const ad = c.ad || 1;
    const e = jok.find((x) => (x.ad || 1) === ad);
    if (!e) return { ok: false, megjegyzes: `${c.eszkoz}: a(z) ${c.kovetkezo} felé menő útvonal AD-ja ${jok[0].ad || 1} (${ad} kellene).` };
    if (c.track && !(e.track && (r.trackek || {})[e.track] && r.trackek[e.track].tipus === 'sla')) {
      return { ok: false, megjegyzes: `${c.eszkoz}: az útvonalhoz nincs IP SLA-s track kötve.` };
    }
    // Juniper: services rpm + ip-monitoring szabály adja a tartalék útvonalat.
    if (c.monitor && !jok.some((x) => x.monitor && Object.keys(r.slak || {}).some((k) => r.trackek[x.track] && k.startsWith(`${r.trackek[x.track].probe}/`)))) {
      return { ok: false, megjegyzes: `${c.eszkoz}: nincs RPM-méréshez kötött ip-monitoring útvonal ${c.kovetkezo} felé.` };
    }
    if (c.figyeles && e.figyeles !== 'ping') return { ok: false, megjegyzes: `${c.eszkoz}: az útvonalon nincs check-gateway=ping.` };
    return { ok: true, megjegyzes: `${c.eszkoz}: ${c.halozat} → ${c.kovetkezo}, AD ${ad}${c.track || c.figyeles ? ', figyeléssel' : ''}.` };
  },

  /** Ellenpróba: ne legyen statikus útvonal erre a következő ugrásra: { eszkoz, kovetkezo } */
  'statikus-nincs'(f, c) {
    const van = (f.eszkoz(c.eszkoz).statikus || []).some((x) => x.kovetkezo === c.kovetkezo);
    return van
      ? { ok: false, megjegyzes: `${c.eszkoz}: még ott van a(z) ${c.kovetkezo} felé mutató útvonal.` }
      : { ok: true, megjegyzes: `${c.eszkoz}: nincs ${c.kovetkezo} felé mutató útvonal.` };
  },

  /** Elindított IP SLA mérés egy cím felé: { eszkoz, cel } */
  sla(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const s = Object.values(r.slak || {}).find((x) => x.cel === c.cel);
    if (!s) return { ok: false, megjegyzes: `${c.eszkoz}: nincs IP SLA mérés a(z) ${c.cel} címre.` };
    if (!s.idozitett) return { ok: false, megjegyzes: `${c.eszkoz}: a mérés nincs elindítva (ip sla schedule).` };
    return { ok: true, megjegyzes: `${c.eszkoz}: a(z) ${c.cel} mérése fut.` };
  },

  /** IPv6-továbbítás be van-e kapcsolva. */
  'ipv6-routing'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    return r.ipv6Routing
      ? { ok: true, megjegyzes: 'Az IPv6-továbbítás be van kapcsolva.' }
      : { ok: false, megjegyzes: `${c.eszkoz} nem továbbít IPv6-csomagokat (gyárilag ki van kapcsolva).` };
  },

  /**
   * Útvonal a routing táblában: { eszkoz, halozat: '172.16.3.0/24', kod?: 'R', port?: 'Serial0/1/0', nincs?: true }.
   * „nincs: true” – ellenpróba: ez az útvonal NE legyen a táblában.
   */
  utvonal(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const e = bejegyzes(r, c.halozat);
    const jo = e && !e.lehetLe;
    if (c.nincs) {
      if (jo) return { ok: false, megjegyzes: `${c.eszkoz} táblájában ott van: ${e.kod} ${c.halozat} – pedig nem kellene.` };
      return { ok: true, megjegyzes: `${c.eszkoz} táblájában nincs ${c.halozat} – ahogy kell.` };
    }
    if (!jo) return { ok: false, megjegyzes: `${c.eszkoz} táblájában nincs ${c.halozat}${e && e.lehetLe ? ' (csak „possibly down” állapotban)' : ''}.` };
    if (c.kod && e.kod !== c.kod) return { ok: false, megjegyzes: `${c.halozat} megvan, de ${e.kod} kódú (${c.kod} kellene).` };
    const utak = e.utak.map((u) => u.port || (u.kovetkezo !== null && u.kovetkezo !== undefined ? kovSzoveg(u.kovetkezo) : '')).filter(Boolean);
    if (c.port && !e.utak.some((u) => u.port === c.port)) {
      return { ok: false, megjegyzes: `${c.halozat} most erre megy: ${utak.map(rovid).join(', ')} (${rovid(c.port)} felé kellene).` };
    }
    if (c.kovetkezo && !e.utak.some((u) => u.kovetkezo !== null && u.kovetkezo !== undefined && kovSzoveg(u.kovetkezo) === c.kovetkezo)) {
      return { ok: false, megjegyzes: `${c.halozat} most erre megy: ${utak.map(rovid).join(', ') || '–'} (a(z) ${c.kovetkezo} felé kellene).` };
    }
    return { ok: true, megjegyzes: `${e.kod} ${c.halozat} [${e.ad}/${e.metrika}]${utak.length ? ' – ' + utak.map(rovid).join(', ') : ''}` };
  },

  /**
   * BGP-folyamat: { eszkoz, as, routerId, halozatok: ['X/n'] (amit ténylegesen hirdet), nincsHalozat: ['X/n']
   * (ami NE legyen beállítva) }. Gyártófüggetlen: Ciscón a router bgp, RouterOS-ben az instance és a
   * kapcsolatok címlistái.
   */
  bgp(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const cfg = bgpKonfig(r);
    if (!cfg) return { ok: false, megjegyzes: `${c.eszkoz}-en nincs BGP beállítva.` };
    const a = bgpAllapot(r);
    const hibak = [];
    if (c.as !== undefined && cfg.as !== c.as) hibak.push(cfg.as ? `a saját AS most ${cfg.as} (${c.as} kellene)` : `nincs megadva a saját AS (${c.as} kellene)`);
    if (c.routerId && a.rid !== c.routerId) hibak.push(`a router ID most ${a.rid || 'nincs'} (${c.routerId} kellene)`);
    const beallitott = new Set(cfg.szomszedok.flatMap((n) => n.halozatok.map((x) => `${ipSzoveg(x.halozat)}/${x.hossz}`)));
    if (!cfg.ros && r.bgp) for (const n of r.bgp.halozatok) beallitott.add(`${n.cim}/${n.hossz}`);
    for (const h of c.halozatok || []) {
      if (a.sajatok.includes(h)) continue;
      hibak.push(beallitott.has(h) ? `a(z) ${h} be van állítva, de nincs pontosan így a routing táblában` : `nem hirdeti a(z) ${h} hálózatot`);
    }
    for (const h of c.nincsHalozat || []) if (beallitott.has(h)) hibak.push(`a hibás ${h} még mindig be van állítva`);
    if (hibak.length) return { ok: false, megjegyzes: hibak.join('; ') + '.' };
    return { ok: true, megjegyzes: `AS ${cfg.as}, router ID ${a.rid}, hirdetett saját hálózat: ${a.sajatok.join(', ') || '–'}.` };
  },

  /** Egy BGP-szomszédság: { eszkoz, cim, as?, allapot: 'Established' } */
  'bgp-szomszed'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    if (!bgpKonfig(r)) return { ok: false, megjegyzes: `${c.eszkoz}-en nincs BGP beállítva.` };
    const n = bgpSzomszedok(r).find((x) => x.cim === c.cim);
    if (!n) return { ok: false, megjegyzes: `${c.eszkoz}-en nincs beállítva a(z) ${c.cim} szomszéd.` };
    if (c.as !== undefined && n.remoteAs !== null && n.remoteAs !== c.as) return { ok: false, megjegyzes: `${c.eszkoz}: a(z) ${c.cim} szomszéd AS-e most ${n.remoteAs} (${c.as} kellene).` };
    const allapot = c.allapot || 'Established';
    const most = n.leallitva ? 'lekapcsolva (shutdown / disabled)' : n.allapot;
    if (n.leallitva || n.allapot !== allapot) return { ok: false, megjegyzes: `${c.eszkoz} – ${c.cim}: most ${most} (${allapot} kellene).` };
    return { ok: true, megjegyzes: `${c.eszkoz} – ${c.cim} (AS ${n.tanultAs || n.remoteAs}): ${n.allapot}, ${n.elotag} hálózatot kapott.` };
  },

  /** A legjobb BGP-út egy hálózathoz: { eszkoz, halozat: 'X/n', asPath: '65002' | '65003 65002', kovetkezo?, localPref? } */
  'bgp-ut'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const b = bgpBejegyzes(r, c.halozat);
    const legjobb = b && b.utak.find((u) => u.legjobb);
    if (!legjobb) return { ok: false, megjegyzes: `${c.eszkoz} BGP-táblájában nincs (érvényes) út ide: ${c.halozat}.` };
    const ut = legjobb.asPath.join(' ');
    if (c.asPath !== undefined && ut !== String(c.asPath)) {
      return { ok: false, megjegyzes: `${c.halozat}: a legjobb út AS_PATH-ja most „${ut || 'saját'}” („${c.asPath}” kellene).` };
    }
    if (c.kovetkezo && legjobb.kovetkezo !== c.kovetkezo) return { ok: false, megjegyzes: `${c.halozat}: a legjobb út most ${legjobb.kovetkezo} felé megy (${c.kovetkezo} kellene).` };
    const lp = legjobb.localPref === undefined ? 100 : legjobb.localPref;
    if (c.localPref !== undefined && lp !== c.localPref) return { ok: false, megjegyzes: `${c.halozat}: a legjobb út LOCAL_PREF-je most ${lp} (${c.localPref} kellene).` };
    if (c.med !== undefined && legjobb.med !== c.med) return { ok: false, megjegyzes: `${c.halozat}: a legjobb út MED-je most ${legjobb.med ?? 'nincs'} (${c.med} kellene).` };
    return { ok: true, megjegyzes: `${c.halozat}: legjobb út ${legjobb.kovetkezo}, AS_PATH ${ut || '(saját)'}; összesen ${b.utak.length} út ismert.` };
  },

  /** A router NEM hirdeti ezt a hálózatot ennek a szomszédnak: { eszkoz, cim, halozat: 'X/n' } */
  'bgp-nem-hirdet'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const n = bgpKonfig(r) && bgpSzomszedok(r).find((x) => x.cim === c.cim);
    if (!n || n.allapot !== 'Established') return { ok: false, megjegyzes: `${c.eszkoz} – ${c.cim}: nincs élő BGP-szomszédság.` };
    if (bgpHirdetett(r, n.kulcs).some((x) => x.kulcs === c.halozat)) return { ok: false, megjegyzes: `${c.eszkoz} még hirdeti ezt a(z) ${c.cim} szomszédnak: ${c.halozat}.` };
    return { ok: true, megjegyzes: `${c.eszkoz} nem hirdeti ${c.cim} felé: ${c.halozat}.` };
  },

  'pc-ip'(f, c) {
    const pc = f.eszkoz(c.eszkoz);
    if (!pc.ip) return { ok: false, megjegyzes: `${c.eszkoz}-nek még nincs IP-címe (kattints a gépre).` };
    const hibak = [];
    if (pc.ip !== c.ip) hibak.push(`IP-cím most: ${pc.ip} (${c.ip} kellene)`);
    if (pc.maszk !== c.maszk) hibak.push(`maszk most: ${pc.maszk || 'nincs'} (${c.maszk} kellene)`);
    if (c.atjaro && pc.atjaro !== c.atjaro) hibak.push(`alapértelmezett átjáró most: ${pc.atjaro || 'nincs'} (${c.atjaro} kellene)`);
    if (hibak.length) return { ok: false, megjegyzes: hibak.join('; ') + '.' };
    return { ok: true, megjegyzes: `${pc.ip} / ${pc.maszk}` };
  },
};

/** A cél PC tervezett IP-címe (a feladat címtervéből). */
function tervezettIp(f, nev) {
  const sor = (f.feladat.cimterv || []).find((s) => s.eszkoz === nev);
  return sor ? sor.ip : f.eszkoz(nev).ip;
}

const PING_SZOVEG = {
  valasz: 'Megjött a válasz.',
  idotullepes: 'Nem jött válasz (Request timed out).',
  elerhetetlen: 'Nem jött ARP-válasz: a cél nem érhető el ebben a szórási tartományban (Destination host unreachable).',
  hiba: 'A ping el sem indult: nincs IP-cím, vagy a cél másik hálózatban van, és nincs alapértelmezett átjáró.',
  'halozat-elerhetetlen': 'Egy router visszaszólt: nincs útvonala a célhálózat felé, vagy egy ACL / tűzfalszabály tiltja (Destination net unreachable).',
  'ttl-lejart': 'Lejárt a TTL útközben (hurok?).',
  'ido-lejart': 'Lejárt a TTL útközben (hurok?).',
};

/** Egy ping az eszköz fajtájától függően (PC vagy router). */
function egyProbaPing(f, honnan, ip, cb) {
  const e = f.eszkoz(honnan);
  if (e.tipus === 'router') {
    routerPing(f.halozat, e, ip, (v) => cb(v.fajta === 'elerhetetlen' ? { ...v, fajta: 'halozat-elerhetetlen' } : v));
  } else {
    egyPing(f.halozat, e, ip, cb);
  }
}

/** A próbát igénylő célok: (f, c, kesz(eredmeny)) */
const PROBA_CELOK = {
  /** TCP-kapcsolódás és névfeloldás (ellenorzo-tuzfal.js). */
  ...TUZFAL_PROBA_CELOK,
  ...FHRP_PROBA_CELOK,
  /**
   * ping { honnan, cel (a címterv szerinti gép) vagy ip, vart: true|false, db: hány pingnek kell sikerülnie }
   * Ha routerek is vannak, előtte „bemelegítő” pingek mennek (nem számítanak): az első csomagok
   * gyakran elvesznek, amíg a routerek ARP-pal megkeresik a következő ugrást.
   */
  ping(f, c, kesz) {
    const ip = c.ip || tervezettIp(f, c.cel);
    const db = c.db || 1;
    const vart = c.vart !== false;
    const eredmenyek = [];
    // Bemelegítés: legfeljebb 3 ping, amíg az első válasz meg nem jön (útközben minden router ARP-ozhat).
    // Csak az időtúllépés lehet ARP miatti; más hibánál (pl. nincs útvonal) nincs értelme tovább próbálni.
    let bemelegites = f.halozat.eszkozok.some((x) => x.tipus === 'router' || x.l3 || (x.tipus === 'switch' && x.mtUtak)) ? 3 : 0;
    let elment = bemelegites === 0;
    // meleg: ennyi további sikeres próbaping a bemelegítésben (két egyenlő költségű útnál mindkét útvonal ARP-ját fel kell tölteni).
    let extra = c.meleg || 0;
    const kovetkezo = () => {
      egyProbaPing(f, c.honnan, ip, (e) => {
        if (bemelegites > 0) {
          if (e.fajta === 'valasz') {
            elment = true;
            if (extra > 0) {
              extra--;
              return f.halozat.ora.utemez(1, kovetkezo);
            }
          }
          bemelegites = e.fajta === 'idotullepes' ? bemelegites - 1 : 0;
          return f.halozat.ora.utemez(1, kovetkezo);
        }
        eredmenyek.push(e);
        // Ha a bemelegítés alatt egyszer sem ment át, egy (sikertelen) próba is elég az ítélethez.
        const kell = elment || e.fajta === 'valasz' ? db : 1;
        if (eredmenyek.length < kell) return f.halozat.ora.utemez(1, kovetkezo);
        const sikeres = eredmenyek.filter((x) => x.fajta === 'valasz').length;
        const ok = vart ? sikeres === db && eredmenyek.length === db : sikeres === 0;
        const rossz = eredmenyek.find((x) => (x.fajta === 'valasz') !== vart) || eredmenyek[0];
        let megjegyzes = `${c.honnan} → ${ip}: `;
        if (eredmenyek.length > 1) megjegyzes += `${eredmenyek.length} pingből ${sikeres} sikerült. `;
        megjegyzes += PING_SZOVEG[rossz.fajta] || rossz.fajta;
        if (rossz.kitol && rossz.fajta !== 'valasz') megjegyzes += ` (${rossz.kitol})`;
        if (!vart && sikeres) megjegyzes += ' Pedig ennek nem szabadna sikerülnie!';
        if (vart && eredmenyek.length > 1 && sikeres > 0 && sikeres < eredmenyek.length) megjegyzes += ' Hol megy, hol nem – nézd meg, nincs-e két út ugyanoda.';
        kesz({ ok, megjegyzes });
      });
    };
    kovetkezo();
  },

  szoras(f, c, kesz) {
    szorasProba(f.halozat, f.eszkoz(c.honnan), (kik) => {
      const nevek = c.elerje.concat(c.neErje);
      const elerte = nevek.filter((n) => kik.includes(f.eszkoz(n)));
      const hianyzik = (c.elerje || []).filter((n) => !elerte.includes(n));
      const tilos = (c.neErje || []).filter((n) => elerte.includes(n));
      const reszek = [`Eljutott ide: ${elerte.length ? elerte.join(', ') : 'senkihez'}.`];
      if (hianyzik.length) reszek.push(`Nem jutott el ide, pedig kellene: ${hianyzik.join(', ')}.`);
      if (tilos.length) reszek.push(`Ide nem szabadna eljutnia (más VLAN): ${tilos.join(', ')}.`);
      kesz({ ok: hianyzik.length === 0 && tilos.length === 0, megjegyzes: reszek.join(' ') });
    });
  },
};

/**
 * Egy állapot-cél azonnali kiértékelése (a bemutató is ezt használja a lépések teljesülésének
 * eldöntésére). Ismeretlen típusnál null.
 * @returns {Eredmeny|null}
 */
export function allapotCel(f, c) {
  const fn = ALLAPOT_CELOK[c.tipus];
  return fn ? fn(f, c) : null;
}

/** Próbát igényel-e a cél (ezek animálva, egymás után futnak). */
export function probaE(cel) {
  return !!PROBA_CELOK[cel.tipus];
}

/**
 * Az összes cél ellenőrzése. Az állapot-célok azonnal, a próbák egymás után, a szimulált
 * órán futnak (a böngészőben valós időben, animálva; a tesztekben az óra léptetésével).
 * @param {import('./betolto.js').BetoltottFeladat} f
 * @param {{indul?: (i: number) => void, lepes?: (i: number, e: Eredmeny) => void,
 *          kesz?: (eredmenyek: Eredmeny[]) => void, szunet?: number}} [figyelok]
 * @returns {Eredmeny[]} – a (később kitöltődő) eredménylista
 */
export function ellenoriz(f, { indul = () => {}, lepes = () => {}, kesz = () => {}, szunet = 0 } = {}) {
  const celok = f.feladat.celok;
  const eredmenyek = new Array(celok.length).fill(null);
  const probak = [];
  celok.forEach((c, i) => {
    if (ALLAPOT_CELOK[c.tipus]) {
      eredmenyek[i] = ALLAPOT_CELOK[c.tipus](f, c);
      lepes(i, eredmenyek[i]);
    } else if (PROBA_CELOK[c.tipus]) {
      probak.push(i);
    } else {
      throw new Error(`Ismeretlen céltípus: ${c.tipus}`);
    }
  });

  const kovetkezo = (k) => {
    if (k >= probak.length) return kesz(eredmenyek);
    const i = probak[k];
    indul(i);
    PROBA_CELOK[celok[i].tipus](f, celok[i], (e) => {
      eredmenyek[i] = e;
      lepes(i, e);
      // Egy kis szünet a próbák között, hogy a csomagok ne keveredjenek a rajzon.
      f.halozat.ora.utemez(szunet, () => kovetkezo(k + 1));
    });
  };
  kovetkezo(0);
  return eredmenyek;
}

/**
 * Junos RIP / RIPng: mely interfészeken van szomszéd-beállítás, és mit enged ki az export házirend
 * (exportAlap: az alapértelmezett útvonalat, exportTanult: a RIP-ből tanult útvonalakat).
 */
function junosRip(r, c, csalad) {
  const nev = csalad === 4 ? 'RIP' : 'RIPng';
  const portok = ripPortok(r, csalad).map((p) => p.nev);
  if (!portok.length) return { ok: false, megjegyzes: `${c.eszkoz}-en nem fut ${nev}.` };
  const lancok = (csalad === 4 ? r.rip.export : r.ripExport6) || {};
  const atmegy = (protokoll, cim, hossz) => portok.every((p) => junosSzur(r, lancok[p] || '', {
    protokoll, hossz, halozat: csalad === 4 ? ipSzam(cim) : ipv6ElemezSzoveg(cim),
  }));
  const hibak = [];
  for (const n of c.interfeszek || []) if (!portok.includes(n)) hibak.push(`${n}: nincs rajta ${nev}-szomszéd beállítva`);
  for (const n of c.nemInterfeszek || []) if (portok.includes(n)) hibak.push(`${n}: fut rajta ${nev}, pedig nem kellene`);
  if (c.exportAlap && !atmegy('static', csalad === 4 ? '0.0.0.0' : '::', 0)) hibak.push('az export házirend nem engedi ki az alapértelmezett útvonalat');
  const minta = csalad === 4 ? ['100.64.0.0', 24] : ['2001:db8:ffff:ffff::', 64];
  if (c.exportTanult && !atmegy(csalad === 4 ? 'rip' : 'ripng', ...minta)) hibak.push(`az export házirend nem adja tovább a ${nev}-ből tanult útvonalakat`);
  if (hibak.length) return { ok: false, megjegyzes: hibak.join('; ') + '.' };
  return { ok: true, megjegyzes: `${nev} fut itt: ${portok.join(', ')}.` };
}
