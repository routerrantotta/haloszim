/**
 * /interface bonding – a MikroTik link-aggregáció (a Cisco EtherChannel megfelelője), ADATKÉNT leírva.
 *
 *   mode=802.3ad        LACP (szabványos, a Cisco „active/passive” módjával együttműködik)
 *   mode=balance-xor    statikus köteg, egyeztetés nélkül (a Cisco „on” módjának megfelelője)
 *   mode=active-backup  egyetlen aktív link, a többi tartalék (a másik oldalon nem kell beállítás)
 *
 * A bond-interfész a switch `portok` listájában él (`logikai: true`), a tagjai (slaves) a fizikai portok
 * (`csatorna: {po}`); a keretek leképezése a mag/etherchannel.js-ben és a mag/halozat.js-ben van.
 * A bond a bridge-portja lehet (/interface bridge port add interface=bond1 …).
 * A súgószövegek saját megfogalmazások (magyarul), nem a gyártói dokumentáció szövegei.
 */

import { MT_BOND_MODOK, MT_HASH_MODOK, bondLetrehoz, tagokKonfig, csatornaValtozott, poKeres } from '../../mag/etherchannel.js';
import { interfeszKeres, macSzoveg } from '../../modell/mikrotik.js';
import { portValtozott } from '../../mag/halozat.js';

const MOD_SUGO = {
  '802.3ad': 'LACP (IEEE 802.3ad): a két oldal egyeztet, a hibás tagot kiveszi (Cisco: active / passive)',
  'balance-xor': 'statikus köteg, egyeztetés nélkül; a másik oldalon is statikus kell (Cisco: on)',
  'active-backup': 'egyetlen aktív tag, a többi tartalék; a másik oldalon nem kell semmi',
  'balance-rr': 'körforgásos küldés (statikus köteget kér a másik oldalon; sorrendcserét okozhat)',
  'balance-tlb': 'adaptív terheléselosztás küldéskor; a másik oldalon nem kell semmi',
  'balance-alb': 'adaptív terheléselosztás küldéskor és fogadáskor; a másik oldalon nem kell semmi',
  broadcast: 'minden keretet minden tagon elküld (hibatűrés, nem sávszélesség)',
};

const monitorSorok = (parok) => {
  const szel = Math.max(...parok.map(([n]) => n.length));
  return parok.map(([n, v]) => `${n.padStart(szel + 2)}: ${v}`);
};

/** A bond tagjainak (slaves) beállítása: a fizikai portok csatorna-hivatkozása és a bond listája. */
function tagokBeallit(sw, bond, nevek) {
  for (const p of tagokKonfig(sw, bond)) {
    if (!nevek.includes(p.nev)) {
      p.csatorna = null;
      p.csatornaBe = false;
      p.ecAllapot = null;
    }
  }
  bond.bond.slaves = [...nevek];
  for (const n of nevek) {
    const p = sw.portok.find((x) => x.nev === n && !x.logikai);
    if (p) p.csatorna = { po: bond.nev };
  }
}

/** A megadott slave-ek ellenőrzése: csak szabad fizikai port lehet (nem másik bond tagja). */
function tagEllenorzes(sw, bond, nevek) {
  for (const n of nevek) {
    const p = sw.portok.find((x) => x.nev === n && !x.logikai);
    if (!p) return `failure: ${n} is not a physical interface`;
    if (p.csatorna && (!bond || p.csatorna.po !== bond.nev)) return `failure: ${n} is already a slave of ${p.csatorna.po}`;
    if (sw.hidPortok.some((hp) => hp.interfesz === n)) return `failure: ${n} is a bridge port (remove it from the bridge first)`;
  }
  return null;
}

/** A bonding menü. */
export const bondLista = {
  lista: true,
  nevMezo: 'name',
  szekcio: '/interface bonding',
  elemek: (sw) => sw.portok.filter((p) => p.logikai),
  reszletesKiiras: true,
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', mezo: 'nev', sugo: 'A bond-interfész neve', alapNev: 'bond' },
    {
      nev: 'mode', tipus: 'enum', ertekek: MT_BOND_MODOK, alap: 'balance-rr', ertekSugo: MOD_SUGO,
      sugo: 'A bonding üzemmódja (a másik oldal beállításához igazodni kell)',
      olvas: (e) => e.bond.mod,
      ir: (e, v) => { e.bond.mod = v; },
    },
    {
      nev: 'slaves', tipus: 'interfeszLista', fajtak: ['ether'], alap: [], sugo: 'A bond tagjai: a fizikai portok, amelyek együtt egy logikai linket alkotnak',
      olvas: (e) => e.bond.slaves,
      ir: (e, v, sw) => { tagokBeallit(sw, e, v); },
    },
    {
      nev: 'lacp-mode', tipus: 'enum', ertekek: ['active', 'passive'], alap: 'active', sugo: 'LACP: kezdeményez-e (active) vagy csak válaszol (passive)',
      ertekSugo: { active: 'maga kezdeményezi az egyeztetést (gyári)', passive: 'csak válaszol, ha a másik oldal kezdeményez' },
      olvas: (e) => e.bond.lacpMode,
      ir: (e, v) => { e.bond.lacpMode = v; },
    },
    {
      nev: 'lacp-rate', tipus: 'enum', ertekek: ['30secs', '1sec'], alap: '30secs', sugo: 'LACP: milyen gyakran küld LACPDU-t (a gyors = 1 mp)',
      ertekSugo: { '30secs': 'lassú: 30 másodpercenként (gyári)', '1sec': 'gyors: másodpercenként' },
      olvas: (e) => e.bond.lacpRate,
      ir: (e, v) => { e.bond.lacpRate = v; },
    },
    {
      nev: 'transmit-hash-policy', tipus: 'enum', ertekek: MT_HASH_MODOK, alap: 'layer-2', sugo: 'Melyik tagon megy ki egy keret (terheléselosztás)',
      ertekSugo: { 'layer-2': 'MAC-címek alapján (gyári)', 'layer-2-and-3': 'MAC- és IP-címek alapján', 'layer-3-and-4': 'IP-címek és portszámok alapján' },
      olvas: (e) => e.bond.hash,
      ir: (e, v) => { e.bond.hash = v; },
    },
    {
      nev: 'min-links', tipus: 'szam', min: 0, max: 32, alap: 0, sugo: 'Legalább ennyi működő tag kell, különben a bond lekapcsol (0 = nincs korlát)',
      olvas: (e) => e.bond.minLinks,
      ir: (e, v) => { e.bond.minLinks = v; },
    },
    {
      nev: 'primary', tipus: 'szoveg', alap: 'none', sugo: 'active-backup: melyik tag legyen az aktív, ha működik',
      olvas: (e) => e.bond.primary,
      ir: (e, v) => { e.bond.primary = v; },
    },
    { nev: 'comment', tipus: 'szoveg', mezo: 'komment', alap: '', sugo: 'Megjegyzés az elemhez (a listában ;;; után látszik)' },
    {
      nev: 'disabled', tipus: 'bool', alap: false, sugo: 'Le van-e tiltva az elem (yes = nem működik)',
      olvas: (e) => e.leallitva,
      ir: (e, v, sw) => {
        e.leallitva = v;
        portValtozott(sw, e);
        csatornaValtozott(sw, { azonnal: true });
      },
    },
  ],
  zaszlok: [
    { betu: 'X', nev: 'DISABLED', fn: (e) => e.leallitva },
    { betu: 'R', nev: 'RUNNING', fn: (e) => e.fent },
  ],
  utana: (sw) => csatornaValtozott(sw),
  hozzaad(sw, ertekek) {
    let nev = ertekek.name;
    if (!nev) for (let i = 1; !nev || interfeszKeres(sw, nev); i++) nev = `bond${i}`;
    if (interfeszKeres(sw, nev)) return 'failure: already have interface with such name';
    const h = tagEllenorzes(sw, null, ertekek.slaves || []);
    if (h) return h;
    return { elem: bondLetrehoz(sw, nev) };
  },
  modosit(sw, e, ertekek) {
    if (ertekek.name !== undefined && ertekek.name !== e.nev) {
      if (interfeszKeres(sw, ertekek.name)) return 'failure: already have interface with such name';
      // Átnevezés: a tagok és a bridge-portok hivatkozása is követi.
      for (const p of tagokKonfig(sw, e)) p.csatorna.po = ertekek.name;
      for (const hp of sw.hidPortok) if (hp.interfesz === e.nev) hp.interfesz = ertekek.name;
      e.rovid = ertekek.name;
    }
    if (ertekek.slaves !== undefined) {
      const h = tagEllenorzes(sw, e, ertekek.slaves);
      if (h) return h;
    }
    return null;
  },
  torol(sw, e) {
    tagokBeallit(sw, e, []);
    for (const hp of sw.hidPortok.filter((x) => x.interfesz === e.nev)) sw.hidPortok.splice(sw.hidPortok.indexOf(hp), 1);
    sw.portok.splice(sw.portok.indexOf(e), 1);
    delete sw.stp.portok[e.nev];
  },
  oszlopok: [
    { cim: 'NAME', ertek: (e) => e.nev },
    { cim: 'MODE', ertek: (e) => e.bond.mod },
    { cim: 'SLAVES', ertek: (e) => e.bond.slaves.join(',') },
  ],
  reszletek(sw, e) {
    const r = [['name', `"${e.nev}"`], ['mtu', '1500'], ['mac-address', macSzoveg(e.mac)], ['arp', 'enabled'], ['arp-timeout', 'auto'],
      ['slaves', e.bond.slaves.join(',')], ['mode', e.bond.mod], ['primary', e.bond.primary], ['link-monitoring', 'mii'], ['transmit-hash-policy', e.bond.hash]];
    if (e.bond.mod === '802.3ad') r.push(['lacp-rate', e.bond.lacpRate], ['lacp-mode', e.bond.lacpMode]);
    r.push(['min-links', String(e.bond.minLinks)]);
    return r;
  },
  monitor(sw, e) {
    const aktiv = e.tagok.join(',');
    const inaktiv = e.bond.slaves.filter((n) => !e.tagok.includes(n)).join(',');
    const sor = [['mode', e.bond.mod], ['active-ports', aktiv], ['inactive-ports', inaktiv]];
    if (e.bond.mod === '802.3ad') {
      sor.push(['lacp-system-id', macSzoveg(sw.mac)], ['lacp-system-priority', '65535']);
      const elso = tagokKonfig(sw, e).find((p) => p.ecAllapot === 'P');
      const tul = elso && sw.halozat && sw.halozat.kabelVege(sw, elso);
      const partner = tul ? (tul.a.eszkoz === sw && tul.a.port === elso ? tul.b : tul.a) : null;
      sor.push(['partner-system-id', partner ? macSzoveg(partner.eszkoz.mac) : '00:00:00:00:00:00'], ['partner-mac-address', partner ? macSzoveg(partner.eszkoz.mac) : '00:00:00:00:00:00']);
    }
    return monitorSorok(sor);
  },
};

export { poKeres };
