/**
 * Hozzáférési listák (ACL) a routeren – IOS-szerű parancsok:
 *
 *   access-list <1-99|1300-1999> permit|deny <feladó> [log]           számozott standard ACL (egy sor a végére)
 *   access-list <100-199|2000-2699> permit|deny <protokoll> …          számozott kiterjesztett ACL
 *   access-list <N> remark <szöveg>                                     megjegyzés
 *   no access-list <N> […]                                              FIGYELEM: az EGÉSZ listát törli (mint a valódi eszközön)
 *   ip access-list standard|extended <NÉV|szám>                         nevesített (vagy számozott) ACL szerkesztése
 *     → (config-std-nacl)# / (config-ext-nacl)#:  [sorszám] permit|deny …, [sorszám] remark …, no <sorszám>, no permit|deny …
 *   no ip access-list standard|extended <NÉV>
 *   ip access-list resequence <NÉV> <kezdet> <lépés>
 *   interface …: ip access-group <NÉV|szám> in|out, no ip access-group [<NÉV>] in|out
 *   line vty <0-15> [<0-15>] → (config-line)#: access-class <NÉV> in, no access-class <NÉV> in,
 *     transport input telnet|ssh|all|none, login, password <jelszó>
 *   exec: show access-lists [NÉV], show ip access-lists [NÉV], show ip interface [<interfész>], clear access-list counters [NÉV]
 *
 * A működés (a csomagok szűrése): mag/tuzfal.js és mag/router.js. A hibaüzenetek formája a valódi eszközt
 * követi (docs/forrasok.md), a súgószövegek saját szövegek.
 */

import '../acl-nyelvtan.js';
import { aceSzoveg, aceAzonos } from '../acl-nyelvtan.js';
import { SZO } from './alap.js';
import { routerPort } from '../../../modell/router.js';
import { l3Portok } from '../../../mag/l3.js';
import { ipSzam } from '../../../mag/ip.js';
import { portFent } from '../../../mag/utvonal.js';
import { bizt, jelszoSzoveg, vonalSorok } from '../biztonsag.js';

const EXEC = ['felhasznalo', 'priv'];
const IF_MODOK = ['konfig-if', 'konfig-if-tartomany'];
const NACL = ['konfig-std-nacl', 'konfig-ext-nacl'];

const ACCESS_LIST = { szo: 'access-list', sugo: 'Számozott hozzáférési lista (ACL) sorának felvétele' };
const IP = { szo: 'ip', sugo: 'IPv4-beállítások' };
const PERMIT = { szo: 'permit', sugo: 'Engedélyező sor: az illeszkedő csomag átmehet' };
const DENY = { szo: 'deny', sugo: 'Tiltó sor: az illeszkedő csomagot eldobja' };
const REMARK = { szo: 'remark', sugo: 'Megjegyzés (nem szabály, a döntésben nem számít)' };
const SOR_STD = { param: 'acl-std', kulcs: 'ace', sugo: 'A feladó' };
const SOR_EXT = { param: 'acl-ext', kulcs: 'ace', sugo: 'A protokoll' };
const MEGJEGYZES = { param: 'sor', kulcs: 'szoveg', nev: 'LINE', sugo: 'A megjegyzés szövege (legfeljebb 100 karakter)' };

const SZAM_STD = [{ min: 1, max: 99 }, { min: 1300, max: 1999 }];
const SZAM_EXT = [{ min: 100, max: 199 }, { min: 2000, max: 2699 }];

/** A számozott ACL fajtája a száma szerint. */
export function aclFajtaSzambol(n) {
  if ((n >= 1 && n <= 99) || (n >= 1300 && n <= 1999)) return 'standard';
  if ((n >= 100 && n <= 199) || (n >= 2000 && n <= 2699)) return 'extended';
  return null;
}

function aclok(r) {
  if (!r.acl) r.acl = {};
  return r.acl;
}

function valtozott(ctx) {
  if (ctx.eszkoz.halozat) ctx.eszkoz.halozat.esemeny({ tipus: 'allapot' });
}

/** A lista egy sorának „következő” sorszáma: a legnagyobb + 10. */
function kovetkezoSorszam(acl) {
  const max = Math.max(0, ...acl.sorok.filter((s) => s.muvelet !== 'remark').map((s) => s.sorszam));
  return max + 10;
}

/** Új ACL (vagy a meglévő), a fajta ellenőrzésével. */
function aclKeres(ctx, nev, tipus, { letrehoz = true } = {}) {
  const a = aclok(ctx.eszkoz);
  const l = a[nev];
  if (l) {
    if (l.tipus !== tipus) {
      ctx.kiir(`% A named ${l.tipus} IP access list with this name already exists`);
      return null;
    }
    return l;
  }
  if (!letrehoz) return null;
  const uj = { tipus, szamozott: /^\d+$/.test(nev), sorok: [] };
  a[nev] = uj;
  return uj;
}

/**
 * Egy sor felvétele a listába. Sorszám nélkül a végére (legnagyobb + 10); sorszámmal a helyére.
 * A standard ACL-ben egy host-sort nem lehet egy olyan sor mögé tenni, amely őt már lefedi.
 */
function sorFelvesz(ctx, acl, ace, sorszam = null) {
  if (ace.muvelet === 'remark') {
    acl.sorok.push({ muvelet: 'remark', szoveg: ace.szoveg, sorszam: null });
    return true;
  }
  const szam = sorszam === null ? kovetkezoSorszam(acl) : sorszam;
  if (acl.sorok.some((s) => s.sorszam === szam)) {
    ctx.kiir('% Duplicate sequence number');
    return false;
  }
  if (acl.sorok.some((s) => s.muvelet !== 'remark' && aceAzonos(s, ace))) {
    // A valódi eszköz ugyanazt a sort másodszor nem veszi fel (csendben kihagyja).
    return true;
  }
  if (acl.tipus === 'standard' && ace.forras.wc === 0) {
    const fedo = acl.sorok.find((s) => s.muvelet !== 'remark' && s.sorszam < szam && s.forras.wc !== 0
      && ((ace.forras.cim ^ s.forras.cim) & ~s.forras.wc) >>> 0 === 0);
    if (fedo) {
      ctx.kiir(`% Access rule can't be configured at higher sequence num as it is part of the existing rule at sequence num ${fedo.sorszam}`);
      return false;
    }
  }
  const uj = { ...ace, sorszam: szam, talalat: 0 };
  // A helye: az első nagyobb sorszámú sor (és az előtte álló megjegyzések) elé.
  let hely = acl.sorok.findIndex((s) => s.muvelet !== 'remark' && s.sorszam > szam);
  if (hely < 0) hely = acl.sorok.length;
  else while (hely > 0 && acl.sorok[hely - 1].muvelet === 'remark') hely--;
  acl.sorok.splice(hely, 0, uj);
  return true;
}

/** Az ACL-t használó helyek (interfészek, VTY, ZBF class-map) – a show ip interface és a magyarázatok kedvéért. */
export function aclHasznalat(r, nev) {
  const hol = [];
  for (const p of l3Portok(r)) {
    if (p.aclBe === nev) hol.push(`${p.nev} in`);
    if (p.aclKi === nev) hol.push(`${p.nev} out`);
  }
  if (r.vty && r.vty.accessClass === nev) hol.push('line vty');
  return hol;
}

// ---------------------------------------------------------------------------
// Konfigurációs parancsok
// ---------------------------------------------------------------------------

function szamozottSor(tipus, rng, muvelet) {
  const szo = muvelet === 'permit' ? PERMIT : DENY;
  return {
    modok: ['konfig'],
    szavak: [ACCESS_LIST, { param: 'szam', kulcs: 'n', min: rng.min, max: rng.max, sugo: tipus === 'standard' ? 'Standard ACL száma' : 'Kiterjesztett ACL száma' },
      szo, tipus === 'standard' ? SOR_STD : SOR_EXT],
    vegrehajt(ctx, { n, ace }) {
      const acl = aclKeres(ctx, String(n), tipus);
      if (!acl) return;
      sorFelvesz(ctx, acl, { ...ace, muvelet });
      valtozott(ctx);
    },
  };
}

function szamozottRemark(tipus, rng) {
  return {
    modok: ['konfig'],
    szavak: [ACCESS_LIST, { param: 'szam', kulcs: 'n', min: rng.min, max: rng.max, sugo: tipus === 'standard' ? 'Standard ACL száma' : 'Kiterjesztett ACL száma' },
      REMARK, MEGJEGYZES],
    vegrehajt(ctx, { n, szoveg }) {
      const acl = aclKeres(ctx, String(n), tipus);
      if (!acl) return;
      sorFelvesz(ctx, acl, { muvelet: 'remark', szoveg: szoveg.slice(0, 100) });
    },
  };
}

/** A „no access-list N …” – bármi jön utána, az egész lista törlődik (a valódi eszközön is így van!). */
function aclTorles(rng) {
  const szam = { param: 'szam', kulcs: 'n', min: rng.min, max: rng.max, sugo: 'Az ACL száma (az egész lista törlődik!)' };
  const fn = (ctx, { n }) => {
    delete aclok(ctx.eszkoz)[String(n)];
    valtozott(ctx);
  };
  return [
    { modok: ['konfig'], szavak: [SZO.no, ACCESS_LIST, szam], vegrehajt: fn },
    { modok: ['konfig'], szavak: [SZO.no, ACCESS_LIST, szam, { param: 'sor', kulcs: 'maradek', nev: 'LINE', sugo: 'A sor (figyelem: az egész lista törlődik)' }], vegrehajt: fn },
  ];
}

const STANDARD = { szo: 'standard', sugo: 'Standard ACL: csak a feladó címét vizsgálja' };
const EXTENDED = { szo: 'extended', sugo: 'Kiterjesztett ACL: protokoll, feladó, címzett, portok' };
const ACL_NEV = { param: 'szo', kulcs: 'nev', nev: 'WORD', sugo: 'Az ACL neve (vagy a száma)' };

function nevesitettBelep(tipus) {
  return {
    modok: ['konfig'],
    szavak: [IP, { szo: 'access-list', sugo: 'Nevesített (vagy számozott) ACL szerkesztése' }, tipus === 'standard' ? STANDARD : EXTENDED, ACL_NEV],
    vegrehajt(ctx, { nev }) {
      if (/^\d+$/.test(nev) && aclFajtaSzambol(Number(nev)) !== tipus) {
        ctx.kiir(`% Invalid access list name.`);
        return;
      }
      const acl = aclKeres(ctx, nev, tipus);
      if (!acl) return;
      ctx.modValt(tipus === 'standard' ? 'konfig-std-nacl' : 'konfig-ext-nacl', { acl: nev });
    },
  };
}

function nevesitettTorol(tipus) {
  return {
    modok: ['konfig'],
    szavak: [SZO.no, IP, { szo: 'access-list', sugo: 'ACL törlése' }, tipus === 'standard' ? STANDARD : EXTENDED, ACL_NEV],
    vegrehajt(ctx, { nev }) {
      const a = aclok(ctx.eszkoz);
      if (a[nev] && a[nev].tipus === tipus) delete a[nev];
      valtozott(ctx);
    },
  };
}

/** Az aktuálisan szerkesztett lista (a mód kontextusából). */
function szerkesztett(ctx) {
  return aclok(ctx.eszkoz)[ctx.kontextus.acl];
}

function naclSor(tipusMod, muvelet, sorszamos) {
  const standard = tipusMod === 'konfig-std-nacl';
  const szavak = [];
  if (sorszamos) szavak.push({ param: 'szam', kulcs: 'sorszam', min: 1, max: 2147483647, sugo: 'A sor sorszáma (ide kerül a listában)' });
  szavak.push(muvelet === 'permit' ? PERMIT : DENY, standard ? SOR_STD : SOR_EXT);
  return {
    modok: [tipusMod],
    szavak,
    vegrehajt(ctx, { sorszam, ace }) {
      const acl = szerkesztett(ctx);
      if (!acl) return;
      sorFelvesz(ctx, acl, { ...ace, muvelet }, sorszam === undefined ? null : sorszam);
      valtozott(ctx);
    },
  };
}

function naclNoSor(tipusMod, muvelet) {
  const standard = tipusMod === 'konfig-std-nacl';
  return {
    modok: [tipusMod],
    szavak: [SZO.no, muvelet === 'permit' ? PERMIT : DENY, standard ? SOR_STD : SOR_EXT],
    vegrehajt(ctx, { ace }) {
      const acl = szerkesztett(ctx);
      if (!acl) return;
      acl.sorok = acl.sorok.filter((s) => !(s.muvelet === muvelet && aceAzonos(s, { ...ace, muvelet })));
      valtozott(ctx);
    },
  };
}

const naclParancsok = [];
for (const m of NACL) {
  for (const muvelet of ['permit', 'deny']) {
    naclParancsok.push(naclSor(m, muvelet, false), naclSor(m, muvelet, true), naclNoSor(m, muvelet));
  }
}
naclParancsok.push(
  {
    modok: NACL,
    szavak: [REMARK, MEGJEGYZES],
    vegrehajt(ctx, { szoveg }) {
      const acl = szerkesztett(ctx);
      if (acl) sorFelvesz(ctx, acl, { muvelet: 'remark', szoveg: szoveg.slice(0, 100) });
    },
  },
  {
    modok: NACL,
    szavak: [{ param: 'szam', kulcs: 'sorszam', min: 1, max: 2147483647, sugo: 'A sor sorszáma' }, REMARK, MEGJEGYZES],
    vegrehajt(ctx, { szoveg }) {
      const acl = szerkesztett(ctx);
      if (acl) sorFelvesz(ctx, acl, { muvelet: 'remark', szoveg: szoveg.slice(0, 100) });
    },
  },
  {
    modok: NACL,
    szavak: [SZO.no, { param: 'szam', kulcs: 'sorszam', min: 1, max: 2147483647, sugo: 'A törlendő sor sorszáma' }],
    vegrehajt(ctx, { sorszam }) {
      const acl = szerkesztett(ctx);
      if (!acl) return;
      acl.sorok = acl.sorok.filter((s) => s.sorszam !== sorszam);
      valtozott(ctx);
    },
  },
  {
    modok: NACL,
    szavak: [SZO.no, REMARK, MEGJEGYZES],
    vegrehajt(ctx, { szoveg }) {
      const acl = szerkesztett(ctx);
      if (acl) acl.sorok = acl.sorok.filter((s) => !(s.muvelet === 'remark' && s.szoveg === szoveg));
    },
  },
);

/** ip access-list resequence NÉV kezdet lépés */
const resequence = {
  modok: ['konfig'],
  szavak: [IP, { szo: 'access-list', sugo: 'ACL-beállítások' }, { szo: 'resequence', sugo: 'A lista sorainak újraszámozása' }, ACL_NEV,
    { param: 'szam', kulcs: 'kezdet', min: 1, max: 2147483647, sugo: 'Az első sor új sorszáma' },
    { param: 'szam', kulcs: 'lepes', min: 1, max: 2147483647, sugo: 'A lépésköz' }],
  vegrehajt(ctx, { nev, kezdet, lepes }) {
    const acl = aclok(ctx.eszkoz)[nev];
    if (!acl) {
      ctx.kiir(`% Access list ${nev} does not exist`);
      return;
    }
    let n = kezdet;
    for (const s of acl.sorok) {
      if (s.muvelet === 'remark') continue;
      s.sorszam = n;
      n += lepes;
    }
  },
};

// ---------------------------------------------------------------------------
// Interfész: ip access-group
// ---------------------------------------------------------------------------

function ifPortok(ctx) {
  return ctx.kontextus.portok.map((n) => routerPort(ctx.eszkoz, n)).filter(Boolean);
}

const ACCESS_GROUP = { szo: 'access-group', sugo: 'Hozzáférési lista (ACL) az interfészre, egy irányba' };
const IRANYOK = [
  ['in', { szo: 'in', sugo: 'Bejövő irány: az ide érkező csomagokra (a routing előtt)' }],
  ['out', { szo: 'out', sugo: 'Kimenő irány: az innen távozó csomagokra (a routing után)' }],
];
const ACL_HIVATKOZAS = { param: 'szo', kulcs: 'nev', nev: 'WORD', sugo: 'Az ACL neve vagy száma (1–199, 1300–2699)' };

const accessGroup = IRANYOK.flatMap(([irany, szo]) => [
  {
    modok: IF_MODOK,
    szavak: [IP, ACCESS_GROUP, ACL_HIVATKOZAS, szo],
    vegrehajt(ctx, { nev }) {
      if (/^\d+$/.test(nev) && !aclFajtaSzambol(Number(nev))) {
        ctx.kiir('% Invalid access list name.');
        return;
      }
      for (const p of ifPortok(ctx)) p[irany === 'in' ? 'aclBe' : 'aclKi'] = nev;
      valtozott(ctx);
    },
  },
  {
    modok: IF_MODOK,
    szavak: [SZO.no, IP, ACCESS_GROUP, ACL_HIVATKOZAS, szo],
    vegrehajt(ctx, { nev }) {
      for (const p of ifPortok(ctx)) {
        const mezo = irany === 'in' ? 'aclBe' : 'aclKi';
        if (p[mezo] === nev) p[mezo] = '';
      }
      valtozott(ctx);
    },
  },
  {
    modok: IF_MODOK,
    szavak: [SZO.no, IP, ACCESS_GROUP, szo],
    vegrehajt(ctx) {
      for (const p of ifPortok(ctx)) p[irany === 'in' ? 'aclBe' : 'aclKi'] = '';
      valtozott(ctx);
    },
  },
]);

// ---------------------------------------------------------------------------
// line vty
// ---------------------------------------------------------------------------

function vty(r) {
  if (!r.vty) r.vty = { accessClass: '', transport: 'all' };
  return r.vty;
}

/** Az éppen szerkesztett vonal: a konzol vagy a VTY. */
function vonal(ctx) {
  return ctx.kontextus.vonal === 'con' ? bizt(ctx.eszkoz).con : vty(ctx.eszkoz);
}

const LINE = { szo: 'line', sugo: 'Vonalak (konzol, távoli elérés) beállítása' };
const VTY = { szo: 'vty', sugo: 'A távoli elérés (Telnet, SSH) vonalai' };
const vonalBelep = (ctx, { elso, utolso }) => {
  ctx.modValt('konfig-line', { elso, utolso: utolso === undefined ? elso : utolso });
};
const ACCESS_CLASS = { szo: 'access-class', sugo: 'A bejelentkezők szűrése egy standard ACL-lel' };
const lineParancsok = [
  { modok: ['konfig'], szavak: [LINE, VTY, { param: 'szam', kulcs: 'elso', min: 0, max: 15, sugo: 'Az első vonal száma' }], vegrehajt: vonalBelep },
  {
    modok: ['konfig'],
    szavak: [LINE, VTY, { param: 'szam', kulcs: 'elso', min: 0, max: 15, sugo: 'Az első vonal száma' },
      { param: 'szam', kulcs: 'utolso', min: 1, max: 15, sugo: 'Az utolsó vonal száma' }],
    vegrehajt: vonalBelep,
  },
  {
    modok: ['konfig-line'],
    szavak: [ACCESS_CLASS, ACL_HIVATKOZAS, { szo: 'in', sugo: 'A vonalra bejelentkezők szűrése' }],
    vegrehajt(ctx, { nev }) {
      vty(ctx.eszkoz).accessClass = nev;
    },
  },
  {
    modok: ['konfig-line'],
    szavak: [SZO.no, ACCESS_CLASS, ACL_HIVATKOZAS, { szo: 'in', sugo: 'A vonalra bejelentkezők szűrése' }],
    vegrehajt(ctx) {
      vty(ctx.eszkoz).accessClass = '';
    },
  },
  ...[['all', 'Minden protokoll (Telnet és SSH)'], ['none', 'Semmilyen távoli bejelentkezés'], ['ssh', 'Csak SSH'], ['telnet', 'Csak Telnet']].map(([m, sugo]) => ({
    modok: ['konfig-line'],
    szavak: [{ szo: 'transport', sugo: 'A vonal protokolljai' }, { szo: 'input', sugo: 'Milyen protokollal lehet bejelentkezni' }, { szo: m, sugo }],
    vegrehajt(ctx) {
      vonal(ctx).transport = m;
    },
  })),
  {
    modok: ['konfig-line'],
    szavak: [{ szo: 'transport', sugo: 'A vonal protokolljai' }, { szo: 'input', sugo: 'Milyen protokollal lehet bejelentkezni' },
      { szo: 'telnet', sugo: 'Telnet' }, { szo: 'ssh', sugo: 'és SSH' }],
    vegrehajt(ctx) {
      vonal(ctx).transport = 'telnet ssh';
    },
  },
  {
    modok: ['konfig-line'],
    szavak: [{ szo: 'login', sugo: 'Bejelentkezés jelszóval' }],
    vegrehajt(ctx) {
      vonal(ctx).login = 'line';
    },
  },
  {
    modok: ['konfig-line'],
    szavak: [{ szo: 'login', sugo: 'Bejelentkezés' }, { szo: 'local', sugo: 'A helyi felhasználókkal (username …)' }],
    vegrehajt(ctx) {
      vonal(ctx).login = 'local';
    },
  },
  {
    modok: ['konfig-line'],
    szavak: [{ szo: 'password', sugo: 'A vonal jelszava' }, { param: 'szo', kulcs: 'jelszo', nev: 'LINE', sugo: 'A jelszó' }],
    vegrehajt(ctx, { jelszo }) {
      const min = bizt(ctx.eszkoz).minHossz;
      if (jelszo.length < min) return ctx.kiir(`% Password too short - must be at least ${min} characters. Password configuration failed`);
      vonal(ctx).jelszo = jelszo;
    },
  },
];

// ---------------------------------------------------------------------------
// show access-lists, show ip interface, clear access-list counters
// ---------------------------------------------------------------------------

/** A show access-lists kimenete (egy lista vagy mind). */
export function showAccessLists(r, nev = null) {
  const a = r.acl || {};
  const nevek = nev ? (a[nev] ? [nev] : []) : Object.keys(a).sort((x, y) => {
    const nx = /^\d+$/.test(x);
    const ny = /^\d+$/.test(y);
    if (nx && ny) return Number(x) - Number(y);
    if (nx !== ny) return nx ? -1 : 1;
    return x.localeCompare(y);
  });
  const s = [];
  for (const n of nevek) {
    const acl = a[n];
    const standard = acl.tipus === 'standard';
    s.push(`${standard ? 'Standard' : 'Extended'} IP access list ${n}`);
    let sorok = acl.sorok.filter((x) => x.muvelet !== 'remark');
    // A standard listában a host-sorokat az IOS előre sorolja (a döntés ettől nem változik).
    if (standard) sorok = [...sorok.filter((x) => x.forras.wc === 0), ...sorok.filter((x) => x.forras.wc !== 0)];
    for (const ace of sorok) {
      s.push(`    ${ace.sorszam} ${aceSzoveg(ace, standard, 'show')}${ace.talalat ? ` (${ace.talalat} match${ace.talalat === 1 ? '' : 'es'})` : ''}`);
    }
  }
  return s;
}

/** Az ACL-ek a running-configban (számozott: access-list N …; nevesített: ip access-list … blokk). */
export function aclKonfigSorok(r) {
  const a = r.acl || {};
  const s = [];
  const nevesitett = Object.keys(a).filter((n) => !a[n].szamozott).sort();
  for (const n of nevesitett) {
    const acl = a[n];
    const standard = acl.tipus === 'standard';
    s.push(`ip access-list ${acl.tipus} ${n}`);
    for (const ace of acl.sorok) s.push(` ${aceSzoveg(ace, standard)}`);
  }
  if (nevesitett.length) s.push('!');
  const szamozott = Object.keys(a).filter((n) => a[n].szamozott).sort((x, y) => Number(x) - Number(y));
  for (const n of szamozott) {
    const acl = a[n];
    for (const ace of acl.sorok) s.push(`access-list ${n} ${aceSzoveg(ace, acl.tipus === 'standard')}`);
  }
  if (szamozott.length) s.push('!');
  return s;
}

/** A running-config line vty része. */
export function vtyKonfigSorok(r) {
  const v = r.vty || { accessClass: '', transport: 'all' };
  const s = ['line vty 0 4'];
  if (v.accessClass) s.push(` access-class ${v.accessClass} in`);
  if (r.biztonsag) s.push(...vonalSorok(r, r.biztonsag.vty));
  if (v.jelszo) s.push(` password ${jelszoSzoveg(r, v.jelszo)}`);
  s.push(v.login === 'local' ? ' login local' : ' login');
  if (v.transport !== 'all') s.push(` transport input ${v.transport}`);
  return s;
}

function ifAllapot(p) {
  if (p.leallitva) return 'administratively down';
  return portFent(p) ? 'up' : 'down';
}

/** show ip interface [<interfész>] – rövidített, a szűrésről szóló sorokkal. */
export function showIpInterface(r, nev = null) {
  const portok = l3Portok(r).filter((p) => !nev || p.nev === nev);
  const s = [];
  for (const p of portok) {
    s.push(`${p.nev} is ${ifAllapot(p)}, line protocol is ${portFent(p) ? 'up' : 'down'}`);
    if (!p.ip) {
      s.push('  Internet protocol processing disabled');
      continue;
    }
    const h = prefixH(p.maszk);
    s.push(`  Internet address is ${p.ip}/${h}`, '  Broadcast address is 255.255.255.255', p.dhcpKliens ? '  Address determined by DHCP' : '  Address determined by setup command',
      `  MTU is ${p.mtu || 1500} bytes`,
      ...(p.helperek && p.helperek.length ? p.helperek.map((x) => `  Helper address is ${x}`) : ['  Helper address is not set']),
      '  Directed broadcast forwarding is disabled',
      '  Outgoing Common access list is not set ', `  Outgoing access list is ${p.aclKi || 'not set'}`,
      '  Inbound Common access list is not set ', `  Inbound  access list is ${p.aclBe || 'not set'}`,
      '  Proxy ARP is enabled', '  Local Proxy ARP is disabled', '  Security level is default', '  Split horizon is enabled',
      '  ICMP redirects are always sent', '  ICMP unreachables are always sent', '  ICMP mask replies are never sent',
      '  IP fast switching is enabled', '  IP Flow switching is disabled', '  IP CEF switching is enabled');
  }
  return s;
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

const SHOW = { szo: 'show', sugo: 'Információk megjelenítése az eszközről' };
const ACCESS_LISTS = { szo: 'access-lists', sugo: 'A hozzáférési listák (ACL) és a sorok találatszámlálói' };
const lista = (szavak, fn) => ({ modok: EXEC, szavak, lapozhato: true, vegrehajt: (ctx, e) => ctx.kiir(...fn(ctx.eszkoz, e)) });

const showParancsok = [
  lista([SHOW, ACCESS_LISTS], (r) => showAccessLists(r)),
  lista([SHOW, ACCESS_LISTS, { param: 'szo', kulcs: 'nev', nev: 'WORD', sugo: 'Egy ACL neve vagy száma' }], (r, e) => showAccessLists(r, e.nev)),
  lista([SHOW, IP, ACCESS_LISTS], (r) => showAccessLists(r)),
  lista([SHOW, IP, ACCESS_LISTS, { param: 'szo', kulcs: 'nev', nev: 'WORD', sugo: 'Egy ACL neve vagy száma' }], (r, e) => showAccessLists(r, e.nev)),
  lista([SHOW, IP, { szo: 'interface', sugo: 'Az interfészek IP-beállításai' }], (r) => showIpInterface(r)),
  lista([SHOW, IP, { szo: 'interface', sugo: 'Az interfészek IP-beállításai' }, { param: 'interfesz', kulcs: 'interfesz', sugo: 'Az interfész neve' }],
    (r, e) => showIpInterface(r, e.interfesz)),
  {
    modok: ['priv'],
    szavak: [{ szo: 'clear', sugo: 'Törlés (táblák, számlálók)' }, { szo: 'access-list', sugo: 'ACL-ek' }, { szo: 'counters', sugo: 'A találatszámlálók nullázása' }],
    vegrehajt(ctx) {
      for (const acl of Object.values(ctx.eszkoz.acl || {})) for (const s of acl.sorok) s.talalat = 0;
    },
  },
  {
    modok: ['priv'],
    szavak: [{ szo: 'clear', sugo: 'Törlés (táblák, számlálók)' }, { szo: 'access-list', sugo: 'ACL-ek' }, { szo: 'counters', sugo: 'A találatszámlálók nullázása' },
      { param: 'szo', kulcs: 'nev', nev: 'WORD', sugo: 'Csak ennek az ACL-nek a számlálói' }],
    vegrehajt(ctx, { nev }) {
      const acl = (ctx.eszkoz.acl || {})[nev];
      if (acl) for (const s of acl.sorok) s.talalat = 0;
    },
  },
];

export const aclParancsok = [
  ...SZAM_STD.flatMap((rng) => [szamozottSor('standard', rng, 'permit'), szamozottSor('standard', rng, 'deny'), szamozottRemark('standard', rng), ...aclTorles(rng)]),
  ...SZAM_EXT.flatMap((rng) => [szamozottSor('extended', rng, 'permit'), szamozottSor('extended', rng, 'deny'), szamozottRemark('extended', rng), ...aclTorles(rng)]),
  nevesitettBelep('standard'), nevesitettBelep('extended'), nevesitettTorol('standard'), nevesitettTorol('extended'), resequence,
  ...naclParancsok,
  ...accessGroup,
  ...lineParancsok,
  ...showParancsok,
];
