/**
 * A MikroTik router tűzfal- és kezelésmenüi (RouterOS 7 jellegű), a menuk.js adat-alakjában:
 *
 *   /interface list                  – interfészlisták (pl. WAN, LAN, vagy „zónák”: BELSO, KULSO …)
 *   /interface list member           – melyik interfész melyik listában van
 *   /ip firewall filter              – a tűzfalszabályok: input / forward / output és saját láncok (jump, return)
 *   /ip firewall connection          – a kapcsolatkövetés táblája (csak olvasható)
 *   /ip service                      – a router saját szolgáltatásai (telnet, ssh, winbox …): tiltás, címkorlátozás
 *   /log                             – a napló (a tűzfal log=yes szabályainak bejegyzései)
 *
 * A szabályok kiértékelése: mag/tuzfal.js (mtSzur, mtLancFut). A súgószövegek saját megfogalmazások.
 */

import { KOMMENT, LETILTVA } from './menuk.js';
import { interfeszKeres } from '../../modell/mikrotik.js';
import { ipSzam, ipSzoveg } from '../../mag/ip.js';
import { ctLista, BEEPITETT_LISTAK, ELUTASITAS, PROTO_SZAM } from '../../mag/tuzfal.js';
import { rosIdo } from './menuk-router.js';

const most = (r) => (r.halozat ? r.halozat.ora.ido : 0);

function valtozott(r) {
  if (r.halozat) r.halozat.esemeny({ tipus: 'allapot' });
}

// ---------------------------------------------------------------------------
// Tagadható értékek (a „!” = „nem”)
// ---------------------------------------------------------------------------

function negalas(v) {
  return v.startsWith('!') ? { neg: true, v: v.slice(1) } : { neg: false, v };
}

const hibas = (t) => ({ ok: false, hiba: `invalid value for argument ${t.nev}` });
const nemIlleszkedik = (t) => ({ ok: false, hiba: `input does not match any value of ${t.nev}` });

/** Egy tagadható feltétel tulajdonsága: a mező a szabály objektumában { neg, …, szoveg }. */
function feltetel(nev, mezo, sugo, elemez, extra = {}) {
  return {
    nev,
    tipus: 'feltetel',
    sugo,
    olvas: (e) => (e[mezo] ? e[mezo].szoveg : ''),
    ir: (e, v) => { e[mezo] = v === null ? null : v; },
    elemez(v, sw, t) {
      if (v === '') return { ok: true, ertek: null };
      const { neg, v: m } = negalas(v);
      const r = elemez(m, sw, t);
      if (!r.ok) return r;
      return { ok: true, ertek: { neg, ...r.ertek, szoveg: v } };
    },
    ...extra,
  };
}

const PROTOKOLLOK = ['tcp', 'udp', 'icmp', 'ospf', 'gre', 'igmp', 'ipsec-esp', 'ipsec-ah', 'pim', 'vrrp'];
const PROTO_SUGO = { tcp: 'TCP', udp: 'UDP', icmp: 'ICMP (ping …)', ospf: 'OSPF', gre: 'GRE-alagút' };

function protokollElemez(v, sw, t) {
  if (/^\d+$/.test(v)) {
    const n = Number(v);
    if (n > 255) return hibas(t);
    const nev = Object.keys(PROTO_SZAM).find((k) => PROTO_SZAM[k] === n);
    return { ok: true, ertek: { ertek: nev || v } };
  }
  return PROTOKOLLOK.includes(v) ? { ok: true, ertek: { ertek: v } } : nemIlleszkedik(t);
}

/** Cím, hálózat (/n) vagy tartomány (a-b). */
function cimElemez(v, sw, t) {
  const tart = /^(\d+\.\d+\.\d+\.\d+)-(\d+\.\d+\.\d+\.\d+)$/.exec(v);
  if (tart) {
    const a = ipSzam(tart[1]);
    const b = ipSzam(tart[2]);
    if (a === null || b === null || a > b) return hibas(t);
    return { ok: true, ertek: { tol: a, ig: b } };
  }
  const m = /^(\d+\.\d+\.\d+\.\d+)(?:\/(\d{1,2}))?$/.exec(v);
  const n = m && ipSzam(m[1]);
  const hossz = m && m[2] !== undefined ? Number(m[2]) : 32;
  if (!m || n === null || hossz > 32) return hibas(t);
  const maszk = hossz === 0 ? 0 : (0xffffffff << (32 - hossz)) >>> 0;
  return { ok: true, ertek: { cim: (n & maszk) >>> 0, hossz } };
}

/** Port, portlista, tartomány: 80 · 80,443 · 20-21 · 1024-65535 */
function portElemez(v, sw, t) {
  const tartomanyok = [];
  for (const resz of v.split(',')) {
    const m = /^(\d{1,5})(?:-(\d{1,5}))?$/.exec(resz);
    if (!m) return hibas(t);
    const a = Number(m[1]);
    const b = m[2] !== undefined ? Number(m[2]) : a;
    if (a > 65535 || b > 65535 || a > b) return hibas(t);
    tartomanyok.push({ tol: a, ig: b });
  }
  return { ok: true, ertek: { tartomanyok } };
}

function interfeszElemez(v, sw, t) {
  return interfeszKeres(sw, v) ? { ok: true, ertek: { ertek: v } } : nemIlleszkedik(t);
}

function ifListaElemez(v, sw, t) {
  return BEEPITETT_LISTAK.includes(v) || (sw.ifListak || []).some((l) => l.nev === v) ? { ok: true, ertek: { ertek: v } } : nemIlleszkedik(t);
}

function cimListaElemez(v, sw, t) {
  return v === '' ? hibas(t) : { ok: true, ertek: { ertek: v } };
}

const ALLAPOTOK = ['established', 'invalid', 'new', 'related', 'untracked'];
function allapotElemez(v, sw, t) {
  const ertekek = v.split(',');
  if (!ertekek.every((x) => ALLAPOTOK.includes(x))) return nemIlleszkedik(t);
  return { ok: true, ertek: { ertekek } };
}

function natAllapotElemez(v, sw, t) {
  const ertekek = v.split(',');
  if (!ertekek.every((x) => ['srcnat', 'dstnat'].includes(x))) return nemIlleszkedik(t);
  return { ok: true, ertek: { ertekek } };
}

const ifLehetosegek = (sw) => [
  ...sw.portok.map((p) => ({ nev: p.nev, sugo: 'port' })),
  ...(sw.hidak || []).map((h) => ({ nev: h.nev, sugo: 'bridge' })),
  ...(sw.vlanIfek || []).map((v) => ({ nev: v.nev, sugo: 'vlan' })),
];
const listaLehetosegek = (sw) => [
  ...BEEPITETT_LISTAK.map((n) => ({ nev: n, sugo: 'beépített lista' })),
  ...(sw.ifListak || []).map((l) => ({ nev: l.nev, sugo: 'interfészlista' })),
];
const cimListaLehetosegek = (sw) => [...new Set((sw.cimListak || []).map((c) => c.lista))].map((n) => ({ nev: n, sugo: 'címlista' }));

// ---------------------------------------------------------------------------
// /ip firewall filter
// ---------------------------------------------------------------------------

const AKCIOK = ['accept', 'drop', 'reject', 'jump', 'return', 'log', 'passthrough'];
const AKCIO_SUGO = {
  accept: 'átengedi (a döntés végleges)',
  drop: 'csendben eldobja',
  reject: 'eldobja, és visszaszól a feladónak (ICMP-üzenet vagy TCP RST)',
  jump: 'átugrik egy saját láncba (jump-target)',
  return: 'visszatér a hívó láncba',
  log: 'csak naplóz, és megy tovább a következő szabályra',
  passthrough: 'csak számol, és megy tovább',
};

/** A lánc neve: a beépítettek vagy saját név. */
const lancTulajdonsag = (nev, mezo, sugo, kotelezo = false) => ({
  nev,
  tipus: 'lanc',
  mezo,
  kotelezo,
  sugo,
  forma: 'a lánc neve: input, forward, output vagy egy saját lánc',
  elemez(v, sw, t) {
    return /^[A-Za-z0-9_.-]+$/.test(v) ? { ok: true, ertek: v } : hibas(t);
  },
  lehetosegek: (sw) => [
    { nev: 'forward', sugo: 'átmenő forgalom (a router továbbítja)' },
    { nev: 'input', sugo: 'a routernek szóló forgalom' },
    { nev: 'output', sugo: 'a router által küldött forgalom' },
    ...[...new Set((sw.mtSzurok || []).map((s) => s.lanc).filter((l) => !['input', 'forward', 'output'].includes(l)))].map((l) => ({ nev: l, sugo: 'saját lánc' })),
  ],
});

/** A szabály tulajdonságai – a print és az export ebben a sorrendben írja ki őket. */
const SZABALY_TULAJDONSAGOK = [
  lancTulajdonsag('chain', 'lanc', 'Melyik láncba kerüljön: input, forward, output, vagy egy saját lánc neve', true),
  { nev: 'action', tipus: 'enum', ertekek: AKCIOK, mezo: 'muvelet', alap: 'accept', sugo: 'Mit tegyen az illeszkedő csomaggal', ertekSugo: AKCIO_SUGO },
  { ...lancTulajdonsag('jump-target', 'ugrasCel', 'Melyik láncba ugorjon (action=jump)'), alap: '' },
  {
    nev: 'reject-with', tipus: 'enum', ertekek: Object.keys(ELUTASITAS), mezo: 'elutasitas', alap: '', sugo: 'reject esetén a válasz fajtája',
    ertekSugo: { 'icmp-admin-prohibited': 'ICMP „tiltva” (3/13)', 'icmp-network-unreachable': 'ICMP „hálózat nem elérhető” (az alapérték)', 'tcp-reset': 'TCP RST (csak TCP-nél)' },
  },
  feltetel('connection-state', 'allapot', 'A kapcsolat állapota: new, established, related, invalid, untracked (vesszővel több is)', allapotElemez,
    { lehetosegek: () => ALLAPOTOK.map((a) => ({ nev: a, sugo: { new: 'új kapcsolat', established: 'ismert, élő kapcsolat', related: 'egy ismert kapcsolathoz tartozó (pl. ICMP-hiba)', invalid: 'semmihez sem illő, érvénytelen', untracked: 'követés nélküli' }[a] })) }),
  feltetel('connection-nat-state', 'natAllapot', 'NAT-állapot: srcnat, dstnat (a szimulátorban nincs NAT, így egyik sem)', natAllapotElemez),
  feltetel('protocol', 'protokoll', 'Protokoll (tcp, udp, icmp … vagy szám)', protokollElemez,
    { lehetosegek: () => PROTOKOLLOK.map((p) => ({ nev: p, sugo: PROTO_SUGO[p] || p })) }),
  feltetel('src-address', 'srcCim', 'A feladó címe, hálózata vagy tartománya (pl. 192.168.20.0/24)', cimElemez, { forma: 'cím, cím/előtag vagy cím-cím; ! = nem' }),
  feltetel('dst-address', 'dstCim', 'A címzett címe, hálózata vagy tartománya', cimElemez, { forma: 'cím, cím/előtag vagy cím-cím; ! = nem' }),
  feltetel('src-address-list', 'srcLista', 'A feladó benne van-e egy címlistában (/ip firewall address-list)', cimListaElemez, { lehetosegek: cimListaLehetosegek }),
  feltetel('dst-address-list', 'dstLista', 'A címzett benne van-e egy címlistában', cimListaElemez, { lehetosegek: cimListaLehetosegek }),
  feltetel('in-interface', 'beIf', 'Melyik interfészen érkezett', interfeszElemez, { lehetosegek: ifLehetosegek }),
  feltetel('in-interface-list', 'beIfLista', 'Melyik interfészlistába tartozó interfészen érkezett', ifListaElemez, { lehetosegek: listaLehetosegek }),
  feltetel('out-interface', 'kiIf', 'Melyik interfészen távozik', interfeszElemez, { lehetosegek: ifLehetosegek }),
  feltetel('out-interface-list', 'kiIfLista', 'Melyik interfészlistába tartozó interfészen távozik', ifListaElemez, { lehetosegek: listaLehetosegek }),
  feltetel('src-port', 'srcPort', 'A forrásport(ok) (tcp/udp), pl. 1024-65535', portElemez, { forma: 'port, port,port vagy port-port; ! = nem' }),
  feltetel('dst-port', 'dstPort', 'A célport(ok) (tcp/udp), pl. 80,443', portElemez, { forma: 'port, port,port vagy port-port; ! = nem' }),
  {
    nev: 'icmp-options', tipus: 'icmp', sugo: 'ICMP-típus és -kód, pl. 8:0 (ping-kérés)', forma: 'típus[:kód], pl. 8:0',
    olvas: (e) => (e.icmpOpciok ? e.icmpOpciok.szoveg : ''),
    ir: (e, v) => { e.icmpOpciok = v; },
    elemez(v, sw, t) {
      if (v === '') return { ok: true, ertek: null };
      const m = /^(\d{1,3})(?::(\d{1,3}))?$/.exec(v);
      if (!m) return hibas(t);
      return { ok: true, ertek: { tipus: Number(m[1]), kod: m[2] === undefined ? null : Number(m[2]), szoveg: v } };
    },
  },
  { nev: 'log', tipus: 'bool', mezo: 'naplo', alap: false, sugo: 'Naplózza-e az illeszkedő csomagokat (/log print)' },
  { nev: 'log-prefix', tipus: 'szoveg', mezo: 'naploElotag', alap: '', sugo: 'A naplóbejegyzés előtagja (pl. SZERVER-DROP)' },
  {
    nev: 'place-before', tipus: 'szam', min: 0, max: 99999, sugo: 'Hová kerüljön: ennek a (print szerinti) sorszámú szabálynak az elé',
    olvas: () => '', ir: () => {}, csakAdd: true,
  },
  KOMMENT,
  LETILTVA,
];

function ujSzabaly() {
  return {
    lanc: '', muvelet: 'accept', ugrasCel: '', elutasitas: '', allapot: null, natAllapot: null, protokoll: null, srcCim: null, dstCim: null,
    srcLista: null, dstLista: null, beIf: null, beIfLista: null, kiIf: null, kiIfLista: null, srcPort: null, dstPort: null, icmpOpciok: null,
    naplo: false, naploElotag: '', komment: '', letiltva: false, bajt: 0, csomag: 0,
  };
}

/** A szabály hibás-e (I – invalid): pl. jump célja nélkül, vagy port protokoll nélkül. */
function ervenytelen(sz) {
  if (sz.muvelet === 'jump' && !sz.ugrasCel) return true;
  if ((sz.srcPort || sz.dstPort) && !(sz.protokoll && ['tcp', 'udp'].includes(sz.protokoll.ertek) && !sz.protokoll.neg)) return true;
  return false;
}

const kiirando = SZABALY_TULAJDONSAGOK.filter((t) => !['comment', 'disabled', 'place-before'].includes(t.nev));

/** A szabály név=érték párjai a print-hez (a megadott tulajdonságok, a lista sorrendjében). */
function szabalyParok(sz) {
  const parok = [];
  for (const t of kiirando) {
    let v;
    if (t.olvas) v = t.olvas(sz);
    else v = sz[t.mezo];
    if (t.tipus === 'bool') {
      if (!v) continue;
      v = 'yes';
    }
    if (v === '' || v === null || v === undefined) continue;
    if (t.nev === 'reject-with' && sz.muvelet !== 'reject') continue;
    parok.push([t.nev, String(v)]);
  }
  return parok;
}

/** Csoportosított szám a statisztikához: 41 077 (szóközzel ezresenként, mint a RouterOS). */
function ezres(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export const filterLista = {
  lista: true,
  nevMezo: null,
  szekcio: '/ip firewall filter',
  reszletesKiiras: true,
  mozgathato: true,
  elemek: (r) => r.mtSzurok,
  tulajdonsagok: SZABALY_TULAJDONSAGOK,
  zaszlok: [
    { betu: 'X', nev: 'disabled', fn: (e) => e.letiltva, csoport: 0 },
    { betu: 'I', nev: 'invalid', fn: (e) => ervenytelen(e), csoport: 0 },
    { betu: 'D', nev: 'dynamic', fn: () => false, csoport: 1 },
  ],
  reszletesFejlec: 'Flags: X - disabled, I - invalid; D - dynamic ',
  mindigFejlec: true,
  hozzaad(r, ertekek) {
    const sz = ujSzabaly();
    const hely = ertekek['place-before'];
    if (hely === undefined || hely >= r.mtSzurok.length) r.mtSzurok.push(sz);
    else r.mtSzurok.splice(hely, 0, sz);
    return { elem: sz };
  },
  torol(r, e) {
    r.mtSzurok = r.mtSzurok.filter((x) => x !== e);
  },
  mozgat(r, elemek, cel) {
    const marad = r.mtSzurok.filter((x) => !elemek.includes(x));
    const hely = cel ? marad.indexOf(cel) : marad.length;
    marad.splice(hely < 0 ? marad.length : hely, 0, ...elemek);
    r.mtSzurok = marad;
  },
  szamlalokNullaz(r) {
    for (const s of r.mtSzurok) {
      s.bajt = 0;
      s.csomag = 0;
    }
  },
  utana: valtozott,
  reszletek: (r, e) => szabalyParok(e),
  /** print stats: lánc, művelet, bájt, csomag */
  statisztika(r, adat) {
    const elemek = adat.elemek(r);
    const szamok = adat.eredetiSorszam ? elemek.map((e) => adat.eredetiSorszam(e)) : elemek.map((e, i) => i);
    const sor = (a, b, c, d, e) => `${a.padStart(3)}    ${b.padEnd(9)}${c.padEnd(9)}${d.padStart(7)}${e.padStart(9)}`;
    const ki = ['Flags: X - disabled, I - invalid; D - dynamic ', sor('#', 'CHAIN', 'ACTION', 'BYTES', 'PACKETS')];
    elemek.forEach((e, i) => {
      if (e.komment) ki.push(`${String(szamok[i]).padStart(3)}    ;;; ${e.komment}`);
      ki.push(sor(e.komment ? '' : String(szamok[i]), e.lanc, e.muvelet, ezres(e.bajt || 0), ezres(e.csomag || 0)));
    });
    return ki;
  },
};

// ---------------------------------------------------------------------------
// /ip firewall connection (csak olvasható)
// ---------------------------------------------------------------------------

function vegpont(e, melyik) {
  const cim = melyik === 'forras' ? e.forras : e.cel;
  if (e.proto === 'icmp') return cim;
  return `${cim}:${melyik === 'forras' ? e.forrasPort : e.celPort}`;
}

const TCP_ALLAPOT = { 'syn-sent': 'syn-sent', 'syn-received': 'syn-received', established: 'established', 'fin-wait': 'fin-wait', 'time-wait': 'time-wait', close: 'close' };

export const connectionLista = {
  lista: true,
  csakOlvas: true,
  nevMezo: null,
  szekcio: null,
  /** A TIMEOUT oszlophoz a hátralévő idő az elemhez kerül (a táblázat oszlopa csak az elemet kapja). */
  elemek: (r) => {
    const ido = most(r);
    return (r.halozat ? ctLista(r.halozat, r) : []).map((e) => ({ ...e, _hatra: Math.floor(Math.max(0, e.lejar - ido) / 1000) * 1000 }));
  },
  tulajdonsagok: [
    { nev: 'protocol', tipus: 'nev', olvas: (e) => e.proto, csakOlvas: true, sugo: 'Protokoll' },
    { nev: 'src-address', tipus: 'nev', olvas: (e) => vegpont(e, 'forras'), csakOlvas: true, sugo: 'A kezdeményező címe (és portja)' },
    { nev: 'dst-address', tipus: 'nev', olvas: (e) => vegpont(e, 'cel'), csakOlvas: true, sugo: 'A címzett címe (és portja)' },
    { nev: 'tcp-state', tipus: 'nev', olvas: (e) => TCP_ALLAPOT[e.tcpAllapot] || '', csakOlvas: true, sugo: 'A TCP-kapcsolat állapota' },
  ],
  zaszlok: [
    { betu: 'E', nev: 'EXPECTED', fn: () => false, csoport: 0 },
    { betu: 'S', nev: 'SEEN-REPLY', fn: (e) => e.valaszJott, csoport: 1 },
    { betu: 'A', nev: 'ASSURED', fn: (e) => e.valaszJott && (e.proto !== 'tcp' || e.tcpAllapot === 'established' || e.tcpAllapot === 'fin-wait'), csoport: 2 },
    { betu: 'C', nev: 'CONFIRMED', fn: () => true, csoport: 3 },
  ],
  oszlopok: [
    { cim: 'PROTOCOL', ertek: (e) => e.proto },
    { cim: 'SRC-ADDRESS', ertek: (e) => vegpont(e, 'forras') },
    { cim: 'DST-ADDRESS', ertek: (e) => vegpont(e, 'cel') },
    { cim: 'TCP-STATE', ertek: (e) => TCP_ALLAPOT[e.tcpAllapot] || '' },
    { cim: 'TIMEOUT', ertek: (e) => rosIdo(e._hatra) },
    { cim: 'ORIG-PACKETS', ertek: (e) => String(e.csomagOda), jobbra: true },
    { cim: 'REPL-PACKETS', ertek: (e) => String(e.csomagVissza), jobbra: true },
  ],
  reszletek: (r, e) => [['protocol', e.proto], ['src-address', vegpont(e, 'forras')], ['dst-address', vegpont(e, 'cel')],
    ...(e.tcpAllapot ? [['tcp-state', TCP_ALLAPOT[e.tcpAllapot]]] : []), ['timeout', rosIdo(e._hatra)],
    ['orig-packets', String(e.csomagOda)], ['orig-bytes', String(e.bajtOda)], ['repl-packets', String(e.csomagVissza)], ['repl-bytes', String(e.bajtVissza)]],
};


// ---------------------------------------------------------------------------
// /interface list és /interface list member
// ---------------------------------------------------------------------------

export const ifListaMenu = {
  lista: true,
  nevMezo: 'name',
  szekcio: '/interface list',
  elemek: (r) => [
    ...BEEPITETT_LISTAK.map((n) => ({ nev: n, komment: '', letiltva: false, _dinamikus: true, _beepitett: true })),
    ...r.ifListak,
  ],
  dinamikusSzamNelkul: false,
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', mezo: 'nev', kotelezo: true, sugo: 'A lista neve (pl. WAN, LAN, BELSO)' },
    KOMMENT,
    LETILTVA,
  ],
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => e.letiltva, csakHaVan: true },
    { betu: 'D', nev: 'DYNAMIC', fn: (e) => !!e._dinamikus },
    { betu: 'B', nev: 'BUILTIN', fn: (e) => !!e._beepitett },
  ],
  oszlopok: [{ cim: 'NAME', ertek: (e) => e.nev }],
  hozzaad(r, ertekek) {
    if (BEEPITETT_LISTAK.includes(ertekek.name) || r.ifListak.some((l) => l.nev === ertekek.name)) return 'failure: list with such name already exists';
    const l = { nev: ertekek.name, komment: '', letiltva: false };
    r.ifListak.push(l);
    return { elem: l };
  },
  torol(r, e) {
    r.ifListak = r.ifListak.filter((x) => x !== e);
    r.ifListaTagok = r.ifListaTagok.filter((t) => t.lista !== e.nev);
  },
  utana: valtozott,
};

export const ifListaTagMenu = {
  lista: true,
  nevMezo: null,
  szekcio: '/interface list member',
  elemek: (r) => r.ifListaTagok,
  tulajdonsagok: [
    {
      nev: 'list', tipus: 'iflista', mezo: 'lista', kotelezo: true, sugo: 'Melyik listába',
      elemez: (v, sw, t) => ((sw.ifListak || []).some((l) => l.nev === v) ? { ok: true, ertek: v } : nemIlleszkedik(t)),
      lehetosegek: (sw) => (sw.ifListak || []).map((l) => ({ nev: l.nev, sugo: 'interfészlista' })),
    },
    { nev: 'interface', tipus: 'interfesz', mezo: 'interfesz', kotelezo: true, sugo: 'Melyik interfész' },
    KOMMENT,
    LETILTVA,
  ],
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => e.letiltva, csakHaVan: true },
    { betu: 'D', nev: 'DYNAMIC', fn: () => false },
  ],
  oszlopok: [{ cim: 'LIST', ertek: (e) => e.lista }, { cim: 'INTERFACE', ertek: (e) => e.interfesz }],
  hozzaad(r, ertekek) {
    if (r.ifListaTagok.some((t) => t.lista === ertekek.list && t.interfesz === ertekek.interface)) return 'failure: already have such entry';
    const t = { lista: '', interfesz: '', komment: '', letiltva: false };
    r.ifListaTagok.push(t);
    return { elem: t };
  },
  torol(r, e) {
    r.ifListaTagok = r.ifListaTagok.filter((x) => x !== e);
  },
  utana: valtozott,
};

// ---------------------------------------------------------------------------
// /ip service
// ---------------------------------------------------------------------------

function cimekElemez(v, sw, t) {
  if (v === '') return { ok: true, ertek: '' };
  const reszek = v.split(',');
  for (const r of reszek) {
    const m = /^(\d+\.\d+\.\d+\.\d+)(?:\/(\d{1,2}))?$/.exec(r);
    if (!m || ipSzam(m[1]) === null || (m[2] !== undefined && Number(m[2]) > 32)) return hibas(t);
  }
  return { ok: true, ertek: reszek.map((r) => {
    const [c, h] = r.split('/');
    const hossz = h === undefined ? 32 : Number(h);
    const maszk = hossz === 0 ? 0 : (0xffffffff << (32 - hossz)) >>> 0;
    return `${ipSzoveg((ipSzam(c) & maszk) >>> 0)}/${hossz}`;
  }).join(',') };
}

export const serviceLista = {
  lista: true,
  nincsAdd: true,
  nevMezo: 'name',
  szekcio: null,
  elemek: (r) => r.mtSzolgaltatasok || [],
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', mezo: 'nev', csakOlvas: true, sugo: 'A szolgáltatás neve' },
    { nev: 'port', tipus: 'szam', min: 1, max: 65535, mezo: 'port', sugo: 'A port, amin a router figyel' },
    { nev: 'address', tipus: 'cimek', mezo: 'cimek', sugo: 'Csak ezekről a címekről/hálózatokról lehet kapcsolódni (üres = bárhonnan)', elemez: cimekElemez, forma: 'cím/előtag vesszővel elválasztva, pl. 192.168.10.10/32' },
    LETILTVA,
  ],
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => e.letiltva },
    { betu: 'I', nev: 'INVALID', fn: () => false },
  ],
  oszlopok: [
    { cim: 'NAME', ertek: (e) => e.nev },
    { cim: 'PORT', ertek: (e) => String(e.port), jobbra: true },
    { cim: 'ADDRESS', ertek: (e) => e.cimek || '' },
    { cim: 'VRF', ertek: () => 'main' },
  ],
  /** Az export csak a gyáritól eltérő beállításokat írja (set telnet disabled=yes …). */
  exportSorok(r) {
    return (r.mtSzolgaltatasok || []).filter((s) => s.letiltva || s.cimek).map((s) => {
      const p = [];
      if (s.cimek) p.push(`address=${s.cimek}`);
      if (s.letiltva) p.push('disabled=yes');
      return `set ${s.nev} ${p.join(' ')}`;
    });
  },
  utana: valtozott,
};

// ---------------------------------------------------------------------------
// /log
// ---------------------------------------------------------------------------

const k2 = (n) => String(n).padStart(2, '0');
function oraPerc(ido) {
  const d = new Date(Date.UTC(1970, 0, 2) + (ido || 0));
  return `${k2(d.getUTCHours())}:${k2(d.getUTCMinutes())}:${k2(d.getUTCSeconds())}`;
}

export const logMenu = {
  lista: true,
  csakOlvas: true,
  nevMezo: null,
  szekcio: null,
  elemek: (r) => r.mtNaplo || [],
  tulajdonsagok: [],
  szuroMezok: [
    { nev: 'message', tipus: 'nev', olvas: (e) => e.uzenet },
    { nev: 'topics', tipus: 'nev', olvas: (e) => e.temak },
  ],
  zaszlok: [],
  oszlopok: [],
  sajatPrint(r, { feltetelek }) {
    if (typeof feltetelek === 'string') return [feltetelek];
    const lista = (r.mtNaplo || []).filter((e) => !feltetelek || feltetelek(e));
    return lista.map((e) => ` ${oraPerc(e.ido)} ${e.temak} ${e.uzenet}`);
  },
};
