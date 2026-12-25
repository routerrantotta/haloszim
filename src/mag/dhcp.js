/**
 * DHCP (IPv4) – gyártófüggetlen működés: kliens, szerver és relay.
 *
 *   A kliens (PC vagy a router egyik portja) négy lépésben kap címet (DORA):
 *     Discover (szórás: „van itt DHCP-szerver?”) → Offer (ajánlat) → Request (szórás: „ezt kérem”) → ACK.
 *   A relay (Cisco: ip helper-address, MikroTik: /ip dhcp-relay) a szórást a saját hálózatából egyenesen
 *   (unicastban) a szervernek küldi, és a „giaddr” mezőbe beírja a saját címét: ebből tudja a szerver,
 *   melyik tartományból kell címet adnia, és hova küldje a választ.
 *
 * Egyszerűsítések (docs/forrasok.md „v0.26”): a szerver nem pingeli meg a címet kiosztás előtt, a megújítás is
 * teljes DORA, a bérlet lejáratát a szimulátor nem hajtja végre.
 *
 * A csomag: { forrasIp, celIp, ttl, protokoll: 'udp', udp: { port, forrasPort, dhcp: {…} }, keses }
 */

import { SZORAS, ujKeretAzon } from './ethernet.js';
import { ipSzam, ipSzoveg, maszkSzoveg, prefixHossz, halozatSzam } from './ip.js';
import { l3Portok } from './l3.js';
import { keres4, portFent, NULL0 } from './utvonal.js';
import { routerKuld4, sajat4 } from './router.js';

/** Meddig vár a kliens egy kérés után, mielőtt újraküldi (ms), és hányszor próbálkozik. */
export const DHCP_UJRA = 3000;
export const DHCP_PROBA = 3;
/** A Cisco gyári bérleti ideje (1 nap), a MikroTiké (30 perc) – másodpercben. */
export const CISCO_BERLET = 86400;
export const MT_BERLET = 1800;

const NULLA_MAC = '000000000000';

/** @type {WeakMap<Object, Object>} – a kliens folyamatban lévő kérése (portonként) */
const kliensek = new WeakMap();
/** @type {WeakMap<Object, Map>} – a szerver még meg nem erősített ajánlatai: mac → ip */
const ajanlatok = new WeakMap();

let kovetkezoXid = 0x1a2b;

export const macPontos = (mac) => `${mac.slice(0, 4)}.${mac.slice(4, 8)}.${mac.slice(8, 12)}`;
export const macKettospont = (mac) => mac.toUpperCase().match(/../g).join(':');
/** A kliensazonosító (01 + MAC) a Cisco írásmódjában: 0100.5056.a1b2.c3 */
export const kliensAzon = (mac) => `01${mac}`.match(/.{1,4}/g).join('.');

/** A Cisco-router DHCP-beállítása (az első használatkor jön létre). */
export function dhcpBeall(r) {
  if (!r.dhcp) r.dhcp = { be: true, kizart: [], poolok: {} };
  return r.dhcp;
}

export function ujPool() {
  return { halozat: '', maszk: '', atjaro: [], dns: [], domain: '', berlet: null, host: null, hwAddr: '', clientId: '' };
}

function benne(ip, halozat, maszk) {
  const h = prefixHossz(maszk);
  return halozatSzam(ipSzam(ip), h) === halozatSzam(ipSzam(halozat), h);
}

function statisztika(r, mit) {
  if (!r.dhcpStat) r.dhcpStat = { discover: 0, offer: 0, request: 0, ack: 0, nak: 0 };
  r.dhcpStat[mit]++;
}

/** Konzol- (Cisco debug) és naplósorok (MikroTik /log). */
function csomagNaplo(h, r, sor) {
  if (r.gyarto !== 'mikrotik' && r.debug && r.debug.dhcpCsomag) h.naplo(r, sor);
}
function esemenyNaplo(h, r, sor) {
  if (r.gyarto !== 'mikrotik' && r.debug && r.debug.dhcpEsemeny) h.naplo(r, sor);
}
function mtNaplo(h, r, uzenet) {
  if (r.gyarto !== 'mikrotik') return;
  if (!r.mtNaplo) r.mtNaplo = [];
  r.mtNaplo.push({ ido: h.ora.ido, temak: 'dhcp,info', uzenet });
}

const csomag = (forrasIp, celIp, dhcp, felfele) => ({
  forrasIp, celIp, ttl: 255, keses: 0, protokoll: 'udp',
  udp: { port: felfele ? 67 : 68, forrasPort: felfele ? 68 : 67, dhcp },
});

// ---------------------------------------------------------------------------
// Kliens
// ---------------------------------------------------------------------------

/**
 * Cím kérése egy interfészre. cb(berlet | null) – null: nem válaszolt szerver.
 * @param {{proba?: number}} [b]
 */
export function dhcpKer(h, eszkoz, port, cb, { proba = DHCP_PROBA } = {}) {
  dhcpMegszakit(h, port);
  const k = { xid: kovetkezoXid++, mac: eszkoz.tipus === 'pc' ? eszkoz.mac : port.mac, allapot: 'keres', probak: 0, cb, idozito: null, ajanlat: null, eszkoz };
  kliensek.set(port, k);
  const kuld = () => {
    if (k.probak >= proba) {
      kliensek.delete(port);
      return cb(null);
    }
    k.probak++;
    k.allapot = 'keres';
    if (port.fent) {
      kliensKuld(h, eszkoz, port, {
        tipus: 'discover', xid: k.xid, mac: k.mac, giaddr: '', nev: eszkoz.hostname,
      });
    }
    k.idozito = h.ora.utemez(DHCP_UJRA, kuld);
    return undefined;
  };
  kuld();
}

export function dhcpMegszakit(h, port) {
  const k = kliensek.get(port);
  if (!k) return;
  h.ora.lemond(k.idozito);
  kliensek.delete(port);
}

function kliensKuld(h, eszkoz, port, dhcp) {
  h.kuld(eszkoz, port, {
    azon: ujKeretAzon(), forrasMac: dhcp.mac, celMac: SZORAS, tipus: 'ipv4',
    adat: csomag('0.0.0.0', '255.255.255.255', dhcp, true),
  });
}

/** Egy Offer / ACK / NAK megérkezett a klienshez. */
export function dhcpKliensFogad(h, eszkoz, port, m) {
  const k = kliensek.get(port);
  if (!k || m.mac !== k.mac || m.xid !== k.xid) return;
  if (m.tipus === 'offer' && k.allapot === 'keres') {
    k.allapot = 'kerve';
    kliensKuld(h, eszkoz, port, {
      tipus: 'request', xid: k.xid, mac: k.mac, giaddr: '', serverId: m.serverId, keresett: m.yiaddr, nev: eszkoz.hostname,
    });
    return;
  }
  if (m.tipus === 'ack' && k.allapot === 'kerve') {
    h.ora.lemond(k.idozito);
    kliensek.delete(port);
    k.cb({ ip: m.yiaddr, szerver: m.serverId, ...m.opciok });
  }
}

// ---------- a PC mint kliens ----------

/** Automatikus (link-local) cím, ha nem válaszol szerver: 169.254.x.y/16. */
export function apipaCim(pc) {
  const a = parseInt(pc.mac.slice(-4, -2), 16) % 254 + 1;
  const b = parseInt(pc.mac.slice(-2), 16) % 254 + 1;
  return `169.254.${a}.${b}`;
}

function pcBeallit(pc, ip, maszk, atjaro, dns) {
  pc.ip = ip;
  pc.maszk = maszk;
  pc.atjaro = atjaro;
  pc.dns = dns;
  pc.arpTabla = {};
}

/** A PC IP-címének elengedése (ipconfig /release). */
export function pcDhcpElenged(h, pc) {
  dhcpMegszakit(h, pc.portok[0]);
  pc.dhcpBerlet = null;
  pcBeallit(pc, '', '', '', '');
  h.esemeny({ tipus: 'allapot' });
}

/** DHCP-kliens mód bekapcsolása cím nélkül (a feladat kezdőállapota). */
export function pcDhcpMod(pc) {
  pc.dhcpKliens = true;
  pc.dhcpBerlet = null;
  pcBeallit(pc, apipaCim(pc), '255.255.0.0', '', '');
}

/** Cím kérése a PC-n (ipconfig /renew). cb(sikerult). */
export function pcDhcpKer(h, pc, cb = () => {}) {
  pc.dhcpKliens = true;
  pc.dhcpBerlet = null;
  pcBeallit(pc, '', '', '', '');
  const port = pc.portok[0];
  dhcpKer(h, pc, port, (b) => {
    if (b) {
      pcBeallit(pc, b.ip, b.maszk, b.atjaro || '', (b.dns && b.dns[0]) || '');
      pc.dhcpBerlet = { ...b, ido: h.ora.ido };
    } else {
      pcBeallit(pc, apipaCim(pc), '255.255.0.0', '', '');
    }
    h.esemeny({ tipus: 'allapot' });
    cb(!!b);
  });
}

// ---------- a router mint kliens ----------

/** A router portja DHCP-ből kéri a címét. Amíg nincs válasz, 10 másodpercenként újra próbálkozik. */
export function routerDhcpIndit(h, r, portNev, { siker }) {
  let kor = 0;
  const port = () => r.portok.find((p) => p.nev === portNev);
  const egy = () => {
    const p = port();
    if (!p) return;
    dhcpKer(h, r, p, (b) => {
      if (b) return siker(b);
      if (++kor < 30) {
        const q = port();
        const varakozo = { idozito: h.ora.utemez(10000, () => { kliensek.delete(q); egy(); }), allapot: 'var' };
        kliensek.set(q, varakozo);
      }
      return undefined;
    }, { proba: 1 });
  };
  egy();
}

/** Cisco „ip address dhcp”. */
export function ciscoKliensBe(r, p) {
  ciscoKliensKi(r, p);
  p.dhcpKliens = true;
  p.ip = '';
  p.maszk = '';
  const h = r.halozat;
  if (!h) return;
  routerDhcpIndit(h, r, p.nev, {
    siker(b) {
      if (!p.dhcpKliens) return;
      p.ip = b.ip;
      p.maszk = b.maszk;
      r.statikus = r.statikus.filter((s) => s.dhcp !== p.nev);
      const junos = r.gyarto === 'juniper';
      if (b.atjaro) r.statikus.push({ halozat: '0.0.0.0', maszk: '0.0.0.0', kovetkezo: b.atjaro, dhcp: p.nev, ad: junos ? 12 : 254 });
      if (!junos) h.naplo(r, `%DHCP-6-ADDRESS_ASSIGN: Interface ${p.nev} assigned DHCP address ${b.ip}, mask ${b.maszk}, hostname ${r.hostname}`);
      h.esemeny({ tipus: 'allapot' });
    },
  });
}

export function ciscoKliensKi(r, p) {
  if (!p.dhcpKliens) return;
  if (r.halozat) dhcpMegszakit(r.halozat, p);
  p.dhcpKliens = false;
  p.ip = '';
  p.maszk = '';
  r.statikus = r.statikus.filter((s) => s.dhcp !== p.nev);
}

// ---------------------------------------------------------------------------
// Szerver
// ---------------------------------------------------------------------------

/** A Cisco-pool, amely ehhez a kliens + hálózat pároshoz tartozik. */
function ciscoPool(r, ref, mac) {
  const poolok = Object.values(r.dhcp.poolok);
  const halozati = poolok.filter((p) => !p.host && p.halozat && benne(ref, p.halozat, p.maszk))
    .sort((a, b) => prefixHossz(b.maszk) - prefixHossz(a.maszk))[0];
  const kezi = poolok.find((p) => p.host && benne(ref, p.host.ip, p.host.maszk)
    && (p.hwAddr === mac || p.clientId === `01${mac}`));
  if (kezi) {
    // A kézi (host) pool a hiányzó beállításokat a hálózati pooltól örökli.
    const o = (mezo) => (Array.isArray(kezi[mezo]) ? (kezi[mezo].length ? kezi[mezo] : (halozati ? halozati[mezo] : []))
      : kezi[mezo] || (halozati ? halozati[mezo] : kezi[mezo]));
    return { fix: kezi.host.ip, maszk: kezi.host.maszk, atjaro: o('atjaro'), dns: o('dns'), domain: o('domain'), berlet: o('berlet') };
  }
  return halozati ? { ...halozati } : null;
}

/** Ki van-e zárva a cím (excluded-address). */
export function kizartE(r, ip) {
  const n = ipSzam(ip);
  return (r.dhcp ? r.dhcp.kizart : []).some((k) => n >= ipSzam(k.tol) && n <= ipSzam(k.ig));
}

function foglalt(r, ip, mac) {
  const k = (r.dhcpKotesek || {})[ip];
  if (k && k.mac !== mac) return true;
  for (const [m, a] of ajanlatok.get(r) || []) if (a === ip && m !== mac) return true;
  return false;
}

function ciscoAjanlat(r, ref, mac) {
  if (!r.dhcp || !r.dhcp.be) return null;
  const pool = ciscoPool(r, ref, mac);
  if (!pool) return { hiba: `nincs olyan pool, amelynek hálózatában a(z) ${ref} cím benne van` };
  const kozos = {
    maszk: pool.maszk, atjaro: pool.atjaro[0] || '', dns: [...pool.dns], domain: pool.domain,
    berlet: pool.berlet === null ? CISCO_BERLET : pool.berlet, fajta: pool.fix ? 'Manual' : 'Automatic',
  };
  if (pool.fix) return { ip: pool.fix, ...kozos };
  const h = prefixHossz(pool.maszk);
  const alap = halozatSzam(ipSzam(pool.halozat), h);
  const meret = 2 ** (32 - h);
  const keziCimek = Object.values(r.dhcp.poolok).filter((p) => p.host).map((p) => p.host.ip);
  // Junos: ha a poolnak van „range” része, csak abból oszt.
  const bent = (ip) => !pool.tartomanyok || !pool.tartomanyok.length || pool.tartomanyok.some(([a, b]) => ipSzam(ip) >= a && ipSzam(ip) <= b);
  const jo = (ip) => bent(ip) && !kizartE(r, ip) && !sajat4(r, ip) && !foglalt(r, ip, mac) && !keziCimek.includes(ip);
  const regi = Object.entries(r.dhcpKotesek || {}).find(([ip, k]) => k.mac === mac && benne(ip, pool.halozat, pool.maszk));
  if (regi && jo(regi[0])) return { ip: regi[0], ...kozos };
  for (let i = 1; i < meret - 1 && i < 4096; i++) {
    const ip = ipSzoveg((alap + i) >>> 0);
    if (jo(ip)) return { ip, ...kozos };
  }
  return { hiba: 'a poolban nincs szabad cím' };
}

/** „a.b.c.d-a.b.c.e,f.g.h.i” → [[tol, ig], …] (számként); hibás: null */
export function tartomanyok(szoveg) {
  const ki = [];
  for (const r of String(szoveg).split(',')) {
    const [a, b = a] = r.split('-');
    const tol = ipSzam(a);
    const ig = ipSzam(b);
    if (tol === null || ig === null || !/^\d+\.\d+\.\d+\.\d+$/.test(a) || !/^\d+\.\d+\.\d+\.\d+$/.test(b) || tol > ig) return null;
    ki.push([tol, ig]);
  }
  return ki;
}

function mtAjanlat(r, p, giaddr, mac) {
  const szerverek = (r.mtDhcpSzerverek || []).filter((s) => !s.letiltva && s.interfesz === p.nev);
  const sz = giaddr
    ? szerverek.find((s) => s.relay === giaddr || s.relay === '255.255.255.255')
    : szerverek.find((s) => !s.relay || s.relay === '0.0.0.0' || s.relay === '255.255.255.255');
  if (!sz) {
    if (giaddr && szerverek.length) return { hiba: `a(z) ${p.nev} DHCP-szerverén nincs „relay=${giaddr}” beállítva, ezért a továbbított kérést nem fogadja` };
    if (giaddr) return { hiba: `a(z) ${p.nev} interfészen nincs DHCP-szerver a továbbított (relay=${giaddr}) kéréshez` };
    return null;
  }
  const halo = (ip) => (r.mtDhcpHalozatok || []).filter((n) => !n.letiltva && benne(ip, n.cim, maszkSzoveg(n.hossz)))
    .sort((a, b) => b.hossz - a.hossz)[0];
  const kesz = (ip, fajta) => {
    const n = halo(ip);
    if (!n) return { hiba: `a(z) ${ip} címhez nincs „/ip dhcp-server network” bejegyzés` };
    return {
      ip, maszk: maszkSzoveg(n.hossz), atjaro: n.gateway || '', dns: n.dns ? n.dns.split(',') : [], domain: n.domain || '',
      berlet: sz.berlet === undefined ? MT_BERLET : sz.berlet, fajta, szerver: sz.nev,
    };
  };
  const statikus = (r.mtLeasek || []).find((l) => !l.dinamikus && !l.letiltva && l.mac === mac && (!l.server || l.server === 'all' || l.server === sz.nev));
  const ref = giaddr || p.ip;
  if (statikus) {
    const n = halo(statikus.address);
    if (n && benne(ref, n.cim, maszkSzoveg(n.hossz))) return kesz(statikus.address, 'static');
  }
  const pool = (r.mtPoolok || []).find((x) => x.nev === sz.pool);
  if (!pool) return { hiba: `a(z) „${sz.nev}” szervernek nincs érvényes address-pool-ja` };
  const tiltott = (r.mtLeasek || []).filter((l) => !l.dinamikus).map((l) => l.address);
  const jo = (ip) => !sajat4(r, ip) && !tiltott.includes(ip) && !(r.mtLeasek || []).some((l) => l.dinamikus && l.address === ip && l.mac !== mac)
    && ![...(ajanlatok.get(r) || [])].some(([m, a]) => a === ip && m !== mac);
  const tart = tartomanyok(pool.ranges) || [];
  const bent = (ip) => tart.some(([a, b]) => ipSzam(ip) >= a && ipSzam(ip) <= b);
  const regi = (r.mtLeasek || []).find((l) => l.dinamikus && l.mac === mac && bent(l.address));
  if (regi && jo(regi.address)) return kesz(regi.address, 'dynamic');
  // A RouterOS a tartomány VÉGÉRŐL kezdi a kiosztást.
  for (const [a, b] of tart) {
    for (let n = b, i = 0; n >= a && i < 4096; n--, i++) {
      const ip = ipSzoveg(n >>> 0);
      if (jo(ip)) return kesz(ip, 'dynamic');
    }
  }
  return { hiba: 'a poolban nincs szabad cím' };
}

function rogzit(h, r, p, m, a) {
  if (r.gyarto === 'mikrotik') {
    r.mtLeasek = (r.mtLeasek || []).filter((l) => !(l.dinamikus && l.mac === m.mac && l.server === a.szerver));
    let l = r.mtLeasek.find((x) => !x.dinamikus && x.mac === m.mac && x.address === a.ip);
    if (!l) {
      l = { address: a.ip, mac: m.mac, server: a.szerver, komment: '', letiltva: false, dinamikus: a.fajta === 'dynamic' };
      r.mtLeasek.push(l);
    }
    Object.assign(l, { statusz: 'bound', hostname: m.nev || '', lejar: h.ora.ido + a.berlet * 1000 });
    // add-arp=yes: a kiosztott cím bekerül az ARP-táblába (arp=reply-only interfészen csak így éri el a gépet a router).
    const sz = (r.mtDhcpSzerverek || []).find((s) => s.nev === a.szerver);
    if (sz && sz.addArp) r.arpTabla[a.ip] = { mac: m.mac, port: p.nev, ido: h.ora.ido, statikus: true, dhcp: true };
    mtNaplo(h, r, `${a.szerver} assigned ${a.ip} for ${macKettospont(m.mac)} ${m.nev || ''}`.trim());
    return;
  }
  if (!r.dhcpKotesek) r.dhcpKotesek = {};
  for (const [ip, k] of Object.entries(r.dhcpKotesek)) if (k.mac === m.mac && ip !== a.ip) delete r.dhcpKotesek[ip];
  r.dhcpKotesek[a.ip] = {
    mac: m.mac, fajta: a.fajta, port: p.nev, lejar: a.berlet === 'infinite' ? null : h.ora.ido + a.berlet * 1000,
  };
}

/** A szerver válasza: relayen át unicastban a relaynek, egyébként közvetlenül a kliensnek. */
function valaszol(h, r, p, m, valasz) {
  if (m.giaddr) {
    const ut = keres4(r, ipSzam(m.giaddr));
    if (!ut || ut.port === NULL0) {
      h.eldob(r, p, { tipus: 'ipv4', adat: csomag(p.ip, m.giaddr, valasz, true) },
        `${r.hostname}: a DHCP-választ a relaynek (${m.giaddr}) kellene küldeni, de nincs útvonala abba a hálózatba – a kliens nem kap címet.`);
      return;
    }
    const ki = l3Portok(r).find((x) => x.nev === ut.port);
    routerKuld4(h, r, m.giaddr, { protokoll: 'udp', udp: { port: 67, forrasPort: 67, dhcp: valasz } }, { forrasIp: ki && ki.ip });
    return;
  }
  h.kuld(r, p, {
    azon: ujKeretAzon(), forrasMac: p.mac, celMac: m.mac, tipus: 'ipv4',
    adat: csomag(p.ip, valasz.yiaddr || '255.255.255.255', valasz, false),
  });
}

/** Van-e DHCP-szerver beállítva a routeren. */
function szerverE(r) {
  if (r.gyarto === 'mikrotik') return (r.mtDhcpSzerverek || []).some((s) => !s.letiltva);
  return !!r.dhcp && r.dhcp.be && Object.keys(r.dhcp.poolok).length > 0;
}

/** Discover / Request a szervernél. */
function szerverFogad(h, r, p, m) {
  const ref = m.giaddr || p.ip;
  if (!ref) return;
  const honnan = m.giaddr ? `through relay ${m.giaddr}` : `on interface ${p.nev}`;
  if (m.tipus === 'request' && m.serverId && !sajat4(r, m.serverId)) {
    const t = ajanlatok.get(r);
    if (t) t.delete(m.mac); // a kliens másik szervert választott
    return;
  }
  const a = r.gyarto === 'mikrotik' ? mtAjanlat(r, p, m.giaddr, m.mac) : ciscoAjanlat(r, ref, m.mac);
  if (!a) return;
  csomagNaplo(h, r, `DHCPD: DHCP${m.tipus.toUpperCase()} received from client ${kliensAzon(m.mac)} ${honnan}.`);
  statisztika(r, m.tipus);
  if (a.hiba) {
    esemenyNaplo(h, r, `DHCPD: there is no address for client ${kliensAzon(m.mac)} (${ref}).`);
    mtNaplo(h, r, `no offer for ${macKettospont(m.mac)}: ${a.hiba}`);
    h.eldob(r, p, { tipus: 'ipv4', adat: csomag('0.0.0.0', '255.255.255.255', m, true) }, `${r.hostname} (DHCP-szerver): ${a.hiba}.`);
    return;
  }
  // A kiszolgáló azonosítója: a relay felé néző, ill. a fogadó interfész címe.
  let serverId = p.ip;
  if (m.giaddr) {
    const ut = keres4(r, ipSzam(m.giaddr));
    const ki = ut && ut.port !== NULL0 && l3Portok(r).find((x) => x.nev === ut.port);
    serverId = m.serverId || (ki ? ki.ip : p.ip);
  }
  const opciok = { maszk: a.maszk, atjaro: a.atjaro, dns: a.dns, domain: a.domain, berlet: a.berlet };
  const alap = { xid: m.xid, mac: m.mac, giaddr: m.giaddr, serverId, yiaddr: a.ip, opciok };
  if (m.tipus === 'discover') {
    let t = ajanlatok.get(r);
    if (!t) ajanlatok.set(r, (t = new Map()));
    t.set(m.mac, a.ip);
    statisztika(r, 'offer');
    csomagNaplo(h, r, `DHCPD: Sending DHCPOFFER to client ${kliensAzon(m.mac)} (${a.ip}).`);
    valaszol(h, r, p, m, { tipus: 'offer', ...alap });
    return;
  }
  if (m.keresett && m.keresett !== a.ip) {
    statisztika(r, 'nak');
    csomagNaplo(h, r, `DHCPD: Sending DHCPNAK to client ${kliensAzon(m.mac)}.`);
    valaszol(h, r, p, m, { tipus: 'nak', xid: m.xid, mac: m.mac, giaddr: m.giaddr, serverId });
    return;
  }
  rogzit(h, r, p, m, a);
  const t = ajanlatok.get(r);
  if (t) t.delete(m.mac);
  statisztika(r, 'ack');
  csomagNaplo(h, r, `DHCPD: Sending DHCPACK to client ${kliensAzon(m.mac)} (${a.ip}).`);
  valaszol(h, r, p, m, { tipus: 'ack', ...alap });
  h.esemeny({ tipus: 'allapot' });
}

// ---------------------------------------------------------------------------
// Relay
// ---------------------------------------------------------------------------

/** A porton beállított relay: { szerverek: [ip], giaddr } vagy null. */
export function relayBeall(r, p) {
  if (r.gyarto === 'mikrotik') {
    const l = (r.mtRelayk || []).filter((x) => !x.letiltva && x.interfesz === p.nev);
    if (!l.length) return null;
    return { szerverek: l.map((x) => x.server), giaddr: l[0].local && l[0].local !== '0.0.0.0' ? l[0].local : p.ip };
  }
  if (!p.helperek || !p.helperek.length || (r.dhcp && !r.dhcp.be)) return null;
  return { szerverek: p.helperek, giaddr: p.ip };
}

function tovabbkuld(h, r, p, m, relay) {
  const uj = { ...m, giaddr: m.giaddr || relay.giaddr };
  for (const szerver of relay.szerverek) {
    csomagNaplo(h, r, `DHCPD: forwarding BOOTREQUEST from client ${kliensAzon(m.mac)} on ${p.nev} to ${szerver}.`);
    const ut = keres4(r, ipSzam(szerver));
    if (!ut || ut.port === NULL0) {
      h.eldob(r, p, { tipus: 'ipv4', adat: csomag(p.ip, szerver, uj, true) },
        `${r.hostname} (DHCP-relay): nincs útvonala a megadott szerver (${szerver}) felé.`);
      continue;
    }
    routerKuld4(h, r, szerver, { protokoll: 'udp', udp: { port: 67, forrasPort: 67, dhcp: uj } });
  }
}

/** A szerver válasza megérkezett a relayhez: a kliens hálózatába küldi. */
function relayValasz(h, r, m) {
  const p = l3Portok(r).find((x) => portFent(x) && relayBeall(r, x) && (relayBeall(r, x).giaddr === m.giaddr));
  if (!p) return;
  csomagNaplo(h, r, `DHCPD: forwarding BOOTREPLY to client ${kliensAzon(m.mac)}.`);
  h.kuld(r, p, {
    azon: ujKeretAzon(), forrasMac: p.mac, celMac: m.mac || NULLA_MAC, tipus: 'ipv4',
    adat: csomag(p.ip, m.yiaddr || '255.255.255.255', m, false),
  });
}

/**
 * Egy DHCP-csomag a routernél. Igazat ad, ha a router feldolgozta (nem kell továbbítani).
 */
export function dhcpRouterFogad(h, r, p, cs) {
  const m = cs.udp.dhcp;
  const szoras = cs.celIp === '255.255.255.255';
  const felfele = m.tipus === 'discover' || m.tipus === 'request';
  if (!felfele) {
    if (m.giaddr && sajat4(r, cs.celIp)) {
      relayValasz(h, r, m);
      return true;
    }
    if (m.mac === p.mac) {
      dhcpKliensFogad(h, r, p, m);
      return true;
    }
    return szoras;
  }
  if (!szoras && !sajat4(r, cs.celIp)) return false; // átmenő (továbbított) kérés
  // Cisco: Option 82 a kérésben, de nincs relay-cím (giaddr) → alapból eldobja (ip dhcp relay information trust-all / trusted).
  if (r.gyarto !== 'mikrotik' && m.opt82 && !m.giaddr && !r.opt82Trust && !p.opt82Trust && (szerverE(r) || relayBeall(r, p))) {
    csomagNaplo(h, r, `DHCPD: inconsistent relay information.`);
    csomagNaplo(h, r, `DHCPD: relay information option exists, but giaddr is zero.`);
    h.eldob(r, p, { tipus: 'ipv4', adat: cs }, `${r.hostname}: a kérésben Option 82 van, de a relay-cím (giaddr) üres, ezért a router eldobta. (Switchen: „no ip dhcp snooping information option”.)`);
    return true;
  }
  const relay = szoras && p.ip ? relayBeall(r, p) : null;
  if (relay) tovabbkuld(h, r, p, m, relay);
  // Junos: a helyi DHCP-szerver csak a „dhcp-local-server group” interfészein figyel.
  if (szerverE(r) && (!(r.dhcp && r.dhcp.portok) || r.dhcp.portok.includes(p.nev))) szerverFogad(h, r, p, m);
  return true;
}
