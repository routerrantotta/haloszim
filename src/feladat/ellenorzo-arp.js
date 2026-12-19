/**
 * Céltípusok az ARP-hoz és a proxy ARP-hoz – gyártófüggetlenek (Cisco és MikroTik is ugyanabba a mezőbe ír).
 *   arp-statikus { eszkoz, ip, mac?, nincs? }   – statikus ARP-bejegyzés (Cisco: arp …, MikroTik: /ip arp add, PC: arp -s);
 *                                                  nincs: true – ellenpróba: NE legyen statikus bejegyzés ehhez az IP-hez
 *   arp-idokorlat { eszkoz, port, mp }          – az ARP-bejegyzések élettartama a porton, másodpercben
 *   proxy-arp { eszkoz, port, be }              – be van-e kapcsolva a proxy ARP (Ciscón gyárilag be, MikroTiken gyárilag ki)
 */
import { routerPort } from '../modell/router.js';
import { ARP_IDOKORLAT_CISCO } from '../mag/router.js';

const tiszta = (s) => String(s).replace(/[^0-9a-f]/gi, '').toLowerCase();

export const ARP_CELOK = {
  'arp-statikus'(f, c) {
    const b = f.eszkoz(c.eszkoz).arpTabla[c.ip];
    const statikus = !!(b && b.statikus);
    if (c.nincs) {
      return statikus
        ? { ok: false, megjegyzes: `${c.eszkoz}-en még van statikus ARP-bejegyzés a ${c.ip} címhez – pedig nem kellene.` }
        : { ok: true, megjegyzes: `${c.eszkoz}-en nincs statikus ARP-bejegyzés a ${c.ip} címhez – ahogy kell.` };
    }
    if (!statikus) return { ok: false, megjegyzes: `${c.eszkoz}-en nincs statikus ARP-bejegyzés a ${c.ip} címhez.` };
    if (c.mac && tiszta(b.mac) !== tiszta(c.mac)) return { ok: false, megjegyzes: `${c.ip} statikus MAC-je ${tiszta(b.mac)} (${tiszta(c.mac)} kellene).` };
    return { ok: true, megjegyzes: `${c.eszkoz}: statikus ARP ${c.ip} → ${tiszta(b.mac)}.` };
  },
  'arp-idokorlat'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const p = routerPort(r, c.port);
    const mp = p.arpIdo != null ? p.arpIdo : (r.gyarto === 'mikrotik' ? null : ARP_IDOKORLAT_CISCO);
    return mp === c.mp
      ? { ok: true, megjegyzes: `${c.port}: az ARP-bejegyzések ${c.mp} másodpercig élnek.` }
      : { ok: false, megjegyzes: `${c.port}: az ARP-időkorlát most ${mp === null ? 'auto' : `${mp} mp`} (${c.mp} mp kellene).` };
  },
  'proxy-arp'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const p = routerPort(r, c.port);
    const be = r.gyarto === 'mikrotik' ? p.arp === 'proxy-arp' : p.proxyArp !== false;
    return be === c.be
      ? { ok: true, megjegyzes: `${c.port}: a proxy ARP ${be ? 'be van kapcsolva' : 'ki van kapcsolva'}.` }
      : { ok: false, megjegyzes: `${c.port}: a proxy ARP most ${be ? 'be' : 'ki'} van kapcsolva (${c.be ? 'be' : 'ki'} kellene).` };
  },
};
