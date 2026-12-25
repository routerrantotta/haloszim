/**
 * Junos-szerű biztonsági zónák és szabályzatok (SRX). Állapottartó: az engedett kapcsolat válaszai
 * maguktól visszajöhetnek. Csak akkor hat, ha van legalább egy zóna beállítva – a zónák nélküli
 * feladatokban a router egyszerűen csomagot továbbít.
 *
 * r.junosBiztonsag = { zonak: { <név>: { portok, szolgaltatasok, protokollok } },
 *                      szabalyok: [ { honnan, hova, nev, forras: [előtag|'any'], cel, alkalmazas, muvelet, talalat } ] }
 */
import { ipSzam, halozatSzam } from './ip.js';
import { ctKeres, ctRogzit } from './tuzfal.js';

/** A szimulátor által ismert beépített alkalmazások: protokoll, célport, ICMP echo. */
export const JUNOS_ALKALMAZASOK = {
  any: {},
  'junos-http': { proto: 'tcp', port: 80 },
  'junos-https': { proto: 'tcp', port: 443 },
  'junos-telnet': { proto: 'tcp', port: 23 },
  'junos-ssh': { proto: 'tcp', port: 22 },
  'junos-dns-udp': { proto: 'udp', port: 53 },
  'junos-ping': { proto: 'icmp', echo: true },
  'junos-icmp-all': { proto: 'icmp' },
};

export const vanZona = (r) => !!(r.junosBiztonsag && Object.keys(r.junosBiztonsag.zonak).length);

/** Melyik zónában van a port (vagy null). */
export function portZonaja(r, portNev) {
  const z = vanZona(r) && Object.entries(r.junosBiztonsag.zonak).find(([, v]) => v.portok.includes(portNev));
  return z ? z[0] : null;
}

const benne = (lista, ip) => lista.some((e) => {
  if (e === 'any') return true;
  const [c, h] = e.split('/');
  const hossz = h === undefined ? 32 : Number(h);
  return halozatSzam(ipSzam(ip), hossz) === halozatSzam(ipSzam(c), hossz);
});

const portja = (cs) => (cs.protokoll === 'tcp' && cs.tcp ? cs.tcp.celPort : cs.protokoll === 'udp' && cs.udp ? cs.udp.port : cs.protokoll === 'bgp' ? 179 : null);

function alkalmazasIllik(nev, cs) {
  const a = JUNOS_ALKALMAZASOK[nev];
  if (!a) return false;
  const proto = cs.protokoll === 'bgp' ? 'tcp' : cs.protokoll;
  if (a.proto && a.proto !== proto) return false;
  if (a.port && portja(cs) !== a.port) return false;
  return !a.echo || (!!cs.icmp && cs.icmp.tipus === 'echo-keres');
}

/** Átmenő csomag döntése. @returns {{engedi: boolean, ok: string, szabaly?: Object, ismert?: boolean}} */
export function zonaDont(h, r, beNev, kiNev, cs, { szaraz = false } = {}) {
  if (!vanZona(r)) return { engedi: true, ok: 'nincs zóna beállítva' };
  if (!szaraz && h && ctKeres(r, cs, h.ora.ido)) return { engedi: true, ismert: true, ok: 'ismert kapcsolat' };
  if (cs.protokoll === 'icmp' && cs.icmp && cs.icmp.eredeti) return { engedi: true, ok: 'kapcsolathoz tartozó hibaüzenet' };
  const honnan = portZonaja(r, beNev);
  const hova = portZonaja(r, kiNev);
  if (!honnan || !hova) return { engedi: false, ok: `a(z) ${honnan ? kiNev : beNev} interfész egyik zónában sincs` };
  const sz = r.junosBiztonsag.szabalyok.find((x) => x.honnan === honnan && x.hova === hova
    && benne(x.forras, cs.forrasIp) && benne(x.cel, cs.celIp) && x.alkalmazas.some((a) => alkalmazasIllik(a, cs)));
  if (!sz) return { engedi: false, ok: `nincs szabály, amely a ${honnan} → ${hova} irányban engedné (alapból tilos)` };
  if (!szaraz) sz.talalat++;
  return { engedi: sz.muvelet === 'permit', szabaly: sz, ok: `a ${honnan} → ${hova} „${sz.nev}” szabály ${sz.muvelet === 'permit' ? 'engedi' : 'tiltja'}` };
}

/** A routernek szóló csomag: a zóna host-inbound-traffic beállítása dönt. */
export function zonaHelyi(h, r, beNev, cs, { szaraz = false } = {}) {
  if (!vanZona(r)) return { engedi: true, ok: '' };
  if (!szaraz && h && ctKeres(r, cs, h.ora.ido)) return { engedi: true, ok: 'ismert kapcsolat' };
  if (cs.protokoll === 'icmp' && cs.icmp && cs.icmp.tipus !== 'echo-keres') return { engedi: true, ok: '' };
  const zona = portZonaja(r, beNev);
  if (!zona) return { engedi: false, ok: `a(z) ${beNev} interfész egyik zónában sincs` };
  const z = r.junosBiztonsag.zonak[zona];
  const port = portja(cs);
  let kell;
  let hol = z.szolgaltatasok;
  if (cs.protokoll === 'icmp') kell = 'ping';
  else if (cs.protokoll === 'ospf') [kell, hol] = ['ospf', z.protokollok];
  else if (cs.protokoll === 'bgp' || (cs.protokoll === 'tcp' && port === 179)) [kell, hol] = ['bgp', z.protokollok];
  else if (port === 22) kell = 'ssh';
  else if (port === 23) kell = 'telnet';
  else if (port === 67) kell = 'dhcp';
  else kell = 'all';
  return hol.includes(kell) || hol.includes('all') ? { engedi: true, ok: '' }
    : { engedi: false, ok: `a ${zona} zónában a routernek szóló „${kell === 'all' ? `${cs.protokoll} ${port ?? ''}`.trim() : kell}” forgalom nincs engedve (host-inbound-traffic)` };
}

/** Az engedett (vagy a router által küldött) kapcsolat rögzítése, hogy a válasz visszajöhessen. */
export function zonaRogzit(h, r, cs) {
  if (vanZona(r)) ctRogzit(h, r, cs, { gyarto: 'cisco' });
}
