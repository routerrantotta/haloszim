/**
 * A megfigyelő gép és a forgalomgenerátor parancsai: elfogas (elfogott keretek), netflow (gyűjtő),
 * forgalom (próbaforgalom küldése). Mind [Szimulátor]-parancs.
 */

import { ervenyesIp } from '../mag/ip.js';
import { macKotojeles } from '../mag/ethernet.js';
import { pcForgalom } from '../mag/vegpont.js';
import { gyujtoFolyamok, topKuldok } from '../mag/netflow.js';

export function elfogasSzoveg(e) {
  const honnan = e.forras || macKotojeles(e.forrasMac);
  const hova = e.cel || macKotojeles(e.celMac);
  return `${(e.ido / 1000).toFixed(2).padStart(8)}  ${String(honnan).padEnd(15)} ${String(hova).padEnd(15)} ${e.proto.padEnd(6)} ${e.info}${e.vlan !== undefined ? `  [VLAN ${e.vlan}]` : ''}`;
}

export function elfogasParancs(m, arg) {
  const pc = m.eszkoz;
  if (!pc.elfogo) return ['', '[Szimulátor] Ezen a gépen nem fut keretelfogó program.', ''];
  if ((arg[0] || '').toLowerCase() === 'torol') {
    pc.elfogott = [];
    m.halozat.esemeny({ tipus: 'allapot' });
    return ['', '[Szimulátor] Az elfogott keretek törölve.', ''];
  }
  const l = pc.elfogott || [];
  if (!l.length) return ['', '[Szimulátor] Még egyetlen keretet sem fogott el a hálózati kártya.', ''];
  return ['', '    idő(s)  forrás          cél             prot.  leírás', ...l.slice(-30).map(elfogasSzoveg), `(${l.length} elfogott keret)`, ''];
}

const PROTO = { icmp: 'ICMP', udp: 'UDP', tcp: 'TCP' };

export function netflowParancs(m, arg) {
  const pc = m.eszkoz;
  if (!(pc.szolgaltatasok || []).some((s) => s.nev === 'NetFlow')) return ['', '[Szimulátor] Ezen a gépen nem fut NetFlow-gyűjtő.', ''];
  const l = gyujtoFolyamok(pc);
  const figy = pc.netflowHibas
    ? [`[Szimulátor] Figyelem: ${pc.netflowHibas.gep} ${pc.netflowHibas.verzio}-ös verzióban küldött adatot, ezt a gyűjtő nem érti, eldobta.`] : [];
  if (!l.length) return ['', '[Szimulátor] A gyűjtőbe még nem érkezett folyamadat.', ...figy, ''];
  if ((arg[0] || '').toLowerCase() === 'top') {
    return ['', 'Legtöbbet küldő címek (top talkers):', ...topKuldok(pc).map((x, i) => `${i + 1}. ${x.forras.padEnd(15)} ${String(x.bajt).padStart(9)} bájt  ${String(x.db).padStart(5)} csomag`), ...figy, ''];
  }
  return ['', 'router  ver  bemenet            forrás          cél             prot.  célport  csomag      bájt',
    ...l.slice(0, 30).map((f) => `${f.gep.padEnd(7)} v${f.verzio.padEnd(3)} ${f.be.padEnd(18)} ${f.forras.padEnd(15)} ${f.cel.padEnd(15)} ${(PROTO[f.proto] || f.proto).padEnd(6)} ${String(f.cport).padStart(7)} ${String(f.db).padStart(7)} ${String(f.bajt).padStart(9)}`), ...figy, ''];
}

export function forgalomParancs(m, arg) {
  const pc = m.eszkoz;
  const [cim, p, d] = arg;
  const port = Number(p);
  const db = d === undefined ? 20 : Number(d);
  if (!cim || !ervenyesIp(cim) || !Number.isInteger(port) || port < 1 || port > 65535 || !Number.isInteger(db) || db < 1 || db > 100) {
    return ['', '[Szimulátor] Használat: forgalom <cím> <UDP-port> [db, 1-100]   (1400 bájtos csomagok)', ''];
  }
  if (!pc.ip) return ['', '[Szimulátor] A gépnek nincs IP-címe.', ''];
  return [`[Szimulátor] ${db} csomag indul ide: ${cim}, UDP ${port}...`, {
    folyamat: (kiir, kesz) => pcForgalom(m.halozat, pc, { cim, port, db }, () => {
      kiir('[Szimulátor] Az összes csomag elküldve.');
      kiir('');
      kesz();
    }),
  }];
}
