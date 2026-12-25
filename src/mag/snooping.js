/**
 * DHCP snooping és Dynamic ARP Inspection (v0.29, Cisco switch).
 *
 * DHCP snooping (sw.snoop): { be, vlanok: [], opt82, verifyMac, kotesek: [{mac, ip, vlan, port, lejar}], varok: {mac: port}, eldobott }
 *   port.snoopTrust, port.snoopLimit (csomag/mp)
 *   - Nem megbízható porton a DHCP-szerver üzenetei (Offer, ACK, NAK) eldobódnak.
 *   - A kliensek kérései csak a megbízható portok felé mennek tovább.
 *   - A sikeres kiosztásból (ACK) a switch kötéstáblát (binding) épít.
 * DAI (sw.dai): { vlanok: [], szurok: {vlan: {nev, statikus}}, validate: {srcMac, dstMac, ip}, stat: {vlan: {…}} }
 *   sw.arpAclek: { NEV: [{muvelet: 'permit'|'deny', ip, mac}] } ; port.daiTrust, port.daiLimit
 *   - Nem megbízható porton az ARP feladó IP–MAC párjának szerepelnie kell az ARP ACL-ben vagy a kötéstáblában.
 * Rate limit túllépése: a port err-disabled (dhcp-rate-limit, ill. arp-inspection).
 */

import { SZORAS, macPontos } from './ethernet.js';

/** DAI alatt a nem megbízható portok gyári korlátja (ARP-csomag / mp). */
export const DAI_ALAP_LIMIT = 15;

export function snoop(sw) {
  if (!sw.snoop) sw.snoop = { be: false, vlanok: [], opt82: true, verifyMac: true, kotesek: [], varok: {}, eldobott: 0 };
  return sw.snoop;
}

export function dai(sw) {
  if (!sw.dai) sw.dai = { vlanok: [], szurok: {}, validate: { srcMac: false, dstMac: false, ip: false }, stat: {} };
  return sw.dai;
}

export const snoopAktiv = (sw, vlan) => !!sw.snoop && sw.snoop.be && sw.snoop.vlanok.includes(vlan);
export const daiAktiv = (sw, vlan) => !!sw.dai && sw.dai.vlanok.includes(vlan);

export function daiStat(sw, vlan) {
  const d = dai(sw);
  if (!d.stat[vlan]) d.stat[vlan] = { tovabb: 0, eldobott: 0, dhcpTiltas: 0, aclTiltas: 0, aclEngedely: 0, dhcpEngedely: 0, srcMacHiba: 0, dstMacHiba: 0, ipHiba: 0 };
  return d.stat[vlan];
}

const dhcpUzenet = (keret) => (keret.tipus === 'ipv4' && keret.adat.protokoll === 'udp' && keret.adat.udp.dhcp) || null;
export const dhcpKeres = (m) => m.tipus === 'discover' || m.tipus === 'request';

/** Másodpercenkénti csomagszámláló; igaz, ha a korlátot átlépte. */
function sokE(h, port, mezo, limit) {
  const t = h.ora.ido;
  let a = port[mezo];
  if (!a || t - a.kezd >= 1000) a = port[mezo] = { kezd: t, db: 0 };
  a.db += 1;
  return a.db > limit;
}

function letilt(h, sw, port, ok, sorok) {
  for (const s of sorok) h.naplo(sw, s);
  h.naplo(sw, `%PM-4-ERR_DISABLE: ${ok} error detected on ${port.rovid}, putting ${port.rovid} in err-disable state`);
  port.errdisabled = ok;
  port.errdisIdo = h.ora.ido;
  if (!port.korlatSertes) port.korlatSertes = {};
  port.korlatSertes[ok] = true;
  h.portValtozott(sw, port);
  snoopHelyreallitasUtemez(sw, port);
}

/** Naplósor a switchen: Juniperen rövid magyar jelzés a Cisco-üzenet helyett. */
const naplo = (h, sw, cisco, junos) => h.naplo(sw, sw.gyarto === 'juniper' ? `[Szimulátor] ${junos}` : cisco);

/** errdisable recovery cause dhcp-rate-limit | arp-inspection */
export function snoopHelyreallitasUtemez(sw, port) {
  const h = sw.halozat;
  const ok = port.errdisabled;
  if (!h || (ok !== 'dhcp-rate-limit' && ok !== 'arp-inspection') || !(sw.snoopRecovery && sw.snoopRecovery[ok])) return;
  const kezdet = port.errdisIdo;
  const hatra = Math.max(0, sw.stp.errdisable.idokoz * 1000 - (h.ora.ido - kezdet));
  h.ora.utemez(hatra, () => {
    if (!(sw.snoopRecovery && sw.snoopRecovery[ok]) || port.errdisabled !== ok || port.errdisIdo !== kezdet) return;
    if (h.ora.ido - kezdet < sw.stp.errdisable.idokoz * 1000) return snoopHelyreallitasUtemez(sw, port);
    port.errdisabled = null;
    h.naplo(sw, `%PM-4-ERR_RECOVER: Attempting to recover from ${ok} err-disable state on ${port.rovid}`);
    h.portValtozott(sw, port);
    return undefined;
  });
}

/**
 * DHCP-keret a switchen. null: a keret eldobva; egyébként a továbbítandó keret.
 */
function dhcpVizsgal(h, sw, port, vlan, keret, m) {
  const s = sw.snoop;
  const megbizhato = !!port.snoopTrust;
  if (port.snoopLimit && sokE(h, port, 'dhcpSzaml', port.snoopLimit)) {
    h.eldob(sw, port, keret, `DHCP snooping: a(z) ${port.rovid} porton másodpercenként ${port.snoopLimit}-nál több DHCP-csomag jött – a port err-disabled lett.`);
    letilt(h, sw, port, 'dhcp-rate-limit', [
      `%DHCP_SNOOPING-4-DHCP_SNOOPING_ERRDISABLE_WARNING: DHCP Snooping received ${port.dhcpSzaml.db} DHCP packets on interface ${port.rovid}`,
      `%DHCP_SNOOPING-4-DHCP_SNOOPING_RATE_LIMIT_EXCEEDED: The interface ${port.rovid} is receiving more than the threshold set`,
    ]);
    return null;
  }
  if (dhcpKeres(m)) {
    if (!megbizhato) {
      if (s.verifyMac && keret.forrasMac !== m.mac) {
        s.eldobott += 1;
        naplo(h, sw, `%DHCP_SNOOPING-5-DHCP_SNOOPING_MATCH_MAC_FAIL: DHCP_SNOOPING drop message because the chaddr doesn't match source mac, message type: DHCP${m.tipus.toUpperCase()}, chaddr: ${macPontos(m.mac)}, MAC sa: ${macPontos(keret.forrasMac)}`,
          `DHCP-kérés eldobva (${port.nev}): a kliens MAC-címe nem egyezik a keretével.`);
        h.eldob(sw, port, keret, 'DHCP snooping: a DHCP-üzenetben lévő MAC nem egyezik a keret forrás-MAC-címével.');
        return null;
      }
      s.varok[m.mac] = port.nev;
      if (s.opt82 && !m.opt82) return { ...keret, adat: { ...keret.adat, udp: { ...keret.adat.udp, dhcp: { ...m, opt82: true } } } };
    }
    return keret;
  }
  if (!megbizhato) {
    s.eldobott += 1;
    naplo(h, sw, `%DHCP_SNOOPING-5-DHCP_SNOOPING_UNTRUSTED_PORT: DHCP_SNOOPING drop message on untrusted port, message type: DHCP${m.tipus.toUpperCase()}, MAC sa: ${macPontos(keret.forrasMac)}`,
      `DHCP-szerver üzenet (${m.tipus.toUpperCase()}) eldobva a nem megbízható ${port.nev} porton.`);
    h.eldob(sw, port, keret, `DHCP snooping: a(z) ${port.rovid} nem megbízható port, ezért az innen jövő DHCP-szerver üzenetet (${m.tipus.toUpperCase()}) eldobta.`);
    return null;
  }
  const kliensPort = s.varok[m.mac];
  if (m.tipus === 'ack' && kliensPort) {
    s.kotesek = s.kotesek.filter((k) => !(k.vlan === vlan && (k.mac === m.mac || k.ip === m.yiaddr)));
    const berlet = typeof m.opciok.berlet === 'number' ? m.opciok.berlet : 0;
    s.kotesek.push({ mac: m.mac, ip: m.yiaddr, vlan, port: kliensPort, lejar: berlet ? h.ora.ido + berlet * 1000 : null });
    delete s.varok[m.mac];
  }
  return keret;
}

/** Az ARP ACL döntése: 'permit' | 'deny' | null (nincs illő sor). */
function aclDont(sw, nev, ip, mac) {
  const sor = ((sw.arpAclek || {})[nev] || []).find((x) => x.ip === ip && x.mac === mac);
  return sor ? sor.muvelet : null;
}

const ROSSZ_IP = (ip) => ip === '0.0.0.0' || ip === '255.255.255.255' || Number(ip.split('.')[0]) >= 224;

/** ARP-keret a switchen: igaz, ha mehet tovább. */
function arpVizsgal(h, sw, port, vlan, keret) {
  if (port.daiTrust) return true;
  const d = sw.dai;
  const limit = port.daiLimit === undefined ? DAI_ALAP_LIMIT : port.daiLimit;
  if (limit && sokE(h, port, 'arpSzaml', limit)) {
    h.eldob(sw, port, keret, `ARP inspection: a(z) ${port.rovid} porton másodpercenként ${limit}-nál több ARP jött – a port err-disabled lett.`);
    letilt(h, sw, port, 'arp-inspection', [`%SW_DAI-4-PACKET_RATE_EXCEEDED: ${port.arpSzaml.db} packets received in ${Math.max(1, h.ora.ido - port.arpSzaml.kezd)} milliseconds on ${port.rovid}.`]);
    return false;
  }
  const a = keret.adat;
  const st = daiStat(sw, vlan);
  const fajta = a.muvelet === 'keres' ? 'Req' : 'Res';
  const reszlet = `([${macPontos(a.kuldoMac)}/${a.kuldoIp}/${macPontos(a.celMac)}/${a.celIp}])`;
  const tilt = (kod, miert) => {
    st.eldobott += 1;
    naplo(h, sw, `%SW_DAI-4-${kod}: 1 Invalid ARPs (${fajta}) on ${port.rovid}, vlan ${vlan}.${reszlet}`, `ARP inspection: hamis ARP eldobva a(z) ${port.nev} porton, VLAN ${vlan}.`);
    h.eldob(sw, port, keret, `ARP inspection: ${miert}`);
    return false;
  };
  if (d.validate.srcMac && keret.forrasMac !== a.kuldoMac) {
    st.srcMacHiba += 1;
    return tilt('INVALID_ARP', 'az Ethernet forrás-MAC nem egyezik az ARP-ben lévő feladó MAC-címmel.');
  }
  if (d.validate.dstMac && a.muvelet === 'valasz' && keret.celMac !== SZORAS && keret.celMac !== a.celMac) {
    st.dstMacHiba += 1;
    return tilt('INVALID_ARP', 'az Ethernet cél-MAC nem egyezik az ARP-ben lévő cél MAC-címmel.');
  }
  if (d.validate.ip && (ROSSZ_IP(a.kuldoIp) || (a.muvelet === 'valasz' && ROSSZ_IP(a.celIp)))) {
    st.ipHiba += 1;
    return tilt('INVALID_ARP', 'érvénytelen IP-cím az ARP-üzenetben.');
  }
  if (a.kuldoIp === '0.0.0.0') { st.tovabb += 1; return true; }
  const f = d.szurok[vlan];
  if (f) {
    const e = aclDont(sw, f.nev, a.kuldoIp, a.kuldoMac);
    if (e === 'permit') { st.tovabb += 1; st.aclEngedely += 1; return true; }
    if (e === 'deny' || f.statikus) { st.aclTiltas += 1; return tilt('ACL_DENY', `a(z) ${f.nev} ARP ACL tiltja (${a.kuldoIp} – ${macPontos(a.kuldoMac)}).`); }
  }
  if (sw.snoop && sw.snoop.kotesek.some((k) => k.vlan === vlan && k.ip === a.kuldoIp && k.mac === a.kuldoMac)) {
    st.tovabb += 1;
    st.dhcpEngedely += 1;
    return true;
  }
  st.dhcpTiltas += 1;
  return tilt('DHCP_SNOOPING_DENY', `a(z) ${a.kuldoIp} – ${macPontos(a.kuldoMac)} pár nincs a DHCP snooping kötéstáblában, ezért az ARP-t eldobta.`);
}

/** Egy keret a switch portján: null = eldobva, egyébként a (esetleg módosított) keret. */
export function snoopFogad(h, sw, port, vlan, keret) {
  if (keret.tipus === 'arp') return daiAktiv(sw, vlan) && !arpVizsgal(h, sw, port, vlan, keret) ? null : keret;
  const m = dhcpUzenet(keret);
  return m && snoopAktiv(sw, vlan) ? dhcpVizsgal(h, sw, port, vlan, keret, m) : keret;
}

/** A DHCP-kliens kérése csak a megbízható portok felé mehet. */
export function snoopCelSzuro(h, sw, port, vlan, keret, kimenok) {
  const m = dhcpUzenet(keret);
  if (!m || !dhcpKeres(m) || !snoopAktiv(sw, vlan)) return kimenok;
  const jo = kimenok.filter((p) => p.snoopTrust);
  if (!jo.length && kimenok.length) h.eldob(sw, port, keret, 'DHCP snooping: a kliens kérése csak megbízható (trust) port felé mehet, de ebben a VLAN-ban nincs ilyen.');
  return jo;
}
