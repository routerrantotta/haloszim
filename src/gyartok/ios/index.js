/**
 * Az IOS-szerű parancssor „személyisége”: minden, ami erre a parancssorra jellemző.
 * A munkamenet (cli/terminal-munkamenet.js) ezt kapja meg; egy másik gyártó (pl. MikroTik)
 * később egy ugyanilyen felépítésű, saját fájlt kap.
 */

import { dhcpParancsok } from './parancsok/dhcp.js';
import { MODOK } from './modok.js';
import { formazHiba, formazSugo } from './uzenetek.js';
import { alapParancsok } from './parancsok/alap.js';
import { vlanParancsok } from './parancsok/vlan.js';
import { interfeszParancsok, interfeszKozos } from './parancsok/interfesz.js';
import { showParancsok } from './parancsok/show.js';
import { switchportParancsok } from './parancsok/switchport.js';
import { macLinkParancsok } from './parancsok/mac-link.js';
import { vtpParancsok } from './parancsok/vtp.js';
import { megNincsParancsok, routerMegNincsParancsok } from './parancsok/meg-nincs.js';
import { routerKonfigParancsok } from './parancsok/router.js';
import { routerExecParancsok } from './parancsok/router-exec.js';
import { ospfParancsok } from './parancsok/ospf.js';
import { eigrpParancsok } from './parancsok/eigrp.js';
import { bgpParancsok } from './parancsok/bgp.js';
import { l3SwitchParancsok, l3MegNincsParancsok } from './parancsok/l3switch.js';
import { stpParancsok } from './parancsok/stp.js';
import { aclParancsok } from './parancsok/acl.js';
import { zbfParancsok } from './parancsok/zbf.js';
import { natParancsok } from './parancsok/nat.js';
import { arpParancsok } from './parancsok/arp.js';
import { alapBiztonsagParancsok } from './parancsok/alapbiztonsag.js';
import { etherchannelParancsok } from './parancsok/etherchannel.js';
import { portBiztonsagParancsok } from './parancsok/portbiztonsag.js';
import { snoopingParancsok } from './parancsok/snooping.js';
import { slaParancsok } from './parancsok/sla.js';
import { felugyeletParancsok } from './parancsok/felugyelet.js';
import { spanSwitchParancsok, netflowRouterParancsok } from './parancsok/megfigyeles.js';
import { fhrpParancsok } from './parancsok/fhrp.js';
import { portTipusok } from '../../modell/switch.js';
import { routerPortTipusok } from '../../modell/router.js';

/** A porttípusok magyarázata a ? súgóhoz. */
const TIPUS_LEIRASOK = {
  FastEthernet: 'FastEthernet (100 Mbit/s) port',
  GigabitEthernet: 'GigabitEthernet (1 Gbit/s) port',
  Serial: 'Soros (WAN) port',
  Loopback: 'Loopback (virtuális, mindig működő) interfész',
  Vlan: 'VLAN-interfész (SVI): a VLAN átjárója az L3 switchen',
  'Port-channel': 'Port-channel (EtherChannel): több fizikai link egy logikai linkként',
};

export const ios = {
  nev: 'ios',
  felirat: 'IOS-szerű parancssor',
  modok: MODOK,
  kezdoMod: 'felhasznalo',
  parancsok: [...alapParancsok, ...vlanParancsok, ...interfeszParancsok, ...switchportParancsok, ...macLinkParancsok, ...showParancsok, ...vtpParancsok, ...stpParancsok, ...etherchannelParancsok, ...portBiztonsagParancsok, ...snoopingParancsok, ...spanSwitchParancsok, ...megNincsParancsok],
  formazHiba,
  formazSugo,

  /** Az értelmezőnek szükséges eszközadatok. */
  kornyezet(eszkoz) {
    return { portTipusok: portTipusok(eszkoz), tipusLeirasok: TIPUS_LEIRASOK };
  },

  /**
   * Módváltáskor: ha a konfigurációs módból kilépünk, az eszköz naplóüzenetet ír
   * (először kiírja az új promptot, utána jön az üzenet – így néz ki a valódi konzolon is).
   */
  modValtasKor(regi, uj, ctx) {
    if (MODOK[regi].konfig && !MODOK[uj].konfig) {
      ctx.kiir(ctx.prompt());
      ctx.naplo('%SYS-5-CONFIG_I: Configured from console by console');
    }
  },

  /** Ctrl+Z: konfigurációs módból vissza a privilegizált módba. */
  ctrlZ(ctx) {
    if (MODOK[ctx.mod].konfig) ctx.modValt('priv');
  },
};

/**
 * A router (ISR 4331 jellegű) parancssora: ugyanaz a „személyiség”, más parancskészlettel
 * (nincs VLAN, switchport, VTP; van IP-cím, routing, RIP, OSPF, EIGRP, BGP, ping, traceroute, debug).
 */
export const iosRouter = {
  ...ios,
  parancsok: [...alapParancsok, ...interfeszKozos, ...routerKonfigParancsok, ...routerExecParancsok, ...ospfParancsok, ...eigrpParancsok, ...bgpParancsok,
    ...aclParancsok, ...zbfParancsok, ...natParancsok, ...arpParancsok, ...fhrpParancsok, ...slaParancsok, ...alapBiztonsagParancsok, ...dhcpParancsok, ...felugyeletParancsok, ...netflowRouterParancsok, ...routerMegNincsParancsok],
  kornyezet(eszkoz) {
    return { portTipusok: routerPortTipusok(eszkoz), tipusLeirasok: TIPUS_LEIRASOK };
  },
};

/**
 * A többrétegű (L3) switch (Catalyst 3560 jellegű) parancssora: a 2960-as parancsai, kiegészítve az
 * SVI-kkel, a routolt portokkal, az „ip routing”-gal, a statikus útvonalakkal és a routeres show/ping-parancsokkal.
 */
export const iosL3Switch = {
  ...ios,
  parancsok: [
    ...[...alapParancsok, ...vlanParancsok, ...interfeszKozos, ...switchportParancsok, ...macLinkParancsok, ...showParancsok, ...vtpParancsok, ...stpParancsok, ...etherchannelParancsok, ...snoopingParancsok, ...spanSwitchParancsok],
    ...l3SwitchParancsok,
    ...l3MegNincsParancsok,
  ],
  kornyezet(eszkoz) {
    const tipusok = { ...portTipusok(eszkoz), Vlan: Array.from({ length: 4094 }, (_, i) => String(i + 1)) };
    return { portTipusok: tipusok, tipusLeirasok: TIPUS_LEIRASOK };
  },
};

/** Az eszköz típusához illő személyiség. */
export function szemelyiseg(eszkoz) {
  if (eszkoz && eszkoz.tipus === 'router') return iosRouter;
  if (eszkoz && eszkoz.l3) return iosL3Switch;
  return ios;
}
