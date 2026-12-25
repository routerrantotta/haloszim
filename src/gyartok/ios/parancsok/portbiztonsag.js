/**
 * Port security parancsok (v0.28, Cisco switch):
 *   switchport port-security [maximum <n> | violation protect|restrict|shutdown | mac-address <mac> |
 *     mac-address sticky [<mac>] | aging time <perc> | aging type absolute|inactivity]   (és a „no” alakok)
 *   errdisable recovery cause psecure-violation
 *   clear port-security all|sticky|dynamic|configured [interface <port>]
 *   show port-security [interface <port> | address], show interfaces status err-disabled,
 *   show running-config interface <port>
 */

import { SZO } from './alap.js';
import { portKeres } from '../../../modell/switch.js';
import { ps, psCimek, psSzinkron, psHelyreallitasUtemez } from '../../../mag/portbiztonsag.js';
import {
  showPortSecurity, showPortSecurityPort, showPortSecurityCimek, showErrDisabled, showRunningPort,
} from '../kimenetek/portbiztonsag.js';

const EXEC = ['felhasznalo', 'priv'];
const IF = ['konfig-if', 'konfig-if-tartomany'];
const SHOW = { szo: 'show', sugo: 'Információk megjelenítése az eszközről' };
const SWP = { szo: 'switchport', sugo: 'A port kapcsolási (2. rétegű) beállításai' };
const PS = { szo: 'port-security', sugo: 'Port security: hány és melyik MAC-cím használhatja a portot' };
const MACADDR = { szo: 'mac-address', sugo: 'Engedélyezett (biztonságos) MAC-cím' };
const STICKY = { szo: 'sticky', sugo: 'A megtanult címek bekerülnek a futó konfigurációba' };
const MACPAR = { param: 'mac', kulcs: 'mac', sugo: 'MAC-cím, pl. 0200.0000.000a' };
const MAXIMUM = { szo: 'maximum', sugo: 'Legfeljebb hány MAC-cím engedett a porton' };
const VIOLATION = { szo: 'violation', sugo: 'Mi történjen sértés esetén' };
const AGING = { szo: 'aging', sugo: 'A megtanult címek elévülése' };
const TIME = { szo: 'time', sugo: 'Elévülési idő percben' };
const TYPE = { szo: 'type', sugo: 'Honnan számít az idő' };
const IFACE = { param: 'interfesz', kulcs: 'interfesz', sugo: 'Az interfész neve' };

const portok = (ctx) => ctx.kontextus.portok.map((n) => portKeres(ctx.eszkoz, n)).filter((p) => p && !p.logikai && !p.virtualis);

/** A kiválasztott portokon fn(port, beallitas), utána a MAC-tábla egyeztetése. */
function portokon(ctx, fn) {
  for (const p of portok(ctx)) {
    fn(p, ps(p));
    psSzinkron(ctx.eszkoz, p);
  }
}

/** Van-e már ilyen biztonságos cím egy másik porton. */
function foglalt(sw, port, mac) {
  return sw.portok.some((p) => p !== port && p.ps && p.ps.cimek.some((a) => a.mac === mac));
}

function cimFelvesz(ctx, mac, tipus) {
  for (const p of portok(ctx)) {
    const c = ps(p);
    if (foglalt(ctx.eszkoz, p, mac)) {
      ctx.kiir(`Found duplicate mac-address ${mac.replace(/(.{4})(?=.)/g, '$1.')}.`);
      continue;
    }
    const van = c.cimek.find((a) => a.mac === mac);
    if (van) van.tipus = tipus;
    else {
      if (psCimek(ctx.eszkoz, p).length >= c.max) {
        ctx.kiir('Total secure mac-addresses on interface has reached maximum limit.');
        continue;
      }
      const ido = ctx.eszkoz.halozat ? ctx.eszkoz.halozat.ora.ido : 0;
      c.cimek.push({ mac, vlan: 0, tipus, ido, latott: ido });
    }
    psSzinkron(ctx.eszkoz, p);
  }
}

const parancs = (szavak, vegrehajt, tovabbi = {}) => ({ modok: IF, szavak, vegrehajt, ...tovabbi });
const nem = (szavak, vegrehajt) => parancs([SZO.no, ...szavak], vegrehajt);

const interfeszParancsok = [
  parancs([SWP, PS], (ctx) => {
    for (const p of portok(ctx)) {
      if (p.routed || (p.mod !== 'access' && p.mod !== 'trunk')) {
        ctx.kiir(`Command rejected: ${p.nev} is a dynamic port.`);
        continue;
      }
      ps(p).be = true;
      psSzinkron(ctx.eszkoz, p);
    }
  }),
  nem([SWP, PS], (ctx) => portokon(ctx, (p, c) => {
    c.be = false;
    c.cimek = c.cimek.filter((a) => a.tipus !== 'dynamic');
  })),
  parancs([SWP, PS, MAXIMUM, { param: 'szam', kulcs: 'n', min: 1, max: 8192, sugo: 'A címek száma' }], (ctx, { n }) => portokon(ctx, (p, c) => {
    if (n < psCimek(ctx.eszkoz, p).length) ctx.kiir('Maximum is less than number of secured mac-addresses, please clear some first.');
    else c.max = n;
  })),
  nem([SWP, PS, MAXIMUM], (ctx) => portokon(ctx, (p, c) => { c.max = 1; })),
  ...[['protect', 'A keret eldobása csendben'], ['restrict', 'Eldobás, naplóüzenet és számláló'], ['shutdown', 'A port letiltása (err-disabled) – gyári érték']]
    .map(([mod, sugo]) => parancs([SWP, PS, VIOLATION, { szo: mod, sugo }], (ctx) => portokon(ctx, (p, c) => { c.mod = mod; }))),
  nem([SWP, PS, VIOLATION], (ctx) => portokon(ctx, (p, c) => { c.mod = 'shutdown'; })),
  parancs([SWP, PS, MACADDR, STICKY], (ctx) => portokon(ctx, (p, c) => {
    c.sticky = true;
    for (const a of c.cimek) if (a.tipus === 'dynamic') a.tipus = 'sticky';
  })),
  nem([SWP, PS, MACADDR, STICKY], (ctx) => portokon(ctx, (p, c) => {
    c.sticky = false;
    for (const a of c.cimek) if (a.tipus === 'sticky') a.tipus = 'dynamic';
  })),
  parancs([SWP, PS, MACADDR, STICKY, MACPAR], (ctx, { mac }) => {
    if (portok(ctx).some((p) => !ps(p).sticky)) {
      ctx.kiir('Command rejected: enable sticky learning first (switchport port-security mac-address sticky).');
      return;
    }
    cimFelvesz(ctx, mac, 'sticky');
  }),
  nem([SWP, PS, MACADDR, STICKY, MACPAR], (ctx, { mac }) => portokon(ctx, (p, c) => { c.cimek = c.cimek.filter((a) => !(a.mac === mac && a.tipus === 'sticky')); })),
  parancs([SWP, PS, MACADDR, MACPAR], (ctx, { mac }) => cimFelvesz(ctx, mac, 'configured')),
  nem([SWP, PS, MACADDR, MACPAR], (ctx, { mac }) => portokon(ctx, (p, c) => { c.cimek = c.cimek.filter((a) => !(a.mac === mac && a.tipus === 'configured')); })),
  parancs([SWP, PS, AGING, TIME, { param: 'szam', kulcs: 'perc', min: 0, max: 1440, sugo: 'Perc (0 = nincs elévülés)' }],
    (ctx, { perc }) => portokon(ctx, (p, c) => { c.agingIdo = perc; })),
  nem([SWP, PS, AGING, TIME], (ctx) => portokon(ctx, (p, c) => { c.agingIdo = 0; })),
  ...[['absolute', 'A megtanulástól számít'], ['inactivity', 'Az utolsó forgalomtól számít']]
    .map(([tipus, sugo]) => parancs([SWP, PS, AGING, TYPE, { szo: tipus, sugo }], (ctx) => portokon(ctx, (p, c) => { c.agingTipus = tipus; }))),
  nem([SWP, PS, AGING, TYPE], (ctx) => portokon(ctx, (p, c) => { c.agingTipus = 'absolute'; })),
];

const ERRD = { szo: 'errdisable', sugo: 'Err-disable (hiba miatt letiltott port) beállításai' };
const RECOVERY = { szo: 'recovery', sugo: 'Automatikus helyreállítás' };
const CAUSE = { szo: 'cause', sugo: 'Melyik hiba után álljon helyre' };
const PSV = { szo: 'psecure-violation', sugo: 'Port security sértés' };

const globalis = [
  {
    modok: ['konfig'],
    szavak: [ERRD, RECOVERY, CAUSE, PSV],
    vegrehajt(ctx) {
      ctx.eszkoz.psRecovery = true;
      for (const p of ctx.eszkoz.portok) psHelyreallitasUtemez(ctx.eszkoz, p);
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, ERRD, RECOVERY, CAUSE, PSV],
    vegrehajt(ctx) { ctx.eszkoz.psRecovery = false; },
  },
];

const CLEAR = { szo: 'clear', sugo: 'Táblák és számlálók törlése' };
const torlesek = [['all', null], ['configured', 'configured'], ['dynamic', 'dynamic'], ['sticky', 'sticky']].flatMap(([szo, tipus]) =>
  [false, true].map((porttal) => ({
    modok: ['priv'],
    szavak: [CLEAR, PS, { szo, sugo: 'Melyik fajta biztonságos címek törlődjenek' }, ...(porttal ? [{ szo: 'interface', sugo: 'Csak egy porton' }, IFACE] : [])],
    vegrehajt(ctx, { interfesz }) {
      for (const p of ctx.eszkoz.portok) {
        if (!p.ps || (porttal && p.nev !== interfesz)) continue;
        p.ps.cimek = p.ps.cimek.filter((a) => tipus !== null && a.tipus !== tipus);
        psSzinkron(ctx.eszkoz, p);
      }
    },
  })));

const mutat = (szavak, fn, modok = EXEC) => ({ modok, szavak, lapozhato: true, vegrehajt(ctx, v) { ctx.kiir(...fn(ctx.eszkoz, v.interfesz)); } });

const showk = [
  mutat([SHOW, PS], showPortSecurity),
  mutat([SHOW, PS, { szo: 'interface', sugo: 'Egy port részletei' }, IFACE], showPortSecurityPort),
  mutat([SHOW, PS, { szo: 'address', sugo: 'A biztonságos MAC-címek' }], showPortSecurityCimek),
  mutat([SHOW, { szo: 'interfaces', sugo: 'Az interfészek (portok) állapota' }, { szo: 'status', sugo: 'Összefoglaló: portonként állapot, VLAN, sebesség' },
    { szo: 'err-disabled', sugo: 'Csak a hiba miatt letiltott portok' }], showErrDisabled),
  mutat([SHOW, { szo: 'running-config', sugo: 'Az éppen futó (érvényes) konfiguráció' }, { szo: 'interface', sugo: 'Egy port beállításai' }, IFACE], showRunningPort, ['priv']),
];

export const portBiztonsagParancsok = [...interfeszParancsok, ...globalis, ...torlesek, ...showk];
