/**
 * Juniper EX2300-24T jellegű switch (24 db ge-0/0/N + 4 db xe-0/1/N port).
 *
 * A Junos-szerű eszközön KÉT konfiguráció van:
 *   - az érvényes (committed): ez működik;
 *   - a jelölt (candidate): ezt szerkeszti a tanuló, és csak a commit után lép életbe.
 * Mindkettő „set” sorok listája (minden sor egy szótömb). Az érvényes konfigurációból ez a modul
 * számolja ki a switch állapotát (VLAN-ok, portok), amit a gyártófüggetlen motor használ.
 */

import { ujSwitch2960 } from './switch.js';
import { macNevbol } from '../mag/ethernet.js';
import { portValtozott } from '../mag/halozat.js';
import { macTorolPort, macStatikusFelvesz } from '../mag/kapcsolas.js';
import { ujStp, stpValtozott, vlanLista } from '../mag/stp.js';
import { l3PortKeszit, ujSvi } from '../mag/l3.js';
import { csatornaValtozott } from '../mag/etherchannel.js';
import { szomszedTorol } from '../mag/router.js';
import { maszkSzoveg } from '../mag/ip.js';
import { statikusUtak } from './junos-router.js';
import { ps, psSzinkron, psHelyreallitasUtemez } from '../mag/portbiztonsag.js';
import { snoop, dai } from '../mag/snooping.js';

function ujPort(tipus, szam, hostname) {
  const nev = `${tipus}-${szam}`;
  return {
    nev,
    rovid: nev,
    tipus,
    szam,
    leallitva: false,
    accessVlan: 1,
    mod: 'access', // a Junosban nincs DTP: a port gyárilag access
    nativVlan: null, // native-vlan-id nélkül a trunk eldobja a címke nélküli keretet
    engedett: null,
    nonegotiate: true,
    mac: macNevbol(`switch:${hostname}:${nev}`),
    fent: false,
    routed: false,
    csatorna: null,
  };
}

export function ujEx2300(beallitasok = {}) {
  const hostname = beallitasok.hostname || 'switch';
  const sw = ujSwitch2960({ hostname });
  sw.gyarto = 'juniper';
  sw.modell = 'ex2300-24t';
  sw.vtpMod = 'transparent'; // VTP nincs
  sw.vlanok = { 1: { nev: 'default', gyari: true, tamogatott: true } };
  sw.portok = [];
  for (let i = 0; i < 24; i++) sw.portok.push(ujPort('ge', `0/0/${i}`, hostname));
  for (let i = 0; i < 4; i++) sw.portok.push(ujPort('xe', `0/1/${i}`, hostname));
  sw.stp = ujStp('cisco');
  Object.assign(sw.stp, { mod: 'rstp', koltsegMod: 'hosszu' }); // a Junos gyárilag RSTP-t futtat, hosszú költségekkel
  // Az EX switch routol is (IRB, routolt port): ugyanazok a mezők, mint a Cisco L3 switchen.
  Object.assign(sw, {
    l3: true, ipRouting: true, sviK: [], arpTabla: {}, ndTabla: {}, statikus: [], statikus6: [], ipv6Routing: false,
    rip: null, ripng: {}, ospf: null, ospf6: null, eigrp: null, eigrp6: null, bgp: null, debug: { rip: false, ripng: false },
  });
  for (const p of sw.portok) l3PortKeszit(p);
  const alap = [['system', 'host-name', hostname], ['protocols', 'rstp', 'interface', 'all'], ['vlans', 'default', 'vlan-id', '1']];
  sw.junos = { ervenyes: alap, jelolt: alap.map((s) => [...s]), elozmeny: [], megerosites: null };
  return sw;
}

/** A sorok között azok, amelyek ezzel az előtaggal kezdődnek. */
export function alatta(sorok, elotag) {
  return sorok.filter((s) => s.length >= elotag.length && elotag.every((sz, i) => s[i] === sz));
}

function ertek(sorok, ...ut) {
  const s = alatta(sorok, ut).find((x) => x.length === ut.length + 1);
  return s ? s[ut.length] : undefined;
}

function nevek(sorok, ...ut) {
  return [...new Set(alatta(sorok, ut).filter((s) => s.length > ut.length).map((s) => s[ut.length]))];
}

/** VLAN neve → száma (a konfiguráció alapján); a tag megadható számmal is. */
function vlanSzam(sorok, tag) {
  if (/^\d+$/.test(tag)) {
    return nevek(sorok, 'vlans').some((n) => ertek(sorok, 'vlans', n, 'vlan-id') === tag) ? Number(tag) : null;
  }
  const id = ertek(sorok, 'vlans', tag, 'vlan-id');
  return id === undefined ? null : Number(id);
}

const ESW = ['unit', '0', 'family', 'ethernet-switching'];
const van = (c, ...ut) => alatta(c, ut).length > 0;

/** „ge-0/0/0.0” → „ge-0/0/0” (a protokolloknál mindkét alak jó). */
const egysegNelkul = (n) => n.replace(/\.0$/, '');

/** Az ae kötegek, amelyek a chassis device-count alapján létrejönnek, és van beállításuk. */
function aeNevek(c) {
  const db = Number(ertek(c, 'chassis', 'aggregated-devices', 'ethernet', 'device-count') || 0);
  const nevekIfes = nevek(c, 'interfaces').filter((n) => /^ae\d+$/.test(n));
  const tagoktol = nevek(c, 'interfaces').map((n) => ertek(c, 'interfaces', n, 'ether-options', '802.3ad')).filter(Boolean);
  return [...new Set([...nevekIfes, ...tagoktol])].filter((n) => Number(n.slice(2)) < db).sort();
}

/** A commit ellenőrzése: a hibák listája (üres = rendben). */
export function ellenorzes(sorok) {
  const hibak = [];
  const idk = new Map();
  for (const n of nevek(sorok, 'vlans')) {
    const id = ertek(sorok, 'vlans', n, 'vlan-id');
    if (id === undefined) continue;
    if (idk.has(id)) hibak.push(`[edit vlans ${n} vlan-id]`, `  VLAN-ID ${id} is already used by vlan ${idk.get(id)}`);
    idk.set(id, n);
  }
  for (const p of nevek(sorok, 'interfaces')) {
    const tagok = alatta(sorok, ['interfaces', p, ...ESW, 'vlan', 'members']).map((s) => s[s.length - 1]);
    const hely = `[edit interfaces ${p} unit 0 family ethernet-switching]`;
    for (const t of tagok) {
      if (t !== 'all' && vlanSzam(sorok, t) === null) hibak.push(hely, `  No vlan matches vlan tag ${t}`);
    }
    const trunk = ertek(sorok, 'interfaces', p, ...ESW, 'interface-mode') === 'trunk';
    if (!trunk && (tagok.length > 1 || tagok[0] === 'all')) {
      hibak.push(hely, '  Access interface cannot have more than one vlan member');
    }
    if (p !== 'irb' && van(sorok, 'interfaces', p, ...ESW) && van(sorok, 'interfaces', p, 'unit', '0', 'family', 'inet')) {
      hibak.push(`[edit interfaces ${p} unit 0 family]`, '  family ethernet-switching and family inet cannot be configured together');
    }
    const ae = ertek(sorok, 'interfaces', p, 'ether-options', '802.3ad');
    if (ae && van(sorok, 'interfaces', p, 'unit')) {
      hibak.push(`[edit interfaces ${p}]`, `  logical units are not allowed on a member of ${ae} (delete interfaces ${p} unit 0)`);
    }
  }
  for (const s of alatta(sorok, ['vlans'])) {
    if (s[2] !== 'switch-options' || s[5] !== 'static-mac') continue;
    const port = egysegNelkul(s[4]);
    const tagok = alatta(sorok, ['interfaces', port, ...ESW, 'vlan', 'members']).map((x) => x[x.length - 1]);
    const vlan = vlanSzam(sorok, s[1]);
    const tag = tagok.includes('all') || tagok.some((t) => vlanSzam(sorok, t) === vlan) || (!tagok.length && vlan === 1);
    if (!tag) hibak.push(`[edit vlans ${s[1]} switch-options interface ${s[4]}]`, `  interface ${port} is not a member of vlan ${s[1]}`);
  }
  for (const s of alatta(sorok, ['protocols'])) {
    const i = s.indexOf('bridge-priority');
    if (i > 0 && prioritas(s[i + 1]) % 4096) hibak.push(`[edit ${s.slice(0, i + 1).join(' ')}]`, '  Bridge priority must be a multiple of 4k');
  }
  const stp = ['rstp', 'vstp', 'mstp'].filter((x) => van(sorok, 'protocols', x));
  if (stp.includes('mstp') && stp.length > 1) {
    hibak.push('[edit protocols]', `  mstp and ${stp[0] === 'mstp' ? stp[1] : stp[0]} cannot be enabled together`);
  }
  return hibak;
}

/** „4k” → 4096, „8192” → 8192. */
export function prioritas(s) {
  return /k$/i.test(s) ? Number(s.slice(0, -1)) * 1024 : Number(s);
}

/** Egy kapcsoló- vagy routolt port (fizikai vagy ae) beállításai a konfigurációból. */
function portErtekek(c, p) {
  const ut = ['interfaces', p.nev];
  const inet = ertek(c, ...ut, 'unit', '0', 'family', 'inet', 'address');
  const tag = !!ertek(c, ...ut, 'ether-options', '802.3ad'); // köteg tagja: önmagában nem kapcsol
  const routed = tag || van(c, ...ut, 'unit', '0', 'family', 'inet');
  const mod = !routed && ertek(c, ...ut, ...ESW, 'interface-mode') === 'trunk' ? 'trunk' : 'access';
  const tagok = alatta(c, [...ut, ...ESW, 'vlan', 'members']).map((s) => s[s.length - 1]);
  const nativ = ertek(c, ...ut, 'native-vlan-id');
  const [cim, h] = inet ? inet.split('/') : ['', ''];
  return {
    mod,
    routed,
    ip: cim,
    maszk: inet ? maszkSzoveg(h === undefined ? 32 : Number(h)) : '',
    leallitva: van(c, ...ut, 'disable') || !!p.errdisabled,
    accessVlan: mod === 'access' && tagok.length ? vlanSzam(c, tagok[0]) : 1,
    engedett: mod === 'trunk' && !tagok.includes('all') ? tagok.map((t) => vlanSzam(c, t)).sort((a, b) => a - b) : null,
    nativVlan: mod === 'trunk' && nativ !== undefined ? Number(nativ) : null,
  };
}

/** Az ae logikai portok és a tagságok összehangolása. Visszaadja, változott-e valami. */
function kotegek(sw, c) {
  const kell = aeNevek(c);
  const elotte = JSON.stringify([sw.portok.filter((p) => p.logikai).map((p) => [p.nev, p.lacp, p.minLinks]),
    sw.portok.map((p) => (p.csatorna ? p.csatorna.po : ''))]);
  for (const p of sw.portok.filter((x) => x.logikai && !kell.includes(x.nev))) {
    macTorolPort(sw, p.nev);
    szomszedTorol(sw, p.nev);
  }
  sw.portok = sw.portok.filter((p) => !p.logikai || kell.includes(p.nev));
  for (const nev of kell) {
    let po = sw.portok.find((p) => p.nev === nev);
    if (!po) {
      po = {
        ...ujPort('ae', nev.slice(2), sw.hostname), nev, rovid: nev, szam: nev.slice(2), logikai: true,
        tagok: [], errdisabled: null, mac: macNevbol(`ae:${sw.hostname}:${nev}`),
      };
      l3PortKeszit(po);
      sw.portok.push(po);
    }
    const ut = ['interfaces', nev, 'aggregated-ether-options'];
    po.lacp = van(c, ...ut, 'lacp', 'passive') ? 'passive' : van(c, ...ut, 'lacp') ? 'active' : null;
    po.minLinks = Number(ertek(c, ...ut, 'minimum-links') || 1);
  }
  for (const p of sw.portok) {
    if (p.logikai) continue;
    const ae = ertek(c, 'interfaces', p.nev, 'ether-options', '802.3ad');
    const uj = ae && kell.includes(ae) ? { po: ae } : null;
    if ((p.csatorna && p.csatorna.po) !== (uj && uj.po)) {
      p.csatorna = uj;
      p.csatornaBe = false;
      p.ecAllapot = undefined;
    }
  }
  return elotte !== JSON.stringify([sw.portok.filter((p) => p.logikai).map((p) => [p.nev, p.lacp, p.minLinks]),
    sw.portok.map((p) => (p.csatorna ? p.csatorna.po : ''))]);
}

/** irb.N interfészek (Cisco: SVI): az a VLAN, amelyiknek az l3-interface-e rájuk mutat. */
function irbk(sw, c) {
  const uj = [];
  for (const u of nevek(c, 'interfaces', 'irb', 'unit')) {
    const nev = `irb.${u}`;
    const vlanNev = nevek(c, 'vlans').find((n) => ertek(c, 'vlans', n, 'l3-interface') === nev);
    const vlan = vlanNev === undefined ? null : vlanSzam(c, vlanNev);
    let s = sw.sviK.find((x) => x.nev === nev);
    if (!s) {
      s = ujSvi(sw, vlan);
      Object.assign(s, { nev, rovid: nev, tipus: 'irb', szam: u });
    }
    s.vlan = vlan;
    const inet = ertek(c, 'interfaces', 'irb', 'unit', u, 'family', 'inet', 'address');
    const [cim, h] = inet ? inet.split('/') : ['', ''];
    if (s.ip !== cim) szomszedTorol(sw, nev);
    s.ip = cim;
    s.maszk = inet ? maszkSzoveg(h === undefined ? 32 : Number(h)) : '';
    s.leallitva = van(c, 'interfaces', 'irb', 'disable') || van(c, 'interfaces', 'irb', 'unit', u, 'disable');
    uj.push(s);
  }
  for (const s of sw.sviK) if (!uj.includes(s)) szomszedTorol(sw, s.nev);
  sw.sviK = uj.sort((a, b) => Number(a.szam) - Number(b.szam));
}

/** protocols rstp + layer2-control → a motor STP-beállításai. */
function feszitofa(sw, c) {
  const st = sw.stp;
  const allapot = () => JSON.stringify([st.mod, st.mstPrio, st.vlanPrio, st.mst, st.portok, st.errdisable]);
  const elotte = allapot();
  const proto = van(c, 'protocols', 'vstp') ? 'vstp' : van(c, 'protocols', 'mstp') ? 'mstp' : 'rstp';
  const r = ['protocols', proto];
  st.mod = !van(c, ...r) || van(c, ...r, 'disable') ? 'none'
    : proto === 'vstp' ? 'rapid-pvst' : proto === 'mstp' ? 'mst' : van(c, ...r, 'force-version') ? 'stp' : 'rstp';
  const prio = ertek(c, ...r, 'bridge-priority');
  st.mstPrio = prio === undefined || proto === 'vstp' ? {} : { 0: prioritas(prio) };
  st.vlanPrio = {};
  if (proto === 'vstp') {
    for (const n of nevek(c, ...r, 'vlan')) {
      const vlan = vlanSzam(c, n);
      const p = ertek(c, ...r, 'vlan', n, 'bridge-priority');
      if (vlan !== null && p !== undefined) st.vlanPrio[vlan] = prioritas(p);
    }
  }
  st.mst = { nev: '', revizio: 0, peldanyok: {} };
  if (proto === 'mstp') {
    st.mst.nev = ertek(c, ...r, 'configuration-name') || '';
    st.mst.revizio = Number(ertek(c, ...r, 'revision-level') || 0);
    for (const id of nevek(c, ...r, 'msti')) {
      const vlanok = new Set();
      for (const s of alatta(c, [...r, 'msti', id, 'vlan'])) {
        const t = s[s.length - 1];
        const szam = vlanSzam(c, t);
        if (szam !== null) vlanok.add(szam);
        else for (const v of vlanLista(t) || []) vlanok.add(v);
      }
      st.mst.peldanyok[id] = [...vlanok].sort((a, b) => a - b);
      const p = ertek(c, ...r, 'msti', id, 'bridge-priority');
      if (p !== undefined) st.mstPrio[id] = prioritas(p);
    }
  }
  const l2 = ['protocols', 'layer2-control', 'bpdu-block'];
  const ido = ertek(c, ...l2, 'disable-timeout');
  st.errdisable = { bpduguard: ido !== undefined, idokoz: Number(ido || 300) };
  const blokkEdge = van(c, ...r, 'bpdu-block-on-edge');
  const vedett = nevek(c, ...l2, 'interface').map(egysegNelkul);
  st.portok = {};
  const beallitott = new Map(nevek(c, ...r, 'interface').map((n) => [egysegNelkul(n), [...r, 'interface', n]]));
  for (const p of sw.portok) {
    const ut = beallitott.get(p.nev);
    const x = {};
    if (ut) {
      if (van(c, ...ut, 'edge')) x.portfast = true;
      if (van(c, ...ut, 'no-root-port')) x.rootguard = true;
      if (van(c, ...ut, 'bpdu-timeout-action', 'block')) x.loopguard = true;
      if (van(c, ...ut, 'disable')) x.bpdufilter = true;
      const koltseg = ertek(c, ...ut, 'cost');
      if (koltseg !== undefined) x.koltseg = Number(koltseg);
      const pp = ertek(c, ...ut, 'priority');
      if (pp !== undefined) x.portPrio = Number(pp);
      if (ertek(c, ...ut, 'mode') === 'shared') x.linkTipus = 'osztott';
    }
    if ((blokkEdge && x.portfast) || vedett.includes(p.nev)) x.bpduguard = true;
    if (Object.keys(x).length) st.portok[p.nev] = x;
  }
  return elotte !== allapot();
}

const SEB = { '10m': 10, '100m': 100, '1g': 1000 };
const DUPLEX = { 'full-duplex': 'full', 'half-duplex': 'half' };
const macBelso = (s) => s.toLowerCase().replace(/[:.-]/g, '');

/** speed / link-mode → a motor link-egyeztetése. Visszaadja, változott-e. */
function linkBeallitas(c, p) {
  const seb = SEB[ertek(c, 'interfaces', p.nev, 'speed')];
  const duplex = DUPLEX[ertek(c, 'interfaces', p.nev, 'link-mode')];
  if (p.sebessegBeall === seb && p.duplexBeall === duplex) return false;
  if (seb) p.sebessegBeall = seb; else delete p.sebessegBeall;
  if (duplex) p.duplexBeall = duplex; else delete p.duplexBeall;
  return true;
}

/** Statikus MAC-sorok (switch-options … static-mac) és az öregedési idő. */
function macBeallitas(sw, c) {
  const ido = ertek(c, 'protocols', 'l2-learning', 'global-mac-table-aging-time');
  if (ido === undefined) delete sw.macOregedes; else sw.macOregedes = Number(ido);
  sw.macTabla = (sw.macTabla || []).filter((b) => !b.statikus);
  for (const s of alatta(c, ['vlans'])) {
    // vlans <név> switch-options interface <port> static-mac <cím>
    if (s[2] !== 'switch-options' || s[5] !== 'static-mac') continue;
    const vlan = vlanSzam(c, s[1]);
    if (vlan !== null) macStatikusFelvesz(sw, vlan, macBelso(s[6]), egysegNelkul(s[4]));
  }
}

const SERTES = { drop: 'protect', 'drop-and-log': 'restrict', shutdown: 'shutdown', log: 'restrict' };

/** switch-options … interface-mac-limit / persistent-learning → a motor port security-je. */
function macKorlat(sw, c) {
  let helyreall = null;
  for (const p of sw.portok) {
    const ut = ['switch-options', 'interface', `${p.nev}.0`];
    const max = nevek(c, ...ut, 'interface-mac-limit')[0];
    const ido = ertek(c, 'interfaces', p.nev, ...ESW, 'recovery-timeout');
    if (ido !== undefined) helyreall = Number(ido);
    if (max === undefined) {
      if (p.ps) {
        delete p.ps;
        psSzinkron(sw, p);
      }
      continue;
    }
    const x = ps(p);
    x.be = true;
    x.max = Number(max);
    x.mod = SERTES[ertek(c, ...ut, 'interface-mac-limit', max, 'packet-action')] || 'protect';
    x.sticky = van(c, ...ut, 'persistent-learning');
    const kezi = alatta(c, ['vlans']).filter((s) => s[2] === 'switch-options' && egysegNelkul(s[4] || '') === p.nev && s[5] === 'static-mac')
      .map((s) => ({ mac: macBelso(s[6]), vlan: vlanSzam(c, s[1]), tipus: 'configured', ido: 0, latott: 0 }));
    const tanult = x.cimek.filter((a) => a.tipus !== 'configured' && !kezi.some((k) => k.mac === a.mac))
      .map((a) => ({ ...a, tipus: x.sticky ? 'sticky' : 'dynamic' }));
    x.cimek = [...kezi, ...tanult].slice(0, x.max);
    psSzinkron(sw, p);
  }
  sw.psRecovery = helyreall !== null;
  if (helyreall !== null) sw.stp.errdisable.idokoz = helyreall;
  for (const p of sw.portok) psHelyreallitasUtemez(sw, p);
}

/**
 * forwarding-options analyzer → a porttükrözés magja (mag/tukrozes.js).
 * Ha a bemeneti VLAN-nak itt nincs access portja, az egy távoli tükrözés (RSPAN) fogadó oldala.
 */
function tukrozesBeallit(sw, c) {
  sw.span = {};
  let n = 0;
  for (const nev of nevek(c, 'forwarding-options', 'analyzer')) {
    n += 1;
    const ut = ['forwarding-options', 'analyzer', nev];
    const s = { nev, forrasok: [], vlanok: [], forrasRemote: null, cel: null, celRemote: null };
    for (const [ag, irany] of [['ingress', 'rx'], ['egress', 'tx']]) {
      for (const logikai of nevek(c, ...ut, 'input', ag, 'interface')) {
        const port = egysegNelkul(logikai);
        const van0 = s.forrasok.find((f) => f.port === port);
        if (van0) van0.irany = 'both';
        else s.forrasok.push({ port, irany });
      }
    }
    for (const tag of nevek(c, ...ut, 'input', 'ingress', 'vlan')) {
      const vlan = vlanSzam(c, tag);
      if (vlan === null) continue;
      const helyi = sw.portok.some((p) => !p.logikai && !p.routed && p.mod === 'access' && p.accessVlan === vlan);
      if (helyi) s.vlanok.push({ vlan, irany: 'rx' });
      else {
        s.forrasRemote = vlan;
        if (sw.vlanok[vlan]) sw.vlanok[vlan].rspan = true;
      }
    }
    const cel = nevek(c, ...ut, 'output', 'interface')[0];
    if (cel) s.cel = egysegNelkul(cel);
    const tavoli = ertek(c, ...ut, 'output', 'vlan');
    if (tavoli !== undefined) {
      const vlan = vlanSzam(c, tavoli);
      if (vlan !== null && sw.vlanok[vlan]) {
        s.celRemote = vlan;
        sw.vlanok[vlan].rspan = true;
      }
    }
    sw.span[n] = s;
  }
}

/** vlans … forwarding-options dhcp-security → DHCP snooping és ARP inspection. */
function dhcpVedelem(sw, c) {
  const snoopVlanok = [];
  const daiVlanok = [];
  const felulir = new Map(); // port → megbízható-e
  const engedett = {}; // vlan → statikus IP–MAC párok
  let opt82 = false;
  for (const n of nevek(c, 'vlans')) {
    const ut = ['vlans', n, 'forwarding-options', 'dhcp-security'];
    const vlan = vlanSzam(c, n);
    if (vlan === null || !van(c, ...ut)) continue;
    snoopVlanok.push(vlan);
    if (van(c, ...ut, 'arp-inspection')) daiVlanok.push(vlan);
    if (van(c, ...ut, 'option-82')) opt82 = true;
    for (const g of nevek(c, ...ut, 'group')) {
      const gu = [...ut, 'group', g];
      const mod = van(c, ...gu, 'overrides', 'trusted') ? true : van(c, ...gu, 'overrides', 'untrusted') ? false : null;
      for (const port of nevek(c, ...gu, 'interface')) {
        if (mod !== null) felulir.set(egysegNelkul(port), mod);
        for (const ip of nevek(c, ...gu, 'interface', port, 'static-ip')) {
          const mac = ertek(c, ...gu, 'interface', port, 'static-ip', ip, 'mac');
          if (mac) (engedett[vlan] = engedett[vlan] || []).push({ muvelet: 'permit', ip, mac: macBelso(mac) });
        }
      }
    }
  }
  if (!sw.snoop && !snoopVlanok.length) return;
  const s = snoop(sw);
  s.be = snoopVlanok.length > 0;
  s.vlanok = snoopVlanok;
  s.opt82 = opt82;
  const d = dai(sw);
  d.vlanok = daiVlanok;
  d.szurok = {};
  sw.arpAclek = {};
  for (const [vlan, sorok] of Object.entries(engedett)) {
    sw.arpAclek[`static-ip-${vlan}`] = sorok;
    d.szurok[vlan] = { nev: `static-ip-${vlan}`, statikus: false };
  }
  for (const p of sw.portok) {
    // Junoson a trönk port alapból megbízható, az access port nem.
    const megbizhato = s.be && (felulir.has(p.nev) ? felulir.get(p.nev) : p.mod === 'trunk');
    p.snoopTrust = megbizhato;
    p.daiTrust = megbizhato;
    p.daiLimit = 0;
  }
}

/** Az érvényes konfiguráció alkalmazása a switchre (csak ami változott, az hat a hálózatra). */
export function alkalmaz(sw) {
  const c = sw.junos.ervenyes;
  sw.hostname = ertek(c, 'system', 'host-name') || 'switch';
  const vlanok = {};
  for (const n of nevek(c, 'vlans')) {
    const id = ertek(c, 'vlans', n, 'vlan-id');
    if (id !== undefined) vlanok[id] = { nev: n, gyari: n === 'default', tamogatott: true };
  }
  const regiVlanok = Object.keys(sw.vlanok).join();
  sw.vlanok = vlanok;
  const vlanValtozott = regiVlanok !== Object.keys(vlanok).join();
  const kotegValtozott = kotegek(sw, c);
  let stpKell = kotegValtozott || vlanValtozott;
  const kulcs = (x) => JSON.stringify([x.mod, x.routed, x.leallitva, x.accessVlan, x.engedett, x.nativVlan]);
  for (const p of sw.portok) {
    const uj = portErtekek(c, p);
    p.leiras = ertek(c, 'interfaces', p.nev, 'description') || '';
    const valtozott = kulcs(p) !== kulcs(uj);
    const kapcsolt = p.leallitva !== uj.leallitva;
    if (p.ip !== uj.ip || p.routed !== uj.routed) szomszedTorol(sw, p.nev);
    if (p.routed !== uj.routed) stpKell = true;
    if (van(c, 'interfaces', p.nev, 'disable')) p.errdisabled = null;
    Object.assign(p, uj);
    if (valtozott || vlanValtozott) macTorolPort(sw, p.nev);
    const linkValtozott = !p.logikai && linkBeallitas(c, p);
    if (kapcsolt || linkValtozott) portValtozott(sw, p);
  }
  macBeallitas(sw, c);
  irbk(sw, c);
  statikusUtak(sw, c);
  if (feszitofa(sw, c)) stpKell = true;
  macKorlat(sw, c);
  dhcpVedelem(sw, c);
  tukrozesBeallit(sw, c);
  if (sw.portok.some((p) => p.logikai) || kotegValtozott) csatornaValtozott(sw);
  if (stpKell) stpValtozott(sw);
  if (sw.halozat) sw.halozat.esemeny({ tipus: 'allapot' });
}

/** clear error bpdu interface: a bpdu-block miatt letiltott port visszakapcsolása. */
export function bpduHibaTorol(sw, p) {
  if (!p.errdisabled) return;
  p.errdisabled = null;
  p.leallitva = van(sw.junos.ervenyes, 'interfaces', p.nev, 'disable');
  if (!p.leallitva) portValtozott(sw, p);
}

const masol = (sorok) => sorok.map((s) => [...s]);
export const egyezik = (a, b) => JSON.stringify(a.map((s) => s.join(' ')).sort()) === JSON.stringify(b.map((s) => s.join(' ')).sort());

/** clear ethernet-switching recovery-timeout: a MAC-korlát miatt lezárt port visszakapcsolása. */
export function portHibaTorol(sw, p) {
  if (!p.errdisabled) return;
  p.errdisabled = null;
  if (p.ps) p.ps.sertes = 0;
  p.leallitva = van(sw.junos.ervenyes, 'interfaces', p.nev, 'disable');
  if (!p.leallitva) portValtozott(sw, p);
}

/** A jelölt konfiguráció érvényesítése. Visszaadja a hibákat (üres = sikerült). */
export function commit(sw) {
  const j = sw.junos;
  const hibak = (j.ellenoriz || ellenorzes)(j.jelolt);
  if (hibak.length) return hibak;
  if (!egyezik(j.ervenyes, j.jelolt)) {
    j.elozmeny.unshift(masol(j.ervenyes));
    if (j.elozmeny.length > 49) j.elozmeny.pop();
    j.ervenyes = masol(j.jelolt);
    (j.alkalmaz || alkalmaz)(sw);
  }
  return [];
}

/** rollback n: a korábbi konfiguráció betöltése a JELÖLTbe (0 = az érvényes). */
export function rollback(sw, n) {
  const j = sw.junos;
  const forras = n === 0 ? j.ervenyes : j.elozmeny[n - 1];
  if (!forras) return false;
  j.jelolt = masol(forras);
  return true;
}
