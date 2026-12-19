/**
 * A port „fizikai” állapota: show dtp, show interfaces <port>, és a sebesség/duplex oszlopok.
 * A formák leírása és forrásai: docs/forrasok.md („v0.23”).
 */

import { uzemmod } from '../../../mag/kapcsolas.js';
import { portLink } from '../../../mag/linkparam.js';
import { macNevbol, macPontos } from '../../../mag/ethernet.js';
import { portKeres } from '../../../modell/switch.js';

/** Az állapotsor a „show interfaces” első sorába: [is …, line protocol is …, (állapot)]. */
function allapot(p) {
  if (p.errdisabled) return ['down', 'down', 'err-disabled'];
  if (p.leallitva) return ['administratively down', 'down', 'disabled'];
  if (p.fent) return ['up', 'up', 'connected'];
  return ['down', 'down', 'notconnect'];
}

/** A port MAC-címe (a 2960-as portjainak nincs külön eltárolt címe: a nevükből számoljuk, stabilan). */
function portMac(sw, p) {
  return p.mac || macNevbol(`switch:${sw.hostname}:${p.nev}`);
}

/**
 * show interfaces <port>
 * A számlálók közül csak a duplex mismatch által érintettek (CRC, késői ütközés) mozognak; a többi 0.
 */
export function showInterfacesPort(sw, nev) {
  const p = portKeres(sw, nev);
  if (!p || p.virtualis) return ['% Interface is not a physical switch port.'];
  const [fel, proto, allapotSzo] = allapot(p);
  const lp = portLink(sw.halozat, sw, p);
  const giga = p.tipus === 'GigabitEthernet';
  const mac = macPontos(portMac(sw, p));
  const tipusNev = giga ? 'Gigabit Ethernet' : 'Fast Ethernet';
  const media = giga ? '10/100/1000BaseTX' : '10/100BaseTX';
  const bw = p.fent ? lp.seb : (giga ? 1000 : 100);
  const sz = p.szamlalok || { crc: 0, kesoUtkozes: 0 };
  const seb = p.fent ? `${lp.duplex === 'full' ? 'Full' : 'Half'}-duplex, ${lp.seb}Mb/s` : 'Auto-duplex, Auto-speed';
  return [
    `${p.nev} is ${fel}, line protocol is ${proto} (${allapotSzo}) `,
    `  Hardware is ${tipusNev}, address is ${mac} (bia ${mac})`,
    `  MTU 1500 bytes, BW ${bw * 1000} Kbit/sec, DLY ${bw >= 1000 ? 10 : bw >= 100 ? 100 : 1000} usec, `,
    '     reliability 255/255, txload 1/255, rxload 1/255',
    '  Encapsulation ARPA, loopback not set',
    '  Keepalive set (10 sec)',
    `  ${seb}, media type is ${media}`,
    '  input flow-control is off, output flow-control is unsupported ',
    '  ARP type: ARPA, ARP Timeout 04:00:00',
    '  Last input never, output never, output hang never',
    '  Last clearing of "show interface" counters never',
    '  Input queue: 0/75/0/0 (size/max/drops/flushes); Total output drops: 0',
    '  Queueing strategy: fifo',
    '  Output queue: 0/40 (size/max)',
    `     ${sz.crc} input errors, ${sz.crc} CRC, 0 frame, 0 overrun, 0 ignored`,
    `     0 output errors, ${sz.kesoUtkozes} collisions, 0 interface resets`,
    `     ${sz.kesoUtkozes} late collision, 0 deferred`,
  ];
}

/** show dtp: az egész switch DTP-összefoglalója. */
export function showDtp(sw) {
  const db = sw.portok.filter((p) => !p.logikai && !p.routed && p.mod !== 'access' && !p.nonegotiate).length;
  return ['Global DTP information', '    Sending DTP Hello packets every 30 seconds', '    Dynamic Trunk timeout is 300 seconds', `    ${db} interfaces using DTP`];
}

const TAS = { access: 'ACCESS', trunk: 'ON', 'dinamikus-auto': 'AUTO', 'dinamikus-kezdemenyezo': 'DESIRABLE' };

/** show dtp interface <port> */
export function showDtpInterface(sw, nev) {
  const p = portKeres(sw, nev);
  if (!p || p.virtualis || p.logikai || p.routed) return ['% Interface does not support DTP.'];
  const fut = p.mod !== 'access' && !p.nonegotiate;
  const trunk = p.fent && uzemmod(sw, p) === 'trunk';
  const tul = p.fent && fut && sw.halozat ? sw.halozat.szomszed(sw, p) : null;
  const tulMac = tul && tul.eszkoz.tipus === 'switch' && tul.eszkoz.gyarto !== 'mikrotik' ? tul.eszkoz.mac.toUpperCase() : '000000000000';
  const oper = trunk ? 'TRUNK' : 'ACCESS';
  const tat = !sw.l3 || p.encapsulation === 'dot1q' ? '802.1Q' : 'NEGOTIATE';
  const tipus = trunk ? '802.1Q' : 'NATIVE';
  const ido = sw.halozat ? sw.halozat.ora.ido : 0;
  const hello = fut ? `${30 - (Math.floor(ido / 1000) % 30)}/RUNNING` : 'never/STOPPED';
  const sor = (cim, ertek) => `  ${cim.padEnd(42)}${ertek}`;
  return [
    `DTP information for ${p.nev}:`,
    sor('TOS/TAS/TNS:', `${oper}/${TAS[p.mod]}/${oper}`),
    sor('TOT/TAT/TNT:', `${tipus}/${tat}/${tipus}`),
    sor('Neighbor address 1:', tulMac),
    sor('Neighbor address 2:', '000000000000'),
    sor('Hello timer expiration (sec/state):', hello),
    sor('Access timer expiration (sec/state):', 'never/STOPPED'),
    sor('Negotiation timer expiration (sec/state):', 'never/STOPPED'),
    sor('Multidrop timer expiration (sec/state):', 'never/STOPPED'),
    sor('FSM state:', trunk ? 'S6:TRUNK' : 'S2:ACCESS'),
    sor('# times multi & trunk', '0'),
    sor('Enabled:', fut ? 'yes' : 'no'),
    sor('In STP:', 'no'),
  ];
}
