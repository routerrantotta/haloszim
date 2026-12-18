/**
 * FHRP-parancsok a Cisco routeren: HSRP (standby), VRRP (vrrp, VRRPv3 almóddal), GLBP (glbp) és a track.
 *   interface …: standby <csoport> ip | ipv6 | priority | preempt | timers | authentication | track | name
 *                standby version 1|2
 *                vrrp <csoport> ip | priority | preempt | timers advertise | authentication | track | description | shutdown
 *                vrrp <csoport> address-family ipv4|ipv6  (VRRPv3 almód: address, priority, preempt, timers, track, exit-vrrp)
 *                glbp <csoport> ip | ipv6 | priority | preempt | timers | load-balancing | weighting | forwarder preempt | authentication
 *   globális:    fhrp version vrrp v3, track <n> interface | ip route | ipv6 route
 *   exec:        show standby [brief], show vrrp [brief], show glbp [brief], show track
 * A működés: mag/fhrp.js. A kimenetek formája a valódi eszközt követi, a súgószövegek saját szövegek.
 */

import { SZO } from './alap.js';
import { routerPort } from '../../../modell/router.js';
import { prefixHossz } from '../../../mag/ip.js';
import { csoportKeres, csoportLetrehoz, csoportTorol, fhrpPort, fhrpValtozott } from '../../../mag/fhrp.js';
import { showStandby, showStandbyBrief, showVrrp, showVrrpBrief, showGlbp, showGlbpBrief, showTrack } from '../kimenetek/fhrp.js';

const IF_MODOK = ['konfig-if'];
const EXEC = ['felhasznalo', 'priv'];

// ---------- közös szavak és paraméterek ----------
const w = (szo, sugo) => ({ szo, sugo });
const STANDBY = w('standby', 'HSRP (Hot Standby Router Protocol) beállítása');
const VRRP = w('vrrp', 'VRRP (Virtual Router Redundancy Protocol) beállítása');
const GLBP = w('glbp', 'GLBP (Gateway Load Balancing Protocol) beállítása');
const csop = (min, max) => ({ param: 'szam', kulcs: 'csoport', min, max, sugo: 'A csoport száma' });
const szam = (kulcs, min, max, sugo) => ({ param: 'szam', kulcs, min, max, sugo });
const sz = (kulcs, sugo) => ({ param: 'szo', kulcs, nev: 'WORD', sugo });
const IP = w('ip', 'A virtuális IPv4-cím');
const IPV6 = w('ipv6', 'A virtuális IPv6-cím');
const PRIORITY = w('priority', 'Prioritás: a nagyobb nyer');
const PREEMPT = w('preempt', 'Átvétel: a jobb prioritású router visszaveszi a vezető szerepet');
const DELAY = w('delay', 'Késleltetés az átvétel előtt');
const MINIMUM = w('minimum', 'Legalább ennyi másodperc várakozás');
const TIMERS = w('timers', 'Időzítők (hello, hold)');
const MSEC = w('msec', 'Ezredmásodpercben');
const AUTH = w('authentication', 'Hitelesítés a csoporttagok között');
const TEXT = w('text', 'Egyszerű szöveges jelszó');
const MD5 = w('md5', 'MD5 kulcsfüzér');
const KEYSTRING = w('key-string', 'A kulcs szövege');
const TRACK = w('track', 'Követés: ha a követett dolog leesik, csökken a prioritás');
const DECREMENT = w('decrement', 'Ennyivel csökken a prioritás');
const NAME = w('name', 'A csoport neve');
const AUTOCONF = w('autoconfig', 'A cím automatikus képzése (link-local)');
const SHUTDOWN = w('shutdown', 'A csoport leállítása');

const portok = (ctx) => (ctx.kontextus.portok || []).map((n) => routerPort(ctx.eszkoz, n)).filter(Boolean);
const valt = (ctx) => fhrpValtozott(ctx.eszkoz.halozat, ctx.eszkoz);

/** Egy interfész-parancs és a „no” alakja. be(ctx, e, port, g) / ki(ctx, e, port, g). */
function csoportParancs(proto, mod, szavak, be, ki = null, csalad = null) {
  const kulcsSzavak = [...szavak];
  const futtat = (fn) => (ctx, e) => {
    for (const p of portok(ctx)) {
      const g = fn === be ? csoportLetrehoz(p, proto, e.csoport, csalad) : csoportKeres(p, proto, e.csoport, csalad);
      if (!g) continue;
      fn(ctx, e, p, g);
    }
    valt(ctx);
  };
  const l = [{ modok: mod, szavak: kulcsSzavak, vegrehajt: futtat(be) }];
  if (ki) l.push({ modok: mod, szavak: [SZO.no, ...kulcsSzavak], vegrehajt: futtat(ki) });
  return l;
}

/** A csoport minden beállítása alapra (a csoport megmarad, ha más is van benne). */
function tisztaCsoport(p, g) {
  if (!g.vip4 && !g.vip6.length && !g.vip6Auto && g.prio === 100 && !g.track.length && !g.hitelesites) csoportTorol(p, g);
}

// ---------------------------------------------------------------------------
// Közös beállítások (HSRP, VRRP, GLBP): prioritás, preempt, időzítők, hitelesítés, követés
// ---------------------------------------------------------------------------

function kozos(proto, KULCS, mod, csopSzam, { prioMin, prioMax, csalad = null, elotag = [], timerSzavak = null }) {
  const alap = [KULCS, csopSzam];
  const be = (szavak, fn, ki = null) => csoportParancs(proto, mod, [...alap, ...szavak], fn, ki, csalad);
  const l = [
    ...be([PRIORITY, szam('prio', prioMin, prioMax, 'A prioritás értéke')], (c, e, p, g) => { g.prio = e.prio; },
      (c, e, p, g) => { g.prio = 100; }),
    ...be([PREEMPT], (c, e, p, g) => { g.preempt = true; g.preemptKesl = 0; }, (c, e, p, g) => { g.preempt = false; g.preemptKesl = 0; }),
    ...be([PREEMPT, DELAY, MINIMUM, szam('kesl', 0, 3600, 'Másodperc')], (c, e, p, g) => { g.preempt = true; g.preemptKesl = e.kesl * 1000; }),
    ...be([AUTH, TEXT, sz('kulcs', 'A jelszó')], (c, e, p, g) => { g.hitelesites = { mod: 'text', kulcs: e.kulcs }; }, (c, e, p, g) => { g.hitelesites = null; }),
    ...be([AUTH, MD5, KEYSTRING, sz('kulcs', 'A kulcs')], (c, e, p, g) => { g.hitelesites = { mod: 'md5', kulcs: e.kulcs }; }),
    ...be([TRACK, { param: 'interfesz', kulcs: 'obj', sugo: 'A követett interfész' }], (c, e, p, g) => trackAd(g, e.obj, 10), (c, e, p, g) => trackTorol(g, e.obj)),
    ...be([TRACK, { param: 'interfesz', kulcs: 'obj', sugo: 'A követett interfész' }, DECREMENT, szam('csokk', 1, 255, 'Csökkentés mértéke')], (c, e, p, g) => trackAd(g, e.obj, e.csokk), (c, e, p, g) => trackTorol(g, e.obj)),
    ...be([TRACK, szam('obj', 1, 1000, 'A track-objektum száma')], (c, e, p, g) => trackAd(g, e.obj, 10), (c, e, p, g) => trackTorol(g, e.obj)),
    ...be([TRACK, szam('obj', 1, 1000, 'A track-objektum száma'), DECREMENT, szam('csokk', 1, 255, 'Csökkentés mértéke')], (c, e, p, g) => trackAd(g, e.obj, e.csokk), (c, e, p, g) => trackTorol(g, e.obj)),
  ];
  if (timerSzavak) l.push(...timerSzavak(be));
  void elotag;
  return l;
}

function trackAd(g, obj, csokk) {
  const t = g.track.find((x) => x.obj === obj);
  if (t) t.csokk = csokk;
  else g.track.push({ obj, csokk });
}
function trackTorol(g, obj) {
  g.track = g.track.filter((x) => x.obj !== obj);
}

// ---------------------------------------------------------------------------
// HSRP
// ---------------------------------------------------------------------------

function hsrpCsoportHiba(ctx, p, csoport) {
  if (p.fhrp && p.fhrp.hsrpVerzio === 2) return false;
  if (csoport > 255) {
    ctx.kiir('% Group number must be 0-255 with HSRP version 1 (use "standby version 2")');
    return true;
  }
  return false;
}

const hsrpTimers = (be) => [
  ...be([TIMERS, szam('hello', 1, 254, 'Hello (mp)'), szam('hold', 2, 255, 'Hold (mp)')],
    (c, e, p, g) => { g.hello = e.hello * 1000; g.hold = e.hold * 1000; }, (c, e, p, g) => { g.hello = 3000; g.hold = 10000; }),
  ...be([TIMERS, MSEC, szam('hello', 15, 999, 'Hello (ms)'), MSEC, szam('hold', 50, 3000, 'Hold (ms)')],
    (c, e, p, g) => { g.hello = e.hello; g.hold = e.hold; }),
];

const hsrp = [
  {
    modok: IF_MODOK,
    szavak: [STANDBY, w('version', 'A HSRP verziója'), w('1', 'HSRP 1. verzió (0–255 csoport, csak IPv4)')],
    vegrehajt(ctx) { for (const p of portok(ctx)) fhrpPort(p).hsrpVerzio = 1; valt(ctx); },
  },
  {
    modok: IF_MODOK,
    szavak: [STANDBY, w('version', 'A HSRP verziója'), w('2', 'HSRP 2. verzió (0–4095 csoport, IPv4 és IPv6)')],
    vegrehajt(ctx) { for (const p of portok(ctx)) fhrpPort(p).hsrpVerzio = 2; valt(ctx); },
  },
  ...csoportParancs('hsrp', IF_MODOK, [STANDBY, csop(0, 4095), IP, { param: 'ipv4', kulcs: 'cim', sugo: 'A virtuális IPv4-cím' }],
    (c, e, p, g) => { if (!hsrpCsoportHiba(c, p, e.csoport)) g.vip4 = e.cim; },
    (c, e, p, g) => { g.vip4 = ''; tisztaCsoport(p, g); }),
  ...csoportParancs('hsrp', IF_MODOK, [STANDBY, csop(0, 4095), IPV6, { param: 'ipv6-prefix', kulcs: 'cim', sugo: 'A virtuális IPv6-cím/előtag' }],
    (c, e, p, g) => {
      if (p.fhrp.hsrpVerzio !== 2) { c.kiir('% IPv6 HSRP needs "standby version 2" on this interface'); return; }
      if (!g.vip6.some((x) => x.cim === e.cim.cim)) g.vip6.push({ cim: e.cim.cim, hossz: e.cim.hossz });
    },
    (c, e, p, g) => { g.vip6 = g.vip6.filter((x) => x.cim !== e.cim.cim); tisztaCsoport(p, g); }),
  ...csoportParancs('hsrp', IF_MODOK, [STANDBY, csop(0, 4095), IPV6, AUTOCONF],
    (c, e, p, g) => {
      if (p.fhrp.hsrpVerzio !== 2) { c.kiir('% IPv6 HSRP needs "standby version 2" on this interface'); return; }
      g.vip6Auto = true;
    },
    (c, e, p, g) => { g.vip6Auto = false; tisztaCsoport(p, g); }),
  ...csoportParancs('hsrp', IF_MODOK, [STANDBY, csop(0, 4095), NAME, sz('nev', 'A csoport neve')], (c, e, p, g) => { g.nev = e.nev; }, (c, e, p, g) => { g.nev = ''; }),
  ...kozos('hsrp', STANDBY, IF_MODOK, csop(0, 4095), { prioMin: 0, prioMax: 255, timerSzavak: hsrpTimers }),
  // „no standby N”: a teljes csoport törlése
  {
    modok: IF_MODOK,
    szavak: [SZO.no, STANDBY, csop(0, 4095)],
    vegrehajt(ctx, { csoport }) {
      for (const p of portok(ctx)) {
        const g = csoportKeres(p, 'hsrp', csoport);
        if (g) csoportTorol(p, g);
      }
      valt(ctx);
    },
  },
  // az authentication rövid alakja: standby N authentication <jelszó>
  ...csoportParancs('hsrp', IF_MODOK, [STANDBY, csop(0, 4095), AUTH, sz('kulcs', 'A jelszó')], (c, e, p, g) => { g.hitelesites = { mod: 'text', kulcs: e.kulcs }; }),
];

// ---------------------------------------------------------------------------
// VRRP (régi, VRRPv2 jellegű IPv4 parancsok + VRRPv3 almód)
// ---------------------------------------------------------------------------

const vrrpV3Be = (r) => !!r.vrrpV3;
function vrrpV2Hiba(ctx) {
  if (vrrpV3Be(ctx.eszkoz)) {
    ctx.kiir('% VRRPv2 commands are not available while VRRPv3 is enabled ("fhrp version vrrp v3")');
    return true;
  }
  return false;
}

const vrrpTimers = (be) => [
  ...be([TIMERS, w('advertise', 'Az üzenetek küldési időköze'), szam('mp', 1, 255, 'Másodperc')], (c, e, p, g) => { g.hello = e.mp * 1000; }, (c, e, p, g) => { g.hello = 1000; }),
  ...be([TIMERS, w('advertise', 'Az üzenetek küldési időköze'), MSEC, szam('ms', 50, 40950, 'Ezredmásodperc')], (c, e, p, g) => { g.hello = e.ms; }),
];

/** A VRRPv2 parancsok burkolója: v3 mellett hibát ad. */
function v2(parancsok) {
  return parancsok.map((c) => (c.szavak[0] === SZO.no ? c : { ...c })).map((c) => ({
    ...c,
    vegrehajt(ctx, e) { if (!vrrpV2Hiba(ctx)) c.vegrehajt(ctx, e); },
  }));
}

const vrrp = [
  ...v2(csoportParancs('vrrp', IF_MODOK, [VRRP, csop(1, 255), IP, { param: 'ipv4', kulcs: 'cim', sugo: 'A virtuális IPv4-cím' }],
    (c, e, p, g) => { g.vip4 = e.cim; }, (c, e, p, g) => { g.vip4 = ''; }, 4)),
  ...v2(csoportParancs('vrrp', IF_MODOK, [VRRP, csop(1, 255), w('description', 'Leírás'), { param: 'sor', kulcs: 'szoveg', sugo: 'A leírás szövege' }],
    (c, e, p, g) => { g.leiras = e.szoveg; }, (c, e, p, g) => { g.leiras = ''; }, 4)),
  ...v2(csoportParancs('vrrp', IF_MODOK, [VRRP, csop(1, 255), SHUTDOWN], (c, e, p, g) => { g.leallitva = true; }, (c, e, p, g) => { g.leallitva = false; }, 4)),
  ...v2(kozos('vrrp', VRRP, IF_MODOK, csop(1, 255), { prioMin: 1, prioMax: 254, csalad: 4, timerSzavak: vrrpTimers })),
  {
    modok: IF_MODOK,
    szavak: [SZO.no, VRRP, csop(1, 255)],
    vegrehajt(ctx, { csoport }) {
      for (const p of portok(ctx)) {
        for (const g of [...(p.fhrp ? p.fhrp.csoportok : [])]) if (g.proto === 'vrrp' && g.szam === csoport) csoportTorol(p, g);
      }
      valt(ctx);
    },
  },
  // VRRPv3: address-family almód
  ...[4, 6].flatMap((cs) => [
    {
      modok: IF_MODOK,
      szavak: [VRRP, csop(1, 255), w('address-family', 'Címcsalád (VRRPv3)'), w(`ipv${cs}`, `IPv${cs}-csoport`)],
      vegrehajt(ctx, { csoport }) {
        if (!vrrpV3Be(ctx.eszkoz)) {
          ctx.kiir('% Enable VRRPv3 first with "fhrp version vrrp v3"');
          return;
        }
        for (const p of portok(ctx)) csoportLetrehoz(p, 'vrrp', csoport, cs).v3 = true;
        ctx.modValt('konfig-if-vrrp', { portok: ctx.kontextus.portok, csoport, csalad: cs });
      },
    },
    {
      modok: IF_MODOK,
      szavak: [SZO.no, VRRP, csop(1, 255), w('address-family', 'Címcsalád (VRRPv3)'), w(`ipv${cs}`, `IPv${cs}-csoport`)],
      vegrehajt(ctx, { csoport }) {
        for (const p of portok(ctx)) {
          const g = csoportKeres(p, 'vrrp', csoport, cs);
          if (g) csoportTorol(p, g);
        }
        valt(ctx);
      },
    },
  ]),
];

// ---------- a VRRPv3 almód parancsai ----------
const VM = ['konfig-if-vrrp'];
const vg = (ctx) => portok(ctx).map((p) => csoportKeres(p, 'vrrp', ctx.kontextus.csoport, ctx.kontextus.csalad)).filter(Boolean);
const vrrpAlmod = (szavak, be, ki = null) => {
  const futtat = (fn) => (ctx, e) => { for (const g of vg(ctx)) fn(ctx, e, g); valt(ctx); };
  const l = [{ modok: VM, szavak, vegrehajt: futtat(be) }];
  if (ki) l.push({ modok: VM, szavak: [SZO.no, ...szavak], vegrehajt: futtat(ki) });
  return l;
};
const ADDRESS = w('address', 'A virtuális cím');
const PRIMARY = w('primary', 'Elsődleges cím');
const vrrpV3Parancsok = [
  ...vrrpAlmod([ADDRESS, { param: 'ipv4', kulcs: 'cim', sugo: 'A virtuális IPv4-cím' }], (c, e, g) => { if (g.csalad === 4) g.vip4 = e.cim; else c.kiir('% Use an IPv6 address in an IPv6 group'); }, (c, e, g) => { g.vip4 = ''; }),
  ...vrrpAlmod([ADDRESS, { param: 'ipv4', kulcs: 'cim', sugo: 'A virtuális IPv4-cím' }, PRIMARY], (c, e, g) => { if (g.csalad === 4) g.vip4 = e.cim; }),
  ...vrrpAlmod([ADDRESS, { param: 'ipv6', kulcs: 'cim', sugo: 'A virtuális link-local cím' }, PRIMARY],
    (c, e, g) => { if (g.csalad === 6) g.vip6 = [{ cim: e.cim, hossz: 64 }, ...g.vip6.filter((x) => x.cim !== e.cim && !x.cim.toUpperCase().startsWith('FE80'))]; },
    (c, e, g) => { g.vip6 = g.vip6.filter((x) => x.cim !== e.cim); }),
  ...vrrpAlmod([ADDRESS, { param: 'ipv6-prefix', kulcs: 'cim', sugo: 'A virtuális globális cím/előtag' }],
    (c, e, g) => { if (g.csalad === 6 && !g.vip6.some((x) => x.cim === e.cim.cim)) g.vip6.push({ cim: e.cim.cim, hossz: e.cim.hossz }); },
    (c, e, g) => { g.vip6 = g.vip6.filter((x) => x.cim !== e.cim.cim); }),
  ...vrrpAlmod([PRIORITY, szam('prio', 1, 254, 'A prioritás értéke')], (c, e, g) => { g.prio = e.prio; }, (c, e, g) => { g.prio = 100; }),
  ...vrrpAlmod([PREEMPT], (c, e, g) => { g.preempt = true; g.preemptKesl = 0; }, (c, e, g) => { g.preempt = false; g.preemptKesl = 0; }),
  ...vrrpAlmod([PREEMPT, DELAY, MINIMUM, szam('kesl', 0, 3600, 'Másodperc')], (c, e, g) => { g.preempt = true; g.preemptKesl = e.kesl * 1000; }),
  ...vrrpAlmod([TIMERS, w('advertise', 'Az üzenetek küldési időköze'), szam('mp', 1, 40, 'Másodperc')], (c, e, g) => { g.hello = e.mp * 1000; }, (c, e, g) => { g.hello = 1000; }),
  ...vrrpAlmod([TIMERS, w('advertise', 'Az üzenetek küldési időköze'), MSEC, szam('ms', 50, 40950, 'Ezredmásodperc')], (c, e, g) => { g.hello = e.ms; }),
  ...vrrpAlmod([TRACK, szam('obj', 1, 1000, 'A track-objektum száma'), DECREMENT, szam('csokk', 1, 254, 'Csökkentés mértéke')], (c, e, g) => trackAd(g, e.obj, e.csokk), (c, e, g) => trackTorol(g, e.obj)),
  ...vrrpAlmod([TRACK, { param: 'interfesz', kulcs: 'obj', sugo: 'A követett interfész' }, DECREMENT, szam('csokk', 1, 254, 'Csökkentés mértéke')], (c, e, g) => trackAd(g, e.obj, e.csokk), (c, e, g) => trackTorol(g, e.obj)),
  ...vrrpAlmod([w('description', 'Leírás'), { param: 'sor', kulcs: 'szoveg', sugo: 'A leírás szövege' }], (c, e, g) => { g.leiras = e.szoveg; }, (c, e, g) => { g.leiras = ''; }),
  ...vrrpAlmod([SHUTDOWN], (c, e, g) => { g.leallitva = true; }, (c, e, g) => { g.leallitva = false; }),
  { modok: VM, szavak: [w('exit-vrrp', 'Kilépés a VRRP-csoportból (vissza az interfészhez)')], vegrehajt(ctx) { ctx.modValt('konfig-if', { portok: ctx.kontextus.portok }); } },
  { modok: VM, szavak: [w('exit', 'Kilépés a VRRP-csoportból (vissza az interfészhez)')], vegrehajt(ctx) { ctx.modValt('konfig-if', { portok: ctx.kontextus.portok }); } },
];

// ---------------------------------------------------------------------------
// GLBP
// ---------------------------------------------------------------------------

const glbpTimers = (be) => [
  ...be([TIMERS, szam('hello', 1, 60, 'Hello (mp)'), szam('hold', 2, 180, 'Hold (mp)')],
    (c, e, p, g) => { g.hello = e.hello * 1000; g.hold = e.hold * 1000; }, (c, e, p, g) => { g.hello = 3000; g.hold = 10000; }),
  ...be([TIMERS, MSEC, szam('hello', 50, 60000, 'Hello (ms)'), MSEC, szam('hold', 100, 180000, 'Hold (ms)')],
    (c, e, p, g) => { g.hello = e.hello; g.hold = e.hold; }),
  ...be([TIMERS, w('redirect', 'Az átirányítási és időtúllépési idő'), szam('red', 0, 3600, 'Átirányítás (mp)'), szam('ido', 600, 64800, 'Időtúllépés (mp)')],
    (c, e, p, g) => { g.atiranyitas = e.red * 1000; g.idotullepes = e.ido * 1000; }, (c, e, p, g) => { g.atiranyitas = 600000; g.idotullepes = 14400000; }),
];

const glbp = [
  ...csoportParancs('glbp', IF_MODOK, [GLBP, csop(0, 1023), IP, { param: 'ipv4', kulcs: 'cim', sugo: 'A virtuális IPv4-cím' }],
    (c, e, p, g) => { g.vip4 = e.cim; }, (c, e, p, g) => { g.vip4 = ''; tisztaCsoport(p, g); }),
  ...csoportParancs('glbp', IF_MODOK, [GLBP, csop(0, 1023), IPV6, { param: 'ipv6-prefix', kulcs: 'cim', sugo: 'A virtuális IPv6-cím/előtag' }],
    (c, e, p, g) => { if (!g.vip6.some((x) => x.cim === e.cim.cim)) g.vip6.push({ cim: e.cim.cim, hossz: e.cim.hossz }); },
    (c, e, p, g) => { g.vip6 = g.vip6.filter((x) => x.cim !== e.cim.cim); tisztaCsoport(p, g); }),
  ...csoportParancs('glbp', IF_MODOK, [GLBP, csop(0, 1023), IPV6, AUTOCONF], (c, e, p, g) => { g.vip6Auto = true; }, (c, e, p, g) => { g.vip6Auto = false; tisztaCsoport(p, g); }),
  ...[['round-robin', 'Körforgó: minden kérdező a következő forwarder MAC-címét kapja'], ['weighted', 'Súlyozott: a forwarderek súlya szerinti arányban'],
    ['host-dependent', 'Géptől függő: ugyanaz a gép mindig ugyanazt a MAC-címet kapja']].flatMap(([m, sugo]) => csoportParancs('glbp', IF_MODOK,
    [GLBP, csop(0, 1023), w('load-balancing', 'A terhelés elosztásának módja'), w(m, sugo)], (c, e, p, g) => { g.terheles = m; }, (c, e, p, g) => { g.terheles = 'round-robin'; })),
  ...csoportParancs('glbp', IF_MODOK, [GLBP, csop(0, 1023), w('weighting', 'A forwarder súlya'), szam('suly', 1, 254, 'Súly')],
    (c, e, p, g) => { g.suly = e.suly; }, (c, e, p, g) => { g.suly = 100; g.alsoKuszob = null; g.felsoKuszob = null; }),
  ...csoportParancs('glbp', IF_MODOK, [GLBP, csop(0, 1023), w('weighting', 'A forwarder súlya'), szam('suly', 1, 254, 'Súly'), w('lower', 'Alsó küszöb: ez alatt nem forwarder'), szam('also', 1, 254, 'Alsó küszöb'),
    w('upper', 'Felső küszöb: e fölött újra forwarder'), szam('felso', 1, 254, 'Felső küszöb')],
  (c, e, p, g) => {
    if (e.also > e.felso || e.felso > e.suly) { c.kiir('% Thresholds must satisfy: lower <= upper <= weighting'); return; }
    g.suly = e.suly; g.alsoKuszob = e.also; g.felsoKuszob = e.felso;
  }),
  ...csoportParancs('glbp', IF_MODOK, [GLBP, csop(0, 1023), w('weighting', 'A forwarder súlya'), TRACK, szam('obj', 1, 1000, 'A track-objektum száma')],
    (c, e, p, g) => trackAd(g, e.obj, 10), (c, e, p, g) => trackTorol(g, e.obj)),
  ...csoportParancs('glbp', IF_MODOK, [GLBP, csop(0, 1023), w('weighting', 'A forwarder súlya'), TRACK, szam('obj', 1, 1000, 'A track-objektum száma'), DECREMENT, szam('csokk', 1, 254, 'Csökkentés mértéke')],
    (c, e, p, g) => trackAd(g, e.obj, e.csokk), (c, e, p, g) => trackTorol(g, e.obj)),
  ...csoportParancs('glbp', IF_MODOK, [GLBP, csop(0, 1023), w('forwarder', 'A forwarderek beállítása'), PREEMPT],
    (c, e, p, g) => { g.fwdPreempt = true; }, (c, e, p, g) => { g.fwdPreempt = false; }),
  ...csoportParancs('glbp', IF_MODOK, [GLBP, csop(0, 1023), NAME, sz('nev', 'A csoport neve')], (c, e, p, g) => { g.nev = e.nev; }, (c, e, p, g) => { g.nev = ''; }),
  ...kozos('glbp', GLBP, IF_MODOK, csop(0, 1023), { prioMin: 1, prioMax: 255, timerSzavak: glbpTimers }).filter((c) => !c.szavak.some((s) => s === TRACK)),
  {
    modok: IF_MODOK,
    szavak: [SZO.no, GLBP, csop(0, 1023)],
    vegrehajt(ctx, { csoport }) {
      for (const p of portok(ctx)) {
        const g = csoportKeres(p, 'glbp', csoport);
        if (g) csoportTorol(p, g);
      }
      valt(ctx);
    },
  },
];

// ---------------------------------------------------------------------------
// Globális parancsok: fhrp version, track
// ---------------------------------------------------------------------------

const FHRP = w('fhrp', 'FHRP-beállítások');
const TRK = w('track', 'Követett objektum (interfész állapota, útvonal elérhetősége)');
const trk = szam('n', 1, 1000, 'A track-objektum száma');
const trackBe = (ctx, n, t) => {
  const r = ctx.eszkoz;
  if (!r.trackek) r.trackek = {};
  r.trackek[n] = t;
  ctx.modValt('konfig-track', { track: n });
  valt(ctx);
};

const globalis = [
  {
    modok: ['konfig'],
    szavak: [FHRP, w('version', 'Verzió'), VRRP, w('v3', 'VRRPv3: több címcsalád (IPv4 és IPv6), almódos beállítás')],
    vegrehajt(ctx) {
      const r = ctx.eszkoz;
      if (r.portok.some((p) => p.fhrp && p.fhrp.csoportok.some((g) => g.proto === 'vrrp' && !g.v3))) {
        ctx.kiir('% Remove the VRRPv2 groups first');
        return;
      }
      r.vrrpV3 = true;
      valt(ctx);
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, FHRP, w('version', 'Verzió'), VRRP, w('v3', 'VRRPv3')],
    vegrehajt(ctx) {
      const r = ctx.eszkoz;
      for (const p of r.portok) if (p.fhrp) p.fhrp.csoportok = p.fhrp.csoportok.filter((g) => !(g.proto === 'vrrp' && g.v3));
      r.vrrpV3 = false;
      valt(ctx);
    },
  },
  {
    modok: ['konfig'],
    szavak: [TRK, trk, w('interface', 'Egy interfész állapota'), { param: 'interfesz', kulcs: 'interfesz', sugo: 'Az interfész' }, w('line-protocol', 'A vonal (line protocol) fent van-e')],
    vegrehajt: (ctx, e) => trackBe(ctx, e.n, { tipus: 'vonal', interfesz: e.interfesz }),
  },
  {
    modok: ['konfig'],
    szavak: [TRK, trk, w('interface', 'Egy interfész állapota'), { param: 'interfesz', kulcs: 'interfesz', sugo: 'Az interfész' }, w('ip', 'IPv4'), w('routing', 'Az interfészen működik-e az IP-forgalomirányítás (van címe és fent van)')],
    vegrehajt: (ctx, e) => trackBe(ctx, e.n, { tipus: 'ip-routing', interfesz: e.interfesz }),
  },
  {
    modok: ['konfig'],
    szavak: [TRK, trk, w('ip', 'IPv4'), w('route', 'Egy útvonal'), { param: 'ipv4', kulcs: 'halozat', sugo: 'A hálózat címe' }, { param: 'ipv4', kulcs: 'maszk', sugo: 'Az alhálózati maszk' },
      w('reachability', 'Az útvonal benne van-e a routing táblában')],
    vegrehajt: (ctx, e) => trackBe(ctx, e.n, { tipus: 'utvonal', csalad: 4, halozat: e.halozat, maszk: e.maszk, hossz: prefixHossz(e.maszk) }),
  },
  {
    modok: ['konfig'],
    szavak: [TRK, trk, w('ipv6', 'IPv6'), w('route', 'Egy útvonal'), { param: 'ipv6-prefix', kulcs: 'cim', sugo: 'Az IPv6-előtag' }, w('reachability', 'Az útvonal benne van-e a routing táblában')],
    vegrehajt: (ctx, e) => trackBe(ctx, e.n, { tipus: 'utvonal', csalad: 6, halozat: e.cim.cim, hossz: e.cim.hossz }),
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, TRK, trk],
    vegrehajt(ctx, { n }) {
      if (ctx.eszkoz.trackek) delete ctx.eszkoz.trackek[n];
      valt(ctx);
    },
  },
];

// ---------------------------------------------------------------------------
// show
// ---------------------------------------------------------------------------

const SHOW = w('show', 'Információk megjelenítése az eszközről');
const BRIEF = w('brief', 'Rövid összefoglaló, csoportonként egy sor');
const IFP = { param: 'interfesz', kulcs: 'interfesz', sugo: 'Csak ez az interfész' };
const lista = (szavak, fn) => ({ modok: EXEC, szavak, lapozhato: true, vegrehajt: (ctx, e) => ctx.kiir(...fn(ctx.eszkoz.halozat, ctx.eszkoz, e)) });

const showParancsok = [
  lista([SHOW, w('standby', 'HSRP-csoportok részletes állapota')], (h, r) => showStandby(h, r)),
  lista([SHOW, w('standby', 'HSRP-csoportok állapota'), BRIEF], (h, r) => showStandbyBrief(h, r)),
  lista([SHOW, w('standby', 'HSRP-csoportok állapota'), IFP], (h, r, e) => showStandby(h, r, e.interfesz)),
  lista([SHOW, w('vrrp', 'VRRP-csoportok részletes állapota')], (h, r) => showVrrp(h, r)),
  lista([SHOW, w('vrrp', 'VRRP-csoportok állapota'), BRIEF], (h, r) => showVrrpBrief(h, r)),
  lista([SHOW, w('vrrp', 'VRRP-csoportok állapota'), IFP], (h, r, e) => showVrrp(h, r, e.interfesz)),
  lista([SHOW, w('glbp', 'GLBP-csoportok részletes állapota')], (h, r) => showGlbp(h, r)),
  lista([SHOW, w('glbp', 'GLBP-csoportok állapota'), BRIEF], (h, r) => showGlbpBrief(h, r)),
  lista([SHOW, w('glbp', 'GLBP-csoportok állapota'), IFP], (h, r, e) => showGlbp(h, r, e.interfesz)),
  lista([SHOW, w('track', 'A követett objektumok állapota')], (h, r) => showTrack(r)),
  lista([SHOW, w('track', 'Egy követett objektum állapota'), szam('n', 1, 1000, 'A track-objektum száma')], (h, r, e) => showTrack(r, e.n)),
];

export const fhrpParancsok = [...hsrp, ...vrrp, ...vrrpV3Parancsok, ...glbp, ...globalis, ...showParancsok];
