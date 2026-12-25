/**
 * Céltípusok a DHCP-feladatokhoz.
 *   Cisco:    dhcp-kizart   { eszkoz, tol, ig }
 *             dhcp-pool     { eszkoz, halozat, maszk?, atjaro?, dns?, domain?, berlet? }
 *             dhcp-fix      { eszkoz, ip, mac }
 *             dhcp-helper   { eszkoz, port, ip }
 *   MikroTik: mt-pool       { eszkoz, tartomany }
 *             mt-dhcp-halozat { eszkoz, halozat: 'a.b.c.0/24', atjaro?, dns? }
 *             mt-dhcp-szerver { eszkoz, interfesz, berlet?, relay? }
 *             mt-lease      { eszkoz, ip, mac }
 *             mt-relay      { eszkoz, interfesz, szerver }
 *             mt-kliens     { eszkoz, interfesz }
 *   Juniper:  dhcp-pool, dhcp-fix, dhcp-helper (közös a Ciscóval), és
 *             dhcp-tartomany { eszkoz, halozat, tol, ig }
 *             dhcp-szerver   { eszkoz, port } – a helyi szerver figyel ezen a porton
 *   Közös:    dhcp-kliens   { eszkoz (PC), ip? | halozat+maszk, atjaro?, dns? } – a PC DHCP-ből kapta a címét
 *             dhcp-port     { eszkoz (router), port, halozat, maszk } – a router portja DHCP-ből kapott címet
 *             dhcp-utvonal  { eszkoz (router), ip } – van útvonala ehhez a címhez
 */

import { routerPort } from '../modell/router.js';
import { keres4, NULL0 } from '../mag/utvonal.js';
import { ipSzam, prefixHossz, halozatSzam } from '../mag/ip.js';

const jo = (megjegyzes) => ({ ok: true, megjegyzes });
const nem = (megjegyzes) => ({ ok: false, megjegyzes });

function halozatban(ip, halozat, maszk) {
  const h = prefixHossz(maszk);
  return !!ip && halozatSzam(ipSzam(ip), h) === halozatSzam(ipSzam(halozat), h);
}

const poolok = (r) => Object.values((r.dhcp && r.dhcp.poolok) || {});
/** A tanács a gyártó parancsaival. */
const tanacs = (r, cisco, junos) => (r.gyarto === 'juniper' ? junos : cisco);

export const DHCP_CELOK = {
  'dhcp-kizart'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const k = (r.dhcp && r.dhcp.kizart) || [];
    for (let n = ipSzam(c.tol); n <= ipSzam(c.ig); n++) {
      if (!k.some((x) => n >= ipSzam(x.tol) && n <= ipSzam(x.ig))) return nem(`${c.eszkoz}: a ${c.tol} – ${c.ig} tartomány nincs (teljesen) kizárva a kiosztásból (ip dhcp excluded-address).`);
    }
    return jo(`${c.eszkoz}: a ${c.tol} – ${c.ig} címeket nem osztja ki.`);
  },

  'dhcp-pool'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const p = poolok(r).find((x) => x.halozat === c.halozat && (!c.maszk || x.maszk === c.maszk));
    if (!p) return nem(`${c.eszkoz}: nincs a ${c.halozat} hálózathoz tartozó pool (${tanacs(r, 'ip dhcp pool …, majd network …', 'set access address-assignment pool … family inet network …')}).`);
    const hibak = [];
    if (c.atjaro && p.atjaro[0] !== c.atjaro) hibak.push(`${tanacs(r, 'default-router', 'router')} most: ${p.atjaro[0] || 'nincs'} (${c.atjaro} kellene)`);
    if (c.dns && p.dns[0] !== c.dns) hibak.push(`${tanacs(r, 'dns-server', 'name-server')} most: ${p.dns[0] || 'nincs'} (${c.dns} kellene)`);
    if (c.domain && p.domain !== c.domain) hibak.push(`domain-name most: ${p.domain || 'nincs'} (${c.domain} kellene)`);
    if (c.berlet && p.berlet !== c.berlet) hibak.push(`a bérleti idő (${tanacs(r, 'lease', 'maximum-lease-time')}) még nem a kért érték`);
    return hibak.length ? nem(`${c.eszkoz}: ${hibak.join('; ')}.`) : jo(`${c.eszkoz}: a ${c.halozat} pool rendben.`);
  },

  'dhcp-fix'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const p = poolok(r).find((x) => x.host && x.host.ip === c.ip);
    if (!p) return nem(`${c.eszkoz}: nincs fix (${tanacs(r, 'host) pool a', '„host” bejegyzés) a')} ${c.ip} címmel.`);
    if (p.hwAddr !== c.mac && p.clientId !== `01${c.mac}`) return nem(`${c.eszkoz}: a ${c.ip} fix pooljában még nem jó a gép azonosítója (client-identifier = 01 + MAC).`);
    return jo(`${c.eszkoz}: a ${c.ip} cím a megadott géphez van kötve.`);
  },

  'dhcp-helper'(f, c) {
    const p = routerPort(f.eszkoz(c.eszkoz), c.port);
    const h = (p && p.helperek) || [];
    if (h.length === 1 && h[0] === c.ip) return jo(`${c.eszkoz} ${c.port}: a kéréseket a ${c.ip} szerverhez továbbítja.`);
    if (!h.length) return nem(`${c.eszkoz} ${c.port}: nincs relay beállítva (${tanacs(f.eszkoz(c.eszkoz), 'ip helper-address', 'forwarding-options dhcp-relay')}).`);
    return nem(`${c.eszkoz} ${c.port}: a továbbítás célja most ${h.join(', ')} – csak a ${c.ip} kell.`);
  },

  'dhcp-tartomany'(f, c) {
    const p = poolok(f.eszkoz(c.eszkoz)).find((x) => !x.host && x.halozat === c.halozat);
    const van = p && (p.tartomanyok || []).some(([a, b]) => a === ipSzam(c.tol) && b === ipSzam(c.ig));
    return van ? jo(`${c.eszkoz}: a ${c.tol} – ${c.ig} tartományból oszt.`)
      : nem(`${c.eszkoz}: a ${c.halozat} poolban nincs „range” a ${c.tol} – ${c.ig} tartománnyal.`);
  },

  'dhcp-szerver'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    return r.dhcp && (r.dhcp.portok || []).includes(c.port)
      ? jo(`${c.eszkoz}: a DHCP-szerver figyel a(z) ${c.port} interfészen.`)
      : nem(`${c.eszkoz}: a DHCP-szerver nem figyel a(z) ${c.port} interfészen (set system services dhcp-local-server group … interface ${c.port}.0).`);
  },

  'mt-pool'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    return (r.mtPoolok || []).some((p) => p.ranges === c.tartomany)
      ? jo(`${c.eszkoz}: a ${c.tartomany} pool megvan.`)
      : nem(`${c.eszkoz}: nincs „/ip pool” a ${c.tartomany} tartománnyal.`);
  },

  'mt-dhcp-halozat'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const n = (r.mtDhcpHalozatok || []).find((x) => `${x.cim}/${x.hossz}` === c.halozat);
    if (!n) return nem(`${c.eszkoz}: nincs „/ip dhcp-server network” bejegyzés a ${c.halozat} hálózathoz.`);
    if (c.atjaro && n.gateway !== c.atjaro) return nem(`${c.eszkoz}: a gateway most ${n.gateway || 'nincs'} (${c.atjaro} kellene).`);
    if (c.dns && n.dns !== c.dns) return nem(`${c.eszkoz}: a dns-server most ${n.dns || 'nincs'} (${c.dns} kellene).`);
    return jo(`${c.eszkoz}: a ${c.halozat} hálózat beállításai rendben.`);
  },

  'mt-dhcp-szerver'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const s = (r.mtDhcpSzerverek || []).find((x) => x.interfesz === c.interfesz && !x.letiltva);
    if (!s) return nem(`${c.eszkoz}: nincs működő DHCP-szerver a(z) ${c.interfesz} interfészen (/ip dhcp-server add …).`);
    if (!(r.mtPoolok || []).some((p) => p.nev === s.pool)) return nem(`${c.eszkoz}: a DHCP-szervernek nincs address-pool-ja.`);
    if (c.relay && s.relay !== c.relay) return nem(`${c.eszkoz}: a szerveren a relay most ${s.relay || 'nincs'} (${c.relay} kellene).`);
    if (c.berlet && s.berlet !== c.berlet) return nem(`${c.eszkoz}: a lease-time még nem a kért érték.`);
    return jo(`${c.eszkoz}: a DHCP-szerver fut a(z) ${c.interfesz} interfészen.`);
  },

  'mt-lease'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    return (r.mtLeasek || []).some((l) => !l.dinamikus && !l.letiltva && l.address === c.ip && l.mac === c.mac)
      ? jo(`${c.eszkoz}: a ${c.ip} cím a megadott MAC-címhez van kötve.`)
      : nem(`${c.eszkoz}: nincs statikus bérlet: ${c.ip} a megadott MAC-címmel (/ip dhcp-server lease add …).`);
  },

  'mt-relay'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const l = (r.mtRelayk || []).filter((x) => x.interfesz === c.interfesz);
    if (!l.length) return nem(`${c.eszkoz}: nincs DHCP-relay a(z) ${c.interfesz} interfészen (/ip dhcp-relay add …).`);
    if (!l.some((x) => !x.letiltva)) return nem(`${c.eszkoz}: a relay le van tiltva (disabled=no kell).`);
    if (!l.some((x) => !x.letiltva && x.server === c.szerver)) return nem(`${c.eszkoz}: a relay dhcp-server címe nem ${c.szerver}.`);
    return jo(`${c.eszkoz}: a relay a ${c.szerver} szerverhez továbbít.`);
  },

  'mt-kliens'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    return (r.mtDhcpKliensek || []).some((k) => k.interfesz === c.interfesz && !k.letiltva)
      ? jo(`${c.eszkoz}: a(z) ${c.interfesz} DHCP-kliens.`)
      : nem(`${c.eszkoz}: nincs DHCP-kliens a(z) ${c.interfesz} interfészen (/ip dhcp-client add …).`);
  },

  'dhcp-kliens'(f, c) {
    const pc = f.eszkoz(c.eszkoz);
    const b = pc.dhcpKliens && pc.dhcpBerlet;
    if (!b) return nem(`${c.eszkoz}: még nem kapott címet DHCP-szervertől (most: ${pc.ip || 'nincs cím'}).`);
    const hibak = [];
    if (c.ip && pc.ip !== c.ip) hibak.push(`a címe ${pc.ip} (${c.ip} kellene)`);
    if (c.halozat && !halozatban(pc.ip, c.halozat, c.maszk)) hibak.push(`a címe ${pc.ip} nem a ${c.halozat} hálózatból való`);
    if (c.atjaro && pc.atjaro !== c.atjaro) hibak.push(`az átjárója ${pc.atjaro || 'nincs'} (${c.atjaro} kellene)`);
    if (c.dns && pc.dns !== c.dns) hibak.push(`a DNS-szervere ${pc.dns || 'nincs'} (${c.dns} kellene)`);
    return hibak.length ? nem(`${c.eszkoz}: ${hibak.join('; ')} – a javítás után kérj új címet (ipconfig /renew).`) : jo(`${c.eszkoz}: ${pc.ip} (DHCP)`);
  },

  'dhcp-port'(f, c) {
    const p = routerPort(f.eszkoz(c.eszkoz), c.port) || f.eszkoz(c.eszkoz).portok.find((x) => x.nev === c.port);
    if (p && p.ip && halozatban(p.ip, c.halozat, c.maszk)) return jo(`${c.eszkoz} ${c.port}: ${p.ip} (DHCP)`);
    return nem(`${c.eszkoz} ${c.port}: még nem kapott címet DHCP-vel.`);
  },

  'dhcp-utvonal'(f, c) {
    const ut = keres4(f.eszkoz(c.eszkoz), ipSzam(c.ip));
    return ut && ut.port !== NULL0
      ? jo(`${c.eszkoz}: van útvonala a ${c.ip} felé.`)
      : nem(`${c.eszkoz}: nincs útvonala a ${c.ip} felé, ezért a válasz nem jut vissza.`);
  },
};
