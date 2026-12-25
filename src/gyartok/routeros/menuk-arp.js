/**
 * MikroTik /ip arp (RouterOS 7 jellegű): az ARP-tábla. A dinamikus (tanult) sorok csak olvashatók,
 * statikus sort fel lehet venni, módosítani és törölni. A statikus sorok forrása a r.mtArpStatikus lista;
 * a mag (mag/router.js arpKeres) az r.arpTabla-ból dolgozik, ezért a lista változásakor szinkronizálunk.
 * A súgószövegek saját megfogalmazások.
 */

import { KOMMENT } from './menuk.js';
import { macSzoveg } from '../../modell/mikrotik.js';
import { ipSzam, ipSzoveg } from '../../mag/ip.js';
import { l3Portok } from '../../mag/l3.js';
import { portHalozataban } from '../../mag/router.js';

/** MAC-cím AA:BB:CC:DD:EE:FF alakban → belső alak (12 kisbetűs hexa számjegy). */
function macElemez(v, sw, t) {
  if (!/^([0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}$/.test(v)) return { ok: false, hiba: `invalid value for argument ${t.nev}` };
  return { ok: true, ertek: v.replace(/:/g, '').toLowerCase() };
}

function cimElemez(v, sw, t) {
  const n = ipSzam(v);
  if (n === null || !/^\d+\.\d+\.\d+\.\d+$/.test(v)) return { ok: false, hiba: `invalid value for argument ${t.nev}` };
  return { ok: true, ertek: ipSzoveg(n) };
}

/** A statikus lista és a mag ARP-táblája összehangolása. */
export function mtArpSzinkron(r) {
  for (const k of Object.keys(r.arpTabla)) if (r.arpTabla[k].statikus && !r.arpTabla[k].dhcp) delete r.arpTabla[k];
  for (const s of r.mtArpStatikus || []) {
    if (!s.ip || !s.mac || s.letiltva) continue;
    r.arpTabla[s.ip] = { mac: s.mac, port: s.port || '', ido: 0, statikus: true };
  }
  if (r.halozat) r.halozat.esemeny({ tipus: 'allapot' });
}

function dinamikusok(r) {
  return Object.entries(r.arpTabla).filter(([, b]) => !b.statikus || b.dhcp).map(([ip, b]) => ({
    ip, mac: b.mac, port: b.port, komment: '', letiltva: false, _dinamikus: true, _dhcp: !!b.dhcp,
  }));
}

export const arpLista = {
  lista: true,
  nevMezo: null,
  szekcio: '/ip arp',
  elemek: (r) => [...(r.mtArpStatikus || []), ...dinamikusok(r)].sort((a, b) => ipSzam(a.ip) - ipSzam(b.ip)),
  tulajdonsagok: [
    { nev: 'address', tipus: 'ipv4', mezo: 'ip', kotelezo: true, elemez: cimElemez, sugo: 'Az IP-cím, amelyhez a MAC-cím tartozik' },
    {
      nev: 'mac-address', tipus: 'szoveg', mezo: 'mac', elemez: macElemez, olvas: (e) => (e.mac ? macSzoveg(e.mac) : ''),
      sugo: 'A MAC-cím, pl. 00:0C:29:AA:BB:01',
    },
    { nev: 'interface', tipus: 'interfesz', fajtak: ['ether', 'bond', 'vlan', 'bridge'], mezo: 'port', kotelezo: true, sugo: 'Melyik interfészen érhető el ez a cím' },
    KOMMENT,
    { nev: 'disabled', tipus: 'bool', mezo: 'letiltva', alap: false, sugo: 'Le van-e tiltva a sor (yes = nem használja a router)' },
  ],
  zaszlok: [
    { betu: 'X', nev: 'disabled', fn: (e) => !!e.letiltva, csoport: 0 },
    { betu: 'I', nev: 'invalid', fn: (e, r) => !e._dinamikus && !!e.ip && !l3Portok(r).some((p) => p.ip && portHalozataban(p, e.ip)), csoport: 0 },
    { betu: 'H', nev: 'DHCP', fn: (e) => !!e._dhcp, csoport: 0 },
    { betu: 'D', nev: 'dynamic', fn: (e) => !!e._dinamikus, csoport: 0 },
    { betu: 'C', nev: 'complete', fn: (e) => !!e._dinamikus, csoport: 0 },
  ],
  oszlopok: [
    { cim: 'ADDRESS', ertek: (e) => e.ip },
    { cim: 'MAC-ADDRESS', ertek: (e) => (e.mac ? macSzoveg(e.mac) : '') },
    { cim: 'INTERFACE', ertek: (e) => e.port || '' },
  ],
  hozzaad(r, ertekek) {
    if (!r.mtArpStatikus) r.mtArpStatikus = [];
    if (ertekek.address && r.mtArpStatikus.some((s) => s.ip === ertekek.address)) return 'failure: already have such entry';
    const s = { ip: '', mac: '', port: '', komment: '', letiltva: false };
    r.mtArpStatikus.push(s);
    return { elem: s };
  },
  modosit(r, e) {
    return e._dinamikus ? 'failure: can not modify dynamic entry' : null;
  },
  torol(r, e) {
    if (e._dinamikus) delete r.arpTabla[e.ip];
    r.mtArpStatikus = (r.mtArpStatikus || []).filter((x) => x !== e);
  },
  utana: (r) => mtArpSzinkron(r),
  reszletek(r, e) {
    const s = [['address', e.ip], ['mac-address', e.mac ? macSzoveg(e.mac) : ''], ['interface', e.port || '']];
    if (e.komment) s.push(['comment', e.komment]);
    return s.filter(([, v]) => v !== '');
  },
};
