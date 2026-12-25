/**
 * A MikroTik ROUTER menüi (RouterOS 7 jellegű) – ugyanabban az adat-alakban, mint a switch
 * menüi (menuk.js), így a parancsok értelmezése, a súgó, a Tab és az export közös.
 *
 *   /interface                       – a portok (listázás, engedélyezés / letiltás)
 *   /ip address                      – az IP-címek (a mag ebből számolja a portok címét)
 *   /ip route                        – a routing tábla: a statikus útvonalak (add/set/remove/enable/disable) és a
 *                                      dinamikusak (kapcsolt c, BGP b) – ez a menü a routolni tudó switchen is megvan
 *   /ip firewall address-list        – címlisták (a BGP output.network-je ezekből hirdet)
 *   /routing bgp instance            – a BGP-példány: saját AS és router ID
 *   /routing bgp connection          – a BGP-kapcsolatok (szomszédok)
 *   /routing bgp session             – az élő kapcsolatok állapota (csak olvasható)
 *   /routing bgp advertisements      – amit a router a szomszédoknak hirdet (csak olvasható)
 *   /routing route                   – minden útvonal a protokollok adataival (csak olvasható)
 *   /system identity
 *
 * A súgószövegek saját megfogalmazások (magyarul), nem a gyártói dokumentáció szövegei.
 */

import { ospfValtozott } from '../../mag/ospf.js';
import { ospfInstance, ospfArea, ospfRange, ospfSablon, ospfSzomszed, ospfLsa } from './menuk-ospf.js';
import {
  KOMMENT, LETILTVA, interfaceLista, identityBeall, ipAddressLista, szulokBeallit, MENUFA, vlanLista,
} from './menuk.js';
import { mtUtSzinkron } from '../../modell/mikrotik.js';
import { l3Portok } from '../../mag/l3.js';
import { mtCimSzinkron } from '../../modell/mikrotik-router.js';
import { bgpValtozott, bgpSzomszedok, bgpTabla, bgpHirdetett, bgpAllapot, bgpKonfig, mtSzabalyElemez } from '../../mag/bgp.js';
import { tabla4 } from '../../mag/utvonal.js';
import { ipSzam, ipSzoveg, halozatSzam } from '../../mag/ip.js';
import { arpLista } from './menuk-arp.js';
import { trafficFlowBeall, trafficFlowCelLista } from './menuk-megfigyeles.js';
import { poolLista, dhcpServerLista, dhcpNetworkLista, dhcpLeaseLista, dhcpRelayLista, dhcpClientLista } from './menuk-dhcp.js';
import { userMenu, noteMenu, sshMenu, fileMenu, backupParancsok, systemParancsok } from './menuk-alap.js';
import { vrrpLista, ipv6AddressLista, ipv6RouteLista } from './menuk-fhrp.js';
import { filterLista, natLista, connectionLista, ifListaMenu, ifListaTagMenu, serviceLista, logMenu } from './menuk-tuzfal.js';
import {
  clockBeall, ntpKliensBeall, ntpSzerverLista, ntpKulcsLista, ntpSzerverBeall, logAkcioLista, logSzabalyLista, snmpBeall, snmpKozossegLista,
} from './menuk-felugyelet.js';

/** A konfiguráció változott: a portok címe, a BGP igazodik, a rajz frissül. */
function routerValtozott(r) {
  mtCimSzinkron(r);
  ospfValtozott(r);
  bgpValtozott(r);
  if (r.halozat) r.halozat.esemeny({ tipus: 'allapot' });
}

/** Időtartam a RouterOS írásmódjában: 3m, 4s70ms, 1d2h3m4s500ms. */
export function rosIdo(ms) {
  const n = Math.max(0, Math.round(ms));
  const d = Math.floor(n / 86400000);
  const h = Math.floor(n / 3600000) % 24;
  const m = Math.floor(n / 60000) % 60;
  const s = Math.floor(n / 1000) % 60;
  const e = n % 1000;
  const r = `${d ? `${d}d` : ''}${h ? `${h}h` : ''}${m ? `${m}m` : ''}${s ? `${s}s` : ''}${e ? `${e}ms` : ''}`;
  return r || '0s';
}

const k2 = (n) => String(n).padStart(2, '0');

/** Dátum az eszköz órája szerint (óra nélkül 1970. január 2-ról indul). */
export function rosDatum(ido) {
  const d = new Date(Date.UTC(1970, 0, 2) + (ido || 0));
  return `${d.getUTCFullYear()}-${k2(d.getUTCMonth() + 1)}-${k2(d.getUTCDate())} ${k2(d.getUTCHours())}:${k2(d.getUTCMinutes())}:${k2(d.getUTCSeconds())}`;
}

function most(r) {
  return r.halozat ? r.halozat.ora.ido : 0;
}

/** Cím a listában: /32-nél előtag nélkül. */
function cimIr(c, hossz) {
  return hossz === 32 ? c : `${c}/${hossz}`;
}

// ---------------------------------------------------------------------------
// /ip address
// ---------------------------------------------------------------------------

const routerIpAddress = {
  ...ipAddressLista,
  tulajdonsagok: ipAddressLista.tulajdonsagok.map((t) => (t.nev === 'interface' ? { ...t, fajtak: ['ether', 'bond', 'vlan', 'vrrp'] } : t)),
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => e.letiltva, csakHaVan: true },
    { betu: 'D', nev: 'DYNAMIC', fn: (e) => !!e._dinamikus },
  ],
  utana: routerValtozott,
  elemek: (r) => [...r.ipCimek, ...(r.mtDhcpKliensek || []).filter((k) => k.berlet && !k.letiltva)
    .map((k) => ({ cim: k.berlet.ip, hossz: prefixH(k.berlet.maszk), interfesz: k.interfesz, komment: '', letiltva: false, _dinamikus: true }))],
};

// ---------------------------------------------------------------------------
// /ip route – a routing tábla (csak olvasható)
// ---------------------------------------------------------------------------

/**
 * A routing tábla DINAMIKUS sorai a RouterOS szemével: kapcsolt (c) és BGP (b) útvonalak, a nem aktív BGP-utakkal is.
 * A statikus útvonalak a mtUtak lista elemei (ezeket az ipRouteLista adja hozzá).
 */
function utvonalSorok(r) {
  const sorok = [];
  for (const e of tabla4(r)) {
    if (e.kod !== 'C') continue;
    const port = e.utak[0].port;
    const p = l3Portok(r).find((x) => x.nev === port);
    sorok.push({ dst: `${ipSzoveg(e.halozat)}/${e.hossz}`, gw: port, tav: 0, aktiv: true, fajta: 'c', _dinamikus: true, port, helyi: p ? p.ip : '' });
  }
  for (const k of r.mtDhcpKliensek || []) {
    if (k.letiltva || !k.berlet || !k.alapUt || !k.berlet.atjaro) continue;
    sorok.push({ dst: '0.0.0.0/0', gw: k.berlet.atjaro, tav: 1, aktiv: true, fajta: 'd', _dinamikus: true, port: k.interfesz });
  }
  // BGP: minden érvényes út (a legjobb aktív, a többi tartalék – „Db”).
  for (const b of bgpTabla(r)) {
    for (const u of b.utak) {
      if (u.honnan === null) continue;
      const aktiv = u.legjobb && !u.ribHiba;
      const kov = ipSzam(u.kovetkezo);
      const port = l3Portok(r).find((p) => p.ip && halozatSzam(ipSzam(p.ip), prefixH(p.maszk)) === halozatSzam(kov, prefixH(p.maszk)));
      sorok.push({
        dst: `${ipSzoveg(b.halozat)}/${b.hossz}`, gw: u.kovetkezo, tav: u.fajta === 'ibgp' ? 200 : 20, aktiv, fajta: 'b', _dinamikus: true,
        port: port ? port.nev : '', ut: u, ervenyes: u.ervenyes,
      });
    }
  }
  for (const e of tabla4(r)) {
    if (e.kod !== 'O' || e.osszeg) continue;
    sorok.push({
      dst: `${ipSzoveg(e.halozat)}/${e.hossz}`, gw: e.utak.map((u) => ipSzoveg(u.kovetkezo)).join(','), tav: 110, aktiv: true,
      fajta: 'o', _dinamikus: true, port: e.utak[0].port,
    });
  }
  return sorok.sort((x, y) => {
    const [ax, al] = x.dst.split('/');
    const [bx, bl] = y.dst.split('/');
    return ipSzam(ax) - ipSzam(bx) || Number(al) - Number(bl) || (y.aktiv - x.aktiv);
  });
}

function prefixH(maszk) {
  let n = ipSzam(maszk);
  let h = 0;
  while (n & 0x80000000) {
    h++;
    n = (n << 1) >>> 0;
  }
  return h;
}

/** Egész szám a megadott határok között. */
const tartomany = (min, max) => (v, sw, t) => (/^\d+$/.test(v) && Number(v) >= min && Number(v) <= max
  ? { ok: true, ertek: v }
  : { ok: false, hiba: `value of ${t.nev} out of range (${min}..${max})` });

/** Az útvonal fajtája: a statikus (mtUtak) elemeknek nincs „fajta” mezőjük. */
const fajtaja = (e) => e.fajta || 's';

/** Egy statikus útvonal él-e: nincs letiltva, és a routing tábla szerint a következő ugrás elérhető. */
function statikusAktiv(r, e) {
  if (e.letiltva) return false;
  return tabla4(r).some((t) => t.kod === 'S' && `${ipSzoveg(t.halozat)}/${t.hossz}` === e.dst && t.ad === (e.tav === undefined ? 1 : e.tav)
    && t.utak.some((u) => (u.kovetkezo !== null && u.kovetkezo !== undefined && ipSzoveg(u.kovetkezo) === e.gateway) || u.port === e.gateway));
}

/** Az útvonalak: a statikusak (a mtUtak elemei) és a dinamikusak együtt, cím szerint rendezve. */
function osszesUtvonal(r) {
  return [...(r.mtUtak || []), ...utvonalSorok(r)].sort((x, y) => {
    const [ax, al] = x.dst.split('/');
    const [bx, bl] = y.dst.split('/');
    return ipSzam(ax) - ipSzam(bx) || Number(al) - Number(bl) || (!!y._dinamikus - !!x._dinamikus);
  });
}

const gwOlvas = (e) => (e.gateway !== undefined ? e.gateway : e.gw);
const aktivE = (e, r) => (e._dinamikus ? e.aktiv : statikusAktiv(r, e));

export const ipRouteLista = {
  lista: true,
  nevMezo: null,
  szekcio: '/ip route',
  dinamikusSzamNelkul: true,
  elemek: (r) => osszesUtvonal(r),
  tulajdonsagok: [
    {
      nev: 'dst-address', tipus: 'cim', kotelezo: true, sugo: 'A célhálózat előtaghosszal, pl. 192.168.20.0/24',
      olvas: (e) => e.dst,
      ir: (e, v) => { e.dst = `${ipSzoveg(halozatSzam(ipSzam(v.cim), v.hossz))}/${v.hossz}`; },
    },
    {
      nev: 'gateway', tipus: 'atjaro', kotelezo: true, sugo: 'Merre: a következő ugrás IP-címe, vagy az interfész neve',
      olvas: (e) => gwOlvas(e),
      ir: (e, v) => { e.gateway = v; },
    },
    {
      nev: 'distance', tipus: 'nev', alap: 1, elemez: tartomany(1, 255), sugo: 'Adminisztratív távolság: tartalék útvonalhoz nagyobb szám (alap: 1)',
      olvas: (e) => String(e.tav === undefined ? 1 : e.tav),
      ir: (e, v) => { e.tav = Number(v); },
    },
    {
      nev: 'check-gateway', tipus: 'nev', sugo: 'ping: a router figyeli, válaszol-e az átjáró; ha nem, az útvonal kikerül',
      elemez: (v) => (['ping', 'none'].includes(v) ? { ok: true, ertek: v } : { ok: false, hiba: 'input does not match any value of check-gateway' }),
      lehetosegek: () => ['ping', 'none'],
      olvas: (e) => e.figyeles || '',
      ir: (e, v) => { e.figyeles = v === 'ping' ? 'ping' : ''; },
    },
    {
      nev: 'scope', tipus: 'nev', alap: 30, elemez: tartomany(0, 255), sugo: 'Rekurzív útvonalhoz: ez az útvonal ennyi „hatókörű” (alap: 30)',
      olvas: (e) => String(e.scope === undefined ? 30 : e.scope),
      ir: (e, v) => { e.scope = Number(v); },
    },
    {
      nev: 'target-scope', tipus: 'nev', alap: 10, elemez: tartomany(0, 255), sugo: 'A gateway legfeljebb ekkora scope-ú útvonalon át oldható fel (alap: 10)',
      olvas: (e) => String(e.celScope === undefined ? 10 : e.celScope),
      ir: (e, v) => { e.celScope = Number(v); },
    },
    KOMMENT,
    LETILTVA,
  ],
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => !!e.letiltva, csakHaVan: true, csoport: 0 },
    { betu: 'D', nev: 'DYNAMIC', fn: (e) => !!e._dinamikus, csoport: 0 },
    { betu: 'A', nev: 'ACTIVE', fn: (e, r) => aktivE(e, r), csoport: 1 },
    { betu: 'c', nev: 'CONNECT', fn: (e) => fajtaja(e) === 'c', csoport: 2 },
    { betu: 's', nev: 'STATIC', fn: (e) => fajtaja(e) === 's', csoport: 2 },
    { betu: 'b', nev: 'BGP', fn: (e) => fajtaja(e) === 'b', csoport: 2 },
    { betu: 'o', nev: 'OSPF', fn: (e) => fajtaja(e) === 'o', csoport: 2 },
    { betu: 'd', nev: 'DHCP', fn: (e) => fajtaja(e) === 'd', csoport: 2 },
    { betu: '+', nev: 'ECMP', fn: (e, r) => fajtaja(e) === 's' && aktivE(e, r) && (r.mtUtak || []).filter((x) => x.dst === e.dst && aktivE(x, r)).length > 1, csakHaVan: true, csoport: 3 },
  ],
  oszlopok: [
    { cim: 'DST-ADDRESS', ertek: (e) => e.dst },
    { cim: 'GATEWAY', ertek: (e) => gwOlvas(e) },
    { cim: 'ROUTING-TABLE', ertek: () => 'main' },
    { cim: 'DISTANCE', ertek: (e) => String(e.tav === undefined ? 1 : e.tav), jobbra: true },
  ],
  hozzaad(sw, ertekek) {
    const u = { dst: '', gateway: '', komment: '', letiltva: false };
    sw.mtUtak.push(u);
    return { elem: u };
  },
  torol(sw, e) {
    sw.mtUtak = sw.mtUtak.filter((x) => x !== e);
  },
  utana(sw) {
    if (sw.tipus === 'router') routerValtozott(sw);
    mtUtSzinkron(sw);
    if (sw.halozat) sw.halozat.esemeny({ tipus: 'allapot' });
  },
  reszletek(r, e) {
    if (fajtaja(e) === 'c') {
      return [['dst-address', e.dst], ['routing-table', 'main'], ['gateway', e.gw], ['immediate-gw', e.gw], ['distance', '0'],
        ['scope', '10'], ['target-scope', '5'], ['local-address', `${e.helyi}%${e.port}`]];
    }
    const gw = gwOlvas(e);
    const sor = [['dst-address', e.dst], ['routing-table', 'main'], ['gateway', gw], ['immediate-gw', e.port ? `${gw}%${e.port}` : gw],
      ['distance', String(e.tav === undefined ? 1 : e.tav)], ['scope', String(e.scope === undefined ? 30 : e.scope)], ['target-scope', String(e.celScope === undefined ? 10 : e.celScope)]];
    if (e.figyeles) sor.push(['check-gateway', e.figyeles]);
    if (fajtaja(e) === 'o') return [['dst-address', e.dst], ['routing-table', 'main'], ['gateway', e.gw], ['immediate-gw', `${e.gw}%${e.port}`], ['distance', '110'], ['scope', '20'], ['target-scope', '10']];
    if (fajtaja(e) === 'b') sor.push(['belongs-to', `"bgp-IP-${e.ut.cim}"`]);
    if (e.komment) sor.push(['comment', e.komment]);
    return sor;
  },
};

/** A /routing route: ugyanazok a sorok, csak olvasható, a protokollok adataival. */
const routeCsakOlvas = {
  lista: true,
  csakOlvas: true,
  nevMezo: null,
  szekcio: null,
  dinamikusSzamNelkul: true,
  elemek: (r) => [...utvonalSorok(r), ...((r.mtUtak || []).filter((u) => !u.letiltva).map((u) => ({
    dst: u.dst, gw: u.gateway, tav: 1, aktiv: statikusAktiv(r, u), fajta: 's', _dinamikus: false,
  })))],
  tulajdonsagok: [
    { nev: 'dst-address', tipus: 'nev', olvas: (e) => e.dst, csakOlvas: true, sugo: 'A célhálózat' },
    { nev: 'gateway', tipus: 'nev', olvas: (e) => e.gw, csakOlvas: true, sugo: 'Merre: a következő ugrás címe vagy az interfész' },
    { nev: 'distance', tipus: 'nev', olvas: (e) => String(e.tav), csakOlvas: true, sugo: 'Adminisztratív távolság (kisebb = megbízhatóbb forrás)' },
  ],
  zaszlok: [],
  oszlopok: [],
  reszletek: () => [],
};

// ---------------------------------------------------------------------------
// /routing route – minden útvonal, a protokollok adataival (csak olvasható)
// ---------------------------------------------------------------------------

const routingRouteLista = {
  ...routeCsakOlvas,
  oszlopok: [
    { cim: 'DST-ADDRESS', ertek: (e) => e.dst },
    { cim: 'GATEWAY', ertek: (e) => e.gw },
    { cim: 'AFI', ertek: () => 'ip4' },
    { cim: 'DISTANCE', ertek: (e) => String(e.tav), jobbra: true },
    { cim: 'SCOPE', ertek: (e) => (e.fajta === 'c' ? '10' : '40'), jobbra: true },
    { cim: 'TARGET-SCOPE', ertek: (e) => (e.fajta === 'c' ? '5' : '10'), jobbra: true },
    { cim: 'IMMEDIATE-GW', ertek: (e) => (e.fajta === 'c' ? e.gw : e.port ? `${e.gw}%${e.port}` : '') },
  ],
  zaszlok: [
    { betu: 'A', nev: 'ACTIVE', fn: (e) => e.aktiv, csoport: 0 },
    { betu: 'c', nev: 'CONNECT', fn: (e) => e.fajta === 'c', csoport: 1 },
    { betu: 's', nev: 'STATIC', fn: (e) => e.fajta === 's', csoport: 1 },
    { betu: 'b', nev: 'BGP', fn: (e) => e.fajta === 'b', csoport: 1 },
  ],
  reszletek(r, e) {
    const sor = [['afi', 'ip4'], ['contribution', e.aktiv ? 'active' : 'candidate'], ['dst-address', e.dst], ['routing-table', 'main'],
      ['gateway', e.gw], ['immediate-gw', e.fajta === 'c' ? e.gw : e.port ? `${e.gw}%${e.port}` : ''], ['distance', String(e.tav)],
      ['scope', e.fajta === 'c' ? '10' : '40'], ['target-scope', e.fajta === 'c' ? '5' : '10']];
    if (e.fajta === 'b') {
      const u = e.ut;
      sor.push(['belongs-to', `"bgp-IP-${u.cim}"`], ['\n'],
        ['bgp.peer-cache-id', `*${(ipSzam(u.cim) % 0xffff).toString(16).toUpperCase()}`], ['.as-path', `"${u.asPath.join(',')}"`],
        ['.origin', u.origin === 'i' ? 'igp' : u.origin === 'e' ? 'egp' : 'incomplete']);
      if (u.localPref !== undefined) sor.push(['.local-pref', String(u.localPref)]);
      if (u.med !== undefined) sor.push(['.med', String(u.med)]);
    }
    return sor;
  },
  reszletesFejlec: 'Flags: X - disabled, F - filtered, U - unreachable, A - active; c - connect, s - static, b - bgp; H - hw-offloaded; + - ecmp',
};

// ---------------------------------------------------------------------------
// /ip firewall address-list
// ---------------------------------------------------------------------------

const addressList = {
  lista: true,
  nevMezo: null,
  szekcio: '/ip firewall address-list',
  elemek: (r) => r.cimListak,
  tulajdonsagok: [
    { nev: 'list', tipus: 'nev', mezo: 'lista', kotelezo: true, sugo: 'A lista neve (ugyanazzal a névvel több cím is lehet egy listában)' },
    {
      nev: 'address', tipus: 'cim', kotelezo: true, sugo: 'A cím vagy hálózat, pl. 192.168.1.0/24 (a hálózat címét tárolja)',
      olvas: (e) => cimIr(e.cim, e.hossz),
      // A RouterOS a hálózat címét tárolja: 192.168.30.0/16 → 192.168.0.0/16.
      ir: (e, v) => { e.cim = ipSzoveg(halozatSzam(ipSzam(v.cim), v.hossz)); e.hossz = v.hossz; },
    },
    KOMMENT,
    LETILTVA,
  ],
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => e.letiltva, csakHaVan: true },
    { betu: 'D', nev: 'DYNAMIC', fn: () => false },
  ],
  oszlopok: [
    { cim: 'LIST', ertek: (e) => e.lista },
    { cim: 'ADDRESS', ertek: (e) => cimIr(e.cim, e.hossz) },
    { cim: 'CREATION-TIME', ertek: (e) => rosDatum(e.ido) },
  ],
  hozzaad(r, ertekek) {
    const c = { lista: ertekek.list, cim: '0.0.0.0', hossz: 32, komment: '', letiltva: false, ido: most(r) };
    if (r.cimListak.some((x) => x.lista === ertekek.list && x.cim === ipSzoveg(halozatSzam(ipSzam(ertekek.address.cim), ertekek.address.hossz)) && x.hossz === ertekek.address.hossz)) {
      return 'failure: already have such entry';
    }
    r.cimListak.push(c);
    return { elem: c };
  },
  torol(r, e) {
    r.cimListak = r.cimListak.filter((x) => x !== e);
  },
  utana: routerValtozott,
};

// ---------------------------------------------------------------------------
// /routing bgp instance
// ---------------------------------------------------------------------------

const SZEREPEK = ['ebgp', 'ebgp-customer', 'ebgp-peer', 'ebgp-provider', 'ebgp-rs', 'ebgp-rs-client', 'ibgp', 'ibgp-rr', 'ibgp-rr-client'];

const bgpInstance = {
  lista: true,
  nevMezo: 'name',
  szekcio: '/routing bgp instance',
  reszletesKiiras: true,
  elemek: (r) => r.bgpPeldanyok,
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', mezo: 'nev', kotelezo: true, sugo: 'A példány neve (a kapcsolatok erre hivatkoznak)' },
    { nev: 'as', tipus: 'as', mezo: 'as', sugo: 'A saját autonóm rendszer (AS) száma' },
    { nev: 'router-id', tipus: 'ipv4', mezo: 'routerId', alap: '', sugo: 'A router azonosítója (router ID), IP-cím alakban' },
    KOMMENT,
    LETILTVA,
  ],
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => e.letiltva, csakHaVan: true },
    { betu: 'I', nev: 'INACTIVE', fn: (e) => !e.as, csakHaVan: true },
  ],
  hozzaad(r, ertekek) {
    if (r.bgpPeldanyok.some((x) => x.nev === ertekek.name)) return 'failure: entry already exists';
    const p = { nev: ertekek.name, as: null, routerId: '', komment: '', letiltva: false };
    r.bgpPeldanyok.push(p);
    return { elem: p };
  },
  modosit(r, e, ertekek) {
    if (ertekek.name !== undefined && ertekek.name !== e.nev && r.bgpPeldanyok.some((x) => x.nev === ertekek.name)) return 'failure: entry already exists';
    return null;
  },
  torol(r, e) {
    r.bgpPeldanyok = r.bgpPeldanyok.filter((x) => x !== e);
  },
  utana: routerValtozott,
  reszletek(r, e) {
    const sor = [['name', `"${e.nev}"`]];
    if (e.as) sor.push(['as', String(e.as)]);
    if (e.routerId) sor.push(['router-id', e.routerId]);
    return sor;
  },
};

// ---------------------------------------------------------------------------
// /routing bgp connection
// ---------------------------------------------------------------------------

const bgpConnection = {
  lista: true,
  nevMezo: 'name',
  szekcio: '/routing bgp connection',
  reszletesKiiras: true,
  elemek: (r) => r.bgpKapcsolatok,
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', mezo: 'nev', kotelezo: true, sugo: 'A kapcsolat neve (pl. toR2)' },
    { nev: 'instance', tipus: 'peldany', mezo: 'peldany', kotelezo: true, sugo: 'Melyik BGP-példányhoz tartozik (abból jön a saját AS és a router ID)' },
    { nev: 'as', tipus: 'as', mezo: 'as', sugo: 'A saját AS – ha meg van adva, felülírja a példányét' },
    { nev: 'remote.address', tipus: 'ipv4', mezo: 'remoteCim', sugo: 'A szomszéd IP-címe' },
    { nev: 'remote.as', tipus: 'as', mezo: 'remoteAs', sugo: 'A szomszéd AS-száma (ha nincs megadva, az OPEN üzenetből tanulja)' },
    { nev: 'local.role', tipus: 'enum', ertekek: SZEREPEK, mezo: 'szerep', kotelezo: true, sugo: 'A kapcsolat fajtája: ebgp (másik AS) vagy ibgp (azonos AS) …',
      ertekSugo: {
        ebgp: 'külső BGP: a szomszéd másik AS-ben van',
        'ebgp-customer': 'külső BGP, mi vagyunk az ügyfél (a szomszéd a szolgáltatónk)',
        'ebgp-peer': 'külső BGP, egyenrangú partner (peering)',
        'ebgp-provider': 'külső BGP, mi vagyunk a szolgáltató (a szomszéd az ügyfelünk)',
        'ebgp-rs': 'külső BGP, mi vagyunk az útvonalszerver (route server)',
        'ebgp-rs-client': 'külső BGP, a szomszéd egy útvonalszerver, mi az ügyfele',
        ibgp: 'belső BGP: a szomszéd ugyanabban az AS-ben van',
        'ibgp-rr': 'belső BGP, mi vagyunk az útvonal-tükröző (route reflector)',
        'ibgp-rr-client': 'belső BGP, a szomszéd útvonal-tükröző, mi az ügyfele',
      } },
    { nev: 'local.address', tipus: 'ipv4', mezo: 'helyiCim', alap: '', sugo: 'A kapcsolat saját címe (iBGP-nél jellemzően a loopback címe)' },
    { nev: 'nexthop-choice', tipus: 'enum', ertekek: ['default', 'force-self', 'propagate'], mezo: 'nexthopChoice', alap: 'default', sugo: 'Melyik NEXT_HOP-ot hirdesse a szomszédnak',
      ertekSugo: { default: 'a szokásos viselkedés', 'force-self': 'mindig a saját címünket (next-hop-self)', propagate: 'a kapott NEXT_HOP marad' } },
    { nev: 'input.filter', tipus: 'nev', mezo: 'beSzuro', alap: '', sugo: 'Bejövő szűrő: a /routing filter rule egyik lánca' },
    { nev: 'output.filter-chain', tipus: 'nev', mezo: 'kiSzuro', alap: '', sugo: 'Kimenő szűrő: a /routing filter rule egyik lánca' },
    { nev: 'output.network', tipus: 'nev', mezo: 'halozatLista', alap: '', sugo: 'Melyik címlista (/ip firewall address-list) hálózatait hirdesse' },
    KOMMENT,
    LETILTVA,
  ],
  zaszlok: [
    { betu: 'D', nev: 'DYNAMIC', fn: () => false },
    { betu: 'X', nev: 'DISABLED', fn: (e) => e.letiltva },
    { betu: 'I', nev: 'INACTIVE', fn: (e, r) => !r.bgpPeldanyok.some((p) => p.nev === e.peldany && !p.letiltva) },
  ],
  hozzaad(r, ertekek) {
    if (r.bgpKapcsolatok.some((x) => x.nev === ertekek.name)) return 'failure: entry already exists';
    const k = { nev: ertekek.name, peldany: '', as: null, remoteCim: '', remoteAs: null, szerep: 'ebgp', halozatLista: '', helyiCim: '', nexthopChoice: 'default', beSzuro: '', kiSzuro: '', komment: '', letiltva: false };
    r.bgpKapcsolatok.push(k);
    return { elem: k };
  },
  modosit(r, e, ertekek) {
    if (ertekek.name !== undefined && ertekek.name !== e.nev && r.bgpKapcsolatok.some((x) => x.nev === ertekek.name)) return 'failure: entry already exists';
    return null;
  },
  torol(r, e) {
    r.bgpKapcsolatok = r.bgpKapcsolatok.filter((x) => x !== e);
  },
  utana: routerValtozott,
  reszletek(r, e) {
    const sor = [['name', `"${e.nev}"`], ['instance', e.peldany]];
    if (e.remoteCim || e.remoteAs) {
      sor.push(['\n']);
      if (e.remoteCim) sor.push(['remote.address', e.remoteCim]);
      if (e.remoteAs) sor.push([e.remoteCim ? '.as' : 'remote.as', String(e.remoteAs)]);
    }
    sor.push(['\n'], ['local.role', e.szerep]);
    if (e.helyiCim) sor.push(['.address', e.helyiCim]);
    if (e.nexthopChoice && e.nexthopChoice !== 'default') sor.push(['\n'], ['nexthop-choice', e.nexthopChoice]);
    if (e.beSzuro) sor.push(['\n'], ['input.filter', e.beSzuro]);
    if (e.kiSzuro) sor.push(['\n'], ['output.filter-chain', e.kiSzuro]);
    if (e.halozatLista) sor.push(...(e.kiSzuro ? [['.network', e.halozatLista]] : [['\n'], ['output.network', e.halozatLista]]));
    if (e.as) sor.push(['\n'], ['as', String(e.as)]);
    return sor;
  },
};

// ---------------------------------------------------------------------------
// /routing filter rule – útvonalszűrők (a BGP input.filter és output.filter-chain hivatkozik a láncra)
// ---------------------------------------------------------------------------

const SZABALY_HIBA = 'failure: [Szimulátor] a szabályt nem értem. Feltétel: dst, dst-len, bgp-as-path, bgp-path-len; művelet: set bgp-local-pref | bgp-med | bgp-out-med | bgp-path-prepend, accept, reject';

const routingFilter = {
  lista: true,
  nevMezo: null,
  szekcio: '/routing filter rule',
  reszletesKiiras: true,
  elemek: (r) => r.mtRoutingSzurok,
  tulajdonsagok: [
    { nev: 'chain', tipus: 'nev', mezo: 'lanc', kotelezo: true, sugo: 'A lánc neve (a BGP-kapcsolat input.filter / output.filter-chain beállítása hivatkozik rá)' },
    { nev: 'rule', tipus: 'szoveg', mezo: 'szabaly', kotelezo: true, sugo: 'A szabály, idézőjelben, pl. "set bgp-local-pref 200; accept"' },
    KOMMENT,
    LETILTVA,
  ],
  zaszlok: [{ betu: 'X', nev: 'DISABLED', fn: (e) => e.letiltva, csakHaVan: true }],
  hozzaad(r, ertekek) {
    if (!mtSzabalyElemez(ertekek.rule)) return SZABALY_HIBA;
    const s = { lanc: ertekek.chain, szabaly: '', komment: '', letiltva: false };
    r.mtRoutingSzurok.push(s);
    return { elem: s };
  },
  modosit(r, e, ertekek) {
    return ertekek.rule !== undefined && !mtSzabalyElemez(ertekek.rule) ? SZABALY_HIBA : null;
  },
  torol(r, e) {
    r.mtRoutingSzurok = r.mtRoutingSzurok.filter((x) => x !== e);
  },
  utana: routerValtozott,
  reszletek: (r, e) => [['chain', e.lanc], ['rule', `"${e.szabaly}"`]],
};

// ---------------------------------------------------------------------------
// /routing bgp session – az élő kapcsolatok (csak olvasható)
// ---------------------------------------------------------------------------

/** Egy kitalált, de állandó bájtszám a kapcsolat üzeneteiből. */
function bajtok(db) {
  return 19 * db + 40;
}

const bgpSession = {
  lista: true,
  csakOlvas: true,
  nevMezo: 'name',
  szekcio: null,
  reszletesKiiras: true,
  elemek: (r) => {
    const cfg = bgpKonfig(r);
    if (!cfg) return [];
    const k = r.bgpKapcsolatok;
    return bgpSzomszedok(r).filter((n) => !n.leallitva && n.allapot !== 'Idle').map((n) => ({ ...n, peldany: (k.find((x) => x.nev === n.kulcs) || {}).peldany || '' }));
  },
  tulajdonsagok: [{ nev: 'name', tipus: 'nev', olvas: (e) => e.nev, csakOlvas: true, sugo: 'A kapcsolat neve' }],
  zaszlok: [{ betu: 'E', nev: 'ESTABLISHED', fn: (e) => e.allapot === 'Established' }],
  reszletek(r, n) {
    const k = r.bgpKapcsolatok.find((x) => x.nev === n.kulcs) || {};
    const fent = n.allapot === 'Established';
    const sor = [['name', `"${n.nev}"`], ['instance', n.peldany], ['\n'], ['remote.address', n.cim]];
    if (fent || n.remoteAs) sor.push(['.as', String(n.tanultAs || n.remoteAs)]);
    if (fent) {
      sor.push(['.id', n.remoteRid], ['.capabilities', 'mp,rr,gr,as4'], ['.afi', 'ip'], ['.messages', String(n.kapottDb)],
        ['.bytes', String(bajtok(n.kapottDb))], ['.eor', '""']);
    }
    sor.push(['\n'], ['local.role', k.szerep || n.fajta], ['.address', n.helyiCim || '::'], ['.as', String(n.helyiAs)], ['.id', n.routerId || '']);
    if (fent) sor.push(['.capabilities', 'mp,rr,gr,as4'], ['.messages', String(n.kuldott)], ['.bytes', String(bajtok(n.kuldott))]);
    if (fent) {
      sor.push(['\n'], ['output.procid', '20']);
      if (k.halozatLista) sor.push(['.network', k.halozatLista]);
      sor.push(['\n'], ['input.procid', '20'], [n.fajta, null]);
      sor.push(['\n'], ['hold-time', '3m'], ['keepalive-time', '1m'], ['uptime', rosIdo(n.ido - n.fel)],
        ['last-started', rosDatum(n.fel)], ['prefix-count', String(n.elotag)]);
    }
    return sor;
  },
};

// ---------------------------------------------------------------------------
// /routing bgp advertisements – amit a router hirdet (csak olvasható)
// ---------------------------------------------------------------------------

const bgpAdvertisements = {
  lista: true,
  csakOlvas: true,
  nevMezo: null,
  szekcio: null,
  reszletesKiiras: true,
  elemek: (r) => {
    const ki = [];
    for (const n of bgpSzomszedok(r)) {
      if (n.allapot !== 'Established') continue;
      for (const h of bgpHirdetett(r, n.kulcs)) ki.push({ peer: n.nev, ...h });
    }
    return ki;
  },
  tulajdonsagok: [],
  zaszlok: [],
  reszletek: (r, e) => [['peer', e.peer], ['dst', `${ipSzoveg(e.halozat)}/${e.hossz}`], ['afi', 'ip'], ['\n'],
    ['nexthop', e.kovetkezo], ['origin', e.origin === 'i' ? '0' : e.origin === 'e' ? '1' : '2'], ['as-path', `sequence ${e.asPath.join(' ')}`]],
};

// ---------------------------------------------------------------------------
// A menüfa
// ---------------------------------------------------------------------------

/** arp-timeout értéke: auto | 30s | 5m | 1h → másodperc (null = auto). */
function arpIdoElemez(v, sw, t) {
  if (v === 'auto') return { ok: true, ertek: null };
  const m = /^(\d+)(s|m|h)?$/.exec(v);
  if (!m) return { ok: false, hiba: `invalid value for argument ${t.nev}` };
  return { ok: true, ertek: Number(m[1]) * ({ s: 1, m: 60, h: 3600 }[m[2] || 's']) };
}

function arpIdoSzoveg(mp) {
  if (mp === null || mp === undefined) return 'auto';
  if (mp % 3600 === 0) return `${mp / 3600}h`;
  if (mp % 60 === 0) return `${mp / 60}m`;
  return `${mp}s`;
}

const routerInterface = {
  ...interfaceLista,
  tulajdonsagok: [
    ...interfaceLista.tulajdonsagok,
    {
      nev: 'arp', tipus: 'enum', ertekek: ['enabled', 'disabled', 'proxy-arp', 'reply-only'], alap: 'enabled',
      ertekSugo: {
        enabled: 'Normál ARP (gyári)', disabled: 'Nincs ARP az interfészen (csak statikus /ip arp sorok)',
        'proxy-arp': 'A router a saját MAC-jével felel a más hálózatba tartozó címek kérdéseire', 'reply-only': 'Felel a kérdésekre, de maga nem kérdez és nem tanul',
      },
      sugo: 'Az ARP működése az interfészen (proxy-arp: más hálózat címeire is válaszol)',
      olvas: (e) => e.elem.arp || 'enabled',
      ir: (e, v, sw) => {
        e.elem.arp = v === 'enabled' ? undefined : v;
        // reply-only: a korábban tanult (dinamikus) sorok törlődnek az interfészről.
        if (v === 'reply-only') for (const [ip, b] of Object.entries(sw.arpTabla)) if (b.port === e.nev && !b.statikus) delete sw.arpTabla[ip];
      },
    },
    {
      nev: 'arp-timeout', tipus: 'szoveg', alap: 'auto', elemez: arpIdoElemez, sugo: 'Meddig marad meg egy tanult ARP-sor (auto = a gyári; pl. 30s, 5m)',
      olvas: (e) => arpIdoSzoveg(e.elem.arpIdo),
      ir: (e, v) => { e.elem.arpIdo = v; },
    },
  ],
  zaszlok: interfaceLista.zaszlok.filter((z) => z.betu !== 'S'),
  utana: routerValtozott,
};

/** /interface ethernet: csak a fizikai portok (ugyanazokkal a tulajdonságokkal, köztük az arp és arp-timeout). */
const routerEthernet = {
  ...routerInterface,
  elemek: (sw) => routerInterface.elemek(sw).filter((e) => e.fajta === 'ether'),
};

/** /interface vlan a routeren (router-on-a-stick): VLAN-interfész egy fizikai porton. */
const routerVlan = {
  ...vlanLista,
  tulajdonsagok: vlanLista.tulajdonsagok.map((t) => (t.nev === 'interface'
    ? { ...t, fajtak: ['ether', 'bond'], sugo: 'Melyik fizikai porton legyen ez a VLAN (a switch felé néző trunk-porton)' } : t)),
  utana: routerValtozott,
};

export const ROUTER_MENUFA = {
  nev: '',
  sugo: 'A főmenü',
  almenuk: [
    {
      nev: 'interface',
      sugo: 'Interfészek: a router portjai',
      adat: routerInterface,
      almenuk: [
        { nev: 'ethernet', sugo: 'Ethernet-portok: ARP-beállítások (arp, arp-timeout) és más portadatok', adat: routerEthernet, almenuk: [] },
        {
          nev: 'list',
          sugo: 'Interfészlisták (pl. WAN, LAN – a tűzfal szabályai hivatkozhatnak rájuk)',
          adat: ifListaMenu,
          almenuk: [{ nev: 'member', sugo: 'A listák tagjai: melyik interfész melyik listában', adat: ifListaTagMenu, almenuk: [] }],
        },
        { nev: 'vlan', sugo: 'VLAN-interfészek: egy porton VLAN-onként egy (router-on-a-stick)', adat: routerVlan, almenuk: [] },
        { nev: 'vrrp', sugo: 'VRRP-interfészek: a közös virtuális router (átjáró) egy tagja', adat: vrrpLista, almenuk: [] },
      ],
    },
    {
      nev: 'ipv6',
      sugo: 'IPv6-beállítások',
      almenuk: [
        { nev: 'address', sugo: 'A router IPv6-címei (interfészenként)', adat: ipv6AddressLista, almenuk: [] },
        { nev: 'route', sugo: 'Statikus IPv6-útvonalak', adat: ipv6RouteLista, almenuk: [] },
      ],
    },
    {
      nev: 'ip',
      sugo: 'IP-beállítások',
      almenuk: [
        { nev: 'address', sugo: 'A router IP-címei (interfészenként)', adat: routerIpAddress, almenuk: [] },
        {
          nev: 'firewall',
          sugo: 'Tűzfal: szűrőszabályok, címlisták, kapcsolatkövetés',
          almenuk: [
            { nev: 'address-list', sugo: 'Címlisták: elnevezett cím- és hálózatlisták (szabályokhoz, BGP-hirdetéshez)', adat: addressList, almenuk: [] },
            { nev: 'connection', sugo: 'A kapcsolatkövetés táblája: a router által ismert kapcsolatok (print, remove)', adat: connectionLista, almenuk: [] },
            { nev: 'filter', sugo: 'Szűrőszabályok: input, forward, output és saját láncok', adat: filterLista, almenuk: [] },
            { nev: 'nat', sugo: 'Címfordítás (NAT): srcnat (masquerade, src-nat) és dstnat (port-továbbítás)', adat: natLista, almenuk: [] },
          ],
        },
        { nev: 'arp', sugo: 'Az ARP-tábla: IP-cím → MAC-cím (statikus sort is felvehetsz)', adat: arpLista, almenuk: [] },
        { nev: 'route', sugo: 'A routing tábla: melyik hálózat merre érhető el', adat: ipRouteLista, almenuk: [] },
        { nev: 'pool', sugo: 'Címtartományok (pool) a DHCP-szervernek', adat: poolLista, almenuk: [] },
        {
          nev: 'dhcp-server', sugo: 'DHCP-szerver', adat: dhcpServerLista,
          almenuk: [
            { nev: 'network', sugo: 'Hálózatonkénti beállítások: átjáró, DNS', adat: dhcpNetworkLista, almenuk: [] },
            { nev: 'lease', sugo: 'Bérletek és foglalások', adat: dhcpLeaseLista, almenuk: [] },
          ],
        },
        { nev: 'dhcp-relay', sugo: 'DHCP-relay: a kérések továbbítása egy távoli szerverhez', adat: dhcpRelayLista, almenuk: [] },
        { nev: 'dhcp-client', sugo: 'A router maga is kérhet címet DHCP-vel', adat: dhcpClientLista, almenuk: [] },
        { nev: 'service', sugo: 'A router saját szolgáltatásai (telnet, ssh, winbox …): tiltás, címkorlátozás', adat: serviceLista, almenuk: [] },
        { nev: 'ssh', sugo: 'Az SSH-szerver beállításai', adat: sshMenu, almenuk: [] },
        {
          nev: 'traffic-flow', sugo: 'Folyamstatisztika (NetFlow-export)', adat: trafficFlowBeall,
          almenuk: [{ nev: 'target', sugo: 'A gyűjtők (collector) címei', adat: trafficFlowCelLista, almenuk: [] }],
        },
      ],
    },
    { nev: 'tool', sugo: 'Eszközök: traceroute', almenuk: [] },
    { nev: 'log', sugo: 'A napló (pl. a tűzfal log=yes szabályainak bejegyzései)', adat: logMenu, almenuk: [] },
    {
      nev: 'routing',
      sugo: 'Forgalomirányító protokollok',
      almenuk: [
        {
          nev: 'bgp',
          sugo: 'BGP (Border Gateway Protocol): útválasztás autonóm rendszerek között',
          almenuk: [
            { nev: 'advertisements', sugo: 'Amit a router a szomszédainak hirdet (csak olvasható)', adat: bgpAdvertisements, almenuk: [] },
            { nev: 'connection', sugo: 'A BGP-kapcsolatok (szomszédok) beállítása', adat: bgpConnection, almenuk: [] },
            { nev: 'instance', sugo: 'A BGP-példány: a saját AS-szám és a router ID', adat: bgpInstance, almenuk: [] },
            { nev: 'session', sugo: 'Az élő BGP-kapcsolatok állapota (csak olvasható)', adat: bgpSession, almenuk: [] },
          ],
        },
        {
          nev: 'filter',
          sugo: 'Útvonalszűrők',
          almenuk: [{ nev: 'rule', sugo: 'Szűrőszabályok láncokban (pl. a LOCAL_PREF beállítása)', adat: routingFilter, almenuk: [] }],
        },
        {
          nev: 'ospf',
          sugo: 'OSPF (link-state útválasztás, területekkel)',
          almenuk: [
            { nev: 'area', sugo: 'Területek (backbone, stub, nssa)', adat: ospfArea, almenuk: [{ nev: 'range', sugo: 'Összevonás az ABR-en', adat: ospfRange, almenuk: [] }] },
            { nev: 'instance', sugo: 'OSPF-példány: verzió, router ID, redistribute', adat: ospfInstance, almenuk: [] },
            { nev: 'interface-template', sugo: 'Melyik interfész melyik területben van', adat: ospfSablon, almenuk: [] },
            { nev: 'lsa', sugo: 'A link-state adatbázis (csak olvasható)', adat: ospfLsa, almenuk: [] },
            { nev: 'neighbor', sugo: 'A szomszédok (csak olvasható)', adat: ospfSzomszed, almenuk: [] },
          ],
        },
        { nev: 'route', sugo: 'Minden útvonal a protokollok adataival (pl. a BGP AS-PATH-ja)', adat: routingRouteLista, almenuk: [] },
      ],
    },
    {
      nev: 'system',
      sugo: 'Rendszerbeállítások',
      sajat: systemParancsok,
      almenuk: [
        { nev: 'identity', sugo: 'Az eszköz neve (identity)', adat: identityBeall, almenuk: [] },
        { nev: 'note', sugo: 'A belépéskor megjelenő üzenet', adat: noteMenu, almenuk: [] },
        { nev: 'backup', sugo: 'Biztonsági mentés', sajat: backupParancsok, almenuk: [] },
        { nev: 'clock', sugo: 'Az óra és az időzóna', adat: clockBeall, almenuk: [] },
        {
          nev: 'logging', sugo: 'Naplózás: melyik téma hova kerüljön', adat: logSzabalyLista,
          almenuk: [{ nev: 'action', sugo: 'A naplózás célpontjai (pl. távoli naplószerver)', adat: logAkcioLista, almenuk: [] }],
        },
        {
          nev: 'ntp', sugo: 'NTP: pontos idő',
          almenuk: [
            { nev: 'client', sugo: 'Igazodás időszerverhez', adat: ntpKliensBeall, almenuk: [{ nev: 'servers', sugo: 'Az időszerverek', adat: ntpSzerverLista, almenuk: [] }] },
            { nev: 'key', sugo: 'Hitelesítő kulcsok', adat: ntpKulcsLista, almenuk: [] },
            { nev: 'server', sugo: 'A router mint időszerver', adat: ntpSzerverBeall, almenuk: [] },
          ],
        },
      ],
    },
    {
      nev: 'snmp', sugo: 'SNMP: a router lekérdezhetősége és a trapek', adat: snmpBeall,
      almenuk: [{ nev: 'community', sugo: 'Community-k (v1/v2c) és v3 felhasználók', adat: snmpKozossegLista, almenuk: [] }],
    },
    { nev: 'user', sugo: 'A router felhasználói', adat: userMenu, almenuk: [] },
    { nev: 'file', sugo: 'A router fájljai (mentések, exportok)', adat: fileMenu, almenuk: [] },
  ],
};

szulokBeallit(ROUTER_MENUFA);

/** Az export szekcióinak sorrendje a routeren. */
export const ROUTER_EXPORT_SORREND = [
  ['interface', 'ethernet'],
  ['interface', 'vlan'],
  ['interface', 'vrrp'],
  ['interface', 'list'],
  ['routing', 'bgp', 'instance'],
  ['routing', 'ospf', 'instance'],
  ['routing', 'ospf', 'area'],
  ['routing', 'ospf', 'area', 'range'],
  ['routing', 'ospf', 'interface-template'],
  ['interface', 'list', 'member'],
  ['ip', 'pool'],
  ['ip', 'address'],
  ['ip', 'dhcp-client'],
  ['ip', 'dhcp-relay'],
  ['ip', 'dhcp-server'],
  ['ip', 'dhcp-server', 'lease'],
  ['ip', 'dhcp-server', 'network'],
  ['ip', 'arp'],
  ['ipv6', 'address'],
  ['ip', 'firewall', 'address-list'],
  ['ip', 'firewall', 'filter'],
  ['ip', 'firewall', 'nat'],
  ['ip', 'route'],
  ['ipv6', 'route'],
  ['ip', 'service'],
  ['ip', 'ssh'],
  ['ip', 'traffic-flow'],
  ['ip', 'traffic-flow', 'target'],
  ['routing', 'bgp', 'connection'],
  ['routing', 'filter', 'rule'],
  ['system', 'identity'],
  ['system', 'note'],
  ['system', 'clock'],
  ['system', 'logging', 'action'],
  ['system', 'logging'],
  ['system', 'ntp', 'client'],
  ['system', 'ntp', 'client', 'servers'],
  ['system', 'ntp', 'key'],
  ['system', 'ntp', 'server'],
  ['snmp'],
  ['snmp', 'community'],
];

export { bgpAllapot };

// A routolni tudó MikroTik switchen (CRS) is van /ip route: statikus útvonalak, ugyanazzal a menüvel.
MENUFA.almenuk.find((a) => a.nev === 'ip').almenuk.push(
  { nev: 'route', sugo: 'A routing tábla: melyik hálózat merre érhető el (statikus útvonalak is)', adat: ipRouteLista, almenuk: [] },
);
szulokBeallit(MENUFA);
