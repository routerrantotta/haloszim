/**
 * EtherChannel-parancsok (Cisco IOS, switch és L3 switch):
 *   interface port-channel N           (az interface parancs hozza létre; no interface port-channel N törli)
 *   channel-group N mode on | active | passive | desirable | auto      (fizikai porton)
 *   no channel-group
 *   port-channel load-balance <mód>    (globális)
 *   port-channel min-links N           (a Port-channel interfészen)
 *   show etherchannel …, show lacp …, show pagp …, test etherchannel load-balance …
 */

import { SZO } from './alap.js';
import { portKeres } from '../../../modell/switch.js';
import { poLetrehoz, poKeres, tagokKonfig, tagProto, protoCsalad, csatornaValtozott, HASH_MODOK, ALAP_HASH } from '../../../mag/etherchannel.js';
import { macTorolPort } from '../../../mag/kapcsolas.js';
import {
  showEtherchannelSummary, showEtherchannelPortChannel, showEtherchannelProtocol, showEtherchannelLoadBalance, showEtherchannelDetail,
  showLacpNeighbor, showLacpInternal, showLacpSysId, showPagpNeighbor, showPagpInternal, probaKimenet,
} from '../kimenetek/etherchannel.js';

const IF_MODOK = ['konfig-if', 'konfig-if-tartomany', 'konfig-if-l3'];
const PO_MODOK = ['konfig-if', 'konfig-if-l3'];
const EXEC = ['felhasznalo', 'priv'];

const CHANNEL_GROUP = { szo: 'channel-group', sugo: 'Port hozzárendelése egy EtherChannel-csoporthoz' };
const SHOW = { szo: 'show', sugo: 'Információk megjelenítése az eszközről' };
const ETHERCHANNEL = { szo: 'etherchannel', sugo: 'Az EtherChannel (összefogott linkek) adatai' };
const SZAM = (kulcs) => ({ param: 'szam', kulcs, min: 1, max: 48, sugo: 'A csatornacsoport száma' });

/** A mód nevei és magyarázatai. */
const MODOK = [
  ['on', 'Statikus köteg: nincs egyeztetés (LACP/PAgP nélkül), a másik oldalon is „on” kell'],
  ['active', 'LACP: maga kezdeményezi az egyeztetést'],
  ['passive', 'LACP: csak válaszol, ha a másik oldal kezdeményez'],
  ['desirable', 'PAgP: maga kezdeményezi az egyeztetést (Cisco-saját protokoll)'],
  ['auto', 'PAgP: csak válaszol, ha a másik oldal kezdeményez (Cisco-saját protokoll)'],
];

const MOD_PROTO = { on: 'static', active: 'lacp-active', passive: 'lacp-passive', desirable: 'pagp-desirable', auto: 'pagp-auto' };

function maxCsoport(sw) { return sw.l3 ? 48 : 6; }

/** A Port-channel interfész létrehozása az „interface port-channel N” parancsra (a két interface-választó hívja). */
export function poVaros(ctx, nev) {
  const m = /^Port-channel(\d+)$/.exec(nev);
  if (!m) return;
  if (!poKeres(ctx.eszkoz, nev)) {
    poLetrehoz(ctx.eszkoz, Number(m[1]));
    csatornaValtozott(ctx.eszkoz, { azonnal: true });
  }
}

/** A kiválasztott fizikai portok. */
function portjai(ctx) {
  return ctx.kontextus.portok.map((n) => portKeres(ctx.eszkoz, n));
}

function csoportba(ctx, szam, mod) {
  const sw = ctx.eszkoz;
  if (szam > maxCsoport(sw)) {
    ctx.kiir(`% Invalid input detected at '^' marker.`);
    return;
  }
  let hiba = false;
  for (const p of portjai(ctx)) {
    if (p.logikai || p.virtualis) {
      ctx.kiir('% Interface is not a physical port; it can not be added to a channel-group.');
      hiba = true;
      continue;
    }
    let po = poKeres(sw, `Port-channel${szam}`);
    const masok = po ? tagokKonfig(sw, po).filter((x) => x !== p) : [];
    if (masok.length && protoCsalad(MOD_PROTO[mod]) !== protoCsalad(tagProto(sw, masok[0]))) {
      ctx.kiir(`Command rejected (Channel protocol mismatch for interface ${p.rovid} in group ${szam}): the interface can not be added to the channel group`);
      hiba = true;
      continue;
    }
    if (!po) {
      po = poLetrehoz(sw, szam);
      // Az új Port-channel az első tag 2. rétegű beállításait veszi át.
      po.mod = p.mod;
      po.accessVlan = p.accessVlan;
      po.nativVlan = p.nativVlan;
      if (sw.l3) po.routed = !!p.routed;
      ctx.kiir(`Creating a port-channel interface Port-channel ${szam}`);
    }
    p.csatorna = { po: po.nev, mod };
    macTorolPort(sw, p.nev);
  }
  if (!hiba || portjai(ctx).some((p) => p.csatorna)) csatornaValtozott(sw);
}

function csoportbol(ctx) {
  const sw = ctx.eszkoz;
  for (const p of portjai(ctx)) {
    if (!p.csatorna) continue;
    p.csatorna = null;
    p.csatornaBe = false;
    p.ecAllapot = null;
    macTorolPort(sw, p.nev);
  }
  csatornaValtozott(sw, { azonnal: true });
}

const channelGroup = MODOK.map(([szo, sugo]) => ({
  modok: IF_MODOK,
  szavak: [CHANNEL_GROUP, SZAM('csoport'), { szo: 'mode', sugo: 'Az egyeztetés módja' }, { szo, sugo }],
  vegrehajt(ctx, { csoport }) {
    csoportba(ctx, csoport, szo);
  },
}));

const csoportEgyeztetes = [
  {
    modok: IF_MODOK,
    szavak: [SZO.no, CHANNEL_GROUP],
    vegrehajt: csoportbol,
  },
];

// ---------------------------------------------------------------------------
// Globális és Port-channel parancsok
// ---------------------------------------------------------------------------

const hashParancsok = HASH_MODOK.map((mod) => ({
  modok: ['konfig'],
  szavak: [{ szo: 'port-channel', sugo: 'Port-channel beállítások' }, { szo: 'load-balance', sugo: 'A terheléselosztás módja a tagok között' },
    { szo: mod, sugo: { 'dst-ip': 'Cél IP-cím alapján', 'dst-mac': 'Cél MAC-cím alapján', 'src-dst-ip': 'Forrás XOR cél IP-cím alapján', 'src-dst-mac': 'Forrás XOR cél MAC-cím alapján', 'src-ip': 'Forrás IP-cím alapján', 'src-mac': 'Forrás MAC-cím alapján' }[mod] }],
  vegrehajt(ctx) {
    ctx.eszkoz.ecHash = mod;
  },
}));

const sajat = [
  ...channelGroup,
  ...csoportEgyeztetes,
  ...hashParancsok,
  {
    modok: ['konfig'],
    szavak: [SZO.no, { szo: 'port-channel', sugo: 'Port-channel beállítások' }, { szo: 'load-balance', sugo: 'Vissza a gyári módra (src-mac)' }],
    vegrehajt(ctx) {
      ctx.eszkoz.ecHash = ALAP_HASH;
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, { szo: 'interface', sugo: 'Interfész törlése (Port-channel)' }, { param: 'interfesz', kulcs: 'interfesz', sugo: 'Az interfész neve' }],
    vegrehajt(ctx, { interfesz }) {
      const sw = ctx.eszkoz;
      const po = poKeres(sw, interfesz);
      if (!po) {
        if (/^Port-channel/.test(interfesz)) return; // nem létező Port-channel: az IOS szó nélkül elfogadja
        ctx.kiir('% Invalid interface type and number');
        return;
      }
      for (const p of tagokKonfig(sw, po)) {
        p.csatorna = null;
        p.csatornaBe = false;
        p.ecAllapot = null;
        macTorolPort(sw, p.nev);
      }
      po.tagok = [];
      po.fent = false;
      sw.portok.splice(sw.portok.indexOf(po), 1);
      delete sw.stp.portok[po.nev];
      csatornaValtozott(sw, { azonnal: true });
    },
  },
  {
    modok: PO_MODOK,
    szavak: [{ szo: 'port-channel', sugo: 'Port-channel beállítások' }, { szo: 'min-links', sugo: 'Legalább ennyi működő tag kell a Port-channel működéséhez' },
      { param: 'szam', kulcs: 'n', min: 2, max: 8, sugo: 'A működő tagok minimális száma' }],
    vegrehajt(ctx, { n }) {
      for (const p of portjai(ctx)) {
        if (!p.logikai) {
          ctx.kiir('% Command allowed only on Port-channel interfaces.');
          return;
        }
        p.minLinks = n;
      }
      csatornaValtozott(ctx.eszkoz, { azonnal: true });
    },
  },
  {
    modok: PO_MODOK,
    szavak: [SZO.no, { szo: 'port-channel', sugo: 'Port-channel beállítások' }, { szo: 'min-links', sugo: 'Vissza az 1-es alapértékre' }],
    vegrehajt(ctx) {
      for (const p of portjai(ctx)) if (p.logikai) p.minLinks = 1;
      csatornaValtozott(ctx.eszkoz, { azonnal: true });
    },
  },
];

// ---------------------------------------------------------------------------
// show és test
// ---------------------------------------------------------------------------

function showValtozatok(szavak, fn) {
  return [{ modok: EXEC, szavak: [SHOW, ...szavak], lapozhato: true, vegrehajt(ctx) { ctx.kiir(...fn(ctx.eszkoz)); } }];
}

/** show etherchannel [N] <rész>: a számmal és a nélkül. */
function ecShow(szo, sugo, fn) {
  return [
    { modok: EXEC, szavak: [SHOW, ETHERCHANNEL, { szo, sugo }], lapozhato: true, vegrehajt(ctx) { ctx.kiir(...fn(ctx.eszkoz)); } },
    { modok: EXEC, szavak: [SHOW, ETHERCHANNEL, SZAM('csoport'), { szo, sugo }], lapozhato: true, vegrehajt(ctx, { csoport }) { ctx.kiir(...fn(ctx.eszkoz, csoport)); } },
  ];
}

const showParancsok = [
  ...ecShow('summary', 'Egy soros összefoglaló csoportonként', showEtherchannelSummary),
  ...ecShow('port-channel', 'A Port-channel adatai', showEtherchannelPortChannel),
  ...ecShow('protocol', 'Melyik protokollt használja a csoport', showEtherchannelProtocol),
  ...ecShow('detail', 'Részletes adatok csoportonként és portonként', showEtherchannelDetail),
  { modok: EXEC, szavak: [SHOW, ETHERCHANNEL, { szo: 'load-balance', sugo: 'A terheléselosztás beállítása' }], lapozhato: true, vegrehajt(ctx) { ctx.kiir(...showEtherchannelLoadBalance(ctx.eszkoz)); } },
  { modok: EXEC, szavak: [SHOW, ETHERCHANNEL], lapozhato: true, vegrehajt(ctx) { ctx.kiir(...showEtherchannelDetail(ctx.eszkoz)); } },
  ...showValtozatok([{ szo: 'lacp', sugo: 'Az LACP adatai' }, { szo: 'sys-id', sugo: 'Az LACP rendszerazonosító (prioritás, MAC)' }], showLacpSysId),
  { modok: EXEC, szavak: [SHOW, { szo: 'lacp', sugo: 'Az LACP adatai' }, { szo: 'neighbor', sugo: 'A túloldal (partner) adatai' }], lapozhato: true, vegrehajt(ctx) { ctx.kiir(...showLacpNeighbor(ctx.eszkoz)); } },
  { modok: EXEC, szavak: [SHOW, { szo: 'lacp', sugo: 'Az LACP adatai' }, SZAM('csoport'), { szo: 'neighbor', sugo: 'A túloldal (partner) adatai' }], lapozhato: true, vegrehajt(ctx, { csoport }) { ctx.kiir(...showLacpNeighbor(ctx.eszkoz, csoport)); } },
  { modok: EXEC, szavak: [SHOW, { szo: 'lacp', sugo: 'Az LACP adatai' }, { szo: 'internal', sugo: 'A saját oldal adatai' }], lapozhato: true, vegrehajt(ctx) { ctx.kiir(...showLacpInternal(ctx.eszkoz)); } },
  { modok: EXEC, szavak: [SHOW, { szo: 'lacp', sugo: 'Az LACP adatai' }, SZAM('csoport'), { szo: 'internal', sugo: 'A saját oldal adatai' }], lapozhato: true, vegrehajt(ctx, { csoport }) { ctx.kiir(...showLacpInternal(ctx.eszkoz, csoport)); } },
  { modok: EXEC, szavak: [SHOW, { szo: 'pagp', sugo: 'A PAgP adatai (Cisco-saját)' }, { szo: 'neighbor', sugo: 'A túloldal (partner) adatai' }], lapozhato: true, vegrehajt(ctx) { ctx.kiir(...showPagpNeighbor(ctx.eszkoz)); } },
  { modok: EXEC, szavak: [SHOW, { szo: 'pagp', sugo: 'A PAgP adatai (Cisco-saját)' }, SZAM('csoport'), { szo: 'neighbor', sugo: 'A túloldal (partner) adatai' }], lapozhato: true, vegrehajt(ctx, { csoport }) { ctx.kiir(...showPagpNeighbor(ctx.eszkoz, csoport)); } },
  { modok: EXEC, szavak: [SHOW, { szo: 'pagp', sugo: 'A PAgP adatai (Cisco-saját)' }, { szo: 'internal', sugo: 'A saját oldal adatai' }], lapozhato: true, vegrehajt(ctx) { ctx.kiir(...showPagpInternal(ctx.eszkoz)); } },
  { modok: EXEC, szavak: [SHOW, { szo: 'pagp', sugo: 'A PAgP adatai (Cisco-saját)' }, SZAM('csoport'), { szo: 'internal', sugo: 'A saját oldal adatai' }], lapozhato: true, vegrehajt(ctx, { csoport }) { ctx.kiir(...showPagpInternal(ctx.eszkoz, csoport)); } },
];

/** test etherchannel load-balance interface port-channel N ip|mac A B */
function probaParancs(fajta, sugo, parok) {
  return {
    modok: ['priv'],
    szavak: [{ szo: 'test', sugo: 'Kipróbálás' }, ETHERCHANNEL, { szo: 'load-balance', sugo: 'A terheléselosztás kipróbálása' },
      { szo: 'interface', sugo: 'Melyik Port-channel' }, { szo: 'port-channel', sugo: 'Port-channel interfész' }, SZAM('csoport'),
      { szo: fajta, sugo }, { param: 'szo', kulcs: 'forras', sugo: 'Forrás' }, { param: 'szo', kulcs: 'cel', sugo: 'Cél' }],
    vegrehajt(ctx, { csoport, forras, cel }) {
      const po = poKeres(ctx.eszkoz, `Port-channel${csoport}`);
      if (!po) {
        ctx.kiir(`% Port-channel ${csoport} does not exist`);
        return;
      }
      const keret = parok(forras, cel);
      if (!keret) {
        ctx.kiir('% Invalid address');
        return;
      }
      ctx.kiir(...probaKimenet(ctx.eszkoz, po, keret));
    },
  };
}

const MAC_MINTA = /^[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/i;
const IP_MINTA = /^\d{1,3}(\.\d{1,3}){3}$/;
const tesztParancsok = [
  probaParancs('mac', 'MAC-címek alapján (pl. 0000.0000.0001 0000.0000.0002)', (a, b) => (MAC_MINTA.test(a) && MAC_MINTA.test(b)
    ? { tipus: 'arp', forrasMac: a.replace(/\./g, '').toLowerCase(), celMac: b.replace(/\./g, '').toLowerCase(), adat: {} } : null)),
  probaParancs('ip', 'IP-címek alapján (pl. 10.0.0.1 10.0.0.2)', (a, b) => (IP_MINTA.test(a) && IP_MINTA.test(b)
    ? { tipus: 'ipv4', forrasMac: '000000000001', celMac: '000000000002', adat: { forrasIp: a, celIp: b } } : null)),
];

export const etherchannelParancsok = [...sajat, ...showParancsok, ...tesztParancsok];
