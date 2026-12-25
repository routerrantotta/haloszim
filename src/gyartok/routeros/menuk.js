/**
 * A RouterOS-szerű parancssor menüi – ADATKÉNT leírva (mint az IOS-parancsok a gyartok/ios alatt).
 *
 * A RouterOS parancssora menükből áll (/interface bridge port …), a menükben „elemek” vannak
 * (pl. bridge-portok), és minden menüben ugyanazok a parancsok működnek:
 *   add (új elem), set (módosítás), remove (törlés), print (listázás), enable/disable, export.
 * Ezért itt menünként csak azt írjuk le, milyen TULAJDONSÁGAI vannak az elemeknek
 * (pl. pvid, frame-types), és hogyan kerülnek be a modellbe (modell/mikrotik.js) – a parancsok
 * értelmezése közös (parancssor.js).
 *
 * Tulajdonság: { nev, tipus, sugo, mezo | olvas/ir, alap?, kotelezo?, min/max, ertekek, fajtak }
 *   tipus: nev | szoveg | bool | szam | enum | hid | interfesz | interfeszLista | vlanLista | cim
 *
 * A súgószövegek saját megfogalmazások (magyarul), nem a gyártói dokumentáció szövegei.
 */

import { switchChipLista, switchPortLista, switchSzabalyLista } from './menuk-megfigyeles.js';
import {
  KERETTIPUSOK, ujHid, ujHidPort, hidKeres, interfeszKeres, interfeszek, sorVlanjai, macSzoveg,
} from '../../modell/mikrotik.js';
import { tagsag, ismertVlanok, dinamikusTagok, hidMacTabla, hidPortja, l3Kapcsolat } from '../../mag/hid.js';
import { ipSzam, ipSzoveg, halozatSzam } from '../../mag/ip.js';
import { portValtozott } from '../../mag/halozat.js';
import { csatornaValtozott } from '../../mag/etherchannel.js';
import { bondLista } from './menuk-bonding.js';
import {
  stpValtozott, portCfg, stpPeldanyok, stpGyoker, edgeMukodik as edgeVan,
} from '../../mag/stp.js';

// ---------------------------------------------------------------------------
// Közös tulajdonságok
// ---------------------------------------------------------------------------

export const KOMMENT = { nev: 'comment', tipus: 'szoveg', mezo: 'komment', alap: '', sugo: 'Megjegyzés az elemhez (a listában ;;; után látszik)' };
export const LETILTVA = { nev: 'disabled', tipus: 'bool', mezo: 'letiltva', alap: false, sugo: 'Le van-e tiltva az elem (yes = nem működik)' };

const KERETTIPUS_SUGO = {
  'admit-all': 'címkés és címke nélküli keretet is fogad',
  'admit-only-untagged-and-priority-tagged': 'csak címke nélküli keretet fogad (access port)',
  'admit-only-vlan-tagged': 'csak VLAN-címkés keretet fogad (trunk port)',
};

/** Szám 16-os számrendszerben, RouterOS-módra (0x8000). */
export const hexSzoveg = (n) => `0x${Number(n).toString(16)}`;

/** A bridge STP-beállításának módosítása után: újraszámolás (a protokoll- és prioritásváltozás azonnal hat). */
const stpUtana = (sw) => {
  for (const hp of sw.hidPortok) if (!hp.letiltva) delete hp.stpLetiltva;
  stpValtozott(sw);
};

/** Egy bridge (híd) azonosítója a monitor kimenetében: 0x8000.AA:BB:CC:DD:EE:FF */
const hidAzon = (bid) => `${hexSzoveg(bid.prio)}.${macSzoveg(bid.mac)}`;

/** Egy interfész „fut-e” (running): van link, nincs letiltva; bridge: van működő portja; VLAN: a szülője fut. */
export function fut(sw, nev) {
  const i = interfeszKeres(sw, nev);
  if (!i) return false;
  if (i.fajta === 'ether' || i.fajta === 'bond') return i.elem.fent && !i.elem.leallitva;
  if (i.fajta === 'bridge') return !i.elem.letiltva;
  return !i.elem.letiltva && fut(sw, i.elem.interfesz);
}

/** Az interfész típusa a listában. */
function ifTipus(i) {
  if (i.elem && i.elem.tipus === 'Loopback') return 'loopback';
  return i.fajta === 'ether' ? 'ether' : i.fajta;
}

// ---------------------------------------------------------------------------
// Menük
// ---------------------------------------------------------------------------

/** /interface – minden interfész (csak listázni, tiltani, megjegyzést írni lehet) */
export const interfaceLista = {
  lista: true,
  nevMezo: 'name',
  szekcio: null,
  elemek: (sw) => interfeszek(sw).map((i) => ({ ...i, _sajat: i.elem })),
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', olvas: (e) => e.nev, csakOlvas: true, sugo: 'Az interfész neve' },
    { nev: 'default-name', tipus: 'nev', olvas: (e) => (e.fajta === 'ether' ? e.nev : ''), csakOlvas: true, sugo: 'A gyári név (csak a fizikai portoknál)' },
    { nev: 'type', tipus: 'nev', olvas: (e) => ifTipus(e), csakOlvas: true, sugo: 'Az interfész fajtája' },
    {
      nev: 'comment', tipus: 'szoveg', alap: '', sugo: KOMMENT.sugo,
      olvas: (e) => e.elem.komment || '',
      ir: (e, v) => { e.elem.komment = v; },
    },
    {
      nev: 'disabled', tipus: 'bool', alap: false, sugo: LETILTVA.sugo,
      olvas: (e) => (e.fajta === 'ether' || e.fajta === 'bond' ? e.elem.leallitva : e.elem.letiltva),
      ir: (e, v, sw) => {
        if (e.fajta === 'ether' || e.fajta === 'bond') {
          if (e.elem.leallitva !== v) {
            e.elem.leallitva = v;
            portValtozott(sw, e.elem);
            csatornaValtozott(sw, { azonnal: true });
          }
        } else e.elem.letiltva = v;
      },
    },
  ],
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => (e.fajta === 'ether' || e.fajta === 'bond' ? e.elem.leallitva : e.elem.letiltva) },
    { betu: 'R', nev: 'RUNNING', fn: (e, sw) => fut(sw, e.nev) },
    { betu: 'S', nev: 'SLAVE', fn: (e, sw) => e.fajta === 'ether' && (!!hidPortja(sw, e.nev) || !!e.elem.csatorna) },
  ],
  oszlopok: [
    { cim: 'NAME', ertek: (e) => e.nev },
    { cim: 'TYPE', ertek: (e) => ifTipus(e) },
    { cim: 'ACTUAL-MTU', ertek: () => '1500', jobbra: true },
    { cim: 'L2MTU', ertek: (e) => (e.fajta === 'vlan' ? '1588' : '1592'), jobbra: true },
    { cim: 'MAX-L2MTU', ertek: (e) => (e.fajta === 'ether' ? '10218' : ''), jobbra: true },
    { cim: 'MAC-ADDRESS', ertek: (e, sw) => macSzoveg(e.fajta === 'ether' || e.fajta === 'bond' ? e.elem.mac : e.fajta === 'bridge' ? e.elem.mac : (hidKeres(sw, e.elem.interfesz) || { mac: sw.mac }).mac) },
  ],
  nincsAdd: true,
};

/** /interface bridge */
const bridgeLista = {
  lista: true,
  nevMezo: 'name',
  szekcio: '/interface bridge',
  elemek: (sw) => sw.hidak,
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', mezo: 'nev', sugo: 'A bridge neve', alapNev: 'bridge' },
    { nev: 'dhcp-snooping', tipus: 'bool', mezo: 'dhcpSnooping', alap: false, sugo: 'DHCP snooping: szerverválaszt csak trusted portról enged' },
    { nev: 'vlan-filtering', tipus: 'bool', mezo: 'vlanSzures', alap: false, sugo: 'VLAN-szűrés: csak bekapcsolva számít a PVID és a VLAN-tábla' },
    { nev: 'pvid', tipus: 'szam', min: 1, max: 4094, mezo: 'pvid', alap: 1, sugo: 'A bridge saját (a switch processzora felé néző) VLAN-ja' },
    { nev: 'frame-types', tipus: 'enum', ertekek: KERETTIPUSOK, ertekSugo: KERETTIPUS_SUGO, mezo: 'kerettipus', alap: 'admit-all', sugo: 'Milyen kereteket fogad a bridge a processzortól' },
    { nev: 'ingress-filtering', tipus: 'bool', mezo: 'bemenetiSzures', alap: true, sugo: 'Bemeneti szűrés: eldobja a keretet, ha a bridge nem tagja a VLAN-jának' },
    {
      nev: 'ageing-time', tipus: 'szoveg', alap: '5m', elemez: ageingElemez,
      olvas: (e) => idoSzoveg(e.ageingIdo || 300000), ir: (e, v) => { e.ageingIdo = v; },
      sugo: 'Meddig marad meg egy megtanult MAC-cím a táblában, ha nem látszik róla forgalom (alapból 5m)',
    },
    {
      nev: 'protocol-mode', tipus: 'enum', ertekek: ['none', 'stp', 'rstp', 'mstp'], alap: 'rstp',
      ertekSugo: {
        none: 'nincs feszítőfa-protokoll (a kábelhurok így hurkot okoz!)',
        stp: 'klasszikus STP (802.1D): lassú, ~30 s az átváltás',
        rstp: 'gyors STP (802.1w): másodpercen belüli átváltás (gyári érték)',
        mstp: 'többpéldányos STP (802.1s): a VLAN-ok példányokba rendezve, régióval',
      },
      sugo: 'Melyik feszítőfa-protokollt használja a bridge',
      olvas: (e, sw) => sw.stp.mod,
      ir: (e, v, sw) => { sw.stp.mod = v; },
    },
    {
      nev: 'priority', tipus: 'hex', min: 0, max: 61440, lepes: 4096, alap: '0x8000', sugo: 'A bridge prioritása (hexa, 0x1000 többszöröse; kisebb = jobb, a gyökérhíd a legkisebb azonosítójú)',
      olvas: (e, sw) => hexSzoveg(sw.stp.prio),
      ir: (e, v, sw) => { sw.stp.prio = v; },
    },
    {
      nev: 'region-name', tipus: 'szoveg', alap: '', sugo: 'MSTP: az MST-régió neve (a régióban minden switchen azonos kell legyen)',
      olvas: (e, sw) => sw.stp.regio.nev,
      ir: (e, v, sw) => { sw.stp.regio.nev = v; },
    },
    {
      nev: 'region-revision', tipus: 'szam', min: 0, max: 65535, alap: 0, sugo: 'MSTP: az MST-régió revíziószáma (a régióban minden switchen azonos kell legyen)',
      olvas: (e, sw) => sw.stp.regio.revizio,
      ir: (e, v, sw) => { sw.stp.regio.revizio = v; },
    },
    KOMMENT,
    LETILTVA,
  ],
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => e.letiltva },
    { betu: 'R', nev: 'RUNNING', fn: (e) => !e.letiltva },
  ],
  reszletesKiiras: true,
  utana: stpUtana,
  monitor: hidMonitor,
  hozzaad(sw, ertekek) {
    let nev = ertekek.name;
    if (!nev) for (let i = 1; !nev || interfeszKeres(sw, nev); i++) nev = `bridge${i}`;
    if (interfeszKeres(sw, nev)) return 'failure: already have interface with such name';
    const h = ujHid(nev, sw.portok[0].mac);
    sw.hidak.push(h);
    return { elem: h };
  },
  modosit(sw, e, ertekek) {
    if (ertekek.name !== undefined && ertekek.name !== e.nev && interfeszKeres(sw, ertekek.name)) return 'failure: already have interface with such name';
    return null;
  },
  torol(sw, e) {
    sw.hidak = sw.hidak.filter((x) => x !== e);
  },
  /** A részletes (detail) kiírás tulajdonságai – a valódi eszköz sorrendjét követve, rövidítve. */
  reszletek(sw, e) {
    const r = [
      ['name', `"${e.nev}"`], ['mtu', 'auto'], ['actual-mtu', '1500'], ['l2mtu', '1592'], ['arp', 'enabled'], ['arp-timeout', 'auto'],
      ['mac-address', macSzoveg(e.mac)], ['protocol-mode', sw.stp.mod], ['fast-forward', 'yes'], ['igmp-snooping', 'no'],
    ];
    if (e.adminMac) r.push(['auto-mac', 'no'], ['admin-mac', macSzoveg(e.adminMac)]);
    else r.push(['auto-mac', 'yes']);
    r.push(['ageing-time', idoSzoveg(e.ageingIdo || 300000)], ['priority', hexSzoveg(sw.stp.prio)], ['max-message-age', '20s'], ['forward-delay', '15s'], ['transmit-hold-count', '6'],
      ['vlan-filtering', e.vlanSzures ? 'yes' : 'no']);
    if (e.vlanSzures) r.push(['ether-type', '0x8100'], ['pvid', String(e.pvid)], ['frame-types', e.kerettipus], ['ingress-filtering', e.bemenetiSzures ? 'yes' : 'no']);
    if (sw.stp.mod === 'mstp') r.push(['region-name', `"${sw.stp.regio.nev}"`], ['region-revision', String(sw.stp.regio.revizio)]);
    r.push(['dhcp-snooping', e.dhcpSnooping ? 'yes' : 'no']);
    return r;
  },
  exportExtra: (e) => (e.adminMac ? [['admin-mac', macSzoveg(e.adminMac)], ['auto-mac', 'no']] : []),
};

/** /interface bridge port */
const bridgePortLista = {
  lista: true,
  nevMezo: 'interface',
  szekcio: '/interface bridge port',
  elemek: (sw) => sw.hidPortok,
  tulajdonsagok: [
    { nev: 'interface', tipus: 'interfesz', fajtak: ['ether', 'bond', 'vlan'], mezo: 'interfesz', kotelezo: true, sugo: 'Melyik interfész legyen a bridge portja' },
    { nev: 'bridge', tipus: 'hid', mezo: 'hid', kotelezo: true, sugo: 'Melyik bridge-hez tartozzon' },
    { nev: 'pvid', tipus: 'szam', min: 1, max: 4094, mezo: 'pvid', alap: 1, sugo: 'A port VLAN-ja: a címke nélkül érkező keretek ebbe a VLAN-ba kerülnek' },
    { nev: 'frame-types', tipus: 'enum', ertekek: KERETTIPUSOK, ertekSugo: KERETTIPUS_SUGO, mezo: 'kerettipus', alap: 'admit-all', sugo: 'Milyen kereteket fogad a port (címkés, címke nélküli, mindkettő)' },
    { nev: 'ingress-filtering', tipus: 'bool', mezo: 'bemenetiSzures', alap: true, sugo: 'Bemeneti szűrés: eldobja a keretet, ha a port nem tagja a VLAN-jának' },
    {
      nev: 'edge', tipus: 'enum', ertekek: ['auto', 'yes', 'no'], alap: 'auto',
      ertekSugo: { auto: 'automatikus: élport, amíg nem érkezik rá BPDU (gyári)', yes: 'élport: azonnal továbbít (végponti eszköz portja)', no: 'nem élport: a szokásos szerepegyeztetés' },
      sugo: 'Élport (a PortFast megfelelője): végponti eszköz portja, azonnal továbbít',
      olvas: (e, sw) => ({ igen: 'yes', nem: 'no' }[portCfg(sw, e.interfesz).edge] || 'auto'),
      ir: (e, v, sw) => { portCfg(sw, e.interfesz).edge = { yes: 'igen', no: 'nem' }[v] || 'auto'; },
    },
    {
      nev: 'point-to-point', tipus: 'enum', ertekek: ['auto', 'yes', 'no'], alap: 'auto',
      ertekSugo: { auto: 'automatikus (gyári)', yes: 'pont-pont kapcsolat: a gyors átmenet működik', no: 'osztott közeg: a gyors átmenet nem működik' },
      sugo: 'Pont-pont kapcsolat-e a link (a gyors, javaslat–elfogadás alapú átmenethez kell)',
      olvas: (e, sw) => ({ p2p: 'yes', osztott: 'no' }[portCfg(sw, e.interfesz).linkTipus] || 'auto'),
      ir: (e, v, sw) => { const c = portCfg(sw, e.interfesz); if (v === 'auto') delete c.linkTipus; else c.linkTipus = v === 'yes' ? 'p2p' : 'osztott'; },
    },
    {
      nev: 'path-cost', tipus: 'szam', min: 1, max: 200000000, alap: 10, sugo: 'A port útköltsége (kisebb = jobb)',
      olvas: (e, sw) => (portCfg(sw, e.interfesz).koltseg !== undefined ? portCfg(sw, e.interfesz).koltseg : 10),
      ir: (e, v, sw) => { portCfg(sw, e.interfesz).koltseg = v; },
    },
    {
      nev: 'internal-path-cost', tipus: 'szam', min: 1, max: 200000000, alap: 10, sugo: 'MSTP: a port útköltsége a régión belül (példányokban)',
      olvas: (e, sw) => (portCfg(sw, e.interfesz).belsoKoltseg !== undefined ? portCfg(sw, e.interfesz).belsoKoltseg : 10),
      ir: (e, v, sw) => { portCfg(sw, e.interfesz).belsoKoltseg = v; },
    },
    {
      nev: 'priority', tipus: 'hex', min: 0, max: 240, lepes: 16, alap: '0x80', sugo: 'A port prioritása (hexa, 0x10 többszöröse; azonos költségnél kisebb = jobb)',
      olvas: (e, sw) => hexSzoveg(portCfg(sw, e.interfesz).portPrio !== undefined ? portCfg(sw, e.interfesz).portPrio : 128),
      ir: (e, v, sw) => { portCfg(sw, e.interfesz).portPrio = v; },
    },
    {
      nev: 'bpdu-guard', tipus: 'bool', alap: false, sugo: 'BPDU Guard: ha a portra BPDU érkezik, a port letiltódik (élporton a védelem a szabálytalan switch ellen)',
      olvas: (e, sw) => !!portCfg(sw, e.interfesz).bpduguard,
      ir: (e, v, sw) => { portCfg(sw, e.interfesz).bpduguard = v; },
    },
    {
      nev: 'learn', tipus: 'enum', ertekek: ['auto', 'yes', 'no'], alap: 'auto',
      ertekSugo: { auto: 'automatikus (gyári): tanul', yes: 'tanulja a MAC-címeket', no: 'nem tanul: csak a statikus host-sorok érvényesek' },
      sugo: 'Tanuljon-e MAC-címeket a porton', olvas: (e) => e.tanulas || 'auto', ir: (e, v) => { e.tanulas = v; },
    },
    {
      nev: 'unknown-unicast-flood', tipus: 'bool', alap: true, sugo: 'Ismeretlen célcímű (unicast) keretek kiküldése erre a portra',
      olvas: (e) => e.ismeretlenElaraszt !== false, ir: (e, v) => { e.ismeretlenElaraszt = v; },
    },
    { nev: 'trusted', tipus: 'bool', mezo: 'megbizhato', alap: false, sugo: 'DHCP snooping: megbízható port (a DHCP-szerver felé)' },
    KOMMENT,
    LETILTVA,
  ],
  monitor: hidPortMonitor,
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => e.letiltva, csakHaVan: true },
    { betu: 'I', nev: 'INACTIVE', fn: (e, sw) => e.letiltva || !hidKeres(sw, e.hid) || !fut(sw, e.interfesz) },
    { betu: 'H', nev: 'HW-OFFLOAD', fn: (e, sw) => !e.letiltva && !!hidKeres(sw, e.hid) && fut(sw, e.interfesz) && interfeszKeres(sw, e.interfesz).fajta === 'ether' },
  ],
  oszlopok: [
    { cim: 'INTERFACE', ertek: (e) => e.interfesz },
    { cim: 'BRIDGE', ertek: (e) => e.hid },
    { cim: 'HW', ertek: (e, sw) => (interfeszKeres(sw, e.interfesz) && interfeszKeres(sw, e.interfesz).fajta === 'ether' ? 'yes' : '') },
    { cim: 'PVID', ertek: (e) => String(e.pvid), jobbra: true },
    { cim: 'PRIORITY', ertek: (e, sw) => hexSzoveg(portCfg(sw, e.interfesz).portPrio !== undefined ? portCfg(sw, e.interfesz).portPrio : 128) },
    { cim: 'PATH-COST', ertek: (e, sw) => String(portCfg(sw, e.interfesz).koltseg !== undefined ? portCfg(sw, e.interfesz).koltseg : 10), jobbra: true },
    { cim: 'INTERNAL-PATH-COST', ertek: (e, sw) => String(portCfg(sw, e.interfesz).belsoKoltseg !== undefined ? portCfg(sw, e.interfesz).belsoKoltseg : 10), jobbra: true },
    { cim: 'HORIZON', ertek: () => 'none' },
  ],
  hozzaad(sw, ertekek) {
    if (sw.hidPortok.some((hp) => hp.interfesz === ertekek.interface)) return 'failure: device already added as bridge port';
    const hp = ujHidPort(ertekek.interface, ertekek.bridge);
    sw.hidPortok.push(hp);
    return { elem: hp };
  },
  modosit(sw, e, ertekek) {
    if (ertekek.interface !== undefined && ertekek.interface !== e.interfesz && sw.hidPortok.some((hp) => hp.interfesz === ertekek.interface)) {
      return 'failure: device already added as bridge port';
    }
    return null;
  },
  torol(sw, e) {
    sw.hidPortok = sw.hidPortok.filter((x) => x !== e);
  },
  utana: (sw) => { sw.macTabla = sw.macTabla.filter((b) => b.statikus); stpUtana(sw); },
  reszletek(sw, e) {
    const c = portCfg(sw, e.interfesz);
    return [
      ['interface', e.interfesz], ['bridge', e.hid], ['priority', hexSzoveg(c.portPrio !== undefined ? c.portPrio : 128)], ['path-cost', String(c.koltseg !== undefined ? c.koltseg : 10)],
      ['internal-path-cost', String(c.belsoKoltseg !== undefined ? c.belsoKoltseg : 10)],
      ['edge', { igen: 'yes', nem: 'no' }[c.edge] || 'auto'], ['point-to-point', { p2p: 'yes', osztott: 'no' }[c.linkTipus] || 'auto'], ['bpdu-guard', c.bpduguard ? 'yes' : 'no'], ['learn', e.tanulas || 'auto'], ['horizon', 'none'], ['hw', 'yes'],
      ['pvid', String(e.pvid)], ['frame-types', e.kerettipus], ['ingress-filtering', e.bemenetiSzures ? 'yes' : 'no'],
      ['trusted', e.megbizhato ? 'yes' : 'no'], ['unknown-unicast-flood', e.ismeretlenElaraszt === false ? 'no' : 'yes'], ['unknown-multicast-flood', 'yes'], ['broadcast-flood', 'yes'], ['tag-stacking', 'no'],
    ];
  },
};

// ---------------------------------------------------------------------------
// STP: monitor és msti
// ---------------------------------------------------------------------------

/** Egy „név: érték” lista a monitor kimenetéhez (a nevek jobbra igazítva, ahogy a RouterOS írja). */
function monitorSorok(parok) {
  const szel = Math.max(...parok.map(([n]) => n.length));
  return parok.map(([n, v]) => `${n.padStart(szel + 2)}: ${v}`);
}

/** A bridge fő (CIST / RSTP) példánya, ha az STP fut. */
function foPeldany(sw) {
  return stpPeldanyok(sw).find((x) => x.kulcs === 'c0' || x.kulcs === 'm0');
}

/** /interface bridge monitor – a gyökérhíd és a gyökérport adatai (csak olvasható állapot). */
function hidMonitor(sw, e) {
  const fut_ = !e.letiltva;
  const parok = [['state', fut_ ? 'enabled' : 'disabled'], ['current-mac-address', macSzoveg(e.mac)]];
  const pel = foPeldany(sw);
  if (sw.stp.mod === 'none' || !pel || !pel.gyoker) {
    parok.push(['root-bridge', 'yes'], ['root-bridge-id', hidAzon({ prio: sw.stp.prio, mac: e.mac })], ['root-path-cost', '0'], ['root-port', 'none']);
  } else {
    const gyoker = stpGyoker(sw, pel);
    parok.push(['root-bridge', gyoker ? 'yes' : 'no'], ['root-bridge-id', hidAzon(pel.gyoker.root)], ['root-path-cost', String(pel.gyoker.cost)],
      ['root-port', gyoker ? 'none' : pel.gyokerPort || 'none']);
  }
  const tagok = sw.hidPortok.filter((x) => x.hid === e.nev && !x.letiltva);
  parok.push(['port-count', String(tagok.length)]);
  if (pel && sw.stp.mod !== 'none') {
    const kijelolt = tagok.filter((x) => { const pp = pel.portok.get(x.interfesz); return pp && pp.szerep === 'kijelolt'; }).length;
    parok.push(['designated-port-count', String(kijelolt)]);
  }
  parok.push(['fast-forward', 'yes']);
  return monitorSorok(parok);
}

/** /interface bridge port monitor – a port STP-szerepe és állapota. */
function hidPortMonitor(sw, e) {
  const p = sw.portok.find((x) => x.nev === e.interfesz);
  const pel = foPeldany(sw);
  const pp = pel && pel.portok.get(e.interfesz);
  const SZEREP = { gyoker: 'root-port', kijelolt: 'designated-port', alternativ: 'alternate-port', tartalek: 'backup-port', letiltva: 'disabled-port' };
  const szerep = !p || e.letiltva || !pp ? 'disabled-port' : SZEREP[pp.szerep];
  const tovabbit = !!pp && pp.allapot === 'fwd';
  const tanul = !!pp && (pp.allapot === 'fwd' || pp.allapot === 'lrn');
  const c = portCfg(sw, e.interfesz);
  const sorszam = p ? sw.portok.indexOf(p) + 1 : 0;
  return monitorSorok([
    ['status', e.letiltva ? 'disabled' : 'in-bridge'], ['port-number', String(sorszam)], ['role', szerep],
    ['edge-port', p && pp && !e.letiltva && edgeVan(sw, p) ? 'yes' : 'no'], ['edge-port-discovery', c.edge === undefined || c.edge === 'auto' ? 'yes' : 'no'],
    ['point-to-point-port', c.linkTipus === 'osztott' ? 'no' : 'yes'], ['external-fdb', 'no'],
    ['sending-rstp', sw.stp.mod === 'stp' ? 'no' : 'yes'], ['learning', tanul ? 'yes' : 'no'], ['forwarding', tovabbit ? 'yes' : 'no'],
  ]);
}

/** /interface bridge msti – a MSTP-példányok (a VLAN–példány leképezés). */
const mstiLista = {
  lista: true,
  nevMezo: 'identifier',
  szekcio: '/interface bridge msti',
  elemek: (sw) => sw.stp.mstiK,
  tulajdonsagok: [
    { nev: 'bridge', tipus: 'hid', mezo: 'hid', kotelezo: true, sugo: 'Melyik bridge-hez tartozzon a példány' },
    { nev: 'identifier', tipus: 'szam', min: 1, max: 31, mezo: 'id', kotelezo: true, sugo: 'A példány azonosítója (1–31; a 0 a CIST, az mindig van)' },
    { nev: 'vlan-mapping', tipus: 'vlanLista', mezo: 'vlanok', alap: '', sugo: 'A példányhoz tartozó VLAN-ok (a többi VLAN a 0. példányban marad)' },
    {
      nev: 'priority', tipus: 'hex', min: 0, max: 61440, lepes: 4096, alap: '0x8000', sugo: 'A bridge prioritása ebben a példányban (hexa, 0x1000 többszöröse)',
      olvas: (e) => hexSzoveg(e.prio),
      ir: (e, v) => { e.prio = v; },
    },
    KOMMENT,
  ],
  zaszlok: [],
  oszlopok: [
    { cim: 'BRIDGE', ertek: (e) => e.hid },
    { cim: 'IDENTIFIER', ertek: (e) => String(e.id), jobbra: true },
    { cim: 'VLAN-MAPPING', ertek: (e) => e.vlanok },
    { cim: 'PRIORITY', ertek: (e) => hexSzoveg(e.prio) },
  ],
  hozzaad(sw, ertekek) {
    if (ertekek.identifier !== undefined && sw.stp.mstiK.some((m) => m.id === ertekek.identifier)) return 'failure: such instance already exists';
    const m = { hid: '', id: 0, vlanok: '', prio: 0x8000, komment: '' };
    sw.stp.mstiK.push(m);
    return { elem: m };
  },
  modosit(sw, e, ertekek) {
    if (ertekek.identifier !== undefined && ertekek.identifier !== e.id && sw.stp.mstiK.some((m) => m.id === ertekek.identifier)) return 'failure: such instance already exists';
    return null;
  },
  torol(sw, e) {
    sw.stp.mstiK = sw.stp.mstiK.filter((x) => x !== e);
  },
  utana: stpUtana,
  reszletek(sw, e) {
    return [['bridge', e.hid], ['identifier', String(e.id)], ['vlan-mapping', e.vlanok], ['priority', hexSzoveg(e.prio)]];
  },
};

/** A VLAN-tábla sorai, a dinamikusakkal (PVID szerint) együtt. */
function vlanSorok(sw) {
  const ki = [...sw.hidVlanok];
  for (const hid of sw.hidak) {
    for (const v of ismertVlanok(sw, hid)) {
      const vanStatikus = sw.hidVlanok.some((s) => !s.letiltva && s.hid === hid.nev && sorVlanjai(s).includes(v));
      if (vanStatikus) continue;
      const dyn = dinamikusTagok(sw, hid, v);
      if (!dyn.length) continue;
      ki.push({ hid: hid.nev, vlanok: String(v), cimkezett: [], cimkezetlen: dyn, komment: '', letiltva: false, _dinamikus: true });
    }
  }
  return ki;
}

/** Egy VLAN-tábla-sor aktuális (működő) tagjai. */
function aktualisTagok(sw, s) {
  const hid = hidKeres(sw, s.hid);
  if (!hid || s.letiltva) return { cimkezett: [], cimkezetlen: [] };
  const c = [];
  const u = [];
  for (const v of sorVlanjai(s)) {
    const t = tagsag(sw, hid, v, { csakAktiv: true });
    for (const n of t.cimkezett) if (!c.includes(n) && (s.cimkezett.includes(n) || s._dinamikus)) c.push(n);
    for (const n of t.cimkezetlen) if (!u.includes(n) && !c.includes(n)) u.push(n);
  }
  return { cimkezett: c, cimkezetlen: u };
}

/** /interface bridge vlan */
const bridgeVlanLista = {
  lista: true,
  nevMezo: null,
  szekcio: '/interface bridge vlan',
  elemek: (sw) => vlanSorok(sw),
  tulajdonsagok: [
    { nev: 'bridge', tipus: 'hid', mezo: 'hid', kotelezo: true, sugo: 'Melyik bridge VLAN-táblájába kerüljön a sor' },
    { nev: 'vlan-ids', tipus: 'vlanLista', mezo: 'vlanok', kotelezo: true, sugo: 'A VLAN-azonosító(k): pl. 10, vagy 10,20, vagy 30-35' },
    { nev: 'tagged', tipus: 'interfeszLista', fajtak: ['ether', 'bond', 'bridge', 'vlan'], mezo: 'cimkezett', alap: [], sugo: 'Címkézett tagok: ezeken a portokon 802.1Q-címkével megy a VLAN (trunk)' },
    { nev: 'untagged', tipus: 'interfeszLista', fajtak: ['ether', 'bond', 'bridge', 'vlan'], mezo: 'cimkezetlen', alap: [], sugo: 'Címkézetlen tagok: ezeken címke nélkül megy ki a VLAN forgalma (access)' },
    KOMMENT,
    LETILTVA,
  ],
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => e.letiltva, csakHaVan: true },
    { betu: 'D', nev: 'DYNAMIC', fn: (e) => !!e._dinamikus },
  ],
  oszlopok: [
    { cim: 'BRIDGE', ertek: (e) => e.hid },
    { cim: 'VLAN-IDS', ertek: (e) => e.vlanok, jobbra: true },
    { cim: 'CURRENT-TAGGED', ertek: (e, sw) => aktualisTagok(sw, e).cimkezett },
    { cim: 'CURRENT-UNTAGGED', ertek: (e, sw) => aktualisTagok(sw, e).cimkezetlen },
  ],
  hozzaad(sw, ertekek) {
    const s = { hid: ertekek.bridge, vlanok: ertekek['vlan-ids'], cimkezett: [], cimkezetlen: [], komment: '', letiltva: false };
    sw.hidVlanok.push(s);
    return { elem: s };
  },
  torol(sw, e) {
    sw.hidVlanok = sw.hidVlanok.filter((x) => x !== e);
  },
  utana: (sw) => { sw.macTabla = sw.macTabla.filter((b) => b.statikus); },
  reszletek(sw, e) {
    const a = aktualisTagok(sw, e);
    return [
      ['bridge', e.hid], ['vlan-ids', e.vlanok], ['tagged', e.cimkezett.join(',')], ['untagged', e.cimkezetlen.join(',')],
      ['current-tagged', a.cimkezett.join(',')], ['current-untagged', a.cimkezetlen.join(',')],
    ];
  },
};

/** RouterOS-időtartam szöveggé: 5m, 30s, 1h. */
function idoSzoveg(ms) {
  if (ms % 3600000 === 0) return `${ms / 3600000}h`;
  if (ms % 60000 === 0) return `${ms / 60000}m`;
  return `${ms / 1000}s`;
}

/** Az ageing-time értéke: 10s … 1h10m (mp-ben, perccel vagy órával: 30, 30s, 5m, 1h). */
function ageingElemez(v, sw, t) {
  const m = /^(\d+)(s|m|h)?$/.exec(v);
  if (!m) return { ok: false, hiba: `invalid value for argument ${t.nev}` };
  const n = Number(m[1]) * ({ s: 1000, m: 60000, h: 3600000 }[m[2] || 's']);
  if (n < 10000 || n > 4200000) return { ok: false, hiba: `value of ${t.nev} out of range (10s..1h10m)` };
  return { ok: true, ertek: n };
}

/** MAC-cím AA:BB:CC:DD:EE:FF alakban → belső alak (12 kisbetűs hexa számjegy). */
function macElemez(v, sw, t) {
  if (!/^([0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}$/.test(v)) return { ok: false, hiba: `invalid value for argument ${t.nev}` };
  const mac = v.replace(/:/g, '').toLowerCase();
  if (parseInt(mac.slice(0, 2), 16) & 1) return { ok: false, hiba: `invalid value for argument ${t.nev}: multicast address` };
  return { ok: true, ertek: mac };
}

/** /interface bridge host – a MAC-tábla: a dinamikus sorok csak olvashatók, statikus sort fel lehet venni és törölni. */
const SZURO_LANCOK = ['forward', 'input'];
const teljesMaszk = 'ffffffffffff';
const nagyMac = (m) => macSzoveg(m).toUpperCase();

/** „[!]AA:BB:CC:DD:EE:FF[/maszk]” */
function macFeltetelElemez(v, sw, t) {
  if (v === '') return { ok: true, ertek: null };
  const m = /^(!?)((?:[0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2})(?:\/((?:[0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}))?$/.exec(v);
  if (!m) return { ok: false, hiba: `invalid value for argument ${t.nev}` };
  return { ok: true, ertek: { neg: m[1] === '!', mac: m[2].replace(/:/g, '').toLowerCase(), maszk: m[3] ? m[3].replace(/:/g, '').toLowerCase() : teljesMaszk } };
}

const SZURO_TULAJDONSAGOK = [
  { nev: 'chain', tipus: 'enum', ertekek: SZURO_LANCOK, mezo: 'lanc', kotelezo: true, sugo: 'forward: portról portra menő keret; input: a switchnek szóló keret',
    ertekSugo: { forward: 'portról portra menő keret', input: 'a switch processzorának szóló keret' } },
  { nev: 'action', tipus: 'enum', ertekek: ['accept', 'drop'], mezo: 'muvelet', alap: 'accept', sugo: 'Mi történjen az illeszkedő kerettel',
    ertekSugo: { accept: 'átengedi', drop: 'eldobja' } },
  { nev: 'in-interface', tipus: 'interfesz', fajtak: ['ether', 'bond'], mezo: 'beIf', alap: '', sugo: 'Melyik porton érkezett a keret' },
  {
    nev: 'src-mac-address', tipus: 'szoveg', alap: '', sugo: 'Forrás-MAC-cím (/maszk); ! = minden MÁS cím',
    olvas: (e) => (e.srcMac ? `${e.srcMac.neg ? '!' : ''}${nagyMac(e.srcMac.mac)}/${nagyMac(e.srcMac.maszk)}` : ''),
    ir: (e, v) => { e.srcMac = v; }, elemez: macFeltetelElemez,
  },
  KOMMENT,
  LETILTVA,
];

const szuroParok = (e) => SZURO_TULAJDONSAGOK.filter((t) => !['comment', 'disabled'].includes(t.nev))
  .map((t) => [t.nev, t.olvas ? t.olvas(e) : e[t.mezo]]).filter(([, v]) => v);

const bridgeSzuroLista = {
  lista: true,
  nevMezo: null,
  szekcio: '/interface bridge filter',
  reszletesKiiras: true,
  elemek: (sw) => (sw.hidSzurok = sw.hidSzurok || []),
  tulajdonsagok: SZURO_TULAJDONSAGOK,
  zaszlok: [
    { betu: 'X', nev: 'disabled', fn: (e) => e.letiltva, csoport: 0 },
    { betu: 'I', nev: 'invalid', fn: () => false, csoport: 0 },
    { betu: 'D', nev: 'dynamic', fn: () => false, csoport: 1 },
  ],
  reszletesFejlec: 'Flags: X - disabled, I - invalid; D - dynamic ',
  mindigFejlec: true,
  hozzaad(sw, ertekek) {
    const sz = { lanc: '', muvelet: 'accept', beIf: '', srcMac: null, komment: '', letiltva: false, bajt: 0, csomag: 0 };
    sw.hidSzurok = sw.hidSzurok || [];
    sw.hidSzurok.push(sz);
    return { elem: sz };
  },
  torol(sw, e) {
    sw.hidSzurok = sw.hidSzurok.filter((x) => x !== e);
  },
  szamlalokNullaz(sw) {
    for (const s of sw.hidSzurok || []) { s.bajt = 0; s.csomag = 0; }
  },
  reszletek: (sw, e) => szuroParok(e).map(([n, v]) => [n, String(v)]),
  statisztika(sw, adat) {
    const elemek = adat.elemek(sw);
    const sor = (a, b, c, d, e) => `${a.padStart(3)}    ${b.padEnd(9)}${c.padEnd(9)}${d.padStart(7)}${e.padStart(9)}`;
    const ki = ['Flags: X - disabled, I - invalid; D - dynamic ', sor('#', 'CHAIN', 'ACTION', 'BYTES', 'PACKETS')];
    elemek.forEach((e, i) => {
      const n = String(adat.eredetiSorszam ? adat.eredetiSorszam(e) : i);
      if (e.komment) ki.push(`${n.padStart(3)}    ;;; ${e.komment}`);
      ki.push(sor(e.komment ? '' : n, e.lanc, e.muvelet, String(e.bajt), String(e.csomag)));
    });
    return ki;
  },
};

const bridgeHostLista = {
  lista: true,
  nevMezo: null,
  szekcio: '/interface bridge host',
  elemek: (sw) => {
    const sajat = sw.hidak.filter((h) => !h.letiltva).map((h) => ({ mac: h.mac, vlan: 0, port: h.nev, hid: h.nev, _helyi: true, _dinamikus: true }));
    return [...sajat, ...hidMacTabla(sw).map((b) => (b.statikus ? b : { ...b, _dinamikus: true }))];
  },
  tulajdonsagok: [
    { nev: 'mac-address', tipus: 'szoveg', mezo: 'mac', kotelezo: true, elemez: macElemez, olvas: (e) => macSzoveg(e.mac), sugo: 'A MAC-cím, pl. 00:0C:29:AA:BB:01' },
    { nev: 'bridge', tipus: 'hid', mezo: 'hid', kotelezo: true, sugo: 'Melyik bridge táblájába kerüljön a sor' },
    { nev: 'interface', tipus: 'interfesz', fajtak: ['ether', 'bond'], mezo: 'port', kotelezo: true, sugo: 'Melyik porton éri el a bridge ezt a címet' },
    { nev: 'vid', tipus: 'szam', min: 1, max: 4094, mezo: 'vlan', olvas: (e) => (e.vlan ? e.vlan : ''), sugo: 'A VLAN azonosítója (VLAN-szűrésnél kell: a tábla VLAN-onként tanul)' },
  ],
  zaszlok: [
    { betu: 'D', nev: 'DYNAMIC', fn: (e) => !e._helyi && !e.statikus },
    { betu: 'L', nev: 'LOCAL', fn: (e) => !!e._helyi },
  ],
  oszlopok: [
    { cim: 'MAC-ADDRESS', ertek: (e) => macSzoveg(e.mac) },
    { cim: 'VID', ertek: (e) => (e.vlan ? String(e.vlan) : ''), jobbra: true },
    { cim: 'ON-INTERFACE', ertek: (e) => e.port },
    { cim: 'BRIDGE', ertek: (e) => e.hid },
  ],
  hozzaad(sw, ertekek) {
    if (sw.hidPortok.every((hp) => hp.interfesz !== ertekek.interface || hp.hid !== ertekek.bridge)) {
      return 'failure: interface is not a port of this bridge';
    }
    const vlan = ertekek.vid || 0;
    if (sw.macTabla.some((b) => b.statikus && b.hid === ertekek.bridge && b.vlan === vlan && b.mac === ertekek['mac-address'])) {
      return 'failure: already have such entry';
    }
    // Ha a címet közben dinamikusan megtanulta, a statikus sor leváltja.
    sw.macTabla = sw.macTabla.filter((b) => !(b.hid === ertekek.bridge && b.vlan === vlan && b.mac === ertekek['mac-address']));
    const b = { hid: ertekek.bridge, vlan, mac: ertekek['mac-address'], port: ertekek.interface, ido: 0, statikus: true };
    sw.macTabla.push(b);
    return { elem: b };
  },
  modosit(sw, e, ertekek) {
    if (ertekek.disabled !== undefined) return 'failure: can not disable host entry';
    const val = sw.macTabla.find((b) => b.statikus && b.hid === e.hid && b.vlan === e.vlan && b.mac === e.mac);
    if (!val) return null;
    if (ertekek.interface !== undefined) val.port = ertekek.interface;
    if (ertekek.vid !== undefined) val.vlan = ertekek.vid;
    return null;
  },
  torol(sw, e) {
    sw.macTabla = sw.macTabla.filter((b) => !(b.statikus && b.hid === e.hid && b.vlan === e.vlan && b.mac === e.mac));
  },
  exportExtra: () => [],
};

/** /interface vlan */
export const vlanLista = {
  lista: true,
  nevMezo: 'name',
  szekcio: '/interface vlan',
  elemek: (sw) => sw.vlanIfek,
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', mezo: 'nev', sugo: 'A VLAN-interfész neve' },
    { nev: 'vlan-id', tipus: 'szam', min: 1, max: 4094, mezo: 'vlanId', kotelezo: true, sugo: 'A VLAN azonosítója (ezt a címkét kapják a keretei)' },
    { nev: 'interface', tipus: 'interfesz', fajtak: ['ether', 'bond', 'bridge', 'vlan'], mezo: 'interfesz', kotelezo: true, sugo: 'Melyik interfészen (pl. a bridge-en) legyen ez a VLAN' },
    KOMMENT,
    LETILTVA,
  ],
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => e.letiltva, csakHaVan: true },
    { betu: 'R', nev: 'RUNNING', fn: (e, sw) => fut(sw, e.nev) },
  ],
  oszlopok: [
    { cim: 'NAME', ertek: (e) => e.nev },
    { cim: 'MTU', ertek: () => '1500', jobbra: true },
    { cim: 'ARP', ertek: () => 'enabled' },
    { cim: 'VLAN-ID', ertek: (e) => String(e.vlanId), jobbra: true },
    { cim: 'INTERFACE', ertek: (e) => e.interfesz },
  ],
  hozzaad(sw, ertekek) {
    let nev = ertekek.name;
    if (!nev) for (let i = 1; !nev || interfeszKeres(sw, nev); i++) nev = `vlan${i}`;
    if (interfeszKeres(sw, nev)) return 'failure: already have interface with such name';
    const v = { nev, vlanId: ertekek['vlan-id'], interfesz: ertekek.interface, komment: '', letiltva: false };
    sw.vlanIfek.push(v);
    return { elem: v };
  },
  modosit(sw, e, ertekek) {
    if (ertekek.name !== undefined && ertekek.name !== e.nev && interfeszKeres(sw, ertekek.name)) return 'failure: already have interface with such name';
    return null;
  },
  torol(sw, e) {
    sw.vlanIfek = sw.vlanIfek.filter((x) => x !== e);
  },
  utana: (sw) => { sw.macTabla = sw.macTabla.filter((b) => b.statikus); },
};

/** Az IP-cím hálózata szövegként. */
function halozatSz(e) {
  return ipSzoveg(halozatSzam(ipSzam(e.cim), e.hossz));
}

/** /ip address */
export const ipAddressLista = {
  lista: true,
  nevMezo: null,
  szekcio: '/ip address',
  elemek: (sw) => sw.ipCimek,
  tulajdonsagok: [
    {
      nev: 'address', tipus: 'cim', kotelezo: true, sugo: 'Az IP-cím előtaghosszal, pl. 192.168.99.2/24',
      olvas: (e) => `${e.cim}/${e.hossz}`,
      ir: (e, v) => { e.cim = v.cim; e.hossz = v.hossz; },
    },
    { nev: 'network', tipus: 'nev', olvas: (e) => halozatSz(e), csakOlvas: true, sugo: 'A hálózat címe (a címből számolja ki)' },
    { nev: 'interface', tipus: 'interfesz', fajtak: ['ether', 'bond', 'bridge', 'vlan'], mezo: 'interfesz', kotelezo: true, sugo: 'Melyik interfészen legyen a cím' },
    KOMMENT,
    LETILTVA,
  ],
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => e.letiltva, csakHaVan: true },
    { betu: 'I', nev: 'INVALID', fn: (e, sw) => !e.letiltva && !l3Kapcsolat(sw, e.interfesz) && !interfeszKeres(sw, e.interfesz), csakHaVan: true },
    { betu: 'D', nev: 'DYNAMIC', fn: () => false },
  ],
  oszlopok: [
    { cim: 'ADDRESS', ertek: (e) => `${e.cim}/${e.hossz}` },
    { cim: 'NETWORK', ertek: (e) => halozatSz(e) },
    { cim: 'INTERFACE', ertek: (e) => e.interfesz },
  ],
  hozzaad(sw, ertekek) {
    const c = { cim: ertekek.address.cim, hossz: ertekek.address.hossz, interfesz: ertekek.interface, komment: '', letiltva: false };
    sw.ipCimek.push(c);
    return { elem: c };
  },
  torol(sw, e) {
    sw.ipCimek = sw.ipCimek.filter((x) => x !== e);
  },
  exportExtra: (e) => [['network', halozatSz(e)]],
};

/** /system identity – egyetlen beállítás (nem lista) */
export const identityBeall = {
  lista: false,
  szekcio: '/system identity',
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', sugo: 'Az eszköz neve (ez látszik a promptban is)', olvas: (sw) => sw.hostname, ir: (sw, v) => { sw.hostname = v; }, alap: 'MikroTik' },
  ],
};

/**
 * A menüfa. Minden csomópont: { nev, sugo, almenuk, adat? (a fenti leírások egyike), parancsok? }
 * A gyökérmenü parancsai (ping, export) a parancssor.js-ben vannak.
 */
export const MENUFA = {
  nev: '',
  sugo: 'A főmenü',
  almenuk: [
    {
      nev: 'interface',
      sugo: 'Interfészek: portok, bridge-ek, VLAN-interfészek',
      adat: interfaceLista,
      almenuk: [
        {
          nev: 'ethernet',
          sugo: 'Ethernet-portok és a switch chip',
          almenuk: [
            {
              nev: 'switch', sugo: 'A switch chip: porttükrözés célportja, RSPAN', adat: switchChipLista,
              almenuk: [
                { nev: 'port', sugo: 'Portonként: melyik irány tükröződjön', adat: switchPortLista, almenuk: [] },
                { nev: 'rule', sugo: 'Switch-szabályok (pl. egy VLAN tükrözése)', adat: switchSzabalyLista, almenuk: [] },
              ],
            },
          ],
        },
        {
          nev: 'bridge',
          sugo: 'Bridge-ek: a portokat összekapcsoló „szoftveres switch” és beállításai',
          adat: bridgeLista,
          almenuk: [
            { nev: 'filter', sugo: 'Bridge-szűrő: keretek eldobása port és forrás-MAC szerint', adat: bridgeSzuroLista, almenuk: [] },
            { nev: 'host', sugo: 'A bridge MAC-táblája: melyik MAC-cím melyik porton (és VLAN-ban) van', adat: bridgeHostLista, almenuk: [] },
            { nev: 'port', sugo: 'A bridge portjai és VLAN-beállításaik (PVID, kerettípus, bemeneti szűrés)', adat: bridgePortLista, almenuk: [] },
            { nev: 'vlan', sugo: 'A bridge VLAN-táblája: VLAN-onként a címkézett és címkézetlen tagok', adat: bridgeVlanLista, almenuk: [] },
            { nev: 'msti', sugo: 'MSTP-példányok: melyik VLAN-ok tartoznak az egyes feszítőfákhoz', adat: mstiLista, almenuk: [] },
          ],
        },
        { nev: 'bonding', sugo: 'Bonding (link-aggregáció): több fizikai port egyetlen logikai linkként – LACP, statikus, active-backup', adat: bondLista, almenuk: [] },
        { nev: 'vlan', sugo: 'VLAN-interfészek: a switch saját „lába” egy VLAN-ban (pl. a kezelő IP-címhez)', adat: vlanLista, almenuk: [] },
      ],
    },
    {
      nev: 'ip',
      sugo: 'IP-beállítások',
      almenuk: [
        { nev: 'address', sugo: 'Az eszköz saját IP-címei', adat: ipAddressLista, almenuk: [] },
      ],
    },
    {
      nev: 'system',
      sugo: 'Rendszerbeállítások',
      almenuk: [
        { nev: 'identity', sugo: 'Az eszköz neve (identity)', adat: identityBeall, almenuk: [] },
      ],
    },
  ],
};

/** A szülő-hivatkozások és az útvonalak beállítása egy menüfán (a ? súgóhoz és a prompthoz). */
export function szulokBeallit(fa) {
  (function szulok(cs, szulo, ut) {
    cs.szulo = szulo;
    cs.ut = ut;
    for (const a of cs.almenuk) szulok(a, cs, [...ut, a.nev]);
  })(fa, null, []);
}
szulokBeallit(MENUFA);

/** Egy menü az útvonala szerint (pl. ['interface', 'bridge']) – alapból a switch menüfájában. */
export function menuUtbol(ut, fa = MENUFA) {
  let cs = fa;
  for (const n of ut) {
    cs = cs.almenuk.find((a) => a.nev === n);
    if (!cs) return null;
  }
  return cs;
}

/** Az export szekcióinak sorrendje (ahogy a valódi eszköz is írja). */
export const EXPORT_SORREND = [
  ['interface', 'bridge'],
  ['interface', 'ethernet'],
  ['interface', 'ethernet', 'switch'],
  ['interface', 'ethernet', 'switch', 'port'],
  ['interface', 'ethernet', 'switch', 'rule'],
  ['interface', 'bonding'],
  ['interface', 'vlan'],
  ['interface', 'bridge', 'port'],
  ['interface', 'bridge', 'msti'],
  ['interface', 'bridge', 'vlan'],
  ['interface', 'bridge', 'host'],
  ['interface', 'bridge', 'filter'],
  ['ip', 'address'],
  ['ip', 'route'],
  ['system', 'identity'],
];

export { aktualisTagok, vlanSorok };
