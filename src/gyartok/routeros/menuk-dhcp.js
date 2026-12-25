/**
 * MikroTik DHCP (RouterOS 7 jellegű): /ip pool, /ip dhcp-server (network, lease), /ip dhcp-relay, /ip dhcp-client.
 * A működés: mag/dhcp.js. A súgószövegek saját megfogalmazások.
 */

import { KOMMENT, LETILTVA } from './menuk.js';
import { macSzoveg, mtUtSzinkron } from '../../modell/mikrotik.js';
import { mtCimSzinkron } from '../../modell/mikrotik-router.js';
import { dhcpMegszakit, routerDhcpIndit, tartomanyok, MT_BERLET } from '../../mag/dhcp.js';
import { ipSzam, ipSzoveg, halozatSzam } from '../../mag/ip.js';

const hibas = (t) => ({ ok: false, hiba: `invalid value for argument ${t.nev}` });
const ipE = (v) => /^\d+\.\d+\.\d+\.\d+$/.test(v) && ipSzam(v) !== null;

function frissit(r) {
  if (r.halozat) r.halozat.esemeny({ tipus: 'allapot' });
}

/** 1d, 8h, 30m, 1d2h, 00:30:00 vagy másodperc → másodperc */
function idoElemez(v, sw, t) {
  if (/^\d+$/.test(v)) return { ok: true, ertek: Number(v) };
  const o = /^(\d+):(\d\d):(\d\d)$/.exec(v);
  if (o) return { ok: true, ertek: Number(o[1]) * 3600 + Number(o[2]) * 60 + Number(o[3]) };
  const m = /^(?:(\d+)w)?(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(v);
  if (!m || v === '') return hibas(t);
  const [, w = 0, d = 0, h = 0, p = 0, s = 0] = m;
  return { ok: true, ertek: Number(w) * 604800 + Number(d) * 86400 + Number(h) * 3600 + Number(p) * 60 + Number(s) };
}

export function idoIr(mp) {
  const d = Math.floor(mp / 86400);
  const h = Math.floor(mp / 3600) % 24;
  const m = Math.floor(mp / 60) % 60;
  const s = mp % 60;
  return `${d ? `${d}d` : ''}${h ? `${h}h` : ''}${m ? `${m}m` : ''}${s ? `${s}s` : ''}` || '0s';
}

const cimElemez = (v, sw, t) => (ipE(v) ? { ok: true, ertek: ipSzoveg(ipSzam(v)) } : hibas(t));
const cimListaElemez = (v, sw, t) => (v.split(',').every(ipE) ? { ok: true, ertek: v } : hibas(t));
const macElemez = (v, sw, t) => (/^([0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}$/.test(v) ? { ok: true, ertek: v.replace(/:/g, '').toLowerCase() } : hibas(t));
const IFEK = ['ether', 'bond', 'vlan', 'bridge'];

const lista = (r, mezo) => r[mezo] || (r[mezo] = []);

/** Közös váz: egy egyszerű, névvel vagy sorszámmal kezelt lista. */
function egyszeru({ mezo, uj, ...tobbi }) {
  return {
    lista: true,
    nevMezo: null,
    elemek: (r) => lista(r, mezo),
    zaszlok: [{ betu: 'X', nev: 'DISABLED', fn: (e) => !!e.letiltva, csakHaVan: true }],
    hozzaad(r, ertekek) {
      const e = uj(r, ertekek);
      if (typeof e === 'string') return e;
      lista(r, mezo).push(e);
      return { elem: e };
    },
    torol(r, e) {
      r[mezo] = lista(r, mezo).filter((x) => x !== e);
    },
    utana: frissit,
    ...tobbi,
  };
}

const vanNev = (r, mezo, nev) => lista(r, mezo).some((x) => x.nev === nev);
const szabadNev = (r, mezo, elo) => {
  let i = 1;
  while (vanNev(r, mezo, `${elo}${i}`)) i++;
  return `${elo}${i}`;
};

export const poolLista = egyszeru({
  mezo: 'mtPoolok',
  nevMezo: 'name',
  szekcio: '/ip pool',
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', mezo: 'nev', sugo: 'A címtartomány (pool) neve' },
    {
      nev: 'ranges', tipus: 'szoveg', mezo: 'ranges', kotelezo: true, sugo: 'A kiosztható címek, pl. 192.168.10.100-192.168.10.199',
      elemez: (v, sw, t) => (tartomanyok(v) ? { ok: true, ertek: v } : hibas(t)),
    },
  ],
  uj: (r, e) => (e.name && vanNev(r, 'mtPoolok', e.name) ? 'failure: pool with such name exists' : { nev: szabadNev(r, 'mtPoolok', 'pool'), ranges: '' }),
  oszlopok: [{ cim: 'NAME', ertek: (e) => e.nev }, { cim: 'RANGES', ertek: (e) => e.ranges }],
});

export const dhcpServerLista = egyszeru({
  mezo: 'mtDhcpSzerverek',
  nevMezo: 'name',
  szekcio: '/ip dhcp-server',
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', mezo: 'nev', sugo: 'A DHCP-szerver neve' },
    { nev: 'interface', tipus: 'interfesz', fajtak: IFEK, mezo: 'interfesz', kotelezo: true, sugo: 'Melyik interfészen figyel' },
    { nev: 'address-pool', tipus: 'nev', mezo: 'pool', sugo: 'Melyik /ip pool címeiből oszt' },
    { nev: 'lease-time', tipus: 'szoveg', elemez: idoElemez, sugo: 'Bérleti idő, pl. 8h vagy 1d', olvas: (e) => idoIr(e.berlet), ir: (e, v) => { e.berlet = v; } },
    { nev: 'relay', tipus: 'ipv4', elemez: cimElemez, mezo: 'relay', sugo: 'Ennek a relaynek a kéréseit szolgálja ki (a relay címe a kliens hálózatában)' },
    { nev: 'add-arp', tipus: 'bool', mezo: 'addArp', alap: false, sugo: 'A kiosztott címek bekerülnek az ARP-táblába (arp=reply-only mellé)' },
    LETILTVA,
    KOMMENT,
  ],
  uj(r, e) {
    if (e.name && vanNev(r, 'mtDhcpSzerverek', e.name)) return 'failure: server with such name already exists';
    if (e['address-pool'] && e['address-pool'] !== 'static-only' && !vanNev(r, 'mtPoolok', e['address-pool'])) return 'input does not match any value of address-pool';
    return { nev: szabadNev(r, 'mtDhcpSzerverek', 'dhcp'), interfesz: '', pool: 'static-only', berlet: MT_BERLET, relay: '', letiltva: false, komment: '' };
  },
  oszlopok: [
    { cim: 'NAME', ertek: (e) => e.nev }, { cim: 'INTERFACE', ertek: (e) => e.interfesz },
    { cim: 'RELAY', ertek: (e) => e.relay }, { cim: 'ADDRESS-POOL', ertek: (e) => e.pool }, { cim: 'LEASE-TIME', ertek: (e) => idoIr(e.berlet) },
  ],
});

export const dhcpNetworkLista = egyszeru({
  mezo: 'mtDhcpHalozatok',
  szekcio: '/ip dhcp-server network',
  zaszlok: [],
  tulajdonsagok: [
    {
      nev: 'address', tipus: 'cim', kotelezo: true, sugo: 'A hálózat előtaghosszal, pl. 192.168.10.0/24',
      olvas: (e) => `${e.cim}/${e.hossz}`,
      ir: (e, v) => { e.cim = ipSzoveg(halozatSzam(ipSzam(v.cim), v.hossz)); e.hossz = v.hossz; },
    },
    { nev: 'gateway', tipus: 'ipv4', elemez: cimElemez, mezo: 'gateway', sugo: 'A kliensek alapértelmezett átjárója' },
    { nev: 'dns-server', tipus: 'szoveg', elemez: cimListaElemez, mezo: 'dns', sugo: 'DNS-szerver(ek), vesszővel' },
    { nev: 'domain', tipus: 'szoveg', mezo: 'domain', sugo: 'Tartománynév' },
    KOMMENT,
  ],
  uj: () => ({ cim: '', hossz: 24, gateway: '', dns: '', domain: '', komment: '' }),
  oszlopok: [
    { cim: 'ADDRESS', ertek: (e) => `${e.cim}/${e.hossz}` }, { cim: 'GATEWAY', ertek: (e) => e.gateway },
    { cim: 'DNS-SERVER', ertek: (e) => e.dns }, { cim: 'DOMAIN', ertek: (e) => e.domain },
  ],
});

export const dhcpLeaseLista = egyszeru({
  mezo: 'mtLeasek',
  szekcio: '/ip dhcp-server lease',
  zaszlok: [
    { betu: 'X', nev: 'disabled', fn: (e) => !!e.letiltva, csakHaVan: true },
    { betu: 'D', nev: 'DYNAMIC', fn: (e) => !!e.dinamikus },
  ],
  tulajdonsagok: [
    { nev: 'address', tipus: 'ipv4', elemez: cimElemez, mezo: 'address', kotelezo: true, sugo: 'A lefoglalt IP-cím' },
    { nev: 'mac-address', tipus: 'szoveg', elemez: macElemez, mezo: 'mac', olvas: (e) => macSzoveg(e.mac), sugo: 'A gép MAC-címe' },
    { nev: 'server', tipus: 'nev', mezo: 'server', sugo: 'Melyik DHCP-szerverhez tartozik' },
    KOMMENT,
    LETILTVA,
  ],
  uj: () => ({ address: '', mac: '', server: 'all', komment: '', letiltva: false, dinamikus: false, statusz: 'waiting', hostname: '' }),
  modosit: (r, e) => (e.dinamikus ? 'failure: can not modify dynamic entry' : null),
  elemParancsok: {
    'make-static': {
      sugo: 'A dinamikus bérlet rögzítése (statikus foglalás)',
      futtat(r, elemek) {
        for (const e of elemek) {
          if (!e.dinamikus) return 'failure: already static';
          e.dinamikus = false;
        }
        return null;
      },
    },
  },
  oszlopok: [
    { cim: 'ADDRESS', ertek: (e) => e.address }, { cim: 'MAC-ADDRESS', ertek: (e) => macSzoveg(e.mac) },
    { cim: 'HOST-NAME', ertek: (e) => e.hostname || '' }, { cim: 'SERVER', ertek: (e) => e.server }, { cim: 'STATUS', ertek: (e) => e.statusz },
  ],
});

export const dhcpRelayLista = egyszeru({
  mezo: 'mtRelayk',
  nevMezo: 'name',
  szekcio: '/ip dhcp-relay',
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', mezo: 'nev', sugo: 'A relay neve' },
    { nev: 'interface', tipus: 'interfesz', fajtak: IFEK, mezo: 'interfesz', kotelezo: true, sugo: 'A kliensek felőli interfész' },
    { nev: 'dhcp-server', tipus: 'ipv4', elemez: cimElemez, mezo: 'server', kotelezo: true, sugo: 'A DHCP-szerver IP-címe' },
    { nev: 'local-address', tipus: 'ipv4', elemez: cimElemez, mezo: 'local', sugo: 'A relay címe a kliensek hálózatában (ebből választ a szerver)' },
    // A RouterOS-ben az új relay alapból le van tiltva: disabled=no kell.
    { ...LETILTVA, alap: true },
  ],
  uj(r, e) {
    if (e.name && vanNev(r, 'mtRelayk', e.name)) return 'failure: relay with such name already exists';
    return { nev: szabadNev(r, 'mtRelayk', 'relay'), interfesz: '', server: '', local: '', letiltva: true, komment: '' };
  },
  oszlopok: [
    { cim: 'NAME', ertek: (e) => e.nev }, { cim: 'INTERFACE', ertek: (e) => e.interfesz },
    { cim: 'DHCP-SERVER', ertek: (e) => e.server }, { cim: 'LOCAL-ADDRESS', ertek: (e) => e.local },
  ],
});

/** A DHCP-kliensek indítása / leállítása a beállítás szerint. */
export function mtKliensSzinkron(r) {
  const h = r.halozat;
  for (const k of lista(r, 'mtDhcpKliensek')) {
    const p = r.portok.find((x) => x.nev === k.interfesz);
    if (!p || !h) continue;
    if (k.letiltva) {
      dhcpMegszakit(h, p);
      k.berlet = null;
      k.fut = false;
    } else if (!k.fut) {
      k.fut = true;
      routerDhcpIndit(h, r, p.nev, {
        siker(b) {
          if (k.letiltva || !r.mtDhcpKliensek.includes(k)) return;
          k.berlet = b;
          mtCimSzinkron(r);
          mtUtSzinkron(r);
          frissit(r);
        },
      });
    }
  }
  mtCimSzinkron(r);
  mtUtSzinkron(r);
  frissit(r);
}

export const dhcpClientLista = egyszeru({
  mezo: 'mtDhcpKliensek',
  szekcio: '/ip dhcp-client',
  tulajdonsagok: [
    { nev: 'interface', tipus: 'interfesz', fajtak: IFEK, mezo: 'interfesz', kotelezo: true, sugo: 'Melyik interfész kérjen címet' },
    { nev: 'add-default-route', tipus: 'bool', mezo: 'alapUt', alap: true, sugo: 'Legyen-e a kapott átjáróból alapértelmezett útvonal' },
    { nev: 'use-peer-dns', tipus: 'bool', mezo: 'dnsAtvesz', alap: true, sugo: 'A kapott DNS-szerver átvétele' },
    LETILTVA,
    KOMMENT,
  ],
  uj(r, e) {
    if (lista(r, 'mtDhcpKliensek').some((k) => k.interfesz === e.interface)) return 'failure: dhcp-client on that interface already exists';
    return { interfesz: '', alapUt: true, dnsAtvesz: true, letiltva: false, komment: '', berlet: null, fut: false };
  },
  torol(r, e) {
    const p = r.portok.find((x) => x.nev === e.interfesz);
    if (p && r.halozat) dhcpMegszakit(r.halozat, p);
    r.mtDhcpKliensek = r.mtDhcpKliensek.filter((x) => x !== e);
  },
  oszlopok: [
    { cim: 'INTERFACE', ertek: (e) => e.interfesz }, { cim: 'ADD-DEFAULT-ROUTE', ertek: (e) => (e.alapUt ? 'yes' : 'no') },
    { cim: 'STATUS', ertek: (e) => (e.letiltva ? 'stopped' : e.berlet ? 'bound' : 'searching...') },
    { cim: 'ADDRESS', ertek: (e) => (e.berlet ? `${e.berlet.ip}/${e.berlet.maszk.split('.').reduce((a, x) => a + (Number(x).toString(2).match(/1/g) || []).length, 0)}` : '') },
  ],
  utana: mtKliensSzinkron,
});
