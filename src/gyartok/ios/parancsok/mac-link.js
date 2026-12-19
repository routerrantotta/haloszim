/**
 * MAC-tábla, DTP és port-sebesség/duplex parancsok (Cisco IOS, switch és L3 switch):
 *   mac address-table static <mac> vlan <n> interface <port>      (globális)
 *   no mac address-table static <mac> vlan <n> [interface <port>]
 *   mac address-table aging-time <0 | 10-1000000>  /  no mac address-table aging-time
 *   clear mac address-table dynamic [address <mac> | interface <port> | vlan <n>]
 *   show mac address-table count | aging-time | static | address <mac> | interface <port> | vlan <n>
 *   show dtp | show dtp interface <port>
 *   show interfaces <port>
 *   speed 10 | 100 | 1000 | auto   /  no speed        (interfész)
 *   duplex auto | full | half      /  no duplex
 */

import { SZO } from './alap.js';
import { portKeres } from '../../../modell/switch.js';
import { macTorolDinamikus, macStatikusFelvesz, macStatikusTorol, MAC_ELETKOR } from '../../../mag/kapcsolas.js';
import { portValtozott } from '../../../mag/halozat.js';
import { paramTipusHozzaad } from '../../../cli/ertelmezo.js';
import { linkParam, maxSebesseg } from '../../../mag/linkparam.js';
import { showMacTabla, showMacCount, showMacOregedes } from '../kimenetek/mac-tabla.js';
import { showDtp, showDtpInterface, showInterfacesPort } from '../kimenetek/link.js';

const EXEC = ['felhasznalo', 'priv'];
const IF_MODOK = ['konfig-if', 'konfig-if-tartomany'];
const SHOW = { szo: 'show', sugo: 'Információk megjelenítése az eszközről' };
const MAC = { szo: 'mac', sugo: 'MAC-beállítások' };
const ADDRESS_TABLE = { szo: 'address-table', sugo: 'A MAC-címtábla: melyik cím melyik porton és VLAN-ban van' };
const IFACE = { param: 'interfesz', kulcs: 'interfesz', sugo: 'Az interfész neve' };
const VLAN_KW = { szo: 'vlan', sugo: 'VLAN' };
const VLAN_SZAM = { param: 'szam', kulcs: 'vlan', min: 1, max: 4094, sugo: 'A VLAN száma' };
const MACPAR = { param: 'mac', kulcs: 'mac', sugo: 'MAC-cím, pl. 0001.4260.1a01' };

// ---------------------------------------------------------------------------
// MAC-cím paramétertípus (Cisco-forma: xxxx.xxxx.xxxx)
// ---------------------------------------------------------------------------

paramTipusHozzaad('mac', {
  nev: () => 'H.H.H',
  illeszt(e, tokenek, i) {
    const t = tokenek[i];
    if (!/^[0-9a-fA-F]{4}\.[0-9a-fA-F]{4}\.[0-9a-fA-F]{4}$/.test(t.szoveg)) return { ok: false, hiba: 'ervenytelen', oszlop: t.kezdet };
    return { ok: true, ertek: t.szoveg.replace(/\./g, '').toLowerCase(), kovetkezo: i + 1 };
  },
  sugoElemek: (e) => [{ nev: 'H.H.H', sugo: e.sugo }],
  reszleges: (e, r) => (/^[0-9a-fA-F.]+$/.test(r) ? ['H.H.H'] : []),
  kiegeszit: () => null,
});

// ---------------------------------------------------------------------------
// MAC-tábla
// ---------------------------------------------------------------------------

/** Az interfészként megadott port: létezik-e fizikai (vagy Port-channel) port ezen a néven. */
function portVan(ctx, nev) {
  const p = portKeres(ctx.eszkoz, nev);
  return p && !p.virtualis;
}

const STATIC_SZO = { szo: 'static', sugo: 'Kézzel felvett (statikus) bejegyzés: nem öregszik el' };
const AGING = { szo: 'aging-time', sugo: 'Meddig marad meg egy megtanult cím a táblában (másodperc)' };

const macParancsok = [
  {
    modok: ['konfig'],
    szavak: [MAC, ADDRESS_TABLE, STATIC_SZO, MACPAR, VLAN_KW, VLAN_SZAM, { szo: 'interface', sugo: 'Melyik porton van a cím' }, IFACE],
    vegrehajt(ctx, { mac, vlan, interfesz }) {
      if (!portVan(ctx, interfesz)) {
        ctx.kiir('% Invalid interface for a static MAC address.');
        return;
      }
      macStatikusFelvesz(ctx.eszkoz, vlan, mac, interfesz);
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, MAC, ADDRESS_TABLE, STATIC_SZO, MACPAR, VLAN_KW, VLAN_SZAM],
    vegrehajt(ctx, { mac, vlan }) {
      macStatikusTorol(ctx.eszkoz, vlan, mac);
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, MAC, ADDRESS_TABLE, STATIC_SZO, MACPAR, VLAN_KW, VLAN_SZAM, { szo: 'interface', sugo: 'Melyik porton van a cím' }, IFACE],
    vegrehajt(ctx, { mac, vlan, interfesz }) {
      macStatikusTorol(ctx.eszkoz, vlan, mac, interfesz);
    },
  },
  {
    modok: ['konfig'],
    szavak: [MAC, ADDRESS_TABLE, AGING, { param: 'szam', kulcs: 'mp', min: 0, max: 1000000, sugo: 'Másodperc (0 = a címek nem öregszenek el, egyébként 10 vagy több)' }],
    vegrehajt(ctx, { mp }) {
      if (mp !== 0 && mp < 10) {
        ctx.kiir('Command rejected: the aging time must be 0 (no aging) or between 10 and 1000000 seconds.');
        return;
      }
      ctx.eszkoz.macOregedes = mp;
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, MAC, ADDRESS_TABLE, AGING],
    vegrehajt(ctx) {
      delete ctx.eszkoz.macOregedes;
    },
  },
  // ---------- clear ----------
  ...[
    [[], {}],
    [[{ szo: 'address', sugo: 'Egy MAC-cím törlése' }, MACPAR], (v) => ({ mac: v.mac })],
    [[{ szo: 'interface', sugo: 'Egy port összes megtanult címének törlése' }, IFACE], (v) => ({ port: v.interfesz })],
    [[VLAN_KW, VLAN_SZAM], (v) => ({ vlan: v.vlan })],
  ].map(([vegek, szuro]) => ({
    modok: ['priv'],
    szavak: [{ szo: 'clear', sugo: 'Táblák és számlálók törlése' }, MAC, ADDRESS_TABLE, { szo: 'dynamic', sugo: 'A megtanult (dinamikus) címek törlése; a statikusak megmaradnak' }, ...vegek],
    vegrehajt(ctx, v) {
      macTorolDinamikus(ctx.eszkoz, typeof szuro === 'function' ? szuro(v) : szuro);
    },
  })),
  // ---------- show ----------
  {
    modok: EXEC,
    szavak: [SHOW, MAC, ADDRESS_TABLE, { szo: 'count', sugo: 'A bejegyzések száma VLAN-onként' }],
    lapozhato: true,
    vegrehajt(ctx) { ctx.kiir(...showMacCount(ctx.eszkoz)); },
  },
  {
    modok: EXEC,
    szavak: [SHOW, MAC, ADDRESS_TABLE, AGING],
    lapozhato: true,
    vegrehajt(ctx) { ctx.kiir(...showMacOregedes(ctx.eszkoz)); },
  },
  {
    modok: EXEC,
    szavak: [SHOW, MAC, ADDRESS_TABLE, STATIC_SZO],
    lapozhato: true,
    vegrehajt(ctx) { ctx.kiir(...showMacTabla(ctx.eszkoz, { csakStatikus: true })); },
  },
  {
    modok: EXEC,
    szavak: [SHOW, MAC, ADDRESS_TABLE, { szo: 'address', sugo: 'Egy MAC-cím keresése' }, MACPAR],
    lapozhato: true,
    vegrehajt(ctx, { mac }) { ctx.kiir(...showMacTabla(ctx.eszkoz, { mac })); },
  },
  {
    modok: EXEC,
    szavak: [SHOW, MAC, ADDRESS_TABLE, { szo: 'interface', sugo: 'Egy port címei' }, IFACE],
    lapozhato: true,
    vegrehajt(ctx, { interfesz }) { ctx.kiir(...showMacTabla(ctx.eszkoz, { port: interfesz })); },
  },
  {
    modok: EXEC,
    szavak: [SHOW, MAC, ADDRESS_TABLE, VLAN_KW, VLAN_SZAM],
    lapozhato: true,
    vegrehajt(ctx, { vlan }) { ctx.kiir(...showMacTabla(ctx.eszkoz, { vlan })); },
  },
];

// ---------------------------------------------------------------------------
// DTP és show interfaces <port>
// ---------------------------------------------------------------------------

const DTP = { szo: 'dtp', sugo: 'A DTP (Dynamic Trunking Protocol) állapota' };

const dtpParancsok = [
  {
    modok: EXEC,
    szavak: [SHOW, DTP],
    vegrehajt(ctx) { ctx.kiir(...showDtp(ctx.eszkoz)); },
  },
  {
    modok: EXEC,
    szavak: [SHOW, DTP, { szo: 'interface', sugo: 'Egy port DTP-állapota' }, IFACE],
    lapozhato: true,
    vegrehajt(ctx, { interfesz }) { ctx.kiir(...showDtpInterface(ctx.eszkoz, interfesz)); },
  },
  {
    modok: EXEC,
    szavak: [SHOW, { szo: 'interfaces', sugo: 'Az interfészek (portok) állapota' }, IFACE],
    lapozhato: true,
    vegrehajt(ctx, { interfesz }) { ctx.kiir(...showInterfacesPort(ctx.eszkoz, interfesz)); },
  },
];

// ---------------------------------------------------------------------------
// speed és duplex
// ---------------------------------------------------------------------------

/** A CDP üzenete a duplex eltérésről: mindkét végen megjelenik (ha az eszköz Cisco). */
function duplexJelzes(sw, p) {
  const h = sw.halozat;
  const tul = h && p.fent && h.szomszed(sw, p);
  if (!tul) return;
  const lp = linkParam(p, tul.port);
  if (!lp.fent || !lp.elteres) return;
  const felirat = (d) => (d === 'half' ? 'half duplex' : 'not half duplex');
  const uzenet = (a, ap, ad, b, bp, bd) => `%CDP-4-DUPLEX_MISMATCH: duplex mismatch discovered on ${ap.nev} (${felirat(ad)}), with ${b.hostname} ${bp.nev} (${felirat(bd)}).`;
  if (sw.gyarto !== 'mikrotik') h.naplo(sw, uzenet(sw, p, lp.a.duplex, tul.eszkoz, tul.port, lp.b.duplex));
  if (tul.eszkoz.tipus !== 'pc' && tul.eszkoz.gyarto !== 'mikrotik') h.naplo(tul.eszkoz, uzenet(tul.eszkoz, tul.port, lp.b.duplex, sw, p, lp.a.duplex));
}

/** A kiválasztott fizikai portok módosítása, majd a link újraszámolása. */
function portokra(ctx, fn) {
  for (const nev of ctx.kontextus.portok) {
    const p = portKeres(ctx.eszkoz, nev);
    if (p.logikai || p.virtualis) continue;
    fn(p);
    portValtozott(ctx.eszkoz, p);
    duplexJelzes(ctx.eszkoz, p);
  }
}

const SPEED = { szo: 'speed', sugo: 'A port sebessége' };
const DUPLEX = { szo: 'duplex', sugo: 'A port duplex módja' };

const sebessegParancsok = [
  ...[10, 100, 1000].map((seb) => ({
    modok: IF_MODOK,
    szavak: [SPEED, { szo: String(seb), sugo: `${seb} Mbit/s` }],
    vegrehajt(ctx) {
      const rossz = ctx.kontextus.portok.map((n) => portKeres(ctx.eszkoz, n)).find((p) => !p.logikai && !p.virtualis && seb > maxSebesseg(p));
      if (rossz) {
        ctx.kiir(`Command rejected: ${rossz.nev} does not support ${seb} Mbit/s.`);
        return;
      }
      portokra(ctx, (p) => { p.sebessegBeall = seb; });
    },
  })),
  {
    modok: IF_MODOK,
    szavak: [SPEED, { szo: 'auto', sugo: 'Automatikus egyeztetés (gyári érték)' }],
    vegrehajt(ctx) { portokra(ctx, (p) => { delete p.sebessegBeall; }); },
  },
  {
    modok: IF_MODOK,
    szavak: [SZO.no, SPEED],
    vegrehajt(ctx) { portokra(ctx, (p) => { delete p.sebessegBeall; }); },
  },
  ...['full', 'half'].map((d) => ({
    modok: IF_MODOK,
    szavak: [DUPLEX, { szo: d, sugo: d === 'full' ? 'Full-duplex: egyszerre adhat és vehet' : 'Half-duplex: egyszerre csak adhat vagy vehet' }],
    vegrehajt(ctx) { portokra(ctx, (p) => { p.duplexBeall = d; }); },
  })),
  {
    modok: IF_MODOK,
    szavak: [DUPLEX, { szo: 'auto', sugo: 'Automatikus egyeztetés (gyári érték)' }],
    vegrehajt(ctx) { portokra(ctx, (p) => { delete p.duplexBeall; }); },
  },
  {
    modok: IF_MODOK,
    szavak: [SZO.no, DUPLEX],
    vegrehajt(ctx) { portokra(ctx, (p) => { delete p.duplexBeall; }); },
  },
];

export const macLinkParancsok = [...macParancsok, ...dtpParancsok, ...sebessegParancsok];
export { MAC_ELETKOR };
