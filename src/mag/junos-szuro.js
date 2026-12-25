/**
 * Junos-szerű csomagszűrő (firewall family inet filter): a termek sorban, az első illeszkedő dönt;
 * a végén rejtett „discard”. Egy term feltételei ÉS kapcsolatban vannak, egy feltételen belül az
 * értékek VAGY kapcsolatban.
 *
 * r.junosSzurok = { <név>: [ { nev, from: {…}, muvelet: 'accept'|'discard'|'reject', count, talalat, bajt } ] }
 */
import { ipSzam, halozatSzam } from './ip.js';

export const JUNOS_PORTNEVEK = { http: 80, https: 443, domain: 53, telnet: 23, ssh: 22, ftp: 21, smtp: 25, ntp: 123, snmp: 161, bootps: 67, bootpc: 68, bgp: 179 };
export const JUNOS_ICMP = { 'echo-request': 8, 'echo-reply': 0, unreachable: 3, 'time-exceeded': 11 };

/** „80”, „http”, „1024-65535” → [tol, ig]; hibás: null */
export function portTartomany(s) {
  if (s in JUNOS_PORTNEVEK) return [JUNOS_PORTNEVEK[s], JUNOS_PORTNEVEK[s]];
  const m = /^(\d+)(?:-(\d+))?$/.exec(s);
  if (!m) return null;
  const [a, b] = [Number(m[1]), Number(m[2] ?? m[1])];
  return a <= b && b <= 65535 ? [a, b] : null;
}

const cimBenne = (elotagok, ip) => elotagok.some((e) => {
  const [c, h] = e.split('/');
  const hossz = h === undefined ? 32 : Number(h);
  return halozatSzam(ipSzam(ip), hossz) === halozatSzam(ipSzam(c), hossz);
});

/** A csomag protokollja, portjai, TCP-jelzői, ICMP-típusa (a BGP valójában TCP 179). */
function reszek(cs) {
  const proto = cs.protokoll === 'bgp' ? 'tcp' : cs.protokoll;
  let forras = null;
  let cel = null;
  if (cs.protokoll === 'tcp' && cs.tcp) [forras, cel] = [cs.tcp.forrasPort, cs.tcp.celPort];
  else if (cs.protokoll === 'udp' && cs.udp) [forras, cel] = [cs.udp.forrasPort || cs.udp.port, cs.udp.port];
  else if (cs.protokoll === 'bgp') [forras, cel] = [179, 179];
  const icmp = cs.protokoll === 'icmp' && cs.icmp
    ? { 'echo-valasz': 0, elerhetetlen: 3, 'echo-keres': 8, 'ido-lejart': 11 }[cs.icmp.tipus] : null;
  return { proto, forras, cel, jelzok: (cs.protokoll === 'tcp' && cs.tcp && cs.tcp.jelzok) || '', icmp };
}

function illik(f, cs) {
  const x = reszek(cs);
  const port = (lista, p) => p !== null && lista.some((s) => { const t = portTartomany(s); return p >= t[0] && p <= t[1]; });
  if (f.forras.length && !cimBenne(f.forras, cs.forrasIp)) return false;
  if (f.cel.length && !cimBenne(f.cel, cs.celIp)) return false;
  if (f.protokoll.length && !f.protokoll.includes(x.proto)) return false;
  if (f.forrasPort.length && !port(f.forrasPort, x.forras)) return false;
  if (f.celPort.length && !port(f.celPort, x.cel)) return false;
  if (f.established && !(x.proto === 'tcp' && /[AR]/.test(x.jelzok))) return false;
  if (f.icmp.length && !f.icmp.some((n) => JUNOS_ICMP[n] === x.icmp)) return false;
  return true;
}

/** @returns {{engedi: boolean, reject: boolean, term: Object|null}} – nem létező szűrő mindent átenged */
export function junosDont(r, nev, cs, { szamol = true, meret = 64 } = {}) {
  const szuro = r.junosSzurok && r.junosSzurok[nev];
  if (!szuro) return { engedi: true, reject: false, term: null };
  const term = szuro.find((t) => illik(t.from, cs));
  if (!term) return { engedi: false, reject: false, term: null };
  if (szamol) {
    term.talalat++;
    term.bajt += meret;
  }
  return { engedi: term.muvelet === 'accept', reject: term.muvelet === 'reject', term };
}
