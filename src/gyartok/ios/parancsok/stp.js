/**
 * Az STP IOS-parancsai (switchen):
 *
 * globális konfigurációs mód:
 *   spanning-tree mode pvst | rapid-pvst | mst
 *   spanning-tree vlan <lista> priority <n> | root primary | root secondary
 *   spanning-tree portfast default, spanning-tree portfast bpduguard default, … bpdufilter default
 *   spanning-tree mst configuration (→ name, revision, instance N vlan …)
 *   spanning-tree mst <lista> priority <n> | root primary | root secondary
 *   spanning-tree pathcost method long | short, spanning-tree extend system-id
 *   errdisable recovery cause bpduguard, errdisable recovery interval <mp>
 * interfész módban:
 *   spanning-tree portfast [disable], bpduguard enable|disable, bpdufilter enable|disable, guard root|loop|none,
 *   cost, port-priority, link-type, vlan <lista> cost, mst <n> cost
 * exec módban: show spanning-tree [vlan N | summary | root | interface X | blockedports | inconsistentports | active | mst …],
 *   show errdisable recovery
 *
 * Új parancs = új bejegyzés. A „még nincs meg” listából (meg-nincs.js) a megvalósult nevek kikerültek.
 */

import { psHelyreallitasUtemez } from '../../../mag/portbiztonsag.js';
import { SZO } from './alap.js';
import { portKeres } from '../../../modell/switch.js';
import { portCfg, stpValtozott, stpPel, stpPeldanyok, sajatBid, stpGyoker, vlanLista } from '../../../mag/stp.js';
import {
  showSpanningTree, showSpanningTreeSummary, showSpanningTreeRoot, showSpanningTreeInterface, showSpanningTreeBlocked,
  showSpanningTreeInconsistent, showSpanningTreeMst, showMstKonfiguracio, showErrdisableRecovery,
} from '../kimenetek/stp.js';

const SHOW = { szo: 'show', sugo: 'Információk megjelenítése az eszközről' };
const ST = { szo: 'spanning-tree', sugo: 'Feszítőfa-protokoll (STP) beállításai' };
const EXEC = ['felhasznalo', 'priv'];
const IF_MODOK = ['konfig-if', 'konfig-if-tartomany', 'konfig-if-l3'];
const VLAN = { szo: 'vlan', sugo: 'A beállítás VLAN-ra (VLAN-onkénti fa: PVST+, Rapid PVST+)' };
const VLAN_LISTA = { param: 'szo', kulcs: 'lista', nev: 'WORD', sugo: 'VLAN-ok listája, pl. 10 vagy 1,10,20-30' };
const MST = { szo: 'mst', sugo: 'MST (többpéldányos feszítőfa) beállításai' };
const MST_LISTA = { param: 'szo', kulcs: 'lista', nev: 'WORD', sugo: 'MST-példányok listája, pl. 1 vagy 0-2' };
const PRIORITY = { szo: 'priority', sugo: 'A híd prioritása (4096 többszöröse; kisebb = jobb)' };
const ROOT = { szo: 'root', sugo: 'A híd legyen gyökérhíd (a prioritást a switch maga állítja be)' };
const COST = { szo: 'cost', sugo: 'A port útköltsége (kisebb = jobb)' };
const PORT_PRIO = { szo: 'port-priority', sugo: 'A port prioritása (16 többszöröse, alapból 128)' };

/** A prioritás 4096 többszöröse-e; ha nem, a switch kiírja a megengedett értékeket. */
function prioEllenor(ctx, n) {
  if (n % 4096 === 0) return true;
  ctx.kiir('% Bridge Priority must be in increments of 4096.', '% Allowed values are:',
    '  0     4096  8192  12288 16384 20480 24576 28672', '  32768 36864 40960 45056 49152 53248 57344 61440');
  return false;
}

/** A lista értelmezése; hibánál kiírja a hibát. */
function listaElemez(ctx, szoveg, max = 4094) {
  const l = vlanLista(szoveg);
  if (!l || l.some((x) => x > max)) {
    ctx.kiir('% Invalid input detected: a lista alakja pl. 10 vagy 1,10,20-30');
    return null;
  }
  return l;
}

/** A gyökérnek megfelelő új alap-prioritás („root primary / secondary”). */
function gyokerPrio(sw, pel, primary) {
  if (!primary) return 28672;
  const gy = pel && pel.gyoker;
  if (!gy || stpGyoker(sw, pel)) {
    const sajat = pel ? sajatBid(sw, pel).prio - pel.id : 32768;
    return Math.min(sajat, 24576);
  }
  const alap = gy.root.prio - pel.id;
  return alap > 24576 ? 24576 : Math.max(0, alap - 4096);
}

function sajatPort(ctx, nev) {
  return portKeres(ctx.eszkoz, nev);
}

/** Minden kiválasztott portra lefuttat egy módosítást, majd újraszámol. */
function portokra(ctx, fn) {
  for (const nev of ctx.kontextus.portok) fn(portCfg(ctx.eszkoz, nev), sajatPort(ctx, nev));
  stpValtozott(ctx.eszkoz);
}

const PORTFAST_FIGYELMEZTETES = [
  '%Warning: portfast should only be enabled on ports connected to a single host. Connecting hubs, concentrators, switches, '
    + 'bridges, etc... to this interface  when portfast is enabled, can cause temporary bridging loops. Use with CAUTION',
  '',
];

export const stpParancsok = [
  // ---------- globális ----------
  ...[['pvst', 'PVST+: VLAN-onként egy feszítőfa (802.1D, lassú; gyári)'],
    ['rapid-pvst', 'Rapid PVST+: VLAN-onként egy fa, gyors (802.1w) konvergenciával'],
    ['mst', 'MST (802.1s): példányonként egy fa, a VLAN-ok példányokba rendezve']].map(([mod, sugo]) => ({
    modok: ['konfig'],
    szavak: [ST, { szo: 'mode', sugo: 'A feszítőfa-protokoll változata' }, { szo: mod, sugo }],
    vegrehajt(ctx) {
      ctx.eszkoz.stp.mod = mod;
      stpValtozott(ctx.eszkoz);
    },
  })),
  {
    modok: ['konfig'],
    szavak: [ST, VLAN, VLAN_LISTA, PRIORITY, { param: 'szam', kulcs: 'prio', min: 0, max: 61440, sugo: 'A prioritás (0–61440, 4096 többszöröse)' }],
    vegrehajt(ctx, { lista, prio }) {
      const l = listaElemez(ctx, lista);
      if (!l || !prioEllenor(ctx, prio)) return;
      for (const v of l) ctx.eszkoz.stp.vlanPrio[v] = prio;
      stpValtozott(ctx.eszkoz);
    },
  },
  ...[['primary', true, 'Elsődleges gyökérhíd: a switch olyan prioritást vesz fel, amivel (ha lehet) ő lesz a gyökér'],
    ['secondary', false, 'Másodlagos gyökérhíd: 28672 prioritás, ha az elsődleges kiesik, ez veszi át']].map(([nev, primary, sugo]) => ({
    modok: ['konfig'],
    szavak: [ST, VLAN, VLAN_LISTA, ROOT, { szo: nev, sugo }],
    vegrehajt(ctx, { lista }) {
      const l = listaElemez(ctx, lista);
      if (!l) return;
      for (const v of l) ctx.eszkoz.stp.vlanPrio[v] = gyokerPrio(ctx.eszkoz, stpPel(ctx.eszkoz, `v${v}`), primary);
      stpValtozott(ctx.eszkoz);
    },
  })),
  {
    modok: ['konfig'],
    szavak: [SZO.no, ST, VLAN, VLAN_LISTA, PRIORITY],
    vegrehajt(ctx, { lista }) {
      const l = listaElemez(ctx, lista);
      if (!l) return;
      for (const v of l) delete ctx.eszkoz.stp.vlanPrio[v];
      stpValtozott(ctx.eszkoz);
    },
  },
  {
    modok: ['konfig'],
    szavak: [ST, { szo: 'portfast', sugo: 'PortFast beállításai' }, { szo: 'default', sugo: 'PortFast minden access porton (a trunkon nem)' }],
    vegrehajt(ctx) {
      ctx.kiir('%Warning: this command enables portfast by default on all interfaces. You should now disable portfast explicitly on switched ports leading to hubs, switches and bridges as they may create temporary bridging loops.');
      ctx.eszkoz.stp.portfastAlap = true;
      stpValtozott(ctx.eszkoz);
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, ST, { szo: 'portfast', sugo: 'PortFast beállításai' }, { szo: 'default', sugo: 'A globális PortFast kikapcsolása' }],
    vegrehajt(ctx) {
      ctx.eszkoz.stp.portfastAlap = false;
      stpValtozott(ctx.eszkoz);
    },
  },
  {
    modok: ['konfig'],
    szavak: [ST, { szo: 'portfast', sugo: 'PortFast beállításai' }, { szo: 'bpduguard', sugo: 'BPDU Guard' },
      { szo: 'default', sugo: 'BPDU Guard minden PortFast porton' }],
    vegrehajt(ctx) {
      ctx.eszkoz.stp.bpduguardAlap = true;
      stpValtozott(ctx.eszkoz);
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, ST, { szo: 'portfast', sugo: 'PortFast beállításai' }, { szo: 'bpduguard', sugo: 'BPDU Guard' },
      { szo: 'default', sugo: 'A globális BPDU Guard kikapcsolása' }],
    vegrehajt(ctx) {
      ctx.eszkoz.stp.bpduguardAlap = false;
      stpValtozott(ctx.eszkoz);
    },
  },
  {
    modok: ['konfig'],
    szavak: [ST, { szo: 'portfast', sugo: 'PortFast beállításai' }, { szo: 'bpdufilter', sugo: 'BPDU Filter' },
      { szo: 'default', sugo: 'BPDU Filter minden PortFast porton' }],
    vegrehajt(ctx) {
      ctx.eszkoz.stp.bpdufilterAlap = true;
      stpValtozott(ctx.eszkoz);
    },
  },
  {
    modok: ['konfig'],
    szavak: [ST, { szo: 'extend', sugo: 'Kiterjesztések' }, { szo: 'system-id', sugo: 'A VLAN-szám a híd prioritásába (gyári, nem kapcsolható ki)' }],
    vegrehajt() {},
  },
  ...[['long', 'hosszú útköltségek (pl. 1 Gbit/s = 20000), MST alapértéke'], ['short', 'rövid útköltségek (pl. 1 Gbit/s = 4)']].map(([nev, sugo]) => ({
    modok: ['konfig'],
    szavak: [ST, { szo: 'pathcost', sugo: 'Az útköltség-számítás módja' }, { szo: 'method', sugo: 'Útköltség-módszer' }, { szo: nev, sugo }],
    vegrehajt(ctx) {
      ctx.eszkoz.stp.koltsegMod = nev === 'long' ? 'hosszu' : 'rovid';
      stpValtozott(ctx.eszkoz);
    },
  })),
  // ---------- MST ----------
  {
    modok: ['konfig'],
    szavak: [ST, MST, { szo: 'configuration', sugo: 'Az MST-régió beállítása: név, revízió, VLAN–példány leképezés' }],
    vegrehajt(ctx) {
      ctx.modValt('konfig-mst');
    },
  },
  {
    modok: ['konfig'],
    szavak: [ST, MST, MST_LISTA, PRIORITY, { param: 'szam', kulcs: 'prio', min: 0, max: 61440, sugo: 'A prioritás (0–61440, 4096 többszöröse)' }],
    vegrehajt(ctx, { lista, prio }) {
      const l = listaElemez(ctx, lista);
      if (!l || !prioEllenor(ctx, prio)) return;
      for (const id of l) ctx.eszkoz.stp.mstPrio[id] = prio;
      stpValtozott(ctx.eszkoz);
    },
  },
  ...[['primary', true], ['secondary', false]].map(([nev, primary]) => ({
    modok: ['konfig'],
    szavak: [ST, MST, MST_LISTA, ROOT, { szo: nev, sugo: primary ? 'Elsődleges gyökér (24576, vagy a jelenlegi gyökérnél 4096-tal kisebb)' : 'Másodlagos gyökér (28672)' }],
    vegrehajt(ctx, { lista }) {
      const l = listaElemez(ctx, lista);
      if (!l) return;
      for (const id of l) ctx.eszkoz.stp.mstPrio[id] = gyokerPrio(ctx.eszkoz, stpPel(ctx.eszkoz, `m${id}`), primary);
      stpValtozott(ctx.eszkoz);
    },
  })),
  // ---------- MST konfigurációs mód ----------
  {
    modok: ['konfig-mst'],
    szavak: [{ szo: 'name', sugo: 'A régió neve (a régióban minden switchen azonos)' }, { param: 'szo', kulcs: 'nev', maxHossz: 32, sugo: 'A régió neve (legfeljebb 32 karakter)' }],
    vegrehajt(ctx, { nev }) {
      ctx.eszkoz.stp.mst.nev = nev;
      stpValtozott(ctx.eszkoz);
    },
  },
  {
    modok: ['konfig-mst'],
    szavak: [{ szo: 'revision', sugo: 'A régió revíziószáma (a régióban minden switchen azonos)' }, { param: 'szam', kulcs: 'rev', min: 0, max: 65535, sugo: 'A revízió (0–65535)' }],
    vegrehajt(ctx, { rev }) {
      ctx.eszkoz.stp.mst.revizio = rev;
      stpValtozott(ctx.eszkoz);
    },
  },
  {
    modok: ['konfig-mst'],
    szavak: [{ szo: 'instance', sugo: 'MST-példány és a hozzá tartozó VLAN-ok' }, { param: 'szam', kulcs: 'id', min: 0, max: 4094, sugo: 'A példány száma (1–4094; a 0 a CIST/IST)' },
      { szo: 'vlan', sugo: 'A példányhoz tartozó VLAN-ok' }, { param: 'szo', kulcs: 'lista', nev: 'WORD', sugo: 'VLAN-ok listája, pl. 10 vagy 10,20-30' }],
    vegrehajt(ctx, { id, lista }) {
      const l = listaElemez(ctx, lista);
      if (!l) return;
      if (id === 0) {
        ctx.kiir('% Instance 0 always contains the VLANs not mapped to any other instance.');
        return;
      }
      const m = ctx.eszkoz.stp.mst.peldanyok;
      // Egy VLAN csak egy példányban lehet: máshonnan kikerül.
      for (const k of Object.keys(m)) m[k] = m[k].filter((v) => !l.includes(v));
      m[id] = [...new Set([...(m[id] || []), ...l])].sort((a, b) => a - b);
      stpValtozott(ctx.eszkoz);
    },
  },
  {
    modok: ['konfig-mst'],
    szavak: [SZO.no, { szo: 'instance', sugo: 'MST-példány törlése (a VLAN-jai a 0-ba kerülnek)' }, { param: 'szam', kulcs: 'id', min: 1, max: 4094, sugo: 'A példány száma' }],
    vegrehajt(ctx, { id }) {
      delete ctx.eszkoz.stp.mst.peldanyok[id];
      stpValtozott(ctx.eszkoz);
    },
  },
  ...['show current', 'show pending', 'show'].map((nev) => ({
    modok: ['konfig-mst'],
    szavak: nev.split(' ').map((szo) => ({ szo, sugo: szo === 'show' ? 'A régió beállításainak kiírása' : szo === 'current' ? 'A jelenleg érvényes beállítás' : 'A függőben lévő beállítás' })),
    vegrehajt(ctx) {
      ctx.kiir(...showMstKonfiguracio(ctx.eszkoz), '');
    },
  })),
  // ---------- hibaellenőrzés / errdisable ----------
  {
    modok: ['konfig'],
    szavak: [{ szo: 'errdisable', sugo: 'Err-disable (hiba miatt letiltott port) beállításai' }, { szo: 'recovery', sugo: 'Automatikus helyreállítás' },
      { szo: 'cause', sugo: 'Melyik okból letiltott portot állítsa vissza' }, { szo: 'bpduguard', sugo: 'A BPDU Guard miatt letiltott portok' }],
    vegrehajt(ctx) {
      ctx.eszkoz.stp.errdisable.bpduguard = true;
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, { szo: 'errdisable', sugo: 'Err-disable (hiba miatt letiltott port) beállításai' }, { szo: 'recovery', sugo: 'Automatikus helyreállítás' },
      { szo: 'cause', sugo: 'Melyik okból letiltott portot állítsa vissza' }, { szo: 'bpduguard', sugo: 'A BPDU Guard miatt letiltott portok' }],
    vegrehajt(ctx) {
      ctx.eszkoz.stp.errdisable.bpduguard = false;
    },
  },
  {
    modok: ['konfig'],
    szavak: [{ szo: 'errdisable', sugo: 'Err-disable (hiba miatt letiltott port) beállításai' }, { szo: 'recovery', sugo: 'Automatikus helyreállítás' },
      { szo: 'interval', sugo: 'Ennyi másodperc után kapcsolja vissza a portot' }, { param: 'szam', kulcs: 'mp', min: 30, max: 86400, sugo: 'Másodperc (30–86400)' }],
    vegrehajt(ctx, { mp }) {
      ctx.eszkoz.stp.errdisable.idokoz = mp;
      for (const p of ctx.eszkoz.portok) psHelyreallitasUtemez(ctx.eszkoz, p);
    },
  },
  // ---------- interfész ----------
  {
    modok: IF_MODOK,
    szavak: [ST, { szo: 'portfast', sugo: 'PortFast: a port azonnal továbbít (csak végponti eszköz portján!)' }],
    vegrehajt(ctx) {
      const sw = ctx.eszkoz;
      ctx.kiir(...PORTFAST_FIGYELMEZTETES, ...ctx.kontextus.portok.map((n) => `%Portfast has been configured on ${n} but will only have effect when the interface is in a non-trunking mode.`));
      portokra(ctx, (c) => { c.portfast = true; });
      void sw;
    },
  },
  {
    modok: IF_MODOK,
    szavak: [ST, { szo: 'portfast', sugo: 'PortFast' }, { szo: 'disable', sugo: 'PortFast kikapcsolása ezen a porton (a globális alap ellenére is)' }],
    vegrehajt(ctx) {
      portokra(ctx, (c) => { c.portfast = false; });
    },
  },
  {
    modok: IF_MODOK,
    szavak: [SZO.no, ST, { szo: 'portfast', sugo: 'PortFast beállításának törlése (a globális alap érvényes)' }],
    vegrehajt(ctx) {
      portokra(ctx, (c) => { delete c.portfast; });
    },
  },
  ...[['bpduguard', 'BPDU Guard: ha a portra BPDU érkezik, a port err-disabled lesz'], ['bpdufilter', 'BPDU Filter: a port nem küld és nem fogad BPDU-t']].flatMap(([nev, sugo]) => [
    ...[['enable', true, 'Bekapcsolás'], ['disable', false, 'Kikapcsolás (a globális alap ellenére is)']].map(([ige, ertek, s2]) => ({
      modok: IF_MODOK,
      szavak: [ST, { szo: nev, sugo }, { szo: ige, sugo: s2 }],
      vegrehajt(ctx) {
        portokra(ctx, (c) => { c[nev] = ertek; });
      },
    })),
    {
      modok: IF_MODOK,
      szavak: [SZO.no, ST, { szo: nev, sugo }],
      vegrehajt(ctx) {
        portokra(ctx, (c) => { delete c[nev]; });
      },
    },
  ]),
  ...[['root', 'Root Guard: a porton át nem lehet gyökérhíd (jobb BPDU esetén a port blokkol)'], ['loop', 'Loop Guard: ha a BPDU-k elmaradnak, a port nem lesz kijelölt (hurokvédelem)'], ['none', 'Védelem kikapcsolása']].map(([nev, sugo]) => ({
    modok: IF_MODOK,
    szavak: [ST, { szo: 'guard', sugo: 'Védelmek (Root Guard, Loop Guard)' }, { szo: nev, sugo }],
    vegrehajt(ctx) {
      portokra(ctx, (c) => {
        delete c.rootguard;
        delete c.loopguard;
        if (nev === 'root') c.rootguard = true;
        if (nev === 'loop') c.loopguard = true;
      });
    },
  })),
  {
    modok: IF_MODOK,
    szavak: [SZO.no, ST, { szo: 'guard', sugo: 'Védelmek törlése' }],
    vegrehajt(ctx) {
      portokra(ctx, (c) => { delete c.rootguard; delete c.loopguard; });
    },
  },
  {
    modok: IF_MODOK,
    szavak: [ST, COST, { param: 'szam', kulcs: 'koltseg', min: 1, max: 200000000, sugo: 'Az útköltség (1–200000000)' }],
    vegrehajt(ctx, { koltseg }) {
      portokra(ctx, (c) => { c.koltseg = koltseg; });
    },
  },
  {
    modok: IF_MODOK,
    szavak: [SZO.no, ST, COST],
    vegrehajt(ctx) {
      portokra(ctx, (c) => { delete c.koltseg; });
    },
  },
  {
    modok: IF_MODOK,
    szavak: [ST, VLAN, VLAN_LISTA, COST, { param: 'szam', kulcs: 'koltseg', min: 1, max: 200000000, sugo: 'Az útköltség' }],
    vegrehajt(ctx, { lista, koltseg }) {
      const l = listaElemez(ctx, lista);
      if (!l) return;
      portokra(ctx, (c) => { c.vlanKoltseg = c.vlanKoltseg || {}; for (const v of l) c.vlanKoltseg[v] = koltseg; });
    },
  },
  {
    modok: IF_MODOK,
    szavak: [ST, MST, MST_LISTA, COST, { param: 'szam', kulcs: 'koltseg', min: 1, max: 200000000, sugo: 'Az útköltség' }],
    vegrehajt(ctx, { lista, koltseg }) {
      const l = listaElemez(ctx, lista);
      if (!l) return;
      portokra(ctx, (c) => { c.mstKoltseg = c.mstKoltseg || {}; for (const v of l) c.mstKoltseg[v] = koltseg; });
    },
  },
  {
    modok: IF_MODOK,
    szavak: [ST, PORT_PRIO, { param: 'szam', kulcs: 'prio', min: 0, max: 240, sugo: 'A port prioritása (0–240, 16 többszöröse)' }],
    vegrehajt(ctx, { prio }) {
      if (prio % 16 !== 0) {
        ctx.kiir('% Port priority must be in increments of 16.');
        return;
      }
      portokra(ctx, (c) => { c.portPrio = prio; });
    },
  },
  {
    modok: IF_MODOK,
    szavak: [SZO.no, ST, PORT_PRIO],
    vegrehajt(ctx) {
      portokra(ctx, (c) => { delete c.portPrio; });
    },
  },
  ...[['point-to-point', 'p2p', 'Pont-pont kapcsolat (gyors átmenet engedélyezett)'], ['shared', 'osztott', 'Osztott közeg (a gyors átmenet nem működik)']].map(([nev, ertek, sugo]) => ({
    modok: IF_MODOK,
    szavak: [ST, { szo: 'link-type', sugo: 'A kapcsolat típusa' }, { szo: nev, sugo }],
    vegrehajt(ctx) {
      portokra(ctx, (c) => { c.linkTipus = ertek; });
    },
  })),
  // ---------- show ----------
  {
    modok: EXEC,
    szavak: [SHOW, ST],
    lapozhato: true,
    vegrehajt(ctx) {
      ctx.kiir(...showSpanningTree(ctx.eszkoz));
    },
  },
  {
    modok: EXEC,
    szavak: [SHOW, ST, { szo: 'active', sugo: 'Csak a működő portok' }],
    lapozhato: true,
    vegrehajt(ctx) {
      ctx.kiir(...showSpanningTree(ctx.eszkoz));
    },
  },
  {
    modok: EXEC,
    szavak: [SHOW, ST, VLAN, { param: 'szam', kulcs: 'vlan', min: 1, max: 4094, sugo: 'A VLAN száma' }],
    lapozhato: true,
    vegrehajt(ctx, { vlan }) {
      ctx.kiir(...showSpanningTree(ctx.eszkoz, { vlan }));
    },
  },
  {
    modok: EXEC,
    szavak: [SHOW, ST, { szo: 'summary', sugo: 'Összefoglaló: mód, gyökérhíd, portok száma állapotonként' }],
    vegrehajt(ctx) {
      ctx.kiir(...showSpanningTreeSummary(ctx.eszkoz));
    },
  },
  {
    modok: EXEC,
    szavak: [SHOW, ST, { szo: 'root', sugo: 'A gyökérhidak példányonként' }],
    vegrehajt(ctx) {
      ctx.kiir(...showSpanningTreeRoot(ctx.eszkoz));
    },
  },
  {
    modok: EXEC,
    szavak: [SHOW, ST, { szo: 'interface', sugo: 'Egy port szerepe és állapota példányonként' }, { param: 'interfesz', kulcs: 'interfesz', sugo: 'A port neve' }],
    vegrehajt(ctx, { interfesz }) {
      ctx.kiir(...showSpanningTreeInterface(ctx.eszkoz, interfesz));
    },
  },
  {
    modok: EXEC,
    szavak: [SHOW, ST, { szo: 'blockedports', sugo: 'A blokkolt portok' }],
    vegrehajt(ctx) {
      ctx.kiir(...showSpanningTreeBlocked(ctx.eszkoz));
    },
  },
  {
    modok: EXEC,
    szavak: [SHOW, ST, { szo: 'inconsistentports', sugo: 'A védelem (Root Guard, Loop Guard) által blokkolt portok' }],
    vegrehajt(ctx) {
      ctx.kiir(...showSpanningTreeInconsistent(ctx.eszkoz));
    },
  },
  {
    modok: EXEC,
    szavak: [SHOW, ST, MST],
    lapozhato: true,
    vegrehajt(ctx) {
      ctx.kiir(...showSpanningTreeMst(ctx.eszkoz));
    },
  },
  {
    modok: EXEC,
    szavak: [SHOW, ST, MST, { param: 'szam', kulcs: 'id', min: 0, max: 4094, sugo: 'A példány száma' }],
    lapozhato: true,
    vegrehajt(ctx, { id }) {
      ctx.kiir(...showSpanningTreeMst(ctx.eszkoz, id));
    },
  },
  {
    modok: EXEC,
    szavak: [SHOW, ST, MST, { szo: 'configuration', sugo: 'Az MST-régió beállítása (név, revízió, VLAN–példány)' }],
    vegrehajt(ctx) {
      ctx.kiir(...showMstKonfiguracio(ctx.eszkoz));
    },
  },
  {
    modok: EXEC,
    szavak: [SHOW, ST, MST, { szo: 'configuration', sugo: 'Az MST-régió beállítása' }, { szo: 'digest', sugo: 'A VLAN–példány leképezés ujjlenyomata (azonos régióban azonos)' }],
    vegrehajt(ctx) {
      ctx.kiir(...showMstKonfiguracio(ctx.eszkoz, true));
    },
  },
  {
    modok: EXEC,
    szavak: [SHOW, { szo: 'errdisable', sugo: 'Err-disabled (hiba miatt letiltott) portok' }, { szo: 'recovery', sugo: 'Az automatikus helyreállítás beállítása' }],
    vegrehajt(ctx) {
      ctx.kiir(...showErrdisableRecovery(ctx.eszkoz));
    },
  },
];

export { stpPeldanyok };
