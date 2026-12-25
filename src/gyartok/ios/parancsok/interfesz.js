/**
 * Interfész-parancsok: interface, interface range, shutdown, no shutdown.
 */

import { SZO } from './alap.js';
import { portKeres } from '../../../modell/switch.js';
import { portValtozott } from '../../../mag/halozat.js';
import { poVaros } from './etherchannel.js';
import { csatornaValtozott, poKeres } from '../../../mag/etherchannel.js';

/** A köteg hibás állapota (err-disabled) a port vagy a Port-channel „shutdown / no shutdown” parancsával oldódik fel. */
function csatornaHibaTorol(sw, p) {
  const po = p.logikai ? p : p.csatorna && poKeres(sw, p.csatorna.po);
  if (po) po.errdisabled = null;
}

const INTERFACE_SZO = { szo: 'interface', sugo: 'Interfész (port) kiválasztása a beállításhoz' };
const IF_MODOK = ['konfig-if', 'konfig-if-tartomany', 'konfig-if-l3', 'konfig-if-svi'];

/** Az interface parancs (a router saját változatot használ, mert ott Loopback is létrehozható). */
export const interfeszValaszto = {
  modok: ['konfig'],
  szavak: [INTERFACE_SZO, { param: 'interfesz', kulcs: 'interfesz', sugo: 'Az interfész neve' }],
  vegrehajt(ctx, { interfesz }) {
    poVaros(ctx, interfesz);
    ctx.modValt('konfig-if', { portok: [interfesz] });
  },
};

/** interface range, shutdown, no shutdown – switchen és routeren is. */
export const interfeszKozos = [
  {
    modok: ['konfig'],
    szavak: [
      INTERFACE_SZO,
      { szo: 'range', sugo: 'Több interfész kiválasztása egyszerre (pl. fa0/1 - 4)' },
      { param: 'interfesz-tartomany', kulcs: 'portok', sugo: 'Interfészek listája vagy tartománya' },
    ],
    vegrehajt(ctx, { portok }) {
      ctx.modValt('konfig-if-tartomany', { portok });
    },
  },
  {
    modok: IF_MODOK,
    szavak: [{ szo: 'shutdown', sugo: 'Az interfész lekapcsolása' }],
    vegrehajt(ctx) {
      for (const nev of ctx.kontextus.portok) {
        const p = portKeres(ctx.eszkoz, nev);
        p.errdisabled = null;
        if (p.ps) p.ps.sertes = 0;
        csatornaHibaTorol(ctx.eszkoz, p);
        if (!p.leallitva) {
          p.leallitva = true;
          ctx.naplo(`%LINK-5-CHANGED: Interface ${p.nev}, changed state to administratively down`);
          if (p.virtualis) ctx.naplo(`%LINEPROTO-5-UPDOWN: Line protocol on Interface ${p.nev}, changed state to down`);
          portValtozott(ctx.eszkoz, p);
        }
      }
    },
  },
  {
    modok: IF_MODOK,
    szavak: [SZO.no, { szo: 'shutdown', sugo: 'Az interfész bekapcsolása' }],
    vegrehajt(ctx) {
      // Ha van kábel, a link néhány másodperc múlva feljön (az üzenetek a hálózattól jönnek);
      // kábel nélkül a port „down” marad, és nincs üzenet.
      for (const nev of ctx.kontextus.portok) {
        const p = portKeres(ctx.eszkoz, nev);
        // A port security által letiltott portot a „no shutdown” egymagában nem hozza vissza (előbb shutdown kell).
        if (['psecure-violation', 'dhcp-rate-limit', 'arp-inspection'].includes(p.errdisabled) && !p.leallitva) continue;
        p.errdisabled = null;
        csatornaHibaTorol(ctx.eszkoz, p);
        if (!p.leallitva) {
          csatornaValtozott(ctx.eszkoz, { azonnal: true });
          continue;
        }
        p.leallitva = false;
        portValtozott(ctx.eszkoz, p);
        // Az SVI-nek nincs kábele: ha a VLAN-ban van működő port, azonnal feljön.
        if (p.virtualis && p.fent) {
          ctx.naplo(`%LINK-3-UPDOWN: Interface ${p.nev}, changed state to up`);
          ctx.naplo(`%LINEPROTO-5-UPDOWN: Line protocol on Interface ${p.nev}, changed state to up`);
        }
      }
    },
  },
];

export const interfeszParancsok = [interfeszValaszto, ...interfeszKozos];
