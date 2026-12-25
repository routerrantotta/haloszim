/**
 * Porttükrözés (Cisco SPAN / RSPAN, MikroTik port mirroring), gyártófüggetlenül a kábelek szintjén:
 * a switch a forrásporton (vagy forrás-VLAN-ban) áthaladó keretek MÁSOLATÁT is elküldi a célportra.
 *
 * A beállítások:
 *   Cisco:    sw.span[n] = { forrasok: [{port, irany}], vlanok: [{vlan, irany}], forrasRemote, cel, celRemote }
 *   MikroTik: port.mtTukorBe / port.mtTukorKi, sw.mtTukor = { cel, rspan, rspanKi, rspanBe },
 *             sw.mtSwitchSzabalyok = [{ portok: [], vlan, tukor, letiltva }]
 * Az irány: 'rx' (a portra beérkező), 'tx' (a porton kimenő), 'both'.
 *
 * A másolat „tukor: true” jelet kap (a másolatot nem tükrözzük újra). RSPAN-nál a másolat a távoli
 * VLAN címkéjével (rspan: true) megy tovább; a túlsó switch nem tanul belőle MAC-címet.
 */

import { uzemmod, vlanEngedett, vlanAktiv } from './kapcsolas.js';
import { tagsag } from './hid.js';
import { macKotojeles } from './ethernet.js';

const mt = (sw) => sw.gyarto === 'mikrotik';

/** Cisco SPAN-munkamenet (ha nincs, létrehozza). */
export function spanMunkamenet(sw, n) {
  if (!sw.span) sw.span = {};
  if (!sw.span[n]) sw.span[n] = { forrasok: [], vlanok: [], forrasRemote: null, cel: null, celRemote: null };
  return sw.span[n];
}

export function spanLista(sw) {
  return Object.entries(sw.span || {}).map(([n, s]) => ({ n: Number(n), ...s })).sort((a, b) => a.n - b.n);
}

/** Cisco: SPAN-célport-e (ilyenkor a port csak a másolatokat küldi, a saját forgalmat nem). */
export function spanCelE(sw, portNev) {
  return !mt(sw) && spanLista(sw).some((s) => s.cel === portNev);
}

export function mtTukor(sw) {
  if (!sw.mtTukor) sw.mtTukor = { cel: 'none', rspan: false, rspanKi: 1, rspanBe: 1 };
  return sw.mtTukor;
}

/** A keret VLAN-ja a megadott porton. */
function keretVlan(sw, port, keret) {
  if (keret.vlan !== undefined) return keret.vlan;
  if (port.routed) return null;
  if (mt(sw)) {
    const hp = (sw.hidPortok || []).find((x) => x.interfesz === port.nev);
    return hp ? hp.pvid || 1 : null;
  }
  return uzemmod(sw, port) === 'trunk' ? port.nativVlan : port.accessVlan;
}

const illik = (irany, most) => irany === 'both' || irany === most;

/** A keret másolatainak elküldése; irany: 'rx' (beérkezett) vagy 'tx' (kimegy). */
export function tukroz(h, sw, port, keret, irany) {
  if (sw.tipus !== 'switch' || keret.tukor || port.logikai || port.virtualis) return;
  if (mt(sw)) return mtTukroz(h, sw, port, keret, irany);
  if (!sw.span) return;
  const vlan = keretVlan(sw, port, keret);
  for (const s of spanLista(sw)) {
    if (!s.cel && !s.celRemote) continue;
    if (s.cel === port.nev) continue;
    const talal = s.forrasok.some((f) => f.port === port.nev && illik(f.irany, irany))
      || s.vlanok.some((v) => v.vlan === vlan && illik(v.irany, irany));
    if (!talal) continue;
    if (s.cel) {
      const cel = sw.portok.find((p) => p.nev === s.cel);
      if (cel) h.kuld(sw, cel, { ...keret, vlan: undefined, tukor: true });
    } else if (vlanAktiv(sw, s.celRemote) && sw.vlanok[s.celRemote].rspan) {
      for (const p of sw.portok) {
        if (p === port || !p.fent || p.routed || p.csatornaBe || uzemmod(sw, p) !== 'trunk' || !vlanEngedett(p, s.celRemote)) continue;
        h.kuld(sw, p, { ...keret, vlan: s.celRemote, tukor: true, rspan: true });
      }
    }
  }
}

function mtTukroz(h, sw, port, keret, irany) {
  const t = sw.mtTukor;
  if (!t || t.cel === 'none' || t.cel === port.nev) return;
  const portSzerint = irany === 'rx' ? port.mtTukorBe : port.mtTukorKi;
  // A switch chip szabálya (VLAN alapú tükrözés) csak a beérkező kereteket másolja.
  const szabalySzerint = irany === 'rx' && (sw.mtSwitchSzabalyok || []).some((r) => !r.letiltva && r.tukor
    && r.portok.includes(port.nev) && (!r.vlan || r.vlan === keretVlan(sw, port, keret)));
  if (!portSzerint && !szabalySzerint) return;
  const cel = sw.portok.find((p) => p.nev === t.cel);
  if (!cel) return;
  if (t.rspan) h.kuld(sw, cel, { ...keret, vlan: t.rspanKi, tukor: true, rspan: true });
  else h.kuld(sw, cel, { ...keret, vlan: undefined, tukor: true });
}

/** Egy switchre beérkező tükrözött keret (a normál kapcsolás nem foglalkozik vele). */
export function tukorFogad(h, sw, port, keret) {
  if (!keret.rspan) return;
  const v = keret.vlan;
  if (mt(sw)) {
    const hp = (sw.hidPortok || []).find((x) => x.interfesz === port.nev);
    const hid = hp && sw.hidak.find((x) => x.nev === hp.hid);
    if (!hid) return;
    // VLAN-szűrős bridge: az RSPAN VLAN-nak benne kell lennie a VLAN-táblában (mint bármely más VLAN-nak).
    let tagok = null;
    if (hid.vlanSzures) {
      const t = tagsag(sw, hid, v);
      tagok = [...t.cimkezett, ...t.cimkezetlen];
      if (!tagok.includes(port.nev)) {
        h.eldob(sw, port, keret, `${sw.hostname}: a(z) ${port.nev} nem tagja a ${v} VLAN-nak (/interface bridge vlan), ezért a tükrözött keret nem megy tovább.`);
        return;
      }
    }
    for (const p of sw.portok) {
      if (p === port || !p.fent || p.csatornaBe || (tagok && !tagok.includes(p.nev))) continue;
      h.kuld(sw, p, keret);
    }
    return;
  }
  if (!vlanAktiv(sw, v) || !sw.vlanok[v].rspan) {
    h.eldob(sw, port, keret, `${sw.hostname}: a(z) ${v} VLAN itt nincs remote-span VLAN-ként beállítva, ezért a tükrözött keret nem megy tovább.`);
    return;
  }
  if (uzemmod(sw, port) !== 'trunk' || !vlanEngedett(port, v)) return;
  for (const s of spanLista(sw)) {
    const cel = s.forrasRemote === v && s.cel && sw.portok.find((p) => p.nev === s.cel);
    if (cel) h.kuld(sw, cel, { ...keret, vlan: undefined, rspan: false });
  }
  for (const p of sw.portok) {
    if (p !== port && p.fent && !p.csatornaBe && !p.routed && uzemmod(sw, p) === 'trunk' && vlanEngedett(p, v)) h.kuld(sw, p, keret);
  }
}

const PROTO_NEV = { icmp: 'ICMP', udp: 'UDP', tcp: 'TCP' };

/** Az elfogott keret egy sora a megfigyelő gépen (Wireshark-szerű összefoglaló). */
export function elfogasSor(keret, ido) {
  const s = { ido, forrasMac: keret.forrasMac, celMac: keret.celMac, forras: '', cel: '', proto: String(keret.tipus).toUpperCase(), info: '', tukor: !!keret.tukor };
  if (keret.vlan !== undefined) s.vlan = keret.vlan;
  const a = keret.adat || {};
  if (keret.tipus === 'arp') {
    s.proto = 'ARP';
    s.forras = a.kuldoIp;
    s.cel = a.celIp;
    s.info = a.muvelet === 'keres' ? `Who has ${a.celIp}? Tell ${a.kuldoIp}` : `${a.kuldoIp} is at ${macKotojeles(a.kuldoMac)}`;
  } else if (keret.tipus === 'ipv4') {
    s.forras = a.forrasIp;
    s.cel = a.celIp;
    s.proto = PROTO_NEV[a.protokoll] || String(a.protokoll).toUpperCase();
    if (a.protokoll === 'icmp') s.info = a.icmp.tipus === 'echo-keres' ? 'Echo (ping) request' : a.icmp.tipus === 'echo-valasz' ? 'Echo (ping) reply' : 'ICMP hibaüzenet';
    else if (a.udp) s.info = `${a.udp.forrasPort || '?'} → ${a.udp.port}`;
    else if (a.tcp) s.info = `${a.tcp.forrasPort} → ${a.tcp.celPort}`;
  } else if (keret.tipus === 'ipv6') {
    s.forras = a.forras;
    s.cel = a.cel;
  }
  return s;
}
