/**
 * DHCP snooping és Dynamic ARP Inspection parancsok (v0.29, Cisco switch).
 * A működés: mag/snooping.js. A súgószövegek saját megfogalmazások.
 */

import { SZO } from './alap.js';
import { portKeres } from '../../../modell/switch.js';
import { ipSzam } from '../../../mag/ip.js';
import { snoop, dai, snoopHelyreallitasUtemez } from '../../../mag/snooping.js';
import { vlanListaElemez } from '../../../modell/mikrotik.js';
import { showSnooping, showSnoopingKotes, showDai, showDaiStat, showDaiPortok, showArpAcl } from '../kimenetek/snooping.js';

const W = (szo, sugo) => ({ szo, sugo });
const IP = W('ip', 'IPv4-beállítások');
const DHCP = W('dhcp', 'DHCP-beállítások');
const SNOOP = W('snooping', 'DHCP snooping: hamis DHCP-szerver elleni védelem');
const ARP = W('arp', 'ARP-beállítások');
const INSP = W('inspection', 'Dynamic ARP Inspection: ARP-hamisítás elleni védelem');
const VLAN = W('vlan', 'Melyik VLAN-okban');
const LISTA = { param: 'szo', kulcs: 'lista', sugo: 'VLAN-ok, pl. 10 vagy 10,20-30' };
const TRUST = W('trust', 'Megbízható port (a DHCP-szerver / router felé)');
const LIMIT = W('limit', 'Csomagkorlát másodpercenként');
const RATE = W('rate', 'Csomag/másodperc');
const SZAM = { param: 'szam', kulcs: 'n', min: 1, max: 2048, sugo: 'Csomag másodpercenként' };
const INFO = W('information', 'Option 82 (a switch adatai a DHCP-kérésben)');
const OPTION = W('option', 'Option 82 beszúrása');
const VERIFY = W('verify', 'Ellenőrzés');
const MACA = W('mac-address', 'A DHCP-ben lévő MAC egyezzen a keret forrás-MAC-jével');
const VALIDATE = W('validate', 'További ellenőrzés az ARP-csomagokon');
const SHOW = W('show', 'Információk megjelenítése az eszközről');
const IFACE = { param: 'interfesz', kulcs: 'interfesz', sugo: 'Az interfész neve' };

const IF = ['konfig-if', 'konfig-if-tartomany'];
const EXEC = ['felhasznalo', 'priv'];

const frissit = (ctx) => { if (ctx.eszkoz.halozat) ctx.eszkoz.halozat.esemeny({ tipus: 'allapot' }); };
const k = (szavak, fn, modok = ['konfig']) => ({ modok, szavak, vegrehajt(ctx, v) { fn(ctx, v); frissit(ctx); } });
const ki = (szavak, fn) => k([SZO.no, ...szavak], fn);
const portokon = (ctx, fn) => {
  for (const n of ctx.kontextus.portok) {
    const p = portKeres(ctx.eszkoz, n);
    if (p && !p.virtualis) fn(p);
  }
};
const port = (szavak, fn) => k(szavak, (ctx, v) => portokon(ctx, (p) => fn(p, v)), IF);

/** VLAN-lista hozzáadása / elvétele. */
function vlanok(ctx, cel, szoveg, el) {
  const uj = vlanListaElemez(szoveg);
  if (!uj) return ctx.kiir('% Invalid VLAN list');
  const h = new Set(cel.vlanok);
  for (const v of uj) if (el) h.delete(v); else h.add(v);
  cel.vlanok = [...h].sort((a, b) => a - b);
  return undefined;
}

const globalis = [
  k([IP, DHCP, SNOOP], (ctx) => { snoop(ctx.eszkoz).be = true; }),
  ki([IP, DHCP, SNOOP], (ctx) => { snoop(ctx.eszkoz).be = false; }),
  k([IP, DHCP, SNOOP, VLAN, LISTA], (ctx, v) => vlanok(ctx, snoop(ctx.eszkoz), v.lista)),
  ki([IP, DHCP, SNOOP, VLAN, LISTA], (ctx, v) => vlanok(ctx, snoop(ctx.eszkoz), v.lista, true)),
  k([IP, DHCP, SNOOP, INFO, OPTION], (ctx) => { snoop(ctx.eszkoz).opt82 = true; }),
  ki([IP, DHCP, SNOOP, INFO, OPTION], (ctx) => { snoop(ctx.eszkoz).opt82 = false; }),
  k([IP, DHCP, SNOOP, VERIFY, MACA], (ctx) => { snoop(ctx.eszkoz).verifyMac = true; }),
  ki([IP, DHCP, SNOOP, VERIFY, MACA], (ctx) => { snoop(ctx.eszkoz).verifyMac = false; }),
  k([IP, ARP, INSP, VLAN, LISTA], (ctx, v) => vlanok(ctx, dai(ctx.eszkoz), v.lista)),
  ki([IP, ARP, INSP, VLAN, LISTA], (ctx, v) => vlanok(ctx, dai(ctx.eszkoz), v.lista, true)),
];

// ip arp inspection validate [src-mac] [dst-mac] [ip] – tetszőleges sorrendben; az új parancs felülírja a régit.
const FAJTAK = [['src-mac', 'srcMac', 'A keret forrás-MAC-je = az ARP feladó MAC-je'], ['dst-mac', 'dstMac', 'Válasznál a cél-MAC egyezése'], ['ip', 'ip', 'Érvénytelen IP-címek kiszűrése']];
const sorrendek = (l) => (l.length ? l.flatMap((x) => [[x], ...sorrendek(l.filter((y) => y !== x)).map((r) => [x, ...r])]) : []);
for (const sor of sorrendek(FAJTAK)) {
  globalis.push(k([IP, ARP, INSP, VALIDATE, ...sor.map(([szo, , sugo]) => W(szo, sugo))], (ctx) => {
    const v = { srcMac: false, dstMac: false, ip: false };
    for (const [, mezo] of sor) v[mezo] = true;
    dai(ctx.eszkoz).validate = v;
  }));
}
globalis.push(ki([IP, ARP, INSP, VALIDATE], (ctx) => { dai(ctx.eszkoz).validate = { srcMac: false, dstMac: false, ip: false }; }));

// ---------- ARP ACL ----------
const ACCESS = W('access-list', 'Hozzáférési lista');
const NEV = { param: 'szo', kulcs: 'nev', sugo: 'A lista neve' };
const FILTER = W('filter', 'ARP ACL a DAI-hoz (statikus IP-jű gépeknek)');
const STATIC = W('static', 'Csak az ACL dönt, a kötéstábla nem számít');

globalis.push(
  k([ARP, ACCESS, NEV], (ctx, { nev }) => {
    if (!ctx.eszkoz.arpAclek) ctx.eszkoz.arpAclek = {};
    if (!ctx.eszkoz.arpAclek[nev]) ctx.eszkoz.arpAclek[nev] = [];
    ctx.modValt('konfig-arp-nacl', { arpAcl: nev });
  }, ['konfig', 'konfig-arp-nacl']),
  ki([ARP, ACCESS, NEV], (ctx, { nev }) => { if (ctx.eszkoz.arpAclek) delete ctx.eszkoz.arpAclek[nev]; }),
);
function szuro(ctx, { nev, lista }, statikus, el) {
  const v = vlanListaElemez(lista);
  if (!v) return ctx.kiir('% Invalid VLAN list');
  for (const n of v) if (el) delete dai(ctx.eszkoz).szurok[n]; else dai(ctx.eszkoz).szurok[n] = { nev, statikus };
  return undefined;
}
globalis.push(
  k([IP, ARP, INSP, FILTER, NEV, VLAN, LISTA], (ctx, v) => szuro(ctx, v, false)),
  k([IP, ARP, INSP, FILTER, NEV, VLAN, LISTA, STATIC], (ctx, v) => szuro(ctx, v, true)),
  ki([IP, ARP, INSP, FILTER, NEV, VLAN, LISTA], (ctx, v) => szuro(ctx, v, false, true)),
);

const HOST = W('host', 'Egyetlen cím');
const IPSZO = W('ip', 'A feladó IP-címe');
const MACSZO = W('mac', 'A feladó MAC-címe');
const sorParancsok = ['permit', 'deny'].flatMap((muvelet) => [false, true].map((el) => k(
  [...(el ? [SZO.no] : []), W(muvelet, muvelet === 'permit' ? 'Engedélyezés' : 'Tiltás'), IPSZO, HOST,
    { param: 'ipv4', kulcs: 'ip', sugo: 'IP-cím' }, MACSZO, HOST, { param: 'mac', kulcs: 'mac', sugo: 'MAC-cím, pl. 0200.0000.000a' }],
  (ctx, { ip, mac }) => {
    const l = ctx.eszkoz.arpAclek && ctx.eszkoz.arpAclek[ctx.kontextus.arpAcl];
    if (!l) return;
    const i = l.findIndex((s) => s.muvelet === muvelet && s.ip === ip && s.mac === mac);
    if (el && i >= 0) l.splice(i, 1);
    if (!el && i < 0) l.push({ muvelet, ip, mac });
  }, ['konfig-arp-nacl'],
)));

// ---------- portok ----------
const interfesz = [
  port([IP, DHCP, SNOOP, TRUST], (p) => { p.snoopTrust = true; }),
  port([SZO.no, IP, DHCP, SNOOP, TRUST], (p) => { p.snoopTrust = false; }),
  port([IP, DHCP, SNOOP, LIMIT, RATE, SZAM], (p, { n }) => { p.snoopLimit = n; }),
  port([SZO.no, IP, DHCP, SNOOP, LIMIT, RATE], (p) => { delete p.snoopLimit; }),
  port([IP, ARP, INSP, TRUST], (p) => { p.daiTrust = true; }),
  port([SZO.no, IP, ARP, INSP, TRUST], (p) => { p.daiTrust = false; }),
  port([IP, ARP, INSP, LIMIT, RATE, SZAM], (p, { n }) => { p.daiLimit = n; }),
  port([IP, ARP, INSP, LIMIT, W('none', 'Nincs korlát')], (p) => { p.daiLimit = 0; }),
  port([SZO.no, IP, ARP, INSP, LIMIT], (p) => { delete p.daiLimit; }),
];

const ERRD = W('errdisable', 'Err-disable (hiba miatt letiltott port) beállításai');
const RECOVERY = W('recovery', 'Automatikus helyreállítás');
const CAUSE = W('cause', 'Melyik hiba után álljon helyre');
for (const [ok, sugo] of [['dhcp-rate-limit', 'DHCP snooping csomagkorlát'], ['arp-inspection', 'ARP inspection csomagkorlát']]) {
  globalis.push(
    k([ERRD, RECOVERY, CAUSE, W(ok, sugo)], (ctx) => {
      if (!ctx.eszkoz.snoopRecovery) ctx.eszkoz.snoopRecovery = {};
      ctx.eszkoz.snoopRecovery[ok] = true;
      for (const p of ctx.eszkoz.portok) snoopHelyreallitasUtemez(ctx.eszkoz, p);
    }),
    ki([ERRD, RECOVERY, CAUSE, W(ok, sugo)], (ctx) => { if (ctx.eszkoz.snoopRecovery) ctx.eszkoz.snoopRecovery[ok] = false; }),
  );
}

// ---------- show, clear, kézi kötés ----------
const mutat = (szavak, fn) => ({ modok: EXEC, szavak, lapozhato: true, vegrehajt(ctx) { ctx.kiir(...fn(ctx.eszkoz)); } });
const BINDING = W('binding', 'A kötéstábla (MAC – IP – VLAN – port)');
const exec = [
  mutat([SHOW, IP, DHCP, SNOOP], showSnooping),
  mutat([SHOW, IP, DHCP, SNOOP, BINDING], showSnoopingKotes),
  mutat([SHOW, IP, ARP, INSP], showDai),
  mutat([SHOW, IP, ARP, INSP, W('statistics', 'Számlálók')], showDaiStat),
  mutat([SHOW, IP, ARP, INSP, W('interfaces', 'Portok: megbízhatóság és korlát')], showDaiPortok),
  mutat([SHOW, ARP, ACCESS], showArpAcl),
  k([W('clear', 'Táblák és számlálók törlése'), IP, DHCP, SNOOP, BINDING, W('*', 'Az összes')], (ctx) => {
    const s = snoop(ctx.eszkoz);
    s.kotesek = s.kotesek.filter((b) => b.kezi);
  }, ['priv']),
  k([IP, DHCP, SNOOP, BINDING, { param: 'mac', kulcs: 'mac', sugo: 'A gép MAC-címe' }, W('vlan', 'VLAN'), { param: 'szam', kulcs: 'vlan', min: 1, max: 4094, sugo: 'VLAN' },
    { param: 'ipv4', kulcs: 'ip', sugo: 'IP-cím' }, W('interface', 'Port'), IFACE, W('expiry', 'Érvényesség (mp)'), { param: 'szam', kulcs: 'mp', min: 1, max: 4294967295, sugo: 'Másodperc' }],
  (ctx, { mac, vlan, ip, interfesz: nev, mp }) => {
    if (ipSzam(ip) === null) return;
    const s = snoop(ctx.eszkoz);
    s.kotesek = s.kotesek.filter((b) => !(b.vlan === vlan && b.mac === mac));
    s.kotesek.push({ mac, ip, vlan, port: nev, lejar: (ctx.eszkoz.halozat ? ctx.eszkoz.halozat.ora.ido : 0) + mp * 1000, kezi: true });
  }, ['priv']),
];

export const snoopingParancsok = [...globalis, ...sorParancsok, ...interfesz, ...exec];
