/**
 * Az L3 switch (Catalyst 3560 jellegű) saját show-kimenetei.
 */

import { uzemmod } from '../../../mag/kapcsolas.js';
import { portKeres, alapVlanNev } from '../../../modell/switch.js';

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
  const s = [`Name: ${p.rovid}`];
  if (p.routed) {
    s.push('Switchport: Disabled');
    return s;
  }
  const uzemi = uzemmod(sw, p) === 'trunk' ? 'trunk' : 'static access';
  const encap = p.encapsulation === 'dot1q' ? 'dot1q' : 'negotiate';
  s.push(
    'Switchport: Enabled',
    `Administrative Mode: ${ADMIN_MOD[p.mod]}`,
    `Operational Mode: ${p.fent ? uzemi : 'down'}`,
    `Administrative Trunking Encapsulation: ${encap}`,
    `Operational Trunking Encapsulation: ${p.fent && uzemi === 'trunk' ? 'dot1q' : 'native'}`,
    `Negotiation of Trunking: ${p.mod === 'access' || p.mod === 'trunk' ? 'Off' : 'On'}`,
    `Access Mode VLAN: ${p.accessVlan} (${p.accessVlan === 1 ? 'default' : (sw.vlanok[p.accessVlan] ? sw.vlanok[p.accessVlan].nev : alapVlanNev(p.accessVlan))})`,
    `Trunking Native Mode VLAN: ${p.nativVlan} (default)`,
    'Trunking VLANs Enabled: ALL',
  );
  return s;
}
