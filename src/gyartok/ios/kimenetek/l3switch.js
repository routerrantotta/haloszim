/**
 * Az L3 switch (Catalyst 3560 jellegű) saját show-kimenetei.
 */

import { uzemmod } from '../../../mag/kapcsolas.js';
import { portKeres, alapVlanNev } from '../../../modell/switch.js';
import { vlanListaTomor } from './interfaces.js';

const ADMIN_MOD = {
  'dinamikus-auto': 'dynamic auto',
  'dinamikus-kezdemenyezo': 'dynamic desirable',
  access: 'static access',
  trunk: 'trunk',
};

/**
 * show interfaces <port> switchport – él-e a switchport (L2) vagy routolt port (L3), és milyen módban.
 * Routolt porton a valódi eszköz is csak azt írja ki, hogy a switchport le van tiltva.
 */
export function showInterfacesSwitchport(sw, nev) {
  const p = portKeres(sw, nev);
  if (!p || p.virtualis) {
    return ['% Interface does not support switchport.'];
  }
  const vlanNeve = (v) => (v === 1 ? 'default' : (sw.vlanok[v] ? sw.vlanok[v].nev : alapVlanNev(v)));
  const s = [`Name: ${p.rovid}`];
  if (p.routed) {
    s.push('Switchport: Disabled');
    return s;
  }
  const uzemi = uzemmod(sw, p) === 'trunk' ? 'trunk' : 'static access';
  // A 2960 csak 802.1Q-t tud; a 3560-nál a becsomagolás lehet egyeztetett is.
  const encap = !sw.l3 || p.encapsulation === 'dot1q' ? 'dot1q' : 'negotiate';
  s.push(
    'Switchport: Enabled',
    `Administrative Mode: ${ADMIN_MOD[p.mod]}`,
    `Operational Mode: ${p.fent ? uzemi : 'down'}`,
    `Administrative Trunking Encapsulation: ${encap}`,
    `Operational Trunking Encapsulation: ${p.fent && uzemi === 'trunk' ? 'dot1q' : 'native'}`,
    `Negotiation of Trunking: ${p.mod === 'access' || p.nonegotiate ? 'Off' : 'On'}`,
    `Access Mode VLAN: ${p.accessVlan} (${vlanNeve(p.accessVlan)})`,
    `Trunking Native Mode VLAN: ${p.nativVlan} (${vlanNeve(p.nativVlan)})`,
    `Trunking VLANs Enabled: ${!p.engedett ? 'ALL' : p.engedett.length ? vlanListaTomor(p.engedett) : 'NONE'}`,
  );
  return s;
}
