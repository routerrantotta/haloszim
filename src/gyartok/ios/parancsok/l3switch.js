/**
 * A többrétegű (L3) switch (Catalyst 3560 jellegű) parancsai – ami a 2960-ashoz képest új:
 *
 *   ip routing | no ip routing                    a switch routolni kezd (gyárilag ki van kapcsolva)
 *   interface vlan <N>                             SVI (Switch Virtual Interface) létrehozása / kiválasztása
 *   no switchport | switchport                     routolt port (routed port) ↔ kapcsolóport
 *   switchport trunk encapsulation dot1q | negotiate
 *   ip address / no ip address                     SVI-n és routolt porton (a router parancsa, átvéve)
 *   ip route … / no ip route …                     statikus útvonal (a router parancsai, átvéve)
 *   show ip route | show ip interface brief | show ip arp | ping | traceroute   (a router kimenetei, átvéve)
 *   show interfaces <port> switchport
 *
 * Módok: a kapcsolóportok a „konfig-if” módban vannak (switchport-parancsok), a routolt portok a
 * „konfig-if-l3”-ban (ip address, switchport), az SVI-k a „konfig-if-svi”-ban (ip address) – a prompt
 * mindegyiknél (config-if)#. Így egy L2 porton az „ip address”, egy routolt porton a „switchport mode
 * access” a valódi eszközhöz hasonlóan „Invalid input” hibát ad.
 */

import { SZO } from './alap.js';
import { routerKonfigParancsok } from './router.js';
import { routerExecParancsok } from './router-exec.js';
import { SWITCHPORT_SZO } from './switchport.js';
import { megNincsBol } from './meg-nincs.js';
import { portKeres } from '../../../modell/switch.js';
import { sviLetrehoz, sviKeres } from '../../../mag/l3.js';
import { macTorolPort } from '../../../mag/kapcsolas.js';
import { portValtozott } from '../../../mag/halozat.js';
import { showInterfacesSwitchport } from '../kimenetek/l3switch.js';
import { poVaros } from './etherchannel.js';
import { tagokKonfig, csatornaValtozott } from '../../../mag/etherchannel.js';

const IF_KAPCSOLO = ['konfig-if', 'konfig-if-tartomany'];
const INTERFACE = { szo: 'interface', sugo: 'Interfész (port, SVI) kiválasztása a beállításhoz' };
const IP = { szo: 'ip', sugo: 'IPv4-beállítások' };

function jel(p) {
  return `${p.modok.join('|')}::${p.szavak.map((s) => s.szo || `<${s.param}>`).join(' ')}`;
}

function valtozott(ctx) {
  if (ctx.eszkoz.halozat) ctx.eszkoz.halozat.esemeny({ tipus: 'allapot' });
}

/** A beállítandó portok (a mód kontextusából). */
function portjai(ctx) {
  return ctx.kontextus.portok.map((n) => portKeres(ctx.eszkoz, n)).filter(Boolean);
}

/** A kiválasztott portok, és ha Port-channel van köztük, a tagjai is (a Port-channel beállítása a tagokra is érvényes). */
function tagokkal(ctx) {
  const ki = [];
  for (const p of portjai(ctx)) {
    ki.push(p);
    if (p.logikai) ki.push(...tagokKonfig(ctx.eszkoz, p));
  }
  return ki;
}

/** A port a routolt port módba kerül: nincs VLAN-ja, nincs MAC-tanulás rajta, IP-címet kaphat. */
function routoltta(ctx, p) {
  p.routed = true;
  p.ip = '';
  p.maszk = '';
  macTorolPort(ctx.eszkoz, p.nev);
  const tul = ctx.eszkoz.halozat && ctx.eszkoz.halozat.szomszed(ctx.eszkoz, p);
  if (tul && tul.eszkoz.tipus === 'switch') macTorolPort(tul.eszkoz, tul.port.nev);
  portValtozott(ctx.eszkoz, p);
}

function kapcsoloporttA(ctx, p) {
  p.routed = false;
  p.ip = '';
  p.maszk = '';
  for (const k of Object.keys(ctx.eszkoz.arpTabla)) if (ctx.eszkoz.arpTabla[k].port === p.nev) delete ctx.eszkoz.arpTabla[k];
  portValtozott(ctx.eszkoz, p);
}

// ---------------------------------------------------------------------------
// Az L3 switch saját parancsai
// ---------------------------------------------------------------------------

const sajat = [
  {
    // interface vlan 10 – az SVI létrejön, ha még nincs (a VLAN-nak nem kell léteznie: akkor down/down)
    modok: ['konfig'],
    szavak: [INTERFACE, { param: 'interfesz', kulcs: 'interfesz', sugo: 'Az interfész neve (pl. fa0/1, gi0/1, vlan 10)' }],
    vegrehajt(ctx, { interfesz }) {
      const m = /^Vlan(\d+)$/.exec(interfesz);
      if (m) sviLetrehoz(ctx.eszkoz, Number(m[1]));
      poVaros(ctx, interfesz);
      const p = portKeres(ctx.eszkoz, interfesz);
      ctx.modValt(p.virtualis ? 'konfig-if-svi' : p.routed ? 'konfig-if-l3' : 'konfig-if', { portok: [interfesz] });
      valtozott(ctx);
    },
  },
  {
    modok: ['konfig'],
    szavak: [IP, { szo: 'routing', sugo: 'IP-routolás bekapcsolása (a switch routerként is működik)' }],
    vegrehajt(ctx) {
      ctx.eszkoz.ipRouting = true;
      valtozott(ctx);
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, IP, { szo: 'routing', sugo: 'IP-routolás kikapcsolása (a switch csak 2. rétegben kapcsol)' }],
    vegrehajt(ctx) {
      ctx.eszkoz.ipRouting = false;
      valtozott(ctx);
    },
  },
  {
    modok: [...IF_KAPCSOLO],
    szavak: [SZO.no, SWITCHPORT_SZO],
    vegrehajt(ctx) {
      for (const p of tagokkal(ctx)) routoltta(ctx, p);
      csatornaValtozott(ctx.eszkoz, { azonnal: true });
      if (ctx.mod === 'konfig-if') ctx.modValt('konfig-if-l3', { portok: ctx.kontextus.portok });
    },
  },
  {
    modok: ['konfig-if-l3'],
    szavak: [SWITCHPORT_SZO],
    vegrehajt(ctx) {
      for (const p of tagokkal(ctx)) kapcsoloporttA(ctx, p);
      csatornaValtozott(ctx.eszkoz, { azonnal: true });
      ctx.modValt('konfig-if', { portok: ctx.kontextus.portok });
    },
  },
  {
    modok: IF_KAPCSOLO,
    szavak: [SWITCHPORT_SZO, { szo: 'trunk', sugo: 'Trunk-beállítások' }, { szo: 'encapsulation', sugo: 'A trunk becsomagolása (802.1Q vagy ISL)' },
      { szo: 'dot1q', sugo: 'IEEE 802.1Q címkézés' }],
    vegrehajt(ctx) {
      for (const p of tagokkal(ctx)) p.encapsulation = 'dot1q';
    },
  },
  {
    modok: IF_KAPCSOLO,
    szavak: [SWITCHPORT_SZO, { szo: 'trunk', sugo: 'Trunk-beállítások' }, { szo: 'encapsulation', sugo: 'A trunk becsomagolása (802.1Q vagy ISL)' },
      { szo: 'negotiate', sugo: 'A két switch egyezteti (gyári érték)' }],
    vegrehajt(ctx) {
      for (const p of tagokkal(ctx)) p.encapsulation = '';
    },
  },
  {
    modok: ['felhasznalo', 'priv'],
    szavak: [{ szo: 'show', sugo: 'Információk megjelenítése az eszközről' }, { szo: 'interfaces', sugo: 'Az interfészek (portok) állapota' },
      { param: 'interfesz', kulcs: 'interfesz', sugo: 'Az interfész neve' }, { szo: 'switchport', sugo: 'Kapcsolóport-beállítások: él-e a switchport, üzemmód, VLAN' }],
    lapozhato: true,
    vegrehajt(ctx, { interfesz }) {
      ctx.kiir(...showInterfacesSwitchport(ctx.eszkoz, interfesz));
    },
  },
];

// ---------------------------------------------------------------------------
// A routertől átvett parancsok (a routermag ugyanaz, csak az interfész-módok mások)
// ---------------------------------------------------------------------------

const IP_CIM = routerKonfigParancsok
  .filter((p) => ['konfig-if::ip address <ipv4> <ipv4>', 'konfig-if|konfig-if-tartomany::no ip address'].includes(jel(p)))
  .map((p) => ({ ...p, modok: ['konfig-if-l3', 'konfig-if-svi'] }));

const IP_ROUTE = routerKonfigParancsok.filter((p) => /^konfig::(no )?ip route /.test(jel(p)));

const KIMENETEK = routerExecParancsok.filter((p) => {
  const j = jel(p);
  return /^felhasznalo\|priv::show ip (route|interface brief|arp)\b/.test(j) && !/ipv6/.test(j)
    || /^felhasznalo\|priv::(ping|traceroute) <ipv4>/.test(j);
});

/** „show interfaces <port>”: a port részletes kimenete még nincs meg (a „switchport” változat igen). */
const SHOW_IF_PORT = {
  modok: ['felhasznalo', 'priv'],
  szavak: [{ szo: 'show', sugo: 'Információk megjelenítése az eszközről' }, { szo: 'interfaces', sugo: 'Az interfészek (portok) állapota' },
    { param: 'interfesz', kulcs: 'interfesz', sugo: 'Az interfész neve' }],
  nincsMeg: true,
  vegrehajt(ctx) {
    ctx.kiir('[Szimulátor] A(z) „show interfaces <port>” parancs a valódi eszközön létezik, de a szimulátorban még nincs meg. '
      + 'A „show interfaces <port> switchport”, a „show interfaces status” és a „show ip interface brief” megvan.', '');
  },
};

export const l3SwitchParancsok = [...sajat, SHOW_IF_PORT, ...IP_CIM, ...IP_ROUTE, ...KIMENETEK];

/** Az L3 switch még hiányzó parancsai (a 2960-as listájából a megvalósultak kikerültek). */
export const l3MegNincsParancsok = megNincsBol({
  felhasznalo: ['connect', 'disconnect', 'ssh', 'telnet', 'terminal', 'show interfaces', 'show vtp counters'],
  priv: ['clear', 'clock', 'connect', 'copy', 'debug', 'delete', 'dir', 'disconnect', 'erase', 'more', 'reload', 'setup', 'ssh',
    'telnet', 'terminal', 'undebug', 'write', 'show interfaces', 'show vtp counters'],
  konfig: ['aaa', 'access-list', 'banner', 'boot', 'cdp', 'clock', 'crypto', 'default', 'enable', 'line', 'logging', 'mac', 'ntp',
    'service', 'snmp-server', 'spanning-tree uplinkfast', 'spanning-tree backbonefast', 'spanning-tree etherchannel', 'spanning-tree transmit', 'spanning-tree loopguard', 'username', 'vtp pruning', 'vtp interface', 'vtp file', 'ip dhcp', 'ip domain-name',
    'ip ssh', 'ip access-list', 'ip name-server', 'ip default-gateway', 'router'],
  'konfig-if': ['cdp', 'description', 'duplex', 'spanning-tree etherchannel', 'speed', 'switchport trunk allowed',
    'switchport trunk native', 'switchport trunk pruning', 'switchport nonegotiate', 'switchport port-security', 'switchport voice'],
  'konfig-if-tartomany': ['cdp', 'description', 'duplex', 'spanning-tree etherchannel', 'speed', 'switchport trunk allowed',
    'switchport trunk native', 'switchport trunk pruning', 'switchport nonegotiate', 'switchport port-security', 'switchport voice'],
  'konfig-if-l3': ['cdp', 'description', 'duplex', 'speed', 'ip helper-address', 'ip access-group', 'ip ospf', 'ip mtu'],
  'konfig-if-svi': ['description', 'ip helper-address', 'ip access-group', 'ip ospf', 'ip mtu'],
});

export { sviKeres };
