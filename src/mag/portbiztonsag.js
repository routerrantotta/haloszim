/**
 * Cisco port security (v0.28): portonként korlátozott MAC-címek.
 *
 * A beállítás a port.ps mezőben él:
 *   { be, max, mod: 'shutdown'|'restrict'|'protect', sticky, agingIdo (perc; 0 = nincs),
 *     agingTipus: 'absolute'|'inactivity', cimek: [{mac, vlan, tipus: 'configured'|'sticky'|'dynamic', ido, latott}],
 *     sertes (számláló), volt (volt-e valaha sértés – a feladat céljaihoz), utolso: {mac, vlan} }
 * A biztonságos címek a MAC-táblában statikus sorként is szerepelnek ({statikus: true, ps: true}).
 * Sértés shutdown módban: a port err-disabled (psecure-violation), a link leesik; a shutdown / no shutdown
 * vagy az „errdisable recovery cause psecure-violation” hozza vissza.
 */

import { macPontos, SZORAS } from './ethernet.js';

const most = (sw) => (sw.halozat ? sw.halozat.ora.ido : 0);

/** A port port security beállítása (ha még nincs, a gyári értékekkel létrehozza). */
export function ps(port) {
  if (!port.ps) {
    port.ps = { be: false, max: 1, mod: 'shutdown', sticky: false, agingIdo: 0, agingTipus: 'absolute', cimek: [], sertes: 0, volt: false, utolso: null };
  }
  return port.ps;
}

/** A port MAC-tábla sorainak egyeztetése a biztonságos címekkel. */
export function psSzinkron(sw, port) {
  sw.macTabla = (sw.macTabla || []).filter((b) => !(b.ps && b.port === port.nev));
  const c = port.ps;
  if (!c || !c.be) return;
  for (const a of c.cimek) {
    const vlan = a.vlan || port.accessVlan;
    sw.macTabla = sw.macTabla.filter((b) => !(b.vlan === vlan && b.mac === a.mac));
    sw.macTabla.push({ vlan, mac: a.mac, port: port.nev, ido: a.ido, statikus: true, ps: true });
  }
}

/** A lejárt (aging) dinamikus címek törlése, majd a port érvényes címlistája. */
export function psCimek(sw, port) {
  const c = ps(port);
  if (c.agingIdo > 0) {
    const t = most(sw);
    const el = c.cimek.filter((a) => a.tipus !== 'dynamic' || t - (c.agingTipus === 'inactivity' ? a.latott : a.ido) < c.agingIdo * 60000);
    if (el.length !== c.cimek.length) {
      c.cimek = el;
      psSzinkron(sw, port);
    }
  }
  return c.cimek;
}

/** Az összes port lejárt címeinek törlése (a MAC-tábla és a show parancsok előtt). */
export function psOregit(sw) {
  for (const p of sw.portok) if (p.ps && p.ps.be) psCimek(sw, p);
}

/** Biztonságos cím-e ez a MAC egy MÁSIK porton (ugyanabban a VLAN-ban)? */
function masPorton(sw, port, vlan, mac) {
  return sw.portok.find((p) => p !== port && p.ps && p.ps.be && psCimek(sw, p).some((a) => a.mac === mac && (a.vlan || p.accessVlan) === vlan));
}

/**
 * Egy keret érkezett egy védett portra.
 * @returns {boolean} – igaz: a keret mehet tovább; hamis: a port security eldobta
 */
export function psFogad(h, sw, port, vlan, keret) {
  const c = port.ps;
  if (!c || !c.be || keret.forrasMac === SZORAS) return true;
  const mac = keret.forrasMac;
  const cimek = psCimek(sw, port);
  c.utolso = { mac, vlan };
  const ismert = cimek.find((a) => a.mac === mac);
  if (ismert) {
    ismert.latott = h.ora.ido;
    if (!ismert.vlan) ismert.vlan = vlan;
    return true;
  }
  if (cimek.length < c.max && !masPorton(sw, port, vlan, mac)) {
    cimek.push({ mac, vlan, tipus: c.sticky ? 'sticky' : 'dynamic', ido: h.ora.ido, latott: h.ora.ido });
    psSzinkron(sw, port);
    return true;
  }
  sertes(h, sw, port, keret);
  return false;
}

function sertes(h, sw, port, keret) {
  const c = port.ps;
  const junos = sw.gyarto === 'juniper';
  const uzenet = junos ? `[Szimulátor] MAC-korlát átlépve a(z) ${port.nev} porton (idegen cím: ${macPontos(keret.forrasMac)}).` : `%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ${macPontos(keret.forrasMac)} on port ${port.nev}.`;
  c.volt = true;
  if (c.mod === 'protect') {
    h.eldob(sw, port, keret, `Port security (protect): a(z) ${port.rovid} porton ismeretlen MAC-cím – a keretet csendben eldobta.`);
    return;
  }
  c.sertes += 1;
  if (c.mod === 'restrict') {
    // A naplóüzenet legfeljebb másodpercenként egyszer (árasztásnál különben elönti a konzolt).
    if (c.naploIdo === undefined || h.ora.ido - c.naploIdo >= 1000) {
      c.naploIdo = h.ora.ido;
      h.naplo(sw, uzenet);
    }
    h.eldob(sw, port, keret, `Port security (restrict): a(z) ${port.rovid} porton ismeretlen MAC-cím – eldobta és naplózta.`);
    return;
  }
  h.eldob(sw, port, keret, `Port security (shutdown): a(z) ${port.rovid} porton ismeretlen MAC-cím – a port err-disabled lett.`);
  if (!junos) h.naplo(sw, `%PM-4-ERR_DISABLE: psecure-violation error detected on ${port.rovid}, putting ${port.rovid} in err-disable state`);
  h.naplo(sw, uzenet);
  port.errdisabled = 'psecure-violation';
  port.errdisIdo = h.ora.ido;
  h.portValtozott(sw, port);
  psHelyreallitasUtemez(sw, port);
}

/** A link leesett: a dinamikusan tanult biztonságos címek elvesznek (a sticky és a kézi megmarad). */
export function psLinkLe(sw, port) {
  if (!port.ps || !port.ps.be) return;
  port.ps.cimek = port.ps.cimek.filter((a) => a.tipus !== 'dynamic');
  psSzinkron(sw, port);
}

/** Ha be van kapcsolva az automatikus helyreállítás, a megadott idő múlva visszakapcsolja a portot. */
export function psHelyreallitasUtemez(sw, port) {
  const h = sw.halozat;
  if (!h || !sw.psRecovery || port.errdisabled !== 'psecure-violation') return;
  const kezdet = port.errdisIdo;
  const hatra = Math.max(0, sw.stp.errdisable.idokoz * 1000 - (h.ora.ido - kezdet));
  h.ora.utemez(hatra, () => {
    if (!sw.psRecovery || port.errdisabled !== 'psecure-violation' || port.errdisIdo !== kezdet) return;
    // Közben hosszabbra állították az időközt: még várunk.
    if (h.ora.ido - kezdet < sw.stp.errdisable.idokoz * 1000) return psHelyreallitasUtemez(sw, port);
    port.errdisabled = null;
    port.ps.sertes = 0;
    h.naplo(sw, sw.gyarto === 'juniper' ? `[Szimulátor] ${port.nev}: a recovery-timeout lejárt, a port visszakapcsolt.`
      : `%PM-4-ERR_RECOVER: Attempting to recover from psecure-violation err-disable state on ${port.rovid}`);
    h.portValtozott(sw, port);
  });
}
