/**
 * A „show mac address-table” kimenete (2960 jellegű forma) és változatai
 * (count, aging-time, address / interface / vlan szűrő, static).
 *
 * A valódi switch a saját vezérlőprotokolljainak (pl. feszítőfa, CDP) csoportcímeit és a
 * szórási címet „STATIC … CPU” sorokként mutatja – ezek protokoll-szabványcímek,
 * mi is kiírjuk őket, hogy a kimenet ismerős legyen. Utánuk jönnek a megtanult és a kézzel felvett címek.
 */

import { macTabla, macOregedesIdo } from '../../../mag/kapcsolas.js';
import { macPontos } from '../../../mag/ethernet.js';
import { ROVID_TIPUSNEV } from '../../../modell/switch.js';

/** A switch saját (statikus, a CPU-nak szóló) címei. */
const STATIKUS = [
  '0100.0ccc.cccc', '0100.0ccc.cccd',
  ...Array.from({ length: 16 }, (_, i) => `0180.c200.00${i.toString(16).padStart(2, '0')}`),
  '0180.c200.0010', 'ffff.ffff.ffff',
];

/** A MAC-tábla teljes mérete (a 2960 jellegű switch által tárolható címek száma). */
export const MAC_TABLA_MERET = 8192;

export function rovidPortnev(nev) {
  if (nev.startsWith('Port-channel')) return 'Po' + nev.slice(12);
  const m = /^([A-Za-z]+)(.*)$/.exec(nev);
  return (ROVID_TIPUSNEV[m[1]] || m[1]) + m[2];
}

function sor(vlan, mac, tipus, port) {
  return `${String(vlan).padStart(4)}    ${mac}    ${tipus.padEnd(8)}    ${port}`;
}

/**
 * @param {Object} sw
 * @param {{csakDinamikus?: boolean, csakStatikus?: boolean, mac?: string, port?: string, vlan?: number}} [p]
 *   mac: belső alak (12 hexa számjegy); a szűrők együtt (és) érvényesek; szűrővel a CPU-sorok nem látszanak
 * @returns {string[]}
 */
export function showMacTabla(sw, { csakDinamikus = false, csakStatikus = false, mac, port, vlan } = {}) {
  const s = [
    '          Mac Address Table',
    '-------------------------------------------',
    '',
    'Vlan    Mac Address       Type        Ports',
    '----    -----------       --------    -----',
  ];
  const szurt = mac !== undefined || port !== undefined || vlan !== undefined;
  let db = 0;
  if (!csakDinamikus && !szurt) {
    for (const m of STATIKUS) s.push(sor('All', m, 'STATIC', 'CPU'));
    db += STATIKUS.length;
  }
  const tabla = macTabla(sw)
    .filter((b) => !(csakDinamikus && b.statikus) && !(csakStatikus && !b.statikus))
    .filter((b) => (mac === undefined || b.mac === mac) && (port === undefined || b.port === port) && (vlan === undefined || b.vlan === vlan))
    .sort((a, b) => a.vlan - b.vlan || a.mac.localeCompare(b.mac));
  for (const b of tabla) s.push(sor(b.vlan, macPontos(b.mac), b.statikus ? 'STATIC' : 'DYNAMIC', rovidPortnev(b.port)));
  db += tabla.length;
  s.push(`Total Mac Addresses for this criterion: ${db}`);
  return s;
}

/** show mac address-table count: VLAN-onként a dinamikus és a statikus címek száma. */
export function showMacCount(sw) {
  const t = macTabla(sw);
  const vlanok = [...new Set(t.map((b) => b.vlan))].sort((a, b) => a - b);
  if (vlanok.length === 0) vlanok.push(1);
  const s = [];
  for (const v of vlanok) {
    const din = t.filter((b) => b.vlan === v && !b.statikus).length;
    const stat = t.filter((b) => b.vlan === v && b.statikus).length;
    s.push(`Mac Entries for Vlan ${v}:`, '---------------------------',
      `Dynamic Address Count  : ${din}`, `Static  Address Count  : ${stat}`, `Total Mac Addresses    : ${din + stat}`, '');
  }
  s.push(`Total Mac Address Space Available: ${MAC_TABLA_MERET - STATIKUS.length - t.length}`);
  return s;
}

/** show mac address-table aging-time */
export function showMacOregedes(sw) {
  return [`Global Aging Time:  ${macOregedesIdo(sw) / 1000}`, 'Vlan    Aging Time', '----    ----------'];
}
