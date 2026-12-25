/**
 * DHCP parancsok (Cisco IOS XE jellegű router):
 *   globális:   ip dhcp excluded-address A [B] · ip dhcp pool NÉV · [no] service dhcp
 *   pool mód:   network · default-router · dns-server · domain-name · lease · host · hardware-address · client-identifier
 *   interfész:  ip address dhcp · ip helper-address A
 *   exec:       show ip dhcp binding | pool | conflict | server statistics · clear ip dhcp binding · debug ip dhcp server …
 * A működés: mag/dhcp.js. A súgószövegek saját megfogalmazások.
 */

import { SZO } from './alap.js';
import { routerPort } from '../../../modell/router.js';
import { ipSzam, ipSzoveg, prefixHossz, halozatSzam } from '../../../mag/ip.js';
import { dhcpBeall, ujPool, ciscoKliensBe } from '../../../mag/dhcp.js';
import { showDhcpBinding, showDhcpPool, showDhcpStat, showDhcpUtkozes } from '../kimenetek/dhcp.js';

const EXEC = ['felhasznalo', 'priv'];
const W = (szo, sugo) => ({ szo, sugo });
const IP = W('ip', 'IPv4-beállítások');
const DHCP = W('dhcp', 'DHCP: automatikus címkiosztás');
const SHOW = W('show', 'Információk megjelenítése az eszközről');
const NEV = { param: 'szo', kulcs: 'nev', sugo: 'A pool neve' };
const A = (kulcs, sugo) => ({ param: 'ipv4', kulcs, sugo });

function frissit(ctx) {
  if (ctx.eszkoz.halozat) ctx.eszkoz.halozat.esemeny({ tipus: 'allapot' });
}

const k = (szavak, vegrehajt, modok = ['konfig']) => ({
  modok,
  szavak,
  vegrehajt(ctx, e) {
    vegrehajt(ctx, e);
    frissit(ctx);
  },
});

/** Az éppen szerkesztett pool. */
const pool = (ctx) => dhcpBeall(ctx.eszkoz).poolok[ctx.kontextus.pool];
const p = (szavak, fn) => k(szavak, (ctx, e) => { const x = pool(ctx); if (x) fn(x, e, ctx); }, ['konfig-dhcp']);

const ervenyesMaszk = (m) => /^1*0*$/.test((ipSzam(m) >>> 0).toString(2).padStart(32, '0'));

const EXCL = W('excluded-address', 'Ezeket a címeket a szerver nem osztja ki');
const POOL = W('pool', 'Címtartomány (pool) beállítása');

function kizar(ctx, { tol, ig }, ki) {
  const b = dhcpBeall(ctx.eszkoz);
  const uj = { tol, ig: ig || tol };
  if (ipSzam(uj.tol) > ipSzam(uj.ig)) return ctx.kiir('% Start address is higher than end address.');
  const i = b.kizart.findIndex((x) => x.tol === uj.tol && x.ig === uj.ig);
  if (ki && i >= 0) b.kizart.splice(i, 1);
  if (!ki && i < 0) b.kizart.push(uj);
  return undefined;
}

const RELAY = W('relay', 'DHCP-relay beállítások');
const INFO = W('information', 'Option 82');
const IFM = ['konfig-if', 'konfig-if-tartomany', 'konfig-if-l3'];
const ifk = (ctx, be) => { for (const n of ctx.kontextus.portok) { const x = routerPort(ctx.eszkoz, n); if (x) x.opt82Trust = be; } };

const globalis = [
  k([IP, DHCP, EXCL, A('tol', 'Az első kizárt cím')], (ctx, e) => kizar(ctx, e)),
  k([IP, DHCP, EXCL, A('tol', 'Az első kizárt cím'), A('ig', 'Az utolsó kizárt cím')], (ctx, e) => kizar(ctx, e)),
  k([SZO.no, IP, DHCP, EXCL, A('tol', 'Az első kizárt cím')], (ctx, e) => kizar(ctx, e, true)),
  k([SZO.no, IP, DHCP, EXCL, A('tol', 'Az első kizárt cím'), A('ig', 'Az utolsó kizárt cím')], (ctx, e) => kizar(ctx, e, true)),
  k([IP, DHCP, POOL, NEV], (ctx, { nev }) => {
    const b = dhcpBeall(ctx.eszkoz);
    if (!b.poolok[nev]) b.poolok[nev] = ujPool();
    ctx.modValt('konfig-dhcp', { pool: nev });
  }, ['konfig', 'konfig-dhcp']),
  k([SZO.no, IP, DHCP, POOL, NEV], (ctx, { nev }) => {
    delete dhcpBeall(ctx.eszkoz).poolok[nev];
    if (ctx.mod === 'konfig-dhcp') ctx.modValt('konfig');
  }),
  k([IP, DHCP, RELAY, INFO, W('trust-all', 'Option 82-es kérést giaddr nélkül is elfogad (minden interfészen)')], (ctx) => { ctx.eszkoz.opt82Trust = true; }),
  k([SZO.no, IP, DHCP, RELAY, INFO, W('trust-all', 'Option 82-es kérés elfogadása')], (ctx) => { ctx.eszkoz.opt82Trust = false; }),
  k([IP, DHCP, RELAY, INFO, W('trusted', 'Ezen az interfészen elfogadja')], (ctx) => ifk(ctx, true), IFM),
  k([SZO.no, IP, DHCP, RELAY, INFO, W('trusted', 'Ezen az interfészen elfogadja')], (ctx) => ifk(ctx, false), IFM),
  k([W('service', 'Szolgáltatások'), DHCP], (ctx) => { dhcpBeall(ctx.eszkoz).be = true; }),
  k([SZO.no, W('service', 'Szolgáltatások'), DHCP], (ctx) => { dhcpBeall(ctx.eszkoz).be = false; }),
];

const NETWORK = W('network', 'A kiosztás hálózata');
const DEFR = W('default-router', 'Alapértelmezett átjáró, amit a kliens kap');
const DNS = W('dns-server', 'DNS-szerver, amit a kliens kap');
const DOMAIN = W('domain-name', 'Tartománynév, amit a kliens kap');
const LEASE = W('lease', 'Bérleti idő: meddig érvényes a kiosztott cím');
const HOST = W('host', 'Fix (kézi) kiosztás: ez a cím');
const HWADDR = W('hardware-address', 'Fix kiosztás: a gép MAC-címe');
const CLIENTID = W('client-identifier', 'Fix kiosztás: a kliensazonosító (01 + MAC)');
const NAPOK = { param: 'szam', kulcs: 'nap', min: 0, max: 365, sugo: 'Napok száma' };
const ORAK = { param: 'szam', kulcs: 'ora', min: 0, max: 23, sugo: 'Órák száma' };
const PERCEK = { param: 'szam', kulcs: 'perc', min: 0, max: 59, sugo: 'Percek száma' };

const poolParancsok = [
  p([NETWORK, A('cim', 'Hálózatcím'), A('maszk', 'Alhálózati maszk')], (x, { cim, maszk }, ctx) => {
    if (!ervenyesMaszk(maszk)) return ctx.kiir('% Invalid network mask');
    x.halozat = ipSzoveg(halozatSzam(ipSzam(cim), prefixHossz(maszk)));
    x.maszk = maszk;
    x.host = null;
    return undefined;
  }),
  p([SZO.no, NETWORK], (x) => { x.halozat = ''; x.maszk = ''; }),
  p([DEFR, A('a', 'Átjáró címe')], (x, { a }) => { x.atjaro = [a]; }),
  p([DEFR, A('a', 'Átjáró címe'), A('b', 'Második átjáró')], (x, { a, b }) => { x.atjaro = [a, b]; }),
  p([SZO.no, DEFR], (x) => { x.atjaro = []; }),
  p([DNS, A('a', 'DNS-szerver címe')], (x, { a }) => { x.dns = [a]; }),
  p([DNS, A('a', 'DNS-szerver címe'), A('b', 'Második DNS-szerver')], (x, { a, b }) => { x.dns = [a, b]; }),
  p([SZO.no, DNS], (x) => { x.dns = []; }),
  p([DOMAIN, { param: 'szo', kulcs: 'd', sugo: 'pl. lab.example.com' }], (x, { d }) => { x.domain = d; }),
  p([SZO.no, DOMAIN], (x) => { x.domain = ''; }),
  p([LEASE, NAPOK], (x, { nap }) => { x.berlet = nap * 86400; }),
  p([LEASE, NAPOK, ORAK], (x, { nap, ora }) => { x.berlet = nap * 86400 + ora * 3600; }),
  p([LEASE, NAPOK, ORAK, PERCEK], (x, { nap, ora, perc }) => { x.berlet = nap * 86400 + ora * 3600 + perc * 60; }),
  p([LEASE, W('infinite', 'Sosem jár le')], (x) => { x.berlet = 'infinite'; }),
  p([SZO.no, LEASE], (x) => { x.berlet = null; }),
  p([HOST, A('cim', 'A gép fix címe'), A('maszk', 'Alhálózati maszk')], (x, { cim, maszk }, ctx) => {
    if (x.halozat) return ctx.kiir('% This command may not be used with network pools.');
    if (!ervenyesMaszk(maszk)) return ctx.kiir('% Invalid network mask');
    x.host = { ip: cim, maszk };
    return undefined;
  }),
  p([SZO.no, HOST], (x) => { x.host = null; }),
  p([HWADDR, { param: 'mac', kulcs: 'mac', sugo: 'A gép MAC-címe, pl. 0050.56a1.b2c5' }], (x, { mac }) => { x.hwAddr = mac; x.clientId = ''; }),
  p([HWADDR, { param: 'mac', kulcs: 'mac', sugo: 'A gép MAC-címe' }, W('ethernet', 'Ethernet (gyári érték)')], (x, { mac }) => { x.hwAddr = mac; x.clientId = ''; }),
  p([SZO.no, HWADDR], (x) => { x.hwAddr = ''; }),
  p([CLIENTID, { param: 'szo', kulcs: 'id', sugo: 'pl. 0100.5056.a1b2.c5' }], (x, { id }, ctx) => {
    const t = id.replace(/\./g, '').toLowerCase();
    if (!/^[0-9a-f]{14}$/.test(t)) return ctx.kiir('% Invalid client identifier (01 + a MAC-cím, pl. 0100.5056.a1b2.c5)');
    x.clientId = t;
    x.hwAddr = '';
    return undefined;
  }),
  p([SZO.no, CLIENTID], (x) => { x.clientId = ''; }),
];

// ---------- interfész ----------

const EGY_IF = ['konfig-if'];
const ADDRESS = W('address', 'IP-cím beállítása');
const HELPER = W('helper-address', 'DHCP-relay: a kliensek szórását ide továbbítja');
const portok = (ctx) => ctx.kontextus.portok.map((n) => routerPort(ctx.eszkoz, n)).filter(Boolean);
const CEL = A('a', 'A DHCP-szerver IP-címe');

const interfeszParancsok = [
  k([IP, ADDRESS, W('dhcp', 'A címet DHCP-szervertől kéri')], (ctx) => {
    for (const x of portok(ctx)) {
      if (x.al && x.vlan === null) {
        ctx.kiir('% Configure "encapsulation dot1Q" first.');
        continue;
      }
      for (const a of Object.keys(ctx.eszkoz.arpTabla)) if (ctx.eszkoz.arpTabla[a].port === x.nev) delete ctx.eszkoz.arpTabla[a];
      ciscoKliensBe(ctx.eszkoz, x);
    }
  }, EGY_IF),
  k([IP, HELPER, CEL], (ctx, { a }) => {
    for (const x of portok(ctx)) {
      x.helperek = x.helperek || [];
      if (!x.helperek.includes(a)) x.helperek.push(a);
    }
  }, ['konfig-if', 'konfig-if-tartomany']),
  k([SZO.no, IP, HELPER, CEL], (ctx, { a }) => {
    for (const x of portok(ctx)) x.helperek = (x.helperek || []).filter((y) => y !== a);
  }, ['konfig-if', 'konfig-if-tartomany']),
  k([SZO.no, IP, HELPER], (ctx) => {
    for (const x of portok(ctx)) x.helperek = [];
  }, ['konfig-if', 'konfig-if-tartomany']),
];

// ---------- exec ----------

const lista = (szavak, fn) => ({ modok: EXEC, szavak, lapozhato: true, vegrehajt: (ctx) => ctx.kiir(...fn(ctx.eszkoz)) });
const BINDING = W('binding', 'A kiosztott címek (ki melyiket kapta)');

const showParancsok = [
  lista([SHOW, IP, DHCP, BINDING], showDhcpBinding),
  lista([SHOW, IP, DHCP, W('pool', 'A poolok kihasználtsága')], showDhcpPool),
  lista([SHOW, IP, DHCP, W('conflict', 'Ütköző címek')], showDhcpUtkozes),
  lista([SHOW, IP, DHCP, W('server', 'A DHCP-szerver'), W('statistics', 'Üzenetszámlálók')], showDhcpStat),
  {
    modok: ['priv'],
    szavak: [W('clear', 'Táblák törlése'), IP, DHCP, BINDING, W('*', 'Az összes kiosztás törlése')],
    vegrehajt(ctx) {
      for (const [ip, x] of Object.entries(ctx.eszkoz.dhcpKotesek || {})) if (x.fajta !== 'Manual') delete ctx.eszkoz.dhcpKotesek[ip];
      frissit(ctx);
    },
  },
  {
    modok: ['priv'],
    szavak: [W('clear', 'Táblák törlése'), IP, DHCP, BINDING, A('cim', 'Ennek a címnek a törlése')],
    vegrehajt(ctx, { cim }) {
      if (ctx.eszkoz.dhcpKotesek) delete ctx.eszkoz.dhcpKotesek[cim];
      frissit(ctx);
    },
  },
];

const DEBUGOK = [
  ['dhcpCsomag', W('packet', 'A DHCP-üzenetek egyenként'), 'DHCP server packet debugging'],
  ['dhcpEsemeny', W('events', 'Események (pl. nincs kiosztható cím)'), 'DHCP server event debugging'],
];
const debugParancsok = DEBUGOK.flatMap(([kulcs, szo, uzenet]) => [
  [[W('debug', 'Hibakereső üzenetek bekapcsolása')], true],
  [[W('undebug', 'Hibakereső üzenetek kikapcsolása')], false],
  [[SZO.no, W('debug', 'Hibakereső üzenetek kikapcsolása')], false],
].map(([elo, be]) => ({
  modok: ['priv'],
  szavak: [...elo, IP, DHCP, W('server', 'A DHCP-szerver és relay'), szo],
  vegrehajt(ctx) {
    ctx.eszkoz.debug[kulcs] = be;
    ctx.kiir(`${uzenet} is ${be ? 'on' : 'off'}.`);
  },
})));

export const dhcpParancsok = [...globalis, ...poolParancsok, ...interfeszParancsok, ...showParancsok, ...debugParancsok];
