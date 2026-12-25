/**
 * IOS forgalommegfigyelés: SPAN / RSPAN a switchen (monitor session), NetFlow a routeren
 * (klasszikus: ip flow …; Flexible: flow record / exporter / monitor).
 * A működés: mag/tukrozes.js, mag/netflow.js. A súgószövegek saját megfogalmazások.
 */

import { SZO } from './alap.js';
import { spanMunkamenet, spanLista } from '../../../mag/tukrozes.js';
import { flow, flowTorol, folyamok, exportUtemez } from '../../../mag/netflow.js';

const w = (szo, sugo) => ({ szo, sugo });
const szam = (kulcs, min, max, sugo) => ({ param: 'szam', kulcs, min, max, sugo });
const nev = (kulcs, sugo) => ({ param: 'szo', kulcs, sugo, maxHossz: 32 });
const ip = (kulcs, sugo) => ({ param: 'ipv4', kulcs, sugo });
const ifesz = { param: 'interfesz', kulcs: 'port', sugo: 'Az interfész' };
const NEZ = ['felhasznalo', 'priv'];
const SHOW = w('show', 'Információk megjelenítése az eszközről');
const k = (modok, szavak, vegrehajt) => ({ modok, szavak, vegrehajt });
const frissit = (c) => { if (c.eszkoz.halozat) c.eszkoz.halozat.esemeny({ tipus: 'allapot' }); };

// ---------------------------------------------------------------------------
// SPAN / RSPAN (switch)
// ---------------------------------------------------------------------------

const MONITOR = w('monitor', 'Porttükrözés (SPAN)');
const SESSION = w('session', 'SPAN-munkamenet');
const N = szam('n', 1, 66, 'A munkamenet száma');
const SOURCE = w('source', 'Mit tükrözzön (forrás)');
const DEST = w('destination', 'Hova küldje a másolatot (cél)');
const VLAN = w('vlan', 'Egy egész VLAN forgalma');
const REMOTE = w('remote', 'RSPAN: másik switchre, külön VLAN-ban');
const VSZAM = szam('vlan', 1, 4094, 'VLAN-azonosító');
const IRANYOK = [w('both', 'Mindkét irány (alapértelmezés)'), w('rx', 'Csak a beérkező keretek'), w('tx', 'Csak a kimenő keretek')];

function foglaltCel(c, portNev, n) {
  return spanLista(c.eszkoz).some((s) => s.n !== n && s.cel === portNev);
}

function forrasPort(c, e, irany) {
  const s = spanMunkamenet(c.eszkoz, e.n);
  if (s.vlanok.length) return c.kiir('% Cannot mix source VLANs and source interfaces in the same session');
  if (s.cel === e.port) return c.kiir(`% Interface ${e.port} is already the destination of this session`);
  s.forrasRemote = null;
  s.forrasok = [...s.forrasok.filter((f) => f.port !== e.port), { port: e.port, irany }];
  return frissit(c);
}

function forrasVlan(c, e, irany) {
  const s = spanMunkamenet(c.eszkoz, e.n);
  if (s.forrasok.length) return c.kiir('% Cannot mix source VLANs and source interfaces in the same session');
  s.forrasRemote = null;
  s.vlanok = [...s.vlanok.filter((v) => v.vlan !== e.vlan), { vlan: e.vlan, irany }];
  return frissit(c);
}

const rspanVlan = (c, v) => !!(c.eszkoz.vlanok[v] && c.eszkoz.vlanok[v].rspan);

const spanParancsok = [
  k(['konfig'], [MONITOR, SESSION, N, SOURCE, w('interface', 'Egy port forgalma'), ifesz], (c, e) => forrasPort(c, e, 'both')),
  ...IRANYOK.map((i) => k(['konfig'], [MONITOR, SESSION, N, SOURCE, w('interface', 'Egy port forgalma'), ifesz, i], (c, e) => forrasPort(c, e, i.szo))),
  k(['konfig'], [MONITOR, SESSION, N, SOURCE, VLAN, VSZAM], (c, e) => forrasVlan(c, e, 'both')),
  ...IRANYOK.map((i) => k(['konfig'], [MONITOR, SESSION, N, SOURCE, VLAN, VSZAM, i], (c, e) => forrasVlan(c, e, i.szo))),
  k(['konfig'], [MONITOR, SESSION, N, SOURCE, REMOTE, VLAN, VSZAM], (c, e) => {
    if (!rspanVlan(c, e.vlan)) return c.kiir(`% VLAN ${e.vlan} is not configured as a remote-span VLAN`);
    const s = spanMunkamenet(c.eszkoz, e.n);
    s.forrasok = [];
    s.vlanok = [];
    s.forrasRemote = e.vlan;
    return frissit(c);
  }),
  k(['konfig'], [MONITOR, SESSION, N, DEST, w('interface', 'Egy port'), ifesz], (c, e) => {
    if (foglaltCel(c, e.port, e.n)) return c.kiir(`% Interface ${e.port} is already a destination of another session`);
    const s = spanMunkamenet(c.eszkoz, e.n);
    if (s.forrasok.some((f) => f.port === e.port)) return c.kiir(`% Interface ${e.port} is a source of this session`);
    s.cel = e.port;
    s.celRemote = null;
    return frissit(c);
  }),
  k(['konfig'], [MONITOR, SESSION, N, DEST, REMOTE, VLAN, VSZAM], (c, e) => {
    if (!rspanVlan(c, e.vlan)) return c.kiir(`% VLAN ${e.vlan} is not configured as a remote-span VLAN`);
    const s = spanMunkamenet(c.eszkoz, e.n);
    s.celRemote = e.vlan;
    s.cel = null;
    return frissit(c);
  }),
  k(['konfig'], [SZO.no, MONITOR, SESSION, N], (c, e) => {
    if (c.eszkoz.span) delete c.eszkoz.span[e.n];
    frissit(c);
  }),
  k(['konfig'], [SZO.no, MONITOR, SESSION, w('all', 'Minden munkamenet törlése')], (c) => {
    c.eszkoz.span = {};
    frissit(c);
  }),
  k(['konfig'], [SZO.no, MONITOR, SESSION, N, SOURCE, w('interface', 'Egy port forgalma'), ifesz], (c, e) => {
    const s = spanMunkamenet(c.eszkoz, e.n);
    s.forrasok = s.forrasok.filter((f) => f.port !== e.port);
    frissit(c);
  }),
  k(['konfig-vlan'], [w('remote-span', 'Ez a VLAN csak a tükrözött forgalmat viszi (RSPAN)')], (c) => {
    c.eszkoz.vlanok[c.kontextus.vlan].rspan = true;
    frissit(c);
  }),
  k(['konfig-vlan'], [SZO.no, w('remote-span', 'Újra közönséges VLAN')], (c) => {
    c.eszkoz.vlanok[c.kontextus.vlan].rspan = false;
    frissit(c);
  }),
  k(NEZ, [SHOW, w('monitor', 'SPAN-munkamenetek')], (c) => showMonitor(c)),
  k(NEZ, [SHOW, w('monitor', 'SPAN-munkamenetek'), SESSION, N], (c, e) => showMonitor(c, e.n)),
  k(NEZ, [SHOW, w('vlan', 'VLAN-ok'), w('remote-span', 'RSPAN VLAN-ok')], (c) => {
    const l = Object.entries(c.eszkoz.vlanok).filter(([, v]) => v.rspan).map(([n]) => n);
    c.kiir('', 'Remote SPAN VLANs', '------------------------------------------------------------------------------', l.join(',') || '', '');
  }),
];

const IRANY_NEV = { both: 'Both', rx: 'RX Only', tx: 'TX Only' };
const rovid = (p) => p.replace('FastEthernet', 'Fa').replace('GigabitEthernet', 'Gi');

function showMonitor(c, csak) {
  const l = spanLista(c.eszkoz).filter((s) => !csak || s.n === csak);
  if (!l.length) return c.kiir('No SPAN configuration is present in the system.', '');
  const sorok = [];
  for (const s of l) {
    sorok.push(`Session ${s.n}`, '---------',
      `Type                     : ${s.forrasRemote ? 'Remote Destination Session' : s.celRemote ? 'Remote Source Session' : 'Local Session'}`);
    if (s.forrasRemote) sorok.push(`Source RSPAN VLAN        : ${s.forrasRemote}`);
    for (const [lista, cim, ertek] of [[s.forrasok, 'Source Ports', (f) => rovid(f.port)], [s.vlanok, 'Source VLANs', (v) => String(v.vlan)]]) {
      if (!lista.length) continue;
      sorok.push(`${cim.padEnd(25)}:`);
      for (const irany of ['rx', 'tx', 'both']) {
        const x = lista.filter((f) => f.irany === irany);
        if (x.length) sorok.push(`    ${IRANY_NEV[irany].padEnd(21)}: ${x.map(ertek).join(',')}`);
      }
    }
    if (s.cel) sorok.push(`Destination Ports        : ${rovid(s.cel)}`, '    Encapsulation        : Native', '          Ingress        : Disabled');
    if (s.celRemote) sorok.push(`Dest RSPAN VLAN          : ${s.celRemote}`);
    sorok.push('', '');
  }
  return c.kiir(...sorok);
}

/** A running-config SPAN-sorai. */
export function spanKonfigSorok(sw) {
  const s = [];
  for (const m of spanLista(sw)) {
    for (const f of m.forrasok) s.push(`monitor session ${m.n} source interface ${rovid(f.port)}${f.irany === 'both' ? '' : ` ${f.irany}`}`);
    for (const v of m.vlanok) s.push(`monitor session ${m.n} source vlan ${v.vlan}${v.irany === 'both' ? '' : ` ${v.irany}`}`);
    if (m.forrasRemote) s.push(`monitor session ${m.n} source remote vlan ${m.forrasRemote}`);
    if (m.cel) s.push(`monitor session ${m.n} destination interface ${rovid(m.cel)}`);
    if (m.celRemote) s.push(`monitor session ${m.n} destination remote vlan ${m.celRemote}`);
  }
  return s;
}

// ---------------------------------------------------------------------------
// NetFlow (router)
// ---------------------------------------------------------------------------

const IP = w('ip', 'IP-beállítások');
const FLOW = w('flow', 'NetFlow');
const EXPORT = w('flow-export', 'A NetFlow-adatok elküldése a gyűjtőnek');
const IF_MODOK = ['konfig-if', 'konfig-if-tartomany'];

function portonAllit(mezo, ertek) {
  return (c, e) => {
    for (const n of c.kontextus.portok) {
      const p = c.eszkoz.portok.find((x) => x.nev === n);
      if (p) p[mezo] = typeof ertek === 'function' ? ertek(e) : ertek;
    }
    frissit(c);
  };
}

const exportValtozott = (c) => {
  if (c.eszkoz.halozat) exportUtemez(c.eszkoz.halozat, c.eszkoz);
  frissit(c);
};

function monitorPort(c, e, mezo) {
  if (!flow(c.eszkoz).monitorok[e.nev]) return c.kiir(`% Flow Monitor '${e.nev}' does not exist`);
  if (!flow(c.eszkoz).monitorok[e.nev].rekord) return c.kiir(`% Flow Monitor '${e.nev}' has no record configured`);
  return portonAllit(mezo, e.nev)(c, e);
}

const MONITORNEV = nev('nev', 'A flow monitor neve');

const netflowParancsok = [
  k(IF_MODOK, [IP, FLOW, w('ingress', 'A porton BEJÖVŐ forgalom mérése')], portonAllit('flowBe', true)),
  k(IF_MODOK, [IP, FLOW, w('egress', 'A porton KIMENŐ forgalom mérése')], portonAllit('flowKi', true)),
  k(IF_MODOK, [SZO.no, IP, FLOW, w('ingress', 'Bejövő mérés ki')], portonAllit('flowBe', false)),
  k(IF_MODOK, [SZO.no, IP, FLOW, w('egress', 'Kimenő mérés ki')], portonAllit('flowKi', false)),
  k(IF_MODOK, [IP, FLOW, w('monitor', 'Flexible NetFlow monitor a porton'), MONITORNEV, w('input', 'Bejövő irány')], (c, e) => monitorPort(c, e, 'monitorBe')),
  k(IF_MODOK, [IP, FLOW, w('monitor', 'Flexible NetFlow monitor a porton'), MONITORNEV, w('output', 'Kimenő irány')], (c, e) => monitorPort(c, e, 'monitorKi')),
  k(IF_MODOK, [SZO.no, IP, FLOW, w('monitor', 'Monitor levétele'), MONITORNEV, w('input', 'Bejövő irány')], portonAllit('monitorBe', null)),
  k(IF_MODOK, [SZO.no, IP, FLOW, w('monitor', 'Monitor levétele'), MONITORNEV, w('output', 'Kimenő irány')], portonAllit('monitorKi', null)),

  k(['konfig'], [IP, EXPORT, w('destination', 'A gyűjtő címe és portja'), ip('cim', 'A gyűjtő IP-címe'), szam('p', 1, 65535, 'UDP-port')], (c, e) => {
    Object.assign(flow(c.eszkoz).export, { cel: e.cim, port: e.p });
    exportValtozott(c);
  }),
  k(['konfig'], [SZO.no, IP, EXPORT, w('destination', 'A gyűjtő törlése')], (c) => { Object.assign(flow(c.eszkoz).export, { cel: null, port: null }); frissit(c); }),
  k(['konfig'], [SZO.no, IP, EXPORT, w('destination', 'A gyűjtő törlése'), ip('cim', 'A gyűjtő IP-címe'), szam('p', 1, 65535, 'UDP-port')], (c) => {
    Object.assign(flow(c.eszkoz).export, { cel: null, port: null });
    frissit(c);
  }),
  k(['konfig'], [IP, EXPORT, w('version', 'Az exportformátum verziója'), szam('v', 5, 9, '5 vagy 9')], (c, e) => {
    if (e.v !== 5 && e.v !== 9) return c.kiir("% Invalid input detected: only version 5 or 9");
    flow(c.eszkoz).export.verzio = e.v;
    return exportValtozott(c);
  }),
  k(['konfig'], [IP, EXPORT, w('source', 'Az exportcsomagok forrásinterfésze'), ifesz], (c, e) => { flow(c.eszkoz).export.forras = e.port; frissit(c); }),

  k(['konfig'], [IP, w('flow-top-talkers', 'A legnagyobb forgalmú folyamok listája')], (c) => {
    const f = flow(c.eszkoz);
    if (!f.top) f.top = { n: null, rendez: null };
    c.modValt('konfig-top-talkers', {});
  }),
  k(['konfig-top-talkers'], [w('top', 'Hány folyamot mutasson'), szam('db', 1, 200, 'Darabszám')], (c, e) => { flow(c.eszkoz).top.n = e.db; }),
  k(['konfig-top-talkers'], [w('sort-by', 'Mi szerint rendezzen'), w('bytes', 'Bájtok száma')], (c) => { flow(c.eszkoz).top.rendez = 'bytes'; }),
  k(['konfig-top-talkers'], [w('sort-by', 'Mi szerint rendezzen'), w('packets', 'Csomagok száma')], (c) => { flow(c.eszkoz).top.rendez = 'packets'; }),

  k(NEZ, [SHOW, IP, w('cache', 'Gyorstár'), FLOW], (c) => showCache(c)),
  k(NEZ, [SHOW, IP, FLOW, w('interface', 'Hol fut a mérés')], (c) => {
    const sorok = [];
    for (const p of c.eszkoz.portok) {
      if (!p.flowBe && !p.flowKi && !p.monitorBe && !p.monitorKi) continue;
      sorok.push(p.nev);
      if (p.flowBe) sorok.push('  ip flow ingress');
      if (p.flowKi) sorok.push('  ip flow egress');
      if (p.monitorBe) sorok.push(`  ip flow monitor ${p.monitorBe} input`);
      if (p.monitorKi) sorok.push(`  ip flow monitor ${p.monitorKi} output`);
    }
    c.kiir(...sorok, '');
  }),
  k(NEZ, [SHOW, IP, FLOW, w('export', 'Az export beállításai')], (c) => {
    const x = flow(c.eszkoz).export;
    if (!x.cel) return c.kiir('Flow export is disabled (no destination configured)', '');
    return c.kiir(`Flow export v${x.verzio} is enabled for main cache`, '  Export source and destination details :', '  VRF ID : Default',
      `    Destination(1)  ${x.cel} (${x.port})`, ...(x.forras ? [`    Source(1)       ${x.forras}`] : []), `  Version ${x.verzio} flow records`,
      `  ${folyamok(c.eszkoz).length} flows exported in udp datagrams`, '');
  }),
  k(NEZ, [SHOW, IP, FLOW, w('top-talkers', 'A legnagyobb forgalmú folyamok')], (c) => {
    const t = flow(c.eszkoz).top;
    if (!t || !t.n || !t.rendez) return c.kiir('% Top talkers not configured (ip flow-top-talkers: top N, sort-by bytes|packets)', '');
    const l = folyamok(c.eszkoz).sort((a, b) => (t.rendez === 'packets' ? b.db - a.db : b.bajt - a.bajt)).slice(0, t.n);
    return c.kiir('', 'SrcIf         SrcIPaddress    DstIf         DstIPaddress    Pr SrcP DstP Bytes',
      ...l.map((f) => `${rovid(f.be).padEnd(13)} ${f.forras.padEnd(15)} ${rovid(f.ki).padEnd(13)} ${f.cel.padEnd(15)} ${hex2(PROTO[f.proto])} ${hex4(f.fport)} ${hex4(f.cport)} ${String(f.bajt).padStart(6)}`),
      `${l.length} of ${t.n} top talkers shown. ${folyamok(c.eszkoz).length} flows processed.`, '');
  }),
  k(['priv'], [w('clear', 'Számlálók törlése'), IP, FLOW, w('stats', 'A NetFlow gyorstár törlése')], (c) => flowTorol(c.eszkoz)),
];

const PROTO = { icmp: 1, tcp: 6, udp: 17 };
const hex2 = (n) => (n || 0).toString(16).toUpperCase().padStart(2, '0');
const hex4 = (n) => (n || 0).toString(16).toUpperCase().padStart(4, '0');

function showCache(c) {
  const l = folyamok(c.eszkoz);
  const db = l.reduce((a, f) => a + f.db, 0);
  c.kiir('IP packet size distribution and flow statistics [Szimulator: roviditve]', `IP Flow Switching Cache, ${l.length} active flows, ${db} packets`, '',
    'SrcIf         SrcIPaddress    DstIf         DstIPaddress    Pr SrcP DstP  Pkts',
    ...l.map((f) => `${rovid(f.be).padEnd(13)} ${f.forras.padEnd(15)} ${rovid(f.ki).padEnd(13)} ${f.cel.padEnd(15)} ${hex2(PROTO[f.proto])} ${hex4(f.fport)} ${hex4(f.cport)} ${String(f.db).padStart(5)}`), '');
}

// ---------------------------------------------------------------------------
// Flexible NetFlow
// ---------------------------------------------------------------------------

const FFLOW = w('flow', 'Flexible NetFlow: rekord, exporter, monitor');
const RECORD = w('record', 'Mit gyűjtsön');
const EXPORTER = w('exporter', 'Hova küldje');
const FMONITOR = w('monitor', 'A rekord és az exporter összekapcsolása');
const NEV = nev('nev', 'Név');

function objektum(mod, tar, alap) {
  return (c, e) => {
    const f = flow(c.eszkoz);
    if (!f[tar][e.nev]) f[tar][e.nev] = alap();
    c.modValt(mod, { flowNev: e.nev });
  };
}
const torles = (tar, mezok) => (c, e) => {
  const f = flow(c.eszkoz);
  if (mezok && c.eszkoz.portok.some((p) => mezok.some((m) => p[m] === e.nev))) return c.kiir(`% Flow Monitor '${e.nev}' is in use on an interface`);
  delete f[tar][e.nev];
  return frissit(c);
};

const akt = (c, tar) => flow(c.eszkoz)[tar][c.kontextus.flowNev];

const MEZOK = [
  ['match', 'ipv4', 'source', 'address'], ['match', 'ipv4', 'destination', 'address'], ['match', 'ipv4', 'protocol'],
  ['match', 'transport', 'source-port'], ['match', 'transport', 'destination-port'], ['match', 'interface', 'input'],
  ['collect', 'counter', 'bytes'], ['collect', 'counter', 'packets'], ['collect', 'interface', 'output'],
];
const MEZO_SUGO = {
  match: 'Kulcsmező: ettől lesz két folyam különböző', collect: 'Gyűjtött adat', ipv4: 'IPv4-fejléc', transport: 'TCP/UDP-fejléc', interface: 'Interfész',
  counter: 'Számláló', source: 'Forrás', destination: 'Cél', address: 'Cím', protocol: 'Protokoll', 'source-port': 'Forrásport',
  'destination-port': 'Célport', input: 'Bemenő interfész', output: 'Kimenő interfész', bytes: 'Bájtok', packets: 'Csomagok',
};

const flexibleParancsok = [
  k(['konfig'], [FFLOW, RECORD, NEV], objektum('konfig-flow-record', 'rekordok', () => ({ mezok: [] }))),
  k(['konfig'], [FFLOW, EXPORTER, NEV], objektum('konfig-flow-exporter', 'exporterek', () => ({ cel: null, port: null, verzio: 'netflow-v9', forras: null }))),
  k(['konfig'], [FFLOW, FMONITOR, NEV], objektum('konfig-flow-monitor', 'monitorok', () => ({ rekord: null, exporter: null }))),
  k(['konfig'], [SZO.no, FFLOW, RECORD, NEV], torles('rekordok')),
  k(['konfig'], [SZO.no, FFLOW, EXPORTER, NEV], torles('exporterek')),
  k(['konfig'], [SZO.no, FFLOW, FMONITOR, NEV], torles('monitorok', ['monitorBe', 'monitorKi'])),
  ...MEZOK.map((szavak) => k(['konfig-flow-record'], szavak.map((x) => w(x, MEZO_SUGO[x])), (c) => {
    const r = akt(c, 'rekordok');
    const sor = szavak.join(' ');
    if (!r.mezok.includes(sor)) r.mezok.push(sor);
  })),
  k(['konfig-flow-exporter'], [w('destination', 'A gyűjtő címe'), ip('cim', 'IP-cím')], (c, e) => { akt(c, 'exporterek').cel = e.cim; exportValtozott(c); }),
  k(['konfig-flow-exporter'], [w('transport', 'Szállítási protokoll'), w('udp', 'UDP'), szam('p', 1, 65535, 'Port')], (c, e) => { akt(c, 'exporterek').port = e.p; exportValtozott(c); }),
  k(['konfig-flow-exporter'], [w('source', 'Forrásinterfész'), ifesz], (c, e) => { akt(c, 'exporterek').forras = e.port; }),
  k(['konfig-flow-exporter'], [w('export-protocol', 'Az export formátuma'), w('netflow-v5', 'NetFlow 5')], (c) => { akt(c, 'exporterek').verzio = 'netflow-v5'; exportValtozott(c); }),
  k(['konfig-flow-exporter'], [w('export-protocol', 'Az export formátuma'), w('netflow-v9', 'NetFlow 9 (alapértelmezés)')], (c) => { akt(c, 'exporterek').verzio = 'netflow-v9'; exportValtozott(c); }),
  k(['konfig-flow-monitor'], [w('record', 'Melyik rekordot használja'), NEV], (c, e) => {
    if (!flow(c.eszkoz).rekordok[e.nev]) return c.kiir(`% Flow Record '${e.nev}' does not exist`);
    if (!flow(c.eszkoz).rekordok[e.nev].mezok.some((m) => m.startsWith('match'))) return c.kiir(`% Flow Record '${e.nev}' has no key fields`);
    akt(c, 'monitorok').rekord = e.nev;
    return frissit(c);
  }),
  k(['konfig-flow-monitor'], [w('exporter', 'Melyik exporterrel küldje'), NEV], (c, e) => {
    if (!flow(c.eszkoz).exporterek[e.nev]) return c.kiir(`% Flow Exporter '${e.nev}' does not exist`);
    akt(c, 'monitorok').exporter = e.nev;
    return exportValtozott(c);
  }),
  k(NEZ, [SHOW, FFLOW, RECORD, NEV], (c, e) => {
    const r = flow(c.eszkoz).rekordok[e.nev];
    if (!r) return c.kiir(`% Flow Record '${e.nev}' does not exist`, '');
    return c.kiir(`flow record ${e.nev}:`, '  Fields:', ...r.mezok.map((m) => `    ${m}`), '');
  }),
  k(NEZ, [SHOW, FFLOW, EXPORTER], (c) => {
    const sorok = [];
    for (const [n, x] of Object.entries(flow(c.eszkoz).exporterek)) {
      sorok.push(`Flow Exporter ${n}:`, `  Export protocol:          NetFlow Version ${x.verzio.slice(-1)}`, `    Destination IP address: ${x.cel || '(none)'}`,
        '    Transport Protocol:     UDP', `    Destination Port:       ${x.port || 9995}`, '');
    }
    c.kiir(...sorok, '');
  }),
  k(NEZ, [SHOW, FFLOW, FMONITOR], (c) => {
    const sorok = [];
    for (const [n, m] of Object.entries(flow(c.eszkoz).monitorok)) {
      sorok.push(`Flow Monitor ${n}:`, `  Flow Record:       ${m.rekord || '(none)'}`, `  Flow Exporter:     ${m.exporter || '(none)'}`,
        `  Cache:             ${folyamok(c.eszkoz, `m:${n}`).length} current entries`, '');
    }
    c.kiir(...sorok, '');
  }),
  k(NEZ, [SHOW, FFLOW, FMONITOR, NEV, w('cache', 'A monitor gyorstára')], (c, e) => {
    if (!flow(c.eszkoz).monitorok[e.nev]) return c.kiir(`% Flow Monitor '${e.nev}' does not exist`, '');
    const l = folyamok(c.eszkoz, `m:${e.nev}`);
    return c.kiir(`  Cache type:                               Normal`, `  Current entries:                        ${l.length}`, '',
      'IPV4 SRC ADDR    IPV4 DST ADDR    TRNS SRC PORT  TRNS DST PORT  IP PROT        bytes        pkts',
      ...l.map((f) => `${f.forras.padEnd(16)} ${f.cel.padEnd(16)} ${String(f.fport).padStart(13)}  ${String(f.cport).padStart(13)}  ${String(PROTO[f.proto] || 0).padStart(7)}  ${String(f.bajt).padStart(11)} ${String(f.db).padStart(11)}`), '');
  }),
];

export const spanSwitchParancsok = spanParancsok;
export const netflowRouterParancsok = [...netflowParancsok, ...flexibleParancsok];

/** A running-config NetFlow-sorai: a globális rész (a flow objektumok az interfészek elé kerülnek). */
export function flowObjektumSorok(r) {
  const f = r.flow;
  if (!f) return [];
  const s = [];
  for (const [n, x] of Object.entries(f.rekordok)) s.push(`flow record ${n}`, ...x.mezok.map((m) => ` ${m}`), '!');
  for (const [n, x] of Object.entries(f.exporterek)) {
    s.push(`flow exporter ${n}`);
    if (x.cel) s.push(` destination ${x.cel}`);
    if (x.forras) s.push(` source ${x.forras}`);
    if (x.port) s.push(` transport udp ${x.port}`);
    if (x.verzio !== 'netflow-v9') s.push(` export-protocol ${x.verzio}`);
    s.push('!');
  }
  for (const [n, x] of Object.entries(f.monitorok)) {
    s.push(`flow monitor ${n}`);
    if (x.exporter) s.push(` exporter ${x.exporter}`);
    if (x.rekord) s.push(` record ${x.rekord}`);
    s.push('!');
  }
  return s;
}

export function flowInterfeszSorok(p) {
  const s = [];
  if (p.flowBe) s.push(' ip flow ingress');
  if (p.flowKi) s.push(' ip flow egress');
  if (p.monitorBe) s.push(` ip flow monitor ${p.monitorBe} input`);
  if (p.monitorKi) s.push(` ip flow monitor ${p.monitorKi} output`);
  return s;
}

export function flowExportSorok(r) {
  const f = r.flow;
  if (!f) return [];
  const s = [];
  const x = f.export;
  if (x.forras) s.push(`ip flow-export source ${x.forras}`);
  if (x.cel) s.push(`ip flow-export version ${x.verzio}`, `ip flow-export destination ${x.cel} ${x.port}`);
  if (f.top) {
    s.push('ip flow-top-talkers');
    if (f.top.n) s.push(` top ${f.top.n}`);
    if (f.top.rendez) s.push(` sort-by ${f.top.rendez}`);
  }
  if (s.length) s.push('!');
  return s;
}
